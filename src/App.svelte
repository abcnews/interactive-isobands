<script lang="ts">
  import SmallMultiplesForecast from './components/SmallMultiplesForecastTemp/SmallMultiplesForecastTemp.svelte';
  import { TypographyProvider } from '@abcnews/components-storylab';
  import { DEFAULT_VIZ_ID, FORECAST_VIZ_IDS, FORECAST_VIZZES, isForecastVizId } from './lib/forecastvizzes/index.ts';
  import { logStage } from './lib/log.ts';

  // The iframe is routed by its hash, e.g. `#viz=SmallMultiplesForecastTempAnomaly&start=2026-10-20&days=4`,
  // or evergreen from tomorrow: `#startOffset=1&days=6`. Vizzes are listed in src/lib/forecastvizzes/.
  // Every other param goes straight to the component as a prop; ones it doesn't know are ignored.
  const { viz: vizId = DEFAULT_VIZ_ID, ...params } = Object.fromEntries(new URLSearchParams(window.location.hash.replace(/^#/, '')));
  const viz = isForecastVizId(vizId) ? FORECAST_VIZZES[vizId] : undefined;

  logStage('app starting', { viz: vizId, ...params });
</script>

<TypographyProvider>
  {#if viz}
    <SmallMultiplesForecast {...params} {viz} />
  {:else}
    <p>Unknown viz: {vizId}. Must be one of {FORECAST_VIZ_IDS.join(', ')}</p>
  {/if}
</TypographyProvider>

<style>
  /* The iframe must show the parent page through it. */
  :global(html, body) {
    background: transparent;
  }
</style>
