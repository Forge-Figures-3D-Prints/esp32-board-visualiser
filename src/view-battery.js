// The battery life window.
import { asleep, awake, duration, life } from './battery.js';
import { $, app, onDraw } from './state.js';

// Battery life. The two currents follow the board and setup until someone types their own.
let batteryFor = '';
function drawBattery() {
  const { b, s } = app;
  const z = asleep(b), w = !!(s.wifi || s.ble || s.espnow || s.matter), now = `${b.id} ${w}`;
  if (batteryFor !== now) {
    if (!batteryFor.startsWith(`${b.id} `)) $('ua').value = z.ua;
    $('ma').value = awake(w);
    batteryFor = now;
  }
  $('mahint').textContent = `Our rough starting point: ${awake(true)} with Wi-Fi or Bluetooth on, ${awake(false)} without. Add what your parts use.`;
  $('uahint').textContent = z.of === 'board' ? (b.id === 'esp32-devkit-v1' ? 'The whole board draws about 5 to 10 mA asleep, so this starts at 10,000.' : 'The figure its maker publishes for this board.')
    : `${z.ua} µA is only the ${b.chip} itself. We don’t have a figure for the whole board, and its regulator and power light add to it, often by a lot. Measure yours for a real answer.`;
  const v = Object.fromEntries(['mah', 'ma', 'secs', 'mins', 'ua'].map(k => [k, $(k).valueAsNumber]));
  if (!$('cell').checkValidity() || Object.values(v).some(Number.isNaN)) { $('lasts').innerHTML = '<p>Fill in every box to see an estimate.</p>'; return; }
  const r = life(v), best = z.of === 'chip' && v.ua === z.ua, share = Math.round(r.busy / r.average * 100);
  $('lasts').innerHTML = `<p class="big">${best ? 'At best, ' : 'About '}${duration(r.hours)}</p>
<p>It draws ${r.average < 1 ? `${Math.max(1, Math.round(r.average * 1000))} µA` : `${+r.average.toFixed(1)} mA`} on average: ${share}% of that while awake and ${100 - share}% while asleep.</p>
<p>${share > 50 ? 'To make it last longer, wake up less often or finish faster.' : 'To make it last longer, cut what the board draws while asleep.'} Always awake, it would last ${best ? 'about ' : ''}${duration(r.always)}.</p>
<p class="small">An estimate, not a promise. It counts on 80% of the battery being usable and 3% a month leaking away. Cold, age and a weak Wi-Fi signal all shorten it.</p>`;
}
onDraw('battery', drawBattery);
$('cell').addEventListener('input', drawBattery);
$('cell').addEventListener('submit', e => e.preventDefault());
$('openbattery').addEventListener('click', () => $('battery').showModal());
