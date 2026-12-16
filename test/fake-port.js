// A pretend board that answers Espressif's serial protocol, so the real library runs.
export function fakePort({ vid, chipId, regs = {}, flashId, stub = true, dead = false }) {
  let out, buf = [], esc = false;
  const signals = [], ops = new Set();
  const slip = a => out.enqueue(new Uint8Array([0xc0, ...a.flatMap(x => x === 0xc0 ? [0xdb, 0xdc] : x === 0xdb ? [0xdb, 0xdd] : [x]), 0xc0]));
  const le = v => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255];
  let inStub = false, usr = 0;
  const handle = p => {
    if (dead || p.length < 8) return;
    const op = p[1], d = p.slice(8), u32 = i => (d[i] | d[i + 1] << 8 | d[i + 2] << 16 | d[i + 3] << 24) >>> 0;
    ops.add(op);
    let val = op === 0x08 && !inStub ? 0x07122012 : 0, data = [];
    if (op === 0x0a) {
      const addr = u32(0), off = addr & 0xff;
      val = regs[addr] ?? (usr && off === usr ? flashId : 0);
    }
    if (op === 0x09 && (u32(0) & 0xfff) < 0x100 && u32(4) === 0) usr = u32(0) & 0xff;
    if (op === 0x14) data = [...le(0), 0, ...Array(7).fill(0), ...le(chipId), ...le(0)];
    if (op === 0x06 && !stub) return;
    const body = [...data, ...Array(inStub ? 2 : 4).fill(0)];
    for (let i = 0; i < (op === 0x08 ? 8 : 1); i++) slip([1, op, body.length & 255, body.length >> 8, ...le(val), ...body]);
    if (op === 0x06) { inStub = true; slip([...'OHAI'].map(c => c.charCodeAt(0))); }
  };
  const port = {
    signals, ops, closed: false, readable: null, writable: null,
    getInfo: () => ({ usbVendorId: vid, usbProductId: 0x1001 }),
    setSignals: async s => { signals.push(s); },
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
