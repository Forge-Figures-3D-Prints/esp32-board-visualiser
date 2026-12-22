// Linking a button, switch or sensor to what it controls, and trying it out: the
// “Try it” box on the Build and Pin tabs. Trying things isn't saved and can't be undone.
import { esc } from './page.js';
import { PARTS, partsOf } from './parts.js';
import { READINGS, amount, partOf } from './readings.js';
import { SHOWS, active, called, canBeControlled, canControl, controls, driven, hear, heard, level, link, list, matterThings, motorAt, partOrPin, press, reading, ruleOf, sense, sensorName, sensors, settle, shown, stayText, unshown, upper, usual, usualRule } from './sim.js';
import { screenSvg, screenText } from './screen.js';
import { $, app, change, draw, onDraw, onOpen } from './state.js';
import { toast } from './panel.js';

export const nameOf = g => partOrPin(app.s, g) ?? `GPIO${g}`;
const say = g => called(app.s, g);
export const inputs = () => list(app.s).filter(([, c]) => canControl(c)).map(([g]) => g);
export const outputs = () => list(app.s).filter(([, c]) => canBeControlled(c)).map(([g]) => g);
// Buttons are held down. Anything else stays the way you put it.
export const held = g => ['button', 'touch'].includes(app.s.cfg[g].part);
const verb = g => ({ touch: 'Touch', pir: 'Set off' })[app.s.cfg[g].part] ?? (held(g) ? 'Press' : 'Switch on');

// What people expect of a link from an input, or from a sensor when it names a part.
export function usualFor(s, by, part) {
  const x = sensors(s).find(x => x.by === +by && (!part || x.part === part));
  return x ? { rule: usualRule(s, x.by, x.part) } : usual(s.cfg[by]);
}
export function join(g, by, part) {
  const was = app.s;
  change(link(was, g, by, by === null ? {} : usualFor(was, by, part)));
  toast(by === null ? `Nothing controls ${say(g)} now.` : `${upper(part ? sensorName(was, by, part) : say(by))} now controls ${say(g)}.`, true);
}

// The first button or sensor with nothing to do, and a part it could switch.
function idea() {
  const busy = new Set(controls(app.s).map(([by]) => by));
  const ruling = list(app.s).map(([g]) => ruleOf(app.s, g)).filter(Boolean), by = inputs().find(g => app.s.cfg[g].part && !busy.has(g)), to = outputs().find(g => (app.s.cfg[g].part || motorAt(app.s, g)?.in1 === g) && !driven(app.s, g));
  const x = by === undefined && sensors(app.s).find(x => app.s.cfg[x.by].part && !ruling.some(r => r.by === x.by && partOf(r.read) === x.part));
  return to === undefined ? null : by !== undefined ? [by, to] : x ? [x.by, to, x.part] : null;
}

// Fills a box, for every link or only those with one pin. The buttons are only
// replaced when there are different ones, so one being held down stays put.
export function drawTry(box, only = null) {
  const rows = controls(app.s).filter(([by, outs]) => only === null || by === only || outs.some(([g]) => g === only)), hint = only === null && idea(), reads = readings(only), both = heard(app.s).filter(g => rows.some(([, outs]) => outs.some(([x]) => x === g)));
  const lit = screenText(app.s) !== null && (only === null || partsOf(app.s.cfg[only]).includes('oled') || shown(app.s).some(x => x.by === only)), left = lit ? unshown(app.s) : [];
  const html = `${rows.length + reads.length || lit ? `<h3>${rows.length + reads.length ? 'Try it' : 'On the display'}</h3>${lit ? `<div class="screen"></div>${left.length ? `<p class="small">The display has room for ${SHOWS} readings, so it leaves out ${left.map(x => `${READINGS[x.read].name.toLowerCase()} from ${esc(sensorName(app.s, x.by, partOf(x.read)))}`).join(' and ')}.</p>` : shown(app.s).length ? '' : '<p class="small">Add a sensor, such as a BME280, to show its readings here.</p>'}` : ''}${rows.map(([by]) => `<div class="try"><button id="${box.id}-go${by}" data-try="${by}" aria-describedby="${box.id}-${by}">${verb(by)} ${esc(say(by))}</button><p id="${box.id}-${by}" role="status"></p></div>`).join('')}${both.map(g => `<div class="try"><button data-other="${g}" aria-describedby="${box.id}-o${g}">Switch ${esc(say(g))} from your ${app.s.matter ? 'app' : 'other board'}</button><p id="${box.id}-o${g}" role="status"></p></div>`).join('')}${reads.map(({ by, read, outs }) => slide(box.id, by, read, outs, by === only && read === 'analog-volts')).join('')}` : ''}
${hint ? `<div class="note idea"><p>Should ${esc(hint[2] ? sensorName(app.s, hint[0], hint[2]) : say(hint[0]))} switch ${esc(say(hint[1]))}?</p><button data-join="${hint}">Link them</button></div>` : ''}`;
  if (box.dataset.html !== html) box.innerHTML = box.dataset.html = html;
  box.hidden = !rows.length && !reads.length && !hint && !lit;
  const screen = box.querySelector('.screen'), drawing = lit && screenSvg(app.s);
  if (screen && screen.dataset.svg !== drawing) screen.innerHTML = screen.dataset.svg = drawing;
  for (const [by, outs] of rows) {
    const on = active(app.s, by), btn = box.querySelector(`[data-try="${by}"]`), p = btn.nextElementSibling;
    btn.setAttribute('aria-pressed', on);
    const says = outs.map(([g, l]) => `${upper(say(g))} is ${glows(g) ? 'on' : 'off'}${l.stay && glows(g) && !on ? `, for ${stayText(l.stay)}` : ''}.`).join(' ');
    if (p.textContent !== says) p.textContent = says;
  }
  for (const g of both) {
    const p = $(`${box.id}-o${g}`), says = app.s.matter ? `Your app shows it ${glows(g) ? 'on' : 'off'}.` : `Both boards have it ${glows(g) ? 'on' : 'off'}.`;
    if (p.textContent !== says) p.textContent = says;
  }
  for (const { by, read, outs } of reads) {
    const v = reading(app.s, by, read), id = `${box.id}-${by}-${read}`, r = $(id), sent = matterThings(app.s).some(x => x.by === by && x.read === read), says = [...outs.map(g => `${upper(say(g))} is ${glows(g) ? 'on' : 'off'}.`), ...(sent ? [`Your app shows ${amount(read, v)}.`] : [])].join(' '), p = $(`${id}-p`);
    if (r && r !== dragged) r.value = v;
    if (r) { $(`${id}-o`).textContent = amount(read, v); r.setAttribute('aria-valuetext', amount(read, v)); }
    if (p.textContent !== says) p.textContent = says;
  }
}
// Each reading that controls something, or is on the display or in an app, and what it controls.
function readings(only) {
  const all = new Map([...shown(app.s), ...matterThings(app.s).filter(x => x.read)].map(({ by, read }) => [`${by}:${read}`, { by, read, outs: [] }]));
  for (const [g] of list(app.s)) {
    const r = ruleOf(app.s, g), k = r && `${r.by}:${r.read}`;
    if (r) all.set(k, { by: r.by, read: r.read, outs: [...(all.get(k)?.outs ?? []), g] });
  }
  return [...all.values()].filter(x => only === null || x.by === only || x.outs.includes(only));
}
// A slider for a reading, wide enough to reach the levels that matter. A pin's own voltage already has one on its tab.
function slide(box, by, read, outs, bare) {
  const r = READINGS[read], id = `${box}-${by}-${read}`, at = outs.flatMap(g => { const { on, off } = ruleOf(app.s, g); return [on, off]; }), span = r.slide[1] - r.slide[0];
  const min = Math.max(r.min, Math.min(r.slide[0], Math.min(...at) - span / 10)), max = Math.min(r.max, Math.max(r.slide[1], Math.max(...at) + span / 10));
  return `<div class="field">${bare ? '' : `<div class="row"><label for="${id}">${r.name}${PARTS[partOf(read)]?.i2c || sensors(app.s).length > 1 ? `, ${esc(sensorName(app.s, by, partOf(read)))}` : ''}</label><output id="${id}-o" for="${id}"></output></div><input type="range" id="${id}" data-sense="${by}:${read}" min="${min}" max="${max}" step="${r.step}" aria-describedby="${id}-p">`}<p id="${id}-p" role="status"></p></div>`;
}
let dragged = null;
document.addEventListener('input', e => {
  const k = e.target.dataset?.sense;
  if (!k) return;
  const [by, read] = k.split(':');
  dragged = e.target;
  app.s = sense(app.s, +by, read, +e.target.value);
  draw('pin'); again();
  dragged = null;
});
const glows = g => !['Off', 'LED off', 'Unused'].includes(level(app.s, String(g)).text);

// An output that stays on for a while goes off by itself, in real time.
const waits = new Map();
const stop = g => { clearTimeout(waits.get(g)); waits.delete(g); };
onOpen(() => [...waits.keys()].forEach(stop));
onDraw('try', () => {
  const staying = new Map(controls(app.s).flatMap(([, outs]) => outs).filter(([g, l]) => l.stay && app.s.on?.[g]));
  for (const g of waits.keys()) if (!staying.has(g)) stop(g);
  for (const [g, l] of staying) if (!waits.has(g)) waits.set(g, setTimeout(() => { stop(g); app.s = settle({ ...app.s, on: { ...app.s.on, [g]: false } }); draw(); }, l.stay * 1000));
  drawTry($('try'));
});

// The pin panel isn't redrawn while a button is down, because the button is in it.
let down = null;
function hold(g) { if (down !== null) return; down = g; app.s = press(app.s, g, true); draw('pin'); again(); }
function letGo() { if (down === null) return; const g = down; down = null; if (app.s.cfg[g]) app.s = press(app.s, g, false); draw('pin'); again(); }
const again = () => { if ($('trypin')) drawTry($('trypin'), +app.sel); };
function use(g) { if (held(g)) { hold(g); setTimeout(letGo, 250); } else { app.s = press(app.s, g, !active(app.s, g)); draw('pin'); again(); } }
const target = e => { const v = e.target.closest?.('[data-try]')?.dataset.try; return v === undefined ? null : +v; };
document.addEventListener('pointerdown', e => { const g = target(e); if (g !== null && held(g) && !e.button) hold(g); });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, letGo);
addEventListener('blur', letGo);
document.addEventListener('contextmenu', e => { if (target(e) !== null) e.preventDefault(); });
document.addEventListener('keydown', e => {
  const g = target(e);
  if (g === null || !held(g) || ![' ', 'Enter'].includes(e.key)) return;
  e.preventDefault();
  if (!e.repeat) hold(g);
});
document.addEventListener('keyup', e => { if ([' ', 'Enter'].includes(e.key)) letGo(); });
document.addEventListener('click', e => {
  const pair = e.target.closest?.('[data-join]')?.dataset.join, far = e.target.closest?.('[data-other]')?.dataset.other, g = target(e);
  if (pair) { const [by, to, part] = pair.split(','); join(+to, +by, part); $('body').focus({ preventScroll: true }); }
  else if (far) { app.s = hear(app.s, +far); draw('pin'); again(); }
  // A held button has already been dealt with, unless something other than a pointer pressed it, such as a screen reader.
  else if (g !== null && (!held(g) || !e.detail)) use(g);
});
