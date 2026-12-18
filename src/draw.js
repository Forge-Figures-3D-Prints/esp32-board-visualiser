import { PIN_COLORS } from './boards.js';

// Draws a board from its `draw` data. Units are tenths of a millimetre.
const PITCH = 25.4, TOP = -20;

export const rows = b => b.left.length / (b.double ? 2 : 1);
export const height = b => b.draw.top + (rows(b) - 1) * PITCH + b.draw.bot;
// Centre of a pad. On double-row boards even entries are the outer row.
export function pad(b, side, i) {
  const inner = b.double && i % 2, x = 11 + (inner ? PITCH : 0);
  return { x: side === 'left' ? x : b.draw.w - x, y: b.draw.top + (b.double ? i >> 1 : i) * PITCH, inner: !!inner };
}

export function boardSvg(b) {
  const d = b.draw, h = height(b), big = d.w > 200, fs = big ? 10 : 6.5, total = h + (d.ant && d.bot < 20 ? d.ant : 0) + 24;
  const text = (x, y, t, s = fs) => `<text x="${x}" y="${y}" style="font-size:${s}px">${t}</text>`;
  const short = t => ({ GND: 'G', '3V3': '3.3', VBUS: 'VB' })[t] ?? b.pins[t].label ?? t;
  const side = k => b[k].map((t, i) => {
    const { x, y } = pad(b, k, i), tx = k === 'left' ? 29 : d.w - 29;
    return `<circle cx="${x}" cy="${y}" r="8" fill="${PIN_COLORS[b.pins[t].color][1]}" stroke="#d9ab4c" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="4.3" fill="var(--bg)"/>${b.double || d.plain ? '' : text(tx, y + fs * .36, short(t))}`;
  }).join('');
  const usb = ([x, w, t]) => `<rect x="${x - w / 2}" y="-14" width="${w}" height="66" rx="6" fill="#c6cacd"/><rect x="${x - w / 2}" y="-14" width="${w}" height="9" rx="4" fill="#e9ebec"/><rect x="${x - w / 2 + 6}" y="40" width="${w - 12}" height="3" fill="#959b9f"/>${t ? text(x, 64, t) : ''}`;
  const button = (id, at, label) => {
    if (!at) return '';
    const [x, y, t = label] = at, k = d.plain ? .68 : 1, z = big ? 30 : 20;
    return `<g class="tap" data-tap="${id}" role="button" tabindex="0"><rect x="${x - z}" y="${y - z}" width="${z * 2}" height="${z * 2 + 6}" fill="transparent"/><rect class="cap" x="${x - 13 * k}" y="${y - 12 * k}" width="${26 * k}" height="${24 * k}" rx="2" fill="#c4c8ca"/><circle class="knob" cx="${x}" cy="${y}" r="${7 * k}" fill="#33363a"/>${d.plain ? '' : text(x, y + 14 + fs * .8, t)}</g>`;
  };
  const led = ([x, y], i) => {
    const l = b.leds[i];
    return `<g class="tap" data-tap="led${i}" role="button" tabindex="0"><rect x="${x - 12}" y="${y - 12}" width="24" height="34" fill="transparent"/><circle class="glow" cx="${x}" cy="${y}" r="${l.rgb ? 18 : 12}" fill="${l.color ?? '#4f74ff'}" opacity="0"/><rect class="cap" x="${x - (l.rgb ? 8 : 5)}" y="${y - (l.rgb ? 8 : 4)}" width="${l.rgb ? 16 : 10}" height="${l.rgb ? 16 : 8}" rx="1.5" fill="#eef1f5"/>${d.plain ? '' : text(x, y + (l.rgb ? 28 : 13 + fs * .7), l.rgb ? 'RGB' : 'LED', fs * .9)}</g>`;
  };
  const ant = (x, y, w, hh) => {
    const s = w / 9;
    return `<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="#26292d"/><path d="M${x + s} ${y + 4}V${y + hh - 8}${[1, 2, 3].map(i => `H${x + s * (i * 2)}V${y + 14}H${x + s * (i * 2 + 1)}V${y + hh - 8}`).join('')}H${x + s * 8}" fill="none" stroke="#b08a3c" stroke-width="3"/>`;
  };
  let mid = '';
  if (d.can) {
    const [x, y, w, hh] = d.can;
    mid = `${d.ant ? ant(x, y + hh, w, d.ant) : ''}<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="3" fill="#c9cdd0" stroke="#9aa0a4"/><text x="${x + w / 2}" y="${y + hh / 2}" style="font-size:${big ? 17 : 13}px;fill:#26292d">${b.chip}</text>`;
  } else if (d.chip) {
    const [x, y, z, rot = 0] = d.chip;
    mid = `<g transform="rotate(${rot} ${x} ${y})"><rect x="${x - z / 2 - 2}" y="${y - z / 2 - 2}" width="${z + 4}" height="${z + 4}" fill="none" stroke="#b9bdc0" stroke-width="5" stroke-dasharray="2 3"/><rect x="${x - z / 2}" y="${y - z / 2}" width="${z}" height="${z}" rx="2" fill="#2c2f33"/></g>${text(x, y - 1, 'ESP32')}${text(x, y + fs + 1, b.chip.slice(6))}`;
    const ax = d.w / 2 - 32, ay = Math.round(h - 23);
    if (!big || d.ceramic) mid += `<rect x="${ax}" y="${ay}" width="64" height="16" rx="1" fill="#f1d4c8"/><rect x="${ax}" y="${ay}" width="9" height="16" fill="#c9cdd0"/><rect x="${ax + 55}" y="${ay}" width="9" height="16" fill="#c9cdd0"/>`;
    else mid += ant(60, h - 52, 136, 46);
  } else if (d.camera) {
    mid = `<rect x="56" y="-10" width="159" height="150" rx="4" fill="#c6cacd" stroke="#9aa0a4"/><rect x="109" y="138" width="52" height="92" fill="#b9772f"/><rect x="62" y="226" width="146" height="50" rx="2" fill="#34373b"/><rect x="94" y="62" width="82" height="82" rx="4" fill="#26292d"/><circle cx="135" cy="103" r="26" fill="#0c0d0e" stroke="#555b61" stroke-width="4"/><circle cx="135" cy="103" r="9" fill="#3c4a66"/>${text(135, 384, 'ESP32-CAM', 17)}`;
  }
  return `<svg viewBox="0 ${TOP} ${d.w} ${total}" role="group" aria-label="${b.name}, ${d.usb.length ? 'USB' : 'camera'} at the top"><rect x="4" y="5" width="${d.w}" height="${h}" rx="7" fill="#000" opacity=".18"/><rect width="${d.w}" height="${h}" rx="${d.plain ? 18 : 6}" fill="#17181a" stroke="#5b6470"/>${mid}${side('left')}${side('right')}${d.usb.map(usb).join('')}${button('boot', d.boot, 'BOOT')}${button('rst', d.rst, 'RST')}${d.leds.map(led).join('')}</svg>`;
}

// Where a pad lands on screen, relative to the box `o`.
export function padAt(b, side, i, svg, o) {
  const p = pad(b, side, i), k = svg.width / b.draw.w;
  return { x: svg.left - o.left + p.x * k, y: svg.top - o.top + (p.y - TOP) * k, step: p.inner ? PITCH / 2 * k : 0 };
}
