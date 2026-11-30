<script lang="ts" module>
  /** Which side of the symbol the text sits on. */
  export type PlaceLabelAlign = 'left' | 'right';
</script>

<script lang="ts">
  interface Props {
    /** Place name, e.g. "Brisbane". */
    label: string;
    /** `right` puts the text to the right of the symbol, `left` to its left. */
    align?: PlaceLabelAlign;
    /** Horizontal position of the symbol's centre, from the left of the nearest positioned ancestor. Number = px; strings are any CSS length. */
    x: number | string;
    /** Vertical position of the symbol's centre, from the top of the nearest positioned ancestor. See `x`. */
    y: number | string;
    /** Show the name beside the symbol. When false, only the symbol is drawn. */
    showText?: boolean;
  }

  let { label, align = 'right', x, y, showText = true }: Props = $props();

  /** Drawn size of the round marker, in CSS px. */
  const SYMBOL_WIDTH = 6;

  const toLength = (value: number | string) => (typeof value === 'number' ? `${value}px` : value);
</script>

<!-- Decorative on a map that already has alt text, so hidden from screen readers like the lines. -->
<div class="place-label" aria-hidden="true" data-align={align} style:left={toLength(x)} style:top={toLength(y)} style:--symbol-width="{SYMBOL_WIDTH}px">
  <span class="symbol"></span>
  {#if showText}
    <span class="text">{label}</span>
  {/if}
</div>

<style>
  /* ---- Placement ----
     The wrapper's top-left sits on (x, y); the transform moves the symbol's centre onto that point.
     Left-aligned labels reverse the row, so the symbol is at the right end instead. */
  .place-label {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 6px;
    pointer-events: none;
    white-space: nowrap;
    transform: translate(calc(var(--symbol-width) / -2), -50%);

    &[data-align='left'] {
      flex-direction: row-reverse;
      transform: translate(calc(-100% + var(--symbol-width) / 2), -50%);
    }
  }

  /* ---- Symbol ----
     Light pages: white dot, dark outline. Dark pages: black dot, white outline.
     Plain CSS rather than the dataviz Symbol, so the colours don't depend on recolouring fetched artwork. */
  .symbol {
    --symbol-fill: #fff;
    --symbol-outline: #000;
    @media (prefers-color-scheme: dark) {
      --symbol-fill: #000;
      --symbol-outline: #fff;
    }

    flex: none;
    box-sizing: border-box;
    width: var(--symbol-width);
    height: var(--symbol-width);
    border: 1px solid var(--symbol-outline);
    border-radius: 50%;
    background: var(--symbol-fill);
  }

  /* ---- Text: "Marker Regular/sm" with the "LabelGlow" halo ---- */
  .text {
    --text-colour: var(--Text-text-primary, #000);
    --glow-colour: var(--ForegroundInverse, #fff);
    @media (prefers-color-scheme: dark) {
      --text-colour: var(--Text-text-primary, #fff);
      --glow-colour: var(--ForegroundInverse, #000);
    }

    color: var(--text-colour);
    text-wrap-style: balance;
    font-feature-settings: 'ss01' on;
    text-shadow:
      0 0 1px var(--glow-colour),
      0 0 1px var(--glow-colour),
      0 0 2px var(--glow-colour),
      0 0 2px var(--glow-colour);
    font-family: 'ABC Sans Nova', sans-serif;
    font-size: 14px;
    /* Mobile: same breakpoint SmallMultiples uses for its tighter grid. */
    @media (max-width: 480px) {
      font-size: 12px;
    }
    font-style: normal;
    font-weight: 400;
    line-height: 100%;
    letter-spacing: 0.42px;
  }
</style>
