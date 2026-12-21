import { ANOMALY_LIMIT, ANOMALY_THRESHOLDS, anomalyColourAt, anomalyColours } from '../palettes.ts';
import { createGradientScale, createSteppedScale } from '../rastergrid.ts';
import { MAX_TEMPERATURE_FIRST_DATE } from './temperature.ts';
import type { ForecastViz } from './types.ts';

/**
 * Labels on the bucket edges (ANOMALY_THRESHOLDS, -7 … +7): odd degrees only, to keep the scale
 * uncluttered, signed with a true minus sign, and units on the last tick: −7 −5 −3 −1 +1 +3 +5 +7°C.
 * ±7 is the outermost edge; the open-ended end swatches (arrows) are 7 and beyond.
 */
const LEGEND_TICKS = ANOMALY_THRESHOLDS.map((degree, i, all) => {
  if (degree % 2 === 0) return '';
  const label = `${degree > 0 ? '+' : '−'}${Math.abs(degree)}`;
  return i === all.length - 1 ? `${label}°C` : label;
});

/**
 * How far the forecast high is from the 1961-1990 average for that day of the year, after removing
 * the forecast model's own average difference from ERA5 (scripts-ecmwf's forecast/03.anomaly.mjs).
 */
export const anomalyViz: ForecastViz = {
  label: 'Temperature anomaly',
  folder: 'ifs-mx2t-anomaly',
  // Made from the max temperature forecasts, so it starts with them.
  firstDate: MAX_TEMPERATURE_FIRST_DATE,
  titlePrefix: 'Temperature anomaly forecast',
  mapDescription: 'how far forecast maximum temperatures are from the 1961–1990 average',
  tableDescription: 'approximate difference from the 1961–1990 average maximum temperature in capital cities',
  highestLabel: 'Warmest compared with usual',
  lowestLabel: 'Coolest compared with usual',
  signed: true,
  colourScale: (mode, smooth) =>
    smooth
      ? createGradientScale([-ANOMALY_LIMIT, ANOMALY_LIMIT], anomalyColourAt(mode))
      : createSteppedScale(ANOMALY_THRESHOLDS, anomalyColours(mode)),
  // One swatch per 1°C bucket from -7 to +7, plus an open-ended swatch at each end for past ±7.
  legend: mode => ({
    swatches: anomalyColours(mode).map(colour => ({ colour })),
    betweenTicks: LEGEND_TICKS,
    startAnnotation: 'Colder',
    endAnnotation: 'Hotter'
  }),
  // Copernicus asks for this wording when its data is modified.
  extraAttribution: {
    before: 'The 1961–1990 average is from',
    linkText: 'ERA5',
    href: 'https://cds.climate.copernicus.eu/datasets/derived-era5-single-levels-daily-statistics',
    after: ' and contains modified Copernicus Climate Change Service information.'
  }
};
