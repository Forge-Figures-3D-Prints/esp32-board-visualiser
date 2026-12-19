import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, DEFAULT } from '../src/boards.js';
import { PARTS } from '../src/parts.js';
import { addPart, removePart, moveSetup } from '../src/pick.js';
import { wires, blank, EXAMPLES } from '../src/sim.js';
import { exampleFor } from '../src/firmware.js';
import { tickKey, prune } from '../src/ticks.js';
import { initial, presets, restore, warnings, wiring, connections, sketch, libraries, modesFor, level } from '../src/sim.js';
import { toHash, fromHash } from '../src/share.js';
import { esphome } from '../src/esphome.js';
import { life, duration, asleep } from '../src/battery.js';

const ids = Object.keys(BOARDS), risky = p => p.strap || p.console || p.usb;
// Adds parts one at a time, the way someone using the page does.
const build = (id, want, from = blank(id)) => Object.entries(want).flatMap(([k, n]) => Array(n).fill(k))
  .reduce(({ s, missing }, k) => { const r = addPart(s, k); return r.s ? { s: r.s, missing } : { s, missing: [...missing, [k, r.why]] }; }, { s: from, missing: [] });

test('every part finds pins on every board, with wiring for each', () => {
  for (const id of ids) for (const [k, part] of Object.entries(PARTS)) {
    const { s, missing } = build(id, { [k]: 1 }), b = BOARDS[id];
    if (part.i2c && !b.bus.I2C) { assert.equal(missing.length, 1, `${id} ${k}`); assert.equal(connections(s), null); continue; }
    assert.deepEqual(missing, [], `${id} ${k}`);
    assert.equal(connections(s).pins.length, new Set(part.wires.map(w => w[0])).size, `${id} ${k}`);
    assert.ok(wiring(s).length, `${id} ${k}`);
    assert.doesNotMatch(wiring(s).join() + sketch(s) + esphome(s), /undefined|NaN|[{]\w+[}]/, `${id} ${k}`);
    assert.deepEqual(restore(s, id), s, `${id} ${k} survives a reload`);
    assert.deepEqual(fromHash(toHash(s), id), s, `${id} ${k} survives a link`);
    if (!part.i2c) for (const g of Object.keys(s.cfg)) assert.ok(!risky(b.pins[g]), `${id} ${k} on GPIO${g}`);
  }
});
test('a full bench shares the power pins and never uses a signal pin twice', () => {
  const want = { led: 1, button: 1, relay: 2, pot: 1, oled: 1, bme280: 1, veml7700: 1 }, { s, missing } = build('esp32-devkit-v1', want);
  assert.deepEqual(missing, []);
  const c = connections(s);
  assert.deepEqual(c.list.map(x => x.name).sort(), ['BME280', 'Button', 'Dial', 'LED', 'OLED display', 'Relay 1', 'Relay 2', 'VEML7700']);
  for (const p of c.pins) if (!BOARDS['esp32-devkit-v1'].pins[p.id].power && ![21, 22].includes(+p.id)) assert.equal(p.wires, 1, p.id);
  assert.equal(c.pins.find(p => p.id === '21').wires, 3);
  assert.deepEqual(libraries(s), ['Adafruit SSD1306', 'Adafruit BME280 Library']);
  const code = sketch(s);
  for (const x of ['readClimate();', 'drawDisplay();', 'readLight();']) assert.ok(code.includes(x), x);
  assert.doesNotMatch(code, /scanI2C/);
});
test('says so when the pins run out, rather than using a bad one twice', () => {
  const { s, missing } = build('xiao-esp32c6', { pot: 4, relay: 4, servo: 4, button: 4 });
  assert.ok(missing.length);
  for (const [g, c] of Object.entries(s.cfg)) assert.ok(modesFor(BOARDS['xiao-esp32c6'].pins[g]).includes(c.mode));
});
test('parts only stick to pins they can use', () => {
  const part = (cfg, id) => restore({ cfg }, id).cfg;
  assert.equal(part({ 4: { mode: 'bus', part: 'oled' } })[4].part, undefined, 'SCK is not SDA');
  assert.equal(part({ 8: { mode: 'bus', part: 'oled,nope,oled,relay,bme280' } })[8].part, 'oled,bme280');
  assert.equal(part({ 3: { mode: 'output', value: 0, part: 'relay,led' } })[3].part, 'relay');
  // The ESP32-CAM's red LED isn't on the header, so nothing can be wired to it.
  assert.equal(connections(restore({ cfg: { 33: { mode: 'output', value: 0, part: 'relay' } } }, 'esp32-cam')), null);
});
test('a setup moves between any two boards', () => {
  for (const from of ids) for (const k of Object.keys(presets(from))) for (const to of ids) {
    const s = initial(from, k), m = moveSetup(s, to), b = BOARDS[to], tag = `${from} ${k} to ${to}`;
    assert.deepEqual(restore(m.s, to), m.s, tag);
    assert.equal(m.changes.filter(x => x.to).length, Object.keys(m.s.cfg).length, tag);
    const used = Object.keys(s.cfg).length + (s.ble ? 1 : 0);
    assert.equal(m.changes.length, used - (s.ble && b.c.ble ? 1 : 0), `${tag}: everything is accounted for`);
    assert.doesNotMatch(sketch(m.s) + m.changes.map(x => x.note).join(), /undefined/, tag);
  }
});
test('moving keeps names and parts, follows the LED and explains what is lost', () => {
  const s = restore({ cfg: { 8: { mode: 'output', value: 0, label: 'Status' }, 3: { mode: 'output', value: 0, part: 'relay', label: 'Pump' } } });
  const m = moveSetup(s, 'esp32-devkit-v1');
  assert.deepEqual(m.s.cfg[2], { mode: 'output', value: 1, label: 'Status' }, 'on stays on, though this LED lights when high');
  assert.ok(Object.values(m.s.cfg).some(c => c.part === 'relay' && c.label === 'Pump'));
  assert.equal(moveSetup(s, 'esp32-c6-devkitc-1').s.cfg[8].mode, 'rgb');
  assert.match(moveSetup(s, 'xiao-esp32c3').changes.find(x => x.from === '8').note, /no LED/);
  assert.deepEqual(moveSetup(initial(DEFAULT, 'veml7700'), 'esp32-cam').lost, ['VEML7700']);
  assert.equal(moveSetup(initial(DEFAULT, 'ble'), 'lolin-s2-mini').s.ble, false);
});
test('ESPHome names are unique and quoted', () => {
  const y = esphome(restore({ cfg: { 0: { mode: 'analog', mv: 1, label: 'a"b: #c' }, 1: { mode: 'analog', mv: 1, label: 'a"b: #c' } } }));
  assert.ok(y.includes(String.raw`name: "a\"b: #c"`) && y.includes(String.raw`name: "a\"b: #c (GPIO1)"`), y);
});
test('battery life adds up', () => {
  const always = life({ mah: 1000, ma: 100, secs: 60, mins: 1, ua: 5 });
  assert.ok(Math.abs(always.hours - 8) < .01 && Math.abs(always.always - 8) < .01);
  // 10 s at 100 mA every 10 minutes is 1.667 mA on average, plus 0.0098 asleep.
  const r = life({ mah: 2000, ma: 100, secs: 10, mins: 10, ua: 10 });
  assert.ok(Math.abs(r.average - 1.6765) < .001, r.average);
  assert.ok(life({ mah: 1000, ma: 40, secs: 1, mins: 44640, ua: 0 }).hours < 20000, 'a cell still leaks when nothing uses it');
  assert.deepEqual([.5, 1, 5.3, 30, 72, 24 * 100, 8766 * 3].map(duration), ['less than an hour', '1 hour', '5.5 hours', '30 hours', '3 days', '3.5 months', '3 years']);
  for (const b of Object.values(BOARDS)) assert.ok(asleep(b).ua > 0, b.id);
});

test('adding a part keeps what is there, and says why when it can’t', () => {
  const led = addPart(blank(DEFAULT), 'led'), two = addPart(led.s, 'relay');
  assert.deepEqual(two.s.cfg[led.at], led.s.cfg[led.at]);
  assert.notEqual(two.at, led.at);
  assert.equal(two.s.cfg[two.at].part, 'relay');
  const named = { ...blank(DEFAULT), cfg: { 8: { mode: 'output', value: 0, label: 'Lamp' } } };
  assert.match(addPart(named, 'oled').why, /^GPIO8 is in use/);
  assert.match(addPart(blank('esp32-cam'), 'oled').why, /no I2C pins/);
  let s = blank('esp32-devkit-v1');
  for (let i = 0; i < PARTS.led.max; i++) s = addPart(s, 'led').s;
  assert.ok(addPart(s, 'led').why);
  assert.ok(addPart(addPart(blank(DEFAULT), 'oled').s, 'oled').why);
});
test('I2C parts share the bus, and the last one out frees it', () => {
  const one = addPart(blank(DEFAULT), 'oled').s, both = addPart(one, 'bme280').s;
  assert.equal(both.cfg[8].part, 'oled,bme280');
  assert.deepEqual(removePart(both, '8', 'bme280'), one);
  assert.deepEqual(removePart(one, '8', 'oled').cfg, {});
  const relay = addPart(both, 'relay');
  assert.deepEqual(removePart(relay.s, relay.at, 'relay'), both);
});
test('parts with a ready-made example can still be flashed when added to an empty board', () => {
  for (const id of ids) for (const k of ['d4184', 'veml7700']) if (presets(id)[k]) assert.equal(exampleFor(addPart(blank(id), k).s)?.preset, k, `${id} ${k}`);
  assert.equal(exampleFor({ ...blank(DEFAULT), wifi: true }).preset, 'wifi');
  for (const id of ids) for (const k of Object.keys(presets(id))) assert.ok(EXAMPLES.includes(k) || ['d4184', 'veml7700', 'wifi', 'ble'].includes(k), k);
});
test('each part lists its own wires and notes', () => {
  const s = build(DEFAULT, { relay: 2, oled: 1 }).s, w = wires(s);
  assert.deepEqual(w.map(x => x.name).sort(), ['OLED display', 'Relay 1', 'Relay 2']);
  for (const x of w) { assert.equal(x.pins.length, PARTS[x.k].wires.length); assert.ok(x.notes.length); assert.ok(s.cfg[x.g]); }
  assert.deepEqual(wires(blank(DEFAULT)), []);
});
test('a tick goes when its wire moves or its part is removed', () => {
  const a = addPart(blank(DEFAULT), 'relay'), [part] = wires(a.s), ticks = new Set(part.pins.map(p => tickKey(part, p)));
  assert.equal(ticks.size, 3);
  assert.equal(prune(ticks, wires(a.s)).size, 3);
  assert.equal(prune(ticks, []).size, 0);
  const moved = { ...a.s, cfg: { 5: a.s.cfg[a.at] } };
  assert.equal(prune(ticks, wires(moved)).size, 0);
});
test('problems are told apart from advice', () => {
  const kinds = s => warnings(s).map(x => x[2]);
  assert.deepEqual(kinds(addPart(blank(DEFAULT), 'oled').s), ['advice']);
  assert.deepEqual(kinds({ ...blank(DEFAULT), cfg: { 8: { mode: 'bus' } } }), ['problem']);
  const adc2 = { ...blank('esp32-devkit-v1'), cfg: { 13: { mode: 'analog', mv: 100 } } };
  assert.deepEqual(kinds(adc2), ['advice']);
  assert.deepEqual(kinds({ ...adc2, wifi: true }), ['problem']);
  // Nothing the parts list adds by itself should be reported as a problem.
  for (const id of ids) for (const k in PARTS) { const { s } = addPart(blank(id), k); if (s) assert.ok(!kinds(s).includes('problem'), `${id} ${k}: ${warnings(s)}`); }
});
test('a setup saved empty stays empty, and nothing saved means an empty board', () => {
  assert.deepEqual(restore(null), blank(DEFAULT));
  assert.deepEqual(restore({ cfg: 'x' }, 'esp32-cam'), blank('esp32-cam'));
  assert.deepEqual(restore({ cfg: {}, wifi: false, ble: false }), blank(DEFAULT));
});
