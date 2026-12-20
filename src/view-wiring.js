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
function drawWhole() {
  if (whole === 'all') {
    $('wholetitle').textContent = `All parts wired to the ${app.b.name}`;
    $('wholehint').innerHTML = 'Wires join where there’s a dot, so those parts share one pin on the board. A breadboard is an easy way to join them. Lines that cross without a dot don’t touch. Go by the names printed on your parts, since the order of their pins can differ.<span class="swipe"> Swipe to see it all.</span>';
    $('wholeview').innerHTML = allSvg(app.b, wires(app.s), app.ticks);
    $('wholeflip').hidden = true;
    return;
  }
  const p = wires(app.s).find(x => place(x) === whole);
  if (!p) return $('whole').close();
  $('wholetitle').textContent = `${p.name} and ${app.b.name}`;
  $('wholehint').innerHTML = p.also ? `SparkFun’s module with the ${chip ? 'chip' : 'printed names'} facing you. <b>Match the names printed on yours, not the position.</b><span class="swipe"> Swipe sideways to see it all.</span>` : 'Go by the names printed on your part, since the order of its pins can differ from the drawing.';
  $('wholeview').innerHTML = fullSvg(app.b, p, app.ticks, chip);
  $('wholeflip').hidden = !p.also;
  $('wholeflip').textContent = `Show the ${chip ? 'label' : 'chip'} side`;
}
$('wholeflip').addEventListener('click', () => { chip = !chip; draw(); drawWhole(); });
// The button is drawn again when anything changes, so the browser can't always give it the focus back.
$('whole').addEventListener('close', () => $('wiring').querySelector(`[data-full="${whole}"]`)?.focus({ preventScroll: true }));
// Which side of a module is drawn: the one with the names on it, or the chip.
let chip = false;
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
${p.also ? `<details data-drawing="${place(p)}-module"${drawn.get(`${place(p)}-module`) ?? true ? ' open' : ''}><summary>Every pin on the module</summary>${moduleSvg(app.b, p, ticks, chip)}<p class="small">This is SparkFun’s module with the ${chip ? 'chip' : 'printed names'} facing you. Others differ: Pololu’s has VM and GND in different places. <b>Match the names printed on yours, not the position.</b></p><button id="flip">Show the ${chip ? 'label' : 'chip'} side</button></details>` : ''}
${all.map(w => { const k = tickKey(p, w); return `<label class="wire"><input type="checkbox" data-tick="${k}"${ticks.has(k) ? ' checked' : ''}><b>${pins[w.id] ? name(w.id) : w.id}</b><span>to ${w.to}</span></label>`; }).join('')}
${p.notes.map(t => `<p class="small">${t}</p>`).join('')}</fieldset>`; }).join('')}
<div class="chips"><button id="showpins">Show these pins on the board</button><button id="print2">Print pinout card</button></div>` : '<div><h2>Wiring</h2><p>Add a part on the Build tab to see how to wire it.</p></div>'}
${tips.length ? `<div><h3>Good to know</h3>${tips.map(([, t]) => `<p class="note advice">${t}</p>`).join('')}</div>` : ''}`;
  if (focus) $('wiring').querySelector(`[data-tick="${focus}"]`)?.focus({ preventScroll: true });
  $('tab-wiring').innerHTML = `Wiring${wrong.length ? ` <span class="count">${wrong.length}<span class="sr"> to fix</span></span>` : ''}`;
});
$('wiring').addEventListener('change', e => {
  const k = e.target.dataset.tick;
  if (!k) return;
  e.target.checked ? app.ticks.add(k) : app.ticks.delete(k);
  store(); draw();
});
// toggle doesn't bubble, so it's caught on the way down.
$('wiring').addEventListener('toggle', e => { if (e.target.dataset.drawing) drawn.set(e.target.dataset.drawing, e.target.open); }, true);
$('wiring').addEventListener('click', e => {
  if (e.target.id === 'flip') { chip = !chip; draw(); $('flip').focus({ preventScroll: true }); return; }
  const full = e.target.closest('[data-full]');
  if (full) { whole = full.dataset.full; drawWhole(); $('whole').showModal(); $('wholeview').scrollTo(0, 0); return; }
  if (e.target.id !== 'showpins') return;
  if (isPhone()) setSize('half');
  flashPins();
});
