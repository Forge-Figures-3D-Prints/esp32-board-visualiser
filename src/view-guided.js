// Guided: four steps from an idea to a working board, for people who'd rather not start
// with pins. It only puts what the other views have in order. Step 1's list of parts and
// what's in the setup are in src/view-build.js, and the code and serial monitor are
// moved in from Full by setView() in src/panel.js.
import { fullSvg } from './diagram.js';
import { esc } from './page.js';
import { pairing } from './matter.js';
import { PROJECTS, card, project, willDo } from './projects.js';
import { setOrigin } from './saved.js';
import { READINGS } from './readings.js';
import { STAYS, called, link, linkOf, list, matterThings, ruleOf, shared, stayText, upper, warnings, wires } from './sim.js';
import { $, app, change, draw, guided, isEmpty, onDraw, onOpen, onSave } from './state.js';
import { currentTab, hideToast, isPhone, onTab, openTab, setSize, setView, steps, toast } from './panel.js';
import { flashPins, showPin } from './view-board.js';
import { put } from './view-code.js';
import { rule } from './view-pin.js';
import { drawTry } from './view-try.js';
import { tick, wireList, wireText } from './view-wiring.js';

const FIRST = '<p>Choose something to make first, and it shows up here.</p><button data-step="choose" class="main">Choose a project</button>';

// Making something here counts as choosing Guided. Otherwise having a setup would open Full next time.
onSave(() => { if (guided()) try { if (!localStorage.getItem('view')) localStorage.setItem('view', 'guided'); } catch { /* storage is optional */ } });

// 1. Choose
let wire = null;  // the wire on show in the Wire step
onOpen(() => {
  wire = null;
  $('cards').innerHTML = Object.keys(PROJECTS).map(k => {
    const p = card(app.b.id, k), { why } = project(app.b.id, k);
    return `<article><h3>${p.name}</h3><p>${p.does}</p><p class="small"><b>You need</b> ${p.needs}.${p.note ? ` ${p.note}` : ''}</p>${why ? `<p class="small why">${why}</p>` : `<button data-make="${k}">Make this<span class="sr">: ${p.name}</span></button>`}</article>`;
  }).join('');
});
function make(k) {
  const had = !isEmpty(app.s), { s } = project(app.b.id, k);
  wire = null;
  app.sel = null;
  setOrigin(app.b.id);
  change(s);
  if (isPhone()) setSize('half');
  const [first] = wires(s);
  if (first) flashPins(first.g);
  toast(`${card(app.b.id, k).name} is set up${had ? ' and replaced your setup' : ''}. ${first ? 'Next, wire it.' : 'There’s nothing to wire.'}`, true);
}

// 2. Wire
onDraw('wire', () => {
  const empty = isEmpty(app.s), all = wireList(wires(app.s)), wrong = warnings(app.s).filter(w => w[2] === 'problem');
  $('wiresteps').hidden = !all.length;
  $('wirefirst').innerHTML = empty ? FIRST : `${all.length ? '<p class="note problem"><b>Unplug the board before you connect anything.</b></p>' : '<p>There’s nothing to wire in this setup. Go on to the next step.</p>'}${wrong.map(([g, t]) => `<p class="note problem"><b>To fix:</b> ${t}${g === null ? '' : ` <button class="quiet" data-pin="${g}">Show the pin</button>`}</p>`).join('')}`;
  if (!all.length) return;
  let i = all.findIndex(x => x.key === wire);
  if (i < 0) i = Math.max(0, all.findIndex(x => !app.ticks.has(x.key)));
  const { p, key } = all[i], done = all.filter(x => app.ticks.has(x.key)).length, says = wireText(all[i], i, all.length);
  wire = key;
  // Written only when it changes, so a screen reader hears each wire once.
  if ($('wiretext').innerHTML !== says) $('wiretext').innerHTML = says;
  $('wireview').innerHTML = fullSvg(app.b, p, new Set(), key);
  $('gprev').disabled = i === 0;
  $('gnext').disabled = i === all.length - 1;
  $('gdone').checked = app.ticks.has(key);
  // A module that switches something else isn't finished until that's wired to it too.
  const load = done === all.length ? wires(app.s).filter(x => ['d4184', 'relay'].includes(x.k)) : [];
  const count = done < all.length ? `${done} of ${all.length} connected.` : load.length ? `All ${done} wires to the board are connected. What the ${load[0].name} switches still has to be wired to it, as its note says.` : `All ${done} wires are connected. Go on to the next step.`;
  if ($('wirecount').textContent !== count) $('wirecount').textContent = count;
  $('wirenotes').innerHTML = `${shared(app.s).length ? '<p class="small"><b>Wire both boards like this.</b> One with only the button still works as a switch, and one with only the light still gets switched.</p>' : ''}<p class="small">Go by the names printed on your part, since the order of its pins can differ from the drawing.</p>${[...new Set([...p.notes, ...load.flatMap(x => x.notes)])].map(t => `<p class="small">${t.replace('on its Pin tab', 'on its Pin tab in Full')}</p>`).join('')}`;
});
function move(by) {
  const all = wireList(wires(app.s)), at = all[all.findIndex(x => x.key === wire) + by];
  if (!at) return;
  wire = at.key;
  draw();
  // At either end the button just used is switched off, so the keyboard's place moves on.
  if ($(by > 0 ? 'gnext' : 'gprev').disabled) $('gdone').focus({ preventScroll: true });
}
$('gdone').addEventListener('change', e => tick(wire, e.target.checked));

// 3. Try. The settings are plain sentences, with a box for each level.
const level = (g, k, v, r) => `<input type="number" inputmode="${r.min < 0 ? 'text' : 'decimal'}" data-level="${k}" data-at="${g}" min="${r.min}" max="${r.max}" step="${+(10 ** -r.dp).toFixed(2)}" aria-label="${k === 'on' ? 'Switches on at' : 'Switches off at'}, in ${r.unit}">${r.unit === '%' ? '%' : ` ${r.unit}`}`;
const settings = () => list(app.s).map(([g]) => {
  const r = ruleOf(app.s, g), l = linkOf(app.s, g), name = esc(upper(called(app.s, g)));
  if (r) { const x = READINGS[r.read]; return `<p>${name} comes on when the ${x.name.toLowerCase()} goes ${r.above ? 'above' : 'below'} <span>${level(g, 'on', r.on, x)}</span>, and goes off again ${r.above ? 'below' : 'above'} <span>${level(g, 'off', r.off, x)}</span>.</p>`; }
  if (l && !l.toggle) return `<p>${name} comes on with ${esc(called(app.s, l.by))}, then <select data-stay="${g}" aria-label="How long it stays on afterwards">${[0, ...STAYS].map(n => `<option value="${n}">${n ? `stays on for ${stayText(n)}` : 'goes off straight away'}</option>`).join('')}</select></p>`;
  return '';
}).join('');
function drawSettings(all = false) {
  const html = settings(), box = $('settings');
  if (box.dataset.html !== html) box.innerHTML = box.dataset.html = html;
  box.hidden = !html;
  // The box someone is typing in is left alone until they're done.
  for (const x of box.querySelectorAll('input,select')) if (all || x !== document.activeElement) x.value = x.dataset.stay ? linkOf(app.s, x.dataset.stay).stay : ruleOf(app.s, x.dataset.at)[x.dataset.level];
}
onDraw('trybox', () => {
  const empty = isEmpty(app.s);
  drawTry($('trybox'));
  drawSettings();
  const idle = !empty && $('trybox').hidden, does = idle ? willDo(app.s) : [];
  const hint = empty ? FIRST : idle ? '<p>There’s nothing to press or slide in this setup. This is what it does once it’s on your board:</p>' : '<p>This is a simulation, so nothing here reaches a real board. Try things out and watch what happens.</p>';
  if ($('tryhint').dataset.html !== hint) $('tryhint').innerHTML = $('tryhint').dataset.html = hint;
  $('willdo').innerHTML = does.length ? `<ul>${does.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
});
$('settings').addEventListener('change', e => {
  const { level: k, at, stay } = e.target.dataset;
  if (stay) change(link(app.s, +stay, app.s.cfg[stay].by, { stay: +e.target.value }));
  else if (Number.isFinite(e.target.valueAsNumber)) rule({ [k]: e.target.valueAsNumber }, +at);
  drawSettings(true);
});

// 4. Flash your board
const scans = s => s.wifi || s.ble;
onDraw('putway', () => {
  const empty = isEmpty(app.s);
  const twice = shared(app.s).length ? '<p><b>Do this for each board.</b> If the other one is a different kind, choose “Move this setup to another board” under the board’s name first, and wire it as this shows for that board.</p>' : '';
  const html = empty ? FIRST : twice + (navigator.serial
    ? '<p>Plug the board in with a USB data cable. There’s nothing to install and no code to write.</p><button data-putit class="main">Flash my board</button>' + (scans(app.s) ? '<p>When it’s done, choose “Open serial monitor” to see what it finds.</p>' : '')
    : '<p>This browser can’t reach a board. Send yourself a link to this setup and open it in Chrome or Edge on a computer. “Flash my board” is on its Code tab.</p><div class="chips"><button data-share class="main">Copy link to this setup</button><button data-putit="byhand">Use the Arduino IDE instead</button></div>') + (matterThings(app.s).length ? `<h3>Then pair it</h3>${pairing}` : '');
  if ($('putway').dataset.html !== html) $('putway').innerHTML = $('putway').dataset.html = html;
  $('seecode').hidden = empty;
  if (empty) see(false);
});
function see(on) { $('seen').hidden = !on; $('seecode').setAttribute('aria-expanded', on); $('seecode').textContent = on ? 'Hide the code' : 'See the code'; }

// What a tapped pin is, above whichever step is open.
onDraw('peek', () => {
  const { pins, s, sel } = app, show = guided() && sel !== null;
  $('peek').hidden = !show;
  if (!show) return;
  const p = pins[sel], goes = wires(s).flatMap(x => x.pins.filter(w => w.id === sel).map(w => `<li><b>${x.name}:</b> connect to ${w.to}</li>`));
  $('peek').innerHTML = `<h2>${p.name}${p.label ? ` <small>${p.label}</small>` : ''}</h2><p>${p.note}</p>${goes.length ? `<ul class="plain">${goes.join('')}</ul>` : ''}<div class="chips">${p.power || p.reserved ? '' : `<button data-fullpin="${sel}">Set up this pin yourself</button>`}<button data-unpeek>Close</button></div>`;
});

// Back and Next, and where they lead.
const NEXT = { choose: 'Next: wire it', wire: 'Next: try it', try: 'Next: flash your board' };
// Wire is passed over when there's nothing to wire.
const beside = by => { const to = steps[steps.indexOf(currentTab()) + by]; return to === 'wire' && !wires(app.s).length && !isEmpty(app.s) ? steps[steps.indexOf(to) + by] : to; };
function drawOnward() {
  const at = currentTab(), i = steps.indexOf(at), last = i === steps.length - 1;
  $('back').hidden = i < 1;
  $('next').hidden = last || isEmpty(app.s);
  $('next').textContent = at === 'choose' && beside(1) === 'try' ? 'Next: see what it does' : NEXT[at] ?? '';
  $('onward').hidden = $('back').hidden && $('next').hidden;
}
onDraw('onward', drawOnward);
onTab(() => {
  if (!guided()) return;
  if (app.sel !== null) { app.sel = null; draw(); }
  if (app.s) drawOnward();
});
const go = name => { hideToast(); openTab(name); $('body').focus({ preventScroll: true }); };

document.addEventListener('click', e => {
  const btn = e.target.closest('button'), d = btn?.dataset;
  if (!btn) return;
  if (d.make) make(d.make);
  else if (d.step) go(d.step);
  else if (btn.id === 'back') go(beside(-1));
  else if (btn.id === 'next') go(beside(1));
  else if (btn.id === 'gprev') move(-1);
  else if (btn.id === 'gnext') move(1);
  else if ('putit' in d) put(d.putit === 'byhand');
  else if (btn.id === 'seecode') see($('seen').hidden);
  else if ('unpeek' in d) { const at = app.sel; app.sel = null; draw(); $('bench').querySelector(`[data-pin="${at}"]`)?.focus({ preventScroll: true }); }
  // Opens one pin in Full, for now: only the switch changes which view opens next time.
  else if (d.fullpin) { setView('full'); showPin(d.fullpin); }
});
