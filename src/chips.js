// What each chip's GPIO can do, whichever board it sits on.
// Sources: Espressif GPIO guides, datasheets and esptool boot mode pages.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const adc = (unit, gpios) => Object.fromEntries(gpios.map((g, ch) => [g, `ADC${unit}_CH${ch}`]));
const s2s3 = {
  adc: { ...adc(1, range(1, 10)), ...adc(2, range(11, 20)) },
  wake: range(0, 21),
  touch: Object.fromEntries(range(1, 14).map(g => [g, g])),
  jtag: { 39: 'MTCK', 40: 'MTDO', 41: 'MTDI', 42: 'MTMS' },
  pwm: 8, adc2wifi: true,
  boot: { pin: 0, other: 46, bad: 'high' },
};
const volts = g => `GPIO${g} helps set the flash voltage at reset. Held high at power-up, it can stop the board from starting.`;

// ble: has Bluetooth Low Energy (the S2 has no Bluetooth at all). crowded: a sketch
// with both the Bluetooth and the Wi-Fi scan is too big for the default partition.
// matter: Espressif's Arduino library can pair it with a smart home app over Bluetooth.
export const CHIPS = {
  'ESP32': {
    adc: { 36: 'ADC1_CH0', 37: 'ADC1_CH1', 38: 'ADC1_CH2', 39: 'ADC1_CH3', 32: 'ADC1_CH4', 33: 'ADC1_CH5', 34: 'ADC1_CH6', 35: 'ADC1_CH7', ...adc(2, [4, 0, 2, 15, 13, 12, 14, 27, 25, 26]) },
    wake: [0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39],
    touch: { 4: 0, 0: 1, 2: 2, 15: 3, 13: 4, 12: 5, 14: 6, 27: 7, 33: 8, 32: 9 },
    jtag: { 12: 'MTDI', 13: 'MTCK', 14: 'MTMS', 15: 'MTDO' },
    strap: [0, 2, 5, 12, 15], inputOnly: [34, 35, 36, 37, 38, 39], flash: range(6, 11),
    alt: { 25: ['DAC1'], 26: ['DAC2'], 32: ['XTAL_32K_P'], 33: ['XTAL_32K_N'] },
    pwm: 16, adcMax: 2450, adc2wifi: true, ble: true, crowded: true,
    boot: { pin: 0, other: 2, bad: 'high' },
    hold: { 12: ['high', volts(12)] },
    notes: {
      2: 'Read by the chip at reset. Keep it low or unconnected while uploading.',
      5: 'Read by the chip at reset and pulled up by default. Fine as an output once your sketch is running.',
      12: 'Sets the flash voltage at reset. Keep it low at power-up, or the board may not start.',
      15: 'Read by the chip at reset. Holding it low hides the boot log.',
    },
  },
  'ESP32-S2': {
    ...s2s3, strap: [0, 45, 46], inputOnly: [46], alt: { 15: ['XTAL_32K_P'], 16: ['XTAL_32K_N'], 17: ['DAC1'], 18: ['DAC2'] },
    usb: [19, 20], adcMax: 2500, hold: { 45: ['high', volts(45)] }, notes: {},
  },
  'ESP32-S3': {
    ...s2s3, strap: [0, 3, 45, 46], alt: { 15: ['XTAL_32K_P'], 16: ['XTAL_32K_N'] },
    usb: [19, 20], adcMax: 3100, hold: { 45: ['high', volts(45)] }, ble: true, matter: true,
    notes: {
      3: 'Read at reset, where it can select the JTAG source. Otherwise an ordinary pin.',
      45: volts(45),
      46: 'Read at reset. Keep it low or unconnected while uploading.',
    },
  },
  'ESP32-C3': {
    adc: adc(1, range(0, 4)), wake: range(0, 5), touch: {}, jtag: { 4: 'MTMS', 5: 'MTDI', 6: 'MTCK', 7: 'MTDO' },
    strap: [2, 8, 9], usb: [18, 19], pwm: 6, adcMax: 2500, aNames: true, ble: true, matter: true,
    alt: { 0: ['XTAL_32K_P'], 1: ['XTAL_32K_N'], 2: ['FSPIQ'], 4: ['FSPIHD'], 5: ['ADC2_CH0', 'FSPIWP'], 6: ['FSPICLK'], 7: ['FSPID'], 10: ['FSPICS0'], 20: ['U0RXD'], 21: ['U0TXD'] },
    boot: { pin: 9, other: 8, bad: 'low' },
    hold: { 2: ['low', 'GPIO2 is read at reset. Keep it from being held low at power-up.'] },
    notes: {
      2: 'Read by the chip at reset and floating by default. Avoid parts that hold it low at power-up.',
      5: 'Use it as a digital pin. Its analog input is on ADC2, which Espressif no longer supports on this chip because readings are unstable.',
      8: 'Read by the chip at reset. It must be high to enter download mode.',
    },
  },
  'ESP32-C6': {
    adc: adc(1, range(0, 6)), wake: range(0, 7), touch: {}, jtag: { 4: 'MTMS', 5: 'MTDI', 6: 'MTCK', 7: 'MTDO' },
    strap: [4, 5, 8, 9, 15], usb: [12, 13], pwm: 6, aNames: true, ble: true, matter: true, crowded: true,
    alt: { 0: ['XTAL_32K_P'], 1: ['XTAL_32K_N'], 6: ['LP I2C SDA'], 7: ['LP I2C SCL'] },
    boot: { pin: 9, other: 8, bad: 'low' }, hold: {},
    notes: {
      4: 'Read by the chip at reset, and used by an external JTAG debugger. Otherwise an ordinary pin.',
      5: 'Read by the chip at reset, and used by an external JTAG debugger. Otherwise an ordinary pin.',
      8: 'Read by the chip at reset. It must be high to enter download mode.',
      15: 'Read at reset, where it can select the JTAG source. Otherwise an ordinary pin.',
    },
  },
};
