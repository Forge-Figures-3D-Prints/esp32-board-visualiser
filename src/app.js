// Joins the page up: opening boards, choosing and moving between them, sharing,
// printing and the theme. Each view looks after its own part in src/view-*.js.
/* global whichView -- from src/theme.js, which picks the view before the page draws */
import { BOARDS } from './boards.js';
import { ABOUT } from './about.js';
import { boardList, docs, esc, idFromPath, items, meta, pathFor, specsHtml } from './page.js';
import { PARTS, partsOf } from './parts.js';
import { moveSetup } from './pick.js';
import { connections, linkLines, wiring } from './sim.js';
import { isShared, toHash } from './share.js';
import { cardHtml } from './card.js';
import { setOrigin } from './saved.js';
import { $, app, cfg, change, current, draw, go, isEmpty, onDraw, onOpen, onSave, open, undo, unshare } from './state.js';
import { glide, hideToast, isPhone, openTab, setSize, setView, toast } from './panel.js';
import { modeName } from './view-pin.js';
import './view-board.js';
import './view-build.js';
import './view-wiring.js';
import './view-code.js';
import './view-battery.js';
import './view-guided.js';
import './view-saved.js';
import { welcome } from './welcome.js';

// Boards used to live at #id. Old links still open the right board, at its new address.
const legacy = location.hash.slice(1);
if (Object.hasOwn(BOARDS, legacy)) history.replaceState(null, '', pathFor(legacy));

// A link opens in Full without changing which view was last chosen, so that comes back after it,
// unless the setup was changed and is now the visitor's own.
let ask = true;
onSave(() => { ask = false; });
onOpen(() => {
  if (ask || app.sent) setView(whichView());
  ask = app.sent;
});
onOpen(() => {
  const { b } = app, { id } = b, m = meta(id), about = ABOUT[id];
  document.title = m.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', m.description);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', m.url);
  $('title').textContent = m.h1;
  $('current').textContent = b.name;
  $('boards').innerHTML = boardList(id);
  $('bestfor').textContent = about.best;
  $('abouttitle').textContent = `About the ${b.name}`;
  $('specs').innerHTML = specsHtml(id);
  for (const k of ['uses', 'pros', 'cons']) $(k).innerHTML = items(about[k]);
  $('facts').textContent = b.facts;
  $('source').href = b.source;
  Object.entries(docs(id)).forEach(([k, href]) => { $(k).href = href; });
  hideToast();
  // Someone sent a link with parts in it wants to wire them up. Everyone else starts at the beginning.
  const wire = app.sent && connections(app.s);
  openTab(wire ? 'wiring' : 'build', 'half', !wire);
});
onDraw('bar', () => {
  $('shared').hidden = !app.sent;
  $('undo').disabled = !app.past.length;
  $('move').hidden = isEmpty(app.s);
});

// Move to another board
function openMover() {
  const { b } = app;
  const before = $('moveto').value;
  $('moveto').innerHTML = Object.values(BOARDS).filter(x => x.id !== b.id).map(x => `<option value="${x.id}">${x.name} (${x.chip})</option>`).join('');
  if (before && before !== b.id) $('moveto').value = before;
  drawMove();
  $('mover').showModal();
}
function drawMove() {
  const { b, pins, s } = app;
  const to = BOARDS[$('moveto').value], m = moveSetup(s, to.id), ok = m.changes.some(x => x.to) || m.s.wifi || m.s.ble || m.s.espnow || m.s.matter;
  const named = (x, at) => Object.hasOwn(at.pins, x) ? at.pins[x].name + (at.pins[x].label ? ` (${at.pins[x].label})` : '') : x;
  $('domove').disabled = !ok;
  $('moved').innerHTML = m.changes.length ? `<ul>${m.changes.map(x => `<li><b>${esc(s.cfg[x.from]?.label ?? (partsOf(s.cfg[x.from]).map(k => PARTS[k].name).join(', ') || null) ?? (s.cfg[x.from] ? modeName(pins[x.from], cfg(x.from).mode) : x.from))}:</b> ${x.to ? x.from === x.to ? `stays on ${named(x.to, to)}` : `${named(x.from, b)} → ${named(x.to, to)}` : `${s.cfg[x.from] ? `${named(x.from, b)} can’t move` : 'left out'}`}${x.note ? `<span class="small">${x.note}</span>` : ''}</li>`).join('')}</ul>${m.lost.length ? `<p class="note">Left out: ${m.lost.join(', ')}.</p>` : ''}`
    : `<p>${ok ? 'Nothing needs to change.' : 'There’s nothing to move yet. Set up a pin first.'}</p>`;
}
function doMove() {
  const { s: next } = moveSetup(app.s, $('moveto').value);
  $('mover').close();
  go(next.board);
  setOrigin(next.board);
  change(next);
  toast(`Moved to the ${app.b.name}. Check the wiring again, since pins may have changed.`);
}

// A link that opens this setup. Phones get their own share sheet.
const linkTo = () => `${location.origin}${pathFor(app.b.id)}${toHash(app.s)}`;
async function share() {
  const url = linkTo();
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: `${app.b.name} setup`, url });
    await navigator.clipboard.writeText(url);
    toast('Link copied. Anyone who opens it sees these pins set up the same way.');
  } catch (e) { if (e.name !== 'AbortError') toast(`Couldn’t copy it. The link is ${url}`); }
}
// Prints a one-page pinout of this board with what each pin is used for.
function printCard() {
  const { b, pins, s } = app;
  $('card').innerHTML = cardHtml(b, s, { use: id => modeName(pins[id], cfg(id).mode), url: location.host + pathFor(b.id), notes: [...linkLines(s).map(esc), ...wiring(s).map(([, t]) => t)] });
  document.documentElement.classList.add('printing');
  const ready = $('card').querySelector('img').decode().catch(() => {});
  ready.then(() => print());
}
addEventListener('afterprint', () => document.documentElement.classList.remove('printing'));

// Board links are real pages, so they work without the app, but here they switch boards in place.
document.addEventListener('click', e => {
  const a = e.target.closest('#boards a, .found a, #plugged a');
  if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const id = idFromPath(a.pathname);
  if (!id) return;
  e.preventDefault();
  a.closest('dialog')?.close();
  go(id);
});
document.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.id === 'pick') $('picker').showModal();
  else if (btn.id === 'move') { $('picker').close(); openMover(); }
  else if (btn.id === 'domove') doMove();
  else if (btn.id === 'share' || 'share' in btn.dataset) share();
  else if (btn.id === 'print' || btn.id === 'print2') printCard();
  else if (btn.id === 'unshare') unshare();
  else if (btn.id === 'undo' || 'undo' in btn.dataset) { hideToast(); undo(); }
  else if (btn.dataset.show) {
    try { localStorage.setItem('view', btn.dataset.show); } catch { /* storage is optional */ }
    setView(btn.dataset.show);
    draw();
  }
  else if (btn.id === 'more') {
    if (isPhone()) setSize('closed');
    $('about').scrollIntoView({ behavior: glide() });
    $('abouttitle').focus({ preventScroll: true });
  }
});
$('moveto').addEventListener('change', drawMove);
addEventListener('popstate', () => open(current()));
addEventListener('hashchange', () => {
  const id = location.hash.slice(1);
  if (isShared(location.hash)) open(current());
  else if (Object.hasOwn(BOARDS, id)) { history.replaceState(null, '', pathFor(id)); open(id); } else return;
  scrollTo(0, 0);
});
open(current());
welcome();

// Light and dark. src/theme.js applies a saved choice before the page draws; with none,
// the page follows the computer's setting and keeps following it if that changes.
const dark = matchMedia('(prefers-color-scheme: dark)');
const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/></svg>';
const theme = () => document.documentElement.dataset.theme ?? (dark.matches ? 'dark' : 'light');
function showTheme() {
  const light = theme() === 'light';
  $('theme').innerHTML = light ? MOON : SUN;
  $('theme').setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode');
  $('theme').title = $('theme').getAttribute('aria-label');
}
$('theme').addEventListener('click', () => {
  const next = theme() === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* storage is optional */ }
  showTheme();
});
dark.addEventListener('change', showTheme);
showTheme();
