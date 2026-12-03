/**
 * @file
 * Time limits for work that could otherwise wait forever without an error, e.g. a stalled network
 * request or a worker that never answers. A rejection can be logged and retried; a hang can't.
 */

/** Rejected when a time limit runs out. */
export class TimeoutError extends Error {
  name = 'TimeoutError';
}

/**
 * Rejects with `createError()` if `promise` hasn't settled within `timeoutMs`. The underlying work
 * isn't stopped: use `withAbortTimeout` for anything that takes an AbortSignal.
 */
export const raceTimeout = <T>(
  promise: Promise<T>,
  timeoutMs: number,
  createError: () => Error = () => new TimeoutError(`timed out after ${timeoutMs}ms`)
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(createError()), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

/**
 * Runs `task` with a signal that aborts after `timeoutMs`, or when `signal` aborts. A timeout rejects
 * with a `TimeoutError`; an abort from `signal` rejects as the task does.
 *
 * Built by hand rather than with `AbortSignal.any` / `AbortSignal.timeout`, which older Safari lacks:
 * there, a missing function would throw on every attempt and the map would never load.
 */
export const withAbortTimeout = <T>(
  { timeoutMs, signal }: { timeoutMs: number; signal?: AbortSignal },
  task: (signal: AbortSignal) => Promise<T>
): Promise<T> => {
  const controller = new AbortController();
  const abortFromParent = () => controller.abort(signal?.reason);
  if (signal?.aborted) abortFromParent();
  signal?.addEventListener('abort', abortFromParent, { once: true });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  // The executor runs `task` straight away (so it sees an abort that follows immediately) and turns a
  // synchronous throw into a rejection.
  return new Promise<T>(resolve => resolve(task(controller.signal)))
    .catch(error => {
      throw timedOut ? new TimeoutError(`timed out after ${timeoutMs}ms`) : error;
    })
    .finally(() => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abortFromParent);
    });
};
