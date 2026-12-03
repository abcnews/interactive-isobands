/**
 * @file
 * Console logging for diagnosing embeds that stay blank in the wild.
 *
 * Every line starts `[isobands] [<frame ID>] +<ms since page start>` and carries its details as one JSON string, so a
 * reader's console export can be filtered and copied. Milestones, warnings and errors always log, as they
 * are few and are what a bug report needs. Per-panel detail only logs with `debug=1` in the hash or query.
 */

const PREFIX = '[isobands]';

/** How many milestones are kept for the boot watchdog in index.html. */
const MAX_STAGES = 50;

declare global {
  interface Window {
    /** Milestones reached so far, read by the boot watchdog in index.html to show where loading stopped. */
    __ISOBANDS_STAGES__?: string[];
  }
  /** Random five letter ID for this frame. Set by the boot script in index.html, or here when that didn't run. */
  var __ISOBANDS_FRAME_ID__: string | undefined;
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const createFrameId = () => Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

/**
 * Tells apart the lines from several embeds on one page, which all share the parent's console.
 * Shared with index.html's boot script through a global, so every line from one iframe has the same ID.
 */
export const frameId = (globalThis.__ISOBANDS_FRAME_ID__ ??= createFrameId());

export const isDebugLogging =
  typeof location !== 'undefined' && /(?:^|[#?&])debug=(?:1|true)(?:&|$)/.test(`${location.search}${location.hash}`);

/** Turns any thrown value into a short readable string. */
export const describeError = (error: unknown): string =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error);

/** JSON for the details, without throwing on anything that can't be stringified. */
const stringifyDetails = (details: unknown) => {
  if (details === undefined) return '';
  try {
    return ` ${JSON.stringify(details)}`;
  } catch {
    return ` ${String(details)}`;
  }
};

const formatLine = (message: string, details?: unknown) =>
  `${PREFIX} [${frameId}] +${Math.round(performance.now())}ms ${message}${stringifyDetails(details)}`;

/** Records a milestone for the boot watchdog. Workers have no `window`, so they skip this. */
const recordStage = (message: string) => {
  if (typeof window === 'undefined') return;
  const stages = (window.__ISOBANDS_STAGES__ ??= []);
  stages.push(message);
  if (stages.length > MAX_STAGES) stages.shift();
};

/** A step in loading the embed. Always logged. */
export const logStage = (message: string, details?: unknown) => {
  recordStage(message);
  console.info(formatLine(message, details));
};

/** Per-panel or per-job detail. Only logged with `debug=1`. */
export const logDebug = (message: string, details?: unknown) => {
  if (isDebugLogging) console.info(formatLine(message, details));
};

/** Something unexpected that the embed recovers from. Always logged. */
export const logWarning = (message: string, details?: unknown) => {
  recordStage(`warning: ${message}`);
  console.warn(formatLine(message, details));
};

/** A failure. Always logged. */
export const logError = (message: string, details?: unknown) => {
  recordStage(`error: ${message}`);
  console.error(formatLine(message, details));
};
