import { describe, expect, it } from 'vitest';
import { addDays, DAYS_AHEAD, formatFullDate, formatPanelDate, resolveDateRange } from './forecastdates.ts';

describe('addDays', () => {
  it('moves across month and year ends, forwards and back', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-11-01', -1)).toBe('2026-10-31');
  });
});

describe('resolveDateRange startOffset', () => {
  const today = '2026-11-18';
  const firstDate = '2026-10-16';

  it('starts n days after today', () => {
    const dates = resolveDateRange({ startOffset: '1', days: '6', defaultDays: 6, today, firstDate });
    expect(dates).toEqual(['2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24']);
  });

  it('is ignored when a valid start is set', () => {
    const dates = resolveDateRange({ start: '2026-11-17', startOffset: '1', days: '1', defaultDays: 6, today, firstDate });
    expect(dates).toEqual(['2026-11-17']);
  });

  it('falls back to today when not a number', () => {
    const dates = resolveDateRange({ startOffset: 'soon', days: '1', defaultDays: 6, today, firstDate });
    expect(dates).toEqual([today]);
  });

  it('clamps to the last date with data and shortens the run', () => {
    const dates = resolveDateRange({ startOffset: '30', days: '6', defaultDays: 6, today, firstDate });
    expect(dates).toEqual([addDays(today, DAYS_AHEAD)]);
  });

  it('moves a start before firstDate up to it', () => {
    const dates = resolveDateRange({ start: '2026-11-01', days: '2', defaultDays: 6, today, firstDate: '2026-11-17' });
    expect(dates).toEqual(['2026-11-17', '2026-11-18']);
  });
});

describe('formatPanelDate', () => {
  it('formats as "Wkd Mon D" on one line', () => {
    expect(formatPanelDate('2025-01-29')).toBe('Wed Jan 29');
    expect(formatPanelDate('2026-11-30')).toBe('Mon Nov 30');
  });
});

describe('formatFullDate', () => {
  it('formats as "Weekday Month D"', () => {
    expect(formatFullDate('2026-10-18')).toBe('Sunday October 18');
  });
});
