// Loaded in <head>, before the page draws, so it never flashes the wrong theme or view,
// or a panel that was folded away on the last visit.
// A theme chosen with the toggle wins; otherwise the page follows the computer's setting.
// (The CSP allows no inline scripts, hence a file of its own. It isn't a module, since those run later.)
try {
  const t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  if (localStorage.getItem('panel') === 'folded') document.documentElement.dataset.panel = 'folded';
} catch { /* storage is optional */ }

// Guided or Full: Full for a link someone sent, then whichever was used last, then Full
// for anyone with a setup of their own on any board, then Guided. src/app.js asks again when a link opens or closes.
function whichView() {
  if (/^#pins=/.test(location.hash)) return 'full';
  try {
    const last = localStorage.getItem('view');
    if (last === 'guided' || last === 'full') return last;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k !== 'c3-supermini-v1' && !k.startsWith('ff-visualiser-')) continue;
      let s = null;
      try { s = JSON.parse(localStorage.getItem(k)); } catch { /* a damaged setup is no setup */ }
      if (s && (s.wifi === true || s.ble === true || s.espnow === true || s.matter === true || Object.values(s.cfg ?? {}).some(c => c && c.mode && c.mode !== 'off'))) return 'full';
    }
  } catch { /* storage is optional */ }
  return 'guided';
}
document.documentElement.dataset.view = whichView();

// Whether to open the welcome window: once a visit, until someone ticks “Don't show this again”, and
// never over a setup someone was sent. With storage blocked it stays shut, since a tick couldn't be kept.
// eslint-disable-next-line no-unused-vars -- called by src/welcome.js
function greets() {
  if (/^#pins=/.test(location.hash)) return false;
  try { return localStorage.getItem('welcome') !== 'off' && !sessionStorage.getItem('greeted'); } catch { return false; }
}
