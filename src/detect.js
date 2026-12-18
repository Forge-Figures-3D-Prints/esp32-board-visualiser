// Works out which listed boards fit a connected ESP32. Boards don't store their
// own name, so this goes by the chip, its flash size and how its USB is wired.
import { BOARDS } from './boards.js';

// Native USB on the chip, then the serial chips most boards and adapters use.
const NATIVE = [0x303a, 0x2886], SERIAL = [0x10c4, 0x1a86, 0x0403, 0x067b];
export const FILTERS = [...NATIVE, ...SERIAL].map(usbVendorId => ({ usbVendorId }));
export const via = vid => NATIVE.includes(vid) ? 'direct' : vid ? 'serial' : null;

// Each test gets { flash, psram } in MB and via; null means it couldn't be read.
const is = (v, ...ok) => v === null || ok.includes(v);
const FITS = {
  'esp32-devkit-v1': f => is(f.flash, 4) && is(f.via, 'serial'),
  'esp32-devkitc-v4': f => is(f.flash, 4, 8, 16) && is(f.via, 'serial'),
  'esp32-cam': f => is(f.flash, 4) && is(f.via, 'serial'),
  'lolin-s2-mini': f => is(f.flash, 4) && is(f.via, 'direct'),
  'xiao-esp32s3': f => is(f.flash, 8) && is(f.psram, 8) && is(f.via, 'direct'),
  'esp32-s3-devkitc-1': f => is(f.flash, 8, 16, 32),
  'esp32-s3-supermini': f => is(f.flash, 4) && is(f.psram, 2) && is(f.via, 'direct'),
  'esp32-s3-zero': f => is(f.flash, 4) && is(f.psram, 2) && is(f.via, 'direct'),
  'esp32-c3-supermini': f => is(f.flash, 4) && is(f.via, 'direct'),
  'xiao-esp32c3': f => is(f.flash, 4) && is(f.via, 'direct'),
  'lolin-c3-mini': f => is(f.flash, 4) && is(f.via, 'direct'),
  'esp32-c3-devkitm-1': f => is(f.flash, 4) && is(f.via, 'serial'),
  'esp32-c6-devkitc-1': f => is(f.flash, 8),
  'esp32-c6-supermini': f => is(f.flash, 4) && is(f.via, 'direct'),
  'xiao-esp32c6': f => is(f.flash, 4) && is(f.via, 'direct'),
};
export const matches = f => Object.keys(FITS).filter(id => BOARDS[id].chip === f.chip && FITS[id](f));

const wait = ms => new Promise(r => setTimeout(r, ms));

// Restarts the board so it runs its sketch. esptool-js's own hard reset only
// releases the reset line without pulling it first, so the board stays in
// download mode until someone presses reset. This does what desktop esptool
// does: hold reset with GPIO0/GPIO9 released (high), then let go, waiting
// longer on chips with built-in USB. An S2 talking through its own USB can't be
// reset by those lines at all, so it gets a watchdog reset instead.
export async function restart(loader, transport, native) {
  const c = loader.chip;
  if (c?.CHIP_NAME === 'ESP32-S2' && await loader.usesUsbOtg().catch(() => false)) {
    await loader.writeReg(c.RTC_CNTL_OPTION1_REG, 0, c.RTC_CNTL_FORCE_DOWNLOAD_BOOT_MASK);
    await loader.writeReg(c.RTC_CNTL_WDTWPROTECT_REG, c.RTC_CNTL_WDT_WKEY);
    await loader.writeReg(c.RTC_CNTL_WDTCONFIG1_REG, 2000);
    await loader.writeReg(c.RTC_CNTL_WDTCONFIG0_REG, 0xd0000102);
    await loader.writeReg(c.RTC_CNTL_WDTWPROTECT_REG, 0);
    await wait(500);
    return;
  }
  await transport.setDTR(false);
  await transport.setRTS(true);
  await wait(native ? 200 : 100);
  await transport.setRTS(false);
  if (native) await wait(200);
}

// Restarts the board into its bootloader, reads it, then restarts it normally.
// The helper program this loads runs from RAM; flash is never written.
export async function readBoard(port, { ESPLoader, Transport }) {
  const transport = new Transport(port);
  const loader = new ESPLoader({ transport, baudrate: 115200, romBaudrate: 115200, terminal: { clean() {}, write() {}, writeLine() {} } });
  try {
    await loader.detectChip('default_reset', 3);
    const { chip } = loader, f = { chip: chip.CHIP_NAME, flash: null, psram: null, via: via(port.getInfo().usbVendorId) };
    try {
      if (f.chip === 'ESP32-S3') f.psram = { 0: 0, 1: 8, 2: 2 }[await chip.getPsramCap(loader)] ?? null;
      await chip.postConnect?.(loader);
      await loader.runStub();
      const size = loader.DETECTED_FLASH_SIZES[(await loader.readFlashId()) >> 16 & 0xff];
      if (size?.endsWith('MB')) f.flash = parseInt(size, 10);
    } catch { /* the chip alone still narrows it down */ }
    return f;
  } finally {
    try { await restart(loader, transport, via(port.getInfo().usbVendorId) === 'direct'); } catch { /* unplugged, or USB went away with the reset */ }
    await Promise.race([transport.disconnect().catch(() => {}), wait(2000)]);
  }
}
