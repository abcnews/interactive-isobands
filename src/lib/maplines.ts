import { geoPath, type GeoProjection } from 'd3-geo';
import type { GeoJSON } from 'geojson';
import { withAbortTimeout } from './timeout.ts';

/* ---- Types ---- */

/** A set of lines drawn on top of a map, e.g. state borders. Widths are CSS pixels at any map size. */
export type MapLineLayer = {
  id: string;
  lines: GeoJSON;
  stroke: string;
  strokeOpacity: number;
  strokeWidth: number;
};

export type ProjectedLineLayer = Omit<MapLineLayer, 'lines'> & { d: string };

/* ---- Styles ---- */

/** Lines are white at 20% opacity, so they read on every band without competing with the colours. */
const LINE_STROKE = '#ffffff';
const LINE_OPACITY = 0.2;

/* ---- Loading ---- */

/**
 * URL of a file in /public. In a build, modules live in `modules/` and public files sit beside that folder,
 * so it resolves from the module's own URL: the app can be mounted in an article on another host, where a
 * page-relative URL would point at the article. The dev server serves /public from its root.
 */
const publicFileUrl = (filename: string) =>
  import.meta.env.DEV ? `/${filename}` : new URL(`../${filename}`, moduleUrl).href;

/** Held in a variable so Vite doesn't treat `new URL(…, import.meta.url)` as a src asset and glob `src/` for it. */
const moduleUrl = import.meta.url;

/** Time limit for the borders file, so a stalled request fails into the caller's retry instead of waiting forever. */
const FETCH_TIMEOUT_MS = 20_000;

const fetchJson = (filename: string): Promise<GeoJSON> =>
  withAbortTimeout({ timeoutMs: FETCH_TIMEOUT_MS }, async signal => {
    const response = await fetch(publicFileUrl(filename), { signal });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${filename}`);
    return response.json();
  });

let ausLineLayers: Promise<MapLineLayer[]> | undefined;

/**
 * State borders, covering only the lines between mainland states (no coastlines).
 * Fetched once and shared by every panel. A failed load isn't cached, so calling again retries.
 */
export const loadAusLineLayers = () =>
  (ausLineLayers ??= fetchJson('aus-states.geo.json')
    .then((stateBorders): MapLineLayer[] => [
      { id: 'state-borders', lines: stateBorders, stroke: LINE_STROKE, strokeOpacity: LINE_OPACITY, strokeWidth: 1 }
    ])
    .catch(e => {
      ausLineLayers = undefined;
      throw e;
    }));

/* ---- Projecting ---- */

/** Projects each layer to one SVG path with the map's own fitted projection. Empty layers are dropped. */
export const projectLineLayers = (projection: GeoProjection, layers: MapLineLayer[]): ProjectedLineLayer[] => {
  const toPath = geoPath(projection);
  return layers.flatMap(({ lines, ...style }) => {
    const d = toPath(lines);
    return d ? [{ ...style, d }] : [];
  });
};
