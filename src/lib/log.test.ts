import { afterEach, describe, expect, it, vi } from 'vitest';
import { frameId, logStage } from './log.ts';

describe('log', () => {
  afterEach(() => vi.restoreAllMocks());

  it('gives the frame a five letter ID', () => {
    expect(frameId).toMatch(/^[a-z]{5}$/);
  });

  it('prefixes every line with the frame ID', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    logStage('app mounted', { panels: 2 });
    expect(info).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^\\[isobands\\] \\[${frameId}\\] \\+\\d+ms app mounted \\{"panels":2\\}$`)));
  });
});
