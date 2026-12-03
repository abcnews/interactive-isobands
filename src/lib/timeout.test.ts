import { describe, expect, it } from 'vitest';
import { raceTimeout, TimeoutError, withAbortTimeout } from './timeout.ts';

const never = <T>() => new Promise<T>(() => {});

/** Settles only when the signal aborts, like a stalled fetch. */
const stalledFetch = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));

describe('raceTimeout', () => {
  it('passes through a result that arrives in time', async () => {
    await expect(raceTimeout(Promise.resolve('done'), 50)).resolves.toBe('done');
  });

  it('rejects with a TimeoutError when the promise never settles', async () => {
    await expect(raceTimeout(never(), 10)).rejects.toBeInstanceOf(TimeoutError);
  });

  it('uses a custom error', async () => {
    await expect(raceTimeout(never(), 10, () => new Error('custom'))).rejects.toThrow('custom');
  });
});

describe('withAbortTimeout', () => {
  it('passes through a result that arrives in time', async () => {
    await expect(withAbortTimeout({ timeoutMs: 50 }, async () => 'done')).resolves.toBe('done');
  });

  it('aborts a stalled task and rejects with a TimeoutError', async () => {
    let taskSignal: AbortSignal | undefined;
    const result = withAbortTimeout({ timeoutMs: 10 }, signal => {
      taskSignal = signal;
      return stalledFetch(signal);
    });
    await expect(result).rejects.toBeInstanceOf(TimeoutError);
    expect(taskSignal?.aborted).toBe(true);
  });

  it("passes the caller's abort through, not as a timeout", async () => {
    const controller = new AbortController();
    const result = withAbortTimeout({ timeoutMs: 1000, signal: controller.signal }, stalledFetch);
    controller.abort();
    await expect(result).rejects.toHaveProperty('name', 'AbortError');
  });

  it('starts aborted when the caller already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(withAbortTimeout({ timeoutMs: 1000, signal: controller.signal }, async signal => signal.aborted)).resolves.toBe(true);
  });

  it("rejects with the task's own error", async () => {
    await expect(withAbortTimeout({ timeoutMs: 1000 }, () => Promise.reject(new Error('404')))).rejects.toThrow('404');
  });
});
