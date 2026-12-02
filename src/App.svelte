<script lang="ts">
  import SmallMultiplesForecastTemp from './components/SmallMultiplesForecastTemp/SmallMultiplesForecastTemp.svelte';
  import { TypographyProvider } from '@abcnews/components-storylab';

  // The iframe is routed by its hash, e.g. `#viz=SmallMultiplesForecastTemp&start=2026-10-20&days=4`,
  // or evergreen from tomorrow: `#startOffset=1&days=6`.
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const viz = params.get('viz') ?? 'SmallMultiplesForecastTemp';
  const [start, startOffset, days, show, hide, file, look, min, max] = [
    'start',
    'startOffset',
    'days',
    'show',
    'hide',
    'file',
    'look',
    'min',
    'max'
  ].map(name => params.get(name));

  /** A flag is on when present without a value (`#centreAttribution`) or set to `1`/`true`. Off when absent. */
  const readFlag = (name: string) => ['', '1', 'true'].includes(params.get(name)?.toLowerCase() ?? 'absent');
  const centreAttribution = readFlag('centreAttribution');
</script>

<TypographyProvider>
  {#if viz === 'SmallMultiplesForecastTemp'}
    <SmallMultiplesForecastTemp {start} {startOffset} {days} {show} {hide} {file} {look} {min} {max} {centreAttribution} />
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
