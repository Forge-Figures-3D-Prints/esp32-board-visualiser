// The same setup as an ESPHome file, for people who use Home Assistant.
import { BOARDS } from './boards.js';
import { BOUNCE, COLORS, controls, driven, followers, motorAt, motors, otherWay, shown } from './sim.js';
import { partOf } from './readings.js';
import { PARTS, partsOf } from './parts.js';

const q = t => JSON.stringify(t); // a JSON string is also a quoted YAML one
const pct = v => `${v}%`;

export function esphome(s) {
  const b = BOARDS[s.board], out = {}, top = [], notes = [], { I2C, SPI, UART } = b.bus;
  const add = (section, ...lines) => (out[section] ??= []).push(lines.map((l, i) => `  ${i ? '  ' : '- '}${l}`).join('\n'));
  const pins = Object.entries(s.cfg).filter(([, c]) => c.mode !== 'off'), inBus = g => g !== undefined && s.cfg[g]?.mode === 'bus';
  const i2c = I2C && inBus(I2C.SDA) && inBus(I2C.SCL);
  const counts = {}, used = new Set();
  // Home Assistant needs every name to be different.
  const naming = (c, g, kind) => { let n = c.label ?? kind; if (used.has(n)) n = `${n} (GPIO${g})`; used.add(n); return n; };
  const call = (g, how) => `- ${s.cfg[g].mode === 'rgb' ? `light.${how}: pixel` : `switch.${how}: pin`}${g}`;
  // What an input switches. An output that stays on afterwards waits in a script of its own, which a new press stops.
  const automations = by => {
    const outs = controls(s).find(([x]) => x === +by)?.[1];
    if (!outs) return [];
    for (const [g, l] of outs) if (l.stay) add('script', `id: off${g}`, 'mode: restart', 'then:', `  - delay: ${l.stay}s`, `  ${call(g, 'turn_off')}`);
    const ends = outs.filter(([, l]) => !l.toggle);
    return ['filters:', `  - delayed_on_off: ${BOUNCE}ms  # ignores the flicker as it changes`,
      ...(ends.length === outs.length ? ['trigger_on_initial_state: true'] : []),
      'on_press:', ...outs.flatMap(([g, l]) => l.toggle ? [`  ${call(g, 'toggle')}`] : [...(l.stay ? [`  - script.stop: off${g}`] : []), `  ${call(g, 'turn_on')}`]),
      ...(ends.length ? ['on_release:', ...ends.map(([g, l]) => l.stay ? `  - script.execute: off${g}` : `  ${call(g, 'turn_off')}`)] : [])];
  };
  // What a reading switches, and its name for the display, which shows dashes for NAN. With no answer for three readings it's unknown (NAN), which switches it off.
  // secs is how often it's read, and ESPHome measures current in A.
  const screen = shown(s);
  const follows = (by, read, secs) => {
    const i = screen.findIndex(x => x.by === +by && x.read === read), id = i < 0 ? [] : [`id: shown${i}`], wait = `  - timeout: ${secs * 3 + 5}s  # no answer`;
    const outs = followers(s, by, partOf(read)).filter(([, r]) => r.read === read), num = v => read === 'ina219-amps' ? v / 1000 : v;
    const when = (g, how, test) => ['  - if:', '      condition:', `        lambda: "return ${test};"`, '      then:', `        ${call(g, how)}`];
    return !outs.length ? id.length ? [...id, 'filters:', wait] : [] : [...id, 'filters:', '  - filter_out: nan', wait,
      'on_value:', ...outs.flatMap(([g, r]) => [...when(g, 'turn_on', `x ${r.above ? '>=' : '<='} ${num(r.on)}${otherWay(s, g) === null ? '' : ` && !id(pin${otherWay(s, g)}).state`}`), ...when(g, 'turn_off', `std::isnan(x) || x ${r.above ? '<=' : '>='} ${num(r.off)}`)])];
  };
  const sub = (...a) => follows(...a).map(l => `  ${l}`);
  // A motor is one fan with a speed and a direction, unless a button switches its pins.
  const fans = motors(s).filter(m => !driven(s, m.in1) && !driven(s, m.in2)), inFan = new Set(fans.flatMap(m => [m.g, m.in1, m.in2]));
  for (const m of fans) {
    const c = s.cfg[m.g];
    for (const g of [m.g, m.in1, m.in2]) add('output', 'platform: ledc', `id: pwm${g}`, `pin: GPIO${g}`, `frequency: ${c.freq}Hz`);
    add('fan', 'platform: hbridge', `name: ${q(naming(c, m.g, 'Motor'))}`, `pin_a: pwm${m.in1}`, `pin_b: pwm${m.in2}`, `enable_pin: pwm${m.g}`, 'decay_mode: slow', 'restore_mode: ALWAYS_OFF');
  }
  for (const [g, c] of pins) {
    if (inFan.has(+g)) continue;
    const p = b.pins[g], l = p.led, part = PARTS[partsOf(c)[0]], low = driven(s, g) ? !!c.value : !!l && !l.rgb && !l.on;
    const name = naming(c, g, part && c.mode !== 'bus' ? c.part === 'tb6612' ? 'Motor speed' : part.name : motorAt(s, g) ? motorAt(s, g).in1 === +g ? 'Motor' : 'Motor reverse' : l ? l.name ?? (l.rgb ? 'RGB LED' : 'Onboard LED') : `GPIO${g}`);
    if (c.mode === 'output') {
      const on = c.blink || driven(s, g) ? false : low ? !c.value : !!c.value;
      add('switch', 'platform: gpio', `name: ${q(name)}`, `id: pin${g}`, ...(low ? ['pin:', `  number: GPIO${g}`, '  inverted: true'] : [`pin: GPIO${g}`]), `restore_mode: ${on ? 'ALWAYS_ON' : 'ALWAYS_OFF'}`, ...(motorAt(s, g) ? [`interlock: [pin${motorAt(s, g).in1}, pin${motorAt(s, g).in2}]  # only one way at a time`] : []));
      if (c.blink && (!c.part || c.part === 'led')) add('interval', `interval: ${c.blink}ms`, 'then:', `  - switch.toggle: pin${g}`);
    }
    if (c.mode === 'input' && c.part === 'dht22') add('sensor', 'platform: dht', 'model: DHT22', `pin: GPIO${g}`, 'update_interval: 30s', 'temperature:', `  name: ${q(`${name} temperature`)}`, ...sub(g, 'dht22-temp', 30), 'humidity:', `  name: ${q(`${name} humidity`)}`, ...sub(g, 'dht22-hum', 30));
    else if (c.mode === 'input') add('binary_sensor', 'platform: gpio', `name: ${q(name)}`, ...(c.part === 'pir' ? ['device_class: motion'] : []), 'pin:', `  number: GPIO${g}`, '  mode:', '    input: true',
      ...(c.pull === 'none' ? [] : [`    pull${c.pull}: true`]), ...(c.pull === 'up' ? ['  inverted: true  # on when the pin is connected to GND'] : []), ...automations(g));
    if (c.mode === 'pwm') {
      add('output', 'platform: ledc', `id: pwm${g}`, `pin: GPIO${g}`, `frequency: ${c.freq}Hz`, ...(low ? ['inverted: true'] : []));
      if (c.freq === 50) {
        add('servo', `id: servo${g}`, `output: pwm${g}`);
        add('number', 'platform: template', `name: ${q(name)}`, 'min_value: -100', 'max_value: 100', 'step: 5', 'initial_value: 0', 'optimistic: true', 'set_action:', '  - servo.write:', `      id: servo${g}`, `      level: !lambda "return x / 100.0;"`);
      } else add('light', 'platform: monochromatic', `name: ${q(name)}`, `output: pwm${g}`, 'gamma_correct: 1.0', `restore_mode: ${c.duty ? 'RESTORE_DEFAULT_ON' : 'RESTORE_DEFAULT_OFF'}`, 'initial_state:', `  brightness: ${pct(low ? 100 - c.duty : c.duty)}`);
    }
    if (c.mode === 'analog') add('sensor', 'platform: adc', `name: ${q(name)}`, `pin: GPIO${g}`, 'attenuation: 12db', 'update_interval: 5s', ...follows(g, 'analog-volts', 5));
    if (c.mode === 'rgb') {
      const [r, gr, bl] = COLORS[c.color].map(v => v ? '100%' : '0%');
      add('light', 'platform: esp32_rmt_led_strip', `name: ${q(name)}`, `id: pixel${g}`, `pin: GPIO${g}${l.also === undefined ? '' : `  # GPIO${l.also} on ${l.alsoOn}`}`, 'num_leds: 1', 'chipset: ws2812', `channel_colors: ${l.order ?? 'GRB'}`, `restore_mode: ${c.color === 'off' || c.blink || driven(s, g) ? 'ALWAYS_OFF' : 'ALWAYS_ON'}`,
        ...(c.color === 'off' ? [] : ['initial_state:', '  color_mode: rgb', `  red: ${r}`, `  green: ${gr}`, `  blue: ${bl}`]));
      if (c.blink) add('interval', `interval: ${c.blink}ms`, 'then:', `  - light.toggle: pixel${g}`);
    }
  }
  if (i2c) {
    top.push(['i2c:', `  sda: GPIO${I2C.SDA}`, `  scl: GPIO${I2C.SCL}`, '  scan: true  # lists what it finds in the log']);
    const on = partsOf(s.cfg[I2C.SDA]);
    if (on.includes('veml7700')) add('sensor', 'platform: veml7700', 'address: 0x10', 'update_interval: 10s', 'ambient_light:', `  name: "Light level"`, ...sub(I2C.SDA, 'veml7700-light', 10));
    if (on.includes('bme280')) add('sensor', 'platform: bme280_i2c', 'address: 0x76  # or 0x77', 'update_interval: 30s', 'temperature:', '  name: "BME280 temperature"', ...sub(I2C.SDA, 'bme280-temp', 30), 'humidity:', '  name: "BME280 humidity"', ...sub(I2C.SDA, 'bme280-hum', 30), 'pressure:', '  name: "BME280 pressure"');
    if (on.includes('aht20')) add('sensor', 'platform: aht10', 'variant: AHT20', 'update_interval: 30s', 'temperature:', '  name: "AHT20 temperature"', ...sub(I2C.SDA, 'aht20-temp', 30), 'humidity:', '  name: "AHT20 humidity"', ...sub(I2C.SDA, 'aht20-hum', 30));
    if (on.includes('bh1750')) add('sensor', 'platform: bh1750', 'address: 0x23', 'name: "BH1750 light level"', 'update_interval: 10s', ...follows(I2C.SDA, 'bh1750-light', 10));
    if (on.includes('mpu6050')) add('sensor', 'platform: mpu6050', 'address: 0x68', 'update_interval: 5s', ...['X', 'Y', 'Z'].flatMap(a => [`accel_${a.toLowerCase()}:`, `  name: "MPU6050 ${a}"`]));
    if (on.includes('ina219')) add('sensor', 'platform: ina219', 'address: 0x40', 'shunt_resistance: 0.1 ohm', 'max_voltage: 26V', 'max_current: 3.2A', 'update_interval: 10s', 'bus_voltage:', '  name: "INA219 voltage"', ...sub(I2C.SDA, 'ina219-volts', 10), 'current:', '  name: "INA219 current"', ...sub(I2C.SDA, 'ina219-amps', 10));
    if (on.includes('oled')) {
      const big = screen.length < 3;
      add('font', 'file: "gfonts://Roboto"', 'id: screen_font', `size: ${big ? 18 : 13}`);
      add('display', 'platform: ssd1306_i2c', 'model: "SSD1306 128x64"', 'address: 0x3C', 'lambda: |-', ...(screen.length ? screen.flatMap((x, i) => {
        const y = i * (big ? 32 : 16), at = `it.printf(128, ${y}, id(screen_font), TextAlign::TOP_RIGHT, `, unit = x.unit === '%' ? '%%' : x.unit;
        return [`  it.print(0, ${y}, id(screen_font), "${x.from || x.name}");`, `  if (std::isnan(id(shown${i}).state)) ${at}"-- ${unit}");  // no answer`, `  else ${at}"%.${x.dp}f ${unit}", id(shown${i}).state${x.read === 'ina219-amps' ? ' * 1000' : ''});`];
      }) : ['  it.print(0, 0, id(screen_font), "It works!");', '  it.printf(0, 24, id(screen_font), "Up %u s", (unsigned) (millis() / 1000));']));
    }
  }
  if (SPI && inBus(SPI.SCK) && (inBus(SPI.MOSI) || inBus(SPI.MISO))) {
    top.push(['spi:', `  clk_pin: GPIO${SPI.SCK}`, ...(inBus(SPI.MOSI) ? [`  mosi_pin: GPIO${SPI.MOSI}`] : []), ...(inBus(SPI.MISO) ? [`  miso_pin: GPIO${SPI.MISO}`] : [])]);
    notes.push(`Add your display or other SPI part yourself${inBus(SPI.SS) ? `, with cs_pin: GPIO${SPI.SS}` : ''}.`);
  }
  if (UART && (inBus(UART.RX) || inBus(UART.TX))) top.push(['uart:', ...(inBus(UART.TX) ? [`  tx_pin: GPIO${UART.TX}`] : []), ...(inBus(UART.RX) ? [`  rx_pin: GPIO${UART.RX}`] : []), '  baud_rate: 115200']);
  if (s.wifi) add('sensor', 'platform: wifi_signal  # its own connection: ESPHome doesn’t list other networks', 'name: "Wi-Fi signal"', 'update_interval: 30s');
  if (s.ble && b.c.ble) top.push(['esp32_ble_tracker:  # listens for Bluetooth devices. Add a sensor for each one you want to follow']);
  if (s.espnow) notes.push('ESP-NOW isn’t in this file. Boards running ESPHome can switch each other through Home Assistant instead.');
  if (s.matter) notes.push('Matter isn’t in this file. ESPHome joins Home Assistant in its own way instead.');
  const blocks = [
    ['esphome:', `  name: ${s.board}`, `  friendly_name: ${q(b.name)}`],
    ['esp32:', `  variant: ${b.chip.toLowerCase().replace('-', '')}`],
    // Boards that log through a serial chip: the newer chips would otherwise use their own USB.
    ['logger:', ...(b.console && b.chip !== 'ESP32' ? ['  hardware_uart: UART0'] : [])],
    ['api:'], ['ota:', '  - platform: esphome'],
    ['wifi:', '  ssid: !secret wifi_ssid', '  password: !secret wifi_password'],
    ...top, ...Object.entries(out).map(([k, v]) => [`${k}:`, ...v]),
  ];
  return `${notes.map(n => `# ${n}\n`).join('')}${blocks.map(x => x.join('\n')).join('\n\n')}\n`;
}
export const esphomeHowto = id => `Paste this into a new device in ESPHome, or save it as ${id}.yaml. It reads your Wi-Fi name and password from wifi_ssid and wifi_password in ESPHome’s secrets file. From then on you control the pins from Home Assistant.`;
