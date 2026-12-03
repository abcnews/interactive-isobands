import { transfer } from 'comlink';
import type { FeatureCollection } from 'geojson';
import { applyPalette } from './bandstyle.ts';
import type { CreateIsobandsOptions } from './createisobands.ts';
import { isobandsApi } from './isobands.api.ts';
import { withAbortTimeout } from './timeout.ts';
import { createWorkerPool } from './workerpool.ts';

/** Cap on the pool: each job holds a full raster in memory. */
const MAX_WORKERS = 6;

const FETCH_TIMEOUT_MS = 30_000;

/**
 * One worker per core, minus one to leave a core for the page. Parallel jobs (the builder's outside
 * bands, a row of small multiples) spread across it. Workers only start on the first job.
 */
const pool = createWorkerPool({
  name: 'isobands',
  createWorker: () => new Worker(new URL('./isobands.worker.ts', import.meta.url), { type: 'module' }),
  fallbackApi: isobandsApi,
  size: Math.max(1, Math.min(MAX_WORKERS, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1))
});

/**
 * Same as `createIsobands`, but contouring and clipping run in a pool of web workers so the page stays responsive.
 * Jobs queue when every worker is busy, and can't be cancelled once queued: callers should ignore stale results.
 *
 * The GeoTIFF is copied for each attempt before being transferred, so the caller's ArrayBuffer stays usable.
 * `palette` runs here rather than in the worker, because functions can't be posted to a worker.
 * Falls back to the main thread where workers aren't available or keep failing.
 */
export const createIsobandsInWorker = async (
  tiff: string | URL | ArrayBuffer,
  { palette, ...options }: CreateIsobandsOptions = {}
): Promise<FeatureCollection> => {
  const source = tiff instanceof ArrayBuffer ? tiff : await fetchBuffer(tiff);
  const bands = await pool.run('createIsobands', api => {
    const buffer = source.slice(0);
    return api.createIsobands(transfer({ buffer, options }, [buffer]));
  });

  return palette ? applyPalette(bands, palette) : bands;
};

/** Fetches on the main thread so relative URLs resolve against the page, not the worker script. */
const fetchBuffer = (url: string | URL): Promise<ArrayBuffer> => {
  const href = new URL(String(url), location.href).href;
  return withAbortTimeout({ timeoutMs: FETCH_TIMEOUT_MS }, async signal => {
    const response = await fetch(href, { signal });
    if (!response.ok) throw new Error(`Failed to fetch ${href}: ${response.status} ${response.statusText}`);
    return response.arrayBuffer();
  });
};
