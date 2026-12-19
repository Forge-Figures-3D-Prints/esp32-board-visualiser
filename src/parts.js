// The parts this page knows how to connect. Each one takes a pin set up as `cfg`,
// with the part's key in cfg.part. I2C parts share the bus, so they are listed
// together on the SDA pin: 'oled,bme280'.
// find: other words people might search for.
// inline: a resistor that goes in the signal wire, for the drawing.
// divider: a resistor that joins the signal pin to GND, for the drawing.
// in1, in2: a motor driver needs two more pins, for the direction. Its signal pin
// keeps their GPIO numbers: { mode: 'pwm', part: 'tb6612', in1: 4, in2: 5 }.
// also: wires that don't go to the board, such as a motor's own supply: [from, part pin].
// wires: [header pin, the pin on the part]. 'pin' is the signal pin, '5V' is
// whatever this board calls its 5 V pin.
const I2C = [['3V3', 'VCC'], ['GND', 'GND'], ['SDA', 'SDA'], ['SCL', 'SCL']];
export const PARTS = {
  led: { name: 'LED', inline: '220 Ω', about: 'A light you add yourself', find: 'light lamp', max: 4, cfg: { mode: 'output', value: 1, blink: 500 }, wires: [['pin', '+'], ['GND', '−']],
    note: 'LED: put a 220 to 330 Ω resistor between {pin} and the LED’s long leg (+). The short leg (−) goes to GND.' },
  button: { name: 'Button', about: 'A push button or a reed switch', find: 'switch key door window reed', max: 4, cfg: { mode: 'input', pull: 'up', ext: 'open' }, wires: [['pin', 'leg 1'], ['GND', 'leg 2']],
    note: 'Button: connect one leg to {pin} and the other to GND. The pin reads 1 until it’s pressed, then 0.' },
  relay: { name: 'Relay', about: 'Switches something bigger on and off', find: 'mains lamp pump switch', max: 4, cfg: { mode: 'output', value: 0 }, wires: [['5V', 'VCC'], ['GND', 'GND'], ['pin', 'IN']],
    note: 'Relay module: connect VCC to {5V}, GND to GND and IN to {pin}. Many modules switch on when IN is low, so if yours is on when it should be off, swap High and Low on its Pin tab. Some 5 V modules don’t switch from a 3.3 V signal: look for one that says it does. Leave mains wiring to an electrician.' },
  d4184: { name: 'D4184 module', about: 'A MOSFET that switches DC loads, such as LED strips', find: 'mosfet transistor led strip fan motor pump dimmer', max: 2, cfg: { mode: 'output', value: 0, blink: 2000 }, wires: [['pin', 'PWM'], ['GND', 'GND']] },
  servo: { name: 'Servo', about: 'A small hobby servo, such as the SG90', find: 'motor arm sg90', max: 4, cfg: { mode: 'pwm', duty: 8, freq: 50 }, wires: [['5V', 'red'], ['GND', 'brown'], ['pin', 'orange']],
    note: 'Servo: connect the red wire to {5V}, brown or black to GND, and orange or yellow to {pin}. 8% duty holds it near the middle; most move between about 5% and 10%. For more than one small servo, or a bigger one, use a separate 5 V supply and join its ground to the board’s GND.' },
  tb6612: { name: 'TB6612FNG', about: 'Drives a DC motor forward and backward', find: 'motor driver h-bridge hbridge robot car wheel speed direction l298n', max: 1, cfg: { mode: 'pwm', duty: 50, freq: 20000 },
    in1: { mode: 'output', value: 1, blink: 2000 }, in2: { mode: 'output', value: 0, blink: 2000 }, wires: [['3V3', 'VCC'], ['3V3', 'STBY'], ['GND', 'GND'], ['pin', 'PWMA'], ['in1', 'AIN1'], ['in2', 'AIN2']],
    also: [['Motor supply +', 'VM'], ['Motor supply −', 'GND'], ['Motor', 'A01'], ['Motor, other wire', 'A02']],
    note: ['TB6612FNG: connect VCC and STBY to 3V3, GND to GND, PWMA to {pin}, AIN1 to {in1} and AIN2 to {in2}. Some modules print AI1 and AI2 instead. The motor goes on A01 and A02 (AO1 and AO2 on some); if it turns the wrong way, swap those two wires.',
      'The motor needs its own supply, from 4.5 to 13.5 V: + to VM and − to GND, so it shares a ground with the board. Never run a motor from the 3V3 pin. Use a motor that draws less than 1 A, and check what it draws when it stalls. This page plans motor A. A second motor connects the same way, to PWMB, BIN1, BIN2, B01 and B02.'] },
  pot: { name: 'Dial', about: 'A potentiometer, 10 kΩ', find: 'potentiometer knob analog', max: 4, cfg: { mode: 'analog', mv: 1650 }, wires: [['3V3', 'end 1'], ['GND', 'end 2'], ['pin', 'middle']],
    note: 'Dial: connect the two outer legs to 3V3 and GND, and the middle one to {pin}. Never use 5 V here.' },
  pir: { name: 'Motion sensor', about: 'A PIR sensor, such as the HC-SR501', find: 'movement presence hc-sr501', max: 2, cfg: { mode: 'input', pull: 'none', ext: 'low' }, wires: [['5V', 'VCC'], ['GND', 'GND'], ['pin', 'OUT']],
    note: 'Motion sensor: connect VCC to {5V}, GND to GND and OUT to {pin}. An HC-SR501 runs on 5 V but its OUT is 3.3 V, so it’s safe for the board. Check that on other models. It needs about a minute to settle.' },
  buzzer: { name: 'Buzzer', about: 'An active buzzer module that beeps', find: 'sound alarm beeper speaker noise', max: 2, cfg: { mode: 'output', value: 1, blink: 500 }, wires: [['3V3', 'VCC'], ['GND', 'GND'], ['pin', 'I/O']],
    note: 'Buzzer: connect VCC to 3V3, GND to GND and I/O to {pin}. This is for an active buzzer, which beeps by itself when switched on. Many modules sound when I/O is low. A passive one only clicks here, because it needs a tone.' },
  touch: { name: 'Touch button', about: 'A touch sensor, such as the TTP223', find: 'ttp223 capacitive switch finger', max: 4, cfg: { mode: 'input', pull: 'none', ext: 'low' }, wires: [['3V3', 'VCC'], ['GND', 'GND'], ['pin', 'I/O']],
    note: 'Touch button: connect VCC to 3V3, GND to GND and I/O (or SIG) to {pin}. The pin reads 1 while it’s touched. It also works through thin plastic, such as a printed case.' },
  ldr: { name: 'Light sensor', divider: true, about: 'A light-dependent resistor (LDR)', find: 'photoresistor dark brightness day night analog', max: 2, cfg: { mode: 'analog', mv: 1650 }, wires: [['3V3', 'leg 1'], ['pin', 'leg 2'], ['GND', '10 kΩ']],
    note: 'Light sensor: connect one leg to 3V3 and the other to {pin}, then a 10 kΩ resistor from {pin} to GND. Brighter light gives a higher reading. It doesn’t matter which leg is which.' },
  soil: { name: 'Soil moisture sensor', about: 'The capacitive kind, for pot plants', find: 'plant garden water humidity analog irrigation', max: 4, cfg: { mode: 'analog', mv: 1650 }, wires: [['3V3', 'VCC'], ['GND', 'GND'], ['pin', 'AOUT']],
    note: 'Soil moisture sensor: connect VCC to 3V3, GND to GND and AOUT to {pin}. Wetter soil gives a lower reading. Note what yours reads in dry soil and in water, since they all differ, and keep the electronics at the top out of the wet.' },
  dht22: { name: 'DHT22', about: 'Temperature and humidity', find: 'thermometer weather am2302 climate', max: 2, cfg: { mode: 'input', pull: 'up', ext: 'open' }, wires: [['3V3', '+'], ['GND', '−'], ['pin', 'DATA']], library: 'DHT sensor library, by Adafruit',
    note: 'DHT22: connect + (or VCC) to 3V3, − to GND and DATA (or OUT) to {pin}. A bare sensor without a circuit board also needs a 10 kΩ resistor from DATA to 3V3.' },
  oled: { name: 'OLED display', about: '0.96 inch, 128 × 64, SSD1306, I2C', find: 'screen lcd ssd1306', max: 1, i2c: true, wires: I2C, library: 'Adafruit SSD1306',
    note: 'OLED display: connect VCC to 3V3, GND to GND, SDA to {SDA} and SCL to {SCL}. Check the order of the pins on yours, since some swap VCC and GND. If it stays blank, it may be an SH1106, which needs a different library.' },
  bme280: { name: 'BME280', about: 'Temperature, humidity and air pressure, I2C', find: 'thermometer weather climate bmp280', max: 1, i2c: true, wires: [['3V3', 'VIN'], ...I2C.slice(1)], library: 'Adafruit BME280 Library',
    note: 'BME280: connect VIN (or VCC) to 3V3, GND to GND, SDA to {SDA} and SCL to {SCL}. Many cheap ones are really a BMP280, which has no humidity sensor and won’t be found by this sketch.' },
  veml7700: { name: 'VEML7700', about: 'Light level in lux, I2C', find: 'lux brightness sensor light', max: 1, i2c: true, wires: [['3V3', 'VIN'], ...I2C.slice(1)] },
  aht20: { name: 'AHT20', about: 'Temperature and humidity, I2C', find: 'thermometer weather climate aht10 aht21', max: 1, i2c: true, wires: I2C,
    note: 'AHT20: connect VCC (or VIN) to 3V3, GND to GND, SDA to {SDA} and SCL to {SCL}. It’s often sold on one board with a BMP280 or an ENS160.' },
  bh1750: { name: 'BH1750', about: 'Light level in lux, I2C, also sold as the GY-302', find: 'lux brightness sensor light gy-302', max: 1, i2c: true, wires: I2C,
    note: 'BH1750: connect VCC to 3V3, GND to GND, SDA to {SDA} and SCL to {SCL}. Leave ADDR unconnected: connected to 3V3, the sensor moves to a different address.' },
  mpu6050: { name: 'MPU6050', about: 'Movement and tilt, I2C, also sold as the GY-521', find: 'accelerometer gyroscope motion tilt imu gy-521', max: 1, i2c: true, wires: I2C,
    note: 'MPU6050: connect VCC to 3V3, GND to GND, SDA to {SDA} and SCL to {SCL}. Leave the other pins unconnected. Lying flat and still, it should read about 1 g on Z.' },
  ina219: { name: 'INA219', about: 'Measures voltage and current, I2C', find: 'power meter amps volts battery solar', max: 1, i2c: true, wires: I2C,
    note: 'INA219: connect VCC to 3V3, GND to GND, SDA to {SDA} and SCL to {SCL}. The supply you’re measuring goes to VIN+ and the load to VIN−, with its ground joined to the board’s GND. Keep it under 26 V and 3.2 A, and never use it on mains.' },
};
export const partsOf = c => c?.part ? c.part.split(',') : [];

// The parts in `raw` that make sense on this pin, or undefined.
export function cleanParts(raw, mode, p) {
  if (typeof raw !== 'string') return undefined;
  const ok = [...new Set(raw.split(','))].filter(k => Object.hasOwn(PARTS, k) && (PARTS[k].i2c ? mode === 'bus' && p.bus?.join() === 'I2C,SDA' : PARTS[k].cfg.mode === mode));
  return (mode === 'bus' ? ok : ok.slice(0, 1)).join() || undefined;
}
