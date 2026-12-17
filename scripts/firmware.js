// Compiles every example into firmware/, so the page can flash them.
// Needs arduino-cli with the esp32:esp32 core installed (see the README).
// Run it whenever the examples or the sketch generator change: the tests fail
// until the images match the sketches the page shows. Images whose sketch
// hasn't changed are kept rather than rebuilt.
import { mkdirSync, writeFileSync, readdirSync, rmSync, existsSync, readFileSync, statSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { examples } from '../src/firmware.js';
import { imageName } from './image-name.js';

const root = fileURLToPath(new URL('..', import.meta.url)), out = join(root, 'firmware');
const cli = (...args) => execFileSync('arduino-cli', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const core = JSON.parse(cli('core', 'list', '--json')).platforms?.find(p => p.id === 'esp32:esp32');
if (!core) throw new Error('Install the ESP32 core first: arduino-cli core install esp32:esp32');
const version = core.installed_version ?? core.installed;

mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'ff-firmware-')), images = {}, built = new Set();
for (const ex of examples()) {
  const file = `${imageName(ex.fqbn, ex.sketch)}.bin`;
  images[`${ex.board}/${ex.preset}`] = { file, chip: ex.chip };
  if (built.has(file) || existsSync(join(out, file))) { built.add(file); continue; }
  const dir = join(work, 'example'), build = join(work, 'build');
  rmSync(dir, { recursive: true, force: true }); rmSync(build, { recursive: true, force: true });
  mkdirSync(dir);
  writeFileSync(join(dir, 'example.ino'), ex.sketch);
  process.stdout.write(`${ex.board} ${ex.preset}… `);
  cli('compile', '--fqbn', ex.fqbn, '--output-dir', build, dir);
  // The merged image holds the bootloader, partition table and sketch, written
  // from 0x0. The core pads it to the whole 4 MB, so cut it where the sketch ends.
  const end = 0x10000 + statSync(join(build, 'example.ino.bin')).size;
  writeFileSync(join(out, file), readFileSync(join(build, 'example.ino.merged.bin')).subarray(0, Math.ceil(end / 4) * 4));
  built.add(file);
  console.log('done');
}
for (const f of readdirSync(out)) if (f.endsWith('.bin') && !built.has(f)) rmSync(join(out, f));
for (const v of Object.values(images)) v.size = readFileSync(join(out, v.file)).length;
writeFileSync(join(out, 'manifest.json'), JSON.stringify({ core: `esp32:esp32@${version}`, images }, null, 1) + '\n');
rmSync(work, { recursive: true, force: true });
console.log(`${built.size} images for ${Object.keys(images).length} examples in firmware/`);
