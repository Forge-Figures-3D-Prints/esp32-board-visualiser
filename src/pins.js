// ESP32-C3 SuperMini header, component side up, USB-C at the top.
export const LEFT = ['5', '6', '7', '8', '9', '10', '20', '21'];
export const RIGHT = ['5V', 'GND', '3V3', '4', '3', '2', '1', '0'];

const io = (gpio, o) => [String(gpio), { gpio, name: `GPIO${gpio}`, pwm: true, ...o }];

export const PINS = Object.fromEntries([
  io(0, { adc: 'ADC1_CH0', wake: true, alt: ['XTAL_32K_P'], note: 'A good first choice for a sensor, button or LED.' }),
  io(1, { adc: 'ADC1_CH1', wake: true, alt: ['XTAL_32K_N'], note: 'A good first choice for a sensor, button or LED.' }),
  io(2, { adc: 'ADC1_CH2', wake: true, alt: ['FSPIQ'], strap: true, note: 'Read by the chip at reset and floating by default. Avoid parts that hold it low at power-up.' }),
  io(3, { adc: 'ADC1_CH3', wake: true, alt: [], note: 'A good first choice. It has no boot or debug role.' }),
  io(4, { adc: 'ADC1_CH4', wake: true, jtag: 'MTMS', bus: ['SPI', 'SCK'], alt: ['FSPIHD'], note: 'Free to use unless you attach an external JTAG debugger.' }),
  io(5, { wake: true, jtag: 'MTDI', bus: ['SPI', 'MISO'], alt: ['ADC2_CH0', 'FSPIWP'], note: 'Use it as a digital pin. Its analog input is on ADC2, which Espressif no longer supports on this chip because readings are unstable.' }),
  io(6, { jtag: 'MTCK', bus: ['SPI', 'MOSI'], alt: ['FSPICLK'], note: 'Free to use unless you attach an external JTAG debugger.' }),
  io(7, { jtag: 'MTDO', bus: ['SPI', 'SS'], alt: ['FSPID'], note: 'Free to use unless you attach an external JTAG debugger.' }),
  io(8, { bus: ['I2C', 'SDA'], strap: true, alt: [], note: 'Drives the blue onboard LED, which lights when the pin is low. It must be high to enter download mode.' }),
  io(9, { bus: ['I2C', 'SCL'], strap: true, alt: [], note: 'Wired to the BOOT button. If it is low at reset, the chip waits for an upload and your sketch does not run.' }),
  io(10, { alt: ['FSPICS0'], note: 'A good first choice for digital signals. It has no boot or debug role.' }),
  io(20, { bus: ['UART', 'RX'], alt: ['U0RXD'], note: 'Default serial input. Free for other uses when you program and log over USB.' }),
  io(21, { bus: ['UART', 'TX'], alt: ['U0TXD'], note: 'Default serial output. The boot log can appear here at reset, so anything attached may see a short burst.' }),
  ['5V', { power: true, name: '5V', note: 'Connected to USB power. You can also feed the board 5 V here, but not while USB is plugged in unless you add a diode.' }],
  ['GND', { power: true, name: 'GND', note: 'Ground. Every part you connect needs to share it.' }],
  ['3V3', { power: true, name: '3V3', note: '3.3 V output from the onboard regulator. Use it to power 3.3 V sensors.' }],
]);

export const GROUPS = {
  easy: ['Easiest to use', p => [0, 1, 3, 10].includes(p.gpio)],
  adc: ['Analog in', p => !!p.adc],
  i2c: ['I2C', p => p.bus?.[0] === 'I2C'],
  spi: ['SPI', p => p.bus?.[0] === 'SPI'],
  uart: ['UART', p => p.bus?.[0] === 'UART'],
  wake: ['Deep-sleep wake', p => !!p.wake],
  jtag: ['JTAG', p => !!p.jtag],
  strap: ['Read at boot', p => !!p.strap],
  power: ['Power', p => !!p.power],
};

// What the silkscreen-side label shows beside the pin name.
export const role = p => p.bus?.[1] ?? (p.adc ? `A${p.gpio}` : '');
