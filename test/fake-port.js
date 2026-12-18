// A pretend board that answers Espressif's serial protocol, so the real library runs.
export function fakePort({ vid, pid = 0x1001, chipId, regs = {}, flashId, stub = true, dead = false }) {
  let out, buf = [], esc = false;
  const signals = [], ops = new Set(), writes = [], log = [], flashed = [];
  const slip = a => out.enqueue(new Uint8Array([0xc0, ...a.flatMap(x => x === 0xc0 ? [0xdb, 0xdc] : x === 0xdb ? [0xdb, 0xdd] : [x]), 0xc0]));
  const le = v => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255];
  let inStub = false, usr = 0;
  const handle = p => {
    if (dead || p.length < 8) return;
    const op = p[1], d = p.slice(8), u32 = i => (d[i] | d[i + 1] << 8 | d[i + 2] << 16 | d[i + 3] << 24) >>> 0;
    ops.add(op);
    log.push(op);
    let val = op === 0x08 && !inStub ? 0x07122012 : 0, data = [];
    if (op === 0x0a) {
      const addr = u32(0), off = addr & 0xff;
      val = regs[addr] ?? (usr && off === usr ? flashId : 0);
    }
    if (op === 0x09) writes.push([u32(0), u32(4)]);
    // Compressed writes: where each starts, then its data.
    if (op === 0x10) flashed.push({ address: u32(12), data: [] });
    if (op === 0x11) flashed.at(-1).data.push(...d.slice(16, 16 + u32(0)));
    if (op === 0x09 && (u32(0) & 0xfff) < 0x100 && u32(4) === 0) usr = u32(0) & 0xff;
    if (op === 0x14) data = [...le(0), 0, ...Array(7).fill(0), ...le(chipId), ...le(0)];
    if (op === 0x06 && !stub) return;
    // Without a chip ID it acts like an ESP32 or S2, whose ROM doesn't answer security info.
    const failed = op === 0x14 && chipId === undefined;
    const body = failed ? [1, 5, 0, 0] : [...data, ...Array(inStub ? 2 : 4).fill(0)];
    for (let i = 0; i < (op === 0x08 ? 8 : 1); i++) slip([1, op, body.length & 255, body.length >> 8, ...le(val), ...body]);
    if (op === 0x06) { inStub = true; slip([...'OHAI'].map(c => c.charCodeAt(0))); }
  };
  const port = {
    signals, ops, writes, log, flashed, closed: false, readable: null, writable: null,
    getInfo: () => ({ usbVendorId: vid, usbProductId: pid }),
    setSignals: async s => { signals.push(s); log.push(s); },
    open: async () => {
      port.readable = new ReadableStream({ start: c => { out = c; } });
      port.writable = new WritableStream({ write: chunk => {
        for (const x of chunk) {
          if (x === 0xc0) { if (buf.length) handle(buf); buf = []; }
          else if (x === 0xdb) esc = true;
          else { buf.push(esc ? (x === 0xdc ? 0xc0 : 0xdb) : x); esc = false; }
        }
      } });
    },
    close: async () => { port.closed = true; },
  };
  return port;
}
