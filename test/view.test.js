import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const code = readFileSync(new URL('../src/theme.js', import.meta.url), 'utf8');
// Runs the file as the page does and says which view it set.
function opens(saved = {}, hash = '', broken = false) {
  const keys = Object.keys(saved), dataset = {};
  const localStorage = broken ? new Proxy({}, { get() { throw new Error('blocked'); } }) : { length: keys.length, key: i => keys[i], getItem: k => saved[k] ?? null };
  const page = vm.createContext({ localStorage, location: { hash }, document: { documentElement: { dataset } } });
  vm.runInContext(code, page);
  assert.equal(vm.runInContext('whichView()', page), dataset.view);
  return dataset.view;
}
const setup = JSON.stringify({ cfg: { 8: { mode: 'output', value: 1 } }, wifi: false, ble: false });
const empty = JSON.stringify({ cfg: { 8: { mode: 'off' } }, wifi: false, ble: false });

test('a first visit opens Guided', () => {
  assert.equal(opens(), 'guided');
  assert.equal(opens({ theme: 'dark', autodetect: 'off', 'ff-wired-xiao-esp32c3': '["x"]' }), 'guided');
});
test('a link opens Full, whatever was used last', () => {
  assert.equal(opens({}, '#pins=8.output.1'), 'full');
  assert.equal(opens({ view: 'guided' }, '#pins=8.output.1'), 'full');
});
test('the last view used wins over a saved setup', () => {
  assert.equal(opens({ view: 'guided', 'c3-supermini-v1': setup }), 'guided');
  assert.equal(opens({ view: 'full' }), 'full');
});
test('someone with a setup on any board gets Full, and an emptied one doesn’t count', () => {
  assert.equal(opens({ 'c3-supermini-v1': setup }), 'full');
  assert.equal(opens({ theme: 'dark', 'ff-visualiser-xiao-esp32c3': setup }), 'full');
  assert.equal(opens({ 'ff-visualiser-esp32-cam': '{"cfg":{},"wifi":true}' }), 'full');
  assert.equal(opens({ 'c3-supermini-v1': empty }), 'guided');
});
test('damaged or blocked storage doesn’t stop the page', () => {
  assert.equal(opens({ 'c3-supermini-v1': '{oops', view: 'sideways' }), 'guided');
  assert.equal(opens({ 'c3-supermini-v1': 'null' }), 'guided');
  assert.equal(opens({ 'c3-supermini-v1': '{oops', 'ff-visualiser-esp32-cam': setup }), 'full');
  assert.equal(opens({}, '', true), 'guided');
  assert.equal(opens({}, '#pins=8.output.1', true), 'full');
});
