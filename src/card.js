// The pinout card: the board with every pin labelled and what this setup uses it for, sized to print on A4.
import { role, PIN_COLORS } from './boards.js';
import { boardSvg, pad, height } from './draw.js';
import { connections, level } from './sim.js';
import { esc } from './page.js';

const SIDE = 330;
const cut = (t, n = 34) => t.length > n ? `${t.slice(0, n - 1)}…` : t;

// use(gpio) says what a pin is set to, in the page's own words.
export function cardSvg(b, s, use) {
  const joins = connections(s)?.pins ?? [], board = boardSvg(b), [, , w, total] = board.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const gutter = b.double ? 52 : 26, n = b.left.length, step = b.double ? 20 : 25.4, mid = (pad(b, 'left', 0).y + pad(b, 'left', n - 1).y) / 2;
  const top = Math.min(-20, mid - (n - 1) / 2 * step - 14), bottom = Math.max(total - 20, mid + (n - 1) / 2 * step + 14, height(b) + 10);
  const side = k => b[k].map((id, i) => {
    const p = b.pins[id], at = pad(b, k, i), dir = k === 'left' ? -1 : 1, y = mid + (i - (n - 1) / 2) * step;
    // Inner pads step down between the outer ones, then every wire runs to the edge before it fans out, so none cross.
    const skip = at.inner ? 12.7 : 0, x1 = at.x + dir * skip, y1 = at.y + skip, edge = dir < 0 ? -3 : w + 3, x2 = dir < 0 ? -gutter : w + gutter;
    const name = p.label ?? (p.power ? id : `IO${id}`), join = joins.find(j => j.slot === `${k}-${i}`), to = join?.wires > 1 ? join.brief : join?.to;
    const used = (s.cfg[id]?.mode ?? 'off') !== 'off', c = s.cfg[id] ?? {};
    const says = [c.label, used && !to ? `${use(id)}${!c.label && level(s, id).text && c.mode !== 'bus' ? `, ${level(s, id).text}` : ''}` : '', to && `→ ${to}`].filter(Boolean).join(' · ');
    const a = dir < 0 ? 'end' : 'start', tx = x2 + dir * 22;
    const words = [['n', name], ['r', role(p)], ['u', cut(says)]].filter(([, t]) => t);
    if (dir < 0) words.reverse();
    return `<path d="M${at.x} ${at.y}L${x1} ${y1}H${edge}L${x2 - dir * 4} ${y}H${x2}" class="${says ? 'on' : ''}"/><rect x="${x2 + (dir < 0 ? -12 : 2)}" y="${y - 6}" width="10" height="12" rx="5" fill="${PIN_COLORS[p.color][1]}" stroke="#0b0b0b"/><text x="${tx}" y="${y + 4.5}" text-anchor="${a}">${words.map(([c, t], i) => `<tspan class="${c}"${i ? ' dx="7"' : ''}>${esc(t)}</tspan>`).join('')}</text>`;
  }).join('');
  return `<svg class="pinout" viewBox="${-SIDE - gutter} ${top} ${w + (SIDE + gutter) * 2} ${bottom - top}">${board.replace('<svg ', `<svg class="mini" x="0" y="-20" width="${w}" height="${total}" `)}${side('left')}${side('right')}</svg>`;
}

export function cardHtml(b, s, { use, url, notes, logo = '/assets/logo.webp' }) {
  const extra = b.extra.filter(id => (s.cfg[id]?.mode ?? 'off') !== 'off').map(id => `GPIO${id} (on the board, not the header): ${esc([s.cfg[id].label, use(id)].filter(Boolean).join(', '))}`);
  const list = [...extra, ...(s.wifi ? ['Scans for Wi-Fi networks'] : []), ...(s.ble ? ['Scans for Bluetooth devices'] : []), ...(s.espnow ? ['Shares presses with other boards over ESP-NOW'] : []), ...(s.matter ? ['Joins a smart home app over Matter'] : []), ...notes];
  return `<header><img src="${logo}" alt="" width="40" height="40"><div><strong>${b.name}</strong><span>${b.chip} pinout, USB end at the top, seen from the component side. All GPIO are 3.3 V only.</span></div></header>
${cardSvg(b, s, use)}
${list.length ? `<ul>${list.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
<ul class="keys">${Object.entries(PIN_COLORS).filter(([k]) => Object.values(b.pins).some(p => p.color === k)).map(([, [t, c]]) => `<li style="--pin:${c}">${t.replace(/: pick .*/, '')}</li>`).join('')}</ul>
<p>Boards vary between makers, so check the labels on yours. Made with the Forge &amp; Firmware ESP32 board visualiser: ${esc(url)}</p>`;
}
