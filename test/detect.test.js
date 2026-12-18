import test from 'node:test';
import assert from 'node:assert/strict';
import { matches, readBoard, via } from '../src/detect.js';
import { fakePort } from './fake-port.js';
import { BOARDS } from '../src/boards.js';
import * as esptool from '../vendor/esptool-js/bundle.js';

const m = (chip, flash, via, psram = null) => matches({ chip, flash, psram, via });

test('a chip, its flash and its USB narrow down the board', () => {
  assert.deepEqual(m('ESP32-C6', 8, 'direct'), ['esp32-c6-devkitc-1']);
  assert.deepEqual(m('ESP32-C6', 4, 'direct'), ['esp32-c6-supermini', 'xiao-esp32c6']);
  assert.deepEqual(m('ESP32-S2', 4, 'direct'), ['lolin-s2-mini']);
  assert.deepEqual(m('ESP32-S3', 16, 'direct', 8), ['esp32-s3-devkitc-1']);
  assert.deepEqual(m('ESP32-S3', 8, 'serial', 8), ['esp32-s3-devkitc-1']);
  assert.deepEqual(m('ESP32-S3', 8, 'direct', 8), ['xiao-esp32s3', 'esp32-s3-devkitc-1']);
  assert.deepEqual(m('ESP32-C3', 4, 'serial'), ['esp32-c3-devkitm-1']);
  assert.deepEqual(m('ESP32-C3', 4, 'direct'), ['esp32-c3-supermini', 'xiao-esp32c3', 'lolin-c3-mini']);
  assert.equal(m('ESP32', 4, 'serial').length, 3);
  assert.deepEqual(m('ESP32', 8, 'serial'), ['esp32-devkitc-v4']);
  assert.deepEqual(m('ESP32-H2', 4, 'direct'), []);
  assert.deepEqual(m('ESP32-S3', 4, 'direct', 2), ['esp32-s3-supermini', 'esp32-s3-zero']);
});

test('with only the chip known, every board using it is offered', () => {
  for (const b of Object.values(BOARDS)) assert.ok(m(b.chip, null, null).includes(b.id), b.id);
});

test('USB makers are told apart', () => {
  assert.deepEqual([0x303a, 0x1a86, undefined].map(via), ['direct', 'serial', null]);
});

const WRITES_FLASH = [0x02, 0x03, 0x04, 0x10, 0x11, 0x12, 0xd0, 0xd1];

test('the library reads a C6 and leaves it running, without touching flash', async () => {
  const port = fakePort({ vid: 0x303a, chipId: 13, flashId: 0x174020 });
  assert.deepEqual(await readBoard(port, esptool), { chip: 'ESP32-C6', flash: 8, psram: null, via: 'direct' });
  assert.ok(WRITES_FLASH.every(op => !port.ops.has(op)));
  assert.ok(port.ops.has(0x06), 'helper program was loaded');
  assert.equal(port.signals.filter(s => 'requestToSend' in s).at(-1).requestToSend, false);
  assert.ok(port.closed);
});

test('an S3’s built-in memory is read, and flash size is optional', async () => {
  const regs = { 0x60007054: 1 << 3 };
  const s3 = o => readBoard(fakePort({ vid: 0x303a, chipId: 9, regs, flashId: 0x184020, ...o }), esptool);
  assert.deepEqual(await s3({}), { chip: 'ESP32-S3', flash: 16, psram: 8, via: 'direct' });
  assert.deepEqual(await s3({ stub: false }), { chip: 'ESP32-S3', flash: null, psram: 8, via: 'direct' });
});

test('the port is released when nothing answers', async () => {
  const port = fakePort({ vid: 0x1a86, dead: true });
  await assert.rejects(readBoard(port, esptool));
  assert.ok(port.closed);
});
