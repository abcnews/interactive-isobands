/**
 * @file
 * For the Odyssey (parent) page, not the embed. Copies `data-scheme="light|dark"` from <main id="content">
 * onto every iframe inside it as an inline `color-scheme`, and keeps it in step when either changes.
 *
 * Why: Safari only passes a `color-scheme` declared on the <iframe> itself through to the embed's
 * `prefers-color-scheme`. It ignores one inherited from `[data-scheme]` on an ancestor, so embeds
 * set to follow the page would otherwise follow the reader's OS instead.
 */

/** Resolves once Odyssey has loaded and decorated the page. */
const whenOdysseyLoaded = new Promise(resolve =>
  window.__ODYSSEY__ ? resolve() : window.addEventListener('odyssey:api', () => resolve(), { once: true })
);

whenOdysseyLoaded.then(() => {
  const syncIframeSchemes = () => {
    const mainEl = document.querySelector('main#content');
    const scheme = mainEl?.dataset.scheme;
    if (scheme !== 'light' && scheme !== 'dark') return;

    mainEl.querySelectorAll('iframe').forEach(iframeEl => {
      if (iframeEl.style.colorScheme !== scheme) iframeEl.style.colorScheme = scheme;
    });
  };

  syncIframeSchemes();

  // childList catches iframes (or <main>) added later; the filter ignores our own `style` writes, so this can't loop.
  new MutationObserver(syncIframeSchemes).observe(document.body, {
    subtree: true,
    childList: true,
    attributeFilter: ['data-scheme']
  });
});
