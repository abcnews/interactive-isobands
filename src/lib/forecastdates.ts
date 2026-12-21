export const DATA_BASE_URL = 'https://abcnewsdata.sgp1.digitaloceanspaces.com/service-ecmwf-gridded-forecasts';

/** Forecast folders run up to this many days after today (a 6 day forecast). Each viz has its own first date, see `ForecastViz.firstDate`. */
export const DAYS_AHEAD = 6;
/** Days an embed shows when `days` isn't set: 3 columns x 2 rows on desktop, 2 x 3 on mobile. */
export const DEFAULT_FORECAST_DAYS = 6;
export const TIME_ZONE = 'Australia/Sydney';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether the text is shaped like YYYY-MM-DD. Doesn't check the date exists (e.g. 2026-02-31). */
export const isIsoDate = (text: string) => ISO_DATE.test(text);

/** Today's date in Sydney as YYYY-MM-DD, regardless of the browser's own time zone. */
export const todayInSydney = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Whole days from `from` to `to` (negative when `to` is earlier), NaN if either is invalid.
 * Midnight UTC has no DST, so every day is exactly MS_PER_DAY long.
 */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY);

// ---------------------------------------------------------------------------
// Date labels
// ---------------------------------------------------------------------------

/**
 * The pieces every date label is built from, e.g. Sunday / October / 18. Read at noon UTC
 * so the label stays on the right calendar day in any browser time zone.
 */
const dateParts = (ymd: string) => {
  const date = new Date(`${ymd}T12:00:00Z`);
  const format = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-AU', { ...options, timeZone: 'UTC' });
  return {
    weekday: format({ weekday: 'long' }),
    shortWeekday: format({ weekday: 'short' }),
    month: format({ month: 'long' }),
    shortMonth: format({ month: 'short' }),
    day: date.getUTCDate()
  };
};

/** A YYYY-MM-DD date as "Sun Oct 18": short enough to fit on one line above a small panel. */
export const formatPanelDate = (ymd: string) => {
  const { shortWeekday, shortMonth, day } = dateParts(ymd);
  return `${shortWeekday} ${shortMonth} ${day}`;
};

/** A YYYY-MM-DD date as "Sunday October 18", for alt text where screen readers want whole words. */
export const formatFullDate = (ymd: string) => {
  const { weekday, month, day } = dateParts(ymd);
  return `${weekday} ${month} ${day}`;
};

/** A YYYY-MM-DD date moved by a whole number of days (negative goes back). */
export const addDays = (ymd: string, days: number) =>
  // Midnight UTC has no DST, so every day is exactly MS_PER_DAY long.
  new Date(new Date(`${ymd}T00:00:00Z`).getTime() + days * MS_PER_DAY).toISOString().slice(0, 10);

/** Every available date from `firstDate` (which differs between datasets) to today + DAYS_AHEAD, inclusive. */
export const availableDates = (today: string, firstDate: string) => {
  const dayCount = Math.max(0, daysBetween(firstDate, addDays(today, DAYS_AHEAD)) + 1);
  return Array.from({ length: dayCount }, (_, i) => addDays(firstDate, i));
};

/**
 * Turns a requested `start` and `days` into a run of consecutive dates that all have data.
 * Why clamp rather than reject: a stale or hand-edited embed URL should still show a map,
 * not a blank frame. An unparseable start means "today"; a start outside the available
 * range is moved to the nearest edge; the run is shortened so it never passes the last date.
 *
 * `startOffset` exists for evergreen embeds: `startOffset=1` always starts on the day after the
 * reader views it, where a fixed `start` would go stale. It moves "today" by n days, so it only
 * applies when there is no valid `start`; a fixed date wins because it is the more specific ask.
 */
export const resolveDateRange = ({
  start,
  startOffset,
  days,
  defaultDays,
  today = todayInSydney(),
  firstDate
}: {
  start?: string | null;
  /** Whole days to add to today (negative goes back) when `start` is not set. Defaults to 0. */
  startOffset?: string | null;
  days?: string | null;
  defaultDays: number;
  today?: string;
  /** First date with data, which differs between vizzes. */
  firstDate: string;
}) => {
  const dates = availableDates(today, firstDate);
  const [first, last] = [dates[0], dates[dates.length - 1]];

  const isValidStart = !!start && isIsoDate(start) && !Number.isNaN(Date.parse(`${start}T00:00:00Z`));
  const offsetDays = Math.trunc(Number(startOffset ?? 0));
  const relativeStart = addDays(today, Number.isFinite(offsetDays) ? offsetDays : 0);
  const requestedStart = isValidStart ? start : relativeStart;
  const clampedStart = requestedStart < first ? first : requestedStart > last ? last : requestedStart;

  const requestedDays = Math.floor(Number(days ?? defaultDays));
  const wantedDays = Number.isFinite(requestedDays) && requestedDays >= 1 ? requestedDays : defaultDays;
  // slice stops at the end of the array, so the run is shortened rather than running past the last date.
  const startIndex = dates.indexOf(clampedStart);
  return dates.slice(startIndex, startIndex + wantedDays);
};
