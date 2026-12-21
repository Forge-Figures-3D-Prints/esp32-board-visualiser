// Every part in a setup wired to the board, in one drawing. Parts go in a column on
// each side. Between them and the board, each board pin in use has one upright line, so
// parts that share a pin join it at a dot. A pin whose part is on the other side goes
// round the bottom of the board. Some lines have to cross: the order of the parts, of
// their pins and of the upright lines is whichever is found to cross least.
import { height, pad } from './draw.js';
import { BOX, DOTTED, GAP, LANE, LEFT, LOOK, RIGHT, line, miniBoard } from './diagram.js';
import { PARTS } from './parts.js';
import { esc } from './page.js';
import { tickKey } from './ticks.js';

const SIDES = ['left', 'right'], FIRST = 56, LABEL = 48;
const sideOf = slot => slot.split('-')[0];
// The motor driver has all its pins in their real places, so they can be counted, and a row
// above them for the wire to VCC, which is on its far edge.
const rowsOf = p => p.also ? LEFT.length + 1 : Math.max(3, p.pins.length);
const rowOf = (p, w, i) => p.also ? RIGHT.indexOf(w.to) + 1 : p.pins.length === 2 ? i * 2 : i;
const tall = p => rowsOf(p) + 2;  // with room for the name
const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);

// Which side each part goes on: where most of its pins are, unless that makes one column far longer.
// The motor driver is always on the left: chip side up, its signal pins are on its right edge
// and the motor's on its left.
function columns(b, parts) {
  const at = { left: [], right: [] }, on = (p, side) => p.pins.filter(w => sideOf(w.slot) === side).length;
  for (const p of parts) at[!p.also && on(p, 'right') * 2 >= p.pins.length ? 'right' : 'left'].push(p);
  const rows = side => sum(at[side], tall), room = Math.ceil(height(b) / GAP) + 2;
  for (;;) {
    const from = rows('left') > rows('right') ? 'left' : 'right', to = from === 'left' ? 'right' : 'left';
    const p = at[from].filter(x => !x.also).sort((x, y) => on(x, from) - on(y, from))[0];
    if (!p || rows(from) <= room || rows(to) + tall(p) >= rows(from)) return at;
    at[from] = at[from].filter(x => x !== p);
    at[to].push(p);
  }
}

// Where everything goes. Distances out from the board's edge are the same on both sides.
export function layout(b, parts) {
  const h = height(b), at = columns(b, parts), nets = new Map();
  for (const p of parts) for (const w of p.pins) if (!nets.has(w.slot)) {
    const [side, n] = w.slot.split('-'), { x, y, inner } = pad(b, side, +n);
    nets.set(w.slot, { slot: w.slot, id: w.id, side, x, y, out: inner ? y + GAP / 2 : y });
  }
  // Rows for the parts' pins sit a quarter of a step away from the board's, and the ones round
  // the bottom between those, so no two lines ever run along each other.
  const base = b.draw.top + GAP / 4, floor = Math.max(h, miniBoard(b).bh - 20) + 12, first = Math.ceil((floor - base) / GAP * 3);
  const under = []; for (let i = first; under.length < nets.size; i++) if (i % 3) under.push(base + i * GAP / 3);
  const has = side => new Set(at[side].flatMap(p => p.pins.map(w => w.slot)));
  const used = { left: has('left'), right: has('right') };
  const round = [...nets.values()].filter(n => used[n.side === 'left' ? 'right' : 'left'].has(n.slot)).map(n => n.slot);
  const start = side => Math.round((h / 2 - sum(at[side], tall) * GAP / 2 - base) / GAP);
  const state = {
    round, parts: at,
    pins: new Map(parts.map(p => [p, p.pins])),
    lanes: Object.fromEntries(SIDES.map(side => [side, [...nets.keys()].filter(s => used[side].has(s) || (nets.get(s).side === side && round.includes(s)))])),
  };
  const signal = p => { const w = p.pins.find(w => w.id === p.g) ?? p.pins[0], n = nets.get(w.slot); return n.out; };
  for (const side of SIDES) { at[side].sort((x, y) => signal(x) - signal(y)); state.lanes[side].sort((x, y) => nets.get(y).out - nets.get(x).out); }
  // The rows each part's pins are on.
  const place = side => { let row = start(side); return at[side].map(p => { const top = row + 1, pins = state.pins.get(p), y = i => base + (top + i) * GAP; row += tall(p); return { p, side, top: base + (top - .5) * GAP - 4, h: rowsOf(p) * GAP + 8, y, pins: pins.map((w, i) => ({ ...w, y: y(rowOf(p, w, i)), ...(w.to === 'VCC' && p.also ? { far: y(LEFT.indexOf('VCC') + 1) } : {}) })) }; }); };
  // Each upright line, with the rows that reach it from the board's side and from the parts.
  const trunks = (side, placed) => {
    const all = new Map(state.lanes[side].map(slot => { const n = nets.get(slot), u = state.round.indexOf(slot); return [slot, { slot, inn: [...(n.side === side ? [n.out] : []), ...(u < 0 ? [] : [under[u]])], outs: [] }]; }));
    for (const { pins } of placed) for (const w of pins) all.get(w.slot).outs.push(w.y);
    return [...all.values()].map(t => ({ ...t, lo: Math.min(...t.inn, ...t.outs), hi: Math.max(...t.inn, ...t.outs) }));
  };
  const within = (ys, t) => { let n = 0; for (const y of ys) if (y > t.lo && y < t.hi) n++; return n; };
  const crossings = side => { const t = trunks(side, place(side)); let n = 0; for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) n += within(t[i].outs, t[j]) + within(t[j].inn, t[i]); return n; };
  // Swaps and moves things in each list for as long as that helps.
  const lists = [...SIDES.flatMap(side => [[state.lanes, side, [side]], [at, side, [side]], ...at[side].filter(p => !p.also).map(p => [null, p, [side]])]), [state, 'round', SIDES]];
  const get = (o, k) => o ? o[k] : state.pins.get(k), set = (o, k, v) => { if (o) o[k] = v; else state.pins.set(k, v); };
  for (let better = true, go = 0; better && go < 12; go++) {
    better = false;
    for (const [o, k, sides] of lists) {
      let best = sum(sides, crossings);
      for (let i = 0; i < get(o, k).length; i++) for (let j = 0; j < get(o, k).length; j++) if (i !== j) {
        const was = get(o, k), now = [...was];
        now.splice(j, 0, ...now.splice(i, 1));
        set(o, k, now);
        const n = sum(sides, crossings);
        if (n < best) { best = n; better = true; } else set(o, k, was);
      }
    }
  }
  const out = {};
  for (const side of SIDES) {
    const placed = place(side), lanes = trunks(side, placed).map((t, i) => ({ ...t, u: FIRST + i * LANE })), end = FIRST + lanes.length * LANE, inline = at[side].some(p => PARTS[p.k].inline);
    out[side] = { placed, lanes, label: end, box: end + LABEL + (inline ? 50 : 0), crossings: crossings(side) };
  }
  return { nets, h, ...out };
}

// With only, the key of one wire, that wire is drawn alone and the other parts
// fade back. tight then leaves out the side of the board it doesn't use, for small screens.
export function allSvg(b, parts, ticks = new Set(), only = null, tight = false) {
  const L = layout(b, parts), { nets } = L, w = b.draw.w, shown = id => b.pins[id].power ? id : b.pins[id].label ?? `IO${id}`;
  const X = (side, u) => side === 'right' ? w + u : -u, flip = { start: 'end', end: 'start', middle: 'middle' };
  const text = (side, u, y, t, c, anchor) => `<text class="${c}" x="${X(side, u)}" y="${y}" style="text-anchor:${side === 'right' ? anchor : flip[anchor]}">${esc(t)}</text>`;
  const rect = (side, u, y, wide, h, more) => `<rect x="${side === 'right' ? w + u : -u - wide}" y="${y}" width="${wide}" height="${h}" ${more}/>`;
  let n = 0;
  const kind = new Map([...nets.values()].map(({ slot, id }) => [slot, id === 'GND' ? 'gnd' : id === '3V3' ? 'pow' : DOTTED.has(id) ? 'five' : `sig${n++ % 6 + 1}`]));
  // From its upright line to the part's pin, over the top to one on the far edge.
  const reach = e => `H${e.far ? `${X(e.side, L[e.side].box + BOX + 14)}V${e.far}H${X(e.side, L[e.side].box + BOX - 10)}` : X(e.side, L[e.side].box + 10)}`;
  const done = (p, wire) => ticks.has(tickKey(p, wire));
  const lines = [...nets.values()].map(net => {
    const c = kind.get(net.slot), at = SIDES.map(side => [side, L[side].lanes.find(t => t.slot === net.slot)]).filter(([, t]) => t), ends = at.flatMap(([side]) => L[side].placed.flatMap(({ p, pins }) => pins.filter(x => x.slot === net.slot).map(x => ({ side, p, ...x }))));
    const own = at.find(([side]) => side === net.side)[1], out = net.side === 'right' ? 1 : -1, trunk = [`M${net.x} ${net.y}${net.out === net.y ? '' : `L${net.x + out * GAP / 2} ${net.out}`}H${X(net.side, own.u)}`];
    for (const [side, t] of at) trunk.push(`M${X(side, t.u)} ${t.lo}V${t.hi}`);
    if (at.length > 1) trunk.push(`M${X('left', at[0][1].u)} ${own.inn[1]}H${X('right', at[1][1].u)}`);
    if (only) {
      const e = ends.find(e => tickKey(e.p, e) === only);
      if (!e) return '';
      // Just this wire's own way there, without the lines to other parts on the same pin.
      const lane = L[e.side].lanes.find(t => t.slot === net.slot), way = `${trunk[0]}${e.side === net.side ? '' : `V${own.inn[1]}H${X(e.side, lane.u)}`}V${e.y}${reach(e)}`;
      return `<g class="${c}" data-only="${esc(only)}" data-side="${e.side}"><path d="${way}"/><circle cx="${net.x}" cy="${net.y}" r="8"/>${text(net.side, 5, net.out - 6, shown(net.id), 'pn', 'start')}${text(e.side, L[e.side].label, e.y - 6, shown(e.id), 'net', 'start')}</g>`;
    }
    const branch = ends.map(e => `M${X(e.side, L[e.side].lanes.find(t => t.slot === net.slot).u)} ${e.y}${reach(e)}`);
    const joints = at.flatMap(([side, t]) => [...t.inn, ...t.outs].filter(y => y > t.lo && y < t.hi).map(y => `<circle class="joint" cx="${X(side, t.u)}" cy="${y}" r="5.5"/>`)).join('');
    const all = ends.every(e => done(e.p, e));
    return `<path class="edge" d="${[...trunk, ...branch].join('')}"/><g class="${c}${all ? ' done' : ''}" data-net="${net.slot}"><path d="${trunk.join('')}"/><circle cx="${net.x}" cy="${net.y}" r="8"/>${joints}${text(net.side, 5, net.out - 6, shown(net.id), 'pn', 'start')}</g>${ends.map((e, i) => `<g class="${c}${done(e.p, e) ? ' done' : ''}" data-to="${esc(tickKey(e.p, e))}"><path d="${branch[i]}"/>${text(e.side, L[e.side].label, e.y - 6, shown(e.id), 'net', 'start')}</g>`).join('')}`;
  }).join('');
  const boxes = SIDES.flatMap(side => L[side].placed.map(at => {
    const svg = box(side, at);
    return only && ![...at.p.pins, ...at.p.also ?? []].some(x => tickKey(at.p, x) === only) ? `<g class="aside">${svg}</g>` : svg;
  })).join('');
  function box(side, { p, top, h, y: row, pins }) {
    const u = L[side].box, [pcb, art] = LOOK[p.k], { inline, divider } = PARTS[p.k], mid = top + h / 2, name = pcb ? 'on' : 'off', hole = (c, v, y, t, anchor) => `<circle class="hole ${c}" cx="${X(side, v)}" cy="${y}" r="5"/>${text(side, v + (anchor === 'start' ? 9 : -9), y + 4.5, t, name, anchor)}`;
    const artU = u + BOX - (divider ? 66 : 72), artX = side === 'right' ? w + artU : -artU - 64;
    let more = '';
    if (inline) { const y = pins.find(x => x.id === p.g).y; more += `${rect(side, u - 46, y - 7, 38, 14, 'class="res" rx="4"')}${text(side, u - 27, y - 12, inline, 'rt', 'middle')}`; }
    if (divider) {
      // The resistor joins the ground wire to the signal wire.
      const a = pins.find(x => x.id === 'GND').y, z = pins.find(x => x.id === p.g).y, m = (a + z) / 2, jx = X(side, u + 74);
      more += `${line(`M${X(side, u + 66)} ${a}H${jx}V${z}H${X(side, u + 58)}`, '#8a8f94', 2)}<rect class="res" x="${jx - 5}" y="${m - 15}" width="10" height="30" rx="3"/>`;
    }
    // Every pin, used or not, then a motor and its own supply on the module's far edge.
    if (p.also) {
      const far = u + BOX, y = i => row(i + 1), kinds = ['vm', 'gnd', 'mot', 'mot'], at = [0, 2, 3, 4], motor = (y(3) + y(4)) / 2;
      const pin = (t, i, edge) => { const w = edge === 'far' ? p.also[at.indexOf(i)] ?? (t === 'VCC' && pins.find(x => x.to === t)) : pins.find(x => x.to === t); return hole(!w ? 'free' : w.slot ? kind.get(w.slot) : kinds[at.indexOf(i)], edge === 'far' ? far - 10 : u + 10, y(i), t, edge === 'far' ? 'end' : 'start'); };
      const wire = i => `M${X(side, far - 10)} ${y(at[i])}H${X(side, far + 60)}`;
      return `${rect(side, u, top + GAP, BOX, h - GAP, `rx="5" fill="${pcb}"`)}${rect(side, u + 64, y(2) - 6, 28, GAP * 3 + 12, 'rx="2" fill="#17181a"')}${text(side, u + BOX / 2, top - 7, p.name, 'name', 'middle')}
<g class="lines">${only ? '' : `<path class="edge" d="${wire(0)}"/>`}${p.also.map((x, i) => only && tickKey(p, x) !== only ? '' : `<g class="${kinds[i]}${done(p, x) ? ' done' : ''}"><path d="${wire(i)}"/></g>`).join('')}</g>${rect(side, far + 46, y(0) - 14, 106, GAP * 2 + 22, 'class="thing" rx="5"')}${text(side, far + 99, y(1) - 4, 'Motor supply', 'net', 'middle')}${text(side, far + 99, y(1) + 13, '4.5–13.5 V', 'net', 'middle')}${text(side, far + 40, y(0) - 5, '+', 'net', 'end')}${text(side, far + 40, y(2) - 5, '−', 'net', 'end')}<circle class="thing" cx="${X(side, far + 76)}" cy="${motor}" r="24"/>${text(side, far + 76, motor + 5, 'Motor', 'net', 'middle')}${LEFT.map((t, i) => pin(t, i, 'far')).join('')}${RIGHT.map((t, i) => pin(t, i, 'near')).join('')}`;
    }
    return `${rect(side, u, top, BOX, h, pcb ? `rx="5" fill="${pcb}"` : 'class="bare" rx="5"')}<g transform="translate(${artX} ${mid - 32})">${art}</g>${text(side, u + BOX / 2, top - 7, p.name, 'name', 'middle')}${more}${pins.map(x => hole(kind.get(x.slot), u + 10, x.y, x.to, 'start')).join('')}`;
  }
  const extent = side => L[side].placed.length ? L[side].box + BOX + 8 + (L[side].placed.some(x => x.p.also) ? 150 : 0) : L[side].lanes.length ? L[side].lanes.at(-1).u + 8 : 8;
  const flat = SIDES.flatMap(side => [...L[side].placed.flatMap(x => [x.top - 26, x.top + x.h + 6]), ...L[side].lanes.map(t => t.hi + 8)]);
  const mini = miniBoard(b), y0 = Math.min(-20, ...flat), y1 = Math.max(mini.bh - 18, ...flat), end = tight && only && SIDES.find(side => L[side].placed.some(({ p }) => [...p.pins, ...p.also ?? []].some(x => tickKey(p, x) === only)));
  // Room on the unused side for a wire that starts there.
  const room = side => !end || side === end ? extent(side) : (L[side].lanes.at(-1)?.u ?? 0) + 8;
  const x0 = -room('left'), wide = w + room('right') - x0;
  const says = `${parts.length} parts wired to the ${b.name}. ${parts.map(p => `${p.name}: ${p.pins.map(x => `${shown(x.id)} to ${x.to}`).join(', ')}${p.also ? `, ${p.also.map(x => `${x.id} to ${x.to}`).join(', ')}` : ''}.`).join(' ')}`;
  return `<svg class="diagram all" viewBox="${x0} ${y0} ${wide} ${y1 - y0}" style="--wide:${Math.round(wide * 1.25)}px;--least:${Math.round(wide * .8)}px;--ratio:${(wide / (y1 - y0)).toFixed(3)}" role="img" aria-label="${esc(says)}">${mini.svg}<g class="lines">${lines}</g>${boxes}</svg>`;
}
