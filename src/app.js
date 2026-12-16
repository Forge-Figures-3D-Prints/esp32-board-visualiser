import { PINS, LEFT, RIGHT, GROUPS, role } from './pins.js';
import { FREQS, PRESETS, modesFor, configure, initial, level, led, reset, warnings, sketch, restore } from './sim.js';

const $ = id => document.getElementById(id);
const KEY = 'c3-supermini-v1';
let saved = null;
try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* start fresh */ }
let s = restore(saved), sel = '3', group = null;
const past = [];

const MODE = { off: 'Unused', output: 'Output', input: 'Input', pwm: 'PWM', analog: 'Analog in' };
const modeName = (p, m) => m === 'bus' ? p.bus.join(' ') : MODE[m];
const cfg = id => s.cfg[id] ?? { mode: 'off' };
const press = on => `aria-pressed="${!!on}"`;

function save() { try { localStorage.setItem(KEY, JSON.stringify({ cfg: s.cfg })); } catch { /* storage is optional */ } }
function remember() { past.push(structuredClone(s)); if (past.length > 50) past.shift(); }
function change(next) { remember(); s = next; save(); draw(); }

// Pad positions in board units (tenths of a millimetre).
const padY = i => 15 + i * 25.4;
const hole = (x, i) => `<circle cx="${x}" cy="${padY(i)}" r="8" fill="#d9ab4c"/><circle cx="${x}" cy="${padY(i)}" r="4.3" fill="var(--bg)"/>`;
const knob = (id, x, label) => `<g class="tap" id="${id}" role="button" tabindex="0"><rect x="${x - 18}" y="69" width="36" height="40" fill="transparent"/><rect class="cap" x="${x - 13}" y="76" width="26" height="23" rx="2" fill="#c4c8ca"/><circle class="knob" cx="${x}" cy="87.5" r="7" fill="#33363a"/><text x="${x}" y="109">${label}</text></g>`;
$('board').innerHTML = `<svg viewBox="0 -10 180 235" role="group" aria-label="ESP32-C3 SuperMini, USB-C at the top">
<rect x="4" y="5" width="180" height="224" rx="7" fill="#000" opacity=".18"/>
<rect width="180" height="225" rx="6" fill="#17181a" stroke="#5b6470" stroke-width="1"/>
${LEFT.map((_, i) => hole(11, i)).join('')}${RIGHT.map((_, i) => hole(169, i)).join('')}
${LEFT.map((t, i) => `<text x="27" y="${padY(i) + 2.5}">${t}</text>`).join('')}${RIGHT.map((t, i) => `<text x="152" y="${padY(i) + 2.5}">${{ GND: 'G', '3V3': '3.3' }[t] ?? t}</text>`).join('')}
<rect x="46" y="-10" width="88" height="70" rx="7" fill="#c6cacd"/><rect x="46" y="-10" width="88" height="9" rx="4" fill="#e9ebec"/><rect x="52" y="46" width="76" height="3" fill="#959b9f"/>
${knob('boot', 65, 'BOOT')}${knob('rst', 115, 'RST')}
<g transform="rotate(45 90 149)"><rect x="69" y="128" width="42" height="42" fill="none" stroke="#b9bdc0" stroke-width="5" stroke-dasharray="2 3"/><rect x="71" y="130" width="38" height="38" rx="2" fill="#2c2f33"/></g>
<text x="90" y="148">ESP32</text><text x="90" y="156">C3</text>
<rect x="41" y="172" width="20" height="15" rx="2" fill="#d4d7d9"/><rect x="40" y="122" width="14" height="18" rx="1" fill="#34373b"/>
<rect x="58" y="202" width="64" height="16" rx="1" fill="#f1d4c8"/><rect x="58" y="202" width="9" height="16" fill="#c9cdd0"/><rect x="113" y="202" width="9" height="16" fill="#c9cdd0"/>
<circle cx="41" cy="111" r="3" fill="#ff5147"/><text x="41" y="121" style="font-size:6px">PWR</text>
<circle id="glow" cx="134" cy="116" r="11" fill="#4f74ff"/><rect x="130" y="113" width="8" height="6" rx="1" fill="#dfe6ff"/><text x="134" y="133" style="font-size:6px">LED</text>
</svg>`;

function drawPins() {
  for (const [el, ids] of [['left', LEFT], ['right', RIGHT]]) {
    const focus = document.activeElement?.dataset?.pin;
    $(el).innerHTML = ids.map(id => {
      const p = PINS[id], l = level(s, id), dim = group && !GROUPS[group][1](p);
      return `<button class="pin ${l.kind}${dim ? ' dim' : ''}" data-pin="${id}" ${press(sel === id)} aria-label="${p.name}, ${l.text}"><b>${p.power ? id : `IO${id}`}</b><i>${role(p)}</i><span>${p.power && id !== 'GND' ? '' : l.text}</span></button>`;
    }).join('');
    if (focus && ids.includes(focus)) $(el).querySelector(`[data-pin="${focus}"]`).focus({ preventScroll: true });
  }
  drawWires();
}

function drawWires() {
  const rig = $('rig').getBoundingClientRect(), b = $('board').firstElementChild.getBoundingClientRect(), k = b.width / 180;
  $('wires').innerHTML = [...document.querySelectorAll('.pin')].map(el => {
    const r = el.getBoundingClientRect(), id = el.dataset.pin, left = LEFT.includes(id);
    const i = (left ? LEFT : RIGHT).indexOf(id);
    const x1 = b.left - rig.left + (left ? 11 : 169) * k, y1 = b.top - rig.top + (10 + padY(i)) * k;
    const x2 = (left ? r.right : r.left) - rig.left, y2 = r.top + r.height / 2 - rig.top, m = (x1 + x2) / 2;
    const c = [...el.classList].filter(n => n !== 'pin').join(' ');
    return `<path class="${c}" d="M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}"/>`;
  }).join('');
}

const RUN = {
  normal: 'Simulated board: sketch running.',
  download: 'Simulated board: download mode, waiting for an upload. Release BOOT and press RST to run your sketch.',
  invalid: 'Simulated board: GPIO8 and GPIO9 were both low at reset. Espressif calls this combination invalid. Release them and press RST.',
};
function drawBoard() {
  const on = led(s);
  $('glow').setAttribute('opacity', on * 0.9);
  $('boot').classList.toggle('held', s.boot);
  $('boot').setAttribute('aria-pressed', s.boot);
  $('boot').setAttribute('aria-label', s.boot ? 'Release BOOT button' : 'Hold BOOT button');
  $('rst').setAttribute('aria-label', 'Press reset button');
  const lamp = on === 0 ? 'off' : on === 1 ? 'on' : `at ${Math.round(on * 100)}%`;
  $('status').textContent = `${RUN[s.run]} Onboard LED ${lamp}.${s.boot && s.run === 'normal' ? ' BOOT is held: press RST to enter download mode.' : ''}`;
  drawPins();
}

function wave(id) {
  const l = level(s, id);
  if (l.v === null) return '';
  const y = v => 58 - v * 50;
  let d = `M0 ${y(l.v)}H300`;
  if (l.kind === 'pwm' && l.v > 0 && l.v < 1) d = `M0 ${y(0)}` + [0, 1, 2, 3].map(i => `V${y(1)}H${i * 75 + l.v * 75}V${y(0)}H${(i + 1) * 75}`).join('');
  return `<svg class="wave" viewBox="0 0 300 64" preserveAspectRatio="none" role="img" aria-label="Signal: ${l.text}"><path d="${d}"/></svg>`;
}

const choice = (key, legend, opts, cur) => `<fieldset><legend>${legend}</legend><div class="chips">${opts.map(([v, t]) => `<button id="${key}-${v}" data-set="${key}" data-v="${v}" ${press(String(v) === String(cur))}>${t}</button>`).join('')}</div></fieldset>`;
const slider = (key, label, max, step, val, text) => `<div class="field"><div class="row"><label for="${key}">${label}</label><output id="${key}-o" for="${key}">${text}</output></div><input type="range" id="${key}" data-range="${key}" min="0" max="${max}" step="${step}" value="${val}"></div>`;
const show = { duty: v => `${v}%`, mv: v => `${(v / 1000).toFixed(2)} V` };

function drawPanel() {
  const p = PINS[sel], c = cfg(sel), focus = document.activeElement?.id;
  const tags = p.power ? [] : [p.adc, p.bus?.join(' '), 'PWM', p.wake && 'Deep-sleep wake', p.jtag && `JTAG ${p.jtag}`, p.strap && 'Read at boot', ...p.alt].filter(Boolean);
  const controls = {
    output: () => choice('value', 'Level', [[1, 'High'], [0, 'Low']], c.value),
    input: () => choice('pull', 'Internal resistor', [['up', 'Pull-up'], ['down', 'Pull-down'], ['none', 'None']], c.pull) + choice('ext', 'Outside signal', [['open', 'Nothing'], ['high', '3.3 V'], ['low', 'Ground']], c.ext),
    pwm: () => slider('duty', 'Duty cycle', 100, 1, c.duty, show.duty(c.duty)) + `<div class="field"><label for="freq">Frequency</label><select id="freq">${Object.keys(FREQS).map(f => `<option value="${f}"${+f === c.freq ? ' selected' : ''}>${f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz (servo)'}</option>`).join('')}</select></div>`,
    analog: () => slider('mv', 'Voltage on the pin', 3300, 10, c.mv, show.mv(c.mv)),
  }[c.mode]?.() ?? '';
  $('panel').innerHTML = `<h2>${p.name}</h2><p>${p.note}</p>${tags.length ? `<ul class="tags">${tags.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
${p.power ? '' : choice('mode', 'Use this pin as', modesFor(p).map(m => [m, modeName(p, m)]), c.mode)}${controls}<div id="wave">${wave(sel)}</div><div id="pinwarn"></div>`;
  if (focus) $(focus)?.focus({ preventScroll: true });
}

function drawProject() {
  const used = Object.keys(s.cfg).filter(id => cfg(id).mode !== 'off');
  $('used').innerHTML = used.map(id => `<li><button data-pin="${id}"><b>${PINS[id].name}</b><span>${modeName(PINS[id], cfg(id).mode)}, ${level(s, id).text.replace(/^[A-Z]/, x => x.toLowerCase())}</span></button></li>`).join('') || '<li>No pins in use yet. Pick one on the board, or load an example.</li>';
  const w = warnings(s);
  $('warn').innerHTML = w.map(([, t]) => `<p class="note">${t}</p>`).join('');
  $('pinwarn').innerHTML = w.filter(([g]) => String(g) === sel).map(([, t]) => `<p class="note">${t}</p>`).join('');
  $('code').textContent = sketch(s);
  $('undo').disabled = !past.length;
}

function draw() { drawBoard(); drawPanel(); drawProject(); }

$('groups').innerHTML = Object.entries(GROUPS).map(([k, [t]]) => `<button data-group="${k}" ${press(false)}>${t}</button>`).join('');
$('presets').innerHTML = Object.entries(PRESETS).map(([k, [t]]) => `<button data-preset="${k}">${t}</button>`).join('');

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.pin) { sel = d.pin; draw(); if (b.closest('#used')) $('panel').scrollIntoView({ block: 'nearest' }); }
  else if (d.group) {
    group = group === d.group ? null : d.group;
    document.querySelectorAll('[data-group]').forEach(x => x.setAttribute('aria-pressed', x.dataset.group === group));
    drawPins();
  } else if (d.preset) { const n = initial(d.preset); sel = Object.keys(n.cfg)[0]; change(n); }
  else if (d.set === 'mode') change({ ...s, cfg: { ...s.cfg, [sel]: configure(d.v) } });
  else if (d.set) change({ ...s, cfg: { ...s.cfg, [sel]: { ...cfg(sel), [d.set]: d.set === 'value' ? +d.v : d.v } } });
  else if (b.id === 'clear') change({ cfg: {}, boot: false, run: 'normal' });
  else if (b.id === 'undo' && past.length) { s = past.pop(); save(); draw(); }
  else if (b.id === 'copy') navigator.clipboard.writeText(sketch(s)).then(() => 'Copied', () => 'Copy failed').then(t => { b.textContent = t; setTimeout(() => { b.textContent = 'Copy'; }, 1500); });
});

// Dragging a slider is one undo step, and must not rebuild the slider mid-drag.
let dragging = false;
$('panel').addEventListener('input', e => {
  const k = e.target.dataset.range;
  if (!k) return;
  if (!dragging) { remember(); dragging = true; }
  s = { ...s, cfg: { ...s.cfg, [sel]: { ...cfg(sel), [k]: +e.target.value } } };
  $(`${k}-o`).textContent = show[k](+e.target.value);
  $('wave').innerHTML = wave(sel);
  drawBoard(); drawProject();
});
$('panel').addEventListener('change', e => {
  if (e.target.dataset.range) { dragging = false; save(); }
  if (e.target.id === 'freq') change({ ...s, cfg: { ...s.cfg, [sel]: { ...cfg(sel), freq: +e.target.value } } });
});

const tap = (id, fn) => {
  $(id).addEventListener('click', fn);
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
};
tap('boot', () => { s = { ...s, boot: !s.boot }; draw(); });
tap('rst', () => { s = reset(s); draw(); });

new ResizeObserver(drawWires).observe($('rig'));
document.fonts?.ready.then(drawWires);
draw();
