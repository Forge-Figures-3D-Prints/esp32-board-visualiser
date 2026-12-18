import test from 'node:test';
import assert from 'node:assert/strict';
import { readings, plot, range, SPAN } from '../src/plot.js';
import { likely, scanReader } from '../src/i2c.js';

const r = l => readings(l).map(x => [x.name, x.value, x.unit]);
test('finds the numbers this page’s sketches print', () => {
  assert.deepEqual(r('GPIO0: 1650'), [['GPIO0', 1650, '']]);
  assert.deepEqual(r('Light: 123.4 lux (indoor light)'), [['Light', 123.4, 'lux']]);
  assert.deepEqual(r('   -48 dBm  excellent  Home: 2 (channel 6)'), [['Home: 2 (channel 6)', -48, 'dBm']]);
  assert.deepEqual(r('   -90 dBm  very weak  (channel 11)'), [['(no name) (channel 11)', -90, 'dBm']]);
  assert.deepEqual(r('   -60 dBm  good       aa:bb:cc:dd:ee:ff  Watch'), [['Watch', -60, 'dBm']]);
  assert.deepEqual(r('   -60 dBm  good       aa:bb:cc:dd:ee:ff  (no name)'), [['aa:bb:cc:dd:ee:ff', -60, 'dBm']]);
});
test('finds numbers in other sketches', () => {
  assert.deepEqual(r('a:1,b:-2.5'), [['a', 1, ''], ['b', -2.5, '']]);
  assert.deepEqual(r('Temperature: 23.4 °C, Humidity = 45%'), [['Temperature', 23.4, '°C'], ['Humidity', 45, '%']]);
});
test('leaves text and the boot log alone', () => {
  for (const l of ['rst:0x1 (POWERON),boot:0xc (SPI_FAST_FLASH_BOOT)', 'mode:DIO, clock div:1', 'load:0x3fcd5820,len:0x1174', 'entry 0x403cc710', 'Build:Feb  7 2021',
    'Running: GPIO3 PWM 50%', 'D4184 on GPIO3: ON', '  Device at 0x3C', '  2 found', 'Scanning I2C (SDA GPIO8, SCL GPIO9)...', '3 Wi-Fi networks found:', 'Time: 12:30', 'Version: 1.0.6', 'Address: 0x10']) assert.deepEqual(r(l), [], l);
});
test('keeps two minutes, reads lines that arrive in pieces, and limits long scans', () => {
  const p = plot();
  p.add('GPIO0: 12', 0); p.add('34\nGPIO0: 5\r\n', 10);
  assert.deepEqual(p.series.get('GPIO0').points, [[10, 1234], [10, 5]]);
  p.add('x: 1\n', SPAN + 100);
  assert.ok(!p.series.has('GPIO0'));
  for (let i = 0; i < 2; i++) for (let n = 1; n <= 9; n++) p.add(`  -${40 + n} dBm  good       net${n} (channel 1)\n`, SPAN + 200 + i);
  assert.deepEqual(p.shown().map(s => s.name), [1, 2, 3, 4, 5, 6].map(n => `net${n} (channel 1)`));
});
test('chart ranges are round and hold every value', () => {
  const of = (v, unit = '') => range({ unit, points: v.map((x, i) => [i, x]) });
  assert.deepEqual(of([0, 1, 0]), [0, 1]);
  assert.deepEqual(of([1612, 1688]), [1610, 1690]);
  assert.deepEqual(of([5, 5]), [4, 6]);
  assert.deepEqual(of([0, 0]), [0, 1]);
  assert.deepEqual(of([-60], 'dBm'), [-100, -20]);
  for (const v of [[0.1, 0.2], [-3.3, 7], [99999, 100001], [7, 7.0001]]) { const [a, b] = of(v); assert.ok(a <= v[0] && b >= v[1] && a < b, `${v} in ${a} to ${b}`); }
});
test('names what is on the I2C bus, from the latest scan', () => {
  assert.match(likely(0x3c), /OLED/);
  assert.match(likely(0x10), /VEML7700/);
  assert.equal(likely(0x03), null);
  const read = scanReader();
  read('Scanning I2C (SDA GPIO8, SCL GPIO9)...');
  assert.deepEqual(read('  Device at 0x3C'), [0x3c]);
  assert.deepEqual(read('  Device at 0x76'), [0x3c, 0x76]);
  assert.equal(read('  2 found'), null);
  read('Scanning I2C (SDA GPIO8, SCL GPIO9)...');
  assert.deepEqual(read('  Device at 0x76'), [0x76]);
  assert.deepEqual(read('  Nothing found. Check the wiring and the pull-up resistors.'), []);
});
