// The Wiring tab: problems first, then each part's wires to tick off, then advice.
import { warnings, wires } from './sim.js';
import { diagramSvg, fullSvg, moduleSvg } from './diagram.js';
import { allSvg } from './diagram-all.js';
import { prune, tickKey } from './ticks.js';
import { $, app, onDraw, onOpen, onSave, draw } from './state.js';
import { isPhone, setSize } from './panel.js';
import { flashPins } from './view-board.js';

// Ticks stay on this device, apart from the setup, so they aren't in links or undo.
// While a link's setup is on show they're only kept in memory.
const key = () => `ff-wired-${app.b.id}`;
function store() { if (!app.sent) try { localStorage.setItem(key(), JSON.stringify([...app.ticks])); } catch { /* storage is optional */ } }
onOpen(() => {
  let saved = [];
  if (!app.sent) try { saved = JSON.parse(localStorage.getItem(key())) ?? []; } catch { /* start fresh */ }
  app.ticks = prune(new Set(Array.isArray(saved) ? saved : []), wires(app.s));
});
onSave(() => { app.ticks = prune(app.ticks, wires(app.s)); store(); });

// Which drawings are open, by part. The first one is until it's closed.
const drawn = new Map();
// The part whose whole drawing is on show, large, in a dialog. Or 'all', for every part in one.
let whole = null;
// The key of the wire on show alone in it, or null for all of them.
let only = null;
// Every wire of some parts, in order: { p: its part, w: its ends, key: its tick }.
export const wireList = parts => parts.flatMap(p => [...p.pins, ...p.also ?? []].map(w => ({ p, w, key: tickKey(p, w) })));
export function wireText({ p, w }, i, n) {
  const pin = app.b.pins[w.id];
  return `Wire ${i + 1} of ${n}: <b>${pin ? `${pin.power ? w.id : pin.label ?? `IO${w.id}`} on the board` : w.id}</b> to <b>${w.to} on ${/ \d+$/.test(p.name) ? '' : 'the '}${p.name}</b>`;
}
export function tick(key, on) { on ? app.ticks.add(key) : app.ticks.delete(key); store(); draw(); }
const wholeWires = () => wireList(wires(app.s).filter(p => whole === 'all' || place(p) === whole));
function drawOnly() {
  const all = wholeWires(), i = all.findIndex(x => x.key === only);
  if (i < 0) only = null;
  for (const id of ['wireprev', 'wirenext', 'wiredone', 'wholewire']) $(id).hidden = !only;
  $('wholehint').hidden = !!only;
  $('onewire').textContent = only ? 'Show all wires' : 'One wire at a time';
  if (!only) return;
  $('wholewire').innerHTML = wireText(all[i], i, all.length);
  $('wiredone').querySelector('input').checked = app.ticks.has(only);
}
// A wire on its own is never faded, even once it's ticked.
const shownTicks = () => only ? new Set() : app.ticks;
function drawWhole() {
  drawOnly();
  if (whole === 'all') {
    $('wholetitle').textContent = `All parts wired to the ${app.b.name}`;
    const parts = wires(app.s), motor = parts.find(p => p.also);
    $('wholehint').innerHTML = `Wires join where there’s a dot, so those parts share one pin on the board. A breadboard is an easy way to join them. Lines that cross without a dot don’t touch. Go by the names printed on your parts, since the order of their pins can differ.${motor ? ` The ${motor.name} is SparkFun’s module, chip side up, with every pin in its place. Its names are printed underneath, and other makers’ modules differ.` : ''}<span class="swipe"> Swipe to see it all.</span>`;
    $('wholeview').innerHTML = allSvg(app.b, parts, shownTicks(), only, isPhone());
    // On a small screen, start at the part's end of the wire.
    if (only) $('wholeview').scrollLeft = $('wholeview').querySelector('[data-side=right]') ? 1e4 : 0;
    return;
  }
  const p = wires(app.s).find(x => place(x) === whole);
  if (!p) return $('whole').close();
  $('wholetitle').textContent = `${p.name} and ${app.b.name}`;
  $('wholehint').innerHTML = p.also ? `SparkFun’s module, chip side up. Its names are printed underneath. <b>Match the names on yours, not the position.</b><span class="swipe"> Swipe sideways to see it all.</span>` : 'Go by the names printed on your part, since the order of its pins can differ from the drawing.';
  $('wholeview').innerHTML = fullSvg(app.b, p, shownTicks(), only);
}
$('onewire').addEventListener('click', () => {
  const all = wholeWires();
  // Starts at the first wire that isn't connected yet.
  only = only ? null : (all.find(x => !app.ticks.has(x.key)) ?? all[0]).key;
  drawWhole();
});
for (const [id, by] of [['wireprev', -1], ['wirenext', 1]]) $(id).addEventListener('click', () => {
  const all = wholeWires();
  only = all[(all.findIndex(x => x.key === only) + by + all.length) % all.length].key;
  drawWhole();
});
$('wiredone').addEventListener('change', e => tick(only, e.target.checked));
// The button is drawn again when anything changes, so the browser can't always give it the focus back.
$('whole').addEventListener('close', () => [...$('body').querySelectorAll('[data-full]')].find(x => x.offsetParent && [whole, 'all'].includes(x.dataset.full))?.focus({ preventScroll: true }));
const place = p => `${p.k}@${p.g}`;

onDraw('wiring', () => {
  const { pins, s, ticks } = app, parts = wires(s), all = warnings(s), focus = document.activeElement?.dataset?.tick;
  const wrong = all.filter(w => w[2] === 'problem'), tips = all.filter(w => w[2] === 'advice');
  const name = id => pins[id].power ? id : pins[id].name + (pins[id].label ? ` (${pins[id].label})` : '');
  $('wiring').innerHTML = `${wrong.length ? `<div><h2>To fix</h2>${wrong.map(([g, t]) => `<p class="note problem">${t}${g === null ? '' : ` <button class="quiet" data-pin="${g}">Show the pin</button>`}</p>`).join('')}</div>` : ''}
${parts.length ? `<div><h2>Wiring</h2><p><b>Unplug the board before you connect anything.</b> Tick each wire as you go. Go by the names printed on your part, since the order of its pins can differ from the drawing.</p>${parts.length > 1 ? '<button class="whole" data-full="all" aria-haspopup="dialog">Show all parts in one diagram</button>' : ''}</div>
${parts.map((p, i) => { const all = [...p.pins, ...p.also ?? []], done = all.filter(w => ticks.has(tickKey(p, w))).length; return `<fieldset class="part"><legend><b>${p.name}</b> <span>${done === all.length ? 'All connected' : `${done} of ${all.length}`}</span></legend>
<button class="whole" data-full="${place(p)}" aria-haspopup="dialog">Full diagram<span class="sr"> of the ${p.name}</span></button>
<details data-drawing="${place(p)}"${drawn.get(place(p)) ?? i === 0 ? ' open' : ''}><summary>${p.also ? 'From the board' : 'Drawing'}</summary>${diagramSvg(app.b, p, ticks)}</details>
${p.also ? `<details data-drawing="${place(p)}-module"${drawn.get(`${place(p)}-module`) ?? true ? ' open' : ''}><summary>Every pin on the module</summary>${moduleSvg(app.b, p, ticks)}<p class="small">This is SparkFun’s module, chip side up. Its names are printed underneath. Others differ: Pololu’s has VM and GND in different places. <b>Match the names on yours, not the position.</b></p></details>` : ''}
${all.map(w => { const k = tickKey(p, w); return `<label class="wire"><input type="checkbox" data-tick="${k}"${ticks.has(k) ? ' checked' : ''}><b>${pins[w.id] ? name(w.id) : w.id}</b><span>to ${w.to}</span></label>`; }).join('')}
${p.notes.map(t => `<p class="small">${t}</p>`).join('')}</fieldset>`; }).join('')}
<div class="chips"><button id="showpins">Show these pins on the board</button><button id="print2">Print pinout card</button></div>` : '<div><h2>Wiring</h2><p>Add a part on the Build tab to see how to wire it.</p></div>'}
${tips.length ? `<div><h3>Good to know</h3>${tips.map(([, t]) => `<p class="note advice">${t}</p>`).join('')}</div>` : ''}`;
  if (focus) $('wiring').querySelector(`[data-tick="${focus}"]`)?.focus({ preventScroll: true });
  $('tab-wiring').innerHTML = `Wiring${wrong.length ? ` <span class="count">${wrong.length}<span class="sr"> to fix</span></span>` : ''}`;
});
$('wiring').addEventListener('change', e => {
  const k = e.target.dataset.tick;
  if (k) tick(k, e.target.checked);
});
// toggle doesn't bubble, so it's caught on the way down.
$('wiring').addEventListener('toggle', e => { if (e.target.dataset.drawing) drawn.set(e.target.dataset.drawing, e.target.open); }, true);
$('body').addEventListener('click', e => {
  const full = e.target.closest('[data-full]'), parts = wires(app.s);
  // One part has a drawing of its own, with more on it than the one for them all.
  if (full) { whole = full.dataset.full === 'all' && parts.length === 1 ? place(parts[0]) : full.dataset.full; only = null; drawWhole(); $('whole').showModal(); $('wholeview').scrollTo(0, 0); return; }
  if (e.target.id !== 'showpins') return;
  if (isPhone()) setSize('half');
  flashPins();
});
