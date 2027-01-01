// The panel beside the board: its tabs, or Guided's steps, how tall it is on a phone, folding it
// away on a computer, the small menus, the message that pops up after a change, and keeping a pin in view.
import { $, guided } from './state.js';

// The tabs of each view, and the part of the page each one shows. Step 1 is the Build tab with the projects on top.
const TABS = { build: 'build', pin: 'pin', wiring: 'wiring', code: 'code-tab', monitor: 'monitor' };
const STEPS = { choose: 'build', wire: 'wire', try: 'trying', put: 'putting' };
// Where to go when the other view's tab is asked for, so callers needn't know which view is on.
const TWIN = { build: 'choose', pin: 'choose', wiring: 'wire', code: 'put', monitor: 'put', choose: 'build', wire: 'wiring', try: 'build', put: 'code' };
const tabs = () => guided() ? STEPS : TABS;
export const steps = Object.keys(STEPS);
export const currentTab = () => tab;
const phone = matchMedia('(max-width:899.98px)'), still = matchMedia('(prefers-reduced-motion:reduce)');
export const isPhone = () => phone.matches;
export const glide = () => still.matches ? 'auto' : 'smooth';
let tab = 'build', size = 'half';

// On a phone the panel is a sheet: closed (just the tabs), half or full.
export function setSize(z) {
  size = z;
  $('panel').dataset.size = document.documentElement.dataset.sheet = z;
  $('handle').setAttribute('aria-label', z === 'full' ? 'Make this panel smaller' : z === 'half' ? 'Make this panel bigger' : 'Show the panel');
  $('shut').setAttribute('aria-label', z === 'closed' ? 'Show the panel' : 'Hide the panel');
  $('shut').setAttribute('aria-expanded', z !== 'closed');
}
// On a computer the panel folds away to a rail of its tabs, so the board gets the room.
// It stays that way on the next visit: src/theme.js folds it before the page draws.
const root = document.documentElement, FOLD = 'panel';
const folded = () => !isPhone() && !guided() && root.dataset.panel === 'folded';
function setFold(on) {
  root.dataset.panel = on ? 'folded' : 'open';
  try { localStorage.setItem(FOLD, root.dataset.panel); } catch { /* storage is optional */ }
  showFold();
}
function showFold() {
  const on = folded();
  $('fold').setAttribute('aria-label', on ? 'Show the panel' : 'Hide the panel');
  $('fold').title = on ? 'Show the panel' : 'Hide the panel';
  $('tabs').setAttribute('aria-orientation', on ? 'vertical' : 'horizontal');
}
$('fold').addEventListener('click', () => setFold(!folded()));
phone.addEventListener('change', showFold);
showFold();

// Opening a tab unfolds the panel, unless stay is set.
export function openTab(name, z = ['wiring', 'code', 'monitor', 'wire'].includes(name) ? 'full' : 'half', stay = false) {
  if (!tabs()[name]) name = TWIN[name];
  if (folded() && !stay) setFold(false);
  if (name !== tab) $('body').scrollTop = 0;
  tab = name;
  for (const id of new Set([...Object.values(TABS), ...Object.values(STEPS)])) $(id).hidden = id !== tabs()[name];
  $(tabs()[name]).setAttribute('aria-labelledby', `tab-${name}`);
  for (const k of Object.keys(tabs())) {
    const on = k === name, t = $(`tab-${k}`);
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
  }
  setSize(z);
  opened.forEach(f => f(name));
}
const opened = [];
export const onTab = f => opened.push(f);
// Guided or Full. The code and the serial monitor move to where the view shows them, so there's only ever one of each.
export function setView(v) {
  root.dataset.view = v;
  const put = (from, to) => { if (from.childNodes.length) to.append(...from.childNodes); };
  if (guided()) { put($('code-tab'), $('seen')); put($('monitor'), $('prints')); } else { put($('seen'), $('code-tab')); put($('prints'), $('monitor')); }
  document.querySelectorAll('[data-show]').forEach(x => x.setAttribute('aria-pressed', x.dataset.show === v));
  showFold();
  openTab(tab, undefined, true);
}
$('shut').addEventListener('click', () => setSize(size === 'closed' ? 'half' : 'closed'));
$('handle').addEventListener('click', e => { if (!e.detail || !drag?.moved) setSize(size === 'half' ? 'full' : 'half'); });
// The handle can be dragged too: the sheet follows the finger, then settles at the nearest size.
const SIZES = ['closed', 'half', 'full'];
let drag = null;
$('handle').addEventListener('pointerdown', e => {
  drag = { y: e.clientY, h: $('panel').offsetHeight, from: size, moved: false };
  $('handle').setPointerCapture(e.pointerId);
});
$('handle').addEventListener('pointermove', e => {
  if (!drag || !$('handle').hasPointerCapture(e.pointerId)) return;
  const by = drag.y - e.clientY;
  if (!drag.moved && Math.abs(by) < 8) return;
  drag.moved = true;
  if (size === 'closed') setSize('half');
  drag.now = Math.max(96, Math.min(innerHeight - 56, drag.h + by));
  Object.assign($('panel').style, { height: `${drag.now}px`, transition: 'none' });
});
const settle = e => {
  if (!drag?.moved) return;
  const by = drag.y - e.clientY, share = drag.now / innerHeight, was = SIZES.indexOf(drag.from);
  Object.assign($('panel').style, { height: '', transition: '' });
  let to = share < .3 ? 0 : share < .68 ? 1 : 2;
  // A short pull still counts as one step.
  if (to === was && Math.abs(by) > 30) to = Math.max(0, Math.min(2, was + Math.sign(by)));
  setSize(e.type === 'pointercancel' ? drag.from : SIZES[to]);
};
$('handle').addEventListener('pointerup', settle);
$('handle').addEventListener('pointercancel', settle);
$('tabs').addEventListener('click', e => {
  const name = e.target.closest('[role=tab]')?.id.slice(4);
  if (!name) return;
  if (name === tab && isPhone() && size !== 'closed') setSize('closed');
  else openTab(name);
});
$('tabs').addEventListener('keydown', e => {
  const names = Object.keys(tabs()).filter(k => !$(`tab-${k}`).hidden), n = names.length, i = names.indexOf(tab);
  const to = { [folded() ? 'ArrowDown' : 'ArrowRight']: names[(i + 1) % n], [folded() ? 'ArrowUp' : 'ArrowLeft']: names[(i + n - 1) % n], Home: names[0], End: names[n - 1] }[e.key];
  if (!to) return;
  e.preventDefault();
  openTab(to);
  $(`tab-${to}`).focus();
});
// Typing needs room for the on-screen keyboard.
$('body').addEventListener('focusin', e => { if (isPhone() && e.target.matches('input:not([type=range]),textarea')) setSize('full'); });

// Scrolls the page just enough that el is clear of the sheet and the header, with the others too if they fit.
const HALF = .45;
export function reveal(el, others = []) {
  if (!el || (isPhone() && size === 'full')) return;
  const bottom = innerHeight - (isPhone() ? size === 'half' ? innerHeight * HALF : 104 : 0), lid = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0, room = bottom - lid - 24;
  const box = list => { const r = list.map(x => x.getBoundingClientRect()); return [Math.min(...r.map(x => x.top)), Math.max(...r.map(x => x.bottom))]; };
  let [a, z] = box([el, ...others]);
  if (z - a > room) [a, z] = box([el]);
  let by = a < lid + 12 || z > bottom - 12 ? (a + z - bottom - lid) / 2 : 0;
  // Scrolled past the board on a computer, the end of the work area pushes the panel's top off-screen.
  const top = $('work').getBoundingClientRect().bottom - 48 - by - $('panel').offsetHeight;
  if (!isPhone() && top < lid) by += top - (lid || 12);
  if (by) scrollBy({ top: by, behavior: glide() });
}

// A short message after something changed, with Undo when there's something to undo.
let timer;
export function toast(text, undo = false) {
  const t = $('toast');
  clearTimeout(timer);
  t.hidden = false;
  t.firstElementChild.textContent = text;
  t.querySelector('button').hidden = !undo;
  timer = setTimeout(hideToast, 7000);
}
export const hideToast = () => { clearTimeout(timer); $('toast').hidden = true; };

// Menus: a button with data-menu shows the box with that id.
const openMenu = () => document.querySelector('[data-menu][aria-expanded=true]');
function setMenu(btn, on) { btn.setAttribute('aria-expanded', on); $(btn.dataset.menu).hidden = !on; }
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-menu]'), now = openMenu();
  if (now && now !== btn) setMenu(now, false);
  if (btn) setMenu(btn, btn !== now);
  if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
});
document.addEventListener('keydown', e => {
  const now = e.key === 'Escape' && openMenu();
  if (now) { setMenu(now, false); now.focus(); }
});
