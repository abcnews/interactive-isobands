/**
 * @file
 * What the isobands worker can do. The worker `expose`s this object with Comlink, and the worker pool
 * calls the very same object on the main thread when workers can't run.
 */
import type { FeatureCollection, MultiPolygon } from 'geojson';
import { createIsobands, type CreateIsobandsOptions } from './createisobands.ts';

/** Palettes are applied back on the main thread, as functions can't be posted to a worker. */
export type CreateIsobandsJob = {
  buffer: ArrayBuffer;
  options: Omit<CreateIsobandsOptions, 'palette'>;
};

export const isobandsApi = {
  ping: async () => 'pong' as const,
  /** Bands are MultiPolygons (one per band), which `applyPalette` relies on; `createIsobands` only promises a FeatureCollection. */
  createIsobands: async ({ buffer, options }: CreateIsobandsJob) =>
    (await createIsobands(buffer, options)) as FeatureCollection<MultiPolygon>
};

export type IsobandsApi = typeof isobandsApi;
