import { anomalyViz } from './anomaly.ts';
import { maxTemperatureViz } from './temperature.ts';
import type { ForecastViz } from './types.ts';

export type { ForecastLegend, ForecastViz } from './types.ts';

/**
 * Every forecast viz, keyed by its `viz` hash param. Add a viz with its own file here.
 * `SmallMultiplesForecastTemp` is the original name, kept so existing embed URLs still resolve.
 */
export const FORECAST_VIZZES = {
  SmallMultiplesForecastTemp: maxTemperatureViz,
  SmallMultiplesForecastTempAnomaly: anomalyViz
} satisfies Record<string, ForecastViz>;

export type ForecastVizId = keyof typeof FORECAST_VIZZES;

export const FORECAST_VIZ_IDS = Object.keys(FORECAST_VIZZES) as ForecastVizId[];

/** What the iframe shows without a `viz` param, as embeds made before `viz` expect. */
export const DEFAULT_VIZ_ID: ForecastVizId = 'SmallMultiplesForecastTemp';

// Object.hasOwn, not `in`: `in` also matches inherited names such as "toString".
export const isForecastVizId = (id: string): id is ForecastVizId => Object.hasOwn(FORECAST_VIZZES, id);
