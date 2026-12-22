// Checks that the firmware that runs any setup does exactly what the page's own
// sketch does. Both are built for this computer with a pretend Arduino
// (scripts/pretend) and run for 26 pretend seconds, with parts that answer and
// parts that don't. Every pin write, bus message and printed line has to match.
// Needs clang++, which comes with Apple's command line tools. Run: npm run compare
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BOARDS } from '../src/boards.js';
import { PARTS } from '../src/parts.js';
import { addPart } from '../src/pick.js';
import { READS, cleanRule, partOf, readsOf, sensorsOn } from '../src/readings.js';
import { encode, kindOf } from '../src/setup.js';
import { BLINKS, COLORS, FREQS, MOTOR, STAYS, blank, canBeControlled, canControl, configure, initial, link, modesFor, motors, presets, setMotor, restore, sketch } from '../src/sim.js';
import { runner } from './runner.js';

const run = promisify(execFile), work = mkdtempSync(join(tmpdir(), 'ff-compare-')), mock = fileURLToPath(new URL('pretend', import.meta.url));
// The libraries a sketch includes are all in the one pretend header.
mkdirSync(join(work, 'inc'));
for (const h of ['Wire', 'SPI', 'DHT', 'Adafruit_BME280', 'Adafruit_SSD1306', 'WiFi', 'BLE', 'esp_now', 'esp_partition', 'Matter']) writeFileSync(join(work, 'inc', `${h}.h`), '#include <Arduino.h>\n');
const build = async (name, code) => {
  writeFileSync(join(work, `${name}.cpp`), `#include <Arduino.h>\n${code}`);
  await run('clang++', ['-std=c++17', '-w', '-fsanitize=address,undefined', '-I', mock, '-I', join(work, 'inc'), '-o', join(work, name), join(work, `${name}.cpp`)]);
  return join(work, name);
};

// Every example and part on every board, everything at once, and a few hundred at random.
let seed = 7;
const any = a => a[(seed = (seed * 1103515245 + 12345) % 2147483648) % a.length];
const setups = [], LEVELS = { temp: [24.3, 26.1], hum: [47, 53], light: [400, 900], volts: [1.15, 2.2], amps: [100, 900] };
const ruleFor = (read, above) => { const [a, b] = LEVELS[read.split('-')[1]]; return cleanRule({ read, above, on: above ? b : a, off: above ? a : b }); };
for (const id of Object.keys(BOARDS)) {
  for (const k of Object.keys(presets(id))) setups.push(initial(id, k));
  for (const k of Object.keys(PARTS)) { const { s } = addPart(blank(id), k); if (s) setups.push(s); }
  const full = Object.keys(PARTS).reduce((s, k) => addPart(s, k).s ?? s, blank(id));
  setups.push(full, { ...full, wifi: true, ble: !!BOARDS[id].c.ble });
  // A button, a touch button or a motion sensor controlling each kind of output, every way.
  for (const from of ['button', 'touch', 'pir']) for (const to of ['relay', 'led', 'd4184', 'buzzer']) for (const how of [{ toggle: true }, {}, { stay: 5 }]) {
    const a = addPart(blank(id), from), z = addPart(a.s, to);
    setups.push(link(z.s, z.at, a.at, how));
  }
  // ESP-NOW with one output, with two, with a motor's two directions, and with something it doesn't share.
  const add2 = (s, ...ks) => ks.reduce((s, k) => s && addPart(s, k).s, s), find = (s, k) => Object.keys(s.cfg).filter(g => s.cfg[g].part === k);
  for (const ks of [['button', 'led'], ['button', 'relay'], ['button', 'led', 'relay'], ['touch', 'buzzer', 'dht22']]) for (const ble of [false, !!BOARDS[id].c.ble]) {
    const x = add2(blank(id), ...ks);
    if (x) setups.push({ ...ks.filter(k => ['led', 'relay', 'buzzer'].includes(k)).reduce((s, k) => link(s, find(s, k)[0], find(s, ks[0])[0], { toggle: true }), x), espnow: true, ble });
  }
  // Matter with lights and plugs, sensors, both, more than it has room for, and a reading that also switches something.
  if (BOARDS[id].c.matter) {
    const joined = (...ks) => { const x = add2(blank(id), ...ks), by = x && find(x, 'button')[0]; return x && { ...Object.keys(x.cfg).filter(g => ['led', 'relay', 'buzzer'].includes(x.cfg[g].part)).reduce((s, g) => link(s, g, by, { toggle: true }), x), matter: true }; };
    for (const ks of [['button', 'led'], ['button', 'relay'], ['button', 'led', 'relay', 'buzzer'], ['bme280'], ['dht22'], ['aht20', 'oled'], ['button', 'led', 'relay', 'bme280', 'dht22'], ['bme280', 'aht20', 'dht22', 'dht22'], ['pot', 'button', 'led']]) { const x = joined(...ks); if (x) setups.push(x); }
    const warm = joined('button', 'led', 'dht22', 'd4184');
    if (warm) setups.push(link(warm, find(warm, 'd4184')[0], find(warm, 'dht22')[0], { rule: ruleFor('dht22-temp', true) }));
    const spin = add2(blank(id), 'tb6612', 'button', 'button');
    if (spin) { const [m] = motors(spin), [p, q] = find(spin, 'button'); setups.push({ ...link(link(spin, m.in1, p, { toggle: true }), m.in2, q, { toggle: true }), matter: true }); }
    const lamp = BOARDS[id].leds[0], x = add2(blank(id), 'button');
    if (lamp) setups.push({ ...link({ ...x, cfg: { ...x.cfg, [lamp.gpio]: lamp.rgb ? { mode: 'rgb', color: 'blue' } : { mode: 'output', value: lamp.on } } }, lamp.gpio, find(x, 'button')[0], { toggle: true }), matter: true });
  }
  const turns = add2(blank(id), 'tb6612', 'button', 'button');
  if (turns) { const [m] = motors(turns), [p, q] = find(turns, 'button'); setups.push({ ...link(link(turns, m.in1, p, { toggle: true }), m.in2, q, { toggle: true }), espnow: true }, { ...link(link(turns, m.in1, p, { toggle: true }), m.in2, q, {}), espnow: true }); }
  // Each reading controlling each kind of output, both ways, with levels the pretend sensors pass.
  for (const read of READS) for (const to of ['relay', 'led', 'light']) for (const above of [true, false]) {
    const part = partOf(read), a = addPart(blank(id), part === 'analog' ? 'pot' : part), light = BOARDS[id].leds[0];
    const z = !a.s ? {} : to !== 'light' ? addPart(a.s, to) : light && !a.s.cfg[light.gpio] ? { at: light.gpio, s: { ...a.s, cfg: { ...a.s.cfg, [light.gpio]: light.rgb ? { mode: 'rgb', color: 'blue' } : { mode: 'output', value: light.on } } } } : {};
    if (z.s) setups.push(link(z.s, z.at, a.at, { rule: ruleFor(read, above) }));
  }
  // The display with each sensor, two alike, more readings than it has room for, and one that also switches something.
  const add = (...ks) => ks.reduce((s, k) => s && addPart(s, k).s, blank(id));
  for (const ks of [...new Set(READS.map(partOf))].map(k => [k === 'analog' ? 'pot' : k]).concat([['dht22', 'dht22'], ['pot', 'pot'], ['pot', 'soil', 'ldr'], ['bme280', 'aht20'], ['pot', 'ina219'], ['dht22', 'pot', 'bh1750'], ['bme280', 'ina219', 'veml7700', 'bh1750']])) {
    const x = add('oled', ...ks);
    if (x) setups.push(x);
  }
  const both = add('oled', 'dht22', 'relay');
  if (both) { const at = k => Object.keys(both.cfg).find(g => both.cfg[g].part === k); setups.push(link(both, at('relay'), at('dht22'), { rule: ruleFor('dht22-temp', true) })); }
  // A motor doing each thing it can, and with a button for each direction.
  const motor = addPart(blank(id), 'tb6612').s, [m] = motors(motor);
  for (const k of Object.keys(MOTOR)) setups.push(setMotor(motor, m, k));
  const one = addPart(motor, 'button'), two = one.s && addPart(one.s, 'button');
  for (const how of [{ toggle: true }, {}, { stay: 5 }]) { const l = link(one.s, m.in1, one.at, how); setups.push(l, ...(two.s ? [link({ ...l, cfg: { ...two.s.cfg, ...l.cfg } }, m.in2, two.at, how)] : [])); }
  // Both directions from one button, from a button and a reading, and from two readings that are both met.
  if (one.s) for (const how of [{ toggle: true }, {}]) setups.push(link(link(one.s, m.in1, one.at, how), m.in2, one.at, how));
  const hot = one.s && addPart(one.s, 'dht22');
  if (hot?.s) for (const [x, y] of [[m.in1, m.in2], [m.in2, m.in1]]) {
    const r = link(hot.s, x, hot.at, { rule: ruleFor('dht22-temp', true) });
    for (const how of [{ toggle: true }, {}, { stay: 5 }]) setups.push(link(r, y, one.at, how));
    for (const read of ['dht22-hum', 'dht22-temp']) for (const above of [true, false]) setups.push(link(r, y, hot.at, { rule: ruleFor(read, above) }));
  }
  for (let n = 0; n < 20; n++) {
    const cfg = {}, parts = Object.keys(PARTS);
    for (const [g, p] of Object.entries(BOARDS[id].pins)) {
      const mode = any(['off', ...modesFor(p)]);
      if (!mode || mode === 'off') continue;
      cfg[g] = { ...configure(mode, p), value: any([0, 1]), blink: any([undefined, ...BLINKS.map(b => b[0])]), color: any(Object.keys(COLORS)), pull: any(['up', 'down', 'none']), duty: any([0, 1, 33, 50, 100]), freq: +any(Object.keys(FREQS)), part: any([undefined, any(parts), `${any(parts)},${any(parts)}`]) };
    }
    const inputs = Object.keys(cfg).filter(g => canControl(cfg[g]));
    for (const c of Object.values(cfg)) if (inputs.length && canBeControlled(c)) Object.assign(c, { by: any([undefined, +any(inputs)]), ...any([{ toggle: true }, {}, { stay: any(STAYS.slice(0, 1)) }]) });
    const readers = Object.keys(cfg).filter(g => sensorsOn(cfg[g]).length);
    for (const c of Object.values(cfg)) if (readers.length && canBeControlled(c) && any([0, 1])) { const g = any(readers); Object.assign(c, { by: +g, rule: ruleFor(any(readsOf(any(sensorsOn(cfg[g])))), any([true, false])) }); }
    setups.push(restore({ cfg, wifi: any([true, false, false]), ble: any([true, false, false]), espnow: any([true, false]), matter: any([true, false]) }, id));
  }
}

const runners = new Map(), key = s => `${BOARDS[s.board].chip}-${kindOf(s)}`;
for (const s of setups) if (!runners.has(key(s))) runners.set(key(s), await build(key(s), runner(BOARDS[s.board].chip, kindOf(s))));
const trace = async (file, env) => (await run(file, { env: { ...process.env, ...env }, maxBuffer: 1 << 28 })).stdout;
const jobs = [...new Map(setups.map(s => [`${key(s)}\n${sketch(s)}`, s])).values()];
let next = 0, lines = 0, ran = 0, asked = 0, told = 0;
const wrong = [];
await Promise.all(Array.from({ length: availableParallelism() }, async () => {
  while (next < jobs.length) {
    const i = next++, s = jobs[i], blob = join(work, `${i}.bin`), own = await build(`s${i}`, sketch(s));
    writeFileSync(blob, encode(s));
    for (const env of [{}, { ANSWERS: '1' }]) {
      // The sketch leaves the serial port shut when it has nothing to say; the firmware always opens it.
      const clean = t => t.split('\n').filter(l => l !== '0 Serial.begin 115200 0 -2 -2');
      const a = clean(await trace(own, env)), b = clean(await trace(runners.get(key(s)), { ...env, SETUP: blob }));
      lines += a.length;
      asked += b.filter(l => l.includes(' app asks ')).length;
      told += b.filter(l => l.includes(' app hears ')).length;
      // A motor never goes both ways at once.
      for (const m of motors(s)) {
        const high = new Set();
        for (const [, pin, v] of b.map(l => l.match(/ write (\d+) ([01])$/)).filter(Boolean)) if ([m.in1, m.in2].includes(+pin)) {
          v === '1' ? high.add(pin) : high.delete(pin);
          if (high.size > 1) { wrong.push({ s, both: 'directions on' }); break; }
          if (v === '1') ran++;
        }
      }
      const at = a.findIndex((l, j) => l !== b[j]);
      if (at >= 0 || a.length !== b.length) wrong.push({ s, at, sketch: a.slice(Math.max(0, at - 2), at + 3), firmware: b.slice(Math.max(0, at - 2), at + 3) });
    }
    rmSync(own);
  }
}));
// Without a setup, or with a damaged one, it says so and leaves the pins alone.
const s = initial('esp32-c3-supermini', 'mixed'), bad = encode(s);
bad[12] ^= 1;
writeFileSync(join(work, 'bad.bin'), bad);
for (const SETUP of ['', join(work, 'bad.bin')]) {
  const t = await trace(await runners.get('ESP32-C3-basic'), { SETUP });
  if (!t.includes('There is no setup on this board') || /pinMode|write|ledc/.test(t)) wrong.push({ s: SETUP || 'no setup', sketch: [], firmware: t.split('\n').slice(0, 4) });
}
rmSync(work, { recursive: true, force: true });
for (const w of wrong.slice(0, 5)) console.log(JSON.stringify(w, null, 1));
console.log(`${jobs.length} setups, ${lines} lines compared, ${wrong.length} different. Motors started ${ran} times. The Matter app asked for something ${asked} times and heard back ${told}.`);
process.exitCode = wrong.length ? 1 : 0;
