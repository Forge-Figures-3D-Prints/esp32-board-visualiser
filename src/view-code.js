// The Code tab: the sketch or ESPHome file, and getting it onto a board.
import { esphome, esphomeHowto } from './esphome.js';
import { howto } from './page.js';
import { libraries, sketch, warnings } from './sim.js';
import { $, app, guided, isEmpty, onDraw } from './state.js';
import { openFlasher } from './usb.js';

const KIND = 'codekind';
let yaml = false;
try { yaml = localStorage.getItem(KIND) === 'esphome'; } catch { /* storage is optional */ }
const code = (y = yaml) => y ? esphome(app.s) : sketch(app.s);
// Two scans at once don't fit the Arduino IDE's usual settings on some chips.
const room = () => app.s.matter ? 'Matter needs Arduino-ESP32 core 4.0 or later. In the Arduino IDE, choose Tools → Partition Scheme → Matter 4MB with spiffs, or the sketch won’t fit.' : warnings(app.s).some(([, t]) => t.includes('Partition Scheme')) ? 'In the Arduino IDE, choose Tools → Partition Scheme → Huge APP, or the sketch won’t fit.' : '';
const needs = (y = yaml) => { const l = y ? [] : libraries(app.s); return [l.length ? `The Arduino IDE needs ${l.length === 1 ? 'this library' : 'these libraries'}, from its Library Manager: ${l.join('; ')}. Say yes if it offers to install others too.` : '', y ? '' : room()].filter(Boolean).join(' '); };

onDraw('code', () => {
  document.querySelectorAll('[data-code]').forEach(x => x.setAttribute('aria-pressed', (x.dataset.code === 'esphome') === yaml));
  $('code').textContent = code();
  $('libs').hidden = !needs();
  $('libs').textContent = needs();
});
$('nomon').hidden = !!navigator.serial;

// Writes the setup straight to the board where that's possible. Otherwise, or if asked to, shows the steps.
// Guided is always for the Arduino IDE, whichever code was last looked at.
let toCopy = yaml;
export function put(byHand) {
  const y = toCopy = yaml && !guided();
  if (!byHand && !y && navigator.serial && !isEmpty(app.s)) return openFlasher();
  const b = app.b, steps = [needs(y), 'Copy the code and paste it into a new sketch in the Arduino IDE.', `Plug the board in with a USB data cable. ${howto(b.id)}`, 'Pick its port, then choose Upload.'].filter(Boolean);
  $('how').innerHTML = isEmpty(app.s) ? '<p>There’s nothing to flash yet. Add a part or set up a pin first.</p>'
    : y ? `<p>${esphomeHowto(b.id)}</p>`
      : `<ol>${steps.map(t => `<li>${t}</li>`).join('')}</ol>${navigator.serial ? '' : '<p class="note">In Chrome or Edge on a computer, this page can flash your board for you.</p>'}`;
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
    navigator.clipboard.writeText(btn.id === 'copy' ? code() : code(toCopy)).then(() => 'Copied', () => 'Copy failed').then(t => { btn.textContent = t; setTimeout(() => { btn.textContent = was; }, 1500); });
  }
});
