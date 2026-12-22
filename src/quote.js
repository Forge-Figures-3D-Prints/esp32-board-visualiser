// The “Get this built” message: the setup in words and as a link, with the few
// things Forge & Firmware needs to know to quote. It opens in WhatsApp for the
// visitor to finish and send; the page itself sends nothing.
import { BOARDS } from './boards.js';
import { SITE, pathFor } from './page.js';
import { PARTS } from './parts.js';
import { toHash } from './share.js';
import { linkLines, partPins, wires } from './sim.js';

const NUMBER = '27826103353';
const MODES = { output: 'output', input: 'input', pwm: 'PWM', analog: 'analog in', bus: 'bus', rgb: 'RGB LED' };

export function quoteText(s) {
  const b = BOARDS[s.board], parts = wires(s), { SDA, SCL } = b.bus.I2C ?? {};
  const held = new Set(parts.flatMap(p => PARTS[p.k].i2c ? [String(SDA), String(SCL)] : partPins(s, p.g).map(String)));
  const called = c => c.label ? `, “${c.label}”` : '';
  const lines = [
    ...parts.map(p => PARTS[p.k].i2c ? `${p.name} (I2C)` : `${p.name} (${partPins(s, p.g).map(g => `GPIO${g}`).join(', ')}${called(s.cfg[p.g])})`),
    ...Object.entries(s.cfg).filter(([g, c]) => c.mode !== 'off' && !held.has(g)).map(([g, c]) => `GPIO${g}: ${MODES[c.mode]}${called(c)}`),
    ...linkLines(s),
    ...(s.wifi ? ['Wi-Fi scan'] : []), ...(s.ble ? ['Bluetooth scan'] : []), ...(s.espnow ? ['ESP-NOW'] : []), ...(s.matter ? ['Matter'] : []),
  ];
  return `Hi Forge & Firmware, I’d like a quote to get this built.

Board: ${b.name}
${lines.map(l => `- ${l}`).join('\n')}

My setup: ${SITE}${pathFor(s.board)}${toHash(s)}

What it should do:
How many:
Needs a case (yes/no):
Needed by:`;
}
export const quoteHref = s => `https://wa.me/${NUMBER}?text=${encodeURIComponent(quoteText(s))}`;
