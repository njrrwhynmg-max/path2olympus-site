// The page loads a new version by itself, at a moment when nothing can be lost.
//
// version.json on the site names the version that is online; VERSION (in version.js) is the one this page is running.
// When they differ, the page reloads at a new address (?v=new), so the browser can't mix old and new files from its
// cache: index.html gives every file that version on its address (see tools/stamp-version.mjs).
//
// When it reloads: when the page comes back into view (the player switched back to it, or reopened the Home Screen
// app), or straight after opening if nothing has been tapped yet. Never while the caller says the page isn't quiet
// (a save on its way, a sheet or question open, Walk the Path on screen, a code to enter, something typed).
// It tries once per new version, so a host that still serves the old files can't make it reload over and over.
// With no connection, or if version.json can't be read, it does nothing and keeps the page as it is.
import { VERSION } from './version.js';

const TRIED_KEY = 'p2o.web.update-tried';
const EVERY = 10 * 60 * 1000; // look again every 10 minutes while the page is in view
const AGAIN_AFTER = 60 * 1000; // and when it comes back into view, if the last look was over a minute ago

export { VERSION };

export function startUpdates({ isQuiet }) {
  let pending = '', lastCheck = 0, checking = false, touched = false;
  const reload = (v) => (globalThis.__p2oReload || ((u) => location.replace(u)))(`${location.pathname}?v=${encodeURIComponent(v)}`);
  const tried = () => { try { return sessionStorage.getItem(TRIED_KEY) || ''; } catch { return ''; } };

  function tryReload(returning) {
    if (!pending || (touched && !returning) || document.hidden || !isQuiet()) return false;
    if (tried() === pending) return false; // already reloaded once for this version and still got the old page
    try { sessionStorage.setItem(TRIED_KEY, pending); } catch { return false; } // can't guard against a loop: don't reload
    reload(pending);
    return true;
  }

  async function check(returning = false) {
    if (checking || globalThis.navigator?.onLine === false) return;
    checking = true; lastCheck = Date.now();
    try {
      const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      const v = r.ok ? String((await r.json())?.version || '') : '';
      if (v) pending = v === VERSION ? '' : v;
    } catch { /* offline or the host is down: stay on this version */ } finally { checking = false; }
    tryReload(returning);
  }

  for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, () => { touched = true; }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (tryReload(true)) return;
    if (Date.now() - lastCheck > AGAIN_AFTER) check(true);
  });
  setInterval(() => { if (!document.hidden) check(); }, EVERY);

  // Remove ?v= from the address after an update, leaving anything else (a sign-in on its way back) alone.
  try {
    const url = new URL(location.href);
    if (url.searchParams.has('v')) { url.searchParams.delete('v'); history.replaceState(history.state, '', url.pathname + url.search + url.hash); }
  } catch { /* the address stays as it is */ }

  check();
  // settle(): called after each redraw, so an update found while the page was loading goes ahead once it's quiet.
  return { check, settle: () => tryReload(false), get pending() { return pending; } };
}
