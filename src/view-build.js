// The Build tab: what's in the setup, the parts to add, and the examples.
import { PARTS } from './parts.js';
import { addPart, removePart } from './pick.js';
import { esc } from './page.js';
import { setOrigin } from './saved.js';
import { EXAMPLES, blank, initial, level, linkText, partPins, presets, wires } from './sim.js';
import { $, app, cfg, change, guided, isEmpty, onDraw, onOpen } from './state.js';
import { glide, openTab, toast } from './panel.js';
import { flashPins } from './view-board.js';
import { modeName } from './view-pin.js';
import './view-try.js';

// These need no wiring, but people look for them in the same place.
const SCANS = {
  wifi: { name: 'Wi-Fi scan', about: 'Lists nearby networks and their signal strength', find: 'wireless signal strength rssi network', does: 'Prints nearby networks every 5 seconds' },
  ble: { name: 'Bluetooth scan', about: 'Lists nearby Bluetooth Low Energy devices', find: 'wireless ble devices beacon', does: 'Prints nearby devices every 10 seconds. It never connects or pairs' },
  espnow: { name: 'ESP-NOW', about: 'Each press switches things on your other boards too, with no router', find: 'wireless remote radio two boards peer esp now espnow', does: 'Each press also switches the same thing on your other boards' },
  matter: { name: 'Matter', about: 'Puts what a button switches, and what your sensors read, in a smart home app', find: 'wireless smart home app apple homekit google alexa assistant wifi phone', does: 'What a button switches, and any temperature and humidity, are in your smart home app too' },
};
// Why one can't be added, if it can't. Matter has the radio to itself.
function whyNot(k) {
  const { b, s } = app, other = Object.keys(SCANS).filter(x => x !== k && s[x] && (k === 'matter' || x === 'matter'));
  return s[k] ? 'Already in your setup' : k === 'ble' && !b.c.ble ? `The ${b.chip} has no Bluetooth` : k === 'matter' && !b.c.matter ? `The ${b.chip} can’t pair with a smart home app from here` : other.length ? `Can’t run beside ${other.map(x => SCANS[x].name).join(' or ')}. Remove it to add this` : '';
}
const onPins = (s, g) => partPins(s, g).map(x => `GPIO${x}`).join(', ').replace(/, (?=[^,]*$)/, ' and ');
let adding = true;  // whether the parts list is open, once there's a setup
let own = false;  // the same in Guided, where it starts closed

const row = (open, name, text, off) => `<li>${open ? `<button class="item" ${open}>` : '<div class="item">'}<b>${name}</b><span>${text}</span>${open ? '</button>' : '</div>'}<button ${off} aria-label="Remove ${name}">Remove</button></li>`;
function drawHave() {
  const { b, pins, s } = app, parts = wires(s), empty = isEmpty(s), { SDA, SCL } = b.bus.I2C ?? {};
  const held = new Set(parts.flatMap(p => PARTS[p.k].i2c ? [String(SDA), String(SCL)] : partPins(s, p.g).map(String)));
  const named = p => PARTS[p.k].i2c ? '' : esc(cfg(p.g).label ?? '');
  const linked = g => { const t = esc(linkText(s, g)); return t && `. ${t[0].toUpperCase()}${t.slice(1)}`; };
  $('used').innerHTML = [
    ...parts.map(p => row(`data-pin="${p.g}"`, named(p) || p.name, `${named(p) ? `${p.name} on ` : ''}${PARTS[p.k].i2c ? `GPIO${SDA} and GPIO${SCL}` : `${onPins(s, p.g)}${partPins(s, p.g).map(linked).join('')}`}`, `data-drop="${p.k}" data-at="${p.g}"`)),
    ...Object.keys(s.cfg).filter(id => cfg(id).mode !== 'off' && !held.has(id)).map(id => {
      const l = level(s, id).text;
      // Guided has no settings for a pin that's set up without a part.
      if (guided()) return row(`data-fullpin="${id}"`, esc(cfg(id).label ?? '') || pins[id].name, 'Set up in Full. Open it there', `data-free="${id}"`);
      return row(`data-pin="${id}"`, esc(cfg(id).label ?? '') || pins[id].name, `${cfg(id).label ? `${pins[id].name}, ` : ''}${modeName(pins[id], cfg(id).mode)}${l && l !== 'In use' ? `, ${l.replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())}` : ''}${linked(id)}`, `data-free="${id}"`);
    }),
    ...Object.keys(SCANS).filter(k => s[k]).map(k => row(null, SCANS[k].name, SCANS[k].does, `data-scan="${k}"`)),
  ].join('');
  $('have').hidden = empty;
  $('adding').hidden = guided() ? !own : !empty && !adding;
  $('own').setAttribute('aria-expanded', own);
  $('addpart').hidden = adding || guided();
  $('addpart').setAttribute('aria-expanded', adding);
  $('asking').textContent = guided() ? 'Pick the parts' : empty ? 'What are you connecting?' : 'Add a part';
  $('extitle').textContent = empty ? 'Or start from an example' : 'Examples';
  $('justpin').hidden = !empty;
  $('orexample').hidden = !empty || guided();
  $('clear').hidden = empty;
}
function drawParts() {
  const { s } = app, words = $('find').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const match = p => { const t = `${p.name} ${p.about} ${p.find}`.toLowerCase(); return words.every(w => t.includes(w)); };
  const focus = document.activeElement?.dataset?.add;
  const parts = Object.entries(PARTS).filter(([, p]) => match(p)).map(([k, p]) => [k, p, addPart(s, k).why]);
  const scans = Object.entries(SCANS).filter(([, p]) => match(p)).map(([k, p]) => [k, p, whyNot(k)]);
  $('catalogue').innerHTML = [...parts, ...scans].map(([k, p, why]) => `<li><div class="item"><b>${p.name}</b><span>${why || p.about}</span></div><button data-add="${k}" aria-label="Add ${p.name}"${why ? ' disabled' : ''}>Add</button></li>`).join('');
  $('nofind').hidden = !!(parts.length + scans.length);
  if (focus) $('catalogue').querySelector(`[data-add="${focus}"]:enabled`)?.focus({ preventScroll: true });
}
onDraw('build', () => { drawHave(); drawParts(); });
onOpen(() => {
  const ready = presets(app.b.id);
  adding = isEmpty(app.s);
  own = false;
  $('find').value = '';
  $('presets').innerHTML = EXAMPLES.filter(k => ready[k]).map(k => `<button data-preset="${k}">${ready[k][0]}</button>`).join('');
});
$('find').addEventListener('input', drawParts);

// Shows what a change did: the list from the top, with the board in view on a phone.
function shown() { openTab('build'); if (!guided()) $('body').scrollTop = 0; }
function add(k) {
  $('find').value = '';
  adding = true;
  if (SCANS[k]) { change({ ...app.s, [k]: true }); shown(); return toast(`${SCANS[k].name} added. It needs no wiring.`, true); }
  const { s, at } = addPart(app.s, k);
  if (!s) return;
  change(s);
  shown();
  flashPins(at);
  toast(`${PARTS[k].name} added on ${PARTS[k].i2c ? 'the I2C pins' : onPins(s, at)}.`, true);
}
function load(k) {
  const had = !isEmpty(app.s), n = initial(app.b.id, k);
  adding = false;
  setOrigin(app.b.id);
  change(n);
  shown();
  flashPins(wires(n)[0]?.g ?? Object.keys(n.cfg)[0]);
  toast(had ? `${presets(app.b.id)[k][0]} loaded. It replaced your setup.` : `${presets(app.b.id)[k][0]} loaded.`, true);
}
document.addEventListener('click', e => {
  const btn = e.target.closest('button'), d = btn?.dataset;
  if (!btn) return;
  if (d.add) add(d.add);
  else if (d.preset) load(d.preset);
  else if (d.drop) { change(removePart(app.s, d.at, d.drop)); toast(`${PARTS[d.drop].name} removed.`, true); $('body').focus(); }
  else if (d.free) { const { [d.free]: _, ...rest } = app.s.cfg; change({ ...app.s, cfg: rest }); toast(`${app.pins[d.free].name} is unused again.`, true); $('body').focus(); }
  else if (d.scan) { change({ ...app.s, [d.scan]: false }); toast(`${SCANS[d.scan].name} removed.`, true); $('body').focus(); }
  else if (btn.id === 'addpart') { adding = true; drawHave(); $('asking').scrollIntoView({ block: 'start' }); if (!matchMedia('(pointer:coarse)').matches) $('find').focus({ preventScroll: true }); else $('catalogue').querySelector('button:enabled')?.focus({ preventScroll: true }); }
  else if (btn.id === 'own') { own = !own; drawHave(); if (own) $('asking').scrollIntoView({ block: 'start', behavior: glide() }); }
  else if (btn.id === 'toexamples') { $('extitle').scrollIntoView({ block: 'start', behavior: glide() }); $('presets').firstElementChild.focus({ preventScroll: true }); }
  else if (btn.id === 'clear') { adding = true; change(blank(app.b.id)); shown(); toast('Everything cleared.', true); }
});
