// Everything that talks to a real board over Web Serial: detecting it, writing a
// setup to it, and the serial monitor.
import { BOARDS } from './boards.js';
import { boardLink, pathFor } from './page.js';
import { FILTERS, matches, readBoard, via } from './detect.js';
import { exampleFor, imageKey, runnerKey } from './firmware.js';
import { flashBoard } from './flash.js';
import { monitor } from './monitor.js';
import { plot } from './plot.js';
import { charts } from './charts.js';
import { hex, likely, scanReader } from './i2c.js';
import { SETUP_AT, encode, kindOf } from './setup.js';
import { matterThings, shared, warnings } from './sim.js';
import { pairing } from './matter.js';
import { $, app, cfg, go, guided } from './state.js';
import { openTab } from './panel.js';

// Detect my board
const say = (...html) => { $('finding').innerHTML = html.map(h => h.startsWith('<ul') ? h : `<p>${h}</p>`).join(''); };
let reading = false;
function openFinder() {
  $('finder').showModal();
  if (reading) return;
  $('pickport').hidden = !navigator.serial;
  $('autowrap').hidden = !navigator.serial;
  $('autodetect').checked = autoOn();
  $('pickport').textContent = 'Choose port';
  if (navigator.serial) say('Plug your board in with a USB data cable, then choose its port. Next time, this page can read it as soon as it’s plugged in.', 'This restarts the board, so its sketch will stop for a moment and anything wired to it may switch. Your sketch isn’t changed, and nothing is sent anywhere.');
  else say('This browser can’t read USB boards. Open this page in Chrome or Edge on a computer, or pick your board from the list.');
}
const links = ids => `<ul class="found">${ids.map(id => `<li>${boardLink(id)}</li>`).join('')}</ul>`;
function showResult(f) {
  const ids = matches(f), same = Object.values(BOARDS).filter(x => x.chip === f.chip).map(x => x.id);
  const found = `Found an <b>${f.chip}</b>${f.flash ? ` with ${f.flash} MB of flash` : ''}.`;
  if (ids.length === 1) {
    if ($('finder').open) go(ids[0]);
    say(found, `The <b>${BOARDS[ids[0]].name}</b> is the only board here that fits, so it’s now open. Boards don’t store their own name, so check that the labels match yours.`);
  } else if (ids.length) say(found, 'More than one board here fits. Which one looks like yours?', links(ids));
  else if (same.length) say(found, 'None of the boards here fits exactly. These use the same chip, but their pins may be in a different order.', links(same));
  else say(found, 'There’s no board with that chip here yet.');
}
async function choosePort(tell) {
  try { return await navigator.serial.requestPort({ filters: FILTERS }); } catch (e) {
    if (e.name === 'NotFoundError') tell('No port chosen.', 'If your board wasn’t listed, try another USB cable, since some only charge. Boards with a serial chip may also need its driver installed.');
    else tell('The browser blocked access to USB boards. Check this site’s permissions, then try again.');
    return null;
  }
}
const noAnswer = ['The board didn’t answer. Hold BOOT, tap reset, let go of BOOT, then choose the port again.', 'On an ESP32-CAM, connect GPIO0 to GND and press reset instead. Afterwards, disconnect GPIO0 and reset again.'];
const portBusy = 'Couldn’t open that port. Close anything else using it, such as the Arduino Serial Monitor, then try again.';
async function detect() {
  if (reading) return say('The board is being read. Try again in a moment.');
  await stopMonitor();
  const port = await choosePort(say);
  if (!port) return;
  reading = true;
  $('pickport').disabled = true;
  say('Reading the chip. This can take up to half a minute.');
  try { showResult(await readBoard(port, await import('../vendor/esptool-js/bundle.js'))); } catch (e) {
    if (e.name === 'InvalidStateError' || e.name === 'NetworkError') say(portBusy);
    else say(...noAnswer);
  }
  reading = false;
  settle();
  $('pickport').disabled = false;
  $('pickport').textContent = 'Choose another port';
}
// Auto-detect. Once a board has been picked here, Chrome tells the page when
// it's plugged in again, so it can be read without a click. Never while the
// board is in use, and not for a few seconds after this page restarted it or
// let go of it: a board with built-in USB comes back as a newly connected port
// after every restart, which would otherwise start another read.
const AUTO = 'autodetect';
function autoOn() { try { return localStorage.getItem(AUTO) !== 'off'; } catch { return true; } }
let calm = 0;
const settle = () => { calm = Date.now() + 8000; };
function plugged(...html) {
  $('plugged').hidden = !html.length;
  $('plugged').innerHTML = html.length ? `<p>${html.join(' ')}</p><button id="hideplugged">Hide</button>` : '';
}
const inline = ids => ids.map(id => id === app.b.id ? `the <b>${BOARDS[id].name}</b> (open now)` : `the <a href="${pathFor(id)}">${BOARDS[id].name}</a>`).join(', ').replace(/, ([^,]*)$/, ' or $1');
async function autoDetect(port) {
  if (!autoOn() || reading || flashing || mon || Date.now() < calm || $('finder').open || $('flasher').open) return;
  reading = true;
  plugged('A board was plugged in. Reading it…');
  try {
    const f = await readBoard(port, await import('../vendor/esptool-js/bundle.js'));
    const ids = matches(f), same = Object.values(BOARDS).filter(x => x.chip === f.chip).map(x => x.id);
    const found = `An <b>${f.chip}</b>${f.flash ? ` with ${f.flash} MB of flash` : ''} is plugged in.`;
    if (ids.length) plugged(found, `It fits ${inline(ids)}.`);
    else if (same.length) plugged(found, `No board here fits exactly. These use the same chip: ${inline(same)}.`);
    else plugged(found, 'There’s no board with that chip here yet.');
  } catch { plugged('A board was plugged in but didn’t answer. Use “Detect my board” to try again.'); }
  reading = false;
  settle();
}
if (navigator.serial) {
  navigator.serial.addEventListener('connect', e => setTimeout(() => autoDetect(e.target), 1000));
  navigator.serial.getPorts().then(ports => ports[0] && autoDetect(ports[0])).catch(() => {});
}
// Flash my board: writes the setup on show to a real board. An example has an
// image of its own sketch. Anything else goes on as data, beside firmware that runs it.
const tell = (...html) => { $('flashing').innerHTML = html.map(h => /^<(ul|div)/.test(h) ? h : `<p>${h}</p>`).join(''); };
let flashing = false, manifest = null, chosen = null, flashed = null;
export function openFlasher() {
  $('flasher').showModal();
  if (flashing) return;
  const { b } = app;
  const ex = exampleFor(app.s), fix = warnings(app.s).filter(([, , kind]) => kind === 'problem');
  chosen = { ...ex, setup: ex ? null : structuredClone(app.s), what: ex ? `the ${ex.name} example` : 'your setup', board: b.id };
  $('flashport').textContent = 'Choose port';
  $('flashbar').hidden = true;
  $('flashmon').hidden = true;
  tell(`This writes ${ex ? `the <b>${ex.name}</b> example` : 'your setup'} for the <b>${b.name}</b> to a board plugged in by USB. It needs an ${b.chip}.`,
    ...(fix.length ? [`<b>Fix ${fix.length === 1 ? 'this' : 'these'} first, ${guided() ? 'in the Wire step' : 'on the Wiring tab'}:</b> ${fix.map(f => f[1]).join(' ')}`] : []),
    ...(ex ? [] : ['It goes on with ready-built firmware that does the same as the sketch on this page, so there’s nothing to install. To change the code itself, use the Arduino IDE.']),
    `Whatever is on the board now is replaced, including any settings it saved. The pins ${ex ? 'in this example' : 'you’ve set up'} switch on as soon as it starts, so disconnect anything wired to them that could be harmed.`,
    'Plug the board in with a USB data cable, then choose its port.');
}
async function flash() {
  if (reading) return tell('The board is being read. Try again in a moment.');
  await stopMonitor();
  const ex = chosen, board = BOARDS[ex.board], port = await choosePort(tell);
  if (!port) return;
  flashed = null;
  flashing = true;
  $('flashport').disabled = true;
  tell('Getting everything ready.');
  let started = false;
  try {
    manifest ??= await fetch('/firmware/manifest.json').then(r => r.ok ? r.json() : Promise.reject(new Error('manifest')));
    // A two-port board prints on whichever port it was flashed through.
    const on = via(port.getInfo().usbVendorId) === 'direct' ? 'usb' : 'uart';
    const entry = ex.setup ? manifest.runners?.[runnerKey(ex.board, kindOf(ex.setup), on)] : manifest.images[imageKey(ex.board, ex.preset, on)];
    if (!entry) throw new Error('manifest');
    const image = new Uint8Array(await fetch(`/firmware/${entry.file}`).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('manifest'))));
    tell('Connecting to the board. Keep it plugged in until this finishes.');
    $('flashbar').value = 0;
    $('flashbar').hidden = false;
    await flashBoard(port, await import('../vendor/esptool-js/bundle.js'), {
      files: [{ data: image, address: 0 }, ...(ex.setup ? [{ data: encode(ex.setup), address: SETUP_AT }] : [])], chip: board.chip, progress: f => { started = true; $('flashbar').value = f; tell(`Writing ${ex.what}: ${Math.round(f * 100)}%. Keep the board plugged in.`); },
    });
    flashed = port;
    $('flashmon').hidden = false;
    tell(`Done. The board has restarted and is running ${ex.setup ? 'your setup' : `the <b>${ex.name}</b> example`}.`, ...(ex.setup ? ['If you change something here, flash the board again.'] : []), ...(ex.setup && shared(ex.setup).length ? ['Now do the same with your other board.'] : []), ...(ex.setup && matterThings(ex.setup).length ? [pairing] : []), 'Open the serial monitor to see what it prints.');
  } catch (e) {
    $('flashbar').hidden = true;
    if (e.name === 'WrongChip') {
      const same = Object.values(BOARDS).filter(x => x.chip === e.found).map(x => x.id);
      tell(`That board has an <b>${e.found}</b>, but ${ex.what} is for the ${board.chip}, so nothing was written.`, ...(same.length ? [ex.setup ? 'Use “Move this setup to another board”, under the board’s name, or pick your board here.' : 'Pick your board here, then flash one of its examples.', links(same)] : []));
    } else if (e.message === 'manifest') tell('Couldn’t download the firmware. Check your connection, then try again.');
    else if (started) tell('Writing stopped part-way, so the board won’t start a sketch until it’s flashed again. That doesn’t harm it.', 'Check the cable, then choose the port and try again. If the board doesn’t show up, hold BOOT while you plug it in.');
    else if (e.name === 'InvalidStateError' || e.name === 'NetworkError') tell(portBusy);
    else tell(...noAnswer);
  }
  flashing = false;
  settle();
  $('flashport').disabled = false;
  $('flashport').textContent = 'Choose another port';
}
// Serial monitor: what the board prints, at the examples' 115200 baud.
const STATES = {
  connecting: 'Connecting…',
  connected: 'Connected at 115200 baud.',
  waiting: 'The board is restarting or was unplugged. Waiting for it to come back…',
  lost: 'The board didn’t come back. Plug it in, then choose Connect.',
  busy: 'Couldn’t open the port. Close anything else using it, such as the Arduino Serial Monitor, then choose Connect.',
  stopped: 'Disconnected. The port is free for the Arduino IDE again.',
};
// Charts of the numbers in what the board prints, redrawn at most four times a second.
const numbers = plot(), drawing = charts($('charts'), x => x.unit || (cfg(x.name.match(/^GPIO(\d+)$/)?.[1]).mode === 'analog' ? 'mV' : ''));
let chartTimer = 0;
const drawCharts = () => { chartTimer ||= setTimeout(() => { chartTimer = 0; drawing.draw($('moncharts').getAttribute('aria-pressed') === 'true' ? numbers.shown() : []); }, 250); };
// What the addresses in an I2C scan probably are.
const scanned = scanReader();
let onBus = '';
function showI2C(found) {
  if (onBus === found.join()) return;
  onBus = found.join();
  $('i2c').hidden = !found.length;
  $('i2c').innerHTML = `<p><b>On the I2C bus.</b> Parts share addresses, so these are likely matches, not certain ones.</p><ul>${found.map(a => `<li><b>${hex(a)}</b> ${likely(a) ? `Probably ${likely(a)}.` : 'Not one of the common parts. Check the maker’s page for yours.'}</li>`).join('')}</ul>`;
}
const KEEP = 100000;
let mon = null, run = 0, quiet;
const live = s => ['connecting', 'connected', 'waiting'].includes(s);
function monState(s) {
  $('monstate').textContent = STATES[s];
  $('monconnect').hidden = live(s);
  $('monstop').hidden = !live(s);
  clearTimeout(quiet);
  if (s === 'connected') quiet = setTimeout(() => { $('monhint').hidden = false; }, 4000);
  if (!live(s)) mon = null;
  // A dot on the tab while it's connected, since it keeps running behind the other tabs.
  $('tab-monitor').innerHTML = `Monitor${live(s) ? ' <span class="dot"></span><span class="sr">, connected</span>' : ''}`;
}
function monSay(t) {
  const out = $('monout');
  clearTimeout(quiet);
  $('monhint').hidden = true;
  for (const line of numbers.add(t)) { const found = scanned(line); if (found) showI2C(found); }
  drawCharts();
  out.append(t);
  if (out.textContent.length > KEEP) out.textContent = out.textContent.slice(-KEEP / 2);
  if ($('monscroll').getAttribute('aria-pressed') === 'true') out.scrollTop = out.scrollHeight;
}
// The tab is only there in browsers that can reach a board.
$('tab-monitor').hidden = !navigator.serial;
async function stopMonitor() {
  const m = mon;
  if (!m) return;
  run++;
  mon = null;
  await m.stop();
  settle();
  monState('stopped');
}
async function startMonitor(port) {
  await stopMonitor();
  openTab('monitor');
  $('prints').hidden = false;
  if (guided()) $('prints').scrollIntoView({ block: 'nearest' });
  const id = ++run;
  $('monhint').hidden = true;
  mon = monitor(port, { say: t => id === run && monSay(t), state: s => id === run && monState(s) });
}
async function connectMonitor() {
  if (mon) return;
  if (flashing || reading) { $('monstate').textContent = 'The board is busy. Try again once it has finished.'; return; }
  const port = await choosePort((...t) => { $('monstate').textContent = t.join(' '); });
  if (port) startMonitor(port);
}

$('autodetect').addEventListener('change', e => { try { localStorage.setItem(AUTO, e.target.checked ? 'on' : 'off'); } catch { /* storage is optional */ } });
const flip = btn => btn.setAttribute('aria-pressed', btn.getAttribute('aria-pressed') !== 'true');
document.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if ('detect' in btn.dataset) { $('picker').close(); openFinder(); }
  else if (btn.id === 'pickport') detect();
  else if (btn.id === 'hideplugged') plugged();
  else if (btn.id === 'flashport') flash();
  else if (btn.id === 'flashmon') { $('flasher').close(); if (flashed) startMonitor(flashed); }
  else if (btn.id === 'monconnect') connectMonitor();
  else if (btn.id === 'monstop') stopMonitor();
  else if (btn.id === 'monclear') { $('monout').textContent = ''; numbers.clear(); drawCharts(); showI2C([]); }
  else if (btn.id === 'moncharts') { flip(btn); drawCharts(); }
  else if (btn.id === 'monscroll') flip(btn);
});
