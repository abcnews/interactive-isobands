<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Attribution text and links */
    children: Snippet;
    /** Centre the text and balance its line lengths. Off by default, as attributions normally sit left-aligned. */
    centre?: boolean;
  }

  let { children, centre = false }: Props = $props();
</script>

<p class="abc-attribution" class:abc-attribution--centre={centre}>{@render children()}</p>

<style>
  /* ABC "Text Regular/xs"; colours are inherited so the host page controls them. */
  .abc-attribution {
    box-sizing: border-box;
    margin: 0;
    color: inherit;
    font-family: abcsans, 'fallback sans', sans-serif;
    font-size: 12px;
    font-weight: 400;
    line-height: 1.35;

    :global(a) {
      color: inherit;
      text-decoration: none;
    }

    :global(a:hover) {
      text-decoration: underline;
    }
  }

  .abc-attribution--centre {
    text-align: center;
    text-wrap: balance;
  }
</style>
