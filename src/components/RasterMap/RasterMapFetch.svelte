<script lang="ts">
  import { untrack } from 'svelte';
  import { devicePixelRatio } from 'svelte/reactivity/window';
  import { fetchGeotiff } from '../../lib/fetchgeotiff.ts';
  import type { GeoJsonInput } from '../../lib/fastclip.ts';
  import type { ProjectionId } from '../../lib/geo.ts';
  import { inview } from '../../lib/inview.ts';
  import { describeError, logDebug, logError, logWarning } from '../../lib/log.ts';
  import type { MapLineLayer } from '../../lib/maplines.ts';
  import type { Place } from '../../lib/places.ts';
  import { choosePixelWidth, createRasterLayout, type ColourScale, type PointValue } from '../../lib/rastergrid.ts';
  import { getRasterWorkerStatus, renderRasterInWorker, samplePointsInWorker } from '../../lib/rastergridworker.ts';
  import { markFirstMapDrawn } from './firstmapdrawn.ts';
  import RasterMap from './RasterMap.svelte';

  interface Props {
    /** URL of the GeoTIFF. Fetched as soon as the component mounts. */
    url: string;
    /** Alt text describing the map for screen readers. */
    alt?: string;
    projection: ProjectionId;
    /** GeoJSON boundary: sets the map's extent and is the land clip. */
    clipTo: GeoJsonInput;
    /** Turns interpolated values into colours: stepped for an isoband look, gradient for a smooth one. */
    colourScale: ColourScale;
    /** Fixed pixel width. By default it follows the panel's on-screen width times the device pixel ratio (at least 1.5). */
    pixelWidth?: number;
    /** How far outside the viewport (CSS margin syntax) the render starts. */
    rootMargin?: string;
    /** Lines drawn over the map, e.g. state borders. */
    lineLayers?: MapLineLayer[];
    /** Places labelled over the map. */
    places?: Place[];
    /** Show place names beside their symbols. When false, only the symbols are drawn. */
    showPlaceNames?: boolean;
    /** Called with the data's value at each of `places` once the GeoTIFF arrives, e.g. for a screen reader table. */
    onplacevalues?: (values: PointValue[]) => void;
  }

  let {
    url,
    alt,
    projection,
    clipTo,
    colourScale,
    pixelWidth: fixedPixelWidth,
    rootMargin = '600px',
    lineLayers,
    places,
    showPlaceNames,
    onplacevalues
  }: Props = $props();

  let near = $state(false);
  let buffer = $state.raw<ArrayBuffer>();
  let imageUrl = $state<string>();
  let error = $state<string>();

  // ---- Diagnostics ----
  // Plain variables, not state: only read by the watchdog and logs.

  /** How long a panel may go without drawing before the watchdog logs its state. */
  const WATCHDOG_MS = 15_000;
  let fetchAttempts = 0;
  /** The latest fetch or render error, for the watchdog. */
  let lastProblem: string | undefined;

  // ---- Panel size ----

  /** Width the panel's shape is measured at. Fitting is proportional, so any width gives the same aspect ratio. */
  const NOMINAL_WIDTH = 1000;
  const nominalLayout = $derived(createRasterLayout(projection, clipTo, NOMINAL_WIDTH));
  const aspectRatio = $derived(nominalLayout ? nominalLayout.width / nominalLayout.height : 4 / 3);

  /** Wait this long after the last growth before re-rendering, so dragging a window or zooming doesn't queue a render per step. */
  const RESIZE_DEBOUNCE_MS = 250;

  type RenderSize = { cssWidth: number; pixelRatio: number };

  /** Largest on-screen width (CSS pixels) and device pixel ratio the picture is rendered for; width 0 until measured. */
  // Seeded with the current ratio so the first render is already the right size, not re-rendered a moment later.
  const initialSize: RenderSize = { cssWidth: 0, pixelRatio: devicePixelRatio.current ?? 1 };
  let renderSize = $state.raw(initialSize);
  /** Largest size seen so far, including growth still waiting out the debounce. */
  let pendingSize = initialSize;
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Grow-only, for both width and pixel ratio: a too-big picture scales down cleanly, so only growing
   * triggers a re-render. The first measurement applies at once; later growth is debounced.
   */
  const growRenderSize = ({ cssWidth = 0, pixelRatio = 0 }: Partial<RenderSize>) => {
    if (cssWidth <= pendingSize.cssWidth && pixelRatio <= pendingSize.pixelRatio) return;
    pendingSize = {
      cssWidth: Math.max(pendingSize.cssWidth, cssWidth),
      pixelRatio: Math.max(pendingSize.pixelRatio, pixelRatio)
    };
    clearTimeout(resizeTimer);
    const commit = () => (renderSize = pendingSize);
    if (!renderSize.cssWidth) return commit();
    resizeTimer = setTimeout(commit, RESIZE_DEBOUNCE_MS);
  };

  // Follows the screen's pixel ratio, which changes with browser zoom or moving the window to another monitor.
  $effect(() => {
    const pixelRatio = devicePixelRatio.current ?? 1;
    untrack(() => growRenderSize({ pixelRatio }));
  });

  $effect(() => () => clearTimeout(resizeTimer));

  const pixelWidth = $derived(fixedPixelWidth ?? choosePixelWidth(renderSize.cssWidth, renderSize.pixelRatio));
  /** The panel's one fitted projection: the raster, land clip and borders all draw in its pixel space. */
  const layout = $derived(pixelWidth ? createRasterLayout(projection, clipTo, pixelWidth) : undefined);

  // ---- Data ----

  /** Wait this long after a failed fetch before trying again. */
  const FETCH_RETRY_MS = 5000;

  // 1. Preload: start fetching the GeoTIFF immediately, abort if the url changes.
  // A failed fetch is usually a blip (offline, a slow CDN), so readers see nothing rather than an error:
  // the panel stays blank and keeps retrying until the data arrives.
  $effect(() => {
    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    buffer = imageUrl = error = undefined;
    fetchAttempts = 0;

    const load = () => {
      const startedAt = performance.now();
      fetchAttempts++;
      logDebug('fetch started', { url, attempt: fetchAttempts });
      return fetchGeotiff(url, controller.signal)
        .then(data => {
          buffer = data;
          logDebug('fetch done', { url, bytes: data.byteLength, ms: Math.round(performance.now() - startedAt) });
        })
        .catch(e => {
          if (controller.signal.aborted) return;
          lastProblem = `fetch: ${describeError(e)}`;
          logError('fetch failed, retrying', { url, attempt: fetchAttempts, retryInMs: FETCH_RETRY_MS, error: describeError(e) });
          retryTimer = setTimeout(load, FETCH_RETRY_MS);
        });
    };
    load();

    return () => {
      controller.abort();
      clearTimeout(retryTimer);
    };
  });

  // 2. Render: only once the data is ready AND the map is near the viewport. Re-runs on a new colour scale or
  // a wider layout; the previous picture stays on screen until the new one arrives.
  $effect(() => {
    if (!near || !buffer || !layout) return;
    const [data, currentLayout, scale] = [buffer, layout, colourScale];
    let stale = false;
    const startedAt = performance.now();
    logDebug('render started', { url, pixelWidth: currentLayout.width });

    renderRasterInWorker(data, currentLayout, scale)
      .then(({ blob, reusedSampleMap }) => {
        if (stale) return;
        imageUrl = URL.createObjectURL(blob);
        const details = { url, pixelWidth: currentLayout.width, reusedSampleMap, ms: Math.round(performance.now() - startedAt) };
        logDebug('render done', details);
        markFirstMapDrawn(details);
      })
      .catch(e => {
        if (stale) return;
        lastProblem = `render: ${describeError(e)}`;
        error = `Could not render map: ${e instanceof Error ? e.message : e}`;
        logError('render failed', { url, error: describeError(e), workers: getRasterWorkerStatus() });
      });

    return () => {
      stale = true;
    };
  });

  // 3. Sample places: as soon as the data arrives, not when the map nears the viewport, so a screen reader
  // table of these values is complete even for panels the reader never scrolls to.
  $effect(() => {
    if (!buffer || !places?.length || !onplacevalues) return;
    const [data, points, report] = [buffer, places, onplacevalues];
    let stale = false;

    samplePointsInWorker(data, points)
      .then(values => {
        if (!stale) report(values);
      })
      .catch(e => {
        if (!stale) logError('place sampling failed', { url, error: describeError(e) });
      });

    return () => {
      stale = true;
    };
  });

  // 5. Watchdog: if the panel hasn't drawn after a while, log where it's waiting. One line that says which
  // step never finished: the fetch, the size measurement, scrolling near, or the worker.
  $effect(() => {
    const timer = setTimeout(() => {
      if (imageUrl || error) return;
      const details = {
        url,
        afterMs: WATCHDOG_MS,
        hasData: !!buffer,
        fetchAttempts,
        lastProblem,
        measuredCssWidth: renderSize.cssWidth,
        hasLayout: !!layout,
        nearViewport: near,
        workers: getRasterWorkerStatus()
      };
      // A panel the reader hasn't scrolled to is expected to wait; anything else is stuck.
      if (buffer && !near) return logDebug('map waiting to scroll into view', details);
      logWarning('map not drawn yet', details);
    }, WATCHDOG_MS);
    return () => clearTimeout(timer);
  });

  // 4. Free each picture once it's replaced or the panel goes away.
  $effect(() => {
    const current = imageUrl;
    return () => {
      if (current) URL.revokeObjectURL(current);
    };
  });
</script>

<div
  {@attach inview(rootMargin, () => {
    near = true;
    logDebug('map near viewport', { url });
  })}
>
  <RasterMap {layout} {aspectRatio} {imageUrl} {alt} {error} {lineLayers} {places} {showPlaceNames} onresize={cssWidth => growRenderSize({ cssWidth })} />
</div>
