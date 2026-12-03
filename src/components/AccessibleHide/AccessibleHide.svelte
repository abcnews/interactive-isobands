<script lang="ts">
  /**
   * @file Copied from `AccessibleHide` in interactive-time-series-weather.
   * Hides its children visually but keeps them for screen readers. Wraps them in a block `div`
   * because `overflow` and a fixed size don't apply to some boxes, e.g. a `<table>`, which
   * would stay visible if the class were put on it directly.
   */
  import type { Snippet } from 'svelte';

  interface Props {
    children: Snippet;
  }

  let { children }: Props = $props();
</script>

<div class="sr-only">
  {@render children()}
</div>

<style lang="scss">
  .sr-only {
    clip: rect(1px, 1px, 1px, 1px);
    clip-path: inset(50%);
    height: 1px;
    width: 1px;
    margin: -1px;
    overflow: hidden;
    padding: 0;
    position: absolute;
  }
</style>
