// What an I2C address probably is. Many parts share an address, so these are the
// common ones to look for, most likely first, and never a certain answer.
const run = (from, to, text) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [from + i, text]));
const KNOWN = {
  ...run(0x20, 0x27, 'a PCF8574 or MCP23017 pin expander'),
  ...run(0x38, 0x3f, 'a PCF8574A pin expander'),
  ...run(0x40, 0x4f, 'an INA219 current sensor'),
  ...run(0x48, 0x4b, 'an ADS1115 analog converter, or a TMP102 or LM75 temperature sensor'),
  ...run(0x50, 0x57, 'an EEPROM memory chip, such as the AT24C32'),
  ...run(0x70, 0x77, 'a TCA9548A I2C switch or an HT16K33 LED display driver'),
  0x0d: 'a QMC5883L compass',
  0x10: 'a VEML7700 light sensor',
  0x18: 'a LIS3DH motion sensor or an MCP9808 temperature sensor',
  0x19: 'a LIS3DH motion sensor',
  0x1c: 'an MMA8452Q motion sensor or a LIS3MDL compass',
  0x1d: 'an ADXL345 or MMA8452Q motion sensor',
  0x1e: 'an HMC5883L or LIS3MDL compass',
  0x23: 'a BH1750 light sensor, or a PCF8574 or MCP23017 pin expander',
  0x27: 'a character LCD with an I2C backpack (PCF8574), or an MCP23017 pin expander',
  0x28: 'a BNO055 motion sensor',
  0x29: 'a VL53L0X or VL53L1X distance sensor, or a TSL2591 light or TCS34725 colour sensor',
  0x38: 'an AHT10 or AHT20 temperature and humidity sensor, an FT6236 touch screen, or a PCF8574A pin expander',
  0x39: 'an APDS-9960 gesture sensor or a TSL2561 light sensor',
  0x3c: 'a small OLED display (SSD1306 or SH1106)',
  0x3d: 'a small OLED display (SSD1306 or SH1106)',
  0x3f: 'a character LCD with an I2C backpack (PCF8574A)',
  0x40: 'an INA219 current sensor, an HTU21D or Si7021 humidity sensor, or a PCA9685 servo driver',
  0x44: 'an SHT30, SHT31 or SHT40 temperature and humidity sensor, or an INA219 current sensor',
  0x45: 'an SHT30 or SHT31 temperature and humidity sensor, or an INA219 current sensor',
  0x52: 'an ENS160 air quality sensor, a Wii Nunchuk or an EEPROM memory chip',
  0x53: 'an ADXL345 motion sensor, an ENS160 air quality sensor or an EEPROM memory chip',
  0x57: 'the memory chip on a DS3231 clock module, or a MAX30102 pulse sensor',
  0x58: 'an SGP30 air quality sensor',
  0x59: 'an SGP40 air quality sensor',
  0x5a: 'an MLX90614 infrared thermometer, an MPR121 touch sensor or a CCS811 air quality sensor',
  0x5b: 'a CCS811 air quality sensor or an MPR121 touch sensor',
  0x5c: 'a BH1750 light sensor or an AM2320 temperature and humidity sensor',
  0x60: 'an MCP4725 analog output or an SI5351 clock generator',
  0x61: 'an SCD30 CO2 sensor or an MCP4725 analog output',
  0x62: 'an SCD40 or SCD41 CO2 sensor',
  0x68: 'an MPU6050 motion sensor or a DS3231 or DS1307 clock',
  0x69: 'an MPU6050 motion sensor',
  0x76: 'a BME280, BMP280 or BME680 climate sensor',
  0x77: 'a BME280, BMP280 or BME680 climate sensor, or a BMP180 pressure sensor',
};
export const hex = a => `0x${a.toString(16).toUpperCase().padStart(2, '0')}`;
export const likely = a => KNOWN[a] ?? null;

// Follows the I2C scan this page's sketches print. Returns the addresses from the
// latest scan when a line changes them, or null.
export function scanReader() {
  let found = [];
  return line => {
    if (/^\s*Scanning I2C/.test(line)) { found = []; return null; }
    const m = line.match(/Device at 0x([0-9a-f]{2})\b/i);
    if (m) { found = [...found, parseInt(m[1], 16)]; return found; }
    return /^\s*Nothing found\. Check the wiring/.test(line) ? [] : null;
  };
}
