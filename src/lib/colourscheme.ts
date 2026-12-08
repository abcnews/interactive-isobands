/**
 * @file
 * Sets the iframe's colour scheme before anything mounts. Imported first by iframe.ts.
 *
 * `initDarkModeIframe` writes `data-scheme="light|dark"` on <html> (from the parent's postMessage,
 * Odyssey's `dark=` URL param, or `prefers-color-scheme`) and keeps it up to date. That attribute is
 * the source of truth: CSS targets `[data-scheme='dark']`, and palettes.ts reads it for JS colours.
 */
import { initDarkModeIframe } from '@abcnews/components-storylab';

initDarkModeIframe();
