import { BOARDS, DEFAULT, GROUPS, PIN_COLORS, role } from './boards.js';
import { ABOUT } from './about.js';
import { meta, pathFor, idFromPath, boardList, boardLink, specsHtml, items, howto, docs, esc } from './page.js';
import { FILTERS, matches, readBoard, via } from './detect.js';
import { exampleFor, imageKey } from './firmware.js';
import { flashBoard } from './flash.js';
import { monitor } from './monitor.js';
import { FREQS, COLORS, BLINKS, blinking, presets, PRESET_GROUPS, modesFor, configure, initial, level, led, reset, warnings, wiring, connections, libraries, sketch, restore, cleanLabel, LABEL } from './sim.js';
import { boardSvg, padAt, rows } from './draw.js';
import { toHash, fromHash, isShared } from './share.js';
import { plot } from './plot.js';
import { charts } from './charts.js';
import { hex, likely, scanReader } from './i2c.js';
import { cardHtml } from './card.js';
import { PARTS, partsOf } from './parts.js';
import { planParts, moveSetup } from './pick.js';
import { esphome, esphomeHowto } from './esphome.js';
import { asleep, awake, life, duration } from './battery.js';

const $ = id => document.getElementById(id);
// The SuperMini keeps the key it had when it was the only board, so saved setups survive.
const key = id => id === DEFAULT ? 'c3-supermini-v1' : `ff-visualiser-${id}`;
// Boards used to live at #id. Old links still open the right board, at its new address.
const legacy = location.hash.slice(1);
if (Object.hasOwn(BOARDS, legacy)) history.replaceState(null, '', pathFor(legacy));
const current = () => idFromPath(location.pathname) ?? DEFAULT;
let b, pins, s, sel, group = null, past = [];

const MODE = { off: 'Unused', output: 'Output', input: 'Input', pwm: 'PWM', analog: 'Analog in', rgb: 'RGB LED' };
const modeName = (p, m) => m === 'bus' ? p.bus.join(' ') : MODE[m];
const cfg = id => s.cfg[id] ?? { mode: 'off' };
const press = on => `aria-pressed="${!!on}"`;

function save() {
  if (isShared(location.hash)) history.replaceState(null, '', location.pathname);
  $('shared').hidden = true;
  try { localStorage.setItem(key(b.id), JSON.stringify({ cfg: s.cfg, wifi: !!s.wifi, ble: !!s.ble })); } catch { /* storage is optional */ }
}
function remember() { past.push(structuredClone(s)); if (past.length > 50) past.shift(); }
function change(next) { remember(); s = next; save(); draw(); }

let joins = null; // the pins to wire to the part in this setup, if it has one
const pinButton = (id, slot) => {
  const join = joins?.pins.find(j => j.slot === slot);
  const p = pins[id], l = level(s, id), dim = group && !GROUPS[group][1](p);
  const shown = p.label ?? (p.power ? id : `IO${id}`);
  return `<button class="pin ${l.kind}${dim ? ' dim' : ''}${join ? ' join' : ''}${cfg(id).mode === 'off' ? ' idle' : ''}" style="--pin:${PIN_COLORS[p.color][1]}" data-pin="${id}" data-slot="${slot}" ${press(sel === id)} aria-label="${p.name}${p.label ? ` (${p.label})` : ''}${l.text ? `, ${l.text}` : ''}${join ? `, connect to ${join.to}${joins.list ? '' : ` on the ${joins.part}`}` : ''}"><b>${shown}</b><i>${role(p)}</i><span>${join ? `→ ${join.brief ?? join.to}` : p.power && l.text.startsWith(id.replace('V3', '.3')[0]) && id !== 'GND' ? '' : l.text}</span></button>`;
};
function drawPins() {
  joins = connections(s);
  $('join').hidden = !joins;
  $('rig').classList.toggle('joined', !!joins);
  if (joins) $('join').innerHTML = (joins.list ? '<span><b>Connect these parts</b></span>' : '') + (joins.list ?? [{ name: `Connect to the ${joins.part}`, pins: joins.pins }]).map(x => `<span><b>${x.name}:</b> ${x.pins.map(j => `${pins[j.id].name} → ${j.to}`).join(', ')}</span>`).join('');
  const focus = document.activeElement?.dataset?.slot;
  for (const k of ['left', 'right', 'extra']) $(k).innerHTML = b[k].map((id, i) => pinButton(id, `${k}-${i}`)).join('');
  $('extras').hidden = !b.extra.length;
  if (focus) document.querySelector(`[data-slot="${focus}"]`)?.focus({ preventScroll: true });
  drawWires();
}

function drawWires() {
  const o = $('rig').getBoundingClientRect(), svg = $('board').firstElementChild?.getBoundingClientRect();
  if (!svg) return;
  $('wires').innerHTML = ['left', 'right'].flatMap(k => [...$(k).children].map((el, i) => {
    const r = el.getBoundingClientRect(), p = padAt(b, k, i, svg, o), dir = k === 'left' ? -1 : 1;
    // Inner pads step diagonally between the outer ones before heading out.
    const x1 = p.x + dir * p.step, y1 = p.y + p.step;
    const x2 = (dir < 0 ? r.right : r.left) - o.left, y2 = r.top + r.height / 2 - o.top, m = (x1 + x2) / 2;
    const c = [...el.classList].filter(n => n !== 'pin').join(' ');
    return `<path class="${c}" d="M${p.x} ${p.y}L${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}"/>${el.classList.contains('join') ? `<circle class="join" cx="${p.x}" cy="${p.y}" r="${9 * svg.width / b.draw.w + 2}"/>` : ''}`;
  })).join('');
}

function aboutGroup() {
  $('about-group').innerHTML = group ? `<b>${GROUPS[group][0]}:</b> ${GROUPS[group][2]}` : 'Pick a label above to highlight those pins and see what they’re for.';
}
function showGroup(k) {
  group = k;
  document.querySelectorAll('[data-group]').forEach(x => x.setAttribute('aria-pressed', x.dataset.group === group));
  aboutGroup();
  drawPins();
}
// Flashes the pins to wire for a few seconds. They stay marked afterwards.
let pinTimer;
function flashPins() {
  if (group) showGroup(null);  // or the pins to wire could be faded out
  clearTimeout(pinTimer);
  $('rig').classList.add('flashing');
  pinTimer = setTimeout(() => $('rig').classList.remove('flashing'), 5000);
  $('join').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}

const RUN = {
  normal: () => 'Simulated board: sketch running.',
  download: () => `Simulated board: download mode, waiting for an upload. Release ${b.draw.boot ? 'BOOT' : `GPIO${b.c.boot.pin}`} and press reset to run your sketch.`,
  invalid: () => `Simulated board: GPIO${b.c.boot.pin} was low and GPIO${b.c.boot.other} was ${b.c.boot.bad} at reset, so it can’t enter download mode. Release them and press reset.`,
};
const tapEl = n => $('board').querySelector(`[data-tap="${n}"]`);
function drawBoard() {
  const lamps = b.leds.map((l, i) => {
    const on = led(s, i), el = tapEl(`led${i}`), name = l.name ?? (l.rgb ? 'RGB LED' : 'Onboard LED');
    const color = l.rgb && s.cfg[l.gpio]?.color;
    const glow = el.querySelector('.glow'), every = blinking(s, i);
    glow.setAttribute('opacity', on * 0.9);
    glow.style.animation = every ? `led-blink ${every * 2}ms step-end infinite` : '';
    if (color && color !== 'off') el.querySelector('.glow').setAttribute('fill', { red: '#ff5147', green: '#3ddc72', blue: '#4f74ff', white: '#ffffff' }[color]);
    const state = every ? `blinking${l.rgb ? ` ${color}` : ''}` : on === 0 ? 'off' : on === 1 ? (l.rgb ? color : 'on') : `at ${Math.round(on * 100)}%`;
    el.setAttribute('aria-label', `${name}, ${state}. Show GPIO${l.gpio}`);
    return ` ${name} ${state}.`;
  });
  const boot = tapEl('boot');
  if (boot) {
    boot.classList.toggle('held', s.boot);
    boot.setAttribute('aria-pressed', s.boot);
    boot.setAttribute('aria-label', s.boot ? 'Release BOOT button' : 'Hold BOOT button');
  }
  tapEl('rst').setAttribute('aria-label', 'Press reset button');
  $('status').textContent = `${RUN[s.run]()}${lamps.join('')}${s.wifi && s.run === 'normal' ? ' Scanning for Wi-Fi networks.' : ''}${s.ble && s.run === 'normal' ? ' Listening for Bluetooth devices.' : ''}${s.boot && s.run === 'normal' ? ' BOOT is held: press reset to enter download mode.' : ''}`;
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
  const p = pins[sel], c = cfg(sel), focus = document.activeElement?.id;
  const tags = p.power || p.reserved ? [] : [p.label, p.adc, p.bus?.join(' '), p.pwm && 'PWM', p.inputOnly && 'Input only', p.touch !== undefined && `Touch ${p.touch}`, p.usb && 'USB', p.console && `Serial ${p.console}`, p.wake && 'Deep-sleep wake', p.jtag && `JTAG ${p.jtag}`, p.strap && 'Read at boot', ...p.alt].filter(Boolean);
  const blinkChoice = () => choice('blink', 'Blink', [[0, 'Steady'], ...BLINKS], c.blink ?? 0);
  const controls = {
    output: () => blinkChoice() + (c.blink ? '' : choice('value', 'Level', [[1, 'High'], [0, 'Low']], c.value)),
    input: () => (p.inputOnly ? '' : choice('pull', 'Internal resistor', [['up', 'Pull-up'], ['down', 'Pull-down'], ['none', 'None']], c.pull)) + choice('ext', 'Outside signal', [['open', 'Nothing'], ['high', '3.3 V'], ['low', 'Ground']], c.ext),
    pwm: () => slider('duty', 'Duty cycle', 100, 1, c.duty, show.duty(c.duty)) + `<div class="field"><label for="freq">Frequency</label><select id="freq">${Object.keys(FREQS).map(f => `<option value="${f}"${+f === c.freq ? ' selected' : ''}>${f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz (servo)'}</option>`).join('')}</select></div>`,
    analog: () => slider('mv', 'Voltage on the pin', 3300, 10, c.mv, show.mv(c.mv)),
    rgb: () => choice('color', 'Colour', Object.keys(COLORS).map(k => [k, k[0].toUpperCase() + k.slice(1)]), c.color) + (c.color === 'off' ? '' : blinkChoice()),
  }[c.mode]?.() ?? '';
  $('panel').innerHTML = `<h2>${p.name}</h2><p>${p.note}</p>${tags.length ? `<ul class="tags">${tags.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
${p.power || p.reserved ? '' : choice('mode', 'Use this pin as', modesFor(p).map(m => [m, modeName(p, m)]), c.mode)}${controls}${c.mode === 'off' || p.power || p.reserved ? '' : `<div class="field"><label for="label">Your name for this pin</label><input id="label" maxlength="${LABEL}" autocomplete="off" placeholder="For example, Door sensor" value="${esc(c.label ?? '')}"></div>`}<div id="wave">${wave(sel)}</div><div id="pinwarn"></div>`;
  if (focus) $(focus)?.focus({ preventScroll: true });
}

function drawProject() {
  const used = Object.keys(s.cfg).filter(id => cfg(id).mode !== 'off');
  $('used').innerHTML = used.map(id => `<li><button data-pin="${id}"><b>${pins[id].name}${cfg(id).label ? ` · ${esc(cfg(id).label)}` : ''}</b><span>${modeName(pins[id], cfg(id).mode)}, ${level(s, id).text.replace(/^[A-Z]/, x => x.toLowerCase())}</span></button></li>`).join('')
    + (s.wifi ? '<li class="wifi"><b>Wi-Fi</b><span>Scans nearby networks every 5 seconds and prints their signal strength</span></li>' : '')
    + (s.ble ? '<li class="wifi"><b>Bluetooth</b><span>Lists nearby Bluetooth Low Energy devices every 10 seconds, strongest first. It never connects or pairs.</span></li>' : '')
    || '<li>No pins in use yet. Pick one on the board, or load an example.</li>';
  $('wifi').setAttribute('aria-pressed', !!s.wifi);
  $('ble').setAttribute('aria-pressed', !!s.ble);
  $('ble').hidden = !b.c.ble;
  $('noble').hidden = !!b.c.ble;
  const w = [...wiring(s), ...warnings(s)];
  $('warn').innerHTML = w.map(([, t]) => `<p class="note">${t}</p>`).join('');
  $('pinwarn').innerHTML = w.filter(([g]) => String(g) === sel).map(([, t]) => `<p class="note">${t}</p>`).join('');
  $('code').textContent = code();
  const libs = yaml ? [] : libraries(s);
  $('libs').hidden = !libs.length;
  $('libs').textContent = libs.length ? `Install ${libs.length === 1 ? 'this' : 'these'} first, from the Arduino IDE’s Library Manager: ${libs.join('; ')}. Say yes if it offers to install others too.` : '';
  drawBattery();
  $('showpins').hidden = !joins;
  $('undo').disabled = !past.length;
}

// The code shown: the Arduino sketch, or the same setup for ESPHome.
let yaml = false;
const code = () => yaml ? esphome(s) : sketch(s);
function showCode() {
  $('codetitle').textContent = yaml ? 'ESPHome' : 'Arduino sketch';
  $('esphome').setAttribute('aria-pressed', yaml);
  $('howto').textContent = yaml ? esphomeHowto(b.id) : howto(b.id);
}

// Battery life. The two currents follow the board and setup until someone types their own.
let batteryFor = '';
function drawBattery() {
  const z = asleep(b), w = !!(s.wifi || s.ble), now = `${b.id} ${w}`;
  if (batteryFor !== now) {
    if (!batteryFor.startsWith(`${b.id} `)) $('ua').value = z.ua;
    $('ma').value = awake(w);
    batteryFor = now;
  }
  $('mahint').textContent = `Our rough starting point: ${awake(true)} with Wi-Fi or Bluetooth on, ${awake(false)} without. Add what your parts use.`;
  $('uahint').textContent = z.of === 'board' ? (b.id === 'esp32-devkit-v1' ? 'The whole board draws about 5 to 10 mA asleep, so this starts at 10,000.' : 'The figure its maker publishes for this board.')
    : `${z.ua} µA is only the ${b.chip} itself. We don’t have a figure for the whole board, and its regulator and power light add to it, often by a lot. Measure yours for a real answer.`;
  const v = Object.fromEntries(['mah', 'ma', 'secs', 'mins', 'ua'].map(k => [k, $(k).valueAsNumber]));
  if (!$('cell').checkValidity() || Object.values(v).some(Number.isNaN)) { $('lasts').innerHTML = '<p>Fill in every box to see an estimate.</p>'; return; }
  const r = life(v), best = z.of === 'chip' && v.ua === z.ua, share = Math.round(r.busy / r.average * 100);
  $('lasts').innerHTML = `<p class="big">${best ? 'At best, ' : 'About '}${duration(r.hours)}</p>
<p>It draws ${r.average < 1 ? `${Math.max(1, Math.round(r.average * 1000))} µA` : `${+r.average.toFixed(1)} mA`} on average: ${share}% of that while awake and ${100 - share}% while asleep.</p>
<p>${share > 50 ? 'To make it last longer, wake up less often or finish faster.' : 'To make it last longer, cut what the board draws while asleep.'} Always awake, it would last ${best ? 'about ' : ''}${duration(r.always)}.</p>
<p class="small">An estimate, not a promise. It counts on 80% of the battery being usable and 3% a month leaking away. Cold, age and a weak Wi-Fi signal all shorten it.</p>`;
}

// Choose parts to connect
let want = {};
function openChooser() {
  want = {};
  $('catalogue').innerHTML = Object.entries(PARTS).map(([k, p]) => {
    const no = p.i2c && !b.bus.I2C;
    return `<li><div><b>${p.name}</b><span class="small">${no ? 'This board has no I2C pins set aside for it' : p.about}</span></div><div class="count"><button data-less="${k}" aria-label="One ${p.name} fewer" disabled>−</button><output id="want-${k}" aria-label="${p.name}">0</output><button data-more="${k}" aria-label="One ${p.name} more"${no ? ' disabled' : ''}>+</button></div></li>`;
  }).join('');
  drawPlan();
  $('chooser').showModal();
}
function count(k, by) {
  want[k] = Math.min(PARTS[k].max, Math.max(0, (want[k] ?? 0) + by));
  $(`want-${k}`).textContent = want[k];
  const less = document.querySelector(`[data-less="${k}"]`), more = document.querySelector(`[data-more="${k}"]`);
  less.disabled = !want[k]; more.disabled = want[k] === PARTS[k].max;
  // A button that just switched itself off can't keep the keyboard's place.
  if (document.activeElement === document.body || document.activeElement?.disabled) (by > 0 ? less : more).focus();
  drawPlan();
}
function drawPlan() {
  const plan = planParts(b.id, want), j = connections(plan.s), each = j && (j.list ?? [{ name: j.part, pins: j.pins }]);
  $('useparts').disabled = !each;
  $('planned').innerHTML = `${each ? `<ul>${each.map(x => `<li><b>${x.name}:</b> ${x.pins.filter(p => !pins[p.id].power).map(p => `${pins[p.id].name} → ${p.to}`).join(', ')}</li>`).join('')}</ul>` : '<p>Nothing picked yet.</p>'}${plan.missing.map(([k, why]) => `<p class="note">${PARTS[k].name}: ${why}.</p>`).join('')}`;
}
function useParts() {
  const { s: next } = planParts(b.id, want);
  $('chooser').close();
  sel = Object.keys(next.cfg)[0] ?? sel;
  change(next);
  flashPins();
}

// Move to another board
function openMover() {
  const before = $('moveto').value;
  $('moveto').innerHTML = Object.values(BOARDS).filter(x => x.id !== b.id).map(x => `<option value="${x.id}">${x.name} (${x.chip})</option>`).join('');
  if (before && before !== b.id) $('moveto').value = before;
  drawMove();
  $('mover').showModal();
}
function drawMove() {
  const to = BOARDS[$('moveto').value], m = moveSetup(s, to.id), ok = m.changes.some(x => x.to) || m.s.wifi || m.s.ble;
  const named = (x, at) => Object.hasOwn(at.pins, x) ? at.pins[x].name + (at.pins[x].label ? ` (${at.pins[x].label})` : '') : x;
  $('domove').disabled = !ok;
  $('moved').innerHTML = m.changes.length ? `<ul>${m.changes.map(x => `<li><b>${esc(s.cfg[x.from]?.label ?? (partsOf(s.cfg[x.from]).map(k => PARTS[k].name).join(', ') || null) ?? (s.cfg[x.from] ? modeName(pins[x.from], cfg(x.from).mode) : x.from))}:</b> ${x.to ? x.from === x.to ? `stays on ${named(x.to, to)}` : `${named(x.from, b)} → ${named(x.to, to)}` : `${s.cfg[x.from] ? `${named(x.from, b)} can’t move` : 'left out'}`}${x.note ? `<span class="small">${x.note}</span>` : ''}</li>`).join('')}</ul>${m.lost.length ? `<p class="note">Left out: ${m.lost.join(', ')}.</p>` : ''}`
    : `<p>${ok ? 'Nothing needs to change.' : 'There’s nothing to move yet. Set up a pin first.'}</p>`;
}
function doMove() {
  const { s: next } = moveSetup(s, $('moveto').value);
  $('mover').close();
  go(next.board);
  sel = Object.keys(next.cfg)[0] ?? sel;
  change(next);
}

function draw() { drawBoard(); drawPanel(); drawProject(); }


function open(id) {
  b = BOARDS[id]; pins = b.pins; past = []; group = null;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(key(id))); } catch { /* start fresh */ }
  s = restore(saved, id);
  // A setup in the address is shown without replacing the saved one until it's changed.
  const sent = fromHash(location.hash, id);
  if (sent) { past = [s]; s = sent; }
  $('shared').hidden = !sent;
  $('sharestate').textContent = '';
  sel = String(b.demo[1]);
  const m = meta(id);
  document.title = m.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', m.description);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', m.url);
  $('title').textContent = m.h1;
  $('current').textContent = b.name;
  $('boards').innerHTML = boardList(id);
  menu(false);
  $('groups').innerHTML = Object.entries(GROUPS).filter(([, g]) => Object.values(pins).some(g[1])).map(([k, [t]]) => `<button data-group="${k}" ${press(false)}>${t}</button>`).join('');
  aboutGroup();
  $('key').innerHTML = Object.entries(PIN_COLORS).filter(([k]) => Object.values(pins).some(p => p.color === k))
    .map(([k, [t, c]]) => `<li style="--pin:${c}"><span><b>${k[0].toUpperCase() + k.slice(1)}:</b> ${t}</span></li>`).join('');
  const ready = presets(id);
  $('presets').innerHTML = PRESET_GROUPS.map(([t, ks]) => [t, ks.filter(k => ready[k])]).filter(([, ks]) => ks.length)
    .map(([t, ks]) => `<fieldset><legend>${t}</legend><div class="chips">${ks.map(k => `<button data-preset="${k}">${ready[k][0]}</button>`).join('')}</div></fieldset>`).join('');
  $('rig').className = rows(b) > 16 ? 'tall dense' : b.left.length > 8 ? 'dense' : b.labels ? 'labelled' : '';
  $('rig').style.setProperty('--max', `${b.draw.w > 200 ? 300 : 280}px`);
  $('board').innerHTML = boardSvg(b);
  showCode();
  const about = ABOUT[id];
  $('bestfor').textContent = about.best;
  $('abouttitle').textContent = `About the ${b.name}`;
  $('specs').innerHTML = specsHtml(id);
  for (const k of ['uses', 'pros', 'cons']) $(k).innerHTML = items(about[k]);
  $('facts').textContent = b.facts;
  $('source').href = b.source;
  Object.entries(docs(id)).forEach(([k, href]) => { $(k).href = href; });
  draw();
}
function menu(on) { $('side').classList.toggle('open', on); $('menu').setAttribute('aria-expanded', on); }

// Detect my board
const say = (...html) => { $('finding').innerHTML = html.map(h => h.startsWith('<ul') ? h : `<p>${h}</p>`).join(''); };
let reading = false;
function openFinder() {
  $('finder').showModal();
  if (reading) return;
  $('pickport').hidden = !navigator.serial;
  $('autowrap').hidden = !navigator.serial;
  $('autodetect').checked = autoOn();
  $('pickport').textContent = 'Choose port';
  if (navigator.serial) say('Plug your board in with a USB data cable, then choose its port. Next time, this page can read it as soon as it’s plugged in.', 'This restarts the board, so its sketch will stop for a moment and anything wired to it may switch. Your sketch isn’t changed, and nothing is sent anywhere.');
  else say('This browser can’t read USB boards. Open this page in Chrome or Edge on a computer, or pick your board from the list.');
}
const links = ids => `<ul class="found">${ids.map(id => `<li>${boardLink(id)}</li>`).join('')}</ul>`;
function showResult(f) {
  const ids = matches(f), same = Object.values(BOARDS).filter(x => x.chip === f.chip).map(x => x.id);
  const found = `Found an <b>${f.chip}</b>${f.flash ? ` with ${f.flash} MB of flash` : ''}.`;
  if (ids.length === 1) {
    if ($('finder').open) go(ids[0]);
    say(found, `The <b>${BOARDS[ids[0]].name}</b> is the only board here that fits, so it’s now open. Boards don’t store their own name, so check that the labels match yours.`);
  } else if (ids.length) say(found, 'More than one board here fits. Which one looks like yours?', links(ids));
  else if (same.length) say(found, 'None of the boards here fits exactly. These use the same chip, but their pins may be in a different order.', links(same));
  else say(found, 'There’s no board with that chip here yet.');
}
async function choosePort(tell) {
  try { return await navigator.serial.requestPort({ filters: FILTERS }); } catch (e) {
    if (e.name === 'NotFoundError') tell('No port chosen.', 'If your board wasn’t listed, try another USB cable, since some only charge. Boards with a serial chip may also need its driver installed.');
    else tell('The browser blocked access to USB boards. Check this site’s permissions, then try again.');
    return null;
  }
}
const noAnswer = ['The board didn’t answer. Hold BOOT, tap reset, let go of BOOT, then choose the port again.', 'On an ESP32-CAM, connect GPIO0 to GND and press reset instead. Afterwards, disconnect GPIO0 and reset again.'];
const portBusy = 'Couldn’t open that port. Close anything else using it, such as the Arduino Serial Monitor, then try again.';
async function detect() {
  if (reading) return say('The board is being read. Try again in a moment.');
  await stopMonitor();
  const port = await choosePort(say);
  if (!port) return;
  reading = true;
  $('pickport').disabled = true;
  say('Reading the chip. This can take up to half a minute.');
  try { showResult(await readBoard(port, await import('../vendor/esptool-js/bundle.js'))); } catch (e) {
    if (e.name === 'InvalidStateError' || e.name === 'NetworkError') say(portBusy);
    else say(...noAnswer);
  }
  reading = false;
  settle();
  $('pickport').disabled = false;
  $('pickport').textContent = 'Choose another port';
}
// Auto-detect. Once a board has been picked here, Chrome tells the page when
// it's plugged in again, so it can be read without a click. Never while the
// board is in use, and not for a few seconds after this page restarted it or
// let go of it: a board with built-in USB comes back as a newly connected port
// after every restart, which would otherwise start another read.
const AUTO = 'autodetect';
function autoOn() { try { return localStorage.getItem(AUTO) !== 'off'; } catch { return true; } }
let calm = 0;
const settle = () => { calm = Date.now() + 8000; };
function plugged(...html) {
  $('plugged').hidden = !html.length;
  $('plugged').innerHTML = html.length ? `<p>${html.join(' ')}</p><button id="hideplugged">Hide</button>` : '';
}
const inline = ids => ids.map(id => id === b.id ? `the <b>${BOARDS[id].name}</b> (open now)` : `the <a href="${pathFor(id)}">${BOARDS[id].name}</a>`).join(', ').replace(/, ([^,]*)$/, ' or $1');
async function autoDetect(port) {
  if (!autoOn() || reading || flashing || mon || Date.now() < calm || $('finder').open || $('flasher').open) return;
  reading = true;
  plugged('A board was plugged in. Reading it…');
  try {
    const f = await readBoard(port, await import('../vendor/esptool-js/bundle.js'));
    const ids = matches(f), same = Object.values(BOARDS).filter(x => x.chip === f.chip).map(x => x.id);
    const found = `An <b>${f.chip}</b>${f.flash ? ` with ${f.flash} MB of flash` : ''} is plugged in.`;
    if (ids.length) plugged(found, `It fits ${inline(ids)}.`);
    else if (same.length) plugged(found, `No board here fits exactly. These use the same chip: ${inline(same)}.`);
    else plugged(found, 'There’s no board with that chip here yet.');
  } catch { plugged('A board was plugged in but didn’t answer. Use “Detect my board” to try again.'); }
  reading = false;
  settle();
}
if (navigator.serial) {
  navigator.serial.addEventListener('connect', e => setTimeout(() => autoDetect(e.target), 1000));
  navigator.serial.getPorts().then(ports => ports[0] && autoDetect(ports[0])).catch(() => {});
}
// Flash to my board: writes the example on show, built ahead of time, to a real board.
const tell = (...html) => { $('flashing').innerHTML = html.map(h => h.startsWith('<ul') ? h : `<p>${h}</p>`).join(''); };
let flashing = false, manifest = null, chosen = null, flashed = null;
function openFlasher() {
  $('flasher').showModal();
  if (flashing) return;
  chosen = exampleFor(s) && { ...exampleFor(s), board: b.id };
  $('flashport').hidden = !navigator.serial || !chosen;
  $('flashport').textContent = 'Choose port';
  $('flashbar').hidden = true;
  $('flashmon').hidden = true;
  if (!chosen) tell('Only the examples can be flashed from here, and this setup isn’t one of them.', 'Load one of the examples under “Your setup”, or copy the sketch into the Arduino IDE to upload your own.');
  else if (!navigator.serial) tell('This browser can’t write to USB boards. Open this page in Chrome or Edge on a computer.');
  else tell(`This writes the <b>${chosen.name}</b> example for the <b>${b.name}</b> to a board plugged in by USB. It needs an ${b.chip}.`,
    'Whatever is on the board now is replaced, including any settings it saved. The pins in this example switch on as soon as it starts, so disconnect anything wired to them that could be harmed.',
    'Plug the board in with a USB data cable, then choose its port.');
}
async function flash() {
  if (reading) return tell('The board is being read. Try again in a moment.');
  await stopMonitor();
  const ex = chosen, board = BOARDS[ex.board], port = await choosePort(tell);
  if (!port) return;
  flashed = null;
  flashing = true;
  $('flashport').disabled = true;
  tell('Getting the example ready.');
  let started = false;
  try {
    manifest ??= await fetch('/firmware/manifest.json').then(r => r.ok ? r.json() : Promise.reject(new Error('manifest')));
    // A two-port board prints on whichever port it was flashed through.
    const entry = manifest.images[imageKey(ex.board, ex.preset, via(port.getInfo().usbVendorId) === 'direct' ? 'usb' : 'uart')];
    if (!entry) throw new Error('manifest');
    const image = new Uint8Array(await fetch(`/firmware/${entry.file}`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('manifest'))));
    tell('Connecting to the board. Keep it plugged in until this finishes.');
    $('flashbar').value = 0;
    $('flashbar').hidden = false;
    await flashBoard(port, await import('../vendor/esptool-js/bundle.js'), {
      image, chip: board.chip, progress: f => { started = true; $('flashbar').value = f; tell(`Writing the ${ex.name} example: ${Math.round(f * 100)}%. Keep the board plugged in.`); },
    });
    flashed = port;
    $('flashmon').hidden = false;
    tell(`Done. The board has restarted and is running the <b>${ex.name}</b> example.`, 'Open the serial monitor to see what it prints.');
  } catch (e) {
    $('flashbar').hidden = true;
    if (e.name === 'WrongChip') {
      const same = Object.values(BOARDS).filter(x => x.chip === e.found).map(x => x.id);
      tell(`That board has an <b>${e.found}</b>, but this example is built for the ${board.chip}, so nothing was written.`, ...(same.length ? ['Pick your board here, then flash one of its examples.', links(same)] : []));
    } else if (e.message === 'manifest') tell('Couldn’t download the example. Check your connection, then try again.');
    else if (started) tell('Writing stopped part-way, so the board won’t start a sketch until it’s flashed again. That doesn’t harm it.', 'Check the cable, then choose the port and try again. If the board doesn’t show up, hold BOOT while you plug it in.');
    else if (e.name === 'InvalidStateError' || e.name === 'NetworkError') tell(portBusy);
    else tell(...noAnswer);
  }
  flashing = false;
  settle();
  $('flashport').disabled = false;
  $('flashport').textContent = 'Choose another port';
}
// Serial monitor: what the board prints, at the examples' 115200 baud.
const STATES = {
  connecting: 'Connecting…',
  connected: 'Connected at 115200 baud.',
  waiting: 'The board is restarting or was unplugged. Waiting for it to come back…',
  lost: 'The board didn’t come back. Plug it in, then choose Connect.',
  busy: 'Couldn’t open the port. Close anything else using it, such as the Arduino Serial Monitor, then choose Connect.',
  stopped: 'Disconnected. The port is free for the Arduino IDE again.',
};
// Charts of the numbers in what the board prints, redrawn at most four times a second.
const numbers = plot(), drawing = charts($('charts'), x => x.unit || (cfg(x.name.match(/^GPIO(\d+)$/)?.[1]).mode === 'analog' ? 'mV' : ''));
let chartTimer = 0;
const drawCharts = () => { chartTimer ||= setTimeout(() => { chartTimer = 0; drawing.draw($('moncharts').getAttribute('aria-pressed') === 'true' ? numbers.shown() : []); }, 250); };
// What the addresses in an I2C scan probably are.
const scanned = scanReader();
let onBus = '';
function showI2C(found) {
  if (onBus === found.join()) return;
  onBus = found.join();
  $('i2c').hidden = !found.length;
  $('i2c').innerHTML = `<p><b>On the I2C bus.</b> Parts share addresses, so these are likely matches, not certain ones.</p><ul>${found.map(a => `<li><b>${hex(a)}</b> ${likely(a) ? `Probably ${likely(a)}.` : 'Not one of the common parts. Check the maker’s page for yours.'}</li>`).join('')}</ul>`;
}
const KEEP = 100000;
let mon = null, run = 0, quiet;
const live = s => ['connecting', 'connected', 'waiting'].includes(s);
function monState(s) {
  $('monstate').textContent = STATES[s];
  $('monconnect').hidden = live(s);
  $('monstop').hidden = !live(s);
  clearTimeout(quiet);
  if (s === 'connected') quiet = setTimeout(() => { $('monhint').hidden = false; }, 4000);
  if (!live(s)) mon = null;
}
function monSay(t) {
  const out = $('monout');
  clearTimeout(quiet);
  $('monhint').hidden = true;
  for (const line of numbers.add(t)) { const found = scanned(line); if (found) showI2C(found); }
  drawCharts();
  out.append(t);
  if (out.textContent.length > KEEP) out.textContent = out.textContent.slice(-KEEP / 2);
  if ($('monscroll').getAttribute('aria-pressed') === 'true') out.scrollTop = out.scrollHeight;
}
function showMonitor() {
  $('monitor').hidden = false;
  $('monitor').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
}
async function stopMonitor() {
  const m = mon;
  if (!m) return;
  run++;
  mon = null;
  await m.stop();
  settle();
  monState('stopped');
}
async function startMonitor(port) {
  await stopMonitor();
  showMonitor();
  const id = ++run;
  $('monhint').hidden = true;
  mon = monitor(port, { say: t => id === run && monSay(t), state: s => id === run && monState(s) });
}
async function connectMonitor() {
  showMonitor();
  if (!navigator.serial) {
    $('monstate').textContent = 'This browser can’t read USB boards. Open this page in Chrome or Edge on a computer.';
    $('monconnect').hidden = $('monstop').hidden = true;
    return;
  }
  if (mon) return;
  if (flashing || reading) { $('monstate').textContent = 'The board is busy. Try again once it has finished.'; return; }
  const port = await choosePort((...t) => { $('monstate').textContent = t.join(' '); });
  if (port) startMonitor(port);
}

// A link that opens this setup. Phones get their own share sheet.
const linkTo = () => `${location.origin}${pathFor(b.id)}${toHash(s)}`;
async function share() {
  const url = linkTo(), done = t => { $('sharestate').textContent = t; };
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: `${b.name} setup`, url });
    await navigator.clipboard.writeText(url);
    done('Link copied. Anyone who opens it sees these pins set up the same way.');
  } catch (e) { if (e.name !== 'AbortError') done(`Couldn’t copy it. The link is ${url}`); }
}
// Prints a one-page pinout of this board with what each pin is used for.
function printCard() {
  $('card').innerHTML = cardHtml(b, s, { use: id => modeName(pins[id], cfg(id).mode), url: location.host + pathFor(b.id), notes: wiring(s).map(([, t]) => t) });
  document.documentElement.classList.add('printing');
  const ready = $('card').querySelector('img').decode().catch(() => {});
  ready.then(() => print());
}
addEventListener('afterprint', () => document.documentElement.classList.remove('printing'));

// Board links are real pages, so they work without the app, but here they switch boards in place.
function go(id) { if (id !== b.id) { history.pushState(null, '', pathFor(id)); open(id); } scrollTo(0, 0); }
document.addEventListener('click', e => {
  const a = e.target.closest('#boards a, .found a, #plugged a');
  if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const id = idFromPath(a.pathname);
  if (!id) return;
  e.preventDefault();
  if (a.closest('.found')) a.closest('dialog')?.close();
  go(id);
});

document.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const d = btn.dataset;
  if (d.pin) { sel = d.pin; draw(); if (btn.closest('#used')) $('panel').scrollIntoView({ block: 'nearest' }); }
  else if (d.group) {
    showGroup(group === d.group ? null : d.group);
  } else if (d.preset) { const n = initial(b.id, d.preset); sel = Object.keys(n.cfg)[0] ?? sel; change(n); if (joins) flashPins(); }
  else if (d.set === 'mode') change({ ...s, cfg: { ...s.cfg, [sel]: { ...configure(d.v, pins[sel]), ...(d.v !== 'off' && cfg(sel).label ? { label: cfg(sel).label } : {}) } } });
  else if (d.set === 'blink') { const { blink, ...rest } = cfg(sel); change({ ...s, cfg: { ...s.cfg, [sel]: +d.v ? { ...rest, blink: +d.v } : rest } }); }
  else if (d.set) change({ ...s, cfg: { ...s.cfg, [sel]: { ...cfg(sel), [d.set]: d.set === 'value' ? +d.v : d.v } } });
  else if (btn.id === 'showpins') flashPins();
  else if (d.more) count(d.more, 1);
  else if (d.less) count(d.less, -1);
  else if (btn.id === 'parts') openChooser();
  else if (btn.id === 'useparts') useParts();
  else if (btn.id === 'closechooser') $('chooser').close();
  else if (btn.id === 'move') openMover();
  else if (btn.id === 'domove') doMove();
  else if (btn.id === 'closemover') $('mover').close();
  else if (btn.id === 'esphome') { yaml = !yaml; showCode(); drawProject(); }
  else if (btn.id === 'detect') openFinder();
  else if (btn.id === 'pickport') detect();
  else if (btn.id === 'hideplugged') plugged();
  else if (btn.id === 'closefinder') $('finder').close();
  else if (btn.id === 'flash') openFlasher();
  else if (btn.id === 'flashport') flash();
  else if (btn.id === 'closeflasher') $('flasher').close();
  else if (btn.id === 'flashmon') { $('flasher').close(); if (flashed) startMonitor(flashed); }
  else if (btn.id === 'monopen' || btn.id === 'monconnect') connectMonitor();
  else if (btn.id === 'monstop') stopMonitor();
  else if (btn.id === 'monclear') { $('monout').textContent = ''; numbers.clear(); drawCharts(); showI2C([]); }
  else if (btn.id === 'moncharts') { btn.setAttribute('aria-pressed', btn.getAttribute('aria-pressed') !== 'true'); drawCharts(); }
  else if (btn.id === 'share') share();
  else if (btn.id === 'unshare') $('undo').click();
  else if (btn.id === 'print') printCard();
  else if (btn.id === 'monscroll') btn.setAttribute('aria-pressed', btn.getAttribute('aria-pressed') !== 'true');
  else if (btn.id === 'menu') menu(!$('side').classList.contains('open'));
  else if (btn.id === 'more') { $('about').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); $('abouttitle').focus({ preventScroll: true }); }
  else if (btn.id === 'clear') change({ board: b.id, cfg: {}, boot: false, run: 'normal', wifi: false, ble: false });
  else if (btn.id === 'wifi') change({ ...s, wifi: !s.wifi });
  else if (btn.id === 'ble') change({ ...s, ble: !s.ble });
  else if (btn.id === 'undo' && past.length) { s = past.pop(); save(); draw(); }
  else if (btn.id === 'copy') navigator.clipboard.writeText(code()).then(() => 'Copied', () => 'Copy failed').then(t => { btn.textContent = t; setTimeout(() => { btn.textContent = 'Copy'; }, 1500); });
});

// Dragging a slider is one undo step, and must not rebuild the slider mid-drag.
let dragging = false;
$('panel').addEventListener('input', e => {
  const k = e.target.dataset.range;
  // Typing a name is one undo step too. Nothing but the list is redrawn, so the box keeps its place.
  if (e.target.id === 'label') {
    if (!dragging) { remember(); dragging = true; }
    const { label, ...rest } = cfg(sel), name = cleanLabel(e.target.value);
    s = { ...s, cfg: { ...s.cfg, [sel]: name ? { ...rest, label: name } : rest } };
    return drawProject();
  }
  if (!k) return;
  if (!dragging) { remember(); dragging = true; }
  s = { ...s, cfg: { ...s.cfg, [sel]: { ...cfg(sel), [k]: +e.target.value } } };
  $(`${k}-o`).textContent = show[k](+e.target.value);
  $('wave').innerHTML = wave(sel);
  drawBoard(); drawProject();
});
$('cell').addEventListener('input', drawBattery);
$('cell').addEventListener('submit', e => e.preventDefault());
$('moveto').addEventListener('change', drawMove);
$('autodetect').addEventListener('change', e => { try { localStorage.setItem(AUTO, e.target.checked ? 'on' : 'off'); } catch { /* storage is optional */ } });
$('panel').addEventListener('change', e => {
  if (e.target.dataset.range || e.target.id === 'label') { dragging = false; save(); }
  if (e.target.id === 'freq') change({ ...s, cfg: { ...s.cfg, [sel]: { ...cfg(sel), freq: +e.target.value } } });
});

function tap(e) {
  const t = e.target.closest?.('[data-tap]')?.dataset.tap;
  if (!t || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  if (t === 'boot') s = { ...s, boot: !s.boot };
  else if (t === 'rst') s = reset(s);
  else sel = String(b.leds[+t.slice(3)].gpio);
  draw();
}
$('board').addEventListener('click', tap);
$('board').addEventListener('keydown', tap);

new ResizeObserver(drawWires).observe($('rig'));
document.fonts?.ready.then(drawWires);
window.addEventListener('popstate', () => open(current()));
window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (isShared(location.hash)) { open(current()); scrollTo(0, 0); } else if (Object.hasOwn(BOARDS, id)) { history.replaceState(null, '', pathFor(id)); open(id); scrollTo(0, 0); } });
open(current());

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
