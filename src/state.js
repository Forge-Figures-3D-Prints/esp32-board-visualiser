// The open board, its setup and undo. Views register what to do when a board
// opens and when the setup changes, so nothing here knows about the page.
import { BOARDS, DEFAULT } from './boards.js';
import { pathFor, idFromPath } from './page.js';
import { restore, tidy } from './sim.js';
import { fromHash, isShared } from './share.js';

export const $ = id => document.getElementById(id);
// b: the board. s: its setup. sel: the pin on show. sent: whether the setup came
// from a link. ticks: the wires ticked off.
export const app = { b: null, pins: null, s: null, sel: null, sent: false, ticks: new Set(), past: [] };
// Which view is on: Guided, or Full. src/theme.js picks it before the page draws, and setView() in src/panel.js changes it.
export const guided = () => document.documentElement.dataset.view === 'guided';
export const cfg = id => app.s.cfg[id] ?? { mode: 'off' };
export const isEmpty = s => !s.wifi && !s.ble && !s.espnow && !s.matter && !Object.values(s.cfg).some(c => c.mode !== 'off');

const opens = [], draws = [], saves = [];
export const onOpen = f => opens.push(f);
export const onDraw = (name, f) => draws.push([name, f]);
export const onSave = f => saves.push(f);
// skip names a view to leave alone, such as the one whose slider is being dragged.
export const draw = skip => draws.forEach(([name, f]) => name !== skip && f());

// The SuperMini keeps the key it had when it was the only board, so saved setups survive.
const key = id => id === DEFAULT ? 'c3-supermini-v1' : `ff-visualiser-${id}`;
export function save() {
  if (isShared(location.hash)) history.replaceState(null, '', location.pathname);
  app.sent = false;
  const { cfg, wifi, ble, espnow, matter } = app.s;
  try { localStorage.setItem(key(app.b.id), JSON.stringify({ cfg, wifi: !!wifi, ble: !!ble, espnow: !!espnow, matter: !!matter })); } catch { /* storage is optional */ }
  saves.forEach(f => f());
}
export function remember() { app.past.push(structuredClone(app.s)); if (app.past.length > 50) app.past.shift(); }
export function change(next) { remember(); app.s = tidy(next); save(); draw(); }
export function undo() {
  if (app.sent) return unshare();
  if (!app.past.length) return;
  app.s = app.past.pop();
  save(); draw();
}
// Back from a link's setup to the visitor's own, which was never touched.
export function unshare() { history.replaceState(null, '', location.pathname); open(app.b.id); }

export const current = () => idFromPath(location.pathname) ?? DEFAULT;
export function open(id) {
  app.b = BOARDS[id]; app.pins = app.b.pins; app.sel = null;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(key(id))); } catch { /* start fresh */ }
  const own = restore(saved, id), sent = fromHash(location.hash, id);
  // A setup in the address is shown without replacing the saved one until it's changed.
  app.sent = !!sent; app.s = sent ?? own; app.past = sent ? [own] : [];
  opens.forEach(f => f());
  draw();
}
export function go(id) { if (id !== app.b.id) { history.pushState(null, '', pathFor(id)); open(id); } scrollTo(0, 0); }
