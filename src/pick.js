// Chooses pins: which free pin suits a job best, where a new part goes, and where
// a setup goes on a different board.
import { BOARDS } from './boards.js';
import { PARTS, partsOf } from './parts.js';
import { driven, modesFor, motorAt, partPins, tidy } from './sim.js';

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

// Adds one part to a setup and leaves the rest alone: { s, at } with its signal
// pin, or { why } when it can't go on.
export function addPart(s, k) {
  const b = BOARDS[s.board], p = PARTS[k], cfg = { ...s.cfg }, used = g => (cfg[g]?.mode ?? 'off') !== 'off';
  const have = Object.values(cfg).flatMap(partsOf).filter(x => x === k).length;
  if (have >= p.max) return { why: p.max === 1 ? 'Already in your setup' : `${p.max} is the most this page can plan for` };
  if (p.i2c) {
    if (!b.bus.I2C) return { why: 'This board has no I2C pins set aside for it' };
    const { SDA, SCL } = b.bus.I2C, busy = [SDA, SCL].find(g => used(g) && cfg[g].mode !== 'bus');
    if (busy !== undefined) return { why: `GPIO${busy} is in use for something else. Free it to add this` };
    cfg[SDA] = { ...(used(SDA) ? cfg[SDA] : { mode: 'bus' }), part: [...partsOf(cfg[SDA]), k].join() };
    if (!used(SCL)) cfg[SCL] = { mode: 'bus' };
    return { s: { ...s, cfg }, at: String(SDA) };
  }
  // On an empty board a D4184 goes where its example has it, so it can be flashed from the page.
  const empty = !s.wifi && !s.ble && !s.espnow && !s.matter && !Object.keys(cfg).some(used);
  const at = k === 'd4184' && empty ? String(b.demo[1]) : pickPin(b, p.cfg, new Set(Object.keys(cfg).filter(used)));
  if (at === null) return { why: 'There’s no suitable pin left' };
  cfg[at] = { ...p.cfg, part: k };
  for (const x of ['in1', 'in2']) if (p[x]) {
    const g = pickPin(b, p[x], new Set(Object.keys(cfg).filter(used)));
    if (g === null) return { why: 'It needs three pins, and there aren’t enough suitable ones left' };
    cfg[g] = { ...p[x] };
    cfg[at][x] = +g;
  }
  return { s: { ...s, cfg }, at };
}

// Takes a part off and frees its pins. The I2C pins stay while another part uses them.
export function removePart(s, g, k) {
  const cfg = { ...s.cfg }, left = partsOf(cfg[g]).filter(x => x !== k);
  if (left.length) cfg[g] = { ...cfg[g], part: left.join() };
  else {
    for (const x of partPins(s, g)) delete cfg[x];
    if (PARTS[k].i2c) delete cfg[BOARDS[s.board].bus.I2C.SCL];
  }
  return { ...s, cfg };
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
    } else if (p.led && ['output', 'rgb'].includes(c.mode) && !c.part && !motorAt(s, g)) {
      // Prefer the same kind of LED, but never swap a small LED for the ESP32-CAM's bright flash.
      const l = b.leds.find(x => !!x.rgb === (c.mode === 'rgb') && !/flash/i.test(x.name ?? '')) ?? b.leds.find(x => !/flash/i.test(x.name ?? ''));
      const linked = driven(s, g), { by, toggle, stay, rule } = c;
      const lit = !linked && (c.mode === 'rgb' ? c.color !== 'off' : c.blink || c.value === p.led.on), keep = { ...(c.blink ? { blink: c.blink } : {}), ...(linked ? { by, toggle, stay, rule } : {}), ...(c.label ? { label: c.label } : {}) };
      if (!l || taken.has(String(l.gpio))) later.push([g, { mode: 'output', value: lit ? 1 : 0, ...keep }, `${l ? 'The onboard LED’s pin is already in use here' : 'This board has no LED you can control'}, so add one to this pin.`]);
      else if (l.rgb) put(g, l.gpio, { mode: 'rgb', color: c.color ?? (lit || linked ? 'blue' : 'off'), ...keep }, c.mode === 'rgb' ? '' : 'The onboard LED is an RGB one here.');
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
  // What controls each output moves with it. tidy() drops a link whose input couldn't move.
  for (const x of changes) if (x.to && cfg[x.to].by !== undefined) {
    const input = changes.find(y => y.from === String(cfg[x.to].by))?.to;
    cfg[x.to] = { ...cfg[x.to], by: input ? +input : undefined };
    if (!input) x.note = `Nothing controls it now. ${x.note}`.trim();
  }
  // So do a motor driver's two direction pins. tidy() takes it off if one has nowhere to go.
  for (const x of changes) if (x.to && cfg[x.to].part === 'tb6612') for (const k of ['in1', 'in2']) cfg[x.to][k] = +(changes.find(y => y.from === String(s.cfg[x.from][k]))?.to ?? NaN);
  const ble = s.ble && !!b.c.ble;
  if (s.ble && !ble) changes.push({ from: 'Bluetooth', to: null, note: `The ${b.chip} has no Bluetooth.` });
  const matter = !!s.matter && !!b.c.matter;
  if (s.matter && !matter) changes.push({ from: 'Matter', to: null, note: `The ${b.chip} can’t pair with a smart home app from here.` });
  // Parts on a bus that isn't there have nowhere to go; partsOf names them.
  const lost = changes.filter(x => !x.to && s.cfg[x.from]).flatMap(x => motorAt(s, x.from) ? ['tb6612'] : partsOf(s.cfg[x.from])).map(k => PARTS[k].name);
  return { s: tidy({ board: to, cfg, boot: false, run: 'normal', wifi: !!s.wifi, ble, espnow: !!s.espnow, matter }), changes, lost: [...new Set(lost)] };
}
