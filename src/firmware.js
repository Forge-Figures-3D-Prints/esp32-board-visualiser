// Ready-built firmware for the examples, so they can be flashed from the page.
// scripts/firmware.js compiles each example's sketch, exactly as the page shows
// it, and lists the results in firmware/manifest.json. Any other setup is run by
// a firmware of its own for each chip, which reads the setup from flash.
import { BOARDS } from './boards.js';
import { presets, sketch, initial } from './sim.js';

// Plain chip targets rather than each maker's board entry, so an image runs on
// any board with that chip: 4 MB, DIO flash and the default partitions work on
// every board here and on most clones. Native-USB boards send Serial over USB.
const CHIP = { ESP32: 'esp32', 'ESP32-S2': 'esp32s2', 'ESP32-S3': 'esp32s3', 'ESP32-C3': 'esp32c3', 'ESP32-C6': 'esp32c6' };
const CDC = ['lolin-s2-mini', 'xiao-esp32s3', 'esp32-s3-supermini', 'esp32-s3-zero', 'esp32-c3-supermini', 'xiao-esp32c3', 'lolin-c3-mini', 'xiao-esp32c6', 'esp32-c6-supermini'];
// Boards with two USB ports: one through a serial chip (UART) and one straight
// to the chip's own USB. Serial can only go to one, so these get an image for
// each, and the page picks the one for the port the board was flashed through.
export const TWO_PORTS = ['esp32-s3-devkitc-1', 'esp32-c6-devkitc-1'];
const target = (chip, scheme, usb) => `esp32:esp32:${CHIP[chip]}:FlashSize=4M,FlashMode=dio,PartitionScheme=${scheme}${usb ? ',CDCOnBoot=cdc' : ''}`;
export const fqbn = (id, usb = CDC.includes(id)) => target(BOARDS[id].chip, 'default', usb);
// Where an example's image is listed in the manifest. port is 'usb' when the
// board is plugged in through the chip's own USB.
export const imageKey = (id, preset, port) => `${id}/${preset}${TWO_PORTS.includes(id) && port === 'usb' ? '/usb' : ''}`;

// Every image to build: each example on each board, with the sketch the page
// shows for it, and a second one for the USB port on two-port boards.
export const examples = () => Object.keys(BOARDS).flatMap(id => Object.entries(presets(id)).flatMap(([preset, [name]]) =>
  (TWO_PORTS.includes(id) ? ['uart', 'usb'] : [null]).map(port =>
    ({ key: imageKey(id, preset, port), board: id, preset, name, chip: BOARDS[id].chip, fqbn: port ? fqbn(id, port === 'usb') : fqbn(id), sketch: sketch(initial(id, preset)) }))));

// The firmware that runs any setup, by chip, where it prints and what's in it (kindOf()
// in src/setup.js): radio has Wi-Fi and Bluetooth, and matter has Matter. “Huge APP” and
// Matter's own layout both leave 3 MB for it, and put the setup in the same place.
const runnerFor = (id, usb, kind) => `${BOARDS[id].chip}/${usb ? 'usb' : 'uart'}/${kind}`;
export const kindsFor = id => ['basic', 'radio', ...(BOARDS[id].c.matter ? ['matter'] : [])];
export const runnerKey = (id, kind, port) => runnerFor(id, TWO_PORTS.includes(id) ? port === 'usb' : CDC.includes(id), kind);
export const runners = () => [...new Map(Object.keys(BOARDS).flatMap(id => (TWO_PORTS.includes(id) ? [false, true] : [CDC.includes(id)]).flatMap(usb => kindsFor(id).map(kind =>
  [runnerFor(id, usb, kind), { key: runnerFor(id, usb, kind), chip: BOARDS[id].chip, kind, fqbn: target(BOARDS[id].chip, kind === 'matter' ? 'matter' : 'huge_app', usb) }])))).values()];

// The example a setup is, if it is one. A setup counts when its sketch is the
// same, so it doesn't matter how the pins got that way.
export function exampleFor(s) {
  const code = sketch(s);
  for (const [preset, [name]] of Object.entries(presets(s.board))) if (sketch(initial(s.board, preset)) === code) return { preset, name };
  return null;
}
