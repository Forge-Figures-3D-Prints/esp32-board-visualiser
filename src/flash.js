// Writes ready-built firmware to a connected board over Web Serial.
import { restart, via } from './detect.js';

export class WrongChip extends Error {
  constructor(found) { super(`Found an ${found}`); this.name = 'WrongChip'; this.found = found; }
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const quiet = { clean() {}, write() {}, writeLine() {} };

// files are [{ data, address }]. The first is the merged bootloader, partition table
// and sketch, written from 0x0. A setup for it to run can follow at its own address.
// It refuses to write to a different chip, since the image wouldn't start there.
// progress gets the fraction written, 0 to 1.
export async function flashBoard(port, { ESPLoader, Transport }, { files, chip, progress = () => {} }) {
  const transport = new Transport(port);
  const loader = new ESPLoader({ transport, baudrate: 460800, romBaudrate: 115200, terminal: quiet });
  const before = n => files.slice(0, n).reduce((t, f) => t + f.data.length, 0);
  let wrote = false;
  try {
    await loader.main('default_reset');
    if (loader.chip.CHIP_NAME !== chip) throw new WrongChip(loader.chip.CHIP_NAME);
    await loader.writeFlash({
      fileArray: files, flashMode: 'keep', flashFreq: 'keep', flashSize: 'keep',
      eraseAll: false, compress: true, reportProgress: (i, done, total) => progress((before(i) + (total ? done / total : 0) * files[i].data.length) / before(files.length)),
    });
    wrote = true;
    progress(1);
  } finally {
    // Restart the board, which starts the new sketch, or the old one if nothing was written.
    try { await restart(loader, transport, via(port.getInfo().usbVendorId) === 'direct'); } catch { /* unplugged, or USB went away with the reset */ }
    await Promise.race([transport.disconnect().catch(() => {}), wait(2000)]);
  }
  return wrote;
}
