// The wires someone has ticked off on the wiring list. A tick names the part, its
// signal pin and both ends of the wire, so it goes when any of those change.
export const tickKey = (part, wire) => `${part.k}@${part.g}:${wire.id}>${wire.to}`;

// Only the ticks whose wires are still in the setup, so a part that's removed and
// added again starts unticked.
export function prune(ticks, parts) {
  const now = new Set(parts.flatMap(p => [...p.pins, ...p.also ?? []].map(w => tickKey(p, w))));
  return new Set([...ticks].filter(k => now.has(k)));
}
