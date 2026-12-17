// Shows what a connected board prints over USB, at the 115200 baud the
// examples use. A board with built-in USB drops off the bus and comes back
// as a new port whenever it restarts, so this waits for it and carries on.
export const BAUD = 115200;
const wait = ms => new Promise(r => setTimeout(r, ms));

// Keeps the board running: on most boards, and in Chrome by default, an open
// port can hold reset (RTS) or the boot pin (DTR) down.
const release = port => port.setSignals({ dataTerminalReady: false, requestToSend: false }).catch(() => {});

// say(text) gets the board's output; state(name) gets 'connecting', 'connected',
// 'waiting' (restarting or unplugged), 'lost' (didn't come back), 'busy' (another
// program has the port) or 'stopped'.
export function monitor(first, { serial = navigator.serial, say, state, patience = 15000 }) {
  const { usbVendorId, usbProductId } = first.getInfo();
  const same = p => { const i = p.getInfo(); return i.usbVendorId === usbVendorId && i.usbProductId === usbProductId; };
  let port = first, reader = null, stopped = false, wake = () => {};
  const onConnect = e => { if (same(e.target)) wake(); };
  serial.addEventListener?.('connect', onConnect);

  // The board's port, once it's back: the same one, or a new one with the same USB IDs.
  async function comeBack() {
    const until = Date.now() + patience;
    while (!stopped && Date.now() < until) {
      const ports = (await serial.getPorts().catch(() => [])).filter(same);
      const next = ports.find(p => p !== port) ?? ports.find(p => p === port);
      if (next) return next;
      await Promise.race([new Promise(r => { wake = r; }), wait(500)]);
    }
    return null;
  }

  async function run() {
    state('connecting');
    let tries = 0;
    while (!stopped) {
      try { await port.open({ baudRate: BAUD }); } catch {
        // Gone, or not back yet after a restart.
        if (stopped) break;
        state('waiting');
        if (++tries > 1) await wait(500);
        const next = await comeBack();
        if (!next) { state('lost'); break; }
        // Still there but it won't open, so something else is using it.
        if (next === port && tries >= 6) { state('busy'); break; }
        port = next;
        continue;
      }
      tries = 0;
      await release(port);
      state('connected');
      const text = new TextDecoder();
      try {
        reader = port.readable.getReader();
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value?.length) say(text.decode(value, { stream: true }));
        }
      } catch { /* unplugged or restarted */ } finally {
        try { reader?.releaseLock(); } catch { /* already released */ }
        reader = null;
      }
      await port.close().catch(() => {});
      if (!stopped) state('waiting');
    }
    serial.removeEventListener?.('connect', onConnect);
    if (stopped) state('stopped');
  }
  const done = run();
  return {
    get port() { return port; },
    done,
    async stop() { stopped = true; wake(); await reader?.cancel().catch(() => {}); await done; },
  };
}
