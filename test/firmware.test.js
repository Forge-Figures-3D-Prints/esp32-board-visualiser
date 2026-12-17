import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { examples, exampleFor, imageKey, TWO_PORTS } from '../src/firmware.js';
import { flashBoard } from '../src/flash.js';
import { initial, presets } from '../src/sim.js';
import { BOARDS } from '../src/boards.js';
import { imageName } from '../scripts/image-name.js';
import { fakePort } from './fake-port.js';
import * as esptool from '../vendor/esptool-js/bundle.js';

const dir = new URL('../firmware/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', dir)));
// Where the bootloader starts, which is where an image's first 0xE9 must be.
const BOOT = { ESP32: 0x1000, 'ESP32-S2': 0x1000, 'ESP32-S3': 0, 'ESP32-C3': 0, 'ESP32-C6': 0 };

test('every example has an image built from the sketch the page shows', () => {
  for (const ex of examples()) {
    const key = ex.key, entry = manifest.images[key];
    assert.ok(entry, `${key} has no image. Run npm run firmware.`);
    assert.equal(entry.file, `${imageName(ex.fqbn, ex.sketch)}.bin`, `${key} is out of date. Run npm run firmware.`);
    assert.equal(entry.chip, ex.chip, key);
    const image = readFileSync(new URL(entry.file, dir));
    assert.equal(image.length, entry.size, key);
    assert.equal(image[BOOT[ex.chip]], 0xe9, `${key} doesn't start with a bootloader`);
    assert.ok(image.length < 4 * 1024 * 1024, key);
  }
  const used = new Set(Object.values(manifest.images).map(e => e.file));
  assert.deepEqual(readdirSync(dir).filter(f => f.endsWith('.bin')).sort(), [...used].sort(), 'only images in use are kept');
  assert.equal(Object.keys(manifest.images).length, examples().length);
});

test('two-port boards get an image for each port, printing where they were flashed', () => {
  const m = manifest.images;
  for (const id of TWO_PORTS) for (const k of Object.keys(presets(id))) {
    const uart = examples().find(e => e.key === imageKey(id, k, 'uart')), usb = examples().find(e => e.key === imageKey(id, k, 'usb'));
    assert.equal(uart.sketch, usb.sketch, 'same sketch either way');
    assert.doesNotMatch(uart.fqbn, /CDCOnBoot/);
    assert.match(usb.fqbn, /CDCOnBoot=cdc/);
    assert.notEqual(m[uart.key].file, m[usb.key].file, `${id} ${k}`);
  }
  assert.equal(imageKey('esp32-c3-supermini', 'blink', 'usb'), 'esp32-c3-supermini/blink');
  assert.equal(imageKey('esp32-c6-devkitc-1', 'blink', 'usb'), 'esp32-c6-devkitc-1/blink/usb');
  assert.equal(imageKey('esp32-c6-devkitc-1', 'blink', 'uart'), 'esp32-c6-devkitc-1/blink');
});

test('a setup is an example when its sketch is the same', () => {
  for (const id of Object.keys(BOARDS)) for (const [k, [name]] of Object.entries(presets(id))) {
    const s = initial(id, k);
    assert.equal(exampleFor(s)?.name, name, `${id} ${k}`);
    const g = Object.keys(s.cfg)[0];
    const changed = g === undefined ? { ...s, wifi: !s.wifi } : { ...s, cfg: { ...s.cfg, [g]: { mode: 'off' } } };
    assert.equal(exampleFor(changed)?.preset === k, false, `${id} ${k} changed`);
  }
  assert.equal(exampleFor({ board: 'esp32-c3-supermini', cfg: {}, boot: false, run: 'normal' }), null);
});

const WRITES_FLASH = [0x10, 0x11, 0x12];

test('an image is written to the board and the board restarted', async () => {
  const port = fakePort({ vid: 0x303a, chipId: 13, flashId: 0x164020 }), seen = [];
  const ok = await flashBoard(port, esptool, { image: new Uint8Array(50000).fill(7), chip: 'ESP32-C6', progress: f => seen.push(f) });
  assert.equal(ok, true);
  assert.ok(WRITES_FLASH.every(op => port.ops.has(op)));
  assert.equal(seen.at(-1), 1);
  assert.ok(port.closed);
  // Reset is held and then let go, with GPIO9 released, so the new sketch starts by itself.
  let dtr = null, held = false, released = false;
  for (const s of port.log.slice(port.log.lastIndexOf(0x12))) {
    if (typeof s === 'number') continue;
    if ('dataTerminalReady' in s) dtr = s.dataTerminalReady;
    if (s.requestToSend === true && dtr === false) held = true;
    if (held && s.requestToSend === false && dtr === false) released = true;
  }
  assert.ok(held && released, 'board was reset into its sketch');
});

test('an S2 on its own USB is restarted by its watchdog', async () => {
  const port = fakePort({ vid: 0x303a, pid: 0x0002, regs: { 0x40001000: 0x000007c6 }, flashId: 0x164020 });
  await flashBoard(port, esptool, { image: new Uint8Array(1000).fill(7), chip: 'ESP32-S2' });
  const base = 0x3f408000;
  assert.deepEqual(port.writes.filter(([a]) => a >= base + 0x94 && a <= base + 0xac).map(([a, v]) => [a - base, v]),
    [[0xac, 0x50d83aa1], [0x98, 2000], [0x94, 0xd0000102], [0xac, 0]]);
});

test('nothing is written to a board with a different chip', async () => {
  const port = fakePort({ vid: 0x303a, chipId: 5, flashId: 0x164020 });
  await assert.rejects(flashBoard(port, esptool, { image: new Uint8Array(100), chip: 'ESP32-C6' }), { name: 'WrongChip', found: 'ESP32-C3' });
  assert.ok(WRITES_FLASH.every(op => !port.ops.has(op)));
  assert.ok(port.closed);
});
