/**
 * The builder's routes. The route lives in the query string (`?builder=weather`) because each builder
 * keeps its own settings in the URL hash. Switching route is a full page load, so only one builder's
 * hash store is ever running: two stores on one page would each rewrite the hash without the other's keys.
 */

export const BUILDER_ROUTES = [
  { id: 'isobands', label: 'Custom isobands' },
  { id: 'weather', label: 'Weather embed' }
] as const;

export type BuilderRouteId = (typeof BUILDER_ROUTES)[number]['id'];

/** Shown when `?builder=` is missing or unknown. Isobands, so links made before routing still work. */
export const DEFAULT_ROUTE: BuilderRouteId = 'isobands';

const ROUTE_PARAM = 'builder';

/** The route named by `?builder=` in a query string, or the default. */
export const routeFromSearch = (search: string): BuilderRouteId => {
  const requested = new URLSearchParams(search).get(ROUTE_PARAM);
  return BUILDER_ROUTES.find(({ id }) => id === requested)?.id ?? DEFAULT_ROUTE;
};

/** A link to a route from the current page. Drops the hash, as it holds the current builder's settings. */
export const routeHref = (route: BuilderRouteId, currentHref: string): string => {
  const url = new URL(currentHref);
  url.search = new URLSearchParams({ [ROUTE_PARAM]: route }).toString();
  url.hash = '';
  return url.toString();
};
