import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS } from '../src/boards.js';
import { addPart, moveSetup } from '../src/pick.js';
import { STEP, steps } from '../src/setup.js';
import { active, blank, initial, level, link, linkLines, linkOf, press, react, reset, restore, sketch, tidy } from '../src/sim.js';
import { fromHash, toHash } from '../src/share.js';
import { esphome } from '../src/esphome.js';
import { quoteText } from '../src/quote.js';

const ids = Object.keys(BOARDS), TOGGLE = { toggle: true };
// Two parts, the first controlling the second.
const pair = (id, from, to, how) => { const a = addPart(blank(id), from), z = addPart(a.s, to); return { s: link(z.s, z.at, a.at, how), by: +a.at, g: +z.at }; };
const text = (s, g) => level(s, String(g)).text;
const tap = (s, by) => press(press(s, by, true), by, false);

test('each press of a button switches a relay', () => ids.forEach(id => {
  const { s, by, g } = pair(id, 'button', 'relay', TOGGLE);
  assert.equal(text(s, g), 'Off', id);
  assert.equal(text(press(s, by, true), g), 'On', 'at the press, not when it’s let go');
  assert.equal(text(tap(s, by), g), 'On', id);
  assert.equal(text(tap(tap(s, by), by), g), 'Off', id);
  assert.equal(text(reset(tap(s, by)), g), 'Off', 'a reset starts again');
}));

test('an output can follow a sensor, and stay on afterwards', () => {
  const { s, by, g } = pair('esp32-c3-supermini', 'pir', 'led', {}), on = press(s, by, true);
  assert.deepEqual([s, on, press(on, by, false)].map(x => text(x, g)), ['Off', 'On', 'Off']);
  const slow = link(s, g, by, { stay: 30 }), after = press(press(slow, by, true), by, false);
  assert.equal(text(after, g), 'On');
  assert.equal(after.on[g], true, 'waiting to go off');
  assert.equal(text({ ...after, on: {} }, g), 'Off');
});

test('a relay that switches on when its pin is low works the same way', () => {
  const { s, by, g } = pair('esp32-c3-supermini', 'button', 'relay', TOGGLE), low = { ...s, cfg: { ...s.cfg, [g]: { ...s.cfg[g], value: 1 } } };
  assert.deepEqual([level(low, String(g)).v, level(tap(low, by), String(g)).v], [1, 0]);
  assert.match(sketch(low), new RegExp(`digitalWrite\\(${g}, HIGH\\);  // the relay off`));
  assert.match(sketch(low), /on \? LOW : HIGH/);
  assert.match(esphome(low), new RegExp(`number: GPIO${g}\n +inverted: true`));
});

test('the BOOT button can switch the onboard LED', () => {
  const s = tidy({ ...initial('esp32-c3-supermini', 'led'), cfg: { 8: { mode: 'output', value: 1, by: 9, toggle: true }, 9: { mode: 'input', pull: 'up', ext: 'open' } } });
  const held = react(s, { ...s, boot: true });
  assert.equal(active(held, 9), true);
  assert.equal(text(held, 8), 'On');
});

test('links survive saving, sharing and moving to any board', () => {
  for (const how of [TOGGLE, {}, { stay: 60 }]) for (const from of ids) {
    const { s, g } = pair(from, 'button', 'relay', how), plain = ({ on, ...x }) => x;
    assert.deepEqual(restore(s, from), plain(s));
    assert.deepEqual(fromHash(toHash(s), from), plain(s));
    for (const to of ids) {
      const { s: m } = moveSetup(s, to), [[at]] = Object.entries(m.cfg).filter(([, c]) => c.part === 'relay');
      assert.equal(m.cfg[linkOf(m, at)?.by]?.part, 'button', `${from} to ${to}`);
      assert.deepEqual({ ...linkOf(m, at), by: 0 }, { ...linkOf(s, g), by: 0 });
    }
  }
});

test('an onboard LED keeps its link on a board with another kind', () => {
  const s = tidy({ ...blank('esp32-c3-supermini'), cfg: { 8: { mode: 'output', value: 1, by: 3, toggle: true }, 3: { mode: 'input', pull: 'up', ext: 'open', part: 'button' } } });
  for (const id of ids) {
    const { s: m } = moveSetup(s, id), [g, c] = Object.entries(m.cfg).find(([, c]) => c.by !== undefined);
    assert.ok(['Off', 'LED off'].includes(text(m, g)), `${id} starts off`);
    assert.notEqual(c.color, 'off');
    assert.ok(linkOf(m, g), id);
  }
});

test('a link is dropped when its input goes, and odd ones never get in', () => {
  const { s, by, g } = pair('esp32-c3-supermini', 'button', 'relay', TOGGLE), { [by]: _, ...rest } = s.cfg;
  assert.deepEqual(tidy({ ...s, cfg: rest }).cfg, { [g]: { mode: 'output', value: 0, part: 'relay' } });
  for (const bad of ['c99t', 'c3t', 'cx', 'c10s7', 'c10t9', 'c-1']) {
    const c = fromHash(`#pins=3.output.0.${bad}_10.input.up.open`, 'esp32-c3-supermini').cfg[3];
    assert.deepEqual(c, bad === 'c10s7' ? { mode: 'output', value: 0, by: 10 } : { mode: 'output', value: 0 }, bad);
  }
  const dht = { ...s.cfg[by], part: 'dht22' };
  assert.equal(linkOf({ ...s, cfg: { ...s.cfg, [by]: dht } }, g), null, 'a DHT22 isn’t a switch');
});

test('links are in the sketch, the firmware’s steps, ESPHome and the quote message', () => {
  const { s, by, g } = pair('esp32-c3-supermini', 'button', 'relay', TOGGLE);
  assert.match(sketch(s), new RegExp(`if \\(active${by}\\) turn${g}\\(!on${g}\\)`));
  const all = steps(s), at = all.findIndex(x => x[0] === STEP.control);
  assert.deepEqual(all[at], [STEP.control, by, 1, 0, 0]);
  assert.deepEqual(all[at + 1], [STEP.link, all.findIndex(x => x[0] === STEP.output), 1, 0, at]);
  assert.match(esphome(s), new RegExp(`on_press:\n +- switch.toggle: pin${g}`));
  assert.deepEqual(linkLines(s), [`The relay on GPIO${g}: each press of the button on GPIO${by} switches it on or off`]);
  assert.ok(quoteText(s).includes(linkLines(s)[0]));
  assert.match(esphome(pair('esp32-c3-supermini', 'pir', 'relay', { stay: 30 }).s), /script\.stop[^]*script\.execute/);
});
