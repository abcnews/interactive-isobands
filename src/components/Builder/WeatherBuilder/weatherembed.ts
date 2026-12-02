import { DEFAULT_FORECAST_DAYS, addDays, formatPanelDate } from '../../../lib/forecastdates.ts';
import { booleanCodec, enumCodec, numberCodec, type Codec, type HashSchema } from '../hashstore.svelte.ts';

/*
 * Turns the weather builder's settings into the iframe's URL hash (see `App.svelte` and the README).
 * Anything left at the iframe's own default is left out, so embed URLs stay short and pick up
 * future changes to those defaults.
 */

/**
 * The published iframe. `1.x.x-latest` always points at the newest 1.x release, so embeds pick up
 * fixes without being re-made. `abcnewsembedheight=1` asks Odyssey to size the iframe to its content.
 */
export const LIVE_IFRAME_URL = 'https://www.abc.net.au/dat/news/live-iframes/interactive-isobands/1.x.x-latest.html?abcnewsembedheight=1';

/** Items the iframe can show or hide, in its `show`/`hide` names. */
export const EMBED_ITEMS = ['TITLE', 'LEGEND', 'DATES', 'ATTRIBUTION'] as const;
export type EmbedItem = (typeof EMBED_ITEMS)[number];

/** `realtime`: always starts relative to the reader's today. `range`: fixed dates that never change. */
export type DateMode = 'realtime' | 'range';
export type Look = 'stepped' | 'smooth';

export type WeatherEmbedSettings = {
  dateMode: DateMode;
  /** Realtime only: days after today to start, e.g. 1 for tomorrow. Negative starts in the past. */
  startOffset: number;
  /** Realtime only: number of days shown. */
  days: number;
  /** Range only: first and last day, YYYY-MM-DD. */
  start: string;
  end: string;
  showTitle: boolean;
  showLegend: boolean;
  showDates: boolean;
  showAttribution: boolean;
  look: Look;
  /** Show the whole world (global data, Equal Earth projection) instead of Australia. */
  wholeWorld: boolean;
};

/** The iframe's own defaults; settings equal to these are left out of the embed URL. */
const IFRAME_DEFAULTS = {
  startOffset: 0,
  days: DEFAULT_FORECAST_DAYS
};

/** Builder defaults: an evergreen embed starting today, with everything shown. */
export const createDefaultSettings = (today: string): WeatherEmbedSettings => ({
  dateMode: 'realtime',
  startOffset: IFRAME_DEFAULTS.startOffset,
  days: IFRAME_DEFAULTS.days,
  start: today,
  end: addDays(today, IFRAME_DEFAULTS.days - 1),
  showTitle: true,
  showLegend: true,
  showDates: true,
  showAttribution: true,
  look: 'stepped',
  wholeWorld: false
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const dateCodec: Codec<string> = {
  decode: raw => (ISO_DATE.test(raw) ? raw : undefined),
  encode: value => (ISO_DATE.test(value) ? value : undefined)
};

/** How the builder's own URL hash stores these settings, so a configured builder can be shared. */
export const weatherSettingsSchema: HashSchema<WeatherEmbedSettings> = {
  dateMode: enumCodec<DateMode>(['realtime', 'range']),
  startOffset: numberCodec,
  days: numberCodec,
  start: dateCodec,
  end: dateCodec,
  showTitle: booleanCodec,
  showLegend: booleanCodec,
  showDates: booleanCodec,
  showAttribution: booleanCodec,
  look: enumCodec<Look>(['stepped', 'smooth']),
  wholeWorld: booleanCodec
};

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** Days from `start` to `end`, counting both. 0 when `end` is before `start` or either date is invalid. */
export const inclusiveDays = (start: string, end: string): number => {
  const days = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / MS_PER_DAY) + 1;
  return Number.isFinite(days) && days > 0 ? days : 0;
};

/** A whole number, or the fallback when the value isn't one (e.g. an emptied number field gives null). */
const wholeOr = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : fallback);

/** Repairs half-edited number fields so the embed URL never says `days=null`. Days are at least 1. */
export const normaliseSettings = (settings: WeatherEmbedSettings): WeatherEmbedSettings => ({
  ...settings,
  startOffset: wholeOr(settings.startOffset, IFRAME_DEFAULTS.startOffset),
  days: Math.max(1, wholeOr(settings.days, IFRAME_DEFAULTS.days))
});

/** "today", "tomorrow", "in 2 days"… */
const relativeDays = new Intl.RelativeTimeFormat('en-AU', { numeric: 'auto' });

/** A realtime start offset as relative time plus the date it lands on today, e.g. "Tomorrow (Thu Dec 3)". */
export const describeStartOffset = (offset: number, today: string): string => {
  const relative = relativeDays.format(offset, 'day');
  return `${relative[0].toUpperCase()}${relative.slice(1)} (${formatPanelDate(addDays(today, offset))})`;
};

/** The settings as iframe hash parameters, leaving out anything at the iframe's default. */
export const buildEmbedParams = (settings: WeatherEmbedSettings): URLSearchParams => {
  const { dateMode, startOffset, days, start, end, look, wholeWorld } = settings;
  const params = new URLSearchParams();

  // ---- Dates ----
  if (dateMode === 'range') {
    params.set('start', start);
    params.set('days', String(inclusiveDays(start, end)));
  } else {
    if (startOffset !== IFRAME_DEFAULTS.startOffset) params.set('startOffset', String(startOffset));
    if (days !== IFRAME_DEFAULTS.days) params.set('days', String(days));
  }

  // ---- Visible items ----
  const shown: Record<EmbedItem, boolean> = {
    TITLE: settings.showTitle,
    LEGEND: settings.showLegend,
    DATES: settings.showDates,
    ATTRIBUTION: settings.showAttribution
  };
  const hidden = EMBED_ITEMS.filter(item => !shown[item]);
  if (hidden.length) params.set('hide', hidden.join('|'));

  // ---- Look ----
  if (look === 'smooth') params.set('look', 'smooth');
  if (wholeWorld) params.set('region', 'world');

  return params;
};

/** The full embed URL: the iframe page plus the settings as its hash. */
export const buildEmbedUrl = (settings: WeatherEmbedSettings, iframePageUrl: string): string => {
  const hash = buildEmbedParams(settings).toString();
  return hash ? `${iframePageUrl}#${hash}` : iframePageUrl;
};
