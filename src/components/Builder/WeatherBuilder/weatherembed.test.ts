import { describe, expect, it } from 'vitest';
import { IFRAME_DEFAULTS, LIVE_IFRAME_URL, buildEmbedParams, buildEmbedUrl, createDefaultSettings, describeStartOffset, inclusiveDays, normaliseSettings } from './weatherembed.ts';

const TODAY = '2026-12-02';
const defaults = createDefaultSettings(TODAY);
const paramsOf = (overrides: Partial<typeof defaults>) => Object.fromEntries(buildEmbedParams({ ...defaults, ...overrides }));

describe('inclusiveDays', () => {
  it('counts both ends', () => {
    expect(inclusiveDays('2026-12-02', '2026-12-02')).toBe(1);
    expect(inclusiveDays('2026-12-30', '2027-01-02')).toBe(4);
  });

  it('is 0 for a backwards or invalid range', () => {
    expect(inclusiveDays('2026-12-05', '2026-12-02')).toBe(0);
    expect(inclusiveDays('', '2026-12-02')).toBe(0);
  });
});

describe('buildEmbedParams', () => {
  it('leaves everything out at the defaults', () => {
    expect(paramsOf({})).toEqual({});
  });

  it('writes realtime offsets and counts that differ from the iframe defaults', () => {
    expect(paramsOf({ startOffset: 1, days: 3 })).toEqual({ startOffset: '1', days: '3' });
  });

  it('writes a fixed range as start and days, ignoring the realtime settings', () => {
    expect(paramsOf({ dateMode: 'range', start: '2026-11-01', end: '2026-11-04', startOffset: 2 })).toEqual({
      start: '2026-11-01',
      days: '4'
    });
  });

  it('hides unticked items', () => {
    expect(paramsOf({ showTitle: false, showAttribution: false })).toEqual({ hide: 'TITLE|ATTRIBUTION' });
  });

  it('writes the smooth look', () => {
    expect(paramsOf({ look: 'smooth' })).toEqual({ look: 'smooth' });
  });

  it('writes the world region when whole world is on', () => {
    expect(paramsOf({ wholeWorld: true })).toEqual({ region: 'world' });
  });

  it('writes any viz but the iframe default', () => {
    expect(paramsOf({ viz: 'SmallMultiplesForecastTempAnomaly' })).toEqual({ viz: 'SmallMultiplesForecastTempAnomaly' });
  });

  it('defaults new embeds to the iframe default viz, left out of the URL', () => {
    expect(defaults.viz).toBe(IFRAME_DEFAULTS.viz);
    expect(paramsOf({ viz: 'SmallMultiplesForecastTemp' })).toEqual({});
  });
});

describe('describeStartOffset', () => {
  it('uses relative time plus the date', () => {
    expect(describeStartOffset(0, TODAY)).toBe('Today (Wed Dec 2)');
    expect(describeStartOffset(1, TODAY)).toBe('Tomorrow (Thu Dec 3)');
    expect(describeStartOffset(3, TODAY)).toBe('In 3 days (Sat Dec 5)');
  });
});

describe('normaliseSettings', () => {
  it('replaces emptied or fractional number fields', () => {
    const broken = { ...defaults, startOffset: null, days: 0 } as unknown as typeof defaults;
    expect(normaliseSettings(broken)).toMatchObject({ startOffset: 0, days: 1 });
    expect(normaliseSettings({ ...defaults, startOffset: 1.7 }).startOffset).toBe(1);
  });
});

describe('buildEmbedUrl', () => {
  it('adds a hash only when there are settings', () => {
    expect(buildEmbedUrl(defaults, 'https://example.com/index.html')).toBe('https://example.com/index.html');
    expect(buildEmbedUrl({ ...defaults, days: 3 }, 'https://example.com/index.html')).toBe('https://example.com/index.html#days=3');
  });

  it('keeps the live URL query string before the hash', () => {
    expect(buildEmbedUrl({ ...defaults, days: 3 }, LIVE_IFRAME_URL)).toBe(
      'https://www.abc.net.au/dat/news/live-iframes/interactive-isobands/2.x.x-latest.html?abcnewsembedheight=1#days=3'
    );
  });
});
