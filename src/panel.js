// The panel beside the board: its tabs, how tall it is on a phone, folding it
// away on a computer, the small menus, the message that pops up after a change, and keeping a pin in view.
import { $ } from './state.js';

const TABS = { build: 'build', pin: 'pin', wiring: 'wiring', code: 'code-tab', monitor: 'monitor' };
const phone = matchMedia('(max-width:899.98px)'), still = matchMedia('(prefers-reduced-motion:reduce)');
export const isPhone = () => phone.matches;
export const glide = () => still.matches ? 'auto' : 'smooth';
let tab = 'build', size = 'half';

// On a phone the panel is a sheet: closed (just the tabs), half or full.
export function setSize(z) {
  size = z;
  $('panel').dataset.size = document.documentElement.dataset.sheet = z;
  $('handle').setAttribute('aria-label', z === 'full' ? 'Make this panel smaller' : 'Make this panel bigger');
}
// On a computer the panel folds away to a rail of its tabs, so the board gets the room.
// It stays that way on the next visit: src/theme.js folds it before the page draws.
const root = document.documentElement, FOLD = 'panel';
const folded = () => !isPhone() && root.dataset.panel === 'folded';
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
export function openTab(name, z = ['wiring', 'code', 'monitor'].includes(name) ? 'full' : 'half', stay = false) {
  if (folded() && !stay) setFold(false);
  if (name !== tab) $('body').scrollTop = 0;
  tab = name;
  for (const [k, id] of Object.entries(TABS)) {
    const on = k === name, t = $(`tab-${k}`);
    $(id).hidden = !on;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
  }
  setSize(z);
}
$('handle').addEventListener('click', () => setSize(size === 'full' ? 'half' : size === 'half' ? 'full' : 'half'));
$('tabs').addEventListener('click', e => {
  const name = e.target.closest('[role=tab]')?.id.slice(4);
  if (!name) return;
  if (name === tab && isPhone() && size !== 'closed') setSize('closed');
  else openTab(name);
});
$('tabs').addEventListener('keydown', e => {
  const names = Object.keys(TABS).filter(k => !$(`tab-${k}`).hidden), n = names.length, i = names.indexOf(tab);
  const to = { [folded() ? 'ArrowDown' : 'ArrowRight']: names[(i + 1) % n], [folded() ? 'ArrowUp' : 'ArrowLeft']: names[(i + n - 1) % n], Home: names[0], End: names[n - 1] }[e.key];
  if (!to) return;
  e.preventDefault();
  openTab(to);
  $(`tab-${to}`).focus();
});
// Typing needs room for the on-screen keyboard.
$('body').addEventListener('focusin', e => { if (isPhone() && e.target.matches('input:not([type=range]),textarea')) setSize('full'); });

// Scrolls the page just enough that el is clear of the sheet, with the others too if they fit.
const HALF = .45;
export function reveal(el, others = []) {
  if (!el || (isPhone() && size === 'full')) return;
  const bottom = innerHeight - (isPhone() ? size === 'half' ? innerHeight * HALF : 64 : 0), room = bottom - 24;
  const box = list => { const r = list.map(x => x.getBoundingClientRect()); return [Math.min(...r.map(x => x.top)), Math.max(...r.map(x => x.bottom))]; };
  let [a, z] = box([el, ...others]);
  if (z - a > room) [a, z] = box([el]);
  let by = a < 12 || z > bottom - 12 ? (a + z - bottom) / 2 : 0;
  // Scrolled past the board on a computer, the end of the work area pushes the panel's top off-screen.
  const top = $('work').getBoundingClientRect().bottom - 48 - by - $('panel').offsetHeight;
  if (!isPhone() && top < 0) by += top - 12;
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
