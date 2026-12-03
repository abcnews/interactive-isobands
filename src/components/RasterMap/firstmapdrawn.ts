import { logStage } from '../../lib/log.ts';

let hasDrawnAMap = false;

/** Logs a milestone for the first map drawn on the page only, so every embed's log shows it got that far without a line per panel. */
export const markFirstMapDrawn = (details: Record<string, unknown>) => {
  if (hasDrawnAMap) return;
  hasDrawnAMap = true;
  logStage('first map drawn', details);
};
