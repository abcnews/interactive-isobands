import { withAbortTimeout } from './timeout.ts';

/**
 * Longest a GeoTIFF download may take, body included. Without a limit, a stalled connection never
 * settles, so the caller's retry never runs and the panel stays blank with nothing logged.
 */
export const GEOTIFF_FETCH_TIMEOUT_MS = 20_000;

/**
 * Fetches a GeoTIFF's bytes. Anything other than 200 is a failure: 3xx that wasn't followed, 4xx, 5xx,
 * and 204/206 which succeed per `response.ok` but don't carry a full GeoTIFF.
 */
export const fetchGeotiff = (url: string, signal?: AbortSignal, timeoutMs = GEOTIFF_FETCH_TIMEOUT_MS): Promise<ArrayBuffer> =>
  withAbortTimeout({ timeoutMs, signal }, async timedSignal => {
    const response = await fetch(url, { signal: timedSignal });
    if (response.status !== 200) {
      const reason = response.statusText ? ` ${response.statusText}` : '';
      throw new Error(`server responded with ${response.status}${reason}`);
    }

    const data = await response.arrayBuffer();
    if (!data.byteLength) throw new Error('the response was empty');
    return data;
  });
