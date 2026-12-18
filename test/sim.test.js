import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, DEFAULT, GROUPS, PIN_COLORS } from '../src/boards.js';
import { ABOUT, specsFor } from '../src/about.js';
import { blank, level, led, blinking, reset, warnings, wiring, sketch, restore, modesFor, configure, initial, presets, connections } from '../src/sim.js';

const S = (cfg, o = {}) => ({ board: DEFAULT, cfg, boot: false, run: 'normal', ...o });
const on = (board, cfg, o) => S(cfg, { board, ...o });
const gpios = (id, k) => Object.values(BOARDS[id].pins).filter(GROUPS[k][1]).map(p => p.gpio);
const each = fn => Object.keys(BOARDS).forEach(id => fn(id, BOARDS[id]));

test('every header has the right number of pins and no GPIO twice', () => {
  const total = { 'esp32-devkit-v1': 30, 'esp32-devkitc-v4': 38, 'esp32-cam': 16, 'lolin-s2-mini': 32, 'esp32-s3-devkitc-1': 44, 'xiao-esp32s3': 14, 'esp32-c3-supermini': 16, 'xiao-esp32c3': 14, 'esp32-c3-devkitm-1': 30, 'esp32-c6-devkitc-1': 32, 'xiao-esp32c6': 14, 'esp32-s3-supermini': 18, 'esp32-s3-zero': 18, 'lolin-c3-mini': 16, 'esp32-c6-supermini': 20 };
  assert.deepEqual(Object.keys(BOARDS).sort(), Object.keys(total).sort());
  each((id, b) => {
    const all = [...b.left, ...b.right, ...b.extra], io = all.filter(p => !b.pins[p].power);
    assert.equal(b.left.length, b.right.length, id);
    assert.equal(b.left.length * 2, total[id], id);
    assert.equal(new Set(io).size, io.length, id);
    assert.ok(io.every(p => Number.isInteger(+p)), id);
  });
});
test('buses, LEDs and examples only use pins the board has', () => each((id, b) => {
  const named = [...Object.values(b.bus).flatMap(Object.values), ...b.leds.map(l => l.gpio), ...b.demo.filter(x => x !== null), ...Object.keys(b.labels ?? {}), ...Object.keys(b.notes ?? {}), ...Object.values(b.console ?? {})];
  for (const g of named) assert.ok(b.pins[g], `${id} GPIO${g}`);
  assert.equal(b.leds.length, b.draw.leds.length, id);
  for (const [name, [, cfg]] of Object.entries(presets(id))) {
    for (const [g, c] of Object.entries(cfg)) assert.ok(modesFor(b.pins[g]).includes(c.mode), `${id} ${name} GPIO${g} ${c.mode}`);
    assert.deepEqual(restore({ cfg }, id).cfg, cfg, `${id} ${name}`);
    const bad = warnings(on(id, cfg)).filter(([, t]) => !t.startsWith('I2C needs pull-up'));
    assert.deepEqual(bad, [], `${id} ${name}`);
  }
}));
test('every pin has a note and every mode makes a sketch', () => each((id, b) => {
  for (const [g, p] of Object.entries(b.pins)) {
    assert.ok(p.note, `${id} ${g}`);
    for (const m of modesFor(p)) {
      const s = on(id, { [g]: configure(m, p) });
      assert.ok(level(s, g).text, `${id} ${g} ${m}`);
      assert.doesNotMatch(sketch(s) + warnings(s).join(), /undefined|NaN/, `${id} ${g} ${m}`);
    }
  }
}));
test('pin groups match the C3', () => {
  assert.deepEqual(gpios(DEFAULT, 'adc'), [0, 1, 2, 3, 4]);
  assert.deepEqual(gpios(DEFAULT, 'wake'), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(gpios(DEFAULT, 'strap'), [2, 8, 9]);
  assert.deepEqual(gpios(DEFAULT, 'jtag'), [4, 5, 6, 7]);
  assert.deepEqual(gpios(DEFAULT, 'easy'), [0, 1, 3, 10]);
});
test('analog channels match Espressif’s tables', () => {
  const a = (id, g) => BOARDS[id].pins[g].adc;
  assert.equal(a('esp32-devkit-v1', 36), 'ADC1_CH0');
  assert.equal(a('esp32-devkit-v1', 35), 'ADC1_CH7');
  assert.equal(a('esp32-devkit-v1', 13), 'ADC2_CH4');
  assert.equal(a('esp32-devkit-v1', 25), 'ADC2_CH8');
  assert.equal(a('esp32-s3-devkitc-1', 4), 'ADC1_CH3');
  assert.equal(a('esp32-s3-devkitc-1', 20), 'ADC2_CH9');
  assert.equal(a('esp32-c6-devkitc-1', 6), 'ADC1_CH6');
  assert.equal(a('esp32-c6-devkitc-1', 7), undefined);
});
test('limits: C3 GPIO5 has no analog, ESP32 GPIO34 is input only, flash pins are off limits', () => {
  assert.ok(!modesFor(BOARDS[DEFAULT].pins[5]).includes('analog'));
  const p = BOARDS['esp32-devkit-v1'].pins[34];
  assert.deepEqual(modesFor(p), ['off', 'input', 'analog']);
  assert.equal(configure('input', p).pull, 'none');
  assert.equal(restore({ cfg: { 34: { mode: 'input', pull: 'up', ext: 'open' } } }, 'esp32-devkit-v1').cfg[34].pull, 'none');
  for (const g of [6, 7, 8, 9, 10, 11]) assert.deepEqual(modesFor(BOARDS['esp32-devkitc-v4'].pins[g]), []);
});
test('LEDs follow each board’s wiring', () => {
  assert.equal(led(S({ 8: { mode: 'output', value: 0 } })), 1);
  assert.equal(led(S({ 8: { mode: 'output', value: 1 } })), 0);
  assert.equal(led(S({ 8: { mode: 'pwm', duty: 25, freq: 5000 } })), 0.75);
  assert.equal(led(S({})), 0);
  assert.equal(led(on('esp32-devkit-v1', { 2: { mode: 'output', value: 1 } })), 1);
  assert.equal(led(on('esp32-cam', { 33: { mode: 'output', value: 0 } }), 1), 1);
  assert.equal(led(on('esp32-s3-devkitc-1', { 38: { mode: 'output', value: 1 } })), 0);
  assert.equal(led(on('esp32-s3-devkitc-1', { 38: { mode: 'rgb', color: 'red' } })), 1);
  assert.equal(led(on('xiao-esp32c3', {})), 0);
});
test('external signal beats the pull resistor', () => {
  assert.equal(level(S({ 3: { mode: 'input', pull: 'up', ext: 'low' } }), '3').text, 'Low');
  assert.equal(level(S({ 3: { mode: 'input', pull: 'none', ext: 'open' } }), '3').text, 'Floating');
});
test('reset picks the boot mode', () => {
  const held = ext => ({ mode: 'input', pull: 'none', ext });
  assert.equal(reset(S({})).run, 'normal');
  assert.equal(reset(S({}, { boot: true })).run, 'download');
  assert.equal(reset(S({ 8: held('low') }, { boot: true })).run, 'invalid');
  // a driven output is released at reset
  assert.equal(reset(S({ 9: { mode: 'output', value: 0 } })).run, 'normal');
  assert.equal(reset(on('esp32-devkit-v1', { 2: held('high') }, { boot: true })).run, 'invalid');
  assert.equal(reset(on('esp32-devkit-v1', { 2: held('low') }, { boot: true })).run, 'download');
  assert.equal(reset(on('esp32-cam', { 0: held('low') })).run, 'download');
});
test('warnings cover PWM channels, I2C pairs, ADC and boot pins', () => {
  const pwm = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(g => [g, { mode: 'pwm', duty: 50, freq: 5000 }]));
  assert.match(warnings(S(pwm))[0][1], /6 PWM channels/);
  assert.match(warnings(S({ 8: { mode: 'bus' } }))[0][1], /both/);
  assert.match(warnings(S({ 0: { mode: 'analog', mv: 3000 } }))[0][1], /2\.5 V/);
  assert.match(warnings(on('esp32-devkit-v1', { 13: { mode: 'analog', mv: 100 } }))[0][1], /Wi-Fi/);
  assert.match(warnings(on('esp32-devkit-v1', { 12: { mode: 'input', pull: 'none', ext: 'high' } }))[0][1], /flash voltage/);
  assert.match(warnings(on('esp32-devkit-v1', { 1: { mode: 'output', value: 1 } }))[0][1], /serial monitor/);
});
test('sketch reflects the configuration', () => {
  const c = sketch(initial());
  for (const x of ['ledcAttach(3, 5000, 12);', 'analogReadMilliVolts(0)', 'pinMode(10, INPUT_PULLUP);', 'digitalWrite(8, LOW);  // onboard LED on', '%d\\n"']) assert.ok(c.includes(x), x);
  assert.ok(sketch(initial(DEFAULT, 'spi')).includes('SPI.begin(4, -1, 6, 7);'));
  assert.ok(sketch(initial(DEFAULT, 'i2c')).includes('Wire.begin(8, 9);'));
  assert.ok(sketch(initial('esp32-devkit-v1', 'i2c')).includes('Wire.begin(21, 22);'));
  assert.ok(sketch(initial('xiao-esp32c6', 'spi')).includes('SPI.begin(19, -1, 18, -1);'));
  assert.ok(sketch(initial('esp32-c6-devkitc-1', 'led')).includes('rgbLedWrite(8, 0, 0, 64);'));
});
test('blinking LEDs and pins', () => {
  each((id, b) => assert.ok(presets(id).blink, id));
  const c3 = sketch(initial(DEFAULT, 'blink'));
  assert.ok(c3.includes('digitalWrite(8, millis() / 500 % 2 ? HIGH : LOW);  // onboard LED blinks'), c3);
  assert.doesNotMatch(c3, /delay\(/);
  const rgb = sketch(initial('esp32-c6-devkitc-1', 'blink'));
  assert.ok(rgb.includes('bool lit8 = false;') && rgb.includes('rgbLedWrite(8, 0, 0, lit8 ? 64 : 0);'), rgb);
  assert.ok(sketch(initial('esp32-cam', 'blink')).includes('digitalWrite(33,'), 'the CAM blinks its small red LED, not the flash');
  const s = S({ 8: { mode: 'output', value: 0, blink: 125 }, 10: { mode: 'input', pull: 'up', ext: 'open' } });
  assert.equal(level(s, '8').text, 'Blinking');
  assert.equal(led(s), 1);
  assert.equal(blinking(s), 125);
  assert.equal(blinking(S({ 8: { mode: 'output', value: 0 } })), 0);
  const both = sketch(s);
  assert.ok(both.includes('if (millis() - printed >= 500) {') && !both.includes('delay('), 'readings print on a timer so the blink keeps going');
  assert.equal(restore({ cfg: { 8: { mode: 'output', value: 0, blink: 125 } } }).cfg[8].blink, 125);
  assert.equal(restore({ cfg: { 8: { mode: 'output', value: 0, blink: 7 } } }).cfg[8].blink, undefined);
  assert.equal(restore({ cfg: { 3: { mode: 'pwm', duty: 50, freq: 5000, blink: 500 } } }).cfg[3].blink, undefined);
});
test('the part examples mark one real header pin for each wire', () => {
  each((id, b) => {
    for (const k of ['d4184', 'veml7700']) {
      if (!presets(id)[k]) continue;
      const c = connections(initial(id, k));
      assert.equal(c.pins.length, k === 'd4184' ? 2 : 4, `${id} ${k}`);
      assert.equal(new Set(c.pins.map(p => p.slot)).size, c.pins.length, `${id} ${k} uses each pin once`);
      for (const { id: pin, slot } of c.pins) { const [side, i] = slot.split('-'); assert.equal(b[side][i], pin, `${id} ${k} ${slot}`); }
    }
  });
  assert.deepEqual(connections(initial(DEFAULT, 'd4184')), { part: 'D4184 module', pins: [{ id: '3', to: 'PWM', slot: 'right-4' }, { id: 'GND', to: 'GND', slot: 'right-1' }] });
  // With several GND pins, the one nearest the signal pin is marked.
  assert.equal(connections(initial('esp32-c3-devkitm-1', 'd4184')).pins[1].slot, 'right-9');
  assert.equal(connections(initial(DEFAULT, 'blink')), null);
});
test('the D4184 example switches one module on and off, starting off', () => {
  each((id, b) => {
    const s = initial(id, 'd4184'), [[g, c], ...rest] = Object.entries(s.cfg);
    assert.equal(rest.length, 0, id);
    assert.deepEqual(c, { mode: 'output', value: 0, blink: 2000, part: 'd4184' }, id);
    assert.ok(!b.pins[g].strap && !b.pins[g].led && !b.pins[g].console, `${id} GPIO${g} is safe to switch a load from`);
    assert.ok(wiring(s).some(([w, t]) => w === +g && /VIN\+/.test(t)), `${id} says how to wire it`);
    assert.deepEqual(restore(s, id).cfg, s.cfg, `${id} survives a reload`);
  });
  assert.deepEqual(wiring(initial(DEFAULT, 'blink')), []);
  const c = sketch(initial(DEFAULT, 'd4184'));
  for (const x of ['Serial.begin(115200);', 'pinMode(3, OUTPUT);\n  digitalWrite(3, LOW);', 'if (millis() / 2000 % 2 != load3) {', 'digitalWrite(3, load3 ? HIGH : LOW);', '"D4184 on GPIO3: ON" : "D4184 on GPIO3: OFF"']) assert.ok(c.includes(x), `${x}\n${c}`);
  assert.doesNotMatch(c, /delay\(|Running:/);
  assert.equal(restore({ cfg: { 3: { mode: 'output', value: 0, part: 'nope' } } }).cfg[3].part, undefined);
  assert.equal(restore({ cfg: { 3: { mode: 'pwm', duty: 50, freq: 5000, part: 'd4184' } } }).cfg[3].part, undefined);
});
test('the VEML7700 example reads light in lux, on every board with I2C', () => {
  each((id, b) => {
    const p = presets(id).veml7700;
    assert.equal(!!p, !!b.bus.I2C, id);
    if (!p) return;
    const s = initial(id, 'veml7700'), { SDA, SCL } = b.bus.I2C;
    assert.deepEqual(s.cfg, { [SDA]: { mode: 'bus', part: 'veml7700' }, [SCL]: { mode: 'bus' } }, id);
    assert.ok(wiring(s).some(([g, t]) => g === SDA && t.includes(`GPIO${SDA} to SDA and GPIO${SCL} to SCL`)), id);
    assert.deepEqual(restore(s, id).cfg, s.cfg, `${id} survives a reload`);
  });
  const c = sketch(initial(DEFAULT, 'veml7700'));
  // Gain 1/8 at 100 ms is 0x1000, sent low byte first, and 0.5376 lux a count (Vishay 84286 rev. 1.8 and 84323).
  for (const x of ['#include <Wire.h>', 'Wire.begin(8, 9);', 'Wire.beginTransmission(0x10);', 'Wire.write(0x00);  // low byte', 'Wire.write(0x10);  // high byte', 'counts * 0.5376', 'readLight();\n  delay(1000);']) assert.ok(c.includes(x), `${x}\n${c}`);
  assert.doesNotMatch(c, /scanI2C|Running:/);
  // Without the clock pin there is no bus to read from.
  assert.doesNotMatch(sketch(S({ 8: { mode: 'bus', part: 'veml7700' } })), /readLight/);
  assert.equal(restore({ cfg: { 8: { mode: 'bus', part: 'd4184' } } }).cfg[8].part, undefined);
});
test('I2C setups scan the bus and print what answers', () => {
  const c = sketch(initial(DEFAULT, 'i2c'));
  for (const x of ['void scanI2C() {', 'Scanning I2C (SDA GPIO8, SCL GPIO9)', 'Wire.endTransmission() == 0', 'scanI2C();\n  delay(3000);']) assert.ok(c.includes(x), x);
  assert.doesNotMatch(c, /Running:/, 'the scan shows it is alive, so no status line');
  assert.ok(sketch(initial('esp32-devkit-v1', 'i2c')).includes('SDA GPIO21, SCL GPIO22'));
  const busy = sketch(S({ 8: { mode: 'bus' }, 9: { mode: 'bus' }, 0: { mode: 'analog', mv: 1000 }, 3: { mode: 'output', value: 1, blink: 500 } }));
  assert.ok(busy.includes('if (millis() - scanned >= 3000) {') && busy.includes('if (millis() - printed >= 500) {') && !busy.includes('delay('), busy);
  assert.doesNotMatch(sketch(initial(DEFAULT, 'spi')), /scanI2C/);
});
test('the S3-DevKitC-1 lights its RGB LED on both versions’ pins', () => {
  for (const k of ['led', 'blink', 'mixed']) assert.match(sketch(initial('esp32-s3-devkitc-1', k)), /rgbLedWrite\(48, .*version 1\.0 boards/, k);
  const busy = on('esp32-s3-devkitc-1', { 38: { mode: 'rgb', color: 'red' }, 48: { mode: 'output', value: 1 } });
  assert.doesNotMatch(sketch(busy), /rgbLedWrite\(48/);
  assert.match(warnings(busy)[0][1], /GPIO48 is in use/);
  assert.doesNotMatch(sketch(initial('esp32-c6-devkitc-1', 'led')), /rgbLedWrite\(48/);
});
test('the Wi-Fi signal example scans without joining a network', () => {
  each(id => assert.ok(presets(id).wifi, id));
  const s = initial(DEFAULT, 'wifi');
  assert.equal(s.wifi, true);
  assert.deepEqual(s.cfg, {});
  const c = sketch(s);
  for (const x of ['#include <WiFi.h>', 'Serial.begin(115200);', 'WiFi.mode(WIFI_STA);', 'WiFi.scanNetworks(true);', 'WiFi.RSSI(i)', 'checkWiFi();']) assert.ok(c.includes(x), x);
  assert.doesNotMatch(c, /WiFi\.begin|password|delay\(/, 'never joins a network and never pauses');
  assert.doesNotMatch(sketch(initial(DEFAULT, 'blink')), /WiFi/);
  assert.equal(restore({ cfg: {}, wifi: true }).wifi, true);
  assert.equal(restore({ cfg: {}, wifi: 'yes' }).wifi, false);
  assert.equal(initial(DEFAULT, 'blink').wifi, false);
});
test('the Bluetooth example lists devices without connecting, and the S2 has none', () => {
  each((id, b) => assert.equal(!!presets(id).ble, b.chip !== 'ESP32-S2', id));
  const s = initial(DEFAULT, 'ble');
  assert.equal(s.ble, true);
  assert.equal(s.wifi, false);
  const c = sketch(s);
  for (const x of ['#include <BLE.h>', 'Serial.begin(115200);', 'BLE.begin();', 'scan.start(4000);', 'getRSSI()', 'checkBluetooth();']) assert.ok(c.includes(x), x);
  assert.doesNotMatch(c, /\.connect\(|createClient|delay\(|WiFi/, 'never connects and never pauses');
  assert.doesNotMatch(sketch(initial(DEFAULT, 'blink')), /BLE/);
  // A saved Bluetooth scan on a board without Bluetooth is dropped, and draws nothing if forced.
  assert.equal(restore({ cfg: {}, ble: true }).ble, true);
  assert.equal(restore({ cfg: {}, ble: true }, 'lolin-s2-mini').ble, false);
  assert.doesNotMatch(sketch(on('lolin-s2-mini', {}, { ble: true })), /BLE/);
  // Both scans together outgrow the default partition on the ESP32 and C6, so say so there.
  const both = (id) => warnings(on(id, {}, { ble: true, wifi: true })).some(([, t]) => /Huge APP/.test(t));
  assert.ok(both('esp32-devkitc-v4'));
  assert.ok(both('esp32-c6-devkitc-1'));
  assert.ok(!both(DEFAULT));
  assert.ok(!warnings(on('esp32-devkitc-v4', {}, { ble: true })).length);
});
test('restore drops anything invalid', () => {
  assert.deepEqual(restore({ cfg: { 5: { mode: 'analog' }, 99: { mode: 'output' }, 3: { mode: 'pwm', duty: 900, freq: 7 } } }).cfg, { 3: { mode: 'pwm', duty: 50, freq: 5000 } });
});
test('every board has specs, uses, pros and cons', () => {
  assert.deepEqual(Object.keys(ABOUT).sort(), Object.keys(BOARDS).sort());
  each((id, b) => {
    const a = ABOUT[id];
    assert.ok(a.best && a.uses.length && a.pros.length > 1 && a.cons.length > 1, id);
    for (const k of ['Processor', 'Working memory', 'Wireless', 'Flash', 'USB']) assert.ok(specsFor(b)[k], `${id} ${k}`);
  });
});

test('every pin group button explains itself', () => {
  for (const [k, [, , about]] of Object.entries(GROUPS)) assert.ok(about?.length > 40, `${k} has no explanation`);
});

test('pin colours match what each pin is for', () => {
  for (const b of Object.values(BOARDS)) for (const [id, p] of Object.entries(b.pins)) {
    assert.ok(PIN_COLORS[p.color], `${b.id} ${id} has no colour`);
    assert.equal(p.color === 'black', id === 'GND', `${b.id} ${id}`);
    assert.equal(p.color === 'red', !!p.power && id !== 'GND' && /V/.test(p.text), `${b.id} ${id}`);
    if (p.strap || p.reserved) assert.equal(p.color, 'yellow', `${b.id} ${id}`);
  }
  const c3 = BOARDS['esp32-c3-supermini'].pins;
  assert.deepEqual(['5V', 'GND', 3, 4, 9].map(id => c3[id].color), ['red', 'black', 'green', 'blue', 'yellow']);
});

test('a board whose RGB LED takes its colours in another order says so in the sketch', () => {
  const rgb = (id, g) => { const s = blank(id); s.cfg[g] = { ...s.cfg[g], mode: 'rgb', color: 'red' }; return sketch(s); };
  assert.match(rgb('esp32-s3-zero', 21), /rgbLedWriteOrdered\(21, LED_COLOR_ORDER_RGB, \d+, 0, 0\);/);
  assert.match(rgb('esp32-s3-supermini', 48), /rgbLedWrite\(48, \d+, 0, 0\);/);
});
