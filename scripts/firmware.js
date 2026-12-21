// Compiles every example into firmware/, and the firmware that runs any other
// setup, so the page can flash them. Needs arduino-cli with the esp32:esp32 core
// and the Arduino libraries the parts use (see docs/guide.md).
// Run it whenever the examples or the sketch generator change: the tests fail
// until the images match the sketches the page shows. Images whose sketch
// hasn't changed are kept rather than rebuilt.
import { mkdirSync, writeFileSync, readdirSync, rmSync, existsSync, readFileSync, statSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { examples, runners } from '../src/firmware.js';
import { PARTS } from '../src/parts.js';
import { imageName } from './image-name.js';
import { runner } from './runner.js';

const root = fileURLToPath(new URL('..', import.meta.url)), out = join(root, 'firmware');
const cli = (...args) => execFileSync('arduino-cli', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const core = JSON.parse(cli('core', 'list', '--json')).platforms?.find(p => p.id === 'esp32:esp32');
if (!core) throw new Error('Install the ESP32 core first: arduino-cli core install esp32:esp32');
const version = core.installed_version ?? core.installed;

const installed = JSON.parse(cli('lib', 'list', '--json')).installed_libraries ?? [];
const libraries = [...new Set(Object.values(PARTS).map(p => p.library?.replace(/, by .*/, '')).filter(Boolean))].map(name => {
  const found = installed.find(l => l.library.name === name);
  if (!found) throw new Error(`Install the library first: arduino-cli lib install "${name}"`);
  return `${name}@${found.library.version}`;
});

mkdirSync(out, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'ff-firmware-')), images = {}, any = {}, built = new Set();
const jobs = [...examples().map(ex => ({ ...ex, list: images })), ...runners().map(r => ({ ...r, sketch: runner(r.chip, r.radio), list: any }))];
for (const ex of jobs) {
  const file = `${imageName(ex.fqbn, ex.sketch)}.bin`;
  ex.list[ex.key] = { file, chip: ex.chip };
  if (built.has(file) || existsSync(join(out, file))) { built.add(file); continue; }
  const dir = join(work, 'example'), build = join(work, 'build');
  rmSync(dir, { recursive: true, force: true }); rmSync(build, { recursive: true, force: true });
  mkdirSync(dir);
  writeFileSync(join(dir, 'example.ino'), ex.sketch);
  process.stdout.write(`${ex.key}… `);
  cli('compile', '--fqbn', ex.fqbn, '--output-dir', build, dir);
  // The merged image holds the bootloader, partition table and sketch, written
  // from 0x0. The core pads it to the whole 4 MB, so cut it where the sketch ends.
  const end = 0x10000 + statSync(join(build, 'example.ino.bin')).size;
  writeFileSync(join(out, file), readFileSync(join(build, 'example.ino.merged.bin')).subarray(0, Math.ceil(end / 4) * 4));
  built.add(file);
  console.log('done');
}
for (const f of readdirSync(out)) if (f.endsWith('.bin') && !built.has(f)) rmSync(join(out, f));
for (const v of [...Object.values(images), ...Object.values(any)]) v.size = readFileSync(join(out, v.file)).length;
writeFileSync(join(out, 'manifest.json'), JSON.stringify({ core: `esp32:esp32@${version}`, libraries, images, runners: any }, null, 1) + '\n');
rmSync(work, { recursive: true, force: true });
console.log(`${built.size} images for ${Object.keys(images).length} examples and ${Object.keys(any).length} chip builds in firmware/`);
