// Writes a ready-built example to a connected board over Web Serial.
export class WrongChip extends Error {
  constructor(found) { super(`Found an ${found}`); this.name = 'WrongChip'; this.found = found; }
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const quiet = { clean() {}, write() {}, writeLine() {} };

// image is the merged bootloader, partition table and sketch, written from 0x0.
// It refuses to write to a different chip, since the image wouldn't start there.
// progress gets the fraction written, 0 to 1.
export async function flashBoard(port, { ESPLoader, Transport }, { image, chip, progress = () => {} }) {
  const transport = new Transport(port);
  const loader = new ESPLoader({ transport, baudrate: 460800, romBaudrate: 115200, terminal: quiet });
  let wrote = false;
  try {
    await loader.main('default_reset');
    if (loader.chip.CHIP_NAME !== chip) throw new WrongChip(loader.chip.CHIP_NAME);
    await loader.writeFlash({
      fileArray: [{ data: image, address: 0 }], flashMode: 'keep', flashFreq: 'keep', flashSize: 'keep',
      eraseAll: false, compress: true, reportProgress: (_, done, total) => progress(total ? done / total : 0),
    });
    wrote = true;
    progress(1);
  } finally {
    // Restart the board, which starts the new sketch, or the old one if nothing was written.
    try { await loader.after('hard_reset'); } catch {
      try { await transport.setDTR(false); await transport.setRTS(true); await wait(100); await transport.setRTS(false); } catch { /* unplugged, or USB went away with the reset */ }
    }
    await Promise.race([transport.disconnect().catch(() => {}), wait(2000)]);
  }
  return wrote;
}
