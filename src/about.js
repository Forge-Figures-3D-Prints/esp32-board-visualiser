// Specs and buying advice for each board. Figures come from the makers' pages
// (or the pinout source in boards.js); leave a row out rather than guess it.
const CHIP = {
  'ESP32': { Processor: 'Dual-core Xtensa, 240 MHz', 'Working memory': '520 KB SRAM', Wireless: 'Wi-Fi 4, Bluetooth 4.2 Classic and LE' },
  'ESP32-S2': { Processor: 'Single-core Xtensa, 240 MHz', 'Working memory': '320 KB SRAM', Wireless: 'Wi-Fi 4, no Bluetooth' },
  'ESP32-S3': { Processor: 'Dual-core Xtensa, 240 MHz', 'Working memory': '512 KB SRAM', Wireless: 'Wi-Fi 4, Bluetooth 5 LE' },
  'ESP32-C3': { Processor: 'Single-core RISC-V, 160 MHz', 'Working memory': '400 KB SRAM', Wireless: 'Wi-Fi 4, Bluetooth 5 LE' },
  'ESP32-C6': { Processor: 'RISC-V, 160 MHz, plus a 20 MHz low-power core', 'Working memory': '512 KB SRAM', Wireless: 'Wi-Fi 6 (2.4 GHz), Bluetooth 5 LE, Zigbee and Thread' },
};
export const specsFor = b => ({ ...CHIP[b.chip], ...ABOUT[b.id].specs });

export const ABOUT = {
  'esp32-devkit-v1': {
    best: 'Learning and bench prototyping, with plenty of pins and more tutorials than any other board here.',
    uses: ['First ESP32 projects', 'Sensors and relays powered over USB', 'Bluetooth Classic, such as serial links to a phone'],
    specs: { Flash: '4 MB', USB: 'Micro-USB, through a serial chip', Antenna: 'On the board', Size: '51.5 × 28.3 mm' },
    pros: ['Most example code and wiring guides assume this chip', 'Two cores and lots of usable pins', 'Has Bluetooth Classic, which the newer chips here dropped'],
    cons: ['Poor on batteries: the whole board draws about 5–10 mA even in deep sleep', 'More than half the analog pins can fail while Wi-Fi is on', 'Wide and bulky on a small breadboard', 'Copies vary in quality and USB chip'],
  },
  'esp32-devkitc-v4': {
    best: 'Development work where you want Espressif’s own reference board and every ESP32 pin.',
    uses: ['Developing firmware for a product that uses an ESP32 module', 'Projects that need a lot of pins', 'Bluetooth Classic'],
    specs: { Flash: '4 MB, or 8 MB on WROVER versions', 'Extra memory': '8 MB PSRAM on WROVER versions only', USB: 'Micro-USB, through a serial chip', Antenna: 'On the board, or a connector on U and I versions' },
    pros: ['Official board with published schematics', 'Consistent from one board to the next', 'Breaks out all the module’s pins'],
    cons: ['Six header pins run the flash and can’t be used', 'No LED you can control', 'More than half the analog pins can fail while Wi-Fi is on', 'Must be powered from only one source at a time'],
  },
  'esp32-cam': {
    best: 'Low-cost camera projects where the camera does most of the work.',
    uses: ['Wi-Fi camera or doorbell', 'Time-lapse photos to a microSD card', 'Simple image detection'],
    specs: { Flash: '4 MB', 'Extra memory': '4 MB PSRAM', Camera: 'OV2640, 1600 × 1200', Storage: 'microSD slot', USB: 'None', Antenna: 'On the board, with an external connector', Size: '40.5 × 27 mm' },
    pros: ['Camera, microSD and flash LED on one cheap board', 'Can use an external antenna'],
    cons: ['Needs a separate USB-to-serial adapter to program', 'Very few free pins once the camera and card are in use', 'Needs a solid 5 V supply: many people report errors when powering it from 3.3 V', 'The flash LED shares a pin with the card slot'],
  },
  'lolin-s2-mini': {
    best: 'Wi-Fi projects that need a lot of pins or native USB, but no Bluetooth.',
    uses: ['USB keyboards, macro pads and other USB devices', 'Wi-Fi sensors with many inputs', 'Reusing D1 Mini shields'],
    specs: { Flash: '4 MB', USB: 'USB-C, direct to the chip', Size: '34.3 × 25.4 mm' },
    pros: ['27 usable pins on a small board', 'Can act as a USB device', 'Fits LOLIN D1 Mini shields'],
    cons: ['No Bluetooth at all', 'Only one core', 'Inner rows of pads are awkward on a breadboard'],
  },
  'esp32-s3-devkitc-1': {
    best: 'Demanding projects: displays, audio, cameras and on-device AI.',
    uses: ['Touchscreens and graphical interfaces', 'Voice or image recognition', 'USB devices that also need wireless'],
    specs: { Flash: '8 to 32 MB, depending on version', 'Extra memory': 'Up to 16 MB PSRAM, depending on version', USB: 'Two ports: one direct, one through a serial chip', Antenna: 'On the board, or a connector on U versions' },
    pros: ['The most capable chip in this list', 'The most pins of any board here', 'Separate ports for USB projects and for debugging'],
    cons: ['Large, and more than simple sensors need', 'Versions differ in memory, and the RGB LED pin moved between revisions', 'Three pins are lost on Octal PSRAM versions', 'No Bluetooth Classic'],
  },
  'xiao-esp32s3': {
    best: 'Putting a lot of computing power into something very small or battery powered.',
    uses: ['Wearables', 'Compact gadgets with a display or audio', 'Camera projects, using the Sense version'],
    specs: { Flash: '8 MB', 'Extra memory': '8 MB PSRAM', USB: 'USB-C, direct to the chip', Antenna: 'External, included', Battery: 'Charges a 3.7 V lithium cell from solder pads', 'Deep sleep': 'About 14 µA', Size: '21 × 17.8 mm' },
    pros: ['S3 performance in a thumb-sized board', 'Battery charging built in', 'Very low deep-sleep current'],
    cons: ['Only 11 pins on the header', 'Antenna has to be attached and given room in the case', 'Battery has to be soldered on', 'No voltage on the 5V pin when running from a battery'],
  },
  'esp32-s3-supermini': {
    best: 'ESP32-S3 speed in a tiny, low-cost board.',
    uses: ['Small gadgets with a display', 'USB keyboards and macro pads', 'Compact sensors with many inputs'],
    specs: { Flash: '4 MB', 'Extra memory': '2 MB PSRAM', USB: 'USB-C, direct to the chip', Antenna: 'Ceramic, on the board', Battery: 'Pads underneath for a lithium cell', Size: '23.5 × 18 mm' },
    pros: ['Two fast cores for very little money', '15 pins on the header, 13 of them analog', 'Can act as a USB device'],
    cons: ['Weak Wi-Fi range from the small antenna', 'Less memory than other S3 boards here', 'Made by many factories, so quality and labels vary'],
  },
  'esp32-s3-zero': {
    best: 'A small ESP32-S3 board from a known maker, to solder onto your own board or use with headers.',
    uses: ['Compact products with a display', 'USB devices that also need wireless', 'Soldering straight onto a custom circuit board'],
    specs: { Flash: '4 MB', 'Extra memory': '2 MB PSRAM', USB: 'USB-C, direct to the chip', Antenna: 'Ceramic, on the board', Size: '23.5 × 18 mm' },
    pros: ['Documented by its maker', '15 pins on the header, 13 of them analog', 'Edges made for soldering flat onto another board'],
    cons: ['No battery charging', 'Weak Wi-Fi range from the small antenna', 'Less memory than other S3 boards here'],
  },
  'esp32-c3-supermini': {
    best: 'Small, cheap Wi-Fi or Bluetooth gadgets that only need a few pins.',
    uses: ['Single-purpose sensors and switches', 'Smart buttons and LED controllers', 'Tight enclosures'],
    specs: { Flash: '4 MB', USB: 'USB-C, direct to the chip', Antenna: 'Ceramic, on the board', Size: '22.5 × 18 mm' },
    pros: ['Tiny and one of the cheapest options', 'USB-C with no separate serial chip', 'Every standard function on a short header'],
    cons: ['Weak Wi-Fi range from the small antenna', 'No battery charging', 'Only five analog pins, and 13 pins in total', 'Made by many factories, so quality and labels vary'],
  },
  'xiao-esp32c3': {
    best: 'Small battery-powered sensors that need better Wi-Fi range than a SuperMini.',
    uses: ['Battery sensors', 'Wearables and Bluetooth tags', 'Small Wi-Fi devices'],
    specs: { Flash: '4 MB', USB: 'USB-C, direct to the chip', Antenna: 'External, included', Battery: 'Charges a 3.7 V lithium cell from solder pads', 'Deep sleep': 'About 44 µA', Size: '21 × 17.8 mm' },
    pros: ['Battery charging built in', 'External antenna included', 'Well documented by its maker'],
    cons: ['Only 11 pins, and three of them are read at boot', 'No LED you can control', 'Antenna has to be attached and given room in the case', 'Battery has to be soldered on'],
  },
  'lolin-c3-mini': {
    best: 'Moving D1 Mini projects and shields to a newer chip with Bluetooth.',
    uses: ['Reusing D1 Mini shields', 'Simple Wi-Fi or Bluetooth sensors', 'Status lights, using the onboard RGB LED'],
    specs: { Flash: '4 MB', USB: 'USB-C, direct to the chip', Antenna: 'Ceramic, on the board', Size: '34.3 × 25.4 mm' },
    pros: ['Fits LOLIN D1 Mini shields', 'RGB LED on the board', 'Documented by its maker'],
    cons: ['The two versions have different pin orders', 'No battery charging', 'One core, so not for heavy graphics or audio'],
  },
  'esp32-c3-devkitm-1': {
    best: 'Developing firmware for a product based on the ESP32-C3.',
    uses: ['Testing before moving to a custom board', 'Learning the C3 on a breadboard', 'Low-cost Wi-Fi and Bluetooth devices'],
    specs: { Flash: '4 MB', USB: 'Micro-USB, through a serial chip', Antenna: 'On the board, or a connector on the 1U version' },
    pros: ['Official board with published schematics', 'Breaks out all 15 usable pins, with plenty of grounds', 'RGB LED on the board'],
    cons: ['Much bigger than other C3 boards', 'Micro-USB rather than USB-C', 'Must be powered from only one source at a time', 'One core, so not for heavy graphics or audio'],
  },
  'esp32-c6-devkitc-1': {
    best: 'Smart home development with Matter, Zigbee or Thread.',
    uses: ['Matter and Thread devices', 'Zigbee sensors and switches', 'Wi-Fi 6 products'],
    specs: { Flash: '8 MB', USB: 'Two USB-C ports: one direct, one through a serial chip', Antenna: 'On the board' },
    pros: ['Wi-Fi, Bluetooth, Zigbee and Thread in one chip', 'Separate ports for USB and for debugging', 'Has a jumper for measuring the module’s current'],
    cons: ['Newer chip, so fewer examples and some libraries lag behind', 'One main core at 160 MHz', 'No extra memory for large displays or cameras', 'Must be powered from only one source at a time'],
  },
  'esp32-c6-supermini': {
    best: 'A low-cost way into Zigbee, Thread and Matter, in a tiny board.',
    uses: ['Zigbee or Thread sensors', 'Matter devices', 'Tight enclosures'],
    specs: { Flash: '4 MB', USB: 'USB-C, direct to the chip', Antenna: 'Ceramic, on the board', Battery: 'Pads underneath for a lithium cell' },
    pros: ['All the smart home radios at a low price', 'Seven analog pins on the header', 'Two onboard LEDs, one of them RGB'],
    cons: ['Newer chip, so fewer examples and some libraries lag behind', 'Five header pins are read at boot', 'Made by many factories, so quality and labels vary'],
  },
  'xiao-esp32c6': {
    best: 'Small battery-powered smart home devices using Matter, Zigbee or Thread.',
    uses: ['Zigbee or Thread sensors', 'Matter devices', 'Compact battery gadgets'],
    specs: { Flash: '4 MB', USB: 'USB-C, direct to the chip', Antenna: 'Ceramic on the board, with an external connector', Battery: 'Charges a 3.7 V lithium cell from solder pads', 'Deep sleep': 'About 15 µA', Size: '21 × 17.8 mm' },
    pros: ['All the smart home radios in a thumb-sized board', 'Very low deep-sleep current', 'Battery charging built in', 'Works without an external antenna'],
    cons: ['Only 11 pins, with three for analog', 'Newer chip, so fewer examples and some libraries lag behind', 'Battery has to be soldered on', 'No voltage on the 5V pin when running from a battery'],
  },
};
