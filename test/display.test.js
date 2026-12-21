import test from 'node:test';
import assert from 'node:assert/strict';
import { addPart } from '../src/pick.js';
import { STEP, steps } from '../src/setup.js';
import { blank, link, sense, shown, sketch, tidy, unshown } from '../src/sim.js';
import { esphome } from '../src/esphome.js';
import { screenSvg, screenText } from '../src/screen.js';

const ID = 'esp32-c3-supermini';
const build = (...parts) => parts.reduce((s, k) => { const r = addPart(s, k); assert.ok(r.s, `${k}: ${r.why}`); return r.s; }, blank(ID));
const names = s => shown(s).map(x => [x.name, x.from]);

test('the display shows what the sensors read, up to four readings', () => {
  assert.deepEqual(names(build('oled', 'bme280')), [['Temp', ''], ['Humidity', '']]);
  assert.deepEqual(names(build('oled', 'pot')), [['Voltage', '']]);
  assert.deepEqual(names(build('oled', 'mpu6050')), [], 'movement isn’t one of the readings');
  assert.deepEqual(shown(build('bme280')), [], 'no display');
  const many = build('oled', 'bme280', 'ina219', 'bh1750');
  assert.equal(shown(many).length, 4);
  assert.deepEqual(unshown(many).map(x => x.read), ['bh1750-light']);
});

test('two of the same kind say which is which', () => {
  const s = build('oled', 'dht22', 'dht22'), pins = Object.keys(s.cfg).filter(g => s.cfg[g].part === 'dht22');
  assert.deepEqual(names(s), pins.flatMap(g => [['Temp', `GPIO${g}`], ['Humidity', `GPIO${g}`]]));
  assert.deepEqual(names(build('oled', 'bme280', 'aht20')).map(x => x[1]), ['BME280', 'BME280', 'AHT20', 'AHT20']);
});

test('the sketch keeps each reading for the display as soon as it’s read', () => {
  const s = build('oled', 'dht22', 'dht22'), code = sketch(s), [a, b] = Object.keys(s.cfg).filter(g => s.cfg[g].part === 'dht22');
  assert.match(code, /float shown\[4\] = \{ NAN, NAN, NAN, NAN \};/);
  // Both sensors share one variable, so the first has to be kept before the second is read.
  const at = t => { const i = code.indexOf(t); assert.ok(i >= 0, t); return i; };
  assert.ok(at(`readDHT(dht${a}, ${a});`) < at('shown[0] = dhtTemperature;') && at('shown[1] = dhtHumidity;') < at(`readDHT(dht${b}, ${b});`) && at(`readDHT(dht${b}, ${b});`) < at('shown[2] = dhtTemperature;'));
  assert.ok(!code.includes('It works!'));
  assert.match(sketch(build('oled', 'pot')), /shown\[0\] = volts\d+ \/ 1000\.0;/, 'the pin is read in mV and shown in volts');
});

test('a display or a sensor alone has the sketch it always had', () => {
  assert.match(sketch(build('oled')), /It works!/);
  for (const parts of [['oled'], ['bme280'], ['oled', 'mpu6050'], ['pot']]) assert.ok(!sketch(build(...parts)).includes('shown['), parts.join());
});

test('a reading can be shown and switch something too', () => {
  const s = build('oled', 'dht22', 'relay'), at = k => Object.keys(s.cfg).find(g => s.cfg[g].part === k);
  const x = tidy(link(s, at('relay'), at('dht22'), { rule: { read: 'dht22-temp', above: true, on: 28, off: 26 } })), code = sketch(x);
  assert.match(code, new RegExp(`check${at('relay')}\\(dhtTemperature\\);`));
  assert.match(code, /shown\[0\] = dhtTemperature;/);
  assert.equal(code.match(/float dhtTemperature = NAN;/g).length, 1);
});

test('the firmware is told what to show', () => {
  const s = build('oled', 'dht22', 'bme280'), g = +Object.keys(s.cfg).find(g => s.cfg[g].part === 'dht22');
  assert.deepEqual(steps(s).filter(x => x[0] === STEP.show).map(x => x.slice(0, 4)), shown(s).map(x => [STEP.show, x.by === g ? g : 0, { 'dht22-temp': 0, 'dht22-hum': 1, 'bme280-temp': 2, 'bme280-hum': 3 }[x.read], 1]));
  assert.ok(!steps(build('oled')).some(x => x[0] === STEP.show));
});

test('the ESPHome file shows the same readings', () => {
  const y = esphome(build('oled', 'bme280'));
  assert.match(y, /name: "BME280 temperature"\n +id: shown0\n/);
  assert.match(y, /name: "BME280 humidity"\n +id: shown1\n/);
  assert.match(y, /isnan\(id\(shown0\)\.state\)/);
  assert.equal(y.match(/- timeout: 95s/g).length, 2, 'an old reading goes to dashes');
  assert.ok(y.includes('"%.0f %%"'));
  assert.ok(!y.includes('It works!'));
  assert.match(esphome(build('oled', 'ina219')), /id\(shown1\)\.state \* 1000/, 'ESPHome measures current in A');
  assert.match(esphome(build('oled')), /It works!/);
});

test('the page draws what the display would show', () => {
  let s = build('oled', 'bme280');
  const by = shown(s)[0].by;
  s = sense(s, by, 'bme280-temp', 23.4);
  assert.equal(screenText(s), 'Temp 23.4 C, Humidity 45 %');
  assert.match(screenSvg(s), />23\.4</);
  assert.equal(screenText(build('oled')), 'It works!');
  assert.equal(screenText(build('bme280')), null);
});
