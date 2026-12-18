// Finds numbers in what a board prints, so the serial monitor can chart them.
// Understands what this page's sketches print, and the “name: value” lines most
// other sketches use, including the Arduino plotter's “a:1,b:2”.
export const SPAN = 120000; // how much to keep and show, in ms
const BOOT = /^\s*(rst|mode|load|entry|SPIWP|clk_drv|configsip|ESP-ROM|Build|Saved PC|ets |[EWIDV] \(|\[)/;
const SIGNAL = /^\s+(-?\d+) dBm {2}(?:excellent|good|fair|weak|very weak)\s{2}\s*(.*?)\s*$/;
const UNITS = 'lux|°C|°F|C|F|%|hPa|kPa|Pa|mV|V|mA|A|W|ppm|ppb|cm|mm|m|Hz|RPM|dBm|kg|g|s|ms';
const VALUE = new RegExp(String.raw`(?:^|[,;\t]|\s{2,})\s*([A-Za-z][\w .()/-]{0,39}?)\s*[:=]\s*(-?\d+(?:\.\d+)?)(?![\dx.:])(?:\s*(${UNITS})(?![\w°]))?`, 'g');

export function readings(line) {
  const signal = line.match(SIGNAL);
  if (signal) {
    const ble = signal[2].match(/^([0-9a-f]{2}(?::[0-9a-f]{2}){5})\s+(.*)$/i);
    return [{ name: ble ? (ble[2] === '(no name)' ? ble[1] : ble[2]) : signal[2].replace(/^\(/, '(no name) ('), value: +signal[1], unit: 'dBm' }];
  }
  if (BOOT.test(line)) return [];
  return [...line.matchAll(VALUE)].map(([, name, value, unit = '']) => ({ name, value: +value, unit }));
}

export function plot() {
  const series = new Map();
  let rest = '';
  return {
    series,
    clear() { series.clear(); rest = ''; },
    // Text arrives in pieces that can stop mid-line, so only whole lines are read.
    // Returns those lines.
    add(text, now = Date.now()) {
      const lines = (rest + text).split(/\r?\n/);
      rest = lines.pop().slice(-500);
      for (const line of lines) for (const { name, value, unit } of readings(line)) {
        if (!series.has(name) && series.size >= 60) continue;
        const s = series.get(name) ?? series.set(name, { name, unit, points: [] }).get(name);
        s.unit = unit;
        s.points.push([now, value]);
      }
      for (const [k, s] of series) {
        while (s.points.length && s.points[0][0] < now - SPAN) s.points.shift();
        if (!s.points.length) series.delete(k);
      }
      return lines;
    },
    // What to chart: anything seen more than once. Scans can list dozens of
    // networks or devices, so only the strongest six of those.
    shown() {
      const all = [...series.values()].filter(s => s.points.length > 1), last = s => s.points.at(-1)[1];
      const signals = all.filter(s => s.unit === 'dBm').sort((a, b) => last(b) - last(a)).slice(0, 6);
      return [...all.filter(s => s.unit !== 'dBm').slice(0, 8), ...signals];
    },
  };
}

// A round range that holds every value. Signal strengths share one, so they can be compared.
export function range({ unit, points }) {
  if (unit === 'dBm') return [-100, -20];
  const v = points.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v);
  if (lo >= 0 && hi <= 1 && v.every(Number.isInteger)) return [0, 1];
  const step = 10 ** Math.floor(Math.log10(hi - lo || Math.abs(hi) || 1)), tidy = x => +x.toPrecision(10);
  const a = tidy(Math.floor(lo / step) * step), b = tidy(Math.ceil(hi / step) * step);
  return a === b ? [tidy(a - step), tidy(b + step)] : [a, b];
}
