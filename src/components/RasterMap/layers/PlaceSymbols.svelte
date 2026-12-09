<script lang="ts">
  import type { PositionedPlace } from '../../../lib/places.ts';

  interface Props {
    /** Places to mark, positioned in the layout's pixel space. */
    places: PositionedPlace[];
    /** Layout pixels per CSS pixel, so the dots and their shadow stay the same on-screen size as the SVG scales. */
    layoutPixelsPerCssPixel: number;
    /** Must be unique on the page, as other panels define the same filter. */
    filterId: string;
  }

  let { places, layoutPixelsPerCssPixel, filterId }: Props = $props();

  // ---- Sizes, in CSS pixels ----

  /** Dot diameter. */
  const SYMBOL_WIDTH = 6;
  /**
   * The Figma "LabelGlow" effect: `box-shadow: 0 0 1px 0, 0 0 1px 0, 0 0 2px 0, 0 0 2px 0`, each in full
   * colour. Each blur is drawn twice to make the glow denser. A CSS blur radius is twice the SVG standard deviation.
   */
  const GLOW_BLURS = [1, 2];

  const radius = $derived((SYMBOL_WIDTH / 2) * layoutPixelsPerCssPixel);
  const glowDeviations = $derived(GLOW_BLURS.map(blur => (blur / 2) * layoutPixelsPerCssPixel));
</script>

<!--
  Goes inside the map's <svg>. The LabelGlow halo (black on light pages, white on dark) edges each dot instead
  of an outline. Decorative, like the lines, as the map has alt text.
-->
<g class="place-symbols" aria-hidden="true" filter="url(#{filterId})">
  <defs>
    <!-- Region in user space so the glow is never clipped, however small or few the dots. -->
    <filter id={filterId} filterUnits="userSpaceOnUse" x="-100%" y="-100%" width="300%" height="300%">
      <!-- The dots' shape in the glow colour, blurred once per size. -->
      <feFlood class="glow-colour" result="colour" />
      <feComposite in="colour" in2="SourceAlpha" operator="in" result="silhouette" />
      {#each glowDeviations as deviation, i (i)}
        <feGaussianBlur in="silhouette" stdDeviation={deviation} result="glow-{i}" />
      {/each}
      <!-- Stacked like the box-shadow list: every glow twice, then the dots on top. -->
      <feMerge>
        {#each glowDeviations as _, i (i)}
          <feMergeNode in="glow-{i}" />
          <feMergeNode in="glow-{i}" />
        {/each}
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  {#each places as { name, x, y } (name)}
    <circle cx={x} cy={y} r={radius} />
  {/each}
</g>

<style>
  .place-symbols {
    --symbol-colour: #000;
    --symbol-glow-colour: #fff;
    :global([data-scheme='dark']) & {
      --symbol-colour: #fff;
      --symbol-glow-colour: #000;
    }
    circle {
      stroke: var(--symbol-colour);
      stroke-width: 1px;
      fill: transparent;
      vector-effect: non-scaling-stroke;
    }
  }

  .glow-colour {
    flood-color: var(--symbol-glow-colour);
  }
</style>
