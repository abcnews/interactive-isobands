<script lang="ts">
  import SmallMultiplesForecastTemp from './components/SmallMultiplesForecastTemp/SmallMultiplesForecastTemp.svelte';
  import { TypographyProvider } from '@abcnews/components-storylab';
  import { logStage } from './lib/log.ts';

  // The iframe is routed by its hash, e.g. `#viz=SmallMultiplesForecastTemp&start=2026-10-20&days=4`,
  // or evergreen from tomorrow: `#startOffset=1&days=6`.
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const viz = params.get('viz') ?? 'SmallMultiplesForecastTemp';
  const [start, startOffset, days, show, hide, file, look, region] = [
    'start',
    'startOffset',
    'days',
    'show',
    'hide',
    'file',
    'look',
    'region'
  ].map(name => params.get(name));

  logStage('app starting', { viz, start, startOffset, days, show, hide, file, look, region });
</script>

<TypographyProvider>
  {#if viz === 'SmallMultiplesForecastTemp'}
    <SmallMultiplesForecastTemp {start} {startOffset} {days} {show} {hide} {file} {look} {region} />
  {:else}
    <p>Unknown viz: {viz}</p>
  {/if}
</TypographyProvider>

<style>
  /* The iframe must show the parent page through it. */
  :global(html, body) {
    background: transparent;
  }
</style>
