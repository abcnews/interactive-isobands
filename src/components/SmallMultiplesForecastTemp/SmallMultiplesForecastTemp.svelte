<script lang="ts">
  import { SequentialPalette, createContinuousScale } from '@abcnews/palette';
  import ausMd from '../../aus-md.json';
  import type { GeoJsonInput } from '../../lib/fastclip.ts';
  import { DATA_BASE_URL, forecastTitle, formatFullDate, formatPanelDate, resolveDateRange } from '../../lib/forecastdates.ts';
  import { colourScheme, summerHeatColours, SUMMER_HEAT_THRESHOLDS } from '../../lib/palettes.ts';
  import { loadAusLineLayers, type MapLineLayer } from '../../lib/maplines.ts';
  import { CAPITAL_CITIES } from '../../lib/places.ts';
  import { createGradientScale, createSteppedScale } from '../../lib/rastergrid.ts';
  import { DESKTOP, useIframeBreakpoint } from '../../lib/useIframeBreakpoint.svelte.ts';
  import ABCAttribution from '../ABCAttribution/ABCAttribution.svelte';
  import ABCHeading from '../ABCHeading/ABCHeading.svelte';
  import ModularLegend from '../ModularLegend/ModularLegend.svelte';
  import RasterMapFetch from '../RasterMap/RasterMapFetch.svelte';
  import SmallMultiples from '../SmallMultiples/SmallMultiples.svelte';

  type Props = {
    /** First day, YYYY-MM-DD. Defaults to today (Sydney); clamped to the dates that have data. */
    start?: string | null;
    /** Days to add to today (Sydney) for an evergreen start, e.g. `1` for tomorrow. Ignored when `start` is set. */
    startOffset?: string | null;
    /** Number of days, as a string from the URL hash. Defaults to 6; shortened if it would pass the last available date. */
    days?: string | null;
    /** Items to show, `|` separated: TITLE|LEGEND|DATES|ATTRIBUTION (case-insensitive). When set, anything not listed is hidden. */
    show?: string | null;
    /** Items to hide, `|` separated, same names as `show`. Applied after `show`. */
    hide?: string | null;
    /** Filename in each date's folder, holding continuous values. Defaults to `aus.tiff`. */
    file?: string | null;
    /** `smooth` for a continuous gradient; anything else (default) gives stepped bands. */
    look?: string | null;
    /** Smooth look only: temperatures at the ends of the gradient. Default to the first and last band thresholds. */
    min?: string | null;
    max?: string | null;
    /** Centre the attribution and balance its lines. Off by default. */
    centreAttribution?: boolean;
  };

  let { start, startOffset, days, show, hide, file, look, min, max, centreAttribution = false }: Props = $props();

  /** `TITLE|dates` → Set { 'TITLE', 'DATES' } */
  const parseItems = (list?: string | null) => new Set(list?.toUpperCase().split('|').map(item => item.trim()));

  // An item shows if `show` lists it (or isn't set) and `hide` doesn't.
  const [shown, hidden] = [parseItems(show), parseItems(hide)];
  const isShown = (item: 'TITLE' | 'LEGEND' | 'DATES' | 'ATTRIBUTION') => (!show || shown.has(item)) && !hidden.has(item);

  const ausClip = ausMd as GeoJsonInput;

  const places = CAPITAL_CITIES;

  // ---- State borders, drawn over every panel ----
  // The maps render without them until they arrive; a failed load leaves them off and retries.
  const LINE_LAYERS_RETRY_MS = 5000;
  let lineLayers = $state.raw<MapLineLayer[]>([]);
  const loadLineLayers = () =>
    loadAusLineLayers()
      .then(layers => (lineLayers = layers))
      .catch(e => {
        console.error(`[isobands] line layers failed, retrying ${JSON.stringify({ retryInMs: LINE_LAYERS_RETRY_MS, error: String(e) })}`);
        setTimeout(loadLineLayers, LINE_LAYERS_RETRY_MS);
      });
  loadLineLayers();

  // Props come from the hash at load and never change, so reading them once is intended.
  const filename = file ?? 'aus.tiff';
  const gradientDomain: [number, number] = [
    Number(min ?? SUMMER_HEAT_THRESHOLDS[0]),
    Number(max ?? SUMMER_HEAT_THRESHOLDS.at(-1))
  ];

  /** Follows the parent's light/dark scheme; a new scale re-renders the map. */
  const colourScale = $derived(
    look === 'smooth'
      ? createGradientScale(gradientDomain, createContinuousScale(SequentialPalette.Red, colourScheme.mode, gradientDomain))
      : createSteppedScale(SUMMER_HEAT_THRESHOLDS, summerHeatColours(colourScheme.mode))
  );

  /**
   * Legend swatches: grey for under 25, then one red per band. Labels sit on the boundaries
   * (25, 30 … 45) and both ends are arrows, as the outer bands are open-ended.
   */
  const legendSwatches = $derived(summerHeatColours(colourScheme.mode).map(colour => ({ colour })));
  // The legend's own 700px media query sees the iframe, not the page, so pick its size from the
  // Odyssey breakpoint instead: small up to tablet, large from desktop.
  const iframeBreakpoint = useIframeBreakpoint();
  const legendSize = $derived(iframeBreakpoint.breakpoint >= DESKTOP ? 'large' : 'small');

  // Units on the last tick only, to keep the scale uncluttered: 25 30 35 40 45°C.
  const legendTicks = SUMMER_HEAT_THRESHOLDS.map((threshold, i, all) => (i === all.length - 1 ? `${threshold}°C` : `${threshold}`));

  /** Default days shown, as 3 columns x 2 rows on desktop and 2 columns x 3 rows on mobile. */
  const DEFAULT_DAYS = 6;

  const dates = resolveDateRange({ start, startOffset, days, defaultDays: DEFAULT_DAYS });
  const title = forecastTitle({ dates });

  const forecasts = dates.map(ymd => ({
    key: ymd,
    label: formatPanelDate(ymd),
    url: `${DATA_BASE_URL}/ifs-t2m/${ymd}/${filename}`
  }));

  /** Small multiples are too small for city names, so they only get the dots; a single map gets both. */
  const showPlaceNames = forecasts.length === 1;
</script>

<SmallMultiples items={forecasts} showLabels={isShown('DATES')}>
  {#snippet heading()}
    {#if isShown('TITLE')}
      <ABCHeading centre>{title}</ABCHeading>
    {/if}
    {#if isShown('LEGEND')}
      <div class="legend">
        <ModularLegend
          discreteLegends={legendSwatches}
          betweenTicks={legendTicks}
          continues="both"
          startAnnotation="Cooler"
          endAnnotation="Hotter"
          size={legendSize}
        />
      </div>
    {/if}
  {/snippet}

  {#snippet panel(forecast)}
    {@const alt = `Map of forecast maximum temperatures across Australia for ${formatFullDate(forecast.key)}`}
    <RasterMapFetch {alt} projection="australia" clipTo={ausClip} url={forecast.url} {colourScale} {lineLayers} {places} {showPlaceNames} />
  {/snippet}

  {#snippet caption()}
    {#if isShown('ATTRIBUTION')}
      <ABCAttribution centre={centreAttribution}>
        Source: <a href="https://www.ecmwf.int/en/forecasts/datasets">ECMWF</a>, © {new Date().getFullYear()} ECMWF,
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, modified into contour bands. ECMWF accepts
        no liability for errors, omissions, availability or loss from use.
      </ABCAttribution>
    {/if}
  {/snippet}
</SmallMultiples>

<style>
  /* The legend caps its swatch widths and left-aligns them, so shrink-wrap it to centre under the heading. */
  .legend {
    width: fit-content;
    max-width: 100%;
    margin-inline: auto;
    /* Extra space before the maps, on top of the figure's grid gap. */
    margin-block-end: 10px;
  }
</style>
