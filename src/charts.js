// Draws the serial monitor's charts: one small chart per reading, the last two minutes.
import { SPAN, range } from './plot.js';

const NS = 'http://www.w3.org/2000/svg';
const make = (tag, cls, parent, ns) => { const e = ns ? document.createElementNS(NS, tag) : document.createElement(tag); e.setAttribute('class', cls); parent?.append(e); return e; };
const num = v => Number.isInteger(v) ? String(v) : String(+v.toFixed(2));
const ago = ms => ms < 1500 ? 'now' : ms < 60000 ? `${Math.round(ms / 1000)} s ago` : `${Math.floor(ms / 60000)} min ${Math.round(ms % 60000 / 1000)} s ago`;

// unitOf(series) can add a unit the board didn't print.
export function charts(box, unitOf = s => s.unit) {
  const cards = new Map();
  let now = 0;
  function card(name) {
    const el = make('figure', 'chart', box), head = make('figcaption', '', el);
    const title = make('span', '', head), value = make('b', '', head), when = make('i', '', head);
    const plot = make('div', 'plot', el), svg = make('svg', '', plot, true);
    svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('role', 'img');
    const line = make('path', '', svg, true), cross = make('i', 'cross', plot), dot = make('i', 'dot', plot), hi = make('span', 'hi', plot), lo = make('span', 'lo', plot);
    const feet = make('div', 'feet', el); make('span', '', feet).textContent = '2 min ago'; make('span', '', feet).textContent = 'now';
    title.textContent = title.title = name;
    const c = { el, plot, svg, line, cross, dot, hi, lo, value, when, at: null, s: null };
    plot.addEventListener('pointermove', e => { const r = plot.getBoundingClientRect(); c.at = (e.clientX - r.left) / r.width; readout(c); });
    plot.addEventListener('pointerleave', () => { c.at = null; readout(c); });
    return c;
  }
  // The number above the chart is the latest, or the one nearest the pointer.
  function readout(c) {
    const { points } = c.s, [a, b] = range(c.s), t = now - SPAN + (c.at ?? 1) * SPAN;
    const p = c.at === null ? points.at(-1) : points.reduce((m, x) => Math.abs(x[0] - t) < Math.abs(m[0] - t) ? x : m);
    const left = `${100 - (now - p[0]) / SPAN * 100}%`;
    c.value.textContent = `${num(p[1])}${unitOf(c.s) ? ` ${unitOf(c.s)}` : ''}`;
    c.when.textContent = c.at === null ? '' : ago(now - p[0]);
    c.cross.hidden = c.at === null;
    c.cross.style.left = c.dot.style.left = left;
    c.dot.style.top = `${100 - (p[1] - a) / (b - a) * 100}%`;
  }
  return {
    draw(list, time = Date.now()) {
      now = time;
      for (const [name, c] of cards) if (!list.some(s => s.name === name)) { c.el.remove(); cards.delete(name); }
      for (const s of list) {
        const c = cards.get(s.name) ?? cards.set(s.name, card(s.name)).get(s.name), [a, b] = range(s);
        c.s = s;
        const x = t => (100 - (now - t) / SPAN * 100).toFixed(2), y = v => (100 - (v - a) / (b - a) * 100).toFixed(2);
        const steps = a === 0 && b === 1 && s.points.every(p => p[1] === 0 || p[1] === 1);
        c.line.setAttribute('d', s.points.map(([t, v], i) => i ? (steps ? `H${x(t)}V${y(v)}` : `L${x(t)} ${y(v)}`) : `M${x(t)} ${y(v)}`).join(''));
        const v = s.points.map(p => p[1]), u = unitOf(s) ? ` ${unitOf(s)}` : '';
        c.svg.setAttribute('aria-label', `${s.name} over the last two minutes: now ${num(v.at(-1))}${u}, lowest ${num(Math.min(...v))}${u}, highest ${num(Math.max(...v))}${u}`);
        c.hi.textContent = num(b); c.lo.textContent = num(a);
        readout(c);
      }
    },
  };
}
