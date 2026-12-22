// Puts a setup in the page address, so it can be sent to someone. It goes after
// the #, which browsers never send to a server:
//   #pins=3.pwm.50.5000_8.output.0.b500&scan=wifi
// scan lists what uses the radio: wifi and ble for the scans, espnow and matter.
// Each pin is its number, its mode, then that mode's settings in DEFAULTS order,
// then any extras: b = blink, p = part, n = the name someone gave it, c = the GPIO
// that controls it, m = the two direction pins of a motor driver: m4-5, with t to toggle or s and how many seconds it stays on: c5t, c5s30.
// A sensor that controls it is c, its GPIO, r and the reading's number, a for above or b for below, then
// the levels that switch it on and off as whole numbers: c4r0a1280-1270.
import { DEFAULTS, restore } from './sim.js';
import { READS, fromRaw, toRaw } from './readings.js';

// . and _ separate things here, and encodeURIComponent leaves them alone.
const text = t => encodeURIComponent(t).replace(/[._]/g, c => c === '.' ? '%2E' : '%5F');

export function toHash(s) {
  const pins = Object.entries(s.cfg).filter(([, c]) => c.mode !== 'off').map(([g, c]) => [g, c.mode, ...Object.keys(DEFAULTS[c.mode]).map(k => c[k]),
    ...(c.blink ? [`b${c.blink}`] : []), ...(c.by === undefined ? [] : [`c${c.by}${c.rule ? `r${READS.indexOf(c.rule.read)}${c.rule.above ? 'a' : 'b'}${toRaw(c.rule.read, c.rule.on)}-${toRaw(c.rule.read, c.rule.off)}` : c.toggle ? 't' : c.stay ? `s${c.stay}` : ''}`]), ...(c.part ? [`p${c.part}`] : []), ...(c.in1 === undefined ? [] : [`m${c.in1}-${c.in2}`]), ...(c.label ? [`n${text(c.label)}`] : [])].join('.'));
  const scan = [s.wifi && 'wifi', s.ble && 'ble', s.espnow && 'espnow', s.matter && 'matter'].filter(Boolean);
  return `#pins=${pins.join('_')}${scan.length ? `&scan=${scan.join('.')}` : ''}`;
}

export const isShared = hash => /^#pins=/.test(hash);

// The setup in an address, or null if there isn't one. restore() drops anything
// the simulator doesn't understand, since anyone can write a link.
export function fromHash(hash, board) {
  if (!isShared(hash)) return null;
  const part = k => hash.slice(1).split('&').find(x => x.startsWith(`${k}=`))?.slice(k.length + 1) ?? '';
  const num = v => /^\d+$/.test(v) ? +v : v, cfg = {};
  for (const pin of part('pins').split('_')) {
    const [g, mode, ...rest] = pin.split('.');
    if (!Object.hasOwn(DEFAULTS, mode ?? '')) continue;
    const c = { mode };
    for (const k of Object.keys(DEFAULTS[mode])) c[k] = num(rest.shift() ?? '');
    for (const x of rest) {
      if (x[0] === 'b') c.blink = num(x.slice(1));
      if (x[0] === 'p') c.part = x.slice(1);
      const dir = x.match(/^m(\d+)-(\d+)$/);
      if (dir) [c.in1, c.in2] = [+dir[1], +dir[2]];
      const by = x.match(/^c(\d+)(?:(t)|s(\d+))?$/);
      if (by) { c.by = +by[1]; if (by[2]) c.toggle = true; if (by[3]) c.stay = +by[3]; }
      const r = x.match(/^c(\d+)r(\d+)([ab])(\d+)-(\d+)$/), read = r && READS[+r[2]];
      if (read) { c.by = +r[1]; c.rule = { read, above: r[3] === 'a', on: fromRaw(read, +r[4]), off: fromRaw(read, +r[5]) }; }
      if (x[0] === 'n') try { c.label = decodeURIComponent(x.slice(1)); } catch { /* a damaged name is left out */ }
    }
    cfg[g] = c;
  }
  const scan = part('scan').split('.');
  return restore({ cfg, wifi: scan.includes('wifi'), ble: scan.includes('ble'), espnow: scan.includes('espnow'), matter: scan.includes('matter') }, board);
}
