import type { ColourMode } from '@abcnews/palette';
import type { ColourScale } from '../rastergrid.ts';

/** The legend above the maps (see `ModularLegend`). */
export type ForecastLegend = {
  /** One per colour band, coolest first. `text` is centred over its swatch. */
  swatches: { colour: string; text?: string }[];
  /** Labels on the boundaries between swatches instead of over them (swatches.length - 1 items). */
  betweenTicks?: string[];
  startAnnotation: string;
  endAnnotation: string;
};

/**
 * Everything that differs between the forecast vizzes. `SmallMultiplesForecast` draws any of
 * them: the maps, legend, dates and screen reader text all come from here.
 */
export type ForecastViz = {
  /** Shown in the weather builder's viz picker. */
  label: string;
  /** Folder in DATA_BASE_URL holding <YYYY-MM-DD>/<file>.tiff. */
  folder: string;
  /** First date with a folder. Earlier requested dates are moved up to it. */
  firstDate: string;
  /** Start of the title; the dates are added after it, e.g. "High-temperature forecast for the next week". */
  titlePrefix: string;
  /** What each map shows, for its alt text: "Map of <mapDescription> across Australia for …". */
  mapDescription: string;
  /** The screen reader table's caption, after the title. */
  tableDescription: string;
  /** Labels for the places with the highest and lowest values, in each map's alt text. */
  highestLabel: string;
  lowestLabel: string;
  /** Show a + on values above zero in the screen reader text, for differences such as anomalies. */
  signed: boolean;
  /** The map colours for a colour scheme. `smooth` blends between colours instead of stepped bands. */
  colourScale: (mode: ColourMode, smooth: boolean) => ColourScale;
  legend: (mode: ColourMode) => ForecastLegend;
  /** Extra attribution after the ECMWF credit, e.g. the source of a baseline: `<before> <a>linkText</a><after>`. */
  extraAttribution?: { before: string; linkText: string; href: string; after: string };
};
