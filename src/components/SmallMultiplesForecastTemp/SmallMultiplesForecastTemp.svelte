<script lang="ts">
  import { SequentialPalette, createContinuousScale } from '@abcnews/palette';
  import ausMd from '../../aus-md.json';
  import type { GeoJsonInput } from '../../lib/fastclip.ts';
  import type { ProjectionId } from '../../lib/geo.ts';
  import { DATA_BASE_URL, DEFAULT_FORECAST_DAYS, forecastTitle, formatFullDate, formatPanelDate, resolveDateRange, todayInSydney } from '../../lib/forecastdates.ts';
  import { colourScheme, summerHeatColours, SUMMER_HEAT_THRESHOLDS } from '../../lib/palettes.ts';
  import { describeError, logDebug, logError, logStage, logWarning } from '../../lib/log.ts';
  import { loadAusLineLayers, type MapLineLayer } from '../../lib/maplines.ts';
  import { CAPITAL_CITIES } from '../../lib/places.ts';
  import { createGradientScale, createSteppedScale, type PointValue } from '../../lib/rastergrid.ts';
  import { DESKTOP, useIframeBreakpoint } from '../../lib/useIframeBreakpoint.svelte.ts';
  import ABCAttribution from '../ABCAttribution/ABCAttribution.svelte';
  import ABCHeading from '../ABCHeading/ABCHeading.svelte';
  import ModularLegend from '../ModularLegend/ModularLegend.svelte';
  import PlaceValueTable from '../PlaceValueTable/PlaceValueTable.svelte';
  import { describeExtremes } from '../PlaceValueTable/placevaluetable.ts';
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
    /** Filename in each date's folder, holding continuous values. Defaults to the region's file. */
    file?: string | null;
    /** `world` for the global forecast; anything else (default) shows Australia. */
    region?: string | null;
    /** `smooth` for a continuous gradient; anything else (default) gives stepped bands. */
    look?: string | null;
  };

  let { start, startOffset, days, show, hide, file, look, region }: Props = $props();

  /** `TITLE|dates` → Set { 'TITLE', 'DATES' } */
  const parseItems = (list?: string | null) => new Set(list?.toUpperCase().split('|').map(item => item.trim()));

  // An item shows if `show` lists it (or isn't set) and `hide` doesn't.
  const [shown, hidden] = [parseItems(show), parseItems(hide)];
  const isShown = (item: 'TITLE' | 'LEGEND' | 'DATES' | 'ATTRIBUTION') => (!show || shown.has(item)) && !hidden.has(item);

  // ---- Region ----
  // Props come from the hash at load and never change, so reading them once is intended.

  /**
   * Australia: conic projection, the Australian land clip, capital cities and state borders.
   * World: the global file on Equal Earth, clipped to the continents. Cities and borders are left off,
   * as Australian capitals and states mean little on a world map.
   */
  const isWorld = region === 'world';
  const projection: ProjectionId = isWorld ? 'equal-earth' : 'australia';
  const filename = file ?? (isWorld ? 'global.tiff' : 'aus.tiff');
  const places = isWorld ? [] : CAPITAL_CITIES;
  const areaName = isWorld ? 'around the world' : 'across Australia';

  /** The land clip. The world outline is ~200KB, so it's a separate chunk loaded only for world embeds. */
  let clipTo = $state.raw<GeoJsonInput | undefined>(isWorld ? undefined : (ausMd as GeoJsonInput));
  if (isWorld) {
    import('../../world-sm.json')
      .then(({ default: world }) => (clipTo = world as GeoJsonInput))
      .catch(e => logError('world outline failed', { error: describeError(e) }));
  }

  // ---- State borders, drawn over every Australian panel ----
  // The maps render without them until they arrive; a failed load leaves them off and retries.
  const LINE_LAYERS_RETRY_MS = 5000;
  let lineLayers = $state.raw<MapLineLayer[]>([]);
  const loadLineLayers = () =>
    loadAusLineLayers()
      .then(layers => {
        lineLayers = layers;
        logDebug('state borders loaded');
      })
      .catch(e => {
        logError('state borders failed, retrying', { retryInMs: LINE_LAYERS_RETRY_MS, error: describeError(e) });
        setTimeout(loadLineLayers, LINE_LAYERS_RETRY_MS);
      });
  if (!isWorld) loadLineLayers();

  // ---- Colours ----

  /**
   * The smooth gradient runs across the same thresholds as the bands (25 to 45°C). Fixed rather than
   * configurable, because the legend's labels are the thresholds and must match the map.
   */
  const gradientDomain: [number, number] = [SUMMER_HEAT_THRESHOLDS[0], SUMMER_HEAT_THRESHOLDS.at(-1)!];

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

  const dates = resolveDateRange({ start, startOffset, days, defaultDays: DEFAULT_FORECAST_DAYS });
  const title = forecastTitle({ dates });

  const forecasts = dates.map(ymd => ({
    key: ymd,
    label: formatPanelDate(ymd),
    url: `${DATA_BASE_URL}/ifs-mx2t/${ymd}/${filename}`
  }));

  // The raw hash params are logged by App; this logs what they resolved to.
  logStage('forecast panels resolved', { region: isWorld ? 'world' : 'australia', panels: forecasts.map(({ url }) => url) });
  if (!forecasts.length) logWarning('no forecast dates to show', { today: todayInSydney() });

  /** Small multiples are too small for city names, so they only get the dots; a single map gets both. */
  const showPlaceNames = forecasts.length === 1;

  // ---- Screen reader table ----

  /**
   * Each day's temperature at each capital, sampled from the same data as the maps, keyed by date.
   * Fills in as each day's file arrives. Only for Australia: the world map has no places to sample.
   */
  let placeValuesByDate = $state<Record<string, PointValue[]>>({});
  const tableColumns = forecasts.map(({ key }) => ({ key, label: formatFullDate(key) }));
  const tableCaption = `${title}: approximate maximum temperatures in capital cities`;

  /** The figure is named by its visible heading, or by the title text when the heading is hidden. */
  const uid = $props.id();
  const headingId = `${uid}-heading`;
</script>

<SmallMultiples
  items={forecasts}
  showLabels={isShown('DATES')}
  labelsAreDecorative
  labelledBy={isShown('TITLE') ? headingId : undefined}
  label={title}
>
  {#snippet heading()}
    {#if isShown('TITLE')}
      <ABCHeading id={headingId} centre>{title}</ABCHeading>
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
    {@const extremes = describeExtremes({
      values: placeValuesByDate[forecast.key],
      unit: '°C',
      highestLabel: 'Hottest capital city',
      lowestLabel: 'Coolest'
    })}
    {@const alt = [`Map of forecast maximum temperatures ${areaName} for ${formatFullDate(forecast.key)}.`, extremes]
      .filter(Boolean)
      .join(' ')}
    <!--
      The alt carries the full date, as the visible short date label is hidden from screen readers.
      Once the day's data arrives it adds the hottest and coolest capitals: a light summary, with
      every capital in the table after the maps.
    -->
    {#if clipTo}
      <RasterMapFetch
        {alt}
        {projection}
        {clipTo}
        url={forecast.url}
        {colourScale}
        {lineLayers}
        {places}
        {showPlaceNames}
        onplacevalues={values => (placeValuesByDate[forecast.key] = values)}
      />
    {/if}
  {/snippet}

  {#snippet afterPanels()}
    {#if places.length}
      <PlaceValueTable
        caption={tableCaption}
        placeNames={places.map(({ name }) => name)}
        columns={tableColumns}
        valuesByColumn={placeValuesByDate}
        unit="°C"
      />
    {/if}
  {/snippet}

  {#snippet caption()}
    {#if isShown('ATTRIBUTION')}
      <ABCAttribution>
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
