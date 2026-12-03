/**
 * @file
 * Raster grid jobs, run in a worker so parsing and painting stay off the main thread.
 */
import { transfer } from 'comlink';
import { rasterGridApi } from './rastergrid.api.ts';
import type { ColourScale, PointValue, RasterLayout, RenderedImage, SamplePoint } from './rastergrid.ts';
import { createWorkerPool } from './workerpool.ts';

/**
 * One worker, not a pool. The pixel-to-grid map is most of a cold job and is the same for every panel,
 * so a single worker builds it once and reuses it, and pays the module start-up once. The total work
 * for a set of panels is small, so more workers would mostly repeat that shared work.
 */
const pool = createWorkerPool({
  name: 'rastergrid',
  createWorker: () => new Worker(new URL('./rastergrid.worker.ts', import.meta.url), { type: 'module' }),
  fallbackApi: rasterGridApi,
  size: 1
});

/** For diagnostics, e.g. when a panel is slow to draw. */
export const getRasterWorkerStatus = pool.getStatus;

/**
 * Paints a GeoTIFF as a PNG (`layout.width` x `layout.height`). Jobs queue and can't be cancelled:
 * callers should ignore stale results.
 * The buffer is copied for each attempt before being transferred, so the caller's ArrayBuffer stays usable.
 */
export const renderRasterInWorker = (tiff: ArrayBuffer, layout: RasterLayout, colourScale: ColourScale): Promise<RenderedImage> =>
  pool.run(`renderRaster ${layout.width}px`, api => {
    const buffer = tiff.slice(0);
    return api.renderRaster(transfer({ buffer, layout, colourScale }, [buffer]));
  });

/** Samples a GeoTIFF at each point. Same queue and buffer copying as `renderRasterInWorker`. */
export const samplePointsInWorker = (tiff: ArrayBuffer, points: readonly SamplePoint[]): Promise<PointValue[]> =>
  pool.run(`samplePoints ${points.length}`, api => {
    const buffer = tiff.slice(0);
    return api.samplePoints(transfer({ buffer, points: [...points] }, [buffer]));
  });
