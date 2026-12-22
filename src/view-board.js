// The board drawing, its pins and wires, and the line under it.
import { GROUPS, PIN_COLORS, role } from './boards.js';
import { boardSvg, padAt, rows } from './draw.js';
import { esc } from './page.js';
import { blinking, connections, led, level, driven, list, matterThings, react, reset, shared, warnings, wires } from './sim.js';
import { tickKey } from './ticks.js';
import { $, app, cfg, draw, guided, isEmpty, onDraw, onOpen } from './state.js';
import { glide, isPhone, openTab, reveal, setSize } from './panel.js';

const KEY = { red: 'Power', black: 'Ground', green: 'Easiest to use', blue: 'I2C, SPI or UART', yellow: 'Take care', white: 'Everything else' };
let group = null, joins = null, todo = new Set(), bad = new Set();
// Once a setup in Guided uses pins, only those are labelled.
const quiet = () => guided() && list(app.s).length > 0;

const pinButton = (id, slot) => {
  const { pins, s, sel } = app, join = joins?.pins.find(j => j.slot === slot), next = todo.has(slot);
  const p = pins[id], l = level(s, id), dim = group && !GROUPS[group][1](p), shown = p.label ?? (p.power ? id : `IO${id}`);
  const says = join ? `→ ${join.brief ?? join.to}${!p.power && driven(s, p.gpio) ? `: ${l.text.toLowerCase()}` : ''}` : p.power && l.text.startsWith(id.replace('V3', '.3')[0]) && id !== 'GND' ? '' : l.text;
  const about = [`${p.name}${p.label ? ` (${p.label})` : ''}`, l.text, join && `${next ? 'connect' : 'connected'} to ${join.to}${joins.list ? '' : ` on the ${joins.part}`}`, bad.has(id) && 'something to fix'].filter(Boolean).join(', ');
  return `<button class="pin ${l.kind}${dim ? ' dim' : ''}${next ? ' join' : join ? ' joined' : ''}${bad.has(id) ? ' bad' : ''}${cfg(id).mode === 'off' ? ' idle' : ''}${quiet() && !join && cfg(id).mode === 'off' && sel !== id ? ' spare' : ''}" style="--pin:${PIN_COLORS[p.color][1]}" data-pin="${id}" data-slot="${slot}" aria-pressed="${sel === id}" aria-label="${esc(about)}"><b>${shown}</b><i>${role(p)}</i><span>${says}</span></button>`;
};
function drawPins() {
  const { b, s, ticks } = app;
  joins = connections(s);
  todo = new Set(wires(s).flatMap(p => p.pins.filter(w => !ticks.has(tickKey(p, w))).map(w => w.slot)));
  bad = new Set(warnings(s).filter(([g, , kind]) => g !== null && kind === 'problem').map(([g]) => String(g)));
  $('rig').classList.toggle('wiring', !!joins);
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
    const r = el.getBoundingClientRect(), p = padAt(app.b, k, i, svg, o), dir = k === 'left' ? -1 : 1;
    // Inner pads step diagonally between the outer ones before heading out.
    const x1 = p.x + dir * p.step, y1 = p.y + p.step;
    const x2 = (dir < 0 ? r.right : r.left) - o.left, y2 = r.top + r.height / 2 - o.top, m = (x1 + x2) / 2;
    const c = [...el.classList].filter(n => n !== 'pin').join(' ');
    return `<path class="${c}" d="M${p.x} ${p.y}L${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}"/>${el.classList.contains('join') ? `<circle class="join" cx="${p.x}" cy="${p.y}" r="${9 * svg.width / app.b.draw.w + 2}"/>` : ''}`;
  })).join('');
}

function showGroup(k) {
  group = k;
  document.querySelectorAll('#groups [data-group]').forEach(x => x.setAttribute('aria-pressed', x.dataset.group === group));
  $('about-group').hidden = !group;
  $('about-group').innerHTML = group ? `<button data-ungroup aria-label="Stop highlighting ${GROUPS[group][0]}">${GROUPS[group][0]} <span aria-hidden="true">×</span></button> <span>${GROUPS[group][2]}</span>` : '';
  drawPins();
}
// Brings the pins to wire into view and flashes them. They stay marked afterwards.
// at is the signal pin, which matters most if they don't all fit.
let timer;
export function flashPins(at = null) {
  if (group) showGroup(null);  // or the pins to wire could be faded out
  clearTimeout(timer);
  $('rig').classList.add('flashing');
  timer = setTimeout(() => $('rig').classList.remove('flashing'), 5000);
  const marked = [...$('rig').querySelectorAll('.pin.join')];
  reveal($('rig').querySelector(`[data-pin="${at}"]`) ?? marked[0], marked);
}

const RUN = {
  normal: () => '',
  download: b => `Download mode, waiting for an upload. Release ${b.draw.boot ? 'BOOT' : `GPIO${b.c.boot.pin}`} and press reset to run your sketch. `,
  invalid: b => `GPIO${b.c.boot.pin} was low and GPIO${b.c.boot.other} was ${b.c.boot.bad} at reset, so it can’t enter download mode. Release them and press reset. `,
};
const tapEl = n => $('board').querySelector(`[data-tap="${n}"]`);
onDraw('board', () => {
  const { b, s } = app;
  if (quiet() && group) showGroup(null);
  $('lights').hidden = $('key').hidden = quiet();
  const lamps = b.leds.map((l, i) => {
    const on = led(s, i), el = tapEl(`led${i}`), name = l.name ?? (l.rgb ? 'RGB LED' : 'Onboard LED');
    const color = l.rgb && s.cfg[l.gpio]?.color;
    const glow = el.querySelector('.glow'), every = blinking(s, i);
    glow.setAttribute('opacity', on * 0.9);
    glow.style.animation = every ? `led-blink ${every * 2}ms step-end infinite` : '';
    if (color && color !== 'off') glow.setAttribute('fill', { red: '#ff5147', green: '#3ddc72', blue: '#4f74ff', white: '#ffffff' }[color]);
    const state = every ? `blinking${l.rgb ? ` ${color}` : ''}` : on === 0 ? 'off' : on === 1 ? (l.rgb ? color : 'on') : `at ${Math.round(on * 100)}%`;
    el.setAttribute('aria-label', `${name}, ${state}. Show GPIO${l.gpio}`);
    return `${name} ${state}. `;
  });
  const boot = tapEl('boot');
  if (boot) {
    boot.classList.toggle('held', s.boot);
    boot.setAttribute('aria-pressed', s.boot);
    boot.setAttribute('aria-label', s.boot ? 'Release BOOT button' : 'Hold BOOT button');
  }
  tapEl('rst').setAttribute('aria-label', 'Press reset button');
  const wrong = warnings(s).filter(w => w[2] === 'problem').length, normal = s.run === 'normal';
  const says = `${RUN[s.run](b)}${lamps.join('')}${s.wifi && normal ? 'Scanning for Wi-Fi networks. ' : ''}${s.ble && normal ? 'Listening for Bluetooth devices. ' : ''}${shared(s).length && normal ? 'Sharing each press over ESP-NOW. ' : ''}${matterThings(s).length && normal ? 'In your smart home app over Matter. ' : ''}${s.boot && normal ? 'BOOT is held: press reset to enter download mode. ' : ''}${isEmpty(s) || wrong ? '' : 'No problems found.'}`;
  // Only written when it changes, so screen readers hear changes and nothing else.
  if ($('status').textContent !== says) $('status').textContent = says;
  $('problems').hidden = !wrong;
  $('problems').textContent = wrong === 1 ? '1 thing to fix' : `${wrong} things to fix`;
  drawPins();
});

onOpen(() => {
  const { b, pins } = app, all = Object.values(pins);
  group = null;
  $('about-group').hidden = true;
  $('groups').innerHTML = Object.entries(GROUPS).filter(([, g]) => all.some(g[1])).map(([k, [t, , , short]]) => `<button data-group="${k}" aria-pressed="false"><b>${t}</b><span>${short}</span></button>`).join('');
  $('key').innerHTML = Object.entries(PIN_COLORS).filter(([k]) => all.some(p => p.color === k)).map(([k, [, c]]) => `<li style="--pin:${c}">${KEY[k]}</li>`).join('');
  $('rig').className = rows(b) > 16 ? 'tall dense' : b.left.length > 8 ? 'dense' : b.labels ? 'labelled' : '';
  // These drawings have their numbers on them already.
  $('rig').classList.toggle('numbered', !b.double && !b.draw.plain);
  $('rig').style.setProperty('--max', `${b.draw.w > 200 ? 300 : 280}px`);
  $('board').innerHTML = boardSvg(b);
});

// Shows a pin in the panel. The keyboard's place stays on the board. Guided says what it is, above the step that's open.
export function showPin(id) {
  if (guided()) {
    app.sel = app.sel === String(id) ? null : String(id);
    draw();
    if (isPhone()) setSize('half');
    $('body').scrollTop = 0;
    return reveal($('bench').querySelector(`[data-pin="${id}"]`));
  }
  app.sel = String(id);
  draw();
  openTab('pin');
  reveal($('bench').querySelector(`[data-pin="${id}"]`));
}
document.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const d = btn.dataset;
  if (d.pin) showPin(d.pin);
  else if (d.group) {
    showGroup(group === d.group ? null : d.group);
    $('highlight').focus({ preventScroll: true });
    if (group) { if (isPhone()) openTab('build', 'closed'); $('lights').scrollIntoView({ behavior: glide(), block: 'nearest' }); }
  } else if ('ungroup' in d) { showGroup(null); $('highlight').focus({ preventScroll: true }); }
  else if (btn.id === 'problems') openTab('wiring');
});
function tap(e) {
  const t = e.target.closest?.('[data-tap]')?.dataset.tap;
  if (!t || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  if (t === 'boot') app.s = react(app.s, { ...app.s, boot: !app.s.boot });
  else if (t === 'rst') app.s = reset(app.s);
  else return showPin(app.b.leds[+t.slice(3)].gpio);
  draw();
}
$('board').addEventListener('click', tap);
$('board').addEventListener('keydown', tap);
new ResizeObserver(drawWires).observe($('rig'));
document.fonts?.ready.then(drawWires);
