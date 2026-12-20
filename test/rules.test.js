import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS } from '../src/boards.js';
import { addPart, moveSetup } from '../src/pick.js';
import { READINGS, READS, amount, cleanRule, editRule, fromRaw, newRule, partOf, toRaw } from '../src/readings.js';
import { STEP, steps } from '../src/setup.js';
import { blank, level, link, linkText, press, reading, reset, restore, ruleOf, sense, sketch, tidy, usualRule } from '../src/sim.js';
import { fromHash, isShared, toHash } from '../src/share.js';
import { esphome } from '../src/esphome.js';

const ids = Object.keys(BOARDS), ID = 'esp32-c3-supermini';
const pair = (id, from, to, rule) => {
  const a = addPart(blank(id), from), z = a.s ? addPart(a.s, to) : {};
  return z.s ? { s: tidy(link(z.s, z.at, a.at, { rule: rule ?? usualRule(z.s, a.at, from === 'pot' || from === 'soil' || from === 'ldr' ? 'analog' : from) })), by: +a.at, g: +z.at } : null;
};
const text = (s, g) => level(s, String(g)).text;
const plain = ({ on, now, ...x }) => x;

test('a relay follows the temperature, and stays as it is between the two levels', () => {
  const { s, by, g } = pair(ID, 'dht22', 'relay'), t = (x, v) => sense(x, by, 'dht22-temp', v);
  assert.deepEqual(ruleOf(s, g), { by, read: 'dht22-temp', above: true, on: 28, off: 27 });
  assert.equal(text(s, g), 'Off');
  let x = s;
  assert.deepEqual([27.5, 28, 27.5, 27, 27.5].map(v => text(x = t(x, v), g)), ['Off', 'On', 'On', 'Off', 'Off']);
  assert.equal(text(reset(t(s, 30)), g), 'On', 'still hot after a reset');
});

test('below works the other way round, and a pin’s own voltage is the reading', () => {
  const { s, by, g } = pair(ID, 'ldr', 'led'), v = (x, n) => sense(x, by, 'analog-volts', n);
  assert.equal(ruleOf(s, g).above, false, 'a light comes on in the dark');
  assert.deepEqual([text(s, g), text(v(s, .5), g), text(v(v(s, .5), 1.05), g), text(v(v(s, .5), 1.2), g)], ['Off', 'On', 'On', 'Off']);
  assert.equal(v(s, .5).cfg[by].mv, 500);
  assert.equal(reading(v(s, .5), by, 'analog-volts'), .5);
});

test('levels always have a gap the right way round, inside the range', () => {
  for (const read of READS) for (const above of [true, false]) for (const on of [-1e6, READINGS[read].min, READINGS[read].on, READINGS[read].max, 1e6]) for (const off of [-1e6, on, 1e6]) {
    const r = cleanRule({ read, above, on, off }), { min, max } = READINGS[read];
    assert.ok(above ? r.off < r.on : r.off > r.on, `${read} ${above} ${on} ${off}`);
    assert.ok([r.on, r.off].every(x => x >= min && x <= max));
    assert.deepEqual(cleanRule(r), r);
    assert.deepEqual(cleanRule({ ...r, on: fromRaw(read, toRaw(read, r.on)), off: fromRaw(read, toRaw(read, r.off)) }), r, 'the same after a link');
    for (const n of [r.on, r.off]) assert.ok(toRaw(read, n) >= 0 && toRaw(read, n) <= 0xffff);
  }
  for (const bad of [null, {}, { read: 'x', on: 1, off: 0 }, { read: 'toString', on: 1, off: 0 }, { read: 'dht22-temp', on: '1', off: 0 }, { read: 'dht22-temp', on: NaN, off: 0 }]) assert.equal(cleanRule(bad), undefined);
});

test('changing one level keeps the rest sensible', () => {
  const r = newRule('dht22-temp');
  assert.deepEqual(editRule(r, null, { on: 30 }), { ...r, on: 30, off: 29 });
  assert.deepEqual(editRule(r, null, { off: 20 }), { ...r, off: 20 });
  assert.deepEqual(editRule(r, null, { above: false }), { ...r, above: false, off: 29 });
  assert.equal(editRule(r, null, { read: 'dht22-hum' }).read, 'dht22-hum');
  assert.equal(amount('analog-volts', 1.5), '1.50 V');
});

test('rules survive saving, sharing and moving to any board', () => {
  for (const from of ids) for (const read of READS) {
    const part = partOf(read), p = pair(from, part === 'analog' ? 'soil' : part, 'relay', newRule(read));
    if (!p) continue;
    const { s, g } = p, hash = toHash(s);
    assert.deepEqual(plain(restore(plain(s), from)), plain(s));
    assert.deepEqual(plain(fromHash(hash, from)), plain(s));
    assert.ok(isShared(hash));
    for (const to of ids) {
      const { s: m } = moveSetup(s, to), at = Object.keys(m.cfg).find(x => m.cfg[x].part === 'relay');
      if (Object.values(m.cfg).some(c => c.part === s.cfg[p.by].part)) assert.deepEqual({ ...ruleOf(m, at), by: 0 }, { ...ruleOf(s, g), by: 0 }, `${from} to ${to}`);
      else assert.equal(m.cfg[at].rule, undefined);
    }
  }
});

test('a rule goes when its sensor does, and odd ones never get in', () => {
  const { s, by, g } = pair(ID, 'dht22', 'relay'), { [by]: _, ...rest } = s.cfg;
  assert.deepEqual(tidy({ ...s, cfg: rest }).cfg[g], { mode: 'output', value: 0, part: 'relay' });
  for (const bad of ['c10r99a1280-1270', 'c10r6a5-4', 'c10r0x1-2', 'c10r0a1280', 'c3r0a1280-1270', 'c99r0a1-2']) assert.deepEqual(fromHash(`#pins=3.output.0.${bad}_10.input.up.open.pdht22`, ID).cfg[3], { mode: 'output', value: 0 }, bad);
  const b = addPart(s, 'button'), swapped = tidy(link(b.s, g, b.at, { toggle: true }));
  assert.equal(swapped.cfg[g].rule, undefined, 'one control at a time');
  assert.equal(text(press(swapped, b.at, true), g), 'On');
});

test('rules are in the sketch, the firmware’s steps and ESPHome', () => {
  for (const read of READS) {
    const part = partOf(read), { s, by, g } = pair(ID, part === 'analog' ? 'pot' : part, 'relay', newRule(read)), code = sketch(s), r = newRule(read), yaml = esphome(s);
    assert.match(code, new RegExp(`\\n\\s+check${g}\\(\\w+\\);`), read);
    if (part !== 'analog') assert.match(code, /turn\d+\(false\);  \/\/ three times in a row/, `${read} goes off without an answer`);
    const all = steps(s), at = all.findIndex(x => x[0] === STEP.sense);
    assert.deepEqual(all.slice(at, at + 2), [[STEP.sense, BOARDS[ID].bus.I2C.SDA === by ? 0 : by, READS.indexOf(read), 0, 0], [STEP.rule, all.findIndex(x => x[0] === STEP.output), toRaw(read, r.on), toRaw(read, r.off), r.above ? 1 : 0]]);
    assert.match(yaml, new RegExp(`switch.turn_on: pin${g}`), read);
    assert.match(yaml, /std::isnan\(x\)/);
  }
  const { s, g } = pair(ID, 'dht22', 'relay');
  assert.match(linkText(s, g), /^temperature from the DHT22 on GPIO\d+ switches it: on at 28 °C or above, off at 27 °C$/);
});

test('a reading’s number never changes, because links and boards use it', () => assert.deepEqual(READS, ['dht22-temp', 'dht22-hum', 'bme280-temp', 'bme280-hum', 'aht20-temp', 'aht20-hum', 'veml7700-light', 'bh1750-light', 'ina219-volts', 'ina219-amps', 'analog-volts']));
