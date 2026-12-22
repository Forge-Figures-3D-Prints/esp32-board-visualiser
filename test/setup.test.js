import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 as zlib } from 'node:zlib';
import { BOARDS } from '../src/boards.js';
import { PARTS } from '../src/parts.js';
import { addPart } from '../src/pick.js';
import { DEVICES, MAX_STEPS, STEP, encode, kindOf, steps } from '../src/setup.js';
import { blank, configure, initial, modesFor } from '../src/sim.js';

// What “npm run compare” checks in full, by running both: here, that a setup is encoded as described.
test('a setup is encoded with its steps, its text and a checksum', () => {
  const s = initial('esp32-c3-supermini', 'blink'), out = Buffer.from(encode(s)), count = out.readUInt16LE(4), text = out.readUInt16LE(6), end = 8 + count * 8 + text;
  assert.equal(out.toString('latin1', 0, 4), 'FFS1');
  assert.equal(count, steps(s).length);
  assert.match(out.toString('utf8', 8 + count * 8, end), /GPIO8 blinking/);
  assert.equal(out.readUInt32LE(end), zlib(out.subarray(0, end)));
  assert.equal(out.length % 4, 0);
});

test('every I2C part has a number, so the firmware can run it', () => {
  assert.deepEqual([...DEVICES].slice(1).sort(), Object.keys(PARTS).filter(k => PARTS[k].i2c).sort());
});

test('each part becomes a step of its own', () => {
  const ops = k => steps(addPart(blank('esp32-c3-supermini'), k).s).map(x => x[0]);
  assert.deepEqual(ops('dht22'), [STEP.dht22]);
  assert.deepEqual(ops('d4184'), [STEP.load]);
  assert.deepEqual(ops('servo'), [STEP.pwm]);
  assert.deepEqual(ops('oled'), [STEP.i2c, STEP.device]);
});

test('the fullest setup on any board fits', () => {
  for (const b of Object.values(BOARDS)) {
    const s = { ...blank(b.id), wifi: true, ble: true };
    for (const [g, p] of Object.entries(b.pins)) if (modesFor(p).length) s.cfg[g] = p.bus ? { mode: 'bus' } : configure(modesFor(p).includes('output') ? 'output' : 'input', p);
    if (b.bus.I2C) s.cfg[b.bus.I2C.SDA].part = DEVICES.slice(1).join();
    assert.ok(steps(s).length <= MAX_STEPS, b.id);
    assert.ok(encode(s).length < 4096, b.id);
    const out = { ...blank(b.id), cfg: Object.fromEntries(Object.entries(b.pins).filter(([, p]) => modesFor(p).includes('output')).map(([g]) => [g, { mode: 'output', value: 1, blink: 2000 }])) };
    assert.doesNotThrow(() => encode(out), b.id);
  }
});

test('Wi-Fi and Bluetooth firmware is only used when a setup scans', () => {
  assert.equal(kindOf(initial('esp32-c3-supermini', 'wifi')), 'radio');
  assert.equal(kindOf(initial('esp32-c3-supermini', 'mixed')), 'basic');
  assert.equal(kindOf({ ...blank('lolin-s2-mini'), ble: true }), 'basic');
});
