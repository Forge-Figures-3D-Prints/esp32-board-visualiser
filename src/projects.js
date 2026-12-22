// The projects Guided starts from. Each is an ordinary setup made from parts, with
// its pins picked for the board. Only the Matter light has been tried on a real board (an
// ESP32-C3 SuperMini, from Google Home, 2026-12-22), so nothing here may say another has.
import { BOARDS } from './boards.js';
import { PARTS, partsOf } from './parts.js';
import { addPart } from './pick.js';
import { blank, blinks, called, inBus, link, list, matterThings, motorAt, motorDoes, motors, shared, stayText, switches, tidy } from './sim.js';

export const PROJECTS = {
  scan: { name: 'Wi-Fi and Bluetooth scanner', does: 'Lists the Wi-Fi networks and Bluetooth devices around you, with how strong each signal is.', parts: [], needs: 'only the board', note: 'There’s nothing to wire. It just listens, and never joins or connects to anything.',
    // The S2 has no Bluetooth, so there it scans for Wi-Fi only.
    on: b => b.c.ble ? {} : { name: 'Wi-Fi scanner', does: `Lists the Wi-Fi networks around you, with how strong each signal is. The ${b.chip} on this board has no Bluetooth.` },
    set: s => ({ ...s, wifi: true, ble: !!BOARDS[s.board].c.ble }) },
  room: { name: 'Room monitor', does: 'Shows the temperature and humidity on a small display.', parts: ['bme280', 'oled'], needs: 'a BME280 sensor and a 0.96 inch OLED display' },
  fan: { name: 'Automatic fan', does: 'Switches a fan on at 28 °C, and off again at 26 °C.', parts: ['dht22', 'd4184'], needs: 'a DHT22 sensor, a D4184 module, a small DC fan with its own supply, and a flyback diode',
    note: 'Only for a small DC fan. Never connect it to mains.',
    set: (s, at) => { const x = link(s, +at.d4184, +at.dht22, { rule: { read: 'dht22-temp', above: true, on: 28, off: 26 } }); return { ...x, cfg: { ...x.cfg, [at.d4184]: { ...x.cfg[at.d4184], label: 'Fan' } } }; } },
  motion: { name: 'Motion light', does: 'Comes on when something moves, and stays on for another minute.', parts: ['pir', 'led'], needs: 'a motion sensor such as the HC-SR501, an LED and a 220 to 330 Ω resistor',
    set: (s, at) => link(s, +at.led, +at.pir, { stay: 60 }) },
  dial: { name: 'Desk dial', does: 'Shows the voltage from a dial on a small display as you turn it.', parts: ['pot', 'oled'], needs: 'a 10 kΩ potentiometer and a 0.96 inch OLED display' },
  espnow: { name: 'ESP-NOW light switch', does: 'A press on either of two boards switches the light on both. They talk straight to each other, with no router.', parts: ['button', 'led'], needs: 'two ESP32 boards, and for each a push button, an LED and a 220 to 330 Ω resistor',
    note: 'Any other board nearby running this switches too, so don’t use it for anything that matters.',
    set: (s, at) => ({ ...link(s, +at.led, +at.button, { toggle: true }), espnow: true }) },
  matterlight: { name: 'Matter light', does: 'Switches the board’s own LED from a smart home app, or with a button.', parts: ['button'], needs: 'a smart home app that works with Matter, and a push button if you want one', matter: true,
    note: 'Without the button, the app still switches the LED. For trying Matter out at home. Apps will say it’s uncertified.',
    // The XIAO ESP32C3 has no LED of its own to switch, so there it's one to wire up.
    on: b => b.leds.length ? {} : { does: 'Switches an LED from a smart home app, or with a button.', parts: ['button', 'led'], needs: 'an LED, a 220 to 330 Ω resistor, a smart home app that works with Matter, and a push button if you want one' },
    set: (s, at) => {
      const [own] = BOARDS[s.board].leds, led = own ? own.gpio : +at.led;
      const x = own ? { ...s, cfg: { ...s.cfg, [led]: own.rgb ? { mode: 'rgb', color: 'white' } : { mode: 'output', value: 1 - own.on } } } : s;
      return { ...link(x, led, +at.button, { toggle: true }), matter: true };
    } },
  matterplug: { name: 'Matter plug', does: 'Switches something small from a smart home app or with a button.', parts: ['button', 'relay'], needs: 'a push button, a relay module, something that runs on 24 V or less with its own supply, and a smart home app that works with Matter', matter: true,
    note: 'Only for low-voltage things. Never connect it to mains.',
    set: (s, at) => ({ ...link(s, +at.relay, +at.button, { toggle: true }), matter: true }) },
  matterroom: { name: 'Matter room sensor', does: 'Shows the temperature and humidity of a room in a smart home app.', parts: ['bme280'], needs: 'a BME280 sensor and a smart home app that works with Matter', matter: true,
    note: 'For trying Matter out at home. Apps will say it’s uncertified.',
    set: s => ({ ...s, matter: true }) },
};

// What a project's card says on a board.
export const card = (board, k) => ({ ...PROJECTS[k], ...PROJECTS[k].on?.(BOARDS[board]) });

// The setup for a project on a board: { s }, or { why } if that board can't do it.
export function project(board, k) {
  const p = card(board, k), at = {};
  if (p.matter && !BOARDS[board].c.matter) return { why: `This board can’t do this one. Its ${BOARDS[board].chip} can’t pair with a smart home app from here. Boards with an S3, C3 or C6 can.` };
  if (p.parts.some(x => PARTS[x].i2c) && !BOARDS[board].bus.I2C) return { why: 'This board can’t do this one. It has no I2C pins set aside, and the display needs them.' };
  let s = blank(board);
  for (const x of p.parts) {
    const added = addPart(s, x);
    if (!added.s) return { why: `This board can’t do this one. ${added.why}.` };
    s = added.s;
    at[x] = added.at;
  }
  return { s: tidy(p.set ? p.set(s, at) : s) };
}

// What a board does once it's running, for a setup with nothing to try. The names in it can come from a link, so escape them.
export function willDo(s) {
  const says = [];
  for (const [g, c] of list(s)) {
    const parts = partsOf(c), { led } = BOARDS[s.board].pins[g], name = called(s, g), every = blinks(c) && (c.blink >= 1000 ? `every ${c.blink / 1000} seconds` : c.blink === 500 ? 'every half second' : 'quickly');
    if (motorAt(s, g)) continue;
    if (c.part === 'tb6612') { const does = motorDoes(s, motors(s).find(m => m.g === g)); says.push(does === 'test' ? 'It runs the motor forward, stops it, runs it backward and stops it, over and over.' : does === 'stop' ? 'It keeps the motor stopped.' : `It runs the motor ${does ?? ''}`.trim() + '.'); }
    else if (c.mode === 'bus') says.push(...parts.map(k => k === 'oled' ? 'It shows a message on the display.' : `It prints what the ${PARTS[k].name} reads.`));
    else if (switches(c) || every) says.push(`It switches ${name} on and off ${every}.`);
    // An onboard LED can light when its pin is low, and so can a relay switch on, so only an LED is said to be on or off.
    else if (c.mode === 'output') says.push(led || c.part === 'led' ? `It keeps ${name} ${c.value === (led ? led.on : 1) ? 'on' : 'off'}.` : /^GPIO/.test(name) ? `It keeps ${name} ${c.value ? 'high' : 'low'}.` : `It keeps the signal to ${name} ${c.value ? 'high' : 'low'}, so it doesn’t switch. Add a button or a sensor to switch it.`);
    else if (c.mode === 'rgb') says.push(c.color === 'off' ? `It keeps ${name} off.` : `It lights ${name} ${c.color}.`);
    else if (c.mode === 'pwm') says.push(`It holds ${name} at ${c.duty}%.`);
    else says.push(`It prints what ${name} reads.`);
  }
  const I2C = BOARDS[s.board].bus.I2C;
  if (I2C && inBus(s, I2C.SDA) && inBus(s, I2C.SCL) && !s.cfg[I2C.SDA].part) says.push('It lists what’s connected to the I2C pins every 3 seconds.');
  if (s.wifi) says.push('It prints nearby Wi-Fi networks every 5 seconds.');
  if (s.ble) says.push('It prints nearby Bluetooth devices every 10 seconds.');
  if (s.espnow && !shared(s).length) says.push('ESP-NOW has nothing to share yet, so it does nothing.');
  if (s.matter && !matterThings(s).length) says.push('Matter has nothing for your app yet, so it does nothing.');
  return says;
}
