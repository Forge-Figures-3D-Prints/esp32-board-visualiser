import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS } from '../src/boards.js';
import { PARTS } from '../src/parts.js';
import { addPart, moveSetup } from '../src/pick.js';
import { PROJECTS, card, project, willDo } from '../src/projects.js';
import { encode, kindOf } from '../src/setup.js';
import { fromHash, toHash } from '../src/share.js';
import { EXAMPLES, blank, hear, initial, level, link, linkOf, list, presets, press, ruleOf, sense, shared, shown, sketch, warnings, wires } from '../src/sim.js';

const ids = Object.keys(BOARDS), keys = Object.keys(PROJECTS);
const each = f => { for (const id of ids) for (const k of keys) { const { s, why } = project(id, k); f(s, `${k} on ${id}`, why, id, k); } };
const pin = (s, part) => list(s).find(([, c]) => c.part === part)[0];

test('every project fits every board, except a display with no I2C and Matter on a chip that can’t pair', () => {
  const no = [];
  each((s, at, why) => { if (why) no.push(at); else assert.deepEqual(warnings(s).filter(w => w[2] === 'problem'), [], at); });
  assert.deepEqual(no.sort(), ['dial on esp32-cam', 'room on esp32-cam', ...ids.filter(id => !BOARDS[id].c.matter).flatMap(id => ['light', 'plug', 'room'].map(k => `matter${k} on ${id}`))].sort());
});

test('each has exactly the parts its card names, all of them with wires, and can be written to a board', () => each((s, at, why, id, k) => {
  if (why) return assert.match(why, PROJECTS[k].matter ? /can’t pair/ : /I2C/);
  assert.deepEqual(wires(s).map(w => w.k).sort(), [...PROJECTS[k].parts].sort(), at);
  assert.ok(encode(s).length > 0, at);
}));

test('a link to a project opens the same setup', () => each((s, at, why, id) => {
  if (why) return;
  const back = fromHash(toHash(s), id);
  assert.deepEqual(back.cfg, s.cfg, at);
}));

test('the fan comes on at 28 degrees and goes off at 26', () => each((s, at, why, id, k) => {
  if (k !== 'fan') return;
  const fan = pin(s, 'd4184'), dht = pin(s, 'dht22'), { on, off, above, read } = ruleOf(s, fan);
  assert.deepEqual({ on, off, above, read }, { on: 28, off: 26, above: true, read: 'dht22-temp' }, at);
  let x = sense(s, dht, read, 27.9);
  assert.ok(!x.on?.[fan], at);
  x = sense(x, dht, read, 28);
  assert.ok(x.on[fan], at);
  x = sense(x, dht, read, 26.5);
  assert.ok(x.on[fan], at);
  assert.ok(!sense(x, dht, read, 26).on[fan], at);
}));

test('the light comes on with movement and stays on for another minute', () => each((s, at, why, id, k) => {
  if (k !== 'motion') return;
  const led = pin(s, 'led'), pir = pin(s, 'pir');
  assert.deepEqual(linkOf(s, led), { by: pir, toggle: false, stay: 60 }, at);
  const lit = x => level(x, String(led)).text;
  assert.equal(lit(s), 'Off', at);
  const moving = press(s, pir, true);
  assert.equal(lit(moving), 'On', at);
  assert.equal(lit(press(moving, pir, false)), 'On', at);
}));

test('the displays show what the cards say', () => each((s, at, why, id, k) => {
  if (why) return;
  if (k === 'room') assert.deepEqual(shown(s).map(x => x.read), ['bme280-temp', 'bme280-hum'], at);
  if (k === 'dial') assert.deepEqual(shown(s).map(x => x.read), ['analog-volts'], at);
}));

test('the scanner looks for both, or for Wi-Fi alone where the chip has no Bluetooth, and its card says which', () => each((s, at, why, id, k) => {
  if (k !== 'scan') return;
  const { ble } = BOARDS[id].c, { name, does } = card(id, k);
  assert.deepEqual([s.wifi, s.ble], [true, !!ble], at);
  assert.equal(name, ble ? 'Wi-Fi and Bluetooth scanner' : 'Wi-Fi scanner', at);
  assert.equal(/no Bluetooth/.test(does), !ble, at);
  assert.equal(willDo(s).length, ble ? 2 : 1, at);
  const back = fromHash(toHash(s), id);
  assert.deepEqual([back.wifi, back.ble], [s.wifi, s.ble], at);
}));

test('the fan card warns about mains', () => assert.match(PROJECTS.fan.note, /mains/));

test('a setup with any one part says what it will do, and an empty one says nothing', () => {
  for (const k in PARTS) {
    const says = willDo(addPart(blank('esp32-c3-supermini'), k).s);
    assert.ok(says.length, k);
    for (const t of says) assert.doesNotMatch(t, /undefined|NaN|null/, k);
  }
  assert.deepEqual(willDo(blank('esp32-c3-supermini')), []);
});

test('what it will do names an onboard LED’s real state, on boards where low lights it too', () => {
  for (const id of ids) if (BOARDS[id].leds.length && !BOARDS[id].leds[0].rgb) assert.match(willDo(initial(id, 'led')).join(' '), / on\.$/, id);
  for (const id of ids) for (const k of EXAMPLES.filter(x => presets(id)[x])) assert.doesNotMatch(willDo(initial(id, k)).join(' '), /undefined|NaN|null/, `${k} on ${id}`);
});

test('ESP-NOW: a press on either board switches both, and only what a press toggles is shared', () => each((s, at, why, id, k) => {
  if (k !== 'espnow') return;
  const led = pin(s, 'led'), button = pin(s, 'button'), lit = x => level(x, String(led)).text;
  assert.deepEqual(shared(s), [led], at);
  assert.equal(kindOf(s), 'radio', at);
  assert.match(sketch(s), /esp_now_init/, at);
  assert.equal(fromHash(toHash(s), id).espnow, true, at);
  let x = press(press(s, button, true), button, false);
  assert.equal(lit(x), 'On', at);
  x = hear(x, led);
  assert.equal(lit(x), 'Off', at);
  assert.equal(lit(press(x, button, true)), 'On', at);
  const free = link(s, led, button, { stay: 5 });
  assert.deepEqual(shared(free), [], at);
  assert.doesNotMatch(sketch(free), /esp_now/, at);
  assert.ok(warnings(free).some(([, t, kind]) => kind === 'problem' && /nothing to share/.test(t)), at);
  assert.ok(warnings({ ...s, wifi: true }).some(([, t, kind]) => kind === 'problem' && /channel/.test(t)), at);
  // On a different board, it still shares one light.
  for (const to of ids) { const m = moveSetup(s, to).s; assert.equal(shared(m).length, 1, `${at} to ${to}`); }
}));
