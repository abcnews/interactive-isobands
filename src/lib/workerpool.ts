/**
 * @file
 * A small pool of Comlink workers that can't hang silently.
 *
 * Comlink on its own leaves a call pending forever when its worker fails to load (a 404'd chunk, a CSP
 * block, no module worker support) or dies mid-job (out of memory on a phone). For an embed that meant a
 * blank map and nothing in the console. This pool adds:
 * - a startup check: each worker must answer `ping` before it gets work
 * - `error` / `messageerror` listeners that fail the worker's current job instead of leaving it pending
 * - a time limit per job, so one stuck job can't block the queue behind it
 * - restarts, and after repeated worker failures, running everything on the main thread for the rest of
 *   the session, since the same API runs there too (slower, but the map still draws)
 * Every failure is logged.
 */
import { wrap } from 'comlink';
import { describeError, logDebug, logError, logStage, logWarning } from './log.ts';
import { raceTimeout } from './timeout.ts';

/** Every worker API answers a ping, so the pool can tell when a worker has started. */
export type PingableApi = { ping: () => Promise<'pong'> };

export type WorkerPoolOptions<Api extends PingableApi> = {
  /** Used in log lines, e.g. `rastergrid`. */
  name: string;
  /** Starts one worker that `expose`s `Api` with Comlink. */
  createWorker: () => Worker;
  /** The same API on the main thread, used where workers are unavailable or keep failing. */
  fallbackApi: Api;
  /** Number of workers. Defaults to 1. */
  size?: number;
  /** How long a new worker has to answer its first ping. */
  readyTimeoutMs?: number;
  /** How long one job may run in a worker before the worker is presumed stuck. */
  jobTimeoutMs?: number;
  /** Worker failures (failed starts, crashes, timeouts) before the pool gives up on workers. */
  maxWorkerFailures?: number;
};

export type WorkerPoolStatus = {
  mode: 'idle' | 'worker' | 'main-thread';
  workers: number;
  readyWorkers: number;
  busyWorkers: number;
  queuedJobs: number;
  workerFailures: number;
};

export type WorkerPool<Api> = {
  /**
   * Queues `job`, which calls the API it's given. It may be called more than once, if a worker dies
   * part way through, so it must build any transferred buffers itself on each call.
   */
  run: <T>(label: string, job: (api: Api) => Promise<T>) => Promise<T>;
  getStatus: () => WorkerPoolStatus;
};

/** A problem with the worker itself rather than the job, so the job can be retried elsewhere. */
export class WorkerFailure extends Error {
  name = 'WorkerFailure';
}

/** Tries per job: once, plus one retry after a worker failure. */
const MAX_JOB_ATTEMPTS = 2;

type QueuedJob<Api> = {
  label: string;
  run: (api: Api) => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  attempts: number;
};

type Slot<Api> = {
  id: number;
  worker: Worker;
  api: Api;
  /** Settles once the worker answers a ping. Memoised: only the first job waits on it. */
  ready: Promise<void>;
  isReady: boolean;
  busy: boolean;
  /** Rejects on the worker's `error` / `messageerror` events, failing whatever it's doing. */
  failed: Promise<never>;
  fail: (error: WorkerFailure) => void;
};

const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

export const createWorkerPool = <Api extends PingableApi>({
  name,
  createWorker,
  fallbackApi,
  size = 1,
  readyTimeoutMs = 15_000,
  jobTimeoutMs = 20_000,
  maxWorkerFailures = 3
}: WorkerPoolOptions<Api>): WorkerPool<Api> => {
  let slots: Slot<Api>[] = [];
  const queue: QueuedJob<Api>[] = [];
  let nextSlotId = 0;
  let workerFailures = 0;
  let hasLoggedReady = false;
  let usingMainThread = typeof Worker === 'undefined';
  if (usingMainThread) logWarning('workers unavailable, using the main thread', { pool: name });

  // ---- Worker lifecycle ----

  const switchToMainThread = (reason: string) => {
    if (usingMainThread) return;
    usingMainThread = true;
    logWarning('giving up on workers, using the main thread', { pool: name, reason, workerFailures });
    // Fail anything still in a worker, so it's retried on the main thread.
    const stranded = slots;
    slots = [];
    stranded.forEach(slot => {
      slot.worker.terminate();
      slot.fail(new WorkerFailure('pool switched to the main thread'));
    });
  };

  /** Records a failure. Returns false once the pool has given up on workers. */
  const recordWorkerFailure = (details: Record<string, unknown>) => {
    workerFailures++;
    logError('worker failed', { pool: name, workerFailures, maxWorkerFailures, ...details });
    if (workerFailures >= maxWorkerFailures) switchToMainThread('too many worker failures');
  };

  /** Removes and terminates a failed worker. A replacement starts on the next dispatch. */
  const retireSlot = (slot: Slot<Api>, error: Error) => {
    if (!slots.includes(slot)) return;
    slots = slots.filter(other => other !== slot);
    slot.worker.terminate();
    recordWorkerFailure({ worker: slot.id, error: describeError(error) });
  };

  const startSlot = (): Slot<Api> | undefined => {
    const id = nextSlotId++;
    const startedAt = performance.now();

    let worker: Worker;
    try {
      worker = createWorker();
    } catch (error) {
      // e.g. a SecurityError where the page may not start workers.
      recordWorkerFailure({ worker: id, stage: 'create', error: describeError(error) });
      return undefined;
    }

    let fail: (error: WorkerFailure) => void = () => {};
    const failed = new Promise<never>((_, reject) => (fail = reject));
    // Only raced against jobs; this stops an unraced failure being reported as unhandled.
    failed.catch(() => {});

    worker.addEventListener('error', event => {
      // A module worker that fails to load fires this with no message.
      fail(new WorkerFailure(`worker error: ${event.message || 'failed to load or crashed'}`));
    });
    worker.addEventListener('messageerror', () => fail(new WorkerFailure('worker sent a message that could not be read')));

    // Comlink's Remote<Api> has the same call signatures as Api for async methods with cloneable arguments.
    const api = wrap<Api>(worker) as unknown as Api;

    const slot: Slot<Api> = { id, worker, api, ready: Promise.resolve(), isReady: false, busy: false, failed, fail };
    slot.ready = raceTimeout(
      Promise.race([api.ping(), failed]),
      readyTimeoutMs,
      () => new WorkerFailure(`worker did not start within ${readyTimeoutMs}ms`)
    ).then(() => {
      slot.isReady = true;
      const details = { pool: name, worker: id, ms: Math.round(performance.now() - startedAt) };
      if (hasLoggedReady) return logDebug('worker ready', details);
      hasLoggedReady = true;
      logStage('worker ready', details);
    });
    // A failed start is handled by the job waiting on it.
    slot.ready.catch(() => {});

    logDebug('worker starting', { pool: name, worker: id });
    return slot;
  };

  const ensureSlots = () => {
    while (!usingMainThread && slots.length < size) {
      const slot = startSlot();
      if (slot) slots.push(slot);
    }
  };

  // ---- Running jobs ----

  const runOnMainThread = (job: QueuedJob<Api>) => {
    const startedAt = performance.now();
    Promise.resolve()
      .then(() => job.run(fallbackApi))
      .then(value => {
        logDebug('job done on main thread', { pool: name, job: job.label, ms: Math.round(performance.now() - startedAt) });
        job.resolve(value);
      })
      .catch(error => job.reject(toError(error)));
  };

  /** A worker failure retries the job (elsewhere); any other error is the job's own, and rejects it. */
  const handleJobError = (slot: Slot<Api>, job: QueuedJob<Api>, error: unknown) => {
    if (!(error instanceof WorkerFailure)) return job.reject(toError(error));
    retireSlot(slot, error);
    if (usingMainThread || job.attempts < MAX_JOB_ATTEMPTS) {
      logWarning('retrying job after worker failure', { pool: name, job: job.label, attempts: job.attempts });
      queue.unshift(job);
      return;
    }
    job.reject(error);
  };

  const runOnSlot = (slot: Slot<Api>, job: QueuedJob<Api>) => {
    slot.busy = true;
    job.attempts++;
    const queuedAt = performance.now();

    slot.ready
      .then(() => {
        const startedAt = performance.now();
        const result = raceTimeout(
          Promise.race([job.run(slot.api), slot.failed]),
          jobTimeoutMs,
          () => new WorkerFailure(`job "${job.label}" did not finish within ${jobTimeoutMs}ms`)
        );
        return result.then(value => {
          logDebug('job done in worker', {
            pool: name,
            job: job.label,
            worker: slot.id,
            waitMs: Math.round(startedAt - queuedAt),
            ms: Math.round(performance.now() - startedAt)
          });
          return value;
        });
      })
      .then(job.resolve, error => handleJobError(slot, job, error))
      .finally(() => {
        slot.busy = false;
        dispatch();
      });
  };

  /** Hands queued jobs to free workers, or to the main thread once workers are given up on. */
  const dispatch = () => {
    if (!queue.length) return;
    ensureSlots();
    if (usingMainThread) return queue.splice(0).forEach(runOnMainThread);

    slots
      .filter(slot => !slot.busy)
      .forEach(slot => {
        const job = queue.shift();
        if (job) runOnSlot(slot, job);
      });
  };

  return {
    run: <T>(label: string, run: (api: Api) => Promise<T>) =>
      new Promise<T>((resolve, reject) => {
        queue.push({ label, run, resolve: resolve as (value: unknown) => void, reject, attempts: 0 });
        dispatch();
      }),

    getStatus: () => ({
      mode: usingMainThread ? 'main-thread' : slots.length ? 'worker' : 'idle',
      workers: slots.length,
      readyWorkers: slots.filter(({ isReady }) => isReady).length,
      busyWorkers: slots.filter(({ busy }) => busy).length,
      queuedJobs: queue.length,
      workerFailures
    })
  };
};
