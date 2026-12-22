import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS } from '../src/boards.js';
import { existsSync, readFileSync } from 'node:fs';
import { CODE, QR, pairing } from '../src/matter.js';
import { PROJECTS, project } from '../src/projects.js';
import { kindOf } from '../src/setup.js';
import { addPart, moveSetup } from '../src/pick.js';
import { fromHash, toHash } from '../src/share.js';
import { MATTER_MAX, blank, hear, heard, level, link, list, matterLeft, matterThings, motors, restore, sketch, warnings } from '../src/sim.js';

const C3 = 'esp32-c3-supermini', ids = Object.keys(BOARDS), can = ids.filter(id => BOARDS[id].c.matter);
const build = (id, ...ks) => ks.reduce(({ s, at }, k) => { const x = addPart(s, k); return { s: x.s, at: { ...at, [k]: x.at } }; }, { s: blank(id), at: {} });
const problems = s => warnings(s).filter(w => w[2] === 'problem').map(w => w[1]);
const switched = (id, what) => { const { s, at } = build(id, 'button', what); return { at, s: { ...link(s, +at[what], +at.button, { toggle: true }), matter: true } }; };

test('eleven boards can do Matter: the S3, C3 and C6', () => {
  assert.equal(can.length, 11);
  assert.deepEqual([...new Set(can.map(id => BOARDS[id].chip))].sort(), ['ESP32-C3', 'ESP32-C6', 'ESP32-S3']);
});

test('an old link or saved setup opens without Matter, and its sketch has none', () => {
  const s = restore({ cfg: { 8: { mode: 'output', value: 1 } } }, C3);
  assert.equal(s.matter, false);
  assert.doesNotMatch(sketch(s), /Matter/);
  assert.equal(fromHash('#pins=8.output.1', C3).matter, false);
});

test('Matter has the radio to itself, and is dropped where the chip can’t do it', () => {
  const all = '#pins=8.output.1&scan=wifi.ble.espnow.matter', s = fromHash(all, C3);
  assert.deepEqual([s.matter, s.wifi, s.ble, s.espnow], [true, false, false, false]);
  const old = fromHash(all, 'esp32-devkit-v1');
  assert.deepEqual([old.matter, old.wifi, old.ble, old.espnow], [false, true, true, true]);
  const { s: led } = switched(C3, 'led');
  assert.equal(fromHash(toHash(led), C3).matter, true);
  const moved = moveSetup(led, 'lolin-s2-mini');
  assert.equal(moved.s.matter, false);
  assert.ok(moved.changes.some(x => x.from === 'Matter' && /ESP32-S2/.test(x.note)));
  assert.equal(moveSetup(led, 'xiao-esp32c6').s.matter, true);
});

test('an LED is a light, anything else that’s switched is a plug, and the app can switch either', () => {
  for (const id of can) for (const [what, kind, type] of [['led', 'light', 'MatterOnOffLight'], ['relay', 'plug', 'MatterOnOffPlugin']]) {
    const { s, at } = switched(id, what), g = +at[what];
    assert.deepEqual(matterThings(s), [{ g, kind }], id);
    assert.deepEqual(heard(s), [g], id);
    assert.match(sketch(s), new RegExp(`${type} ${kind}${g};`), id);
    assert.deepEqual(problems(s), [], id);
    const before = level(s, String(g)).text;
    assert.notEqual(level(hear(s, g), String(g)).text, before, id);
  }
});

test('temperature and humidity go to the app, and a sensor with no answer sends nothing', () => {
  const s = { ...build(C3, 'bme280', 'dht22').s, matter: true }, code = sketch(s);
  assert.deepEqual(matterThings(s).map(x => x.kind).sort(), ['hum', 'hum', 'temp', 'temp']);
  assert.equal(code.match(/^MatterTemperatureSensor \w+;$/gm).length, 2);
  assert.equal(code.match(/^MatterHumiditySensor \w+;$/gm).length, 2);
  assert.match(code, /if \(!isnan\(value\)\) sensor\.setTemperature/);
  assert.match(code, /if \(!isnan\(value\)\) sensor\.setHumidity/);
});

test('the first six go to the app, and the page names the rest', () => {
  const s = { ...build(C3, 'bme280', 'aht20', 'dht22').s, matter: true }, two = addPart(s, 'dht22').s;
  assert.equal(matterThings(s).length, MATTER_MAX);
  assert.deepEqual(matterLeft(s), []);
  assert.equal(matterThings(two).length, MATTER_MAX);
  assert.equal(matterLeft(two).length, 2);
  assert.ok(warnings(two).some(([, t]) => /leaves out/.test(t)));
});

test('with nothing for the app, it says what to add', () => {
  assert.ok(problems({ ...blank(C3), matter: true }).some(t => /nothing for your app/.test(t)));
  assert.doesNotMatch(sketch({ ...blank(C3), matter: true }), /Matter/);
});

test('from the app, a motor still only goes one way at a time', () => {
  let { s } = build(C3, 'tb6612', 'button');
  s = addPart(s, 'button').s;
  const [m] = motors(s), [p, q] = list(s).filter(([, c]) => c.part === 'button').map(([g]) => g);
  s = { ...link(link(s, m.in1, p, { toggle: true }), m.in2, q, { toggle: true }), matter: true };
  s = hear(hear(s, m.in1), m.in2);
  assert.deepEqual([m.in1, m.in2].map(g => level(s, String(g)).v), [0, 1]);
});

test('the three projects run on every board that can pair, and the rest say why not', () => {
  const ks = Object.keys(PROJECTS).filter(k => PROJECTS[k].matter);
  assert.deepEqual(ks, ['matterlight', 'matterplug', 'matterroom']);
  for (const id of ids) for (const k of ks) {
    const { s, why } = project(id, k);
    if (!can.includes(id)) { assert.match(why, /can’t pair/, id); continue; }
    assert.deepEqual(problems(s), [], id);
    assert.equal(kindOf(s), 'matter', id);
    assert.deepEqual(matterThings(s).map(x => x.kind), { matterlight: ['light'], matterplug: ['plug'], matterroom: ['temp', 'hum'] }[k], id);
  }
  assert.match(PROJECTS.matterplug.note, /Never connect it to mains/);
});

// The Matter setup payload, as its specification packs it. caps is how the board can be found.
const payload = caps => {
  let n = 0n, at = 0n;
  for (const [v, bits] of [[0, 3], [0xfff1, 16], [0x8000, 16], [0, 2], [caps, 8], [0xf00, 12], [20202021, 27], [0, 4]]) { n |= BigInt(v) << at; at += BigInt(bits); }
  const bytes = Array.from({ length: 11 }, (_, i) => Number(n >> BigInt(i * 8) & 255n)), A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-.';
  let out = 'MT:';
  for (let i = 0; i < 11; i += 3) { const b = bytes.slice(i, i + 3); let v = b.reduce((t, x, j) => t + x * 256 ** j, 0); for (let k = 0; k < [0, 2, 4, 5][b.length]; k++) { out += A[v % 38]; v = Math.floor(v / 38); } }
  return out;
};
test('the pairing code on the page is the one the firmware has', () => {
  assert.equal(payload(2), 'MT:Y.K9042C00KA0648G00', 'the well-known example, found by Bluetooth alone');
  assert.equal(QR, payload(6), 'found by Bluetooth or on the network, as the library sets it');
  // The manual code: the top of the discriminator, then the passcode in two halves, then a check digit.
  const d = 0xf00 >> 8, code = `${d >> 2}${String((d & 3) << 14 | 20202021 & 0x3fff).padStart(5, '0')}${String(20202021 >> 14).padStart(4, '0')}`;
  assert.equal(CODE.replaceAll('-', '').slice(0, 10), code);
  assert.ok(pairing.includes(CODE));
  assert.ok(existsSync(new URL('../assets/matter-qr.svg', import.meta.url)));
});

test('flashing Matter wipes what the board remembered, and leaves room for the setup', () => {
  const dir = new URL('../firmware/', import.meta.url), { runners } = JSON.parse(readFileSync(new URL('manifest.json', dir)));
  const all = Object.entries(runners).filter(([k]) => k.endsWith('/matter'));
  assert.equal(all.length, 6);
  // Its saved settings, with the home it joined, are at 0x9000 for 0x5000 bytes. The image writes over them as blank.
  for (const [k, { file }] of all) assert.ok(readFileSync(new URL(file, dir)).subarray(0x9000, 0xe000).every(x => x === 0xff), k);
});

test('the Matter light is the board’s own LED, and works from the app with no button wired', () => {
  for (const id of can) {
    const { s } = project(id, 'matterlight'), [own] = BOARDS[id].leds, [{ g }] = matterThings(s);
    if (own) assert.equal(+g, own.gpio, id);
    else assert.equal(s.cfg[g].part, 'led', id);
    const b = list(s).find(([, c]) => c.part === 'button')[0], lit = x => !!x.on?.[g];
    assert.notEqual(+b, +g, id);
    assert.ok(!lit(s), id);
    const on = hear(s, g);
    assert.ok(lit(on), id);
    assert.notEqual(level(on, String(g)).text, level(s, String(g)).text, id);
    assert.ok(!lit(hear(on, g)), id);
  }
});
