import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS } from '../src/boards.js';
import { diagramSvg } from '../src/diagram.js';
import { PARTS } from '../src/parts.js';
import { addPart } from '../src/pick.js';
import { quoteHref, quoteText } from '../src/quote.js';
import { fromHash } from '../src/share.js';
import { blank, wires } from '../src/sim.js';
import { tickKey } from '../src/ticks.js';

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
