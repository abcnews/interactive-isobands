import { SequentialPalette, createContinuousScale } from '@abcnews/palette';
import { SUMMER_HEAT_THRESHOLDS, summerHeatColours } from '../palettes.ts';
import { createGradientScale, createSteppedScale } from '../rastergrid.ts';
import type { ForecastViz } from './types.ts';

/**
 * The smooth gradient runs across the same thresholds as the bands (25 to 45°C). Fixed rather than
 * configurable, because the legend's labels are the thresholds and must match the map.
 */
const GRADIENT_DOMAIN: [number, number] = [SUMMER_HEAT_THRESHOLDS[0], SUMMER_HEAT_THRESHOLDS.at(-1)!];

/** Units on the last tick only, to keep the scale uncluttered: 25 30 35 40 45°C. */
const LEGEND_TICKS = SUMMER_HEAT_THRESHOLDS.map((threshold, i, all) => (i === all.length - 1 ? `${threshold}°C` : `${threshold}`));

/**
 * First day of the maximum 2 m temperature data (ECMWF mx2t3/mx2t6), from scripts-ecmwf's daily-fetch.sh.
 * Days run from 04:00 to 04:00 AEST, so the previous evening's heat isn't counted.
 */
export const MAX_TEMPERATURE_FIRST_DATE = '2026-12-22';

/** Forecast high temperatures on the "Summer heat" palette. */
export const maxTemperatureViz: ForecastViz = {
  label: 'High temperature',
  folder: 'ifs-mx2t-4am',
  firstDate: MAX_TEMPERATURE_FIRST_DATE,
  title: 'High temperature forecast',
  mapDescription: 'forecast maximum temperatures',
  tableDescription: 'approximate maximum temperatures in capital cities',
  highestLabel: 'Hottest capital city',
  lowestLabel: 'Coolest',
  signed: false,
  colourScale: (mode, smooth) =>
    smooth
      ? createGradientScale(GRADIENT_DOMAIN, createContinuousScale(SequentialPalette.Red, mode, GRADIENT_DOMAIN))
      : createSteppedScale(SUMMER_HEAT_THRESHOLDS, summerHeatColours(mode)),
  // Grey for under 25, then one red per band. Labels sit on the boundaries; both ends are open-ended.
  legend: mode => ({
    swatches: summerHeatColours(mode).map(colour => ({ colour })),
    betweenTicks: LEGEND_TICKS,
    startAnnotation: 'Cooler',
    endAnnotation: 'Hotter'
  })
};
