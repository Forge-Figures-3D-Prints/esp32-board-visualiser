import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { examples, exampleFor } from '../src/firmware.js';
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
    const key = `${ex.board}/${ex.preset}`, entry = manifest.images[key];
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

test('a setup is an example when its sketch is the same', () => {
  for (const id of Object.keys(BOARDS)) for (const [k, [name]] of Object.entries(presets(id))) {
    const s = initial(id, k);
    assert.equal(exampleFor(s)?.name, name, `${id} ${k}`);
    const g = Object.keys(s.cfg)[0];
    assert.equal(exampleFor({ ...s, cfg: { ...s.cfg, [g]: { mode: 'off' } } })?.preset === k, false, `${id} ${k} changed`);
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
});

test('nothing is written to a board with a different chip', async () => {
  const port = fakePort({ vid: 0x303a, chipId: 5, flashId: 0x164020 });
  await assert.rejects(flashBoard(port, esptool, { image: new Uint8Array(100), chip: 'ESP32-C6' }), { name: 'WrongChip', found: 'ESP32-C3' });
  assert.ok(WRITES_FLASH.every(op => !port.ops.has(op)));
  assert.ok(port.closed);
});
