// Setups people saved under a name: the list in this browser, and the file for one of them.
// Nothing here touches the page. Storage can be full or blocked, so anything that
// writes returns false when it couldn't.
import { BOARDS } from './boards.js';
import { PARTS } from './parts.js';
import { PROJECTS, card, project } from './projects.js';
import { isEmpty, pack, restore, wires } from './sim.js';
import { toHash } from './share.js';

// src/theme.js takes any key that starts with ff-visualiser- for a board's own setup, so this mustn't.
const KEY = 'ff-saved-setups', FROM = 'ff-saved-from-';
const FORMAT = 'esp32-visualiser-setup', VERSION = 1;
export const NAME = 40;
const clean = t => typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME).trim() : '';
const same = t => clean(t).toLowerCase();

const readable = x => !!x && typeof x.id === 'string' && !!clean(x.name) && typeof x.board === 'string' && Object.hasOwn(BOARDS, x.board) && !!x.setup && typeof x.setup === 'object';
// Newest first. Each is { id, name, board, at, setup }, where at is when it was last saved.
export function all() {
  try { const x = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(x) ? x.filter(readable) : []; } catch { return []; }
}
function write(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } }
const find = id => all().find(x => x.id === id);

const make = (id, name, s) => ({ id, name: clean(name), board: s.board, at: new Date().toISOString(), setup: structuredClone(pack(s)) });
export function add(name, s) {
  const x = make(`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, name, s);
  return write([x, ...all()]) && x;
}
// Saves over one, which moves it to the top.
export function replace(id, s) {
  const was = find(id);
  if (!was) return false;
  const x = make(id, was.name, s);
  return write([x, ...all().filter(y => y.id !== id)]) && x;
}
export const rename = (id, name) => !!clean(name) && write(all().map(x => x.id === id ? { ...x, name: clean(name) } : x));
// Gives back what putBack() needs to undo it.
export function remove(id) {
  const list = all(), i = list.findIndex(x => x.id === id);
  return i >= 0 && write(list.filter(x => x.id !== id)) && { x: list[i], i };
}
export const putBack = ({ x, i }) => write(all().toSpliced(i, 0, x));

// The saved setup that has this name already, other than the one with id.
export const taken = (name, id) => all().find(x => x.id !== id && same(x.name) === same(name));
export function unique(name) {
  let t = clean(name);
  for (let n = 2; taken(t); n++) { const end = ` (${n})`; t = clean(name).slice(0, NAME - end.length).trim() + end; }
  return t;
}

const print = (setup, board) => toHash(restore(setup, board));
export const isSaved = s => { const is = print(pack(s), s.board); return all().some(x => x.board === s.board && print(x.setup, x.board) === is); };

// A name for a setup that has none: the project it is, or what's in it.
export function suggest(s) {
  const is = print(pack(s), s.board);
  for (const k of Object.keys(PROJECTS)) { const p = project(s.board, k).s; if (p && print(pack(p), s.board) === is) return card(s.board, k).name; }
  const parts = [...new Set(wires(s).map(p => PARTS[p.k].name))], radio = [s.wifi && 'Wi-Fi scan', s.ble && 'Bluetooth scan', s.espnow && 'ESP-NOW', s.matter && 'Matter'].filter(Boolean);
  const [a, b] = [...parts, ...radio];
  const both = `${a} and ${b}`;
  return clean(a ? b && both.length <= NAME ? both : a : `${BOARDS[s.board].name} setup`);
}

// Which saved setup the one on a board came from, so saving it again suggests the same name.
export function origin(board) { try { return find(localStorage.getItem(FROM + board)); } catch { return undefined; } }
export function setOrigin(board, id) {
  try { if (id) localStorage.setItem(FROM + board, id); else localStorage.removeItem(FROM + board); } catch { /* storage is optional */ }
}

export const toFile = x => `${JSON.stringify({ format: FORMAT, version: VERSION, name: x.name, board: x.board, setup: x.setup }, null, 2)}\n`;
export const fileName = name => `${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'esp32-setup'}.json`;
// The setup in a file: { name, s }, or { why } if there isn't one. Anyone can write a file,
// so restore() drops what the simulator doesn't understand.
export function fromFile(text) {
  let x = null;
  try { x = JSON.parse(text); } catch { /* not a setup */ }
  if (x?.format !== FORMAT || !x.setup || typeof x.setup !== 'object') return { why: 'That file isn’t a setup from this page.' };
  if (x.version > VERSION) return { why: 'That file comes from a newer version of this page. Reload the page and try again.' };
  if (typeof x.board !== 'string' || !Object.hasOwn(BOARDS, x.board)) return { why: 'That setup is for a board this page doesn’t have.' };
  const s = restore(x.setup, x.board);
  return isEmpty(s) ? { why: 'There’s nothing set up in that file.' } : { name: clean(x.name) || suggest(s), s };
}
