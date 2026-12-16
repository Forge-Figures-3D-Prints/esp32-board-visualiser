import test from 'node:test';
import assert from 'node:assert/strict';
import { PINS, LEFT, RIGHT, GROUPS } from '../src/pins.js';
import { level, led, reset, warnings, sketch, restore, modesFor, initial, PRESETS } from '../src/sim.js';

const S = (cfg, o = {}) => ({ cfg, boot: false, run: 'normal', ...o });
const gpios = k => Object.values(PINS).filter(GROUPS[k][1]).map(p => p.gpio);

test('header has 16 unique pins, 13 of them GPIO', () => {
  const all = [...LEFT, ...RIGHT];
  assert.equal(new Set(all).size, 16);
  assert.deepEqual([...all].sort(), Object.keys(PINS).sort());
  assert.equal(all.filter(i => !PINS[i].power).length, 13);
});
test('pin groups match the C3', () => {
  assert.deepEqual(gpios('adc'), [0, 1, 2, 3, 4]);
  assert.deepEqual(gpios('wake'), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(gpios('strap'), [2, 8, 9]);
  assert.deepEqual(gpios('jtag'), [4, 5, 6, 7]);
});
test('GPIO5 does not offer analog', () => assert.ok(!modesFor(PINS[5]).includes('analog')));
test('onboard LED is active low', () => {
  assert.equal(led(S({ 8: { mode: 'output', value: 0 } })), 1);
  assert.equal(led(S({ 8: { mode: 'output', value: 1 } })), 0);
  assert.equal(led(S({ 8: { mode: 'pwm', duty: 25, freq: 5000 } })), 0.75);
  assert.equal(led(S({})), 0);
});
test('external signal beats the pull resistor', () => {
  assert.equal(level(S({ 3: { mode: 'input', pull: 'up', ext: 'low' } }), '3').text, 'Low');
  assert.equal(level(S({ 3: { mode: 'input', pull: 'none', ext: 'open' } }), '3').text, 'Floating');
});
test('reset picks the boot mode', () => {
  assert.equal(reset(S({})).run, 'normal');
  assert.equal(reset(S({}, { boot: true })).run, 'download');
  assert.equal(reset(S({ 8: { mode: 'input', pull: 'none', ext: 'low' } }, { boot: true })).run, 'invalid');
  // a driven output is released at reset
  assert.equal(reset(S({ 9: { mode: 'output', value: 0 } })).run, 'normal');
});
test('warnings cover PWM channels, I2C pairs and ADC range', () => {
  const pwm = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(g => [g, { mode: 'pwm', duty: 50, freq: 5000 }]));
  assert.match(warnings(S(pwm))[0][1], /6 PWM channels/);
  assert.match(warnings(S({ 8: { mode: 'bus' } }))[0][1], /both/);
  assert.match(warnings(S({ 0: { mode: 'analog', mv: 3000 } }))[0][1], /2\.5 V/);
  assert.deepEqual(warnings(initial()), []);
});
test('sketch reflects the configuration', () => {
  const c = sketch(initial());
  for (const x of ['ledcAttach(3, 5000, 12);', 'analogReadMilliVolts(0)', 'pinMode(10, INPUT_PULLUP);', 'digitalWrite(8, LOW);']) assert.ok(c.includes(x), x);
  assert.ok(sketch(S(PRESETS.spi[1])).includes('SPI.begin(4, -1, 6, 7);'));
  assert.ok(sketch(S(PRESETS.i2c[1])).includes('Wire.begin(8, 9);'));
});
test('restore drops anything invalid', () => {
  assert.deepEqual(restore({ cfg: { 5: { mode: 'analog' }, 99: { mode: 'output' }, 3: { mode: 'pwm', duty: 900, freq: 7 } } }).cfg, { 3: { mode: 'pwm', duty: 50, freq: 5000 } });
  assert.ok(restore(null).cfg[3]);
});
