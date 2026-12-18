// The Pin tab: what the chosen pin does, and how to set it up.
import { esc } from './page.js';
import { PARTS, partsOf } from './parts.js';
import { BLINKS, COLORS, FREQS, LABEL, cleanLabel, configure, level, modesFor, warnings, wires } from './sim.js';
import { $, app, cfg, change, draw, onDraw, onOpen, remember, save } from './state.js';
import { toast } from './panel.js';

const MODE = { off: 'Unused', output: 'Output', input: 'Input', pwm: 'PWM', analog: 'Analog in', rgb: 'RGB LED' };
export const modeName = (p, m) => m === 'bus' ? p.bus.join(' ') : MODE[m];
const FOR = { off: 'Does nothing', output: 'On or off', input: 'Buttons, switches', pwm: 'Dimming, servos', analog: 'Dials, sensors', rgb: 'Set its colour' };
const BUS = { I2C: 'Small sensors, screens', SPI: 'Colour screens, SD cards', UART: 'GPS, other boards' };

const press = on => `aria-pressed="${!!on}"`;
const choice = (key, legend, opts, cur) => `<fieldset><legend>${legend}</legend><div class="chips${opts[0][2] ? ' modes' : ''}">${opts.map(([v, t, hint]) => `<button id="${key}-${v}" data-set="${key}" data-v="${v}" ${press(String(v) === String(cur))}>${hint ? `<b>${t}</b><span>${hint}</span>` : t}</button>`).join('')}</div></fieldset>`;
const slider = (key, label, max, step, val, text) => `<div class="field"><div class="row"><label for="${key}">${label}</label><output id="${key}-o" for="${key}">${text}</output></div><input type="range" id="${key}" data-range="${key}" min="0" max="${max}" step="${step}" value="${val}"></div>`;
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
  const controls = {
    output: () => (c.blink ? '' : choice('value', 'Level', [[1, 'High'], [0, 'Low']], c.value)) + blink(),
    input: () => (p.inputOnly ? '' : choice('pull', 'Internal resistor', [['up', 'Pull-up'], ['down', 'Pull-down'], ['none', 'None']], c.pull)) + choice('ext', 'Try a signal on it', [['open', 'Nothing'], ['high', '3.3 V'], ['low', 'Ground']], c.ext),
    pwm: () => slider('duty', 'Duty cycle', 100, 1, c.duty, show.duty(c.duty)) + `<div class="field"><label for="freq">Frequency</label><select id="freq">${Object.keys(FREQS).map(f => `<option value="${f}"${+f === c.freq ? ' selected' : ''}>${f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz (servo)'}</option>`).join('')}</select></div>`,
    analog: () => slider('mv', 'Try a voltage on it', 3300, 10, c.mv, show.mv(c.mv)),
    rgb: () => choice('color', 'Colour', Object.keys(COLORS).map(k => [k, k[0].toUpperCase() + k.slice(1)]), c.color) + (c.color === 'off' ? '' : blink()),
  }[c.mode]?.() ?? '';
  const goes = wires(s).flatMap(x => x.pins.filter(w => w.id === sel).map(w => `<li><b>${x.name}:</b> connect to ${w.to}</li>`));
  $('pin').innerHTML = `<div><h2>${p.name}${p.label ? ` <small>${p.label}</small>` : ''}</h2><p>${p.note}</p></div>
${goes.length ? `<ul class="plain">${goes.join('')}</ul>` : ''}
${warnings(s).filter(([g]) => String(g) === sel).map(([, t, k]) => `<p class="note ${k}">${t}</p>`).join('')}
${fixed ? '' : choice('mode', 'Use this pin as', modesFor(p).map(m => [m, modeName(p, m), m === 'bus' ? BUS[p.bus[0]] : FOR[m]]), c.mode)}${controls}<div id="wave">${wave(sel)}</div>
${c.mode === 'off' || fixed ? '' : `<div class="field"><label for="label">Your name for this pin</label><input id="label" maxlength="${LABEL}" autocomplete="off" placeholder="For example, Door sensor" value="${esc(c.label ?? '')}"></div>`}
${tags.length ? `<details${details ? ' open' : ''}><summary>Technical details</summary><ul class="tags">${tags.map(t => `<li>${t}</li>`).join('')}</ul></details>` : ''}`;
  if (focus) $(focus)?.focus({ preventScroll: true });
});
$('pin').addEventListener('toggle', e => { if (e.target.isConnected) details = e.target.open; }, true);

const set = c => change({ ...app.s, cfg: { ...app.s.cfg, [app.sel]: c } });
$('pin').addEventListener('click', e => {
  const d = e.target.closest('[data-set]')?.dataset, c = cfg(app.sel);
  if (!d) return;
  if (d.set === 'mode') {
    if (d.v === c.mode) return;
    const off = partsOf(c).map(k => PARTS[k].name);
    set({ ...configure(d.v, app.pins[app.sel]), ...(d.v !== 'off' && c.label ? { label: c.label } : {}) });
    if (off.length) toast(`${off.join(' and ')} removed, because ${off.length > 1 ? 'they need' : 'it needs'} ${app.pins[app.sel].name} set up the way it was.`, true);
  } else if (d.set === 'blink') { const { blink, ...rest } = c; set(+d.v ? { ...rest, blink: +d.v } : rest); }
  else set({ ...c, [d.set]: d.set === 'value' ? +d.v : d.v });
});

// Dragging a slider or typing a name is one undo step, and must not rebuild the box it's in.
let dragging = false;
$('pin').addEventListener('input', e => {
  const k = e.target.dataset.range, { s, sel } = app;
  if (!k && e.target.id !== 'label') return;
  if (!dragging) { remember(); dragging = true; }
  const { label, ...rest } = cfg(sel), name = k ? label : cleanLabel(e.target.value);
  app.s = { ...s, cfg: { ...s.cfg, [sel]: { ...rest, ...(name ? { label: name } : {}), ...(k ? { [k]: +e.target.value } : {}) } } };
  if (k) { $(`${k}-o`).textContent = show[k](+e.target.value); $('wave').innerHTML = wave(sel); }
  draw('pin');
});
$('pin').addEventListener('change', e => {
  if (e.target.dataset.range || e.target.id === 'label') { dragging = false; save(); draw(); }
  if (e.target.id === 'freq') set({ ...cfg(app.sel), freq: +e.target.value });
});
