import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS } from '../src/boards.js';
import { clash, diagramSvg, fullSvg, moduleSvg } from '../src/diagram.js';
import { PARTS } from '../src/parts.js';
import { addPart } from '../src/pick.js';
import { quoteHref, quoteText } from '../src/quote.js';
import { fromHash } from '../src/share.js';
import { blank, wires } from '../src/sim.js';
import { prune, tickKey } from '../src/ticks.js';

// The straight pieces of each wire, as drawn.
const pieces = d => {
  let x, y; const out = [];
  for (const [, c, n] of d.matchAll(/([MLHV])([^MLHV]*)/g)) {
    const v = n.trim().split(/\s+/).map(Number), nx = c === 'V' ? x : v[0], ny = c === 'V' ? v[0] : c === 'H' ? y : v[1];
    if (c !== 'M') out.push([x, y, nx, ny]);
    [x, y] = [nx, ny];
  }
  return out;
};
const meet = ([a, b, c, d], [e, f, g, h]) => Math.max(Math.min(a, c), Math.min(e, g)) <= Math.min(Math.max(a, c), Math.max(e, g)) && Math.max(Math.min(b, d), Math.min(f, h)) <= Math.min(Math.max(b, d), Math.max(f, h));

test('every part has a drawing on every board, with each wire in it and none crossing', () => {
  for (const b of Object.values(BOARDS)) for (const k of Object.keys(PARTS)) {
    const { s } = addPart(blank(b.id), k);
    if (!s) continue;
    const part = wires(s)[0], svg = diagramSvg(b, part), say = `${b.id} ${k}`;
    assert.doesNotMatch(svg, /undefined|NaN/, say);
    assert.doesNotMatch(svg, /tabindex|data-tap/, say);
    const lines = [...svg.matchAll(/class="edge" d="([^"]+)"/g)].map(m => pieces(m[1]));
    assert.equal(lines.length, part.pins.length, say);
    // A second wire from the same pin joins the first one, and is the only kind that may touch.
    const joins = new Set(part.pins.map(p => p.slot)).size < part.pins.length;
    let touching = 0;
    lines.forEach((l, i) => lines.slice(i + 1).forEach((o, j) => { const hit = l.some(p => o.some(q => meet(p, q))); if (hit && joins && !j && o.length === 2) touching++; else assert.ok(!hit, `${say}: wires touch`); }));
    assert.equal(touching, joins ? 1 : 0, say);
    for (const p of part.pins) assert.ok(svg.includes(`>${p.to.replace(/&/g, '&amp;')}</text>`), `${say} ${p.to}`);
  }
});

test('the motor driver’s drawing has every pin in its real place, with the board’s own pins on it', () => {
  for (const b of Object.values(BOARDS)) {
    const part = wires(addPart(blank(b.id), 'tb6612').s)[0], svg = moduleSvg(b, part);
    assert.doesNotMatch(svg, /undefined|NaN/, b.id);
    const pads = t => [...t.matchAll(/class="pad" cx="(\d+)" cy="\d+" r="6"\/><text[^>]*>([^<]+)</g)], edge = (pins, x) => pins.filter(m => m[1] === x).map(m => m[2]);
    // From the pads in SparkFun's board file, Motor_Driver-Dual_TB6612FNG v11.
    const power = ['VM', 'VCC', 'GND', 'A01', 'A02', 'B02', 'B01', 'GND'], signals = ['PWMA', 'AIN2', 'AIN1', 'STBY', 'BIN1', 'BIN2', 'PWMB', 'GND'];
    // Label side: signals on the left. Chip side: the other way round.
    assert.deepEqual([edge(pads(svg), '114'), edge(pads(svg), '264')], [signals, power]);
    const flip = pads(moduleSvg(b, part, new Set(), true));
    assert.deepEqual([edge(flip, '176'), edge(flip, '326')], [power, signals]);
    assert.equal(svg.match(/class="tag"/g).length, part.pins.length, b.id);
    for (const p of part.pins) assert.ok(svg.includes(`>${b.pins[p.id].power ? p.id : b.pins[p.id].label ?? `IO${p.id}`}</text>`), `${b.id} ${p.to}`);
  }
});

test('the full diagram joins every pin to the right place, and no two wires look like one', () => {
  for (const b of Object.values(BOARDS)) for (const chip of [false, true]) {
    const part = wires(addPart(blank(b.id), 'tb6612').s)[0], svg = fullSvg(b, part, new Set(), chip), say = `${b.id} ${chip ? 'chip' : 'label'}`;
    assert.doesNotMatch(svg, /undefined|NaN|tabindex|data-tap/, say);
    const [dx, dy] = svg.match(/<g transform="translate\(([-\d.]+) ([-\d.]+)\)">/).slice(1).map(Number);
    const pads = [...svg.matchAll(/class="pad" cx="(\d+)" cy="(\d+)" r="6"\/><text[^>]*>([^<]+)</g)].map(m => ({ x: +m[1] + dx, y: +m[2] + dy, to: m[3] }));
    assert.equal(pads.length, 16, say);
    const paths = [...svg.matchAll(/class="edge" d="M([^"]+)"/g)].map(m => m[1].split('L').map(p => p.split(' ').map(Number)));
    assert.equal(paths.length, part.pins.length, say);
    paths.forEach((p, i) => {
      const [x, y] = p.at(-1), hit = pads.find(q => Math.hypot(q.x - x, q.y - y) < 7);
      assert.equal(hit?.to, part.pins[i].to, `${say} ${part.pins[i].to}`);
      paths.slice(i + 1).forEach((q, j) => { if (part.pins[i].slot !== part.pins[i + 1 + j].slot) assert.ok(clash(p, q) < 50, `${say}: ${part.pins[i].to} runs along ${part.pins[i + 1 + j].to}`); });
    });
  }
  const relay = wires(addPart(blank('esp32-c3-supermini'), 'relay').s)[0], b = BOARDS['esp32-c3-supermini'];
  assert.equal(fullSvg(b, relay), diagramSvg(b, relay));
});

test('the motor and its supply can be ticked off too', () => {
  const b = BOARDS['esp32-c3-supermini'], part = wires(addPart(blank(b.id), 'tb6612').s)[0];
  assert.deepEqual(part.also.map(w => w.to), ['VM', 'GND', 'A01', 'A02']);
  const ticks = new Set([...part.pins, ...part.also].map(w => tickKey(part, w)));
  assert.equal(ticks.size, 10);
  assert.deepEqual(prune(ticks, [part]), ticks);
  assert.equal(moduleSvg(b, part, ticks).match(/ done"/g).length, 10);
});

test('a ticked wire fades in the drawing', () => {
  const part = wires(addPart(blank('esp32-c3-supermini'), 'relay').s)[0];
  assert.equal(diagramSvg(BOARDS['esp32-c3-supermini'], part).match(/ done"/g), null);
  assert.equal(diagramSvg(BOARDS['esp32-c3-supermini'], part, new Set([tickKey(part, part.pins[0])])).match(/ done"/g).length, 1);
});

test('the quote message has the board, every part and a link that opens the setup', () => {
  for (const b of Object.values(BOARDS)) for (const k of Object.keys(PARTS)) {
    const { s } = addPart(blank(b.id), k);
    if (!s) continue;
    const text = quoteText(s);
    assert.ok(text.includes(`Board: ${b.name}`) && text.includes(`- ${PARTS[k].name} (`), `${b.id} ${k}`);
    const link = new URL(text.match(/My setup: (\S+)/)[1]);
    assert.deepEqual(fromHash(link.hash, b.id), s, `${b.id} ${k}`);
  }
  const { s } = addPart(blank('esp32-c3-supermini'), 'led'), g = Object.keys(s.cfg).find(x => s.cfg[x].part);
  s.cfg[g].label = 'Tea & cake #1';
  const url = new URL(quoteHref(s));
  assert.equal(url.origin + url.pathname, 'https://wa.me/27826103353');
  assert.equal(url.searchParams.get('text'), quoteText(s));
});
