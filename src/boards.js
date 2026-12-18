import { CHIPS } from './chips.js';

// Every board is listed component side up with its USB connector at the top.
// `left` and `right` run top to bottom. On the S2 Mini, which has two rows of
// pads per side, each side lists outer pad, inner pad, outer pad, and so on.
// `draw` is in tenths of a millimetre and is a simplified picture, not a CAD outline.
// `demo` is [analog pin, PWM pin, button pin] for the examples.
const L = s => s.trim().split(/\s+/);
const doc = (chip, page) => `https://docs.espressif.com/projects/esp-dev-kits/en/latest/${chip}/${page}`;
const VSPI = { I2C: { SDA: 21, SCL: 22 }, SPI: { SCK: 18, MISO: 19, MOSI: 23, SS: 5 }, UART: { RX: 16, TX: 17 } };
const C3BUS = { I2C: { SDA: 8, SCL: 9 }, SPI: { SCK: 4, MISO: 5, MOSI: 6, SS: 7 } };
const S3BUS = { I2C: { SDA: 8, SCL: 9 }, SPI: { SCK: 12, MISO: 13, MOSI: 11, SS: 10 }, UART: { RX: 44, TX: 43 } };
const xiao = { w: 178, top: 29, bot: 29, plain: true, usb: [[89, 88]], can: [26, 68, 126, 102] };
const native = 'Turn on “USB CDC On Boot” to see serial output over USB.';

const DEFS = {
  'esp32-devkit-v1': {
    name: 'ESP32 DevKit V1', hint: '30 pins, Micro-USB', chip: 'ESP32', arduino: 'DOIT ESP32 DEVKIT V1',
    left: L('3V3 GND 15 2 4 16 17 5 18 19 21 3 1 22 23'), right: L('VIN GND 13 12 14 27 26 25 33 32 35 34 39 36 EN'),
    bus: VSPI, console: { RX: 3, TX: 1 }, leds: [{ gpio: 2, on: 1, color: '#4f74ff' }], demo: [32, 25, 27],
    draw: { w: 283, top: 97, bot: 60, usb: [[141, 76]], can: [58, 255, 167, 190], ant: 55, boot: [58, 34], rst: [225, 34, 'EN'], leds: [[188, 216]] },
    facts: 'A widely copied board. There is also a 36-pin version with a different pin order, so compare the labels with yours.',
    source: 'https://www.espboards.dev/esp32/esp32doit-devkit-v1/',
  },
  'esp32-devkitc-v4': {
    name: 'ESP32-DevKitC V4', hint: '38 pins, Micro-USB', chip: 'ESP32', arduino: 'ESP32 Dev Module',
    left: L('6 7 8 15 2 0 4 16 17 5 18 19 GND 21 3 1 22 23 GND'), right: L('5V 11 10 9 13 GND 12 14 27 26 25 33 32 35 34 39 36 EN 3V3'),
    bus: VSPI, console: { RX: 3, TX: 1 }, leds: [], demo: [32, 25, 27],
    notes: { 16: 'Default serial input for a second UART. Not available on boards with a WROVER module.', 17: 'Default serial output for a second UART. Not available on boards with a WROVER module.' },
    draw: { w: 279, top: 13, bot: 13, usb: [[140, 76]], can: [58, 292, 163, 186], ant: 62, boot: [64, 39], rst: [215, 39, 'EN'], leds: [] },
    facts: 'Espressif’s own ESP32 board. GPIO6–11 are on the header but run the flash, so leave them alone. It has no LED you can control.',
    source: doc('esp32', 'esp32-devkitc/user_guide.html'),
  },
  'esp32-cam': {
    name: 'ESP32-CAM', hint: '16 pins, camera, no USB', chip: 'ESP32', arduino: 'AI Thinker ESP32-CAM',
    left: L('5V GND 12 13 15 14 2 4'), right: L('3V3 16 0 GND VCC 3 1 GND'), extra: ['33'],
    bus: {}, console: { RX: 3, TX: 1 }, demo: [null, 14, 13],
    leds: [{ gpio: 4, on: 1, color: '#ffe9a8', name: 'Flash LED' }, { gpio: 33, on: 0, color: '#ff5147', name: 'Red LED' }],
    notes: {
      0: 'Connect it to GND while you reset the board to upload. The camera also uses it as a clock once running.',
      2: 'Shared with the microSD slot. Keep it low or unconnected while uploading.', 4: 'Drives the bright flash LED, and is shared with the microSD slot.',
      12: 'Shared with the microSD slot. It sets the flash voltage at reset, so keep it low at power-up.', 13: 'Shared with the microSD slot. Free if you are not using a card.',
      14: 'Shared with the microSD slot. Free if you are not using a card.', 15: 'Shared with the microSD slot, and read by the chip at reset.',
      16: 'Wired to the PSRAM. Only use it if your sketch leaves PSRAM off.', 33: 'Drives the small red LED on the underside, which lights when the pin is low.',
    },
    shared: [0, 2, 4, 12, 13, 14, 15, 16],
    draw: { w: 270, top: 44, bot: 181, usb: [], camera: true, rst: [135, 335, 'RST'], leds: [[242, 309], [28, 309]] },
    facts: 'It has no USB or BOOT button: you program it through a USB-to-serial adapter on GPIO1 and GPIO3, with GPIO0 connected to GND. The reset button and red LED are on the underside. Most header pins are shared with the microSD slot.',
    source: 'https://randomnerdtutorials.com/esp32-cam-ai-thinker-pinout/',
  },
  'lolin-s2-mini': {
    name: 'LOLIN S2 Mini', hint: '32 pins, USB-C', chip: 'ESP32-S2', arduino: 'LOLIN S2 Mini', double: true,
    left: L('VBUS 15 GND GND 16 17 18 21 33 34 35 36 37 38 39 40'), right: L('3V3 14 12 13 11 10 9 8 7 6 5 4 3 2 EN 1'),
    bus: { I2C: { SDA: 33, SCL: 35 }, SPI: { SCK: 7, MISO: 9, MOSI: 11, SS: 12 }, UART: { RX: 37, TX: 39 } },
    leds: [{ gpio: 15, on: 1, color: '#4f74ff' }], demo: [1, 4, 5],
    draw: { w: 256, top: 89, bot: 78, usb: [[128, 88]], chip: [113, 182, 74], boot: [24, 36, '0'], rst: [232, 36], leds: [[60, 24]] },
    facts: 'It has Wi-Fi but no Bluetooth. The two rows on each side are numbered separately, so check which row you are on.',
    serial: native, source: 'https://www.wemos.cc/en/latest/s2/s2_mini.html',
  },
  'esp32-s3-devkitc-1': {
    name: 'ESP32-S3-DevKitC-1', hint: '44 pins, two USB ports', chip: 'ESP32-S3', arduino: 'ESP32S3 Dev Module',
    left: L('GND GND 19 20 21 47 48 45 0 35 36 37 38 39 40 41 42 2 1 44 43 GND'), right: L('GND 5V 14 13 12 11 10 9 46 3 8 18 17 16 15 7 6 5 4 RST 3V3 3V3'),
    bus: { I2C: { SDA: 8, SCL: 9 }, SPI: { SCK: 12, MISO: 13, MOSI: 11, SS: 10 }, UART: { RX: 18, TX: 17 } }, console: { RX: 44, TX: 43 },
    leds: [{ gpio: 38, rgb: true, also: 48, alsoOn: 'version 1.0 boards and many copies' }], demo: [4, 5, 6],
    notes: {
      ...Object.fromEntries([35, 36, 37].map(g => [g, 'Not available on modules with Octal PSRAM, such as the N8R8. Free on the others.'])),
      38: 'Drives the onboard RGB LED on version 1.1 boards.',
      48: 'Drives the RGB LED on version 1.0 boards and many copies. When you light the LED, the sketch sends the same signal here too, unless you use this pin for something else.',
    },
    shared: [35, 36, 37],
    draw: { w: 255, top: 81, bot: 16, usb: [[60, 70, 'USB'], [195, 70, 'UART']], can: [45, 444, 165, 180], ant: 62, boot: [179, 141], rst: [76, 141], leds: [[180, 291]] },
    facts: 'Drawn as version 1.1, with the RGB LED on GPIO38. On version 1.0 and many copies it is on GPIO48, so the sketch lights both. Examples flashed from this page print on whichever USB port you used. From the Arduino IDE, serial output goes to the UART port unless you turn on “USB CDC On Boot”.',
    source: doc('esp32s3', 'esp32-s3-devkitc-1/user_guide_v1.1.html'),
  },
  'xiao-esp32s3': {
    name: 'XIAO ESP32S3', hint: '14 pins, USB-C', chip: 'ESP32-S3', arduino: 'XIAO_ESP32S3',
    left: L('1 2 3 4 5 6 43'), right: L('5V GND 3V3 9 8 7 44'), extra: ['21'], labels: { 1: 'D0', 2: 'D1', 3: 'D2', 4: 'D3', 5: 'D4', 6: 'D5', 43: 'D6', 44: 'D7', 7: 'D8', 8: 'D9', 9: 'D10' },
    bus: { I2C: { SDA: 5, SCL: 6 }, SPI: { SCK: 7, MISO: 8, MOSI: 9 }, UART: { RX: 44, TX: 43 } },
    leds: [{ gpio: 21, on: 0, color: '#ffb347' }], demo: [1, 2, 4],
    draw: { ...xiao, boot: [148, 13, 'B'], rst: [30, 13, 'R'], leds: [[148, 38]] },
    facts: 'The D numbers are printed on the board; sketches here use the GPIO numbers. The orange LED is on GPIO21, which is not on the header.',
    source: 'https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/',
  },
  'esp32-s3-supermini': {
    name: 'ESP32-S3 SuperMini', hint: '18 pins, USB-C', chip: 'ESP32-S3', arduino: 'ESP32S3 Dev Module',
    left: L('43 44 1 2 3 4 5 6 7'), right: L('5V GND 3V3 13 12 11 10 9 8'), extra: ['48'],
    bus: S3BUS, leds: [{ gpio: 48, rgb: true }], demo: [1, 2, 4],
    notes: { 48: 'Drives the onboard RGB LED. On most of these boards a small red LED shares the pin, so it flickers too.' },
    draw: { w: 180, top: 15, bot: 17, usb: [[90, 88]], chip: [90, 152, 40, 45], boot: [45, 86], rst: [135, 86], leds: [[132, 183]] },
    facts: 'More GPIO are on pads underneath, which aren’t shown here. SuperMini boards come from several makers: check the labels on yours.',
    serial: native, source: 'https://www.espboards.dev/esp32/esp32-s3-super-mini/',
  },
  'esp32-s3-zero': {
    name: 'ESP32-S3-Zero', hint: 'Waveshare, 18 pins, USB-C', chip: 'ESP32-S3', arduino: 'Waveshare ESP32-S3-Zero',
    left: L('5V GND 3V3 1 2 3 4 5 6'), right: L('43 44 13 12 11 10 9 8 7'), extra: ['21'],
    bus: S3BUS, leds: [{ gpio: 21, rgb: true, order: 'RGB' }], demo: [1, 2, 4],
    draw: { w: 180, top: 15, bot: 17, usb: [[90, 88]], chip: [90, 152, 40, 45], boot: [48, 83, 'B'], rst: [132, 83, 'R'], leds: [[90, 83]] },
    facts: 'Waveshare’s small ESP32-S3 board. More GPIO are on pads, which aren’t shown here. If red and green come out swapped in another sketch, that’s because its RGB LED takes them in a different order from most.',
    source: 'https://docs.waveshare.com/ESP32-S3-Zero',
  },
  'esp32-c3-supermini': {
    name: 'ESP32-C3 SuperMini', hint: '16 pins, USB-C', chip: 'ESP32-C3', arduino: 'ESP32C3 Dev Module',
    left: L('5 6 7 8 9 10 20 21'), right: L('5V GND 3V3 4 3 2 1 0'),
    bus: { ...C3BUS, UART: { RX: 20, TX: 21 } }, leds: [{ gpio: 8, on: 0, color: '#4f74ff' }], demo: [0, 3, 10],
    notes: {
      8: 'Drives the blue onboard LED, which lights when the pin is low. It must be high to enter download mode.',
      20: 'Default serial input. Free for other uses when you program and log over USB.',
      21: 'Default serial output. The boot log can appear here at reset, so anything attached may see a short burst.',
    },
    draw: { w: 180, top: 15, bot: 32, usb: [[90, 88]], chip: [90, 149, 40, 45], boot: [65, 87], rst: [115, 87], leds: [[134, 116]] },
    facts: 'GPIO12–17 run the flash and GPIO18–19 run USB, so neither set is on the header. SuperMini boards come from several makers: check the labels on yours.',
    serial: native, source: 'https://www.espboards.dev/esp32/esp32-c3-super-mini/',
  },
  'xiao-esp32c3': {
    name: 'XIAO ESP32C3', hint: '14 pins, USB-C', chip: 'ESP32-C3', arduino: 'XIAO_ESP32C3',
    left: L('2 3 4 5 6 7 21'), right: L('5V GND 3V3 10 9 8 20'), labels: { 2: 'D0', 3: 'D1', 4: 'D2', 5: 'D3', 6: 'D4', 7: 'D5', 21: 'D6', 20: 'D7', 8: 'D8', 9: 'D9', 10: 'D10' },
    bus: { I2C: { SDA: 6, SCL: 7 }, SPI: { SCK: 8, MISO: 9, MOSI: 10 }, UART: { RX: 20, TX: 21 } }, leds: [], demo: [3, 4, 5],
    draw: { ...xiao, boot: [43, 190, 'B'], rst: [135, 190, 'R'], leds: [] },
    facts: 'The D numbers are printed on the board; sketches here use the GPIO numbers. It has no LED you can control, only a charge light.',
    source: 'https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/',
  },
  'lolin-c3-mini': {
    name: 'LOLIN C3 Mini', hint: '16 pins, USB-C', chip: 'ESP32-C3', arduino: 'LOLIN C3 Mini',
    left: L('VBUS GND 6 7 8 10 20 21'), right: L('3V3 5 4 0 1 2 3 EN'),
    bus: { I2C: { SDA: 8, SCL: 10 }, SPI: { SCK: 2, MISO: 3, MOSI: 4, SS: 5 }, UART: { RX: 20, TX: 21 } }, leds: [{ gpio: 7, rgb: true }], demo: [0, 1, 6],
    draw: { w: 256, top: 88, bot: 77, usb: [[128, 88]], chip: [118, 200, 50], ceramic: true, boot: [24, 36, '9'], rst: [232, 36], leds: [[64, 30]] },
    facts: 'Drawn as version 2.1.0. Version 1.0.0 has its pins in a different order and a plain LED, so compare the labels with yours.',
    source: 'https://www.wemos.cc/en/latest/c3/c3_mini.html',
  },
  'esp32-c3-devkitm-1': {
    name: 'ESP32-C3-DevKitM-1', hint: '30 pins, Micro-USB', chip: 'ESP32-C3', arduino: 'ESP32C3 Dev Module',
    left: L('GND 19 18 GND 4 5 6 7 GND 8 9 GND 20 21 GND'), right: L('GND 5V 5V GND 10 1 0 GND RST GND 3 2 3V3 3V3 GND'),
    bus: C3BUS, console: { RX: 20, TX: 21 }, leds: [{ gpio: 8, rgb: true }], demo: [0, 3, 10],
    draw: { w: 254, top: 16, bot: 16, usb: [[126, 76]], can: [62, 258, 130, 124], ant: 35, boot: [198, 36], rst: [56, 36], leds: [[62, 205]] },
    facts: 'Espressif’s own ESP32-C3 board. Its USB port goes through a serial chip, so GPIO18 and GPIO19 are free unless you wire up the chip’s own USB.',
    source: doc('esp32c3', 'esp32-c3-devkitm-1/user_guide.html'),
  },
  'esp32-c6-devkitc-1': {
    name: 'ESP32-C6-DevKitC-1', hint: '32 pins, two USB-C ports', chip: 'ESP32-C6', arduino: 'ESP32C6 Dev Module',
    left: L('NC GND 12 13 GND 9 18 19 20 21 22 23 15 17 16 GND'), right: L('NC GND 5V 3 2 11 10 8 1 0 7 6 5 4 RST 3V3'),
    bus: { I2C: { SDA: 23, SCL: 22 }, SPI: { SCK: 21, MISO: 20, MOSI: 19, SS: 18 } }, console: { RX: 17, TX: 16 },
    leds: [{ gpio: 8, rgb: true }], demo: [0, 1, 10],
    draw: { w: 254, top: 121, bot: 16, usb: [[55, 78, 'USB'], [199, 78, 'UART']], can: [45, 335, 164, 178], ant: 60, boot: [79, 133], rst: [178, 133], leds: [[190, 180]] },
    facts: 'Espressif’s own ESP32-C6 board, with Wi-Fi 6, Zigbee and Thread. Examples flashed from this page print on whichever USB port you used. From the Arduino IDE, serial output goes to the UART port unless you turn on “USB CDC On Boot”.',
    source: doc('esp32c6', 'esp32-c6-devkitc-1/user_guide.html'),
  },
  'esp32-c6-supermini': {
    name: 'ESP32-C6 SuperMini', hint: '20 pins, USB-C', chip: 'ESP32-C6', arduino: 'MakerGO ESP32 C6 SuperMini',
    left: L('16 17 0 1 2 3 4 5 6 7'), right: L('5V GND 3V3 20 19 18 15 14 9 8'),
    bus: { I2C: { SDA: 20, SCL: 19 }, SPI: { SCK: 7, MISO: 6, MOSI: 5, SS: 4 }, UART: { RX: 17, TX: 16 } },
    leds: [{ gpio: 15, on: 1, color: '#4f74ff', name: 'Blue LED' }, { gpio: 8, rgb: true }], demo: [2, 3, 14],
    draw: { w: 180, top: 14, bot: 14, usb: [[90, 88]], chip: [90, 150, 40, 45], boot: [45, 89], rst: [135, 89], leds: [[134, 180], [50, 182]] },
    facts: 'GPIO12, 13, 21, 22 and 23 are on pads, which aren’t shown here. SuperMini boards come from several makers: check the labels on yours.',
    serial: native, source: 'https://www.espboards.dev/esp32/esp32-c6-super-mini/',
  },
  'xiao-esp32c6': {
    name: 'XIAO ESP32C6', hint: '14 pins, USB-C', chip: 'ESP32-C6', arduino: 'XIAO_ESP32C6',
    left: L('0 1 2 21 22 23 16'), right: L('5V GND 3V3 18 20 19 17'), extra: ['15'], labels: { 0: 'D0', 1: 'D1', 2: 'D2', 21: 'D3', 22: 'D4', 23: 'D5', 16: 'D6', 17: 'D7', 19: 'D8', 20: 'D9', 18: 'D10' },
    bus: { I2C: { SDA: 22, SCL: 23 }, SPI: { SCK: 19, MISO: 20, MOSI: 18 }, UART: { RX: 17, TX: 16 } },
    leds: [{ gpio: 15, on: 0, color: '#ffb347' }], demo: [0, 1, 21],
    draw: { ...xiao, boot: [148, 13, 'B'], rst: [30, 13, 'R'], leds: [[148, 38]] },
    facts: 'The D numbers are printed on the board; sketches here use the GPIO numbers. GPIO3 and GPIO14 control the antenna switch and are not on the header.',
    source: 'https://wiki.seeedstudio.com/xiao_esp32c6_getting_started/',
  },
};

const FIVE = { text: '5 V', note: 'Connected to USB power. You can also feed the board 5 V here, but check the board’s guide before doing that with USB plugged in.' };
const RAILS = {
  '5V': FIVE, VIN: { ...FIVE, text: '5 V in' }, VBUS: FIVE,
  '3V3': { text: '3.3 V', note: '3.3 V output from the onboard regulator. Use it to power 3.3 V sensors.' },
  VCC: { text: '3.3 V', note: 'Power output, 3.3 V as shipped. A jumper on the board can switch it to 5 V, so measure it before you connect anything.' },
  GND: { text: '0 V', note: 'Ground. Every part you connect needs to share it. All the GND pins are joined together.' },
  EN: { text: '', note: 'Reset line. Pulling it low restarts the chip, the same as pressing the reset button.' },
  NC: { text: '', note: 'Not connected to anything.' },
};
RAILS.RST = RAILS.EN;
const FLASH = { 6: 'CLK', 7: 'D0', 8: 'D1', 9: 'D2', 10: 'D3', 11: 'CMD' };
const BUS_NOTE = { I2C: 'I2C', SPI: 'SPI', UART: 'serial' };

function makePin(b, id) {
  if (RAILS[id]) return { power: true, name: id, ...RAILS[id] };
  const g = +id, c = CHIPS[b.chip];
  if (c.flash?.includes(g)) return { gpio: g, name: `GPIO${g}`, label: FLASH[g], reserved: true, text: 'Flash', note: 'Runs the flash memory that holds your sketch. Leave it unconnected.' };
  const bus = Object.entries(b.bus).flatMap(([k, o]) => Object.entries(o).filter(([, v]) => v === g).map(([n]) => [k, n]))[0];
  const p = {
    gpio: g, name: `GPIO${g}`, label: b.labels?.[g], bus, pwm: !c.inputOnly?.includes(g), inputOnly: !!c.inputOnly?.includes(g),
    adc: c.adc[g], wake: c.wake.includes(g), touch: c.touch[g], jtag: c.jtag[g], strap: c.strap.includes(g), usb: !!c.usb?.includes(g),
    console: Object.entries(b.console ?? {}).find(([, v]) => v === g)?.[0], led: b.leds.find(l => l.gpio === g), alt: c.alt[g] ?? [],
    aName: c.adc[g] && (c.aNames ? `A${g}` : c.adc[g].slice(0, 4)),
  };
  p.easy = !(p.bus || p.inputOnly || p.jtag || p.strap || p.usb || p.console || p.led || b.shared?.includes(g));
  p.note = b.notes?.[g]
    ?? (p.led && (p.led.rgb ? `Drives the onboard RGB LED.${p.strap ? ' It is also read at reset.' : ''}` : `Drives the onboard LED, which lights when the pin is ${p.led.on ? 'high' : 'low'}.${c.notes[g] ? ` ${c.notes[g]}` : ''}`))
    ?? (g === c.boot.pin ? 'Wired to the BOOT button. If it is low at reset, the chip waits for an upload and your sketch does not run.' : undefined)
    ?? (p.console && 'Carries uploads and the serial monitor. Leave it free unless you have run out of pins.')
    ?? c.notes[g]
    ?? (p.usb ? 'Part of the chip’s own USB connection. Using it as a normal pin turns that USB off.' : undefined)
    ?? (p.inputOnly ? 'Input only, with no internal pull resistors. Good for sensors.' : undefined)
    ?? (p.jtag ? 'Free to use unless you attach an external JTAG debugger.' : undefined)
    ?? (p.bus ? `The default ${BUS_NOTE[p.bus[0]]} ${p.bus[1]} pin. Free for other uses when you don’t need it.` : undefined)
    ?? 'A good first choice. It has no boot or debug role.';
  return p;
}

// One colour per pin, by what it's for. The first that fits wins, so a pin to be careful with
// is yellow even if it's also an I2C or SPI pin. Shown on the pads, the labels and the key.
export const PIN_COLORS = {
  red: ['Power, 3.3 V or 5 V', '#e5383b'],
  black: ['Ground (GND)', '#111111'],
  green: ['Easiest to use', '#2fa84f'],
  blue: ['I2C, SPI or UART', '#2f6bff'],
  yellow: ['Take care: used at startup, for uploads or by the board', '#ffd21f'],
  white: ['Everything else: pick one to see its job', '#ffffff'],
};
export const pinColor = (p, id) => p.power ? (id === 'GND' ? 'black' : ['5V', 'VIN', 'VBUS', '3V3', 'VCC'].includes(id) ? 'red' : 'white')
  : p.reserved || p.strap || p.usb || p.console ? 'yellow' : p.easy ? 'green' : p.bus ? 'blue' : 'white';

export const BOARDS = Object.fromEntries(Object.entries(DEFS).map(([id, d]) => {
  const b = { id, extra: [], ...d };
  b.pins = Object.fromEntries([...b.left, ...b.right, ...b.extra].map(p => [p, makePin(b, p)]));
  for (const [k, p] of Object.entries(b.pins)) p.color = pinColor(p, k);
  b.c = CHIPS[b.chip];
  return [id, b];
}));
export const DEFAULT = 'esp32-c3-supermini';

// Button label, which pins it highlights, and what it means in plain words.
export const GROUPS = {
  easy: ['Easiest to use', p => !!p.easy,
    'Start with these. They have no other job on this board, so they’re safe for buttons, LEDs, sensors and relays.',
    'No other job, so start here'],
  adc: ['Analog in', p => !!p.adc,
    'These can measure a voltage, not just on or off. Use them for dials (potentiometers) and for light, moisture or other analog sensors. Never put more than 3.3 V on one.',
    'Measure a voltage: dials, light, moisture'],
  touch: ['Touch', p => p.touch !== undefined,
    'These can sense a finger. Connect a bare wire or a metal pad and it works as a touch button.',
    'Sense a finger'],
  i2c: ['I2C', p => p.bus?.[0] === 'I2C',
    'Two wires, SDA for data and SCL for the clock, that several parts can share. Most small sensors and OLED screens use it.',
    'Two shared wires for sensors and small screens'],
  spi: ['SPI', p => p.bus?.[0] === 'SPI',
    'A faster connection that uses more wires. Colour screens and SD card readers often use it. MOSI sends data, MISO receives it, SCK is the clock and SS picks which part to talk to.',
    'Colour screens and SD cards'],
  uart: ['UART', p => p.bus?.[0] === 'UART' || !!p.console,
    'A serial link to one other device, such as a GPS module or another board. TX sends and RX receives, so connect TX to the other device’s RX, and RX to its TX.',
    'A serial link to one other device'],
  wake: ['Deep-sleep wake', p => !!p.wake,
    'Deep sleep turns most of the chip off to save battery. A signal on one of these pins, such as a button press, can wake it up.',
    'Can wake the board from deep sleep'],
  jtag: ['JTAG', p => !!p.jtag,
    'For a debugger, a tool that pauses your code and steps through it. If you don’t use one, you can ignore this label.',
    'For a debugger. Most people can ignore it'],
  strap: ['Read at boot', p => !!p.strap,
    'The chip checks these as it starts, to decide how to start. A part that pulls one high or low at that moment can stop your sketch from running, so use other pins first.',
    'Checked as the chip starts, so use others first'],
  power: ['Power', p => !!p.power,
    'These power your parts; they don’t send signals. GND is ground, and every part needs to connect to it. Reset and unconnected pins show here too, if the board has them.',
    'Ground, 3.3 V and 5 V'],
};

// Small text beside the pin name: the GPIO number where the board prints its own labels.
export const role = p => p.label ? `IO${p.gpio}` : p.bus?.[1] ?? p.console ?? p.aName ?? '';
