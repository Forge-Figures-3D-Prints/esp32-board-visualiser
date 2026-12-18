// Chooses pins: which free pin suits a job best, what to connect a list of parts
// to, and where a setup goes on a different board.
import { BOARDS } from './boards.js';
import { PARTS, partsOf } from './parts.js';
import { modesFor } from './sim.js';

// Lower is better. Easy pins cost nothing; pins with another job cost more, and
// the ones that can stop the board starting or uploading cost the most. The UART
// pins carry the chip's startup messages, which would make a relay there click.
const cost = (b, id, mode, p = b.pins[id]) => (p.console || p.usb ? 20 : 0) + (p.strap ? 8 : 0) + (p.led || b.leds.some(l => String(l.also) === id) ? 6 : 0) + (/PSRAM/.test(p.note) ? 5 : 0) + (p.easy ? 0 : 2)
  + (p.bus ? p.bus[0] === 'UART' ? 5 : 3 : 0) + (p.jtag ? 1 : 0) + (mode === 'analog' ? (p.adc.startsWith('ADC2') ? 4 : 0) : p.adc ? .5 : 0);

// The best free header pin for a pin setting, or null.
export function pickPin(b, c, taken) {
  const ids = [...b.left, ...b.right].filter(id => !taken.has(id) && modesFor(b.pins[id]).includes(c.mode) && !(b.pins[id].inputOnly && c.mode === 'input' && c.pull !== 'none'));
  return ids.sort((x, y) => cost(b, x, c.mode) - cost(b, y, c.mode))[0] ?? null;
}

// A setup for a list of parts: want is { relay: 2, oled: 1 }. Returns the pins and
// the parts there was no room for.
export function planParts(board, want) {
  const b = BOARDS[board], cfg = {}, taken = new Set(), missing = [];
  const i2c = Object.keys(want).filter(k => PARTS[k].i2c && want[k]);
  if (i2c.length && b.bus.I2C) {
    const { SDA, SCL } = b.bus.I2C;
    cfg[SDA] = { mode: 'bus', part: i2c.join() };
    cfg[SCL] = { mode: 'bus' };
    taken.add(String(SDA)).add(String(SCL));
  } else for (const k of i2c) missing.push([k, 'this board has no I2C pins set aside']);
  // Dials first, because the fewest pins can do analog.
  const rest = Object.keys(want).filter(k => !PARTS[k].i2c).sort((x, y) => (PARTS[y].cfg.mode === 'analog') - (PARTS[x].cfg.mode === 'analog'));
  for (const k of rest) for (let i = 0; i < want[k]; i++) {
    const id = pickPin(b, PARTS[k].cfg, taken);
    if (id === null) { missing.push([k, 'there’s no suitable pin left']); continue; }
    taken.add(id);
    cfg[id] = { ...PARTS[k].cfg, part: k };
  }
  return { s: { board, cfg, boot: false, run: 'normal', wifi: false, ble: false }, missing };
}

// The same setup on another board. Each change is { from, to, note }; to is null
// for something that board can't do.
export function moveSetup(s, to) {
  const a = BOARDS[s.board], b = BOARDS[to], cfg = {}, taken = new Set(), changes = [];
  // Buses first, because they can only go on their own pins.
  const pins = Object.entries(s.cfg).filter(([, c]) => c.mode !== 'off').sort(([, x], [, y]) => (y.mode === 'bus') - (x.mode === 'bus'));
  const put = (from, id, c, note) => { cfg[id] = c; taken.add(String(id)); changes.push({ from, to: String(id), note }); };
  const later = [];
  for (const [g, c] of pins) {
    const p = a.pins[g];
    if (c.mode === 'bus') {
      const [kind, line] = p.bus, id = b.bus[kind]?.[line];
      if (id !== undefined && !taken.has(String(id))) put(g, id, { ...c }, '');
      else changes.push({ from: g, to: null, note: `This board has no ${kind} ${line} pin set aside.` });
    } else if (p.led && ['output', 'rgb'].includes(c.mode) && !c.part) {
      // Prefer the same kind of LED, but never swap a small LED for the ESP32-CAM's bright flash.
      const l = b.leds.find(x => !!x.rgb === (c.mode === 'rgb') && !/flash/i.test(x.name ?? '')) ?? b.leds.find(x => !/flash/i.test(x.name ?? ''));
      const lit = c.mode === 'rgb' ? c.color !== 'off' : c.blink || c.value === p.led.on, keep = { ...(c.blink ? { blink: c.blink } : {}), ...(c.label ? { label: c.label } : {}) };
      if (!l || taken.has(String(l.gpio))) later.push([g, { mode: 'output', value: lit ? 1 : 0, ...keep }, `${l ? 'The onboard LED’s pin is already in use here' : 'This board has no LED you can control'}, so add one to this pin.`]);
      else if (l.rgb) put(g, l.gpio, { mode: 'rgb', color: c.color ?? (lit ? 'blue' : 'off'), ...keep }, c.mode === 'rgb' ? '' : 'The onboard LED is an RGB one here.');
      else put(g, l.gpio, { mode: 'output', value: lit ? l.on : 1 - l.on, ...keep }, c.mode === 'rgb' ? 'The onboard LED here has one colour.' : '');
    } else later.push([g, { ...c }, '']);
  }
  // Pins that can do analog are scarce, so those go first. A pin keeps its number where that's a good choice.
  later.sort(([, x], [, y]) => (y.mode === 'analog') - (x.mode === 'analog'));
  for (const [g, c, note] of later) {
    const same = b.pins[g], keep = same?.easy && [...b.left, ...b.right].includes(g) && !taken.has(g) && modesFor(same).includes(c.mode);
    const id = keep ? g : pickPin(b, c, taken);
    if (id === null) { changes.push({ from: g, to: null, note: 'There’s no suitable pin left on this board.' }); continue; }
    if (b.pins[id].inputOnly && c.mode === 'input') c.pull = 'none';
    put(g, id, c, note || (b.pins[id].strap || b.pins[id].led || b.pins[id].console || b.pins[id].usb ? b.pins[id].note : ''));
  }
  const ble = s.ble && !!b.c.ble;
  if (s.ble && !ble) changes.push({ from: 'Bluetooth', to: null, note: `The ${b.chip} has no Bluetooth.` });
  // Parts on a bus that isn't there have nowhere to go; partsOf names them.
  const lost = changes.filter(x => !x.to && s.cfg[x.from]).flatMap(x => partsOf(s.cfg[x.from])).map(k => PARTS[k].name);
  return { s: { board: to, cfg, boot: false, run: 'normal', wifi: !!s.wifi, ble }, changes, lost };
}
