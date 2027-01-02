import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, DEFAULT } from '../src/boards.js';
import { blank, initial, presets, restore } from '../src/sim.js';
import { PROJECTS, card, project } from '../src/projects.js';
import { NAME, add, all, fileName, fromFile, isSaved, origin, putBack, remove, rename, replace, setOrigin, suggest, taken, toFile, unique } from '../src/saved.js';

let data, refuse;
globalThis.localStorage = {
  getItem: k => data[k] ?? null,
  setItem(k, v) { if (refuse) throw new Error('full'); data[k] = String(v); },
  removeItem(k) { delete data[k]; },
};
beforeEach(() => { data = {}; refuse = false; });
const other = Object.keys(BOARDS).find(id => id !== DEFAULT);

test('every example comes back from the list and from a file as it was saved', () => {
  for (const id of Object.keys(BOARDS)) for (const k of Object.keys(presets(id))) {
    const s = initial(id, k);
    data = {};
    const x = add('Mine', s);
    assert.deepEqual(all(), [x]);
    assert.deepEqual(restore(all()[0].setup, all()[0].board), s, `${id} ${k}`);
    const back = fromFile(toFile(x));
    assert.equal(back.name, 'Mine');
    assert.deepEqual(back.s, s, `${id} ${k}`);
  }
});
test('the newest is first, and a saved setup changes only when it’s replaced', () => {
  const s = initial(DEFAULT, 'blink'), a = add('A', s);
  add('B', initial(other, 'led'));
  assert.deepEqual(all().map(x => x.name), ['B', 'A']);
  s.cfg = {};
  assert.ok(Object.keys(all()[1].setup.cfg).length);
  assert.ok(replace(a.id, initial(other, 'blink')));
  assert.equal(all().length, 2);
  assert.deepEqual([all()[0].name, all()[0].board, all()[0].id], ['A', other, a.id]);
});
test('a name is taken whatever its case, and a free one is found beside it', () => {
  const a = add('Desk fan', initial(DEFAULT, 'led'));
  assert.equal(taken(' desk FAN ').id, a.id);
  assert.equal(taken('Desk fan', a.id), undefined, 'not by itself');
  assert.equal(unique('Desk fan'), 'Desk fan (2)');
  add('Desk fan (2)', initial(DEFAULT, 'led'));
  assert.equal(unique('desk fan'), 'desk fan (3)');
  assert.ok(unique('x'.repeat(99)).length <= NAME);
  const long = add('y'.repeat(99), initial(DEFAULT, 'led'));
  assert.equal(long.name.length, NAME);
  assert.ok(unique(long.name).length <= NAME && !taken(unique(long.name)));
});
test('renaming, deleting and putting back', () => {
  const [a, b, c] = ['A', 'B', 'C'].map(n => add(n, initial(DEFAULT, 'led')));
  assert.ok(rename(b.id, '  Lamp\n'));
  assert.equal(all()[1].name, 'Lamp');
  const gone = remove(b.id);
  assert.deepEqual(all().map(x => x.id), [c.id, a.id]);
  assert.ok(putBack(gone));
  assert.deepEqual(all().map(x => x.id), [c.id, b.id, a.id]);
});
test('full or blocked storage is reported and loses nothing', () => {
  const s = initial(DEFAULT, 'led'), a = add('A', s), was = all();
  refuse = true;
  assert.equal(add('B', s), false);
  assert.equal(replace(a.id, blank(DEFAULT)), false);
  assert.equal(rename(a.id, 'Z'), false);
  assert.equal(remove(a.id), false);
  assert.deepEqual(all(), was);
  const kept = globalThis.localStorage;
  globalThis.localStorage = new Proxy({}, { get() { throw new Error('blocked'); } });
  assert.deepEqual(all(), []);
  assert.equal(add('B', s), false);
  assert.equal(origin(DEFAULT), undefined);
  globalThis.localStorage = kept;
});
test('a damaged list keeps what can be read', () => {
  const a = add('A', initial(DEFAULT, 'led'));
  for (const bad of ['{', 'null', '3', '{}']) { data['ff-saved-setups'] = bad; assert.deepEqual(all(), []); }
  data['ff-saved-setups'] = JSON.stringify([null, 4, { ...a, board: '__proto__' }, { ...a, name: {} }, { ...a, setup: null }, a]);
  assert.deepEqual(all(), [a]);
});
test('knows whether a setup is saved, on its own board only', () => {
  const s = initial(DEFAULT, 'led');
  assert.equal(isSaved(s), false);
  add('A', s);
  assert.equal(isSaved(structuredClone(s)), true);
  assert.equal(isSaved({ ...s, wifi: true }), false);
  assert.equal(isSaved({ ...s, board: other }), false);
});
test('suggests the project, then the parts, then the board', () => {
  for (const k of Object.keys(PROJECTS)) { const { s } = project(DEFAULT, k); if (s) assert.equal(suggest(s), card(DEFAULT, k).name); }
  assert.equal(suggest({ ...blank(DEFAULT), wifi: true, ble: true }).length > 0, true);
  assert.match(suggest(restore({ cfg: { 3: { mode: 'output', value: 1 } } })), new RegExp(BOARDS[DEFAULT].name));
  for (const id of Object.keys(BOARDS)) for (const k of Object.keys(presets(id))) { const n = suggest(initial(id, k)); assert.ok(n && n.length <= NAME, n); }
});
test('remembers which saved setup a board’s came from until it’s gone', () => {
  const a = add('A', initial(DEFAULT, 'led'));
  setOrigin(DEFAULT, a.id);
  assert.equal(origin(DEFAULT).name, 'A');
  assert.equal(origin(other), undefined);
  remove(a.id);
  assert.equal(origin(DEFAULT), undefined);
});
test('a wrong or hostile file says what’s wrong and gives no setup', () => {
  const good = JSON.parse(toFile(add('A', initial(DEFAULT, 'led')))), why = x => fromFile(typeof x === 'string' ? x : JSON.stringify(x)).why;
  for (const x of ['', 'hello', 'null', '[]', '{}', { ...good, format: 'x' }, { ...good, setup: null }]) assert.match(why(x), /isn’t a setup/);
  assert.match(why({ ...good, board: '__proto__' }), /board/);
  assert.match(why({ ...good, version: 2 }), /newer/);
  assert.match(why({ ...good, setup: { cfg: { 99: { mode: 'output' }, 3: { mode: 'constructor' } } } }), /nothing/);
  const odd = fromFile(JSON.stringify({ ...good, name: 7 }));
  assert.ok(odd.s && odd.name);
});
test('file names are safe on any computer', () => {
  assert.equal(fileName('Desk fan'), 'desk-fan.json');
  assert.equal(fileName('../a:b*?'), 'a-b.json');
  assert.equal(fileName('🚪'), 'esp32-setup.json');
});
