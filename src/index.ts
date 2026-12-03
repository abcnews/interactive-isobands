/**
 * @file
 * Entrypoint. Creates a non-module es5entry.js in your build.
 */
import { whenDOMReady } from '@abcnews/env-utils';
import { selectMounts } from '@abcnews/mount-utils';
import App from './App.svelte';
import { mount } from 'svelte';
import { describeError, logError, logStage, logWarning } from './lib/log.ts';

logStage('entry module running', { readyState: document.readyState });

/** Logs if the DOM takes unusually long to be ready, with what the page is waiting on. Only a hint: slow pages still mount. */
const SLOW_DOM_READY_MS = 5000;
const slowDomReadyTimer = setTimeout(
  () => logWarning('still waiting for DOM ready', { readyState: document.readyState, ms: SLOW_DOM_READY_MS }),
  SLOW_DOM_READY_MS
);

whenDOMReady
  .then(async () => {
    clearTimeout(slowDomReadyTimer);
    logStage('DOM ready', { readyState: document.readyState });

    const [appMountEl] = selectMounts('interactiveisobands');
    const [builderMountEl] = selectMounts('builder');

    // Nothing to mount into means nothing will ever show, so say so.
    if (!appMountEl && !builderMountEl) {
      logWarning('no mount element found', { mounts: [...document.querySelectorAll('[data-mount]')].map(({ id }) => id) });
      return;
    }

    if (appMountEl) {
      logStage('mounting app', { mount: appMountEl.id });
      mount(App, { target: appMountEl });
      logStage('app mounted');
    }

    if (builderMountEl) {
      logStage('mounting builder');
      const builderModule = await import('./components/Builder/Builder.svelte');
      mount(builderModule.default, {
        target: builderMountEl
      });
      logStage('builder mounted');
    }

    // __ADDITIONAL_MOUNTS__
  })
  .catch(error => logError('mount failed', { error: describeError(error), stack: error instanceof Error ? error.stack : undefined }));

export default App;
