import { ColourMode, SequentialPalette, getSequentialSteppedPalette } from '@abcnews/palette';
import { rgb } from 'd3-color';
import { createSubscriber } from 'svelte/reactivity';

/**
 * Re-runs readers when `data-scheme` on <html> changes. That attribute is the source of truth for
 * the scheme: initDarkModeIframe (see colourscheme.ts) sets it from the parent page.
 */
const subscribeToScheme = createSubscriber(update => {
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, { attributeFilter: ['data-scheme'] });
  return () => observer.disconnect();
});

export const colourScheme = {
  get mode() {
    subscribeToScheme();
    return document.documentElement.dataset.scheme === 'dark' ? ColourMode.Dark : ColourMode.Light;
  }
};

/**
 * "Summer heat": a stepped (not interpolated) red palette.
 * Colours are [grey, 25-30, 30-35, 35-40, 40-45, 45+]; anything under 25 gets the grey.
 */
export const SUMMER_HEAT_THRESHOLDS = [25, 30, 35, 40, 45];

export const summerHeatColours = (mode: ColourMode) =>
  getSequentialSteppedPalette(SUMMER_HEAT_THRESHOLDS.length, SequentialPalette.Red, mode);

/**
 * Summer heat for the given colour mode. Dark mode needs its own steps (not just the light ones)
 * so the greys and reds keep their contrast against a dark page.
 */
export const createSummerHeatPalette = (mode: ColourMode) => {
  const colours = summerHeatColours(mode);
  return (value: number): string => {
    const step = SUMMER_HEAT_THRESHOLDS.filter((t) => value >= t).length;
    return colours[Math.min(step, colours.length - 1)];
  };
};

/** Colour for values outside a custom min/max: the grey the Summer heat palette uses below its first threshold. */
export const OUT_OF_RANGE_COLOUR = summerHeatColours(ColourMode.Light)[0];

export const summerHeatPalette = createSummerHeatPalette(ColourMode.Light);

/**
 * Temperature anomaly: a diverging palette of 8 cools and 8 warms, one per 1°C bucket:
 * -7 and below, -7 to -6 … -1 to 0, 0 to 1 … 6 to 7, 7 and above. Zero is a bucket edge, not a
 * bucket, so the stepped bands have no neutral; the grey is only used by the smooth look, at exactly 0.
 * Ordered coolest to warmest in both modes (dark mode's extremes are the brightest, so they stand
 * out against a dark page).
 */
const ANOMALY_COOL_WARM: Record<ColourMode, { cool: string[]; zero: string; warm: string[] }> = {
  [ColourMode.Light]: {
    cool: ['#281D8C', '#3B3F9F', '#4C5CAD', '#5D78B6', '#7393BE', '#8BADC6', '#ABC5D0', '#CEDCDF'],
    zero: '#F2F2F2',
    warm: ['#EDD4C7', '#E3B7AA', '#D59A92', '#C57E7D', '#B3616A', '#9E4459', '#852848', '#67062B']
  },
  [ColourMode.Dark]: {
    cool: ['#C1FAFF', '#8AE1FD', '#71C4F1', '#65A6DB', '#5E89BF', '#556D9E', '#4B5375', '#39394A'],
    zero: '#1C1C1C',
    warm: ['#4C3439', '#75474F', '#9D5A61', '#C36F6F', '#E5867B', '#FBA491', '#FEC9B6', '#FFECE2']
  }
};

/** The outermost bucket edges are ±ANOMALY_LIMIT °C; values past either edge get the end colour. */
export const ANOMALY_LIMIT = 7;

/** The 16 stepped anomaly colours, one per bucket: below -7, -7 to -6 … 6 to 7, 7 and above. */
export const anomalyColours = (mode: ColourMode) => {
  const { cool, warm } = ANOMALY_COOL_WARM[mode];
  return [...cool, ...warm];
};

/**
 * Bucket edges on whole degrees (-7 … +7). Each bucket includes its lower edge, so 0 to 1 is
 * 0 <= value < 1 (the same as flooring), and the outer buckets take everything past ±7.
 */
export const ANOMALY_THRESHOLDS = Array.from({ length: 2 * ANOMALY_LIMIT + 1 }, (_, i) => i - ANOMALY_LIMIT);

/**
 * A colour for any value, for the smooth look (sampled by `createGradientScale` across ±7). Each
 * bucket's colour sits on the bucket's middle (-6.5 … -0.5, +0.5 … +6.5), the open-ended outer
 * colours sit on ±7, the grey sits on 0, and colours blend in between. Past ±7 the end colours hold.
 */
export const anomalyColourAt = (mode: ColourMode) => {
  const { cool, zero, warm } = ANOMALY_COOL_WARM[mode];
  const colours = [...cool, zero, ...warm].map(colour => rgb(colour));
  const positions = [
    ...cool.map((_, i) => (i === 0 ? -ANOMALY_LIMIT : i - ANOMALY_LIMIT - 0.5)),
    0,
    ...warm.map((_, i) => (i === warm.length - 1 ? ANOMALY_LIMIT : i + 0.5))
  ];
  return (value: number): string => {
    const clamped = Math.min(Math.max(value, positions[0]), positions.at(-1)!);
    const index = Math.min(Math.max(positions.findLastIndex(position => position <= clamped), 0), positions.length - 2);
    const [from, to] = [colours[index], colours[index + 1]];
    const amount = (clamped - positions[index]) / (positions[index + 1] - positions[index]);
    const mix = (a: number, b: number) => a + (b - a) * amount;
    return rgb(mix(from.r, to.r), mix(from.g, to.g), mix(from.b, to.b)).formatHex();
  };
};
