// The readings that can switch an output, such as “fan on above 28 °C”.
// Each belongs to a part, or to any analog pin. In a setup, the output's pin holds
// by (the sensor's GPIO, or SDA for an I2C part) and rule: { read, above, on, off }.
// on and off are the levels that switch it, with a gap between them so it can't
// chatter. above is true when it switches on at that level or higher.
//   unit, min, max, dp: what it's measured in, its range and its decimal places
//   on, gap, above: where a new rule starts
//   now, slide: the reading to try first, and how far its slider goes
//   value: the variable the sketch keeps it in
//   short, u: its name and unit on a display, which has only plain letters
//   scale, plus: how it's stored as a whole number in a link and on a board
// Its place in this list is its number there. Only ever add to the end.
import { partsOf } from './parts.js';

const T = { name: 'Temperature', short: 'Temp', unit: '°C', u: 'C', min: -40, max: 80, dp: 1, on: 28, gap: 1, above: true, now: 21, slide: [-10, 50], step: .5, scale: 10, plus: 100 };
const H = { name: 'Humidity', short: 'Humidity', unit: '%', u: '%', min: 0, max: 100, dp: 0, on: 60, gap: 5, above: true, now: 45, slide: [0, 100], step: 1, scale: 1, plus: 0 };
const L = { name: 'Light level', short: 'Light', unit: 'lux', u: 'lux', min: 0, max: 65000, dp: 0, on: 50, gap: 20, above: false, now: 300, slide: [0, 1000], step: 5, scale: 1, plus: 0 };
export const READINGS = {
  'dht22-temp': { ...T, value: 'dhtTemperature' },
  'dht22-hum': { ...H, value: 'dhtHumidity' },
  'bme280-temp': { ...T, value: 'climateTemperature' },
  'bme280-hum': { ...H, value: 'climateHumidity' },
  'aht20-temp': { ...T, value: 'ahtTemperature' },
  'aht20-hum': { ...H, value: 'ahtHumidity' },
  'veml7700-light': { ...L, value: 'lightLevel' },
  'bh1750-light': { ...L, value: 'luxLevel' },
  'ina219-volts': { name: 'Voltage', short: 'Voltage', unit: 'V', u: 'V', min: 0, max: 26, dp: 2, on: 11.5, gap: .5, above: false, now: 12.6, slide: [0, 26], step: .1, scale: 100, plus: 0, value: 'powerVoltage' },
  'ina219-amps': { name: 'Current', short: 'Current', unit: 'mA', u: 'mA', min: -3200, max: 3200, dp: 0, on: 500, gap: 50, above: true, now: 100, slide: [0, 3200], step: 10, scale: 1, plus: 3200, value: 'powerCurrent' },
  // The sketch reads an analog pin in mV, so that's how it compares them.
  'analog-volts': { name: 'Voltage', short: 'Voltage', unit: 'V', u: 'V', min: 0, max: 3.3, dp: 2, on: 1.65, gap: .1, above: true, slide: [0, 3.3], step: .01, scale: 1000, plus: 0 },
};
export const READS = Object.keys(READINGS);
const START = { soil: { on: 2.2, gap: .2 }, ldr: { on: 1, above: false } };
export const readsOf = part => READS.filter(r => r.startsWith(`${part}-`));
export const partOf = read => read.split('-')[0];
// The parts on a pin that have readings. A bare analog pin counts as one.
export const sensorsOn = c => c?.mode === 'analog' ? ['analog'] : partsOf(c).filter(k => readsOf(k).length);

const fit = (r, v) => { const x = 10 ** r.dp; return Math.min(r.max, Math.max(r.min, Math.round(v * x) / x)); };
// A rule with everything in range, and off on the right side of on. Or undefined.
export function cleanRule(raw) {
  if (!raw || !Object.hasOwn(READINGS, raw.read) || ![raw.on, raw.off].every(Number.isFinite)) return undefined;
  const r = READINGS[raw.read], above = raw.above === true, way = above ? -1 : 1;
  let on = fit(r, raw.on), off = fit(r, raw.off);
  if ((off - on) * way <= 0) off = fit(r, on + r.gap * way);
  if (off === on) on = fit(r, off - r.gap * way);  // on was at the very end of the range
  return { read: raw.read, above, on, off };
}
// Where a rule starts, for a reading from this pin.
export function newRule(read, c, change = {}) {
  const r = { ...READINGS[read], ...(read === 'analog-volts' ? START[c?.part] : {}), ...change };
  return cleanRule({ read, above: r.above, on: r.on, off: r.on + (r.above ? -r.gap : r.gap) });
}
// Changes one thing about a rule. Moving the level that switches it on takes the other with it.
export function editRule(rule, c, change) {
  if (change.read && change.read !== rule.read) return newRule(change.read, c);
  if (change.above !== undefined && change.above !== rule.above) return newRule(rule.read, c, { above: change.above, on: rule.on });
  if (change.on !== undefined) return cleanRule({ ...rule, on: change.on, off: change.on + rule.off - rule.on });
  return cleanRule({ ...rule, ...change });
}
// What a reading does to an output that's on or off now.
export const decide = ({ above, on, off }, v, now) => (above ? v >= on : v <= on) ? true : (above ? v <= off : v >= off) ? false : now;
export const amount = (read, v) => { const r = READINGS[read]; return `${r.unit === 'V' ? v.toFixed(2) : +v.toFixed(r.dp)}${r.unit === '%' ? '%' : ` ${r.unit}`}`; };

// As whole numbers, for links and the firmware.
export const toRaw = (read, v) => Math.round((v + READINGS[read].plus) * READINGS[read].scale);
export const fromRaw = (read, n) => n / READINGS[read].scale - READINGS[read].plus;
// As the sketch writes it. The f keeps it to the same precision as the reading.
export const inCode = (read, v) => { const n = read === 'analog-volts' ? Math.round(v * 1000) : v; return Number.isInteger(n) ? `${n}` : `${n}f`; };
