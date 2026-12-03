import { WorkerClient } from 'workiq';
import {
  encodePng,
  renderRasterPixels,
  samplePointsFromTiff,
  type ColourScale,
  type PointValue,
  type RasterLayout,
  type RenderedImage,
  type SamplePoint
} from './rastergrid.ts';

/** What the host sends for a `renderRaster` job. */
export type RenderRasterJob = {
  buffer: ArrayBuffer;
  layout: RasterLayout;
  colourScale: ColourScale;
};

/** What the host sends for a `samplePoints` job. */
export type SamplePointsJob = {
  buffer: ArrayBuffer;
  points: SamplePoint[];
};

// workiq wants [payload, transferList].
new WorkerClient({
  // PNG-encoded here, off the main thread: a much smaller message than raw RGBA, and ready for an SVG <image>.
  // A Blob is passed by reference, so there's nothing to transfer.
  renderRaster: async ({ buffer, layout, colourScale }: RenderRasterJob): Promise<[RenderedImage, Transferable[]]> => {
    const { pixels, reusedSampleMap } = await renderRasterPixels(buffer, layout, colourScale);
    return [{ blob: await encodePng(pixels, layout.width, layout.height), reusedSampleMap }, []];
  },
  samplePoints: async ({ buffer, points }: SamplePointsJob): Promise<[PointValue[], Transferable[]]> => [
    await samplePointsFromTiff(buffer, points),
    []
  ]
});
