<script module lang="ts">
  import { DAYS_AHEAD, addDays, formatPanelDate, resolveDateRange, todayInSydney } from '../../../lib/forecastdates.ts';
  import { FORECAST_VIZ_IDS, FORECAST_VIZZES } from '../../../lib/forecastvizzes/index.ts';
  import { createHashStore } from '../hashstore.svelte.ts';
  import { LIVE_IFRAME_URL, buildEmbedUrl, createDefaultSettings, describeStartOffset, inclusiveDays, normaliseSettings, weatherSettingsSchema } from './weatherembed.ts';

  // Module scope: the store registers window listeners, so it's created once however many times this mounts.
  const today = todayInSydney();
  const settings = createHashStore(weatherSettingsSchema, createDefaultSettings(today));

  /**
   * The preview loads the live iframe, except on the dev server, where it loads the local iframe page
   * (beside the builder folder: `…/builder/` → `…/index.html`) so unreleased changes show up.
   * The copied embed URL always uses the live iframe.
   */
  const PREVIEW_PAGE_URL = import.meta.env.DEV ? new URL('../index.html', window.location.href).toString() : LIVE_IFRAME_URL;

  /** Furthest ahead a realtime embed can start, in days. Forecasts run DAYS_AHEAD days, so the last step shows just the final day. */
  const MAX_START_OFFSET = 7;
  /** Every day with a forecast, today included. */
  const MAX_DAYS = DAYS_AHEAD + 1;
  const LAST_DATE = addDays(today, DAYS_AHEAD);
</script>

<script lang="ts">
  import { BuilderFrame } from '@abcnews/components-builder';

  // ---- Embed URL ----

  const embedSettings = $derived(normaliseSettings($settings));
  const embedUrl = $derived(buildEmbedUrl(embedSettings, LIVE_IFRAME_URL));
  const previewUrl = $derived(buildEmbedUrl(embedSettings, PREVIEW_PAGE_URL));

  /** Each viz's data starts on its own date. */
  const firstDate = $derived(FORECAST_VIZZES[embedSettings.viz].firstDate);

  // ---- What the embed shows today ----

  /** The days asked for, before the iframe clamps them to the dates that have data. */
  const requestedDays = $derived(
    embedSettings.dateMode === 'range' ? inclusiveDays(embedSettings.start, embedSettings.end) : embedSettings.days
  );

  /**
   * The dates the embed would show if viewed today, using the iframe's own date logic.
   * Realtime embeds have no `start`, so the iframe falls back to `startOffset`.
   */
  const datesToday = $derived(
    resolveDateRange({
      start: embedSettings.dateMode === 'range' ? embedSettings.start : null,
      startOffset: String(embedSettings.startOffset),
      days: String(requestedDays),
      defaultDays: 1,
      today,
      firstDate
    })
  );

  const datesProblem = $derived.by(() => {
    if (embedSettings.dateMode === 'range' && requestedDays === 0) return 'The end date must be on or after the start date.';
    if (datesToday.length < requestedDays) {
      return `Only ${datesToday.length} of the ${requestedDays} days have forecasts, so the embed shows ${datesToday.length}.`;
    }
    return undefined;
  });

  const describeDates = (dates: string[]) =>
    dates.length > 1 ? `${formatPanelDate(dates[0])} to ${formatPanelDate(dates.at(-1)!)}` : formatPanelDate(dates[0]);

  // ---- Copying ----

  /** The last copy attempt, kept with its URL so "Copied" never describes an older URL. */
  let copyResult = $state<{ url: string; message: string }>();
  const copyStatus = $derived(copyResult?.url === embedUrl ? copyResult.message : undefined);

  const copyEmbedUrl = () => {
    const url = embedUrl;
    navigator.clipboard
      .writeText(url)
      .then(() => (copyResult = { url, message: 'Copied' }))
      .catch(e => (copyResult = { url, message: `Could not copy: ${e instanceof Error ? e.message : e}` }));
  };

  // ---- Preview ----

  /** Preview only: the colour scheme the iframe sees. Readers get their own. */
  let previewScheme = $state<'light' | 'dark'>('light');
  /** Height the iframe asks for (see iframe.ts), as Odyssey would size it. */
  let previewHeight = $state(400);

  /** Attached to the preview iframe: follows its `embed-size` messages, ignoring any other window's. */
  const followEmbedSize = (frame: HTMLIFrameElement) => {
    const onMessage = ({ source, data }: MessageEvent) => {
      if (source !== frame.contentWindow || data?.type !== 'embed-size') return;
      if (typeof data.height === 'number' && data.height > 0) previewHeight = data.height;
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  };

  /**
   * Attached to the preview iframe: tells it the preview scheme, as a parent page would (see
   * initDarkModeIframe). Sent on load, and again whenever the scheme changes (the attachment re-runs).
   */
  const sendPreviewScheme = (frame: HTMLIFrameElement) => {
    const message = { type: 'data-scheme', value: previewScheme };
    const send = () => frame.contentWindow?.postMessage(message, '*');
    send();
    frame.addEventListener('load', send);
    return () => frame.removeEventListener('load', send);
  };
</script>

{#snippet Viz()}
  <div class="preview" style:color-scheme={previewScheme}>
    <!-- Keyed: the iframe reads its hash once, so a new URL needs a fresh page. -->
    {#key previewUrl}
      <iframe {@attach followEmbedSize} {@attach sendPreviewScheme} src={previewUrl} title="Embed preview" style:height="{previewHeight}px"></iframe>
    {/key}
  </div>
{/snippet}

{#snippet Sidebar()}
  <fieldset>
    <legend>Map</legend>
    <div class="choices" role="radiogroup" aria-label="Map">
      {#each FORECAST_VIZ_IDS as id (id)}
        <label class="check"><input type="radio" name="viz" value={id} bind:group={$settings.viz} /> {FORECAST_VIZZES[id].label}</label>
      {/each}
    </div>
  </fieldset>

  <fieldset>
    <legend>Dates</legend>
    <div class="choices" role="radiogroup" aria-label="Dates">
      <label class="check">
        <input type="radio" name="date-mode" value="realtime" bind:group={$settings.dateMode} /> Realtime
      </label>
      <label class="check">
        <input type="radio" name="date-mode" value="range" bind:group={$settings.dateMode} /> Fixed dates
      </label>
    </div>

    {#if $settings.dateMode === 'realtime'}
      <p class="note"><small>Starts from the reader's today (Sydney time), so the embed stays current.</small></p>
      <div class="row">
        <label for="start-offset">Start</label>
        <input id="start-offset" type="range" min="0" max={MAX_START_OFFSET} step="1" bind:value={$settings.startOffset} />
      </div>
      <p class="note"><small>{describeStartOffset(embedSettings.startOffset, today)}</small></p>
      <div class="row">
        <label for="days">Days</label>
        <input id="days" type="number" min="1" max={MAX_DAYS} step="1" bind:value={$settings.days} />
      </div>
    {:else}
      <p class="note"><small>Always shows the same dates.</small></p>
      <div class="row">
        <label for="start">Start</label>
        <input id="start" type="date" min={firstDate} max={LAST_DATE} bind:value={$settings.start} />
      </div>
      <div class="row">
        <label for="end">End</label>
        <input id="end" type="date" min={$settings.start || firstDate} max={LAST_DATE} bind:value={$settings.end} />
      </div>
    {/if}

    {#if datesToday.length}
      <p class="note"><small>Viewed today, it shows {describeDates(datesToday)}.</small></p>
    {/if}
    {#if datesProblem}<p role="alert"><small>{datesProblem}</small></p>{/if}
  </fieldset>

  <fieldset>
    <legend>Show</legend>
    <label class="check"><input type="checkbox" bind:checked={$settings.showTitle} /> Title</label>
    <label class="check"><input type="checkbox" bind:checked={$settings.showLegend} /> Legend</label>
    <label class="check"><input type="checkbox" bind:checked={$settings.showDates} /> Date labels</label>
    <label class="check"><input type="checkbox" bind:checked={$settings.showAttribution} /> Attribution</label>
    <p class="note">
      <small>Only remove the attribution if you place it elsewhere in the page, such as in the article footer.</small>
    </p>
  </fieldset>

  <fieldset>
    <legend>Look</legend>
    <div class="choices" role="radiogroup" aria-label="Look">
      <label class="check"><input type="radio" name="look" value="stepped" bind:group={$settings.look} /> Stepped bands</label>
      <label class="check"><input type="radio" name="look" value="smooth" bind:group={$settings.look} /> Smooth gradient</label>
    </div>
    <label class="check"><input type="checkbox" bind:checked={$settings.wholeWorld} /> Whole world</label>
    <p class="note"><small>Whole world instead of Australia. City dots and state borders are left off.</small></p>
  </fieldset>

  <fieldset>
    <legend>Embed</legend>
    <textarea readonly rows="4" aria-label="Embed URL" value={embedUrl} onfocus={({ currentTarget }) => currentTarget.select()}></textarea>
    <button type="button" onclick={copyEmbedUrl}>Copy URL</button>
    {#if copyStatus}<p role="status"><small>{copyStatus}</small></p>{/if}
  </fieldset>

  <fieldset>
    <legend>Preview</legend>
    <div class="choices" role="radiogroup" aria-label="Preview colour scheme">
      <label class="check"><input type="radio" name="preview-scheme" value="light" bind:group={previewScheme} /> Light</label>
      <label class="check"><input type="radio" name="preview-scheme" value="dark" bind:group={previewScheme} /> Dark</label>
    </div>
    <p class="note"><small>Preview only. Readers see the embed in their own colour scheme.</small></p>
  </fieldset>
{/snippet}

<BuilderFrame {Viz} {Sidebar} />

<style>
  /* The page colour follows the preview scheme, so the transparent iframe looks as it would in a story. */
  .preview {
    min-height: 100%;
    padding: 1rem;
    box-sizing: border-box;
    background: Canvas;
    overflow: auto;
  }

  iframe {
    display: block;
    width: 100%;
    border: 0;
  }

  /* Fieldsets default to min-width: min-content, so wide children push them past the sidebar. */
  fieldset {
    min-width: 0;
  }

  /* Label and control share a line. */
  .row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .row label {
    flex: 0 0 7.5em;
    margin: 0;
  }

  .row input {
    flex: 1;
    min-width: 0;
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 0.3em;
  }

  .note {
    margin-block: 0.25rem 0.5rem;
    opacity: 0.7;
  }

  textarea {
    box-sizing: border-box;
    width: 100%;
    font-family: monospace;
    font-size: 0.8rem;
    overflow-wrap: anywhere;
  }
</style>
