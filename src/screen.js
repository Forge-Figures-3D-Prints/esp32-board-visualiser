// What the OLED display would show, drawn on the page. It follows showReading() in
// the sketch (compose() in src/sim.js): the same rows, sizes and places.
import { esc } from './page.js';
import { PARTS, partsOf } from './parts.js';
import { list, reading, shown } from './sim.js';

const has = s => list(s).some(([, c]) => partsOf(c).some(k => k === 'oled' && PARTS[k].i2c));
const value = (s, x) => reading(s, x.by, x.read).toFixed(x.dp);

// The same in words, or null without a display.
export const screenText = s => !has(s) ? null : shown(s).map(x => `${x.name}${x.from ? ` (${x.from})` : ''} ${value(s, x)} ${x.unit}`).join(', ') || 'It works!';

// A letter is 6 dots wide and 7 high for each size. textLength holds it to that in any font.
const write = (t, x, y, size) => t === '' ? '' : `<text x="${x}" y="${y + 7 * size}" font-size="${size === 1 ? 8.4 : 9.6 * size}" textLength="${t.length * 6 * size - size}" lengthAdjust="spacingAndGlyphs">${esc(t)}</text>`;
export function screenSvg(s) {
  const rows = shown(s), big = rows.length < 3, size = big ? 3 : 2;
  const drawn = !rows.length ? write('It works!', 0, 0, 2) + write('Up for 5 s', 0, 32, 1) : rows.map((x, i) => {
    const y = i * (big ? 32 : 16), wide = x.unit.length * 6, v = value(s, x);
    return write(x.name, 0, big || x.from ? y : y + 4, 1) + write(x.from, big ? 128 - x.from.length * 6 : 0, big ? y : y + 8, 1)
      + write(x.unit, 128 - wide, big ? y + 23 : y + 7, 1) + write(v, 125 - wide - v.length * 6 * size, big ? y + 9 : y, size);
  }).join('');
  return `<svg class="oled" viewBox="-6 -6 140 76" role="img" aria-label="The display shows: ${esc(screenText(s))}"><rect x="-6" y="-6" width="140" height="76" rx="4"/>${drawn}</svg>`;
}
