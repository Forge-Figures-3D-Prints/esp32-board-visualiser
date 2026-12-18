// A rough battery life. Asleep currents, in µA, are what the board's maker
// publishes (or, for the DevKit V1, the top of the 5 to 10 mA people measure).
// Where there's no figure for the board, only the chip's own is known: the
// deep-sleep current with its timer running, from Espressif's datasheets.
const BOARD = { 'xiao-esp32s3': 14, 'xiao-esp32c3': 44, 'xiao-esp32c6': 15, 'esp32-devkit-v1': 10000 };
const CHIP = { ESP32: 10, 'ESP32-S2': 25, 'ESP32-S3': 7, 'ESP32-C3': 5, 'ESP32-C6': 7 };
export const asleep = b => BOARD[b.id] ? { ua: BOARD[b.id], of: 'board' } : { ua: CHIP[b.chip], of: 'chip' };
// Round starting points, not measurements: radios on, and off.
export const awake = wireless => wireless ? 100 : 40;

const USABLE = 0.8;    // the voltage drops too low before a cell is empty
const LEAK = 0.03 / 730; // a lithium cell loses about 3% a month by itself

// mAh, mA while awake, seconds awake each time, minutes between wake-ups, µA asleep.
export function life({ mah, ma, secs, mins, ua }) {
  const period = mins * 60, on = Math.min(secs, period);
  const busy = ma * on / period, rest = ua / 1000 * (period - on) / period, leak = mah * LEAK;
  return { hours: mah * USABLE / (busy + rest + leak), average: busy + rest, busy, rest, leak, always: mah * USABLE / (ma + leak) };
}
export function duration(h) {
  const n = (v, unit) => { const r = v < 10 ? Math.round(v * 2) / 2 : Math.round(v); return `${r} ${unit}${r === 1 ? '' : 's'}`; };
  return h < 1 ? 'less than an hour' : h < 48 ? n(h, 'hour') : h < 24 * 60 ? n(h / 24, 'day') : h < 730 * 24 ? n(h / 730, 'month') : n(h / 8766, 'year');
}
