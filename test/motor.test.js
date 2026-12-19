import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, DEFAULT } from '../src/boards.js';
import { addPart, moveSetup, removePart } from '../src/pick.js';
import { STEP, steps } from '../src/setup.js';
import { MOTOR, blank, initial, level, link, linkOf, motorDoes, motors, partPins, press, restore, setMotor, sketch, tidy, wires } from '../src/sim.js';
import { fromHash, toHash } from '../src/share.js';
import { esphome } from '../src/esphome.js';
import { exampleFor } from '../src/firmware.js';

const ids = Object.keys(BOARDS), get = id => { const s = initial(id, 'tb6612'); return { s, m: motors(s)[0] }; };

test('a TB6612FNG gets three pins of its own on every board, and goes all at once', () => ids.forEach(id => {
  const { s, m } = get(id);
  assert.equal(new Set(partPins(s, m.g)).size, 3, id);
  assert.deepEqual(tidy(s).cfg, s.cfg, id);
  assert.deepEqual(addPart(blank(id), 'tb6612').s.cfg, s.cfg, `${id}: adding it can be flashed as the example`);
  assert.equal(exampleFor(s).preset, 'tb6612');
  assert.deepEqual(wires(s)[0].pins.slice(3).map(w => [w.id, w.to]), [[String(m.g), 'PWMA'], [String(m.in1), 'AIN1'], [String(m.in2), 'AIN2']]);
  assert.deepEqual(removePart(s, String(m.g), 'tb6612').cfg, {});
}));

test('the motor can be tested, run either way or stopped', () => {
  const { s, m } = get(DEFAULT), pins = x => [m.in1, m.in2].map(g => level(x, String(g)).text);
  for (const k of Object.keys(MOTOR)) assert.equal(motorDoes(setMotor(s, m, k), m), k);
  assert.equal(motorDoes(s, m), 'test');
  assert.deepEqual(pins(setMotor(s, m, 'forward')), ['High', 'Low']);
  assert.deepEqual(pins(setMotor(s, m, 'backward')), ['Low', 'High']);
  assert.deepEqual(pins(setMotor(s, m, 'stop')), ['Low', 'Low']);
  const code = sketch(s);
  for (const x of ['"Motor: forward"', '"Motor: backward"', '"Motor: stopped"', `ledcAttach(${m.g}, 20000, 10)`]) assert.ok(code.includes(x), x);
  // In the test only one direction pin is ever high.
  assert.match(code, new RegExp(`digitalWrite\\(${m.in1}, step${m.g} == 0 \\? HIGH : LOW\\)`));
  assert.match(code, new RegExp(`digitalWrite\\(${m.in2}, step${m.g} == 2 \\? HIGH : LOW\\)`));
  assert.deepEqual(steps(s).map(x => x[0]), [STEP.motor, STEP.pwm]);
  assert.match(esphome(s), /platform: hbridge/);
});

test('a button can switch the motor, which ends the test', () => {
  const { s, m } = get(DEFAULT), b = addPart(s, 'button'), l = link(b.s, m.in1, b.at, { toggle: true });
  assert.equal(l.cfg[m.in2].blink, undefined);
  assert.equal(level(l, String(m.in1)).text, 'Off');
  assert.equal(level(press(l, b.at, true), String(m.in1)).text, 'On');
  assert.equal(level(press(l, b.at, true), String(m.in2)).text, 'Low');
  assert.match(sketch(l), /Switches the motor on or off/);
  assert.match(esphome(l), new RegExp(`switch.toggle: pin${m.in1}`));
  // A second button for the other way leaves the first alone.
  const c = addPart(l, 'button'), two = link(c.s, m.in2, c.at, {});
  assert.ok(linkOf(two, m.in1) && linkOf(two, m.in2));
});

test('a motor driver survives a move between any two boards, saving and sharing', () => {
  for (const from of ids) for (const to of ids) {
    const { s } = get(from), moved = moveSetup(s, to), [m] = motors(moved.s);
    assert.ok(m && motorDoes(moved.s, m) === 'test', `${from} to ${to}`);
    assert.deepEqual(moved.lost, []);
    assert.deepEqual(fromHash(toHash(moved.s), to), moved.s);
    assert.deepEqual(restore(moved.s, to), moved.s);
  }
});

test('a motor driver missing a pin is taken off, and odd links never get in', () => {
  const { s, m } = get(DEFAULT), { [m.in2]: _, ...rest } = s.cfg, gone = tidy({ ...s, cfg: rest });
  assert.deepEqual(gone.cfg[m.g], { mode: 'pwm', duty: 50, freq: 20000 });
  for (const bad of ['', '.m3-3', '.m3-99', '.m3-10', '.mx', '.m3'])
    assert.equal(motors(fromHash(`#pins=10.pwm.50.20000.ptb6612${bad}_3.output.1_4.output.0`, DEFAULT)).length, 0, bad);
  assert.equal(motors(fromHash('#pins=10.pwm.50.20000.ptb6612.m3-4_3.output.1_4.output.0', DEFAULT)).length, 1);
  // GPIO33 on the ESP32-CAM isn't on the header, so nothing can be wired to it.
  assert.equal(motors(fromHash('#pins=14.pwm.50.20000.ptb6612.m33-13_33.output.1_13.output.0', 'esp32-cam')).length, 0);
});
