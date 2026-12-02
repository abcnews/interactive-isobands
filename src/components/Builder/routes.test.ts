import { describe, expect, it } from 'vitest';
import { DEFAULT_ROUTE, routeFromSearch, routeHref } from './routes.ts';

describe('routeFromSearch', () => {
  it('reads ?builder=', () => {
    expect(routeFromSearch('?builder=weather')).toBe('weather');
    expect(routeFromSearch('?builder=isobands')).toBe('isobands');
  });

  it('falls back to the default when missing or unknown', () => {
    expect(routeFromSearch('')).toBe(DEFAULT_ROUTE);
    expect(routeFromSearch('?builder=nope')).toBe(DEFAULT_ROUTE);
  });
});

describe('routeHref', () => {
  it('swaps the route and drops the hash', () => {
    expect(routeHref('weather', 'https://example.com/builder/?builder=isobands#min=1')).toBe(
      'https://example.com/builder/?builder=weather'
    );
  });
});
