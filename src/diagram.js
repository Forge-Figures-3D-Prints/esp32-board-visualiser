// The wiring drawing: the board with one part beside it and a line for each wire.
// The part goes on whichever side has most of its pins. Wires from that side climb
// to the part; wires from the other side go round the bottom of the board. The
// order of the pins on the part is chosen so that no two lines cross.
import { boardSvg, height, pad } from './draw.js';
import { PARTS } from './parts.js';
import { esc } from './page.js';
import { tickKey } from './ticks.js';

export const GAP = 25.4, LANE = 13, BOX = 152;
const box = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
const dot = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
export const line = (d, stroke, w = 3) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const chip = (t, size = 12) => box(8, 14, 48, 36, '#17181a', 'rx="2" stroke="#b9bdc0" stroke-width="3" stroke-dasharray="3 4"') + `<text class="on" x="32" y="36" style="font-size:${size}px">${t}</text>`;

// A simple picture of each part in a 64 by 64 square, and the colour of its circuit
// board. Parts without one, such as a bare LED, have none.
export const LOOK = {
  led: [null, `<path d="M16 44V26a16 16 0 0 1 32 0v18z" fill="#ff6a5e"/>${box(12, 44, 40, 7, '#d9473c', 'rx="2"')}${line('M24 52v9M40 52v6', '#8a8f94')}`],
  button: [null, box(8, 8, 48, 48, '#3a3d41', 'rx="4"') + dot(32, 32, 15, '#c4c8ca')],
  relay: ['#1d4f91', box(8, 10, 48, 44, '#3f8ee0', 'rx="2"') + '<text class="on" x="32" y="36" style="font-size:11px">RELAY</text>'],
  d4184: ['#9c2a2a', box(18, 6, 28, 10, '#c9cdd0') + box(14, 16, 36, 26, '#17181a') + box(8, 48, 48, 14, '#3d7fd6') + dot(20, 55, 4, '#dfe3e6') + dot(44, 55, 4, '#dfe3e6')],
  tb6612: ['#b52b2b', box(16, 16, 32, 32, '#17181a', 'rx="2"') + '<text class="on" x="32" y="37" style="font-size:15px">M</text>' + [0, 1, 2, 3].map(i => box(19 + i * 7, 10, 4, 6, '#c9cdd0') + box(19 + i * 7, 48, 4, 6, '#c9cdd0')).join('')],
  servo: [null, box(4, 24, 56, 32, '#2f6fc4', 'rx="3"') + box(0, 30, 64, 6, '#2f6fc4') + dot(22, 22, 10, '#e9ebec') + box(19, 2, 6, 24, '#e9ebec', 'rx="3"')],
  pot: [null, dot(32, 32, 26, '#3a3d41') + dot(32, 32, 16, '#c4c8ca') + line('M32 32V18', '#17181a', 4)],
  pir: ['#256b3c', dot(32, 32, 25, '#f3f3f0') + line('M32 8v48M8 32h48M15 15l34 34M49 15L15 49', '#c9cdd0', 1.5)],
  dht22: [null, box(12, 2, 40, 60, '#f3f3f0', 'rx="3" stroke="#b9bdc0"') + [0, 1, 2, 3].map(i => box(18, 12 + i * 12, 12, 6, '#a9adb0') + box(34, 12 + i * 12, 12, 6, '#a9adb0')).join('')],
  buzzer: ['#256b3c', dot(32, 32, 24, '#17181a') + dot(32, 32, 5, '#8a8f94')],
  touch: ['#b52b2b', dot(32, 32, 24, 'none', 'stroke="#f3f3f0" stroke-width="2"') + dot(32, 32, 16, 'none', 'stroke="#f3f3f0" stroke-width="2"') + dot(32, 32, 8, '#f3f3f0')],
  ldr: [null, dot(32, 32, 24, '#f1d4c8', 'stroke="#8a8f94" stroke-width="2"') + line('M18 22h26c5 0 5 7 0 7H20c-5 0-5 7 0 7h24c5 0 5 7 0 7H18', '#b5532f')],
  soil: [null, '<path d="M14 2h36v34L34 62h-4L14 36z" fill="#17181a"/>' + line('M22 14v18M32 14v34M42 14v18', '#8a8f94')],
  oled: ['#1c3f7a', box(2, 10, 60, 40, '#050607', 'rx="2" stroke="#8a8f94"') + '<text x="32" y="35" style="font-size:12px;fill:#8fd3ff">Hello</text>'],
  bme280: ['#6b2a86', box(18, 18, 28, 28, '#c9cdd0', 'rx="2"') + dot(26, 26, 2.5, '#17181a')],
  veml7700: ['#1d4f91', chip('LUX')],
  aht20: ['#1c3f7a', box(16, 16, 32, 32, '#17181a', 'rx="2"') + dot(32, 32, 8, '#c9cdd0')],
  bh1750: ['#1d4f91', chip('LUX')],
  mpu6050: ['#1d4f91', chip('X Y Z')],
  ina219: ['#6b2a86', chip('V  A') + box(16, 52, 32, 10, '#2e8b57')],
};
export const DOTTED = new Set(['3V3', '5V', 'VIN', 'VBUS', 'VCC']);
const SIGNAL = ['sig1', 'sig2', 'sig3'];

// What one wire carries: red for power, black (white in the dark) for ground, and
// a colour of its own for each signal.
const kinds = pins => { let n = 0; return pins.map(w => DOTTED.has(w.id) ? 'pow' : w.id === 'GND' ? 'gnd' : SIGNAL[n++ % 3]); };

// The TB6612FNG module with every pin where it really is, and what goes on each. The
// order is from SparkFun's board file. Pololu's has VM and GND elsewhere. Like every
// other part, it's drawn chip side up.
export const LEFT = ['VM', 'VCC', 'GND', 'A01', 'A02', 'B02', 'B01', 'GND'], RIGHT = ['PWMA', 'AIN2', 'AIN1', 'STBY', 'BIN1', 'BIN2', 'PWMB', 'GND'];
// tags is false in the whole drawing, where real wires take their place. only is the key
// of the one wire to draw, if the rest are hidden.
function modulePicture(b, part, ticks, tags, only) {
  const kind = kinds(part.pins), y = i => 30 + i * 30, L = 176, R = 326;
  const done = w => ticks.has(tickKey(part, w)) ? ' done' : '';
  const text = (x, y, t, anchor, c = '', size = 15) => `<text class="${c}" x="${x}" y="${y}" style="text-anchor:${anchor};font-size:${size}px">${esc(t)}</text>`;
  const rect = (x, y, w, h, more) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${more}/>`;
  const wire = (c, w, from, i) => only && tickKey(part, w) !== only ? '' : `<g class="${c}${done(w)}"><path d="M${from} ${y(i)}H${L}"/></g>`;
  // A wire to the board is a short line to a tag with the board's pin on it.
  const tag = (to, i, right) => {
    const n = part.pins.findIndex(p => p.to === to), w = part.pins[n], x = right ? R + 22 : 108, pin = b.pins[w.id];
    return `<g class="${kind[n]}${done(w)}"><path d="M${right ? R : L} ${y(i)}H${right ? x : x + 50}"/>${rect(x, y(i) - 11, 50, 22, 'class="tag" rx="4"')}${text(x + 25, y(i) + 5, pin.power ? w.id : pin.label ?? `IO${w.id}`, 'middle', '', 14)}</g>`;
  };
  const [plus, minus, a1, a2] = part.also;
  const hole = (x, i, t, side) => `<circle class="pad" cx="${x}" cy="${y(i)}" r="6"/>${text(side ? x - 12 : x + 12, y(i) + 5, t, side ? 'end' : 'start', 'on', 14)}`;
  return `${rect(L - 10, 6, R - L + 20, 258, 'rx="6" fill="#b52b2b"')}${box(234, 84, 34, 102, '#17181a', 'rx="2"')}
<g class="lines">${wire('vm', plus, 100, 0)}${wire('gnd', minus, 100, 2)}${wire('mot', a1, 76, 3)}${wire('mot', a2, 76, 4)}${tags ? tag('VCC', 1) + ['PWMA', 'AIN2', 'AIN1', 'STBY'].map((t, i) => tag(t, i, true)).join('') + tag('GND', 7, true) : ''}</g>
${rect(3, 14, 98, 86, 'class="thing" rx="5"')}${text(92, 36, '+', 'end')}${text(92, 94, '−', 'end')}${text(10, 42, 'Motor', 'start')}${text(10, 60, 'supply', 'start')}${text(10, 78, '4.5–13.5 V', 'start', '', 13)}
<circle class="thing" cx="54" cy="135" r="29"/>${text(54, 140, 'Motor', 'middle', '', 14)}
${text(160, 200, 'Second motor', 'end', 'spare', 13)}${text(160, 245, 'Spare', 'end', 'spare', 13)}${tags ? text(342, 185, 'For a second', 'start', 'spare', 13) + text(342, 202, 'motor', 'start', 'spare', 13) : ''}
${LEFT.map((t, i) => hole(L, i, t)).join('')}${RIGHT.map((t, i) => hole(R, i, t, true)).join('')}`;
}
function moduleSays(part) {
  return `${part.name} module, chip side up. Left edge from the top: ${LEFT.join(', ')}. Right edge from the top: ${RIGHT.join(', ')}. The motor supply goes to VM and GND, and the motor to A01 and A02. ${part.pins.map(p => `${p.to} goes to ${p.id} on the board`).join(', ')}.`;
}
export const moduleSvg = (b, part, ticks = new Set()) => `<svg class="diagram" viewBox="0 0 440 272" style="--wide:470px" role="img" aria-label="${esc(moduleSays(part))}">${modulePicture(b, part, ticks, true)}</svg>`;

// The board without its tap targets, to sit inside a drawing.
export function miniBoard(b) {
  const board = boardSvg(b), [, , bw, bh] = board.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  return { bh, svg: board.replace(/<svg [^>]*>/, `<svg class="mini" x="0" y="-20" width="${bw}" height="${bh}" viewBox="0 -20 ${bw} ${bh}">`).replace(/ role="button" tabindex="0"| data-tap="\w+"/g, '').replace(/class="tap"/g, '') };
}

// Every order of 0 to n - 1.
const orders = n => n ? orders(n - 1).flatMap(o => o.concat(n - 1).map((_, i) => [...o.slice(0, i), n - 1, ...o.slice(i)])) : [[]];
// How badly two wires get in each other's way: 1 for each crossing, and far more for
// running along the same line, which would look like one wire.
export function clash(p, q) {
  let n = 0;
  for (let i = 1; i < p.length; i++) for (let j = 1; j < q.length; j++) {
    const [a, b] = [p[i - 1], p[i]], [c, d] = [q[j - 1], q[j]], lo = (u, v, k) => Math.min(u[k], v[k]), hi = (u, v, k) => Math.max(u[k], v[k]);
    const flat = (u, v) => u[1] === v[1], up = (u, v) => u[0] === v[0], k = flat(a, b) && flat(c, d) ? 0 : up(a, b) && up(c, d) ? 1 : -1;
    if (k >= 0) { if (Math.abs(a[1 - k] - c[1 - k]) < 7 && Math.min(hi(a, b, k), hi(c, d, k)) > Math.max(lo(a, b, k), lo(c, d, k))) n += 50; }
    else if (hi(a, b, 0) >= lo(c, d, 0) && hi(c, d, 0) >= lo(a, b, 0) && hi(a, b, 1) >= lo(c, d, 1) && hi(c, d, 1) >= lo(a, b, 1)) n++;
  }
  return n;
}

// The whole job in one drawing: the board, every wire, and the part with all its pins
// in their real places. Only the motor driver has more to show than diagramSvg does.
// The module keeps its real pin order, so some wires have to cross: each gets its own
// lane between the two, in whichever order crosses least. With its chip side up the
// signal pins face left, so the module goes on the board's left. As in diagramSvg,
// everything is worked out for a part on the right and mirrored with X().
export function fullSvg(b, part, ticks = new Set(), only = null) {
  if (!part.also) return diagramSvg(b, part, ticks, only);
  const kind = kinds(part.pins), h = height(b), w = b.draw.w, X = x => w - x, near = 'left', mini = miniBoard(b);
  const ends = part.pins.map((p, i) => {
    const [side, n] = p.slot.split('-'), at = pad(b, side, +n);
    return { ...p, kind: kind[i], near: side === near, x: X(at.x), y: at.y, y2: at.y + (at.inner ? GAP / 2 : 0) };
  });
  const far = ends.filter(e => !e.near).sort((x, y) => y.y2 - x.y2), floor = Math.max(h, mini.bh - 20) + 14, outer = -58;
  const lane = i => w + 58 + i * LANE, P = lane(ends.length) + 18, power = P + 150;
  const route = (e, i, top) => {
    const x = lane(i), row = n => top + n * 30, down = far.indexOf(e);
    const out = [[e.x, e.y], ...(e.y2 === e.y ? [] : [[e.x + (e.near ? 1 : -1) * GAP / 2, e.y2]]), ...(e.near ? [[x, e.y2]] : [[outer - down * LANE, e.y2], [outer - down * LANE, floor + down * LANE], [x, floor + down * LANE]])];
    // VCC is on the module's other edge, so its wire goes over the top.
    return e.to === 'VCC' ? [...out, [x, row(0) - 40], [power + 30, row(0) - 40], [power + 30, row(1)], [power + 6, row(1)]] : [...out, [x, row(RIGHT.indexOf(e.to))], [P - 6, row(RIGHT.indexOf(e.to))]];
  };
  let best = { cost: Infinity };
  for (const shift of [0, 6, -6, 12, -12]) {
    const top = h / 2 - 105 + shift, paths = ends.map(e => ends.map((_, i) => route(e, i, top)));
    const between = ends.map((e, m) => ends.map((f, n) => n <= m ? null : paths[m].map(p => paths[n].map(q => e.slot === f.slot ? 0 : clash(p, q)))));
    for (const o of orders(ends.length)) {
      let cost = 0;
      for (let m = 0; m < o.length; m++) for (let n = m + 1; n < o.length; n++) cost += between[m][n][o[m]][o[n]];
      if (cost < best.cost) best = { cost, top, paths: ends.map((_, m) => paths[m][o[m]]) };
    }
  }
  const shown = id => b.pins[id].power ? id : b.pins[id].label ?? `IO${id}`;
  const d = ends.map((_, m) => 'M' + best.paths[m].map(([x, y]) => `${X(x)} ${y}`).join('L'));
  const lines = ends.map((e, m) => {
    if (only && tickKey(part, e) !== only) return '';
    // The gap where one wire crosses another. Wires from the same pin join, so theirs all go first.
    const gaps = !only && ends.findIndex(f => f.slot === e.slot) === m ? ends.map((f, n) => f.slot === e.slot ? `<path class="edge" d="${d[n]}"/>` : '').join('') : '';
    return `${gaps}<g class="${e.kind}${ticks.has(tickKey(part, e)) ? ' done' : ''}"><path d="${d[m]}"/><circle cx="${X(e.x)}" cy="${e.y}" r="8"/><text class="pn" x="${X(e.near ? w + 5 : -5)}" y="${e.y2 - 6}" style="text-anchor:${e.near ? 'end' : 'start'}">${esc(shown(e.id))}</text></g>`;
  }).join('');
  const x0 = far.length ? outer - (far.length - 1) * LANE - 8 : -8, x1 = P + 328, y0 = Math.min(-20, best.top - 50), y1 = Math.max(far.length ? floor + (far.length - 1) * LANE + 8 : floor - 6, best.top + 240);
  return `<svg class="diagram full" viewBox="${w - x1} ${y0} ${x1 - x0} ${y1 - y0}" role="img" aria-label="${esc(`The ${b.name} wired to the motor driver. ${moduleSays(part)}`)}">${mini.svg}<g transform="translate(${X(P) - 326} ${best.top - 30})">${modulePicture(b, part, ticks, false, only)}</g><g class="lines">${lines}</g></svg>`;
}

export function diagramSvg(b, part, ticks = new Set(), only = null) {
  const kind = kinds(part.pins), h = height(b), w = b.draw.w;
  const ends = part.pins.map((p, i) => {
    const [side, n] = p.slot.split('-'), at = pad(b, side, +n);
    // Inner pads step down between the outer ones first, like the lines on the main drawing.
    return { ...p, side, kind: kind[i], x: at.x, y: at.y, y2: at.y + (at.inner ? GAP / 2 : 0), done: ticks.has(tickKey(part, p)) };
  });
  // Chip side up, the motor driver's signal pins are on its right, so it goes on the board's left.
  const right = !part.also && ends.filter(e => e.side === 'right').length * 2 >= ends.length, near = right ? 'right' : 'left';
  const a = ends.filter(e => e.side === near).sort((x, y) => x.y2 - y.y2), far = ends.filter(e => e.side !== near).sort((x, y) => y.y2 - x.y2), order = [...a, ...far];
  // Everything below is worked out for a part on the right, and mirrored with X() for one on the left.
  const X = x => right ? x : w - x, inX = e => right ? e.x : w - e.x;
  const inline = PARTS[part.k].inline, label = 58, lane0 = w + label, laneX = i => lane0 + i * LANE, boxX = laneX(order.length) + (inline ? 62 : 12);
  const first = a.length ? Math.min(...a.map((e, i) => e.y2 - i * GAP)) : Math.max(20, h / 2 - order.length * GAP / 2);
  const tall = Math.max(84, order.length * GAP + 14), ty = i => first + i * GAP, mid = (ty(0) + ty(order.length - 1)) / 2, top = mid - tall / 2;
  const { svg: mini, bh } = miniBoard(b);
  const floor = Math.max(h, bh - 20) + 14, outer = -label;
  const text = (x, y, t, c, anchor) => `<text class="${c}" x="${X(x)}" y="${y}" style="text-anchor:${right ? anchor : { start: 'end', end: 'start' }[anchor]}">${esc(t)}</text>`;
  const shown = id => b.pins[id].power ? id : b.pins[id].label ?? `IO${id}`;
  const lines = order.map((e, i) => {
    const y = ty(i), mine = i < a.length, down = i - a.length, x = laneX(i);
    const route = mine ? `H${X(x)}V${y}` : `H${X(outer - down * LANE)}V${floor + down * LANE}H${X(x)}V${y}`;
    // Two wires from one pin: the second branches off the first beside the part, so it's shown with it.
    const branch = i > 0 && order[i - 1].slot === e.slot, next = order[i + 1];
    if (only && tickKey(part, e) !== only && !(next?.slot === e.slot && tickKey(part, next) === only)) return '';
    const d = branch ? `M${X(boxX - 4)} ${ty(i - 1)}V${y}H${X(boxX + 10)}` : `M${e.x} ${e.y}${e.y2 === e.y ? '' : `L${X(inX(e) + (mine ? 1 : -1) * GAP / 2)} ${e.y2}`}${route}H${X(boxX + 10)}`;
    const r = inline && kind[part.pins.findIndex(p => p.to === e.to)]?.startsWith('sig') ? `<rect class="res" x="${X(boxX - 52) - (right ? 0 : 38)}" y="${y - 7}" width="38" height="14" rx="4"/><text class="rt" x="${X(boxX - 33)}" y="${y - 12}">${inline}</text>` : '';
    return `<g class="${e.kind}${e.done ? ' done' : ''}"><path class="edge" d="${d}"/><path d="${d}"/>${branch ? `<circle cx="${X(boxX - 4)}" cy="${ty(i - 1)}" r="5"/>` : `<circle cx="${e.x}" cy="${e.y}" r="8"/>`}${r}${branch ? '' : text(mine ? w + 5 : -5, e.y2 - 6, shown(e.id), 'pn', mine ? 'start' : 'end')}</g>`;
  }).join('');
  const [pcb, art] = LOOK[part.k], bx = right ? boxX : w - boxX - BOX, artX = right ? boxX + BOX - 72 : bx + 8;
  const module = `<rect class="${pcb ? '' : 'bare'}" x="${bx}" y="${top}" width="${BOX}" height="${tall}" rx="5"${pcb ? ` fill="${pcb}"` : ''}/><g transform="translate(${PARTS[part.k].divider ? (right ? artX + 6 : artX - 4) : artX} ${mid - 32})">${art}</g>`;
  const holes = order.map((e, i) => `<circle class="hole ${e.kind}" cx="${X(boxX + 10)}" cy="${ty(i)}" r="5"/>${text(boxX + 19, ty(i) + 4.5, e.to, pcb ? 'on' : 'off', 'start')}`).join('');
  // A divider's resistor joins the ground wire to the signal wire.
  const at = k => ty(order.findIndex(e => e.kind === k)), [j0, j1] = [at('gnd'), at('sig1')], jx = X(boxX + 74), jm = (j0 + j1) / 2;
  const joined = PARTS[part.k].divider ? `${line(`M${X(boxX + 66)} ${j0}H${jx}V${j1}H${X(boxX + 58)}`, '#8a8f94', 2)}<rect class="res" x="${jx - 5}" y="${jm - 15}" width="10" height="30" rx="3"/>` : '';
  const x0 = far.length ? outer - (far.length - 1) * LANE - 8 : -8, x1 = boxX + BOX + 6, y0 = Math.min(-20, top - 4), y1 = Math.max(far.length ? floor + (far.length - 1) * LANE + 8 : floor - 6, top + tall + 4);
  const says = `${part.name} beside the ${b.name}. ${part.pins.map(p => `${shown(p.id)} to ${p.to}`).join(', ')}.`;
  const left = right ? x0 : w - x1;
  return `<svg class="diagram" viewBox="${left} ${y0} ${x1 - x0} ${y1 - y0}" style="--wide:${Math.round((x1 - x0) * 1.05)}px" role="img" aria-label="${esc(says)}">${mini}${module}<g class="lines">${lines}</g>${joined}${holes}</svg>`;
}
