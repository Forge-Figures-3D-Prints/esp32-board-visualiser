import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS } from '../src/boards.js';
import { allSvg, layout } from '../src/diagram-all.js';
import { fullSvg } from '../src/diagram.js';
import { PARTS } from '../src/parts.js';
import { addPart } from '../src/pick.js';
import { blank, wires } from '../src/sim.js';
import { tickKey } from '../src/ticks.js';

// Adds each part that still fits.
const fill = (id, keys) => keys.reduce((s, k) => addPart(s, k).s ?? s, blank(id));
const keys = Object.keys(PARTS), setups = [['relay', 'soil'], ['led', 'button', 'oled', 'bme280'], ['tb6612', 'button', 'ldr'], ['servo', 'pir', 'dht22', 'relay', 'led'], keys, [...keys].reverse(), keys.flatMap(k => [k, k, k, k])];

// Every straight piece of a path.
const pieces = d => {
  let x, y; const out = [];
  for (const [, c, n] of d.matchAll(/([MLHV])([^MLHV]*)/g)) {
    const v = n.trim().split(/\s+/).map(Number), nx = c === 'V' ? x : v[0], ny = c === 'V' ? v[0] : c === 'H' ? y : v[1];
    if (c !== 'M') out.push([x, y, nx, ny]);
    [x, y] = [nx, ny];
  }
  return out;
};
const close = (a, b) => Math.abs(a - b) < .01;
const near = (a, b) => Math.abs(a - b) < .01;

test('one diagram has every part, with each wire going from its own board pin to its own part pin', () => {
  for (const b of Object.values(BOARDS)) for (const list of setups) {
    const parts = wires(fill(b.id, list)), say = `${b.id} ${parts.map(p => p.name)}`;
    if (!parts.length) continue;
    const svg = allSvg(b, parts), L = layout(b, parts), all = [...L.left.placed, ...L.right.placed];
    assert.doesNotMatch(svg, /undefined|NaN|Infinity|tabindex|data-tap/, say);
    assert.equal(all.length, parts.length, say);
    // Chip side up, the motor driver's signal pins are on its right, facing the board.
    assert.ok(!L.right.placed.some(x => x.p.also), say);
    for (const p of parts) {
      assert.ok(svg.includes(`>${p.name}</text>`), `${say}: ${p.name}`);
      const { pins, side } = all.find(x => x.p === p), wide = L[side].box + 10, end = side === 'right' ? b.draw.w + wide : -wide;
      assert.equal(pins.length, p.pins.length);
      for (const w of pins) {
        // Follows the line from the board's pin and checks it gets to the part.
        const net = L.nets.get(w.slot), trunk = svg.match(new RegExp(`data-net="${w.slot}"><path d="([^"]+)"`))[1], branch = svg.split(`data-to="${tickKey(p, w).replace(/&/g, '&amp;').replace(/>/g, '&gt;')}"><path d="`)[1].split('"')[0];
        const lines = [...pieces(trunk), ...pieces(branch)], on = (x, y, [a, c, e, f]) => x >= Math.min(a, e) - .01 && x <= Math.max(a, e) + .01 && y >= Math.min(c, f) - .01 && y <= Math.max(c, f) + .01 && (near(a, e) || near(c, f) || near(x, a) || near(x, e));
        const seen = new Set(), todo = [[net.x, net.y]];
        let there = false;
        while (todo.length) {
          const [x, y] = todo.pop();
          if (near(x, w.far ? end - 132 : end) && near(y, w.far ?? w.y)) there = true;
          lines.forEach((l, i) => { if (!seen.has(i) && on(x, y, l)) { seen.add(i); todo.push([l[0], l[1]], [l[2], l[3]], ...lines.flatMap(m => [[m[0], m[1]], [m[2], m[3]]]).filter(([u, v]) => on(u, v, l))); } });
        }
        assert.ok(there, `${say}: ${p.name} ${w.to}`);
      }
    }
  }
});

test('the motor driver has all 16 pins in their real places, chip side up, each wire on its own', () => {
  for (const b of Object.values(BOARDS)) for (const list of setups.filter(l => l.includes('tb6612'))) {
    const parts = wires(fill(b.id, list)), p = parts.find(x => x.also);
    if (!p) continue;
    const svg = allSvg(b, parts), at = layout(b, parts).left, far = -(at.box + 142), near = -(at.box + 10), top = at.placed.find(x => x.p === p).y(1);
    const holes = [...svg.matchAll(/<circle class="hole (\S+)" cx="([-\d.]+)" cy="([-\d.]+)" r="5"\/><text[^>]*>([^<]+)</g)].map(m => ({ c: m[1], x: +m[2], y: +m[3], to: m[4] }));
    const edge = x => holes.filter(h => h.x === x && h.y > top - 1 && h.y < top + 25.4 * 7 + 1).sort((a, c) => a.y - c.y);
    assert.deepEqual(edge(far).map(h => h.to), ['VM', 'VCC', 'GND', 'A01', 'A02', 'B02', 'B01', 'GND'], b.id);
    assert.deepEqual(edge(near).map(h => h.to), ['PWMA', 'AIN2', 'AIN1', 'STBY', 'BIN1', 'BIN2', 'PWMB', 'GND'], b.id);
    assert.equal([...edge(far), ...edge(near)].filter(h => h.c === 'free').length, 6, b.id);
    for (const w of p.pins) {
      const d = svg.split(`data-to="${tickKey(p, w).replace(/&/g, '&amp;').replace(/>/g, '&gt;')}"><path d="`)[1].split('"')[0], [, , x, y] = pieces(d).at(-1);
      assert.equal(holes.find(h => close(h.x, x) && close(h.y, y))?.to, w.to, `${b.id} ${w.to}`);
    }
  }
});

test('one wire at a time: just that wire, from its board pin to its part pin, in every drawing', () => {
  for (const b of Object.values(BOARDS)) for (const list of setups.slice(0, 5)) {
    const parts = wires(fill(b.id, list));
    if (!parts.length) continue;
    const L = layout(b, parts), all = [...L.left.placed, ...L.right.placed];
    for (const p of parts) for (const w of [...p.pins, ...p.also ?? []]) {
      const key = tickKey(p, w), say = `${b.id} ${key}`, svg = allSvg(b, parts, new Set(), key), tight = allSvg(b, parts, new Set(), key, true), alone = fullSvg(b, p, new Set(), key);
      for (const s of [svg, tight, alone]) assert.doesNotMatch(s, /undefined|NaN/, say);
      assert.equal((svg.match(/class="aside"/g) ?? []).length, parts.length - 1, say);
      assert.equal(svg.match(/data-only="|<g class="(vm|gnd|mot)"><path/g)?.length, 1, say);
      assert.doesNotMatch(svg, /data-net|data-to|class="edge"/, say);
      const at = all.find(x => x.p === p).pins.find(x => tickKey(p, x) === key), d = svg.match(/data-only="[^"]+" data-side="\w+"><path d="([^"]+)"/)?.[1];
      assert.equal(!!d, !!at, say);
      if (!at) continue;
      const steps = pieces(d), net = L.nets.get(w.slot), side = all.find(x => x.p === p).side, out = L[side].box + (at.far ? 142 : 10);
      assert.ok(close(steps[0][0], net.x) && close(steps[0][1], net.y), say);
      assert.ok(close(steps.at(-1)[2], side === 'right' ? b.draw.w + out : -out) && close(steps.at(-1)[3], at.far ?? at.y), say);
    }
  }
});

test('no two pins’ lines run along each other, and parts don’t overlap', () => {
  let most = 0;
  for (const b of Object.values(BOARDS)) for (const list of setups) {
    const parts = wires(fill(b.id, list)), say = `${b.id} ${parts.map(p => p.name)}`;
    if (!parts.length) continue;
    const svg = allSvg(b, parts), nets = [...svg.matchAll(/class="edge" d="([^"]+)"/g)].map(m => pieces(m[1]));
    nets.forEach((n, i) => nets.slice(i + 1).forEach(o => {
      for (const p of n) for (const q of o) for (const [k, f] of [[0, 1], [1, 0]]) if (near(p[k], p[k + 2]) && near(q[k], q[k + 2]) && Math.abs(p[k] - q[k]) < 6) {
        const lo = Math.max(Math.min(p[f], p[f + 2]), Math.min(q[f], q[f + 2])), hi = Math.min(Math.max(p[f], p[f + 2]), Math.max(q[f], q[f + 2]));
        assert.ok(hi <= lo, `${say}: two lines look like one`);
      }
    }));
    const L = layout(b, parts);
    for (const side of ['left', 'right']) { L[side].placed.slice(1).forEach((x, i) => assert.ok(x.top - 24 > L[side].placed[i].top + L[side].placed[i].h, say)); most = Math.max(most, L[side].crossings); }
  }
  assert.ok(most < 200, `${most}`);
});

test('a ticked wire fades in the diagram of everything, and the shared line with the last of them', () => {
  const b = BOARDS['esp32-c3-supermini'], parts = wires(fill(b.id, ['led', 'button'])), ticks = new Set([tickKey(parts[0], parts[0].pins[0])]);
  assert.equal(allSvg(b, parts).match(/ done"/g), null);
  assert.equal(allSvg(b, parts, ticks).match(/ done"/g).length, 2);
  const tb = wires(fill(b.id, ['tb6612', 'button']));
  for (const p of tb) for (const w of [...p.pins, ...p.also ?? []]) ticks.add(tickKey(p, w));
  assert.doesNotMatch(allSvg(b, tb, ticks), /class="(gnd|pow|sig\d|vm|mot)"/);
});
