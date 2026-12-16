import { PINS } from './pins.js';

export const FREQS = { 50: 14, 1000: 12, 5000: 12, 20000: 10 }; // Hz -> duty bits
const DEFAULTS = {
  off: {},
  output: { value: 1 },
  input: { pull: 'up', ext: 'open' },
  pwm: { duty: 50, freq: 5000 },
  analog: { mv: 1650 },
  bus: {},
};

export const modesFor = p => p.power ? [] :
  ['off', 'output', 'input', 'pwm', ...(p.adc ? ['analog'] : []), ...(p.bus ? ['bus'] : [])];
export const configure = mode => ({ mode, ...DEFAULTS[mode] });

export const PRESETS = {
  dimmer: ['Mixed demo', { 0: { mode: 'analog', mv: 1650 }, 3: { mode: 'pwm', duty: 50, freq: 5000 }, 8: { mode: 'output', value: 0 }, 10: { mode: 'input', pull: 'up', ext: 'open' } }],
  blink: ['Onboard LED', { 8: { mode: 'output', value: 0 } }],
  i2c: ['I2C sensor', { 8: { mode: 'bus' }, 9: { mode: 'bus' }, 3: { mode: 'output', value: 1 } }],
  spi: ['SPI display', { 4: { mode: 'bus' }, 6: { mode: 'bus' }, 7: { mode: 'bus' }, 10: { mode: 'output', value: 1 }, 3: { mode: 'pwm', duty: 80, freq: 5000 } }],
};
export const initial = (preset = 'dimmer') => ({ cfg: structuredClone(PRESETS[preset][1]), boot: false, run: 'normal' });

const cfgOf = (s, g) => s.cfg[g] ?? { mode: 'off' };

// v is the fraction of 3.3 V, or null when nothing drives the pin.
export function level(s, id) {
  const p = PINS[id];
  if (p.power) return { v: null, text: { '5V': '5 V', GND: '0 V', '3V3': '3.3 V' }[id], kind: 'power' };
  const c = s.run === 'normal' ? cfgOf(s, p.gpio) : { mode: 'off' };
  const high = { v: 1, text: 'High', kind: 'high' }, low = { v: 0, text: 'Low', kind: 'low' };
  if (p.gpio === 9 && s.boot && !['pwm', 'output'].includes(c.mode)) return low;
  if (c.mode === 'output') return c.value ? high : low;
  if (c.mode === 'pwm') return { v: c.duty / 100, text: `${c.duty}%`, kind: 'pwm' };
  if (c.mode === 'analog') return { v: c.mv / 3300, text: `${(c.mv / 1000).toFixed(2)} V`, kind: 'analog' };
  if (c.mode === 'bus') return { v: null, text: 'In use', kind: 'bus' };
  if (c.mode === 'input') {
    const r = c.ext === 'open' ? c.pull : c.ext;
    return r === 'up' || r === 'high' ? high : r === 'down' || r === 'low' ? low : { v: null, text: 'Floating', kind: 'float' };
  }
  return p.gpio === 9 ? { ...high, text: 'Pulled up' } : { v: null, text: 'Unused', kind: 'off' };
}

// The onboard LED sits between 3V3 and GPIO8, so it is active low.
export function led(s) {
  const l = level(s, '8');
  return ['high', 'low', 'pwm'].includes(l.kind) && cfgOf(s, 8).mode !== 'input' ? 1 - l.v : 0;
}

// At reset outputs are released, so only outside signals decide the boot mode.
export function reset(s) {
  const ext = g => cfgOf(s, g).mode === 'input' ? cfgOf(s, g).ext : 'open';
  const low9 = s.boot || ext(9) === 'low';
  return { ...s, run: !low9 ? 'normal' : ext(8) === 'low' ? 'invalid' : 'download' };
}

const list = s => Object.entries(s.cfg).filter(([, c]) => c.mode !== 'off').map(([g, c]) => [+g, c]);
const inBus = (s, g) => cfgOf(s, g).mode === 'bus';

export function warnings(s) {
  const w = [], pins = list(s), pwm = pins.filter(([, c]) => c.mode === 'pwm');
  if (pwm.length > 6) w.push([null, `The C3 has 6 PWM channels and ${pwm.length} pins are set to PWM.`]);
  if (inBus(s, 8) !== inBus(s, 9)) w.push([inBus(s, 8) ? 9 : 8, 'I2C needs both GPIO8 (SDA) and GPIO9 (SCL).']);
  if (inBus(s, 8) && inBus(s, 9)) w.push([8, 'I2C needs pull-up resistors, typically 4.7 kΩ to 3V3. The onboard LED flickers with bus traffic.']);
  if ([5, 6, 7].some(g => inBus(s, g)) && !inBus(s, 4)) w.push([4, 'SPI needs a clock. Set GPIO4 (SCK) to SPI as well.']);
  if (s.boot && ['output', 'pwm'].includes(cfgOf(s, 9).mode)) w.push([9, 'BOOT shorts GPIO9 to ground while the pin is an output. Do not do this on a real board.']);
  for (const [g, c] of pins) {
    if (g === 2 && c.mode === 'input' && (c.ext === 'low' || (c.ext === 'open' && c.pull === 'down'))) w.push([2, 'GPIO2 is read at reset. Keep it from being held low at power-up.']);
    if (g === 9 && c.mode === 'input' && c.ext === 'low') w.push([9, 'GPIO9 is held low, so the next reset will not start your sketch.']);
    if (c.mode === 'input' && c.ext === 'open' && c.pull === 'none') w.push([g, `GPIO${g} is floating, so its readings will be random. Add a pull-up or pull-down.`]);
    if (c.mode === 'analog' && c.mv > 2500) w.push([g, `GPIO${g} is above about 2.5 V, where the ADC stops being accurate. Use a voltage divider.`]);
  }
  return w;
}

export function sketch(s) {
  const top = [], setup = [], loop = [], pins = list(s);
  if (inBus(s, 8) && inBus(s, 9)) { top.push('#include <Wire.h>'); setup.push('Wire.begin(8, 9);  // SDA, SCL'); }
  if (inBus(s, 4)) {
    top.push('#include <SPI.h>');
    setup.push(`SPI.begin(4, ${inBus(s, 5) ? 5 : -1}, ${inBus(s, 6) ? 6 : -1}, ${inBus(s, 7) ? 7 : -1});  // SCK, MISO, MOSI, SS`);
  }
  if (inBus(s, 20) || inBus(s, 21)) setup.push(`Serial1.begin(115200, SERIAL_8N1, ${inBus(s, 20) ? 20 : -1}, ${inBus(s, 21) ? 21 : -1});  // RX, TX`);
  const read = (g, call) => loop.push(`Serial.printf("GPIO${g}: %d\\n", ${call});`);
  for (const [g, c] of pins) {
    if (c.mode === 'output') setup.push(`pinMode(${g}, OUTPUT);`, `digitalWrite(${g}, ${c.value ? 'HIGH' : 'LOW'});${g === 8 ? `  // onboard LED ${c.value ? 'off' : 'on'}` : ''}`);
    if (c.mode === 'input') { setup.push(`pinMode(${g}, ${{ up: 'INPUT_PULLUP', down: 'INPUT_PULLDOWN', none: 'INPUT' }[c.pull]});`); read(g, `digitalRead(${g})`); }
    if (c.mode === 'pwm') {
      const bits = FREQS[c.freq];
      setup.push(`ledcAttach(${g}, ${c.freq}, ${bits});`, `ledcWrite(${g}, ${Math.round(c.duty / 100 * (2 ** bits - 1))});  // ${c.duty}% duty`);
    }
    if (c.mode === 'analog') read(g, `(int)analogReadMilliVolts(${g})`);
  }
  if (loop.length) { setup.unshift('Serial.begin(115200);'); loop.push('delay(500);'); }
  const body = a => a.map(l => `  ${l}`).join('\n');
  return `${top.length ? top.join('\n') + '\n\n' : ''}void setup() {\n${body(setup)}${setup.length ? '\n' : ''}}\n\nvoid loop() {\n${body(loop)}${loop.length ? '\n' : ''}}\n`;
}

// Saved state comes from localStorage, so keep only what the simulator understands.
export function restore(raw) {
  const out = { cfg: {}, boot: false, run: 'normal' };
  if (!raw || typeof raw.cfg !== 'object' || !raw.cfg) return initial();
  const ok = {
    value: v => v === 0 || v === 1, duty: v => Number.isInteger(v) && v >= 0 && v <= 100, freq: v => Object.hasOwn(FREQS, v),
    mv: v => Number.isInteger(v) && v >= 0 && v <= 3300, pull: v => ['up', 'down', 'none'].includes(v), ext: v => ['open', 'high', 'low'].includes(v),
  };
  for (const [g, c] of Object.entries(raw.cfg)) {
    if (!Object.hasOwn(PINS, g) || !modesFor(PINS[g]).includes(c?.mode)) continue;
    const d = configure(c.mode);
    for (const k in d) if (k !== 'mode' && ok[k](c[k])) d[k] = c[k];
    out.cfg[g] = d;
  }
  return out;
}
