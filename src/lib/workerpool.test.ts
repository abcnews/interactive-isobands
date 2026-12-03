import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorkerPool, WorkerFailure } from './workerpool.ts';

// Comlink's `wrap` is swapped for one that hands back the fake worker's API directly, so tests control
// how each "worker" behaves without a real worker thread.
vi.mock('comlink', () => ({ wrap: (worker: { api: unknown }) => worker.api }));

type TestApi = {
  ping: () => Promise<'pong'>;
  double: (value: number) => Promise<number>;
};

/** Stands in for a Worker: an EventTarget whose `error` events the pool listens to. */
class FakeWorker extends EventTarget {
  terminated = false;
  constructor(public api: TestApi) {
    super();
  }
  postMessage() {}
  terminate() {
    this.terminated = true;
  }
  /** Simulates a load failure or crash. */
  crash() {
    this.dispatchEvent(new Event('error'));
  }
}

const never = <T>() => new Promise<T>(() => {});

const workingApi = (): TestApi => ({ ping: async () => 'pong', double: async value => value * 2 });
const mainThreadApi: TestApi = { ping: async () => 'pong', double: async value => value * 20 };

/** Fast limits, so failure paths finish within a test. */
const FAST = { readyTimeoutMs: 30, jobTimeoutMs: 30 };

const createTestPool = ({ workers, maxWorkerFailures = 3 }: { workers: (() => FakeWorker)[]; maxWorkerFailures?: number }) => {
  const created: FakeWorker[] = [];
  vi.stubGlobal('Worker', FakeWorker);
  const pool = createWorkerPool<TestApi>({
    name: 'test',
    // Each new worker uses the next factory; the last one repeats.
    createWorker: () => {
      const worker = workers[Math.min(created.length, workers.length - 1)]();
      created.push(worker);
      return worker as unknown as Worker;
    },
    fallbackApi: mainThreadApi,
    maxWorkerFailures,
    ...FAST
  });
  return { pool, created };
};

describe('createWorkerPool', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // Failures are logged on purpose; keep test output readable.
  const quietConsole = () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
  };

  it('runs jobs in a worker once it answers ping', async () => {
    quietConsole();
    const { pool } = createTestPool({ workers: [() => new FakeWorker(workingApi())] });
    await expect(pool.run('double', api => api.double(2))).resolves.toBe(4);
    expect(pool.getStatus()).toMatchObject({ mode: 'worker', readyWorkers: 1, workerFailures: 0 });
  });

  it('uses the main thread where workers are unavailable', async () => {
    quietConsole();
    vi.stubGlobal('Worker', undefined);
    const pool = createWorkerPool<TestApi>({ name: 'test', createWorker: () => never() as never, fallbackApi: mainThreadApi });
    await expect(pool.run('double', api => api.double(2))).resolves.toBe(40);
    expect(pool.getStatus().mode).toBe('main-thread');
  });

  it("rejects with the job's own error and keeps the worker", async () => {
    quietConsole();
    const { pool, created } = createTestPool({ workers: [() => new FakeWorker(workingApi())] });
    await expect(pool.run('fail', () => Promise.reject(new Error('bad file')))).rejects.toThrow('bad file');
    expect(created[0].terminated).toBe(false);
    expect(pool.getStatus().workerFailures).toBe(0);
  });

  it('turns a non-Error rejection into an Error', async () => {
    quietConsole();
    const { pool } = createTestPool({ workers: [() => new FakeWorker(workingApi())] });
    await expect(pool.run('fail', () => Promise.reject(''))).rejects.toBeInstanceOf(Error);
  });

  it('retries a job on a new worker when its worker crashes', async () => {
    quietConsole();
    const crashing = new FakeWorker({ ping: async () => 'pong', double: never });
    const { pool, created } = createTestPool({ workers: [() => crashing, () => new FakeWorker(workingApi())] });

    const result = pool.run('double', api => api.double(3));
    await vi.waitFor(() => expect(created).toHaveLength(1));
    // Let the ping settle so the job is in the worker, then crash it.
    await new Promise(resolve => setTimeout(resolve, 5));
    crashing.crash();

    await expect(result).resolves.toBe(6);
    expect(crashing.terminated).toBe(true);
    expect(pool.getStatus().workerFailures).toBe(1);
  });

  it('switches to the main thread when workers never start', async () => {
    quietConsole();
    const { pool, created } = createTestPool({
      workers: [() => new FakeWorker({ ping: never, double: never })],
      maxWorkerFailures: 2
    });

    await expect(pool.run('double', api => api.double(2))).resolves.toBe(40);
    expect(created).toHaveLength(2);
    expect(created.every(({ terminated }) => terminated)).toBe(true);
    expect(pool.getStatus().mode).toBe('main-thread');
  });

  it('switches to the main thread when workers fail to load', async () => {
    quietConsole();
    const { pool } = createTestPool({
      workers: [
        () => {
          const worker = new FakeWorker({ ping: never, double: never });
          setTimeout(() => worker.crash(), 1);
          return worker;
        }
      ],
      maxWorkerFailures: 2
    });
    await expect(pool.run('double', api => api.double(2))).resolves.toBe(40);
  });

  it('switches to the main thread when a worker cannot be created', async () => {
    quietConsole();
    const { pool } = createTestPool({
      workers: [
        () => {
          throw new Error('SecurityError');
        }
      ]
    });
    await expect(pool.run('double', api => api.double(2))).resolves.toBe(40);
  });

  it('rejects a job that times out on every attempt', async () => {
    quietConsole();
    const { pool } = createTestPool({
      workers: [() => new FakeWorker({ ping: async () => 'pong', double: never })],
      maxWorkerFailures: 10
    });
    await expect(pool.run('double', api => api.double(2))).rejects.toBeInstanceOf(WorkerFailure);
    expect(pool.getStatus().workerFailures).toBe(2);
  });

  it('keeps serving queued jobs after a worker fails', async () => {
    quietConsole();
    const { pool } = createTestPool({
      workers: [() => new FakeWorker({ ping: async () => 'pong', double: never }), () => new FakeWorker(workingApi())]
    });
    const results = await Promise.all([1, 2, 3].map(value => pool.run('double', api => api.double(value))));
    expect(results).toEqual([2, 4, 6]);
  });
});
