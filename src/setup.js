// A setup as data, for the ready-built firmware that runs any setup (made by
// scripts/runner.js). It's written to flash beside that firmware, which reads it
// when it starts. The layout, with the low byte of each number first:
//   'FFS1', how many steps (2 bytes), how long the text is (2 bytes), the steps,
//   the text, then a CRC-32 of everything before it.
// A step is 8 bytes: what to do, which pin, then three numbers, a, b and c.
// The text is what the sketch's “Running: …” line says, if it has one.
import { PARTS, partsOf } from './parts.js';
import { READS, partOf, toRaw } from './readings.js';
import { COLORS, FREQS, blinks, boardOf, compose, controls, driven, followers, inBus, list, matterThings, motorAt, motors, onLow, otherWay, sensors, shared, shown, switches, testing } from './sim.js';

export const STEP = { i2c: 1, spi: 2, uart: 3, output: 4, load: 5, rgb: 6, input: 7, pwm: 8, analog: 9, dht22: 10, device: 11, wifi: 12, ble: 13, control: 14, link: 15, motor: 16, sense: 17, rule: 18, lock: 19, show: 20, share: 21, matter: 22, app: 23 };
export const KINDS = ['light', 'plug', 'temp', 'hum']; // what an 'app' step is, by its number
// What runs on the I2C bus, by the number in a 'device' step, in the order the
// sketch runs them. Only ever add to the end, or the firmware has to be rebuilt.
export const DEVICES = ['scan', 'bme280', 'oled', 'veml7700', 'aht20', 'bh1750', 'mpu6050', 'ina219'];
export const ORDERS = [undefined, 'RGB']; // RGB LED colour orders, with the usual one first
export const MAX_STEPS = 96, MAX_TEXT = 1000;
// Where the setup goes: the start of the data partition in the “Huge APP” layout.
export const SETUP_AT = 0x310000;
const NONE = 0xffff;
export const LINKED = 0xffff; // in place of how often an RGB LED blinks: something else switches it

// The steps in a setup, in the order its sketch does them.
export function steps(s) {
  const b = boardOf(s), { I2C, SPI, UART } = b.bus, out = [], at = new Map(), pairs = new Set(), links = new Map(), use = g => g !== undefined && inBus(s, g) ? g : NONE;
  const add = (op, pin = 0, a = 0, bb = 0, c = 0) => out.push([STEP[op], pin, a, bb, c]);
  const i2c = I2C && inBus(s, I2C.SDA) && inBus(s, I2C.SCL);
  if (i2c) add('i2c', I2C.SDA, I2C.SCL);
  if (SPI && inBus(s, SPI.SCK)) add('spi', SPI.SCK, use(SPI.MISO), use(SPI.MOSI), use(SPI.SS));
  if (UART && (inBus(s, UART.RX) || inBus(s, UART.TX))) add('uart', 0, use(UART.RX), use(UART.TX));
  for (const [g, c] of list(s)) {
    const l = b.pins[g].led, every = blinks(c) ? c.blink : 0;
    at.set(g, out.length);
    const motor = motors(s).find(m => m.g === g), m = motor ?? motorAt(s, g), test = m && testing(s, m);
    if (test && !motor) continue;
    if (test) add('motor', m.in1, m.in2, test);
    if (c.part === 'dht22') add('dht22', g);
    else if (switches(c)) add('load', g, 0, every);
    else if (c.mode === 'output') add('output', g, c.value, every);
    else if (c.mode === 'rgb') {
      const [r, gr, bl] = COLORS[c.color], order = b.leds.find(x => x.rgb && x.gpio === g)?.order;
      for (const pin of [g, ...(l?.also !== undefined && (s.cfg[l.also]?.mode ?? 'off') === 'off' ? [l.also] : [])]) add('rgb', pin, r << 8 | gr, bl << 8 | ORDERS.indexOf(order), driven(s, g) ? LINKED : every);
      if (out.length - at.get(g) > 1) pairs.add(g);
    } else if (c.mode === 'input') add('input', g, ['none', 'up', 'down'].indexOf(c.pull));
    else if (c.mode === 'pwm') add('pwm', g, c.freq, FREQS[c.freq], Math.round(c.duty / 100 * (2 ** FREQS[c.freq] - 1)));
    else if (c.mode === 'analog') add('analog', g);
  }
  // Each input that controls something, then what it controls: the step that sets
  // that output up, 1 to toggle plus 2 if the next step is the same LED, and how long it stays on.
  for (const [by, outs] of controls(s)) {
    add('control', by, onLow(s.cfg[by]) ? 1 : 0);
    const i = out.length - 1;
    for (const [g, l] of outs) links.set(g, out.length), add('link', at.get(g), (l.toggle ? 1 : 0) | (pairs.has(g) ? 2 : 0), l.stay, i);
  }
  // Each reading that controls something: the sensor's pin (0 on the I2C bus) and the reading's number. Then what
  // it controls: the step that sets that output up, the levels that switch it on and off, and 1 for above plus 2 if
  // the next step is the same LED.
  for (const { by, part } of sensors(s)) {
    let last = null;
    for (const [g, r] of followers(s, by, part)) {
      if (r.read !== last) add('sense', PARTS[part]?.i2c ? 0 : by, READS.indexOf(last = r.read));
      add('rule', at.get(g), toRaw(r.read, r.on), toRaw(r.read, r.off), (r.above ? 1 : 0) | (pairs.has(g) ? 2 : 0));
    }
  }
  // A motor's two directions, by the steps that set them up: only one can be on.
  for (const m of motors(s)) if (otherWay(s, m.in1) !== null) add('lock', 0, at.get(m.in1), at.get(m.in2));
  // What the display shows, a row each: the sensor's pin (0 on the I2C bus), the reading's number, and whether to say which sensor it is.
  for (const x of shown(s)) add('show', PARTS[partOf(x.read)]?.i2c ? 0 : x.by, READS.indexOf(x.read), x.from ? 1 : 0);
  // What's shared over ESP-NOW: its number, then the step that switches it.
  shared(s).forEach((g, i) => add('share', i, links.get(g)));
  // Matter: get ready, then each thing the app gets (its sensor's pin, what it is, the step that switches it or its reading, its number), then start.
  const things = matterThings(s);
  if (things.length) {
    add('matter');
    things.forEach((x, i) => add('app', x.g !== undefined || PARTS[partOf(x.read)].i2c ? 0 : x.by, KINDS.indexOf(x.kind), x.g !== undefined ? links.get(x.g) : READS.indexOf(x.read), i));
    add('matter', 1);
  }
  if (s.wifi) add('wifi');
  if (s.ble && b.c.ble) add('ble');
  if (i2c) {
    const on = partsOf(s.cfg[I2C.SDA]).filter(k => PARTS[k].i2c);
    DEVICES.forEach((k, i) => { if (on.length ? on.includes(k) : k === 'scan') add('device', i); });
  }
  return out;
}

export function crc32(bytes) {
  let crc = ~0;
  for (const x of bytes) { crc ^= x; for (let i = 0; i < 8; i++) crc = crc >>> 1 ^ (crc & 1 ? 0xedb88320 : 0); }
  return ~crc >>> 0;
}

export function encode(s) {
  const all = steps(s), text = new TextEncoder().encode(compose(s).doing.join(', '));
  if (all.length > MAX_STEPS || text.length > MAX_TEXT) throw new RangeError('This setup is too big');
  const size = 8 + all.length * 8 + text.length, out = new Uint8Array(Math.ceil((size + 4) / 4) * 4).fill(0xff), v = new DataView(out.buffer);
  out.set(new TextEncoder().encode('FFS1'));
  v.setUint16(4, all.length, true);
  v.setUint16(6, text.length, true);
  all.forEach(([op, pin, ...abc], i) => { out[8 + i * 8] = op; out[9 + i * 8] = pin; abc.forEach((x, j) => v.setUint16(10 + i * 8 + j * 2, x, true)); });
  out.set(text, 8 + all.length * 8);
  v.setUint32(size, crc32(out.subarray(0, size)), true);
  return out;
}

// Which firmware a setup needs. Wi-Fi, ESP-NOW and Bluetooth make it four times the size, so they're in
// one of their own, and Matter leaves no room for anything else.
export const kindOf = s => matterThings(s).length ? 'matter' : s.wifi || shared(s).length || (s.ble && boardOf(s).c.ble) ? 'radio' : 'basic';
