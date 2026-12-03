/**
 * @file
 * What the raster grid worker can do. The worker `expose`s this object with Comlink, and the worker pool
 * calls the very same object on the main thread when workers can't run, so both paths share one implementation.
 */
import { encodePng, renderRasterPixels, samplePointsFromTiff, type ColourScale, type PointValue, type RasterLayout, type RenderedImage, type SamplePoint } from './rastergrid.ts';

export type RenderRasterJob = {
  buffer: ArrayBuffer;
  layout: RasterLayout;
  colourScale: ColourScale;
};

export type SamplePointsJob = {
  buffer: ArrayBuffer;
  points: SamplePoint[];
};

export const rasterGridApi = {
  ping: async () => 'pong' as const,

  /** PNG-encoded where it runs, so a worker sends back a small Blob rather than raw RGBA, ready for an SVG <image>. */
  renderRaster: async ({ buffer, layout, colourScale }: RenderRasterJob): Promise<RenderedImage> => {
    const { pixels, reusedSampleMap } = await renderRasterPixels(buffer, layout, colourScale);
    return { blob: await encodePng(pixels, layout.width, layout.height), reusedSampleMap };
  },

  samplePoints: async ({ buffer, points }: SamplePointsJob): Promise<PointValue[]> => samplePointsFromTiff(buffer, points)
};

export type RasterGridApi = typeof rasterGridApi;
