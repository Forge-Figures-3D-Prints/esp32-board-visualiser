import { BOARDS, DEFAULT } from './boards.js';
import { PARTS, partsOf, cleanParts } from './parts.js';
import { addPart } from './pick.js';
import { READINGS, READS, amount, cleanRule, decide, inCode, newRule, partOf, readsOf, sensorsOn } from './readings.js';

export const FREQS = { 50: 14, 1000: 12, 5000: 12, 20000: 10 }; // Hz -> duty bits
export const DEFAULTS = {
  off: {},
  output: { value: 1 },
  input: { pull: 'up', ext: 'open' },
  pwm: { duty: 50, freq: 5000 },
  analog: { mv: 1650 },
  bus: {},
  rgb: { color: 'blue' },
};

// Outputs and RGB LEDs can blink. blink is how long each on or off lasts, in
// ms; without it the pin is steady.
export const BLINKS = [[2000, 'Every 2 seconds'], [500, 'Slow'], [125, 'Fast']];
export const blinks = c => ['output', 'rgb'].includes(c.mode) && c.color !== 'off' && BLINKS.some(([ms]) => ms === c.blink);

// A pin can have a part from src/parts.js on it (part: 'd4184'), so the page says
// how to wire it. The sketch for a D4184 also reports each switch.
export const switches = c => c.part === 'd4184' && blinks(c);

// A motor driver's signal pin sets the speed, and holds the GPIO numbers of the two
// pins that set the direction. motors() lists each one, and motorAt() finds the one a
// direction pin belongs to. Forward is in1 high, backward is in2 high, and both low is stopped.
export const motors = s => Object.entries(s.cfg).filter(([, c]) => c.part === 'tb6612').map(([g, c]) => ({ g: +g, in1: c.in1, in2: c.in2 }));
export const motorAt = (s, g) => motors(s).find(m => m.in1 === +g || m.in2 === +g);
// A motor can only go one way at a time, so when something controls both of its
// direction pins, switching one on switches the other off first. otherWay() is that
// other pin. A reading waits for the other way to go off instead, or two readings
// could keep swapping it. An output that's switched off like this while its button is
// held is in s.kept, and stays off until the next press.
export const otherWay = (s, g) => { const m = motorAt(s, g), x = m && (m.in1 === +g ? m.in2 : m.in1); return m && driven(s, g) && driven(s, x) ? x : null; };
// Every pin a part uses, from its signal pin.
export const partPins = (s, g) => [+g, ...(s.cfg[g]?.part === 'tb6612' ? [s.cfg[g].in1, s.cfg[g].in2] : [])];
// How long each step of the motor's test lasts, in ms, or 0 when it isn't on: forward, stop, backward, stop.
export const testing = (s, m) => { const a = s.cfg[m.in1], b = s.cfg[m.in2]; return blinks(a) && a.blink === b.blink && a.value === 1 && b.value === 0 ? a.blink : 0; };
export const MOTOR = { test: [1, 0, 2000], forward: [1, 0], backward: [0, 1], stop: [0, 0] };
export function motorDoes(s, m) {
  const a = s.cfg[m.in1], b = s.cfg[m.in2];
  return testing(s, m) ? 'test' : a.blink || b.blink ? null : Object.keys(MOTOR).find(k => !MOTOR[k][2] && MOTOR[k][0] === a.value && MOTOR[k][1] === b.value);
}
export function setMotor(s, m, what) {
  const [v1, v2, blink] = MOTOR[what], pin = (g, value) => { const { label } = s.cfg[g]; return { mode: 'output', value, ...(blink ? { blink } : {}), ...(label ? { label } : {}) }; };
  return { ...s, cfg: { ...s.cfg, [m.in1]: pin(m.in1, v1), [m.in2]: pin(m.in2, v2) } };
}

// A button, switch or motion sensor can control an output or an RGB LED. The
// output's pin holds the link: by is the input's GPIO, then either toggle (each
// press switches it) or stay (how many seconds it stays on afterwards, if any).
// Its value is then the level that means off. What's on just now is in s.on, by
// GPIO, which isn't saved: an output that was toggled on, or is still staying on.
export const STAYS = [5, 30, 60, 300, 900];
export const canControl = c => c?.mode === 'input' && c.part !== 'dht22';
export const canBeControlled = c => c?.mode === 'output' || (c?.mode === 'rgb' && c.color !== 'off');
export const linkOf = (s, g) => { const c = s.cfg[g]; return canBeControlled(c) && c.by !== undefined && canControl(s.cfg[c.by]) ? { by: c.by, toggle: !!c.toggle, stay: c.stay ?? 0 } : null; };
// An input with a pull-up is on when it's connected to GND. Any other is on at 3.3 V.
export const onLow = c => c.pull === 'up';
export function active(s, g) {
  const { v } = level(s, String(g));
  return v !== null && v === (onLow(cfgOf(s, g)) ? 0 : 1);
}
const isOn = (s, g) => { const l = linkOf(s, g); return s.run === 'normal' && (l ? !!s.on?.[g] || (!l.toggle && !s.kept?.[g] && active(s, l.by)) : !!ruleOf(s, g) && !!s.on?.[g]); };

// A reading can control an output too: src/readings.js has what each sensor measures.
// The output's pin then holds by and rule. The readings to try are in s.now, which
// isn't saved, except an analog pin's, which is the voltage on it.
export const ruleOf = (s, g) => { const c = s.cfg[g]; return canBeControlled(c) && c.rule && c.by !== undefined && sensorsOn(s.cfg[c.by]).includes(partOf(c.rule.read)) ? { by: c.by, ...c.rule } : null; };
// Whether anything controls an output, so it starts off.
export const driven = (s, g) => !!(linkOf(s, g) || ruleOf(s, g));
// Each sensor in a setup, as { by, part }, and the outputs that follow one: [GPIO, rule], in the order they're checked.
export const sensors = s => list(s).flatMap(([by, c]) => sensorsOn(c).map(part => ({ by, part })));
export const followers = (s, by, part) => readsOf(part).flatMap(read => list(s).map(([g]) => [g, ruleOf(s, g)]).filter(([, r]) => r && r.by === +by && r.read === read));
export const reading = (s, by, read) => read === 'analog-volts' ? s.cfg[by].mv / 1000 : s.now?.[`${by}:${read}`] ?? READINGS[read].now;
// What an OLED display shows: the first few readings, in the order of their pins. from says which
// sensor it is when two measure the same thing. unshown() is what there's no room for.
export const SHOWS = 4;
const onDisplay = s => list(s).some(([, c]) => c.mode === 'bus' && partsOf(c).includes('oled')) ? sensors(s).flatMap(({ by, part }) => readsOf(part).map(read => ({ by, read }))) : [];
export function shown(s) {
  const rows = onDisplay(s).slice(0, SHOWS), short = x => READINGS[x.read].short;
  return rows.map(x => ({ ...x, name: short(x), from: rows.filter(y => short(y) === short(x)).length < 2 ? '' : PARTS[partOf(x.read)]?.i2c ? PARTS[partOf(x.read)].name : `GPIO${x.by}`, unit: READINGS[x.read].u, dp: READINGS[x.read].dp }));
}
export const unshown = s => onDisplay(s).slice(SHOWS);
// Switches what follows a reading, and leaves anything between its two levels as it is.
export function settle(s) {
  // With both of a motor's inputs on from the start, the last one wins, as on a board.
  for (const [, outs] of controls(s)) for (const [g] of outs) { const x = otherWay(s, g); if (x !== null && linkOf(s, x) && isOn(s, g) && isOn(s, x)) s = setOff(s, controls(s).flatMap(([, o]) => o.map(([y]) => y)).find(y => y === g || y === x)); }
  for (const { by, part } of sensors(s)) for (const [g, r] of followers(s, by, part)) {
    const was = !!s.on?.[g], x = otherWay(s, g), is = decide(r, reading(s, r.by, r.read), was) && (x === null || !isOn(s, x));
    if (is !== was) s = { ...s, on: { ...s.on, [g]: is } };
  }
  return s;
}
// Switches an output off, even if what controls it is still on.
const setOff = (s, g) => { const l = linkOf(s, g); return { ...s, on: { ...s.on, [g]: false }, kept: { ...s.kept, [g]: !!l && !l.toggle && active(s, l.by) } }; };
// Tries a reading.
export const sense = (s, by, read, v) => settle(read === 'analog-volts' ? { ...s, cfg: { ...s.cfg, [by]: { ...s.cfg[by], mv: Math.round(v * 1000) } } } : { ...s, now: { ...s.now, [`${by}:${read}`]: v } });
export const usualRule = (s, by, part) => newRule(readsOf(part)[0], s.cfg[by]);
// What the links do when a setup's inputs change from how they were in before.
export function react(before, s) {
  for (const [g] of list(s)) {
    const l = linkOf(s, g);
    if (!l) continue;
    const was = active(before, l.by), is = active(s, l.by), kept = !!s.kept?.[g], x = otherWay(s, g);
    const put = on => { s = { ...s, on: { ...s.on, [g]: on }, ...(was === is ? {} : { kept: { ...s.kept, [g]: false } }) }; };
    if (l.toggle) { if (is && !was) put(!s.on?.[g]); } else if (is) put(false); else if (was) put(!!l.stay && !kept);
    if (is && !was && x !== null && isOn(s, g) && isOn(s, x)) s = setOff(s, x);
  }
  return settle(s);
}
// Presses or lets go of a button, or changes what a switch or sensor says.
export const signal = (s, g, ext) => react(s, { ...s, cfg: { ...s.cfg, [g]: { ...s.cfg[g], ext } } });
export const press = (s, g, down) => { const c = s.cfg[g]; return signal(s, g, down ? onLow(c) ? 'low' : 'high' : c.pull === 'none' ? 'low' : 'open'); };
// Links an output to an input, or to a sensor with how.rule, or with neither sets it free. A relay keeps the level that means off.
export function link(s, g, by, how = {}) {
  const { by: _, toggle, stay, rule, blink, ...c } = s.cfg[g], l = boardOf(s).pins[g].led, on = { ...s.on }, kept = { ...s.kept };
  delete on[g];
  delete kept[g];
  if (by === null) return { ...s, on, ...(s.kept ? { kept } : {}), cfg: { ...s.cfg, [g]: c } };
  if (c.mode === 'output' && s.cfg[g].by === undefined && c.part !== 'relay') c.value = l && !l.rgb ? 1 - l.on : 0;
  const out = { ...s, on, ...(s.kept ? { kept } : {}), cfg: { ...s.cfg, [g]: { ...c, by: +by, ...(how.rule ? { rule: how.rule } : how.toggle ? { toggle: true } : how.stay ? { stay: how.stay } : {}) } } };
  // A motor stops its test, and waits for the input.
  const m = motorAt(s, g), other = m && (m.in1 === +g ? m.in2 : m.in1);
  if (m && s.cfg[g].by === undefined && !driven(s, other)) { const { blink: _, ...o } = s.cfg[other]; out.cfg[other] = { ...o, value: 0 }; }
  return out;
}
// With ESP-NOW on, whatever a press switches is switched on the visitor's other boards too, and
// the other way round. Every board runs the same kind of setup, and they're matched by the order
// of their GPIO numbers. A message says on or off rather than “switch”, so hearing it twice does
// no harm. Something that's on only while an input is, or for a time, isn't shared: two boards
// would each have their own idea of when it ends.
const toggled = s => list(s).filter(([g]) => linkOf(s, g)?.toggle).map(([g]) => g);
export const shared = s => s.espnow && !s.matter ? toggled(s) : [];
// With Matter on, a smart home app gets the same outputs, as lights or plugs, and every temperature and
// humidity reading. The C3's library has room for seven things, and the board itself is one of them.
export const MATTER_MAX = 6;
const isLight = (s, g) => { const c = s.cfg[g]; return c.mode === 'rgb' || c.part === 'led' || (!c.part && !!boardOf(s).pins[g].led); };
const matterAll = s => s.matter ? [...toggled(s).map(g => ({ g, kind: isLight(s, g) ? 'light' : 'plug' })),
  ...sensors(s).flatMap(({ by, part }) => readsOf(part).filter(r => /-(temp|hum)$/.test(r)).map(read => ({ by, read, kind: read.split('-')[1] })))] : [];
export const matterThings = s => matterAll(s).slice(0, MATTER_MAX);
export const matterLeft = s => matterAll(s).slice(MATTER_MAX);
// What something other than this board can switch: another board, or an app.
export const heard = s => s.matter ? matterThings(s).filter(x => x.g !== undefined).map(x => x.g) : shared(s);
// A press on the other board, or a tap in the app.
export function hear(s, g) {
  const on = !isOn(s, g), x = otherWay(s, g);
  s = { ...s, on: { ...s.on, [g]: on } };
  return on && x !== null && isOn(s, x) ? setOff(s, x) : s;
}
// What people expect: a button switches something with each press, and a sensor or switch is followed.
export const usual = c => ['button', 'touch'].includes(c.part) ? { toggle: true } : {};
// Drops links to inputs that aren't there any more, and anything a link rules out.
// A motor driver without all its pins is taken off too.
export function tidy(s) {
  const cfg = {}, { left, right } = boardOf(s), taken = new Set();
  s = { ...s, cfg: { ...s.cfg } };
  for (const [g, { in1, in2, ...c }] of Object.entries(s.cfg)) {
    if (c.part !== 'tb6612') { if (in1 !== undefined || in2 !== undefined) s.cfg[g] = c; continue; }
    const fine = in1 !== in2 && !taken.size && [in1, in2].every(x => s.cfg[x]?.mode === 'output' && !s.cfg[x].part) && [g, in1, in2].every(x => left.includes(String(x)) || right.includes(String(x)));
    if (fine) taken.add(g); else { delete c.part; s.cfg[g] = c; }
  }
  for (const [g, c] of Object.entries(s.cfg)) {
    const { by, toggle, stay, rule, ...rest } = c, l = linkOf(s, g), r = ruleOf(s, g) && cleanRule(rule);
    if (!l && !r) { cfg[g] = rest; continue; }
    delete rest.blink;
    if (r) { cfg[g] = { ...rest, by, rule: r }; continue; }
    cfg[g] = { ...rest, by, ...(toggle === true ? { toggle } : STAYS.includes(stay) ? { stay } : {}) };
  }
  // High always runs a motor, and a direction nothing controls stays off when something controls the other.
  for (const m of motors({ cfg })) {
    const both = [m.in1, m.in2], way = { ...s, cfg };
    if (both.some(g => driven(way, g))) for (const g of both) { const { blink, ...c } = cfg[g]; cfg[g] = { ...c, value: 0 }; }
  }
  return settle({ ...s, cfg });
}
export const partOrPin = (s, g) => { const c = s.cfg[g], l = boardOf(s).pins[g].led, m = motorAt(s, g); return c.label ?? (m && (m.in1 === +g ? 'Motor' : 'Motor reverse')) ?? PARTS[c.part]?.name ?? l?.name ?? (l ? l.rgb ? 'RGB LED' : 'Onboard LED' : null); };
// The same in a sentence: the name someone gave it, “the relay”, or its pin. With two alike, the pin says which.
export function called(s, g, pin = false) {
  const n = partOrPin(s, g);
  if (!n) return `GPIO${g}`;
  const twin = list(s).some(([x]) => x !== +g && partOrPin(s, x) === n);
  return `${s.cfg[g].label ? n : `the ${n.replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())}`}${pin || twin ? ` on GPIO${g}` : ''}`;
}
export const upper = t => t[0].toUpperCase() + t.slice(1);
export const stayText = n => n < 60 ? `${n} seconds` : n === 60 ? '1 minute' : `${n / 60} minutes`;
// A link in words, such as “each press of Button on GPIO5 switches it”. It can include names from a link, so escape it.
export const sensorName = (s, by, part) => PARTS[part]?.i2c ? `the ${PARTS[part].name}` : called(s, by, true);
export const ruleText = r => `on at ${amount(r.read, r.on)} or ${r.above ? 'above' : 'below'}, off at ${amount(r.read, r.off)}`;
export function linkText(s, g) {
  const l = linkOf(s, g), r = ruleOf(s, g);
  if (r) return `${READINGS[r.read].name.toLowerCase()} from ${sensorName(s, r.by, partOf(r.read))} switches it: ${ruleText(r)}`;
  return !l ? '' : l.toggle ? `${{ touch: 'each touch of', button: 'each press of' }[s.cfg[l.by].part] ?? 'each signal from'} ${called(s, l.by, true)} switches it on or off` : `on with ${called(s, l.by, true)}${l.stay ? `, then for ${stayText(l.stay)}` : ''}`;
}
export const linkLines = s => list(s).filter(([g]) => driven(s, g)).map(([g]) => `${upper(called(s, g, true))}: ${linkText(s, g)}`);

export const COLORS = { red: [64, 0, 0], green: [0, 64, 0], blue: [0, 0, 64], white: [64, 64, 64], off: [0, 0, 0] };
export const boardOf = s => BOARDS[s.board];

export const modesFor = p => p.power || p.reserved ? [] :
  ['off', ...(p.inputOnly ? [] : ['output']), 'input', ...(p.pwm ? ['pwm'] : []), ...(p.adc ? ['analog'] : []), ...(p.bus ? ['bus'] : []), ...(p.led?.rgb ? ['rgb'] : [])];
export const configure = (mode, p) => ({ mode, ...DEFAULTS[mode], ...(mode === 'input' && p?.inputOnly ? { pull: 'none' } : {}) });

// Examples, worked out from each board's own pins.
export function presets(id) {
  const b = BOARDS[id], [a, p, k] = b.demo, led = b.leds[0], { I2C, SPI } = b.bus, out = {};
  const lit = led && { [led.gpio]: led.rgb ? { mode: 'rgb', color: 'blue' } : { mode: 'output', value: led.on } };
  out.mixed = ['Mixed demo', { ...(a === null ? {} : { [a]: { mode: 'analog', mv: 1650 } }), [p]: { mode: 'pwm', duty: 50, freq: 5000 }, [k]: { mode: 'input', pull: 'up', ext: 'open' }, ...lit }];
  if (lit) out.led = [led.name ?? 'Onboard LED', lit];
  // Blinks a small LED, not the ESP32-CAM's bright flash. Boards without one blink the PWM pin, for an LED you add.
  const small = b.leds.find(l => !/flash/i.test(l.name ?? ''));
  out.blink = ['Blink', small ? { [small.gpio]: small.rgb ? { mode: 'rgb', color: 'blue', blink: 500 } : { mode: 'output', value: small.on, blink: 500 } } : { [p]: { mode: 'output', value: 1, blink: 500 } }];
  out.d4184 = ['D4184 on/off', { [p]: { mode: 'output', value: 0, blink: 2000, part: 'd4184' } }];
  if (I2C) out.i2c = ['I2C scanner', { [I2C.SDA]: { mode: 'bus' }, [I2C.SCL]: { mode: 'bus' }, [p]: { mode: 'output', value: 1 } }];
  if (I2C) out.veml7700 = ['VEML7700 light', { [I2C.SDA]: { mode: 'bus', part: 'veml7700' }, [I2C.SCL]: { mode: 'bus' } }];
  if (SPI) out.spi = ['SPI display', { [SPI.SCK]: { mode: 'bus' }, [SPI.MOSI]: { mode: 'bus' }, [SPI.SS ?? a]: SPI.SS ? { mode: 'bus' } : { mode: 'output', value: 1 }, [k]: { mode: 'output', value: 1 }, [p]: { mode: 'pwm', duty: 80, freq: 5000 } }];
  out.tb6612 = ['TB6612FNG motor', addPart(blank(id), 'tb6612').s.cfg];
  out.wifi = ['Wi-Fi signal', {}, { wifi: true }];
  if (b.c.ble) out.ble = ['Bluetooth devices', {}, { ble: true }];
  return out;
}
// The examples the page offers. The others are in its parts list instead, and stay here so they can be flashed.
export const EXAMPLES = ['led', 'blink', 'i2c', 'spi', 'tb6612', 'mixed'];
// An example is [name, pins], plus { wifi: true } or { ble: true } for one that scans.
export function initial(board = DEFAULT, preset = 'mixed') {
  const [, cfg, extra = {}] = presets(board)[preset];
  return { board, cfg: structuredClone(cfg), boot: false, run: 'normal', wifi: !!extra.wifi, ble: !!extra.ble, espnow: false, matter: false };
}

// A board with nothing set up.
export const blank = board => ({ board, cfg: {}, boot: false, run: 'normal', wifi: false, ble: false, espnow: false, matter: false });

// The name someone gave a pin, such as “Door sensor”, or undefined. It can come from a link.
export const LABEL = 24;
export const cleanLabel = t => typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, LABEL) || undefined : undefined;

const cfgOf = (s, g) => s.cfg[g] ?? { mode: 'off' };

// v is the fraction of 3.3 V, or null when nothing drives the pin.
export function level(s, id) {
  const b = boardOf(s), p = b.pins[id], isBoot = p.gpio === b.c.boot.pin;
  if (p.power || p.reserved) return { v: null, text: p.text, kind: 'power' };
  const c = s.run === 'normal' ? cfgOf(s, p.gpio) : { mode: 'off' };
  const high = { v: 1, text: 'High', kind: 'high' }, low = { v: 0, text: 'Low', kind: 'low' };
  if (isBoot && s.boot && !['pwm', 'output'].includes(c.mode)) return low;
  if (blinks(c) && c.mode === 'output') return { v: 0.5, text: 'Blinking', kind: 'pwm' };
  if (c.mode === 'output' && driven(s, p.gpio)) return isOn(s, p.gpio) ? { ...(c.value ? low : high), text: 'On' } : { ...(c.value ? high : low), text: 'Off' };
  if (c.mode === 'output') return c.value ? high : low;
  if (c.mode === 'pwm') return { v: c.duty / 100, text: `${c.duty}%`, kind: 'pwm' };
  if (c.mode === 'analog') return { v: c.mv / 3300, text: `${(c.mv / 1000).toFixed(2)} V`, kind: 'analog' };
  if (c.mode === 'rgb') return { v: null, text: c.color === 'off' || (driven(s, p.gpio) && !isOn(s, p.gpio)) ? 'LED off' : blinks(c) ? 'Blinking' : 'Data', kind: 'bus' };
  if (c.mode === 'bus') return { v: null, text: 'In use', kind: 'bus' };
  if (c.mode === 'input') {
    const r = c.ext === 'open' ? c.pull : c.ext;
    return r === 'up' || r === 'high' ? high : r === 'down' || r === 'low' ? low : { v: null, text: 'Floating', kind: 'float' };
  }
  return isBoot ? { ...high, text: 'Pulled up' } : { v: null, text: 'Unused', kind: 'off' };
}

// How bright an onboard LED is, 0 to 1. RGB LEDs need a data signal, so plain high or low does nothing.
// How fast an onboard LED blinks, in ms per on or off, or 0 when it doesn't.
export function blinking(s, i = 0) {
  const d = boardOf(s).leds[i], c = d && cfgOf(s, d.gpio);
  return c && s.run === 'normal' && blinks(c) && led(s, i) ? c.blink : 0;
}

export function led(s, i = 0) {
  const d = boardOf(s).leds[i];
  if (!d) return 0;
  const c = cfgOf(s, d.gpio), l = level(s, String(d.gpio));
  if (d.rgb) return s.run === 'normal' && c.mode === 'rgb' && c.color !== 'off' && (!driven(s, d.gpio) || isOn(s, d.gpio)) ? 1 : 0;
  if (s.run === 'normal' && c.mode === 'output' && blinks(c)) return 1;
  return ['output', 'pwm'].includes(c.mode) && l.v !== null ? (d.on ? l.v : 1 - l.v) : 0;
}

// At reset outputs are released, so only outside signals decide the boot mode.
export function reset(s) {
  const { pin, other, bad } = boardOf(s).c.boot;
  const ext = g => cfgOf(s, g).mode === 'input' ? cfgOf(s, g).ext : 'open';
  const low = s.boot || ext(pin) === 'low';
  return settle({ ...s, on: {}, kept: {}, run: !low ? 'normal' : ext(other) === bad ? 'invalid' : 'download' });
}

export const list = s => Object.entries(s.cfg).filter(([, c]) => c.mode !== 'off').map(([g, c]) => [+g, c]);
export const inBus = (s, g) => cfgOf(s, g).mode === 'bus';

// Each part in a setup, as [signal GPIO, part]. Only pins on the header can be wired.
const fitted = s => {
  const b = boardOf(s), header = [...b.left, ...b.right];
  return list(s).filter(([g]) => header.includes(String(g))).flatMap(([g, c]) => partsOf(c).map(k => [g, k]));
};
const FIVE = ['5V', 'VIN', 'VBUS'];
// The header pin a part's wire goes to on this board.
const target = (s, g, to, b = boardOf(s)) => to === 'pin' ? g : to === 'in1' || to === 'in2' ? s.cfg[g][to] : to === '5V' ? FIVE.find(v => b.pins[v]) : b.bus.I2C?.[to] ?? to;

// Each part in a setup with its wires: which header pin goes to which pin on the
// part, and its wiring notes. Boards can have several GND or 3V3 pins, so this
// picks the nearest to the signal pin, which is g.
export function wires(s) {
  const b = boardOf(s), found = fitted(s), seen = {};
  const slots = ['left', 'right'].flatMap(side => b[side].map((id, i) => ({ id, side, i })));
  return found.map(([g, k]) => {
    const signal = slots.find(p => p.id === String(g)), many = found.filter(f => f[1] === k).length > 1;
    const far = p => Math.abs(p.i - signal.i) + (p.side === signal.side ? 0 : 100);
    const no = many ? ` ${seen[k] = (seen[k] ?? 0) + 1}` : '';
    return { k, g: String(g), name: PARTS[k].name + no, short: PARTS[k].name.replace(/ (display|module|sensor)$/, '') + no, ...(PARTS[k].also ? { also: PARTS[k].also.map(([id, to]) => ({ id, to })) } : {}), pins: PARTS[k].wires.map(([pin, to]) => {
      const p = slots.filter(x => x.id === String(target(s, g, pin))).sort((x, y) => far(x) - far(y))[0];
      return { id: p.id, to, slot: `${p.side}-${p.i}` };
    }), notes: notesFor(s, g, k) };
  });
}

// The same wires by header pin, for marking them on the board. With several
// parts, `list` has each one's own wires, and `brief` is what fits on the pin.
export function connections(s) {
  const parts = wires(s);
  if (!parts.length) return null;
  if (parts.length === 1) {
    // Two wires can share a pin, such as 3V3 to VCC and STBY.
    const pins = parts[0].pins.reduce((all, w) => { const at = all.find(p => p.slot === w.slot); if (at) { at.to += `, ${w.to}`; at.brief = '2 wires'; } else all.push({ ...w }); return all; }, []);
    return { part: parts[0].name, pins };
  }
  const pins = [];
  for (const { short, pins: own } of parts) for (const { id, to, slot } of own) {
    const at = pins.find(p => p.slot === slot);
    if (at) { at.to += `, ${short} ${to}`; at.brief = `${++at.wires} parts`; } else pins.push({ id, to: `${short} ${to}`, brief: short, slot, wires: 1 });
  }
  return { part: 'parts', pins, list: parts };
}

// How to wire one part.
const notesFor = (s, g, k) => k === 'veml7700' ? [
  `VEML7700 light sensor: connect VIN (or VCC) to 3V3, GND to GND, GPIO${g} to SDA and GPIO${boardOf(s).bus.I2C.SCL} to SCL. Most VEML7700 boards already have the pull-up resistors.`,
] : k === 'd4184' ? [
  `D4184 module: connect GPIO${g} to its PWM or TRIG+ pin and the board’s GND to the GND beside it. The load’s own supply goes to VIN+ and VIN−, and the load to OUT+ and OUT−.`,
  'Test with a small load first. A D4184 module without an optocoupler may not switch on fully from 3.3 V and can get hot. Motors, relays and solenoids need a flyback diode across them.',
] : [PARTS[k].note].flat().map(t => t.replace(/\{(\w+)\}/g, (_, to) => { const id = target(s, g, to); return Number.isInteger(+id) ? `GPIO${id}` : id; }));
export const wiring = s => fitted(s).flatMap(([g, k]) => notesFor(s, g, k).map(t => [g, t]));

// Arduino libraries the sketch needs, by their names in the Library Manager.
export const libraries = s => [...new Set(list(s).flatMap(([, c]) => partsOf(c)).map(k => PARTS[k].library).filter(Boolean))];

// Each is [the pin it's about or null, what to say, 'problem' or 'advice']. A problem won't work or could do
// harm as it stands. Advice is worth knowing, with nothing to fix here.
export function warnings(s) {
  const b = boardOf(s), { c } = b, { I2C, SPI } = b.bus, boot = c.boot.pin;
  const w = [], pins = list(s), pwm = pins.filter(([, x]) => x.mode === 'pwm');
  const shares = shared(s).length > 0;
  if (s.espnow && s.wifi) w.push([null, 'The Wi-Fi scan keeps changing channel, so ESP-NOW misses messages while it’s on. Remove one of them.', 'problem']);
  if (s.espnow && !shares) w.push([null, 'ESP-NOW has nothing to share yet. Add a button and something for each press to switch, then link them.', 'problem']);
  if (shares) w.push([null, `Flash the same setup to each board. ${shared(s).length > 1 ? 'What they switch is matched by the order of the GPIO numbers. ' : ''}Any board in range that runs an ESP-NOW setup from this page joins in, and nothing checks who sent a message, so don’t use it for a lock, a heater or anything else that matters.`, 'advice']);
  if (s.matter) {
    const n = matterThings(s).length, left = matterLeft(s);
    if (!n) w.push([null, 'Matter has nothing for your app yet. Add a button and something for each press to switch, then link them. Or add a temperature sensor.', 'problem']);
    if (left.length) w.push([null, `An app takes ${MATTER_MAX} things from one board, so it leaves out ${left.map(x => x.g !== undefined ? called(s, x.g) : `the ${READINGS[x.read].name.toLowerCase()} from ${sensorName(s, x.by, partOf(x.read))}`).join(' and ')}.`, 'advice']);
    if (n) w.push([null, 'This is for trying Matter out at home. The board uses Espressif’s test identity, so apps treat it as an uncertified device. Don’t use it for a lock, a heater or anything else that matters.', 'advice'],
      [null, 'In the Arduino IDE, this needs Arduino-ESP32 core 4.0 or later, and Tools → Partition Scheme → Matter 4MB with spiffs. “Flash my board” sees to that itself.', 'advice']);
  }
  if (s.ble && (s.wifi || shares) && c.crowded) w.push([null, `${s.wifi ? 'The Bluetooth and Wi-Fi scans' : 'The Bluetooth scan and ESP-NOW'} together are too big for the ${b.chip}’s default partition. In the Arduino IDE, choose Tools → Partition Scheme → Huge APP. “Flash my board” sees to that itself.`, 'advice']);
  if (pwm.length > c.pwm) w.push([null, `The ${b.chip} has ${c.pwm} PWM channels and ${pwm.length} pins are set to PWM.`, 'problem']);
  if (I2C) {
    const { SDA, SCL } = I2C, a = inBus(s, SDA), d = inBus(s, SCL);
    if (a !== d) w.push([a ? SCL : SDA, `I2C needs both GPIO${SDA} (SDA) and GPIO${SCL} (SCL).`, 'problem']);
    if (a && d) w.push([SDA, `I2C needs pull-up resistors, typically 4.7 kΩ to 3V3.${b.leds.some(l => !l.rgb && [SDA, SCL].includes(l.gpio)) ? ' The onboard LED flickers with bus traffic.' : ''}`, 'advice']);
  }
  if (SPI && [SPI.MISO, SPI.MOSI, SPI.SS].some(g => g !== undefined && inBus(s, g)) && !inBus(s, SPI.SCK)) w.push([SPI.SCK, `SPI needs a clock. Set GPIO${SPI.SCK} (SCK) to SPI as well.`, 'problem']);
  if (s.boot && ['output', 'pwm'].includes(cfgOf(s, boot).mode)) w.push([boot, `BOOT shorts GPIO${boot} to ground while the pin is an output. Do not do this on a real board.`, 'problem']);
  for (const [g, x] of pins) {
    const p = b.pins[g], hold = c.hold[g];
    if (hold && x.mode === 'input' && (x.ext === hold[0] || (hold[0] === 'low' && x.ext === 'open' && x.pull === 'down'))) w.push([g, hold[1], 'problem']);
    if (g === boot && x.mode === 'input' && x.ext === 'low') w.push([g, `GPIO${g} is held low, so the next reset will not start your sketch.`, 'problem']);
    if (p.console) w.push([g, `GPIO${g} carries uploads and the serial monitor. Using it for something else can break both.`, 'problem']);
    if (p.usb) w.push([g, `GPIO${g} is part of the chip’s own USB connection, which stops working while the pin is in use.`, 'problem']);
    if (p.led?.also !== undefined && x.mode === 'rgb' && cfgOf(s, p.led.also).mode !== 'off') w.push([p.led.also, `GPIO${p.led.also} is in use, so the RGB LED won’t light on ${p.led.alsoOn}, which have it on that pin.`, 'problem']);
    if (p.led?.rgb && ['output', 'pwm'].includes(x.mode)) w.push([g, `The RGB LED on GPIO${g} needs a data signal. Choose RGB LED to light it.`, 'problem']);
    if (x.mode === 'input' && x.ext === 'open' && x.pull === 'none') w.push([g, `GPIO${g} is floating, so its readings will be random. Add a pull-up or pull-down${p.inputOnly ? ' resistor, because this pin has none inside' : ''}.`, 'problem']);
    if (x.mode === 'analog' && x.mv > c.adcMax) w.push([g, `GPIO${g} is above about ${+(c.adcMax / 1000).toFixed(1)} V, where the ADC stops being accurate. Use a voltage divider.`, 'problem']);
    if (x.mode === 'analog' && c.adc2wifi && p.adc.startsWith('ADC2')) w.push([g, `GPIO${g} is on ADC2, so readings can fail while Wi-Fi is on. Use an ADC1 pin if you need both.`, s.wifi || shares || s.matter ? 'problem' : 'advice']);
  }
  return w;
}

// Most RGB LEDs take green first. A board whose LED doesn't says so, and its sketch
// names the order, so the colours are right whichever board the IDE is set to.
const rgbCall = (b, pin) => {
  const { order } = b.leds.find(l => l.rgb && String(l.gpio) === String(pin)) ?? {};
  return order ? `rgbLedWriteOrdered(${pin}, LED_COLOR_ORDER_${order}, ` : `rgbLedWrite(${pin}, `;
};

// ESP-NOW, with room for n outputs. The firmware that runs any setup uses the same functions.
export const SHARE = {
  top: ['#include <WiFi.h>', '#include <esp_now.h>'],
  vars: n => ['uint8_t everyone[6] = { 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF };  // sends to every board in range', `volatile int8_t heard[${n}];  // what another board last said: 1 on, 0 off, -1 nothing new`, `bool told[${n}];`, `uint8_t repeats[${n}];`, `unsigned long toldAt[${n}];`],
  setup: 'startSharing();',
  fns: [`// Runs when a message arrives, at any moment, so it only notes what it says.
// Messages are "FFN1", which output it is, then 1 for on or 0 for off.
void onMessage(const esp_now_recv_info_t *from, const uint8_t *data, int length) {
  if (length == 6 && memcmp(data, "FFN1", 4) == 0 && data[4] < sizeof(heard)) heard[data[4]] = data[5] ? 1 : 0;
}`, `// Starts ESP-NOW on Wi-Fi channel 1. It needs no router and joins no network.
void startSharing() {
  for (volatile int8_t &said : heard) said = -1;
  WiFi.mode(WIFI_STA);
  while (!WiFi.STA.started()) delay(10);
  WiFi.setChannel(1);
  esp_now_peer_info_t peer = {};
  memcpy(peer.peer_addr, everyone, 6);
  peer.channel = 1;
  peer.ifidx = WIFI_IF_STA;
  bool ready = esp_now_init() == ESP_OK && esp_now_register_recv_cb(onMessage) == ESP_OK && esp_now_add_peer(&peer) == ESP_OK;
  Serial.println(ready ? "ESP-NOW is ready" : "ESP-NOW didn't start");
}`, `// Tells the other boards when output i changes here, three times in case one is
// missed. Returns whether it should be on, which is what another board last said.
bool share(uint8_t i, bool on) {
  int8_t said = heard[i];
  if (said >= 0) {
    heard[i] = -1;
    told[i] = said;
    repeats[i] = 0;
    if (said != on) Serial.println("Another board says:");
    return said;
  }
  if (on != told[i]) {
    told[i] = on;
    repeats[i] = 3;
  }
  if (repeats[i] && millis() - toldAt[i] >= 20) {
    repeats[i]--;
    toldAt[i] = millis();
    uint8_t message[6] = { 'F', 'F', 'N', '1', i, on };
    esp_now_send(everyone, message, sizeof(message));
  }
  return on;
}`],
};

// Matter, with room for n lights and plugs. The firmware that runs any setup uses the same functions.
export const MATTER = {
  top: ['#include <Matter.h>', '#include <atomic>'],
  vars: n => [...(n ? [`std::atomic<uint8_t> asked[${n}];  // what the app last asked for: 2 on, 1 off, 0 nothing new`, `bool known[${n}];  // what the app thinks it is`] : []), 'bool paired = false;'],
  select: 'Matter.selectNetwork(MATTER_NETWORK_WIFI);  // the app sends the Wi-Fi details over Bluetooth',
  type: { light: 'MatterOnOffLight', plug: 'MatterOnOffPlugin', temp: 'MatterTemperatureSensor', hum: 'MatterHumiditySensor' },
  follow: `// Keeps a light or plug the same here and in the app. Returns whether it should be on.
// The app can ask at any moment, so what it asks for is only noted until this runs.
template <class Device> bool follow(Device &device, uint8_t i, bool on) {
  uint8_t said = asked[i].exchange(0);
  if (said) {
    known[i] = said == 2;
    if (known[i] != on) Serial.println("The app says:");
    return known[i];
  }
  if (known[i] != on) {
    known[i] = on;
    device.setOnOff(on);
  }
  return on;
}`,
  temp: `// Sends a temperature to the app, to one decimal. With no answer from the sensor, the app keeps the last one.
void tellTemperature(MatterTemperatureSensor &sensor, float value) {
  if (!isnan(value)) sensor.setTemperature(round(value * 10) / 10);
}`,
  hum: `// Sends a humidity to the app, to the nearest percent. With no answer from the sensor, the app keeps the last one.
void tellHumidity(MatterHumiditySensor &sensor, float value) {
  if (!isnan(value)) sensor.setHumidity(round(value));
}`,
  say: `// Says how to pair the board, or how it's getting on. When the app removes the board,
// it restarts so that it can be paired again.
void sayMatter() {
  if (!Matter.isStackStarted()) {
    Serial.println("Matter didn't start");
    return;
  }
  bool now = Matter.isDeviceCommissioned();
  if (paired && !now) {
    Serial.println("The app removed this board, so it's restarting");
    delay(500);
    ESP.restart();
  }
  paired = now;
  if (!paired) Serial.printf("Matter is ready to pair. The code is %s\\n", Matter.getManualPairingCode().c_str());
  else Serial.println(Matter.isDeviceConnected() ? "Matter is connected" : "Matter is looking for the network");
}`,
};
const matterName = x => x.g !== undefined ? `${x.kind}${x.g}` : `${PARTS[partOf(x.read)].i2c ? partOf(x.read) : `dht${x.by}`}${x.kind === 'temp' ? 'Temperature' : 'Humidity'}`;

// How long an input has to stay the same before it counts, in ms.
export const BOUNCE = 30;
// [input, [[output, its link], ...]] for each input that controls something.
export const controls = s => [...list(s).reduce((m, [g]) => { const l = linkOf(s, g); return l ? m.set(l.by, [...(m.get(l.by) ?? []), [g, l]]) : m; }, new Map())];

// The pieces of a setup's sketch. scripts/runner.js builds the firmware that runs any
// setup from the same functions, so the two do the same thing.
// The firmware needs every reading kept, whether or not a rule uses it: that's what all is for.
export function compose(s, all = false) {
  const b = boardOf(s), { I2C, SPI, UART } = b.bus, top = [], vars = [], setup = [], loop = [], reads = [], pins = list(s);
  const use = g => g !== undefined && inBus(s, g) ? g : -1;
  if (I2C && inBus(s, I2C.SDA) && inBus(s, I2C.SCL)) { top.push('#include <Wire.h>'); setup.push(`Wire.begin(${I2C.SDA}, ${I2C.SCL});  // SDA, SCL`); }
  if (SPI && inBus(s, SPI.SCK)) {
    top.push('#include <SPI.h>');
    setup.push(`SPI.begin(${SPI.SCK}, ${use(SPI.MISO)}, ${use(SPI.MOSI)}, ${use(SPI.SS)});  // SCK, MISO, MOSI, SS`);
  }
  if (UART && (inBus(s, UART.RX) || inBus(s, UART.TX))) setup.push(`Serial1.begin(115200, SERIAL_8N1, ${use(UART.RX)}, ${use(UART.TX)});  // RX, TX`);
  const read = (g, call) => reads.push(`Serial.printf("GPIO${g}: %d\\n", ${call});`);
  const dht = [], turns = [];
  // The readings a rule or the display uses are kept as they're read. Each is NAN until there's an answer.
  const screen = shown(s), app = matterThings(s), kept = part => readsOf(part).filter(r => all || app.some(x => x.read === r) || screen.some(x => x.read === r) || list(s).some(([g]) => ruleOf(s, g)?.read === r));
  const clear = part => kept(part).map(r => `  ${READINGS[r].value} = NAN;\n`).join('');
  const keep = (read, value, pad = '  ') => kept(partOf(read)).includes(read) ? `${pad}${READINGS[read].value} = ${value};\n` : '';
  // What happens straight after a sensor is read: rules are checked, the app is told, and the display's copy is kept.
  const checks = (by, part) => [...readsOf(part).flatMap(read => [...followers(s, by, part).filter(([, r]) => r.read === read).map(([g]) => `check${g}(${READINGS[read].value ?? `volts${by}`});`),
    ...app.filter(x => +x.by === +by && x.read === read).map(x => `${x.kind === 'temp' ? 'tellTemperature' : 'tellHumidity'}(${matterName(x)}, ${READINGS[read].value});`)]),
    ...screen.flatMap((x, i) => +x.by === +by && partOf(x.read) === part ? [`shown[${i}] = ${READINGS[x.read].value ?? `volts${by} / 1000.0`};`] : [])];
  for (const part of new Set(READS.map(partOf))) if (part !== 'analog') vars.push(...kept(part).map(r => `float ${READINGS[r].value} = NAN;`));
  for (const [g, c] of pins) {
    const l = b.pins[g].led;
    if (c.part === 'dht22') {
      if (!dht.length) top.push('#include <DHT.h>');
      vars.push(`DHT dht${g}(${g}, DHT22);`);
      setup.push(`dht${g}.begin();`);
      dht.push(`readDHT(dht${g}, ${g});`, ...checks(g, 'dht22'));
      continue;
    }
    const motor = motors(s).find(m => m.g === g), m = motor ?? motorAt(s, g), test = m && testing(s, m);
    // A motor being tested is all written with its speed pin.
    if (test && !motor) continue;
    if (test) {
      vars.push(`int motor${g} = -1;`);
      setup.push(...[[m.in1, 'AIN1'], [m.in2, 'AIN2']].flatMap(([x, to]) => [`pinMode(${x}, OUTPUT);`, `digitalWrite(${x}, LOW);  // ${to}. With both low, the motor is off`]));
      loop.push(`int step${g} = millis() / ${test} % 4;  // forward, stop, backward, stop, ${test} ms each`, `if (step${g} != motor${g}) {`, `  motor${g} = step${g};`, `  digitalWrite(${m.in1}, step${g} == 0 ? HIGH : LOW);  // AIN1 high: forward`, `  digitalWrite(${m.in2}, step${g} == 2 ? HIGH : LOW);  // AIN2 high: backward`, `  Serial.println(step${g} == 0 ? "Motor: forward" : step${g} == 2 ? "Motor: backward" : "Motor: stopped");`, '}');
    }
    const name = l && (l.name ? l.name.replace(/^[A-Z]/, x => x.toLowerCase()) : l.rgb ? 'onboard RGB LED' : 'onboard LED');
    // A load starts off, and each switch is printed so it can be checked against the module.
    if (switches(c)) {
      vars.push(`bool load${g} = false;`);
      setup.push(`pinMode(${g}, OUTPUT);`, `digitalWrite(${g}, LOW);  // D4184 module off`);
      loop.push(`if (millis() / ${c.blink} % 2 != load${g}) {  // D4184 module switches every ${c.blink} ms`, `  load${g} = !load${g};`, `  digitalWrite(${g}, load${g} ? HIGH : LOW);`, `  Serial.println(load${g} ? "D4184 on GPIO${g}: ON" : "D4184 on GPIO${g}: OFF");`, '}');
      continue;
    }
    // A blink works out from the clock whether it should be on, so nothing else in loop() has to wait.
    if (blinks(c) && c.mode === 'output') {
      const [first, then] = c.value ? ['HIGH', 'LOW'] : ['LOW', 'HIGH'];
      setup.push(`pinMode(${g}, OUTPUT);`);
      loop.push(`digitalWrite(${g}, millis() / ${c.blink} % 2 ? ${then} : ${first});  // ${l && !l.rgb ? `${name} blinks` : c.part && c.part !== 'led' ? `the ${PARTS[c.part].name.toLowerCase()} switches on and off` : `an LED wired to GPIO${g} blinks`}, ${c.blink} ms each way`);
      continue;
    }
    // Some boards moved their RGB LED between versions, so send the same signal to
    // the other version's pin as well, unless that pin is in use.
    const also = c.mode === 'rgb' && l?.also !== undefined && cfgOf(s, l.also).mode === 'off' ? l.also : null;
    // An output that something controls starts off. The rest is below, once every pin is set up.
    if (driven(s, g)) {
      const send = on => c.mode === 'rgb' ? [g, ...(also === null ? [] : [also])].map(p => `${rgbCall(b, p)}${COLORS[c.color].map(v => on && v ? `on ? ${v} : 0` : '0').join(', ')});`) : [`digitalWrite(${g}, ${on ? c.value ? 'on ? LOW : HIGH' : 'on ? HIGH : LOW' : c.value ? 'HIGH' : 'LOW'});`];
      const what = m ? m.in1 === g ? 'the motor' : 'the motor reverse' : name ? `the ${name}` : (c.part ? `the ${PARTS[c.part].name.replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())}` : `GPIO${g}`);
      if (c.mode === 'output') setup.push(`pinMode(${g}, OUTPUT);`);
      setup.push(...send(false).map((l, i) => i ? l : `${l}  // ${what} off`));
      vars.push(`bool on${g} = false;`);
      const x = otherWay(s, g);
      turns.push(`${x !== null && !turns.some(t => t.includes(`void turn${x}(bool on) {`)) ? `void turn${x}(bool on);\n\n` : ''}// Switches ${what} on or off.${x === null ? '' : ' It can only go one way at a time, so the other way goes off first.'}
void turn${g}(bool on) {
  if (on == on${g}) return;
${x === null ? '' : `  if (on) turn${x}(false);\n`}  on${g} = on;
${send(true).map(l => `  ${l}`).join('\n')}
  Serial.println(on ? "GPIO${g} switched on" : "GPIO${g} switched off");
}`);
      const r = ruleOf(s, g);
      if (r) {
        const analog = r.read === 'analog-volts', say = v => analog ? `${Math.round(v * 1000)} mV` : amount(r.read, v).replace('°', ''), [on, off] = r.above ? ['>=', '<='] : ['<=', '>='];
        if (!analog) vars.push(`int missed${g} = 0;`);
        turns.push(`// Switches ${what} on at ${say(r.on)} or ${r.above ? 'above' : 'below'}, and off again at ${say(r.off)}.
// In between it stays as it is, so it doesn't flicker.
void check${g}(${analog ? 'int' : 'float'} value) {
${analog ? '' : `  if (isnan(value)) {  // the sensor didn't answer
    if (missed${g} < 3 && ++missed${g} == 3) turn${g}(false);  // three times in a row, so play it safe
    return;
  }
  missed${g} = 0;
`}  if (value ${on} ${inCode(r.read, r.on)}${x === null ? '' : ` && !on${x}`}) turn${g}(true);
  else if (value ${off} ${inCode(r.read, r.off)}) turn${g}(false);
}`);
      }
      continue;
    }
    if (blinks(c)) {
      const rgb = p => `${rgbCall(b, p)}${COLORS[c.color].map(v => v ? `lit${g} ? ${v} : 0` : '0').join(', ')});`;
      vars.push(`bool lit${g} = false;`);
      loop.push(`if (millis() / ${c.blink} % 2 == lit${g}) {  // ${name} blinks ${c.color}, ${c.blink} ms each way`, `  lit${g} = !lit${g};`, `  ${rgb(g)}`, ...(also === null ? [] : [`  ${rgb(also)}  // the same LED on ${l.alsoOn}`]), '}');
      continue;
    }
    if (c.mode === 'output') setup.push(`pinMode(${g}, OUTPUT);`, `digitalWrite(${g}, ${c.value ? 'HIGH' : 'LOW'});${l && !l.rgb ? `  // ${l.name ? l.name.replace(/^[A-Z]/, x => x.toLowerCase()) : 'onboard LED'} ${c.value === l.on ? 'on' : 'off'}` : m ? `  // ${m.in1 === g ? 'AIN1 high: forward' : 'AIN2 high: backward'}` : ''}`);
    if (c.mode === 'rgb') setup.push(`${rgbCall(b, g)}${COLORS[c.color].join(', ')});  // onboard RGB LED ${c.color}`, ...(also === null ? [] : [`${rgbCall(b, also)}${COLORS[c.color].join(', ')});  // the same LED on ${l.alsoOn}`]));
    if (c.mode === 'input') { setup.push(`pinMode(${g}, ${{ up: 'INPUT_PULLUP', down: 'INPUT_PULLDOWN', none: 'INPUT' }[c.pull]});`); read(g, `digitalRead(${g})`); }
    if (c.mode === 'pwm') {
      const bits = FREQS[c.freq];
      setup.push(`ledcAttach(${g}, ${c.freq}, ${bits});`, `ledcWrite(${g}, ${Math.round(c.duty / 100 * (2 ** bits - 1))});  // ${c.duty}% duty${motor ? ', the motor speed' : ''}`);
    }
    if (c.mode === 'analog' && checks(g, 'analog').length) { reads.push(`int volts${g} = analogReadMilliVolts(${g});`); read(g, `volts${g}`); reads.push(...checks(g, 'analog')); }
    else if (c.mode === 'analog') read(g, `(int)analogReadMilliVolts(${g})`);
  }
  // Something prints regularly, so a serial monitor shows the sketch is alive:
  // pin readings, an I2C scan, a Wi-Fi or Bluetooth scan, or else a line saying what the sketch is doing.
  const i2c = top.includes('#include <Wire.h>'), fns = [...turns], jobs = [];
  // Each input that controls something, with what it controls.
  controls(s).forEach(([by, outs], i) => {
    const level = onLow(s.cfg[by]) ? 'LOW' : 'HIGH';
    vars.push(`bool active${by} = false;`, `unsigned long changed${by} = 0;`, ...outs.filter(([, l]) => l.stay).map(([g]) => `unsigned long left${g} = 0;`));
    if (!i) setup.push('delay(10);  // lets the inputs settle');
    setup.push(`active${by} = digitalRead(${by}) == ${level};`, ...outs.filter(([, l]) => !l.toggle).map(([g]) => `if (active${by}) turn${g}(true);`));
    loop.push(`bool now${by} = digitalRead(${by}) == ${level};  // GPIO${by} is on when it reads ${level}`, `if (now${by} == active${by}) changed${by} = millis();`,
      `else if (millis() - changed${by} >= ${BOUNCE}) {  // steady for ${BOUNCE} ms, so not the flicker as a button is pressed`, `  active${by} = now${by};`,
      ...outs.flatMap(([g, l]) => l.toggle ? [`  if (active${by}) turn${g}(!on${g});  // each press switches it`] : l.stay ? [`  if (active${by}) turn${g}(true);`, `  else left${g} = millis();`] : [`  turn${g}(active${by});`]), '}',
      ...outs.filter(([, l]) => l.stay).map(([g, l]) => `if (on${g} && !active${by} && millis() - left${g} >= ${l.stay * 1000}UL) turn${g}(false);  // stays on for ${stayText(l.stay)}`));
  });
  const shares = shared(s);
  if (shares.length) {
    top.push(...SHARE.top);
    vars.push(...SHARE.vars(shares.length));
    fns.push(...SHARE.fns);
    setup.push(SHARE.setup);
    loop.push(...shares.map((g, i) => `if (share(${i}, on${g}) != on${g}) turn${g}(!on${g});  // the same on every board`));
  }
  if (app.length) {
    const on = app.filter(x => x.g !== undefined);
    top.push(...MATTER.top);
    vars.push(...app.map(x => `${MATTER.type[x.kind]} ${matterName(x)};`), ...MATTER.vars(on.length));
    fns.push(...(on.length ? [MATTER.follow] : []), ...['temp', 'hum'].filter(k => app.some(x => x.kind === k)).map(k => MATTER[k]), MATTER.say);
    setup.push(MATTER.select, ...on.flatMap((x, i) => [`${matterName(x)}.begin(true);`, `${matterName(x)}.onChange([](bool on) { asked[${i}] = on ? 2 : 1; return true; });`]),
      ...app.filter(x => x.g === undefined).map(x => `${matterName(x)}.begin();`), 'Matter.begin();', ...on.map(x => `${matterName(x)}.setOnOff(false);  // it starts off, whatever the app remembers`));
    loop.push(...on.map((x, i) => `if (follow(${matterName(x)}, ${i}, on${x.g}) != on${x.g}) turn${x.g}(!on${x.g});  // the same here and in the app`));
  }
  if (s.wifi) {
    if (!shares.length) top.push('#include <WiFi.h>');
    vars.push('unsigned long scanStarted = 0;');
    setup.push('WiFi.mode(WIFI_STA);  // only scans, never joins a network');
    fns.push(`// Scans for nearby Wi-Fi networks in the background and prints each one's
// signal strength (RSSI, in dBm: the closer to 0, the stronger).
void checkWiFi() {
  int found = WiFi.scanComplete();
  if (found == WIFI_SCAN_RUNNING) return;
  if (found == 0) Serial.println("No Wi-Fi networks found.");
  if (found > 0) {
    Serial.printf("%d Wi-Fi network%s found:\\n", found, found == 1 ? "" : "s");
    for (int i = 0; i < found; i++) {
      int rssi = WiFi.RSSI(i);
      const char *signal = rssi >= -50 ? "excellent" : rssi >= -60 ? "good" : rssi >= -70 ? "fair" : rssi >= -80 ? "weak" : "very weak";
      Serial.printf("  %4d dBm  %-9s  %s (channel %d)\\n", rssi, signal, WiFi.SSID(i).c_str(), WiFi.channel(i));
    }
  }
  if (found >= 0) WiFi.scanDelete();
  if (!scanStarted || millis() - scanStarted >= 5000) {
    scanStarted = millis();
    WiFi.scanNetworks(true);  // true: carry on while it scans
  }
}`);
    loop.push('checkWiFi();  // lists nearby networks every 5 seconds');
  }
  if (s.ble && boardOf(s).c.ble) {
    top.push('#include <BLE.h>', '#include <algorithm>', '#include <vector>');
    vars.push('unsigned long bleStarted = 0;', 'bool blePrinted = true;');
    setup.push('BLE.begin();', 'BLE.getScan().setActiveScan(true);  // asks devices for their names too', 'BLE.getScan().setFilterDuplicates(true);');
    fns.push(`// Listens for nearby Bluetooth Low Energy devices in the background and prints
// each one's signal strength, strongest first. It never connects or pairs.
void checkBluetooth() {
  BLEScan scan = BLE.getScan();
  if (!blePrinted && millis() - bleStarted >= 4000 && !scan.isScanning()) {
    blePrinted = true;
    BLEScan::Results results = scan.getResults();
    std::vector<BLEAdvertisedDevice> found(results.begin(), results.end());
    std::sort(found.begin(), found.end(), [](const BLEAdvertisedDevice &a, const BLEAdvertisedDevice &b) { return a.getRSSI() > b.getRSSI(); });
    if (found.empty()) Serial.println("No Bluetooth devices found.");
    else Serial.printf("%d Bluetooth device%s found:\\n", (int)found.size(), found.size() == 1 ? "" : "s");
    for (size_t i = 0; i < found.size() && i < 15; i++) {
      int rssi = found[i].getRSSI();
      const char *signal = rssi >= -50 ? "excellent" : rssi >= -60 ? "good" : rssi >= -70 ? "fair" : rssi >= -80 ? "weak" : "very weak";
      Serial.printf("  %4d dBm  %-9s  %s  %s\\n", rssi, signal, found[i].getAddress().toString().c_str(), found[i].haveName() ? found[i].getName().c_str() : "(no name)");
    }
    if (found.size() > 15) Serial.printf("  and %d more\\n", (int)found.size() - 15);
  }
  if (!bleStarted || millis() - bleStarted >= 10000) {
    bleStarted = millis();
    blePrinted = false;
    scan.start(4000);  // listens for 4 seconds while the sketch carries on
  }
}`);
    loop.push('checkBluetooth();  // lists nearby Bluetooth devices every 10 seconds');
  }
  if (reads.length) jobs.push([500, 'printed', reads]);
  if (dht.length) {
    fns.push(`// Prints the temperature and humidity from a DHT22.
void readDHT(DHT &sensor, int pin) {
  float humidity = sensor.readHumidity(), temperature = sensor.readTemperature();
${keep('dht22-temp', 'temperature')}${keep('dht22-hum', 'humidity')}  if (isnan(humidity) || isnan(temperature)) Serial.printf("No answer from the DHT22 on GPIO%d. Check the wiring.\\n", pin);
  else Serial.printf("DHT22 temperature (GPIO%d): %.1f C, humidity (GPIO%d): %.0f %%\\n", pin, temperature, pin, humidity);
}`);
    jobs.push([2500, 'sensed', dht]);
  }
  const onBus = i2c ? partsOf(cfgOf(s, I2C.SDA)) : [];
  if (onBus.includes('bme280')) {
    top.push('#include <Adafruit_BME280.h>');
    vars.push('Adafruit_BME280 climate;', 'bool climateReady = false;');
    fns.push(`// Prints the temperature, humidity and air pressure from a BME280.
// If the sensor is missing or comes loose, it keeps looking for it.
void readClimate() {
${clear('bme280')}  if (!climateReady) climateReady = climate.begin(0x76) || climate.begin(0x77);
  float temperature = climateReady ? climate.readTemperature() : NAN;
  if (isnan(temperature)) {
    climateReady = false;
    Serial.println("No BME280 found at 0x76 or 0x77. Check the wiring.");
    return;
  }
${keep('bme280-temp', 'temperature')}${keep('bme280-hum', 'climate.readHumidity()')}  Serial.printf("BME280 temperature: %.1f C, humidity: %.0f %%, pressure: %.0f hPa\\n", temperature, climate.readHumidity(), climate.readPressure() / 100);
}`);
    jobs.push([2000, 'climateRead', ['readClimate();', ...checks(I2C.SDA, 'bme280')]]);
  }
  if (onBus.includes('oled')) {
    top.push('#include <Adafruit_SSD1306.h>');
    vars.push('Adafruit_SSD1306 display(128, 64, &Wire, -1);', 'bool displayReady = false;');
    setup.push('Wire.beginTransmission(0x3C);  // is there a display?', 'displayReady = Wire.endTransmission() == 0 && display.begin(SSD1306_SWITCHCAPVCC, 0x3C);', 'Serial.println(displayReady ? "OLED display ready." : "No OLED display found at 0x3C. Check the wiring.");');
    if (screen.length) vars.push(`float shown[${screen.length}] = { ${screen.map(() => 'NAN').join(', ')} };  // what the display shows. NAN is no answer yet`);
    if (screen.length || all) fns.push(`// Shows one reading, or dashes if its sensor isn't answering. A big one takes half the display.
void showReading(int y, bool big, const char *name, const char *from, float value, int places, const char *unit) {
  char text[16] = "--";
  if (!isnan(value)) snprintf(text, sizeof(text), "%.*f", places, value);
  int size = big ? 3 : 2, wide = strlen(unit) * 6;  // a letter is 6 dots wide at size 1
  display.setTextSize(1);
  display.setCursor(0, big || from[0] ? y : y + 4);
  display.print(name);
  if (from[0]) display.setCursor(big ? 128 - (int)strlen(from) * 6 : 0, big ? y : y + 8);
  display.print(from);
  display.setCursor(128 - wide, big ? y + 23 : y + 7);
  display.print(unit);
  display.setTextSize(size);
  display.setCursor(125 - wide - (int)strlen(text) * 6 * size, big ? y + 9 : y);
  display.print(text);
}`);
    if (screen.length) fns.push(`// Shows what the sensors read.
void drawDisplay() {
  if (!displayReady) return;
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
${screen.map((x, i) => `  showReading(${i * (screen.length > 2 ? 16 : 32)}, ${screen.length < 3}, "${x.name}", "${x.from}", shown[${i}], ${x.dp}, "${x.unit}");`).join('\n')}
  display.display();
}`);
    else fns.push(`// Shows a message and how long the board has been running.
void drawDisplay() {
  if (!displayReady) return;
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(2);
  display.setCursor(0, 0);
  display.println("It works!");
  display.setTextSize(1);
  display.setCursor(0, 32);
  display.printf("Up for %lu s", millis() / 1000);
  display.display();
}`);
    jobs.push([1000, 'drawn', ['drawDisplay();']]);
  }
  if (onBus.includes('veml7700')) {
    vars.push('bool lightReady = false;');
    fns.push(`// Prints the light level in lux from a VEML7700, without needing a library.
// If the sensor is missing or comes loose, it keeps looking for it.
void readLight() {
${clear('veml7700')}  if (!lightReady) {
    Wire.beginTransmission(0x10);
    Wire.write(0x00);  // settings: on, gain 1/8, 100 ms per reading
    Wire.write(0x00);  // low byte
    Wire.write(0x10);  // high byte
    lightReady = Wire.endTransmission() == 0;
    Serial.println(lightReady ? "VEML7700 found." : "No VEML7700 found at 0x10. Check the wiring.");
    return;  // the first reading needs a moment
  }
  Wire.beginTransmission(0x10);
  Wire.write(0x04);  // the light reading
  if (Wire.endTransmission(false) != 0 || Wire.requestFrom(0x10, 2) != 2) {
    lightReady = false;
    Serial.println("The VEML7700 stopped answering.");
    return;
  }
  uint16_t counts = Wire.read();
  counts |= Wire.read() << 8;
  float lux = counts * 0.5376;
  // Vishay's correction, which matters most above 1000 lux.
  lux = (((6.0135e-13 * lux - 9.3924e-9) * lux + 8.1488e-5) * lux + 1.0023) * lux;
${keep('veml7700-light', 'lux')}  const char *light = counts == 65535 ? "too bright to measure" : lux < 1 ? "dark" : lux < 50 ? "dim" : lux < 1000 ? "indoor light" : lux < 10000 ? "bright" : "daylight";
  Serial.printf("Light: %.1f lux (%s)\\n", lux, light);
}`);
    jobs.push([1000, 'measured', ['readLight();', ...checks(I2C.SDA, 'veml7700')]]);
  }
  if (onBus.includes('aht20')) {
    vars.push('bool ahtAsked = false;');
    fns.push(`// Prints the temperature and humidity from an AHT20, without needing a library.
// Each time, it reads the answer to the last request and then asks again.
void readAHT20() {
${clear('aht20')}  if (!ahtAsked) {
    Wire.beginTransmission(0x38);
    Wire.write(0xBE);  // set the sensor up
    Wire.write(0x08);
    Wire.write(0x00);
    Wire.endTransmission();
    delay(10);
  } else if (Wire.requestFrom(0x38, 6) == 6) {
    uint8_t d[6];
    for (uint8_t &b : d) b = Wire.read();
    uint32_t humidity = (uint32_t)d[1] << 12 | (uint32_t)d[2] << 4 | d[3] >> 4;
    uint32_t temperature = (uint32_t)(d[3] & 0x0F) << 16 | (uint32_t)d[4] << 8 | d[5];
${kept('aht20').length ? `    if (!(d[0] & 0x80)) {
${keep('aht20-temp', 'temperature * 200.0 / 1048576 - 50', '      ')}${keep('aht20-hum', 'humidity * 100.0 / 1048576', '      ')}      Serial.printf("AHT20 temperature: %.1f C, humidity: %.0f %%\\n", temperature * 200.0 / 1048576 - 50, humidity * 100.0 / 1048576);
    }` : '    if (!(d[0] & 0x80)) Serial.printf("AHT20 temperature: %.1f C, humidity: %.0f %%\\n", temperature * 200.0 / 1048576 - 50, humidity * 100.0 / 1048576);'}
  }
  Wire.beginTransmission(0x38);
  Wire.write(0xAC);  // take a reading, ready in 80 ms
  Wire.write(0x33);
  Wire.write(0x00);
  ahtAsked = Wire.endTransmission() == 0;
  if (!ahtAsked) Serial.println("No AHT20 found at 0x38. Check the wiring.");
}`);
    jobs.push([2000, 'ahtRead', ['readAHT20();', ...checks(I2C.SDA, 'aht20')]]);
  }
  if (onBus.includes('bh1750')) {
    vars.push('bool luxReady = false;');
    fns.push(`// Prints the light level in lux from a BH1750, without needing a library.
// If the sensor is missing or comes loose, it keeps looking for it.
void readBH1750() {
${clear('bh1750')}  if (!luxReady) {
    Wire.beginTransmission(0x23);
    Wire.write(0x10);  // measure all the time, to the nearest lux
    luxReady = Wire.endTransmission() == 0;
    Serial.println(luxReady ? "BH1750 found." : "No BH1750 found at 0x23. Check the wiring.");
    return;  // the first reading needs a moment
  }
  if (Wire.requestFrom(0x23, 2) != 2) {
    luxReady = false;
    Serial.println("The BH1750 stopped answering.");
    return;
  }
  uint16_t counts = Wire.read() << 8;
  counts |= Wire.read();
${keep('bh1750-light', 'counts / 1.2')}  Serial.printf("BH1750 light: %.1f lux\\n", counts / 1.2);
}`);
    jobs.push([1000, 'luxRead', ['readBH1750();', ...checks(I2C.SDA, 'bh1750')]]);
  }
  if (onBus.includes('mpu6050')) {
    vars.push('bool motionReady = false;');
    fns.push(`// Prints which way is down from an MPU6050, in g, without needing a library.
// If the sensor is missing or comes loose, it keeps looking for it.
void readMotion() {
  if (!motionReady) {
    Wire.beginTransmission(0x68);
    Wire.write(0x6B);  // it starts asleep, so wake it
    Wire.write(0x00);
    motionReady = Wire.endTransmission() == 0;
    Serial.println(motionReady ? "MPU6050 found." : "No MPU6050 found at 0x68. Check the wiring.");
    return;  // the first reading needs a moment
  }
  Wire.beginTransmission(0x68);
  Wire.write(0x3B);  // the three acceleration readings
  if (Wire.endTransmission(false) != 0 || Wire.requestFrom(0x68, 6) != 6) {
    motionReady = false;
    Serial.println("The MPU6050 stopped answering.");
    return;
  }
  float g[3];
  for (float &axis : g) {
    uint16_t raw = Wire.read() << 8;
    raw |= Wire.read();
    axis = (int16_t)raw / 16384.0;
  }
  Serial.printf("MPU6050 X: %.2f g, Y: %.2f g, Z: %.2f g\\n", g[0], g[1], g[2]);
}`);
    jobs.push([500, 'motionRead', ['readMotion();']]);
  }
  if (onBus.includes('ina219')) {
    fns.push(`// Reads one of the INA219's registers. Returns false if it doesn't answer.
bool readINA219(uint8_t address, uint16_t &value) {
  Wire.beginTransmission(0x40);
  Wire.write(address);
  if (Wire.endTransmission(false) != 0 || Wire.requestFrom(0x40, 2) != 2) return false;
  value = Wire.read() << 8;
  value |= Wire.read();
  return true;
}

// Prints the voltage and current from an INA219, without needing a library.
// The sums are for the usual module, with a 0.1 ohm resistor marked R100.
void readPower() {
${clear('ina219')}  uint16_t shunt, bus;
  if (!readINA219(0x01, shunt) || !readINA219(0x02, bus)) {
    Serial.println("No INA219 found at 0x40. Check the wiring.");
    return;
  }
${keep('ina219-volts', '(bus >> 3) * 0.004')}${keep('ina219-amps', '(int16_t)shunt * 0.1')}  Serial.printf("INA219 voltage: %.2f V, current: %.1f mA\\n", (bus >> 3) * 0.004, (int16_t)shunt * 0.1);
}`);
    jobs.push([1000, 'powerRead', ['readPower();', ...checks(I2C.SDA, 'ina219')]]);
  }
  if (i2c && !onBus.length) {
    fns.push(`// Lists every device that answers on the I2C bus.
void scanI2C() {
  Serial.println("Scanning I2C (SDA GPIO${I2C.SDA}, SCL GPIO${I2C.SCL})...");
  int found = 0;
  for (uint8_t address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    if (Wire.endTransmission() == 0) {
      Serial.printf("  Device at 0x%02X\\n", address);
      found++;
    }
  }
  if (found) Serial.printf("  %d found\\n", found);
  else Serial.println("  Nothing found. Check the wiring and the pull-up resistors.");
}`);
    jobs.push([3000, 'scanned', ['scanI2C();']]);
  }
  if (app.length) jobs.push([5000, 'told', ['sayMatter();']]);
  const scans = s.wifi || (s.ble && boardOf(s).c.ble), doing = [];
  if (!jobs.length && !scans) {
    const tested = motors(s).filter(m => testing(s, m)).flatMap(m => [m.g, m.in1, m.in2]);
    doing.push(...pins.flatMap(([g, c]) => switches(c) || tested.includes(g) ? [] : c.mode === 'output' ? [`GPIO${g} ${blinks(c) ? 'blinking' : c.value ? 'high' : 'low'}`]
      : c.mode === 'pwm' ? [`GPIO${g} PWM ${c.duty}%`] : c.mode === 'rgb' ? [`RGB LED ${blinks(c) ? 'blinking ' : ''}${c.color}`] : []));
    if (top.includes('#include <SPI.h>')) doing.push('SPI ready');
    if (setup.some(l => l.startsWith('Serial1.begin'))) doing.push('Serial1 ready');
    if (doing.length) jobs.push([1000, 'printed', [`Serial.println("Running: ${doing.join(', ')}");`]]);
  }
  return { top, vars, fns, jobs, setup, loop, doing };
}

export function sketch(s) {
  const { top, vars, fns, jobs, setup, loop } = compose(s), scans = s.wifi || (s.ble && boardOf(s).c.ble);
  if (jobs.length || scans || list(s).some(([, c]) => switches(c)) || motors(s).some(m => testing(s, m))) setup.unshift('Serial.begin(115200);');
  // One job and nothing blinking can simply pause between runs. Otherwise each
  // runs on its own timer, so nothing has to wait.
  if (jobs.length === 1 && !loop.length) loop.push(...jobs[0][2], `delay(${jobs[0][0]});`);
  else for (const [ms, last, lines] of jobs) {
    vars.push(`unsigned long ${last} = 0;`);
    loop.push(`if (millis() - ${last} >= ${ms}) {`, `  ${last} = millis();`, ...lines.map(r => `  ${r}`), '}');
  }
  const body = a => a.map(l => `  ${l}`).join('\n');
  return `${top.length ? top.join('\n') + '\n\n' : ''}${vars.length ? vars.join('\n') + '\n\n' : ''}${fns.length ? fns.join('\n\n') + '\n\n' : ''}void setup() {\n${body(setup)}${setup.length ? '\n' : ''}}\n\nvoid loop() {\n${body(loop)}${loop.length ? '\n' : ''}}\n`;
}

export const isEmpty = s => !s.wifi && !s.ble && !s.espnow && !s.matter && !Object.values(s.cfg).some(c => c.mode !== 'off');
// What's worth keeping of a setup: what was chosen, not what the simulation is doing. restore() reads it back.
export const pack = ({ cfg, wifi, ble, espnow, matter }) => ({ cfg, wifi: !!wifi, ble: !!ble, espnow: !!espnow, matter: !!matter });
// Saved state comes from localStorage, so keep only what the simulator understands.
export function restore(raw, board = DEFAULT) {
  const matter = raw?.matter === true && !!BOARDS[board].c.matter; // it has the radio to itself
  const pins = BOARDS[board].pins, out = { board, cfg: {}, boot: false, run: 'normal', wifi: !matter && raw?.wifi === true, ble: !matter && raw?.ble === true && !!BOARDS[board].c.ble, espnow: !matter && raw?.espnow === true, matter };
  if (!raw || typeof raw.cfg !== 'object' || !raw.cfg) return blank(board);
  const ok = {
    value: v => v === 0 || v === 1, duty: v => Number.isInteger(v) && v >= 0 && v <= 100, freq: v => Object.hasOwn(FREQS, v),
    mv: v => Number.isInteger(v) && v >= 0 && v <= 3300, pull: v => ['up', 'down', 'none'].includes(v), color: v => Object.hasOwn(COLORS, v), ext: v => ['open', 'high', 'low'].includes(v),
  };
  for (const [g, c] of Object.entries(raw.cfg)) {
    if (!Object.hasOwn(pins, g) || !modesFor(pins[g]).includes(c?.mode)) continue;
    const d = configure(c.mode, pins[g]);
    for (const k in d) if (k !== 'mode' && ok[k](c[k]) && !(k === 'pull' && pins[g].inputOnly)) d[k] = c[k];
    if (blinks({ ...d, blink: c.blink })) d.blink = c.blink;
    const part = cleanParts(c.part, c.mode, pins[g]);
    if (part) d.part = part;
    if (part === 'tb6612') Object.assign(d, { in1: c.in1, in2: c.in2 });
    if (c.mode !== 'off' && cleanLabel(c.label)) d.label = cleanLabel(c.label);
    if (Number.isInteger(c.by) && canBeControlled(d)) Object.assign(d, { by: c.by, toggle: c.toggle, stay: c.stay, rule: cleanRule(c.rule) });
    out.cfg[g] = d;
  }
  return tidy(out);
}
