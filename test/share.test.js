import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, DEFAULT } from '../src/boards.js';
import { initial, presets, restore, sketch } from '../src/sim.js';
import { toHash, fromHash } from '../src/share.js';
import { cardHtml } from '../src/card.js';

test('every example survives being sent as a link', () => {
  for (const id of Object.keys(BOARDS)) for (const k of Object.keys(presets(id))) {
    const s = initial(id, k), back = fromHash(toHash(s), id);
    assert.deepEqual(back, s, `${id} ${k}`);
    assert.match(toHash(s), /^#[\w=.&%-]*$/, 'safe to paste into a chat');
  }
});
test('names travel with the link, whatever is in them', () => {
  for (const label of ['Door sensor', 'a.b_c&d=e#f', '100% naïve 🚪', '<img src=x>']) {
    const s = restore({ cfg: { 3: { mode: 'output', value: 1, label } } });
    assert.equal(s.cfg[3].label, label);
    assert.deepEqual(fromHash(toHash(s), DEFAULT).cfg, s.cfg);
  }
  assert.equal(restore({ cfg: { 3: { mode: 'output', value: 1, label: 'x'.repeat(99) } } }).cfg[3].label.length, 24);
  assert.equal(restore({ cfg: { 3: { mode: 'output', value: 1, label: {} } } }).cfg[3].label, undefined);
});
test('a name never changes the sketch, so a named example can still be flashed', () => {
  const s = initial(DEFAULT, 'blink'), g = Object.keys(s.cfg)[0];
  assert.equal(sketch({ ...s, cfg: { [g]: { ...s.cfg[g], label: 'Lamp' } } }), sketch(s));
});
test('a damaged or hostile link gives only what the simulator understands', () => {
  assert.equal(fromHash('', DEFAULT), null);
  assert.equal(fromHash('#xiao-esp32c3', DEFAULT), null);
  assert.deepEqual(fromHash('#pins=', DEFAULT).cfg, {});
  assert.deepEqual(fromHash('#pins=__proto__.output.1_99.output.1_5.analog.100_3.constructor_3.pwm.900.7.n%E0%A4%A', DEFAULT).cfg, { 3: { mode: 'pwm', duty: 50, freq: 5000 } });
});
test('the pinout card labels every header pin and escapes names', () => {
  for (const [id, b] of Object.entries(BOARDS)) {
    const s = initial(id), g = Object.keys(s.cfg)[0];
    s.cfg[g].label = '<b>Fan</b>';
    const html = cardHtml(b, s, { use: () => 'Output', url: 'x', notes: [] });
    assert.equal(html.match(/class="n"/g).length, b.left.length * 2, id);
    assert.ok(html.includes('&lt;b&gt;Fan') && !html.includes('<b>Fan'), id);
    assert.doesNotMatch(html, /undefined|NaN/, id);
  }
});
