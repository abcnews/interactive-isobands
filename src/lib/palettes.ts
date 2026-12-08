import { ColourMode, SequentialPalette, getSequentialSteppedPalette } from '@abcnews/palette';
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
