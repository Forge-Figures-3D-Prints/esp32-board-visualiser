import test from 'node:test';
import assert from 'node:assert/strict';
import { monitor, BAUD } from '../src/monitor.js';

// A port that prints text, and can be unplugged or refuse to open.
function textPort({ vid = 0x303a, pid = 0x1001, fail = false } = {}) {
  let out;
  const port = {
    signals: [], bauds: [], fail, readable: null,
    getInfo: () => ({ usbVendorId: vid, usbProductId: pid }),
    open: async ({ baudRate }) => {
      if (port.fail) throw new DOMException('Failed to open serial port.', 'NetworkError');
      port.bauds.push(baudRate);
      port.readable = new ReadableStream({ start: c => { out = c; } });
    },
    setSignals: async s => { port.signals.push(s); },
    close: async () => { port.readable = null; },
    print: t => out.enqueue(new TextEncoder().encode(t)),
    unplug: () => { port.fail = true; out.error(new DOMException('The device has been lost.', 'NetworkError')); },
  };
  return port;
}
function fakeSerial(...ports) {
  const listeners = [];
  return {
    ports,
    getPorts: async () => ports,
    addEventListener: (_, fn) => listeners.push(fn),
    removeEventListener: () => {},
    plug(p) { ports.push(p); listeners.forEach(fn => fn({ target: p })); },
    unplug(p) { ports.splice(ports.indexOf(p), 1); p.unplug(); },
  };
}
const until = async (test, ms = 3000) => { const end = Date.now() + ms; while (!test()) { if (Date.now() > end) throw new Error('timed out'); await new Promise(r => setTimeout(r, 10)); } };
const watch = (port, serial, patience) => {
  const log = { text: '', states: [] };
  log.m = monitor(port, { serial, patience, say: t => { log.text += t; }, state: s => log.states.push(s) });
  return log;
};

test('shows what the board prints, without holding it in reset', async () => {
  const port = textPort(), serial = fakeSerial(port), log = watch(port, serial);
  await until(() => log.states.includes('connected'));
  port.print('Running: GPIO8 ');
  port.print('blinking\n');
  await until(() => log.text === 'Running: GPIO8 blinking\n');
  assert.deepEqual(port.bauds, [BAUD]);
  assert.deepEqual(port.signals[0], { dataTerminalReady: false, requestToSend: false });
  await log.m.stop();
  assert.equal(log.states.at(-1), 'stopped');
  assert.equal(port.readable, null, 'port is closed and free for other programs');
});

test('follows a board with built-in USB through a restart', async () => {
  const before = textPort(), serial = fakeSerial(before), log = watch(before, serial);
  await until(() => log.states.includes('connected'));
  serial.unplug(before);
  await until(() => log.states.includes('waiting'));
  const after = textPort();
  setTimeout(() => serial.plug(after), 50);
  await until(() => log.states.filter(s => s === 'connected').length === 2);
  after.print('back\n');
  await until(() => log.text === 'back\n');
  assert.equal(log.m.port, after);
  await log.m.stop();
});

test('gives up on a board that doesn’t come back', async () => {
  const port = textPort(), serial = fakeSerial(port), log = watch(port, serial, 300);
  await until(() => log.states.includes('connected'));
  serial.unplug(port);
  await log.m.done;
  assert.equal(log.states.at(-1), 'lost');
});

test('says so when another program has the port', async () => {
  const port = textPort({ fail: true }), log = watch(port, fakeSerial(port));
  await log.m.done;
  assert.equal(log.states.at(-1), 'busy');
});
