// The Pin tab: what the chosen pin does, and how to set it up.
import { esc } from './page.js';
import { PARTS, partsOf } from './parts.js';
import { addPart } from './pick.js';
import { READINGS, amount, editRule, partOf, readsOf } from './readings.js';
import { BLINKS, COLORS, FREQS, LABEL, STAYS, called, canBeControlled, canControl, cleanLabel, configure, driven, level, link, linkOf, modesFor, motorAt, motorDoes, motors, onLow, ruleOf, sensorName, sensors, setMotor, settle, signal, stayText, tidy, warnings, wires } from './sim.js';
import { $, app, cfg, change, draw, onDraw, onOpen, remember, save } from './state.js';
import { toast } from './panel.js';
import { drawTry, inputs, join, nameOf, outputs, usualFor } from './view-try.js';

const MODE = { off: 'Unused', output: 'Output', input: 'Input', pwm: 'PWM', analog: 'Analog in', rgb: 'RGB LED' };
export const modeName = (p, m) => m === 'bus' ? p.bus.join(' ') : MODE[m];
const FOR = { off: 'Does nothing', output: 'On or off', input: 'Buttons, switches', pwm: 'Dimming, servos', analog: 'Dials, sensors', rgb: 'Set its colour' };
const BUS = { I2C: 'Small sensors, screens', SPI: 'Colour screens, SD cards', UART: 'GPS, other boards' };

const press = on => `aria-pressed="${!!on}"`;
const choice = (key, legend, opts, cur) => `<fieldset><legend>${legend}</legend><div class="chips${opts[0][2] ? ' modes' : ''}">${opts.map(([v, t, hint]) => `<button id="${key}-${v}" data-set="${key}" data-v="${v}" ${press(String(v) === String(cur))}>${hint ? `<b>${t}</b><span>${hint}</span>` : t}</button>`).join('')}</div></fieldset>`;
const slider = (key, label, max, step, val, text) => `<div class="field"><div class="row"><label for="${key}">${label}</label><output id="${key}-o" for="${key}">${text}</output></div><input type="range" id="${key}" data-range="${key}" min="0" max="${max}" step="${step}" value="${val}"></div>`;
// What an output is controlled by, and how.
const PRESSED = { button: 'pressed', touch: 'touched', pir: 'there’s movement' };
function control(g, c) {
  const l = linkOf(app.s, g), from = inputs(), named = x => { const n = nameOf(x); return n === `GPIO${x}` ? n : `${esc(n)} (GPIO${x})`; };
  const r = ruleOf(app.s, g), reads = sensors(app.s), sensor = ({ by, part }) => PARTS[part]?.i2c ? PARTS[part].name : named(by);
  const by = choice('by', 'Controlled by', [['none', 'Nothing'], ...from.map(x => [x, named(x)]), ...reads.map(x => [`${x.by}:${x.part}`, sensor(x)])], r ? `${r.by}:${partOf(r.read)}` : l?.by ?? 'none');
  const level = c.mode === 'output' && !motorAt(app.s, g) ? choice('value', 'The pin turns it on when it’s', [[0, 'High'], [1, 'Low']], c.value) : '';
  if (r) return by + ruled(r) + level;
  if (!l) return `${by}${from.length + reads.length ? '' : `<p class="small">A button, a motion sensor or a reading such as temperature can switch this. <button class="quiet" data-bring="button">Add a button</button> <button class="quiet" data-bring="pir">Add a motion sensor</button> <button class="quiet" data-bring="dht22">Add a temperature sensor</button></p>`}`;
  const when = PRESSED[app.s.cfg[l.by].part] ?? 'it’s on', each = { button: 'Each press', touch: 'Each touch', pir: 'Each movement' }[app.s.cfg[l.by].part] ?? 'Each time it’s switched on';
  return `${by}${choice('how', 'What it does', [['toggle', 'Switch on or off', each], ['follow', `On while ${when}`, 'Then off']], l.toggle ? 'toggle' : 'follow')}
${l.toggle ? '' : `<div class="field"><label for="stay">Stay on afterwards</label><select id="stay">${[0, ...STAYS].map(n => `<option value="${n}"${n === l.stay ? ' selected' : ''}>${n ? `For ${stayText(n)}` : 'No'}</option>`).join('')}</select></div>`}
${level}`;
}
// When a reading switches it.
const VOLTS = { soil: 'Wetter soil gives a lower voltage, and every sensor differs. ', ldr: 'More light gives a higher voltage. ', pot: '' };
function ruled({ by, read, above, on, off }) {
  const r = READINGS[read], reads = readsOf(partOf(read)), part = app.s.cfg[by].part, unit = r.unit === '%' ? '%' : ` ${r.unit}`;
  const box = (k, label, v) => `<div class="field"><label for="${k}">${label}</label><div class="unit"><input type="number" inputmode="${r.min < 0 ? 'text' : 'decimal'}" id="${k}" data-rule="${k}" min="${r.min}" max="${r.max}" step="${+(10 ** -r.dp).toFixed(2)}" value="${v}" aria-describedby="${k}-u"><span id="${k}-u">${unit.trim()}</span></div></div>`;
  return `${reads.length > 1 ? choice('read', 'Reading', reads.map(x => [x, READINGS[x].name]), read) : ''}
${choice('above', `Switch on when the ${r.name.toLowerCase()} goes`, [[1, 'Above'], [0, 'Below']], above ? 1 : 0)}
<div class="pair">${box('on', 'Switch on at', on)}${box('off', 'Switch off at', off)}</div>
<p class="small">In between, it stays as it is, so it doesn’t keep clicking on and off. ${read === 'analog-volts' ? `${VOLTS[part] ?? ''}${part === 'pot' ? '' : 'To pick your levels, put this on your board and watch the Monitor tab, where 1650 means 1.65 V. If a wire comes loose it can’t tell, so don’t rely on it for anything that could flood or overheat.'}` : 'If the sensor stops answering, it switches off.'}</p>`;
}
// What a motor does, on any of its driver's pins. A button that switches it takes over.
const motorOf = g => motors(app.s).find(m => m.g === +g) ?? motorAt(app.s, g);
const motorSet = g => { const m = motorOf(g); return m && !driven(app.s, m.in1) && !driven(app.s, m.in2) ? choice('motor', 'The motor', [['test', 'Test run'], ['forward', 'Forward'], ['backward', 'Backward'], ['stop', 'Stopped']], motorDoes(app.s, m)) + (motorDoes(app.s, m) === 'test' ? '<p class="small">Forward, stopped, backward, stopped, over and over.</p>' : '') : ''; };
// What an input controls.
function controlling(g, c) {
  if (!canControl(c)) return '';
  const to = outputs();
  return `<fieldset><legend>Controls</legend>${to.length ? `<div class="chips">${to.map(x => `<button id="to-${x}" data-to="${x}" ${press(linkOf(app.s, x)?.by === g)}>${esc(nameOf(x))}${nameOf(x) === `GPIO${x}` ? '' : ` (GPIO${x})`}</button>`).join('')}</div><p class="small">Counts as on when the pin is connected to ${onLow(c) ? 'GND' : '3.3 V'}.</p>` : '<p class="small">Nothing yet. Add something it can switch, such as a relay or an LED, on the Build tab.</p>'}</fieldset>`;
}
// What each sensor on a pin controls.
const reading = g => sensors(app.s).filter(x => x.by === g).map(({ part }) => {
  const to = outputs(), id = x => `${x}-${part}`;
  return to.length ? `<fieldset><legend>${part === 'analog' ? 'Controls' : `${PARTS[part].name} controls`}</legend><div class="chips">${to.map(x => { const r = ruleOf(app.s, x); return `<button id="to-${id(x)}" data-to="${x}" data-part="${part}" ${press(r?.by === g && partOf(r.read) === part)}>${esc(nameOf(x))}${nameOf(x) === `GPIO${x}` ? '' : ` (GPIO${x})`}</button>`; }).join('')}</div><p class="small">Its levels are on that pin’s own tab.</p></fieldset>` : '';
}).join('');
const show = { duty: v => `${v}%`, mv: v => `${(v / 1000).toFixed(2)} V` };
function wave(id) {
  const l = level(app.s, id);
  if (l.v === null) return '';
  const y = v => 58 - v * 50;
  let d = `M0 ${y(l.v)}H300`;
  if (l.kind === 'pwm' && l.v > 0 && l.v < 1) d = `M0 ${y(0)}` + [0, 1, 2, 3].map(i => `V${y(1)}H${i * 75 + l.v * 75}V${y(0)}H${(i + 1) * 75}`).join('');
  return `<svg class="wave" viewBox="0 0 300 64" preserveAspectRatio="none" role="img" aria-label="Signal: ${l.text}"><path d="${d}"/></svg>`;
}

let details = false;  // whether the technical details are open, kept from pin to pin
onOpen(() => { details = false; });
onDraw('pin', () => {
  const { pins, s, sel } = app;
  if (sel === null) { $('pin').innerHTML = '<h2>No pin chosen</h2><p>Tap a pin on the board to see what it does and set it up.</p>'; return; }
  const p = pins[sel], c = cfg(sel), focus = document.activeElement?.id, fixed = p.power || p.reserved;
  const tags = fixed ? [] : [p.label, p.adc, p.bus?.join(' '), p.pwm && 'PWM', p.inputOnly && 'Input only', p.touch !== undefined && `Touch ${p.touch}`, p.usb && 'USB', p.console && `Serial ${p.console}`, p.wake && 'Deep-sleep wake', p.jtag && `JTAG ${p.jtag}`, p.strap && 'Read at boot', ...p.alt].filter(Boolean);
  const blink = () => choice('blink', 'Blink', [[0, 'Steady'], ...BLINKS], c.blink ?? 0);
  const linked = driven(s, sel), linking = () => canBeControlled(c) ? control(+sel, c) : '';
  const controls = {
    output: () => linked || (motorAt(s, sel) && !motorSet(sel)) ? linking() + (motorAt(s, sel) ? '<p class="small">The motor only goes one way at a time. Switching one way on switches the other off.</p>' : '') : motorSet(sel) ? motorSet(sel) + linking() : (c.blink ? '' : choice('value', 'Level', [[1, 'High'], [0, 'Low']], c.value)) + blink() + linking(),
    input: () => (p.inputOnly ? '' : choice('pull', 'Internal resistor', [['up', 'Pull-up'], ['down', 'Pull-down'], ['none', 'None']], c.pull)) + choice('ext', 'Try a signal on it', [['open', 'Nothing'], ['high', '3.3 V'], ['low', 'Ground']], c.ext) + controlling(+sel, c) + reading(+sel),
    pwm: () => motorSet(sel) + slider('duty', motorOf(sel) ? 'Speed (duty cycle)' : 'Duty cycle', 100, 1, c.duty, show.duty(c.duty)) + `<div class="field"><label for="freq">Frequency</label><select id="freq">${Object.keys(FREQS).map(f => `<option value="${f}"${+f === c.freq ? ' selected' : ''}>${f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz (servo)'}</option>`).join('')}</select></div>`,
    analog: () => slider('mv', 'Try a voltage on it', 3300, 10, c.mv, show.mv(c.mv)) + reading(+sel),
    bus: () => reading(+sel),
    rgb: () => choice('color', 'Colour', Object.keys(COLORS).filter(k => !linked || k !== 'off').map(k => [k, k[0].toUpperCase() + k.slice(1)]), c.color) + (c.color === 'off' || linked ? '' : blink()) + linking(),
  }[c.mode]?.() ?? '';
  const goes = wires(s).flatMap(x => x.pins.filter(w => w.id === sel).map(w => `<li><b>${x.name}:</b> connect to ${w.to}</li>`));
  $('pin').innerHTML = `<div><h2>${p.name}${p.label ? ` <small>${p.label}</small>` : ''}</h2><p>${p.note}</p></div>
${goes.length ? `<ul class="plain">${goes.join('')}</ul>` : ''}
${warnings(s).filter(([g]) => String(g) === sel).map(([, t, k]) => `<p class="note ${k}">${t}</p>`).join('')}
${fixed ? '' : choice('mode', 'Use this pin as', modesFor(p).map(m => [m, modeName(p, m), m === 'bus' ? BUS[p.bus[0]] : FOR[m]]), c.mode)}${controls}<div id="trypin" class="tries" hidden></div><div id="wave">${wave(sel)}</div>
${c.mode === 'off' || fixed ? '' : `<div class="field"><label for="label">Your name for this pin</label><input id="label" maxlength="${LABEL}" autocomplete="off" placeholder="For example, Door sensor" value="${esc(c.label ?? '')}"></div>`}
${tags.length ? `<details${details ? ' open' : ''}><summary>Technical details</summary><ul class="tags">${tags.map(t => `<li>${t}</li>`).join('')}</ul></details>` : ''}`;
  drawTry($('trypin'), +sel);
  if (focus) $(focus)?.focus({ preventScroll: true });
});
// Trying a link changes the signal without redrawing the rest of this tab. It comes
// after the rest, which has to be drawn first when another board opens.
onDraw('wave', () => { if ($('trypin')) drawTry($('trypin'), +app.sel); if ($('wave')) $('wave').innerHTML = wave(app.sel); });
$('pin').addEventListener('toggle', e => { if (e.target.isConnected) details = e.target.open; }, true);

const set = c => change({ ...app.s, cfg: { ...app.s.cfg, [app.sel]: c } });
$('pin').addEventListener('click', e => {
  const b = e.target.closest('button')?.dataset, g = +app.sel;
  if (b?.part) { const r = ruleOf(app.s, b.to); return join(+b.to, r?.by === g && partOf(r.read) === b.part ? null : g, b.part); }
  if (b?.to) return join(+b.to, linkOf(app.s, b.to)?.by === g ? null : g);
  if (b?.bring) {
    const { s, at, why } = addPart(app.s, b.bring);
    if (!s) return toast(why);
    change(link(s, g, at, usualFor(s, at)));
    return toast(`${PARTS[b.bring].name} added on ${app.pins[at].name}. It controls ${called(app.s, g)}.`, true);
  }
  const d = e.target.closest('[data-set]')?.dataset, c = cfg(app.sel);
  if (!d) return;
  if (d.set === 'mode') {
    if (d.v === c.mode) return;
    const off = (motorAt(app.s, g) ? ['tb6612'] : partsOf(c)).map(k => PARTS[k].name);
    set({ ...configure(d.v, app.pins[app.sel]), ...(d.v !== 'off' && c.label ? { label: c.label } : {}) });
    if (off.length) toast(`${off.join(' and ')} removed, because ${off.length > 1 ? 'they need' : 'it needs'} ${app.pins[app.sel].name} set up the way it was.`, true);
  } else if (d.set === 'blink') { const { blink, ...rest } = c; set(+d.v ? { ...rest, blink: +d.v } : rest); }
  else if (d.set === 'by') {
    const [by, part] = d.v.split(':');
    if (e.target.closest('button').getAttribute('aria-pressed') !== 'true') join(g, by === 'none' ? null : +by, part);
  }
  else if (d.set === 'read') rule({ read: d.v });
  else if (d.set === 'above') rule({ above: d.v === '1' });
  else if (d.set === 'motor') change(setMotor(app.s, motorOf(g), d.v));
  else if (d.set === 'how') change(link(app.s, g, c.by, { toggle: d.v === 'toggle' }));
  else if (d.set === 'ext') change(signal(app.s, g, d.v));
  else set({ ...c, [d.set]: d.set === 'value' ? +d.v : d.v });
});

// Changes when a reading switches a pin.
export function rule(how, g = app.sel) {
  const c = cfg(g), next = editRule(c.rule, app.s.cfg[c.by], how), { min, max } = READINGS[next.read], to = how.on ?? how.off;
  if (to < min || to > max) toast(`This reading goes from ${amount(next.read, min)} to ${amount(next.read, max)}.`);
  else if (how.off !== undefined && (next.above ? to >= next.on : to <= next.on)) toast(`It has to switch off ${next.above ? 'below' : 'above'} ${amount(next.read, next.on)}, where it switches on.`);
  if (to === undefined) return change(link(app.s, g, c.by, { rule: next }));
  // Typing a level leaves this tab as it is, so Tab and a click on the next thing still land.
  remember();
  app.s = tidy(link(app.s, g, c.by, { rule: next }));
  save();
  if ($('on') && g === app.sel) levels();
  draw('pin');
}
const levels = () => { for (const k of ['on', 'off']) $(k).value = cfg(app.sel).rule[k]; };

// Dragging a slider or typing a name is one undo step, and must not rebuild the box it's in.
let dragging = false;
$('pin').addEventListener('input', e => {
  const k = e.target.dataset.range, { s, sel } = app;
  if (!k && e.target.id !== 'label') return;
  if (!dragging) { remember(); dragging = true; }
  const { label, ...rest } = cfg(sel), name = k ? label : cleanLabel(e.target.value);
  app.s = settle({ ...s, cfg: { ...s.cfg, [sel]: { ...rest, ...(name ? { label: name } : {}), ...(k ? { [k]: +e.target.value } : {}) } } });
  if (k) { $(`${k}-o`).textContent = show[k](+e.target.value); $('wave').innerHTML = wave(sel); }
  if (k && $('trypin')) drawTry($('trypin'), +sel);
  draw('pin');
});
$('pin').addEventListener('change', e => {
  if (e.target.dataset.range || e.target.id === 'label') { dragging = false; save(); draw(); }
  const r = e.target.dataset.rule;
  if (r) { if (Number.isFinite(e.target.valueAsNumber)) rule({ [r]: e.target.valueAsNumber }); else levels(); }
  if (e.target.id === 'stay') change(link(app.s, app.sel, cfg(app.sel).by, { stay: +e.target.value }));
  if (e.target.id === 'freq') set({ ...cfg(app.sel), freq: +e.target.value });
});
