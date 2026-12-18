// The Code tab: the sketch or ESPHome file, and getting it onto a board.
import { esphome, esphomeHowto } from './esphome.js';
import { howto } from './page.js';
import { libraries, sketch } from './sim.js';
import { $, app, isEmpty, onDraw } from './state.js';
import { openFlasher } from './usb.js';

const KIND = 'codekind';
let yaml = false;
try { yaml = localStorage.getItem(KIND) === 'esphome'; } catch { /* storage is optional */ }
const code = () => yaml ? esphome(app.s) : sketch(app.s);
const needs = () => { const l = yaml ? [] : libraries(app.s); return l.length ? `The Arduino IDE needs ${l.length === 1 ? 'this library' : 'these libraries'}, from its Library Manager: ${l.join('; ')}. Say yes if it offers to install others too.` : ''; };

onDraw('code', () => {
  document.querySelectorAll('[data-code]').forEach(x => x.setAttribute('aria-pressed', (x.dataset.code === 'esphome') === yaml));
  $('code').textContent = code();
  $('libs').hidden = !needs();
  $('libs').textContent = needs();
});
$('nomon').hidden = !!navigator.serial;

// Writes the setup straight to the board where that's possible. Otherwise, or if asked to, shows the steps.
function put(byHand) {
  if (!byHand && !yaml && navigator.serial && !isEmpty(app.s)) return openFlasher();
  const b = app.b, steps = [needs(), 'Copy the code and paste it into a new sketch in the Arduino IDE.', `Plug the board in with a USB data cable. ${howto(b.id)}`, 'Pick its port, then choose Upload.'].filter(Boolean);
  $('how').innerHTML = isEmpty(app.s) ? '<p>There’s nothing to put on it yet. Add a part or set up a pin first.</p>'
    : yaml ? `<p>${esphomeHowto(b.id)}</p>`
      : `<ol>${steps.map(t => `<li>${t}</li>`).join('')}</ol>${navigator.serial ? '' : '<p class="note">In Chrome or Edge on a computer, this page can put it on your board for you.</p>'}`;
  $('copy2').hidden = isEmpty(app.s);
  $('steps').showModal();
}
document.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.code) {
    yaml = btn.dataset.code === 'esphome';
    try { localStorage.setItem(KIND, btn.dataset.code); } catch { /* storage is optional */ }
    $('code').textContent = code(); $('libs').hidden = !needs(); $('libs').textContent = needs();
    document.querySelectorAll('[data-code]').forEach(x => x.setAttribute('aria-pressed', x === btn));
  } else if (btn.id === 'put') put();
  else if (btn.id === 'byhand') { $('flasher').close(); put(true); }
  else if (btn.id === 'copy' || btn.id === 'copy2') {
    const was = btn.id === 'copy' ? 'Copy' : 'Copy the code';
    navigator.clipboard.writeText(code()).then(() => 'Copied', () => 'Copy failed').then(t => { btn.textContent = t; setTimeout(() => { btn.textContent = was; }, 1500); });
  }
});
