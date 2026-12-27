// Merges identical corners so that the graphics chip works on each of them once instead of up to six times.
// No Three.js in here, so that it can be tested on its own.

/** arrays: [[typed array, item size], ...] with one entry per vertex. Returns { index, keep }: keep lists the vertices left. */
export function weld(arrays, count) {
  const words = arrays.map(([a, size]) => {
      const k = (a.BYTES_PER_ELEMENT * size) / 4;
      return Number.isInteger(k) ? [new Int32Array(a.buffer, a.byteOffset, (a.byteLength / 4) | 0), k] : [a, size];
    }),
    size = 2 ** Math.ceil(Math.log2(count * 2 + 1)),
    table = new Int32Array(size).fill(-1),
    index = new Uint32Array(count),
    keep = new Uint32Array(count);
  let n = 0;
  for (let i = 0; i < count; i++) {
    let h = 17;
    for (const [w, k] of words)
      for (let j = i * k; j < i * k + k; j++) h = Math.imul(h ^ w[j], 0x9e3779b1) ^ (h >>> 15);
    h = (h ^ (h >>> 13)) & (size - 1);
    for (; ; h = (h + 1) & (size - 1)) {
      const q = table[h];
      if (q < 0) {
        table[h] = n;
        keep[n] = i;
        index[i] = n++;
        break;
      }
      let same = true;
      for (const [w, k] of words) for (let j = 0; same && j < k; j++) same = w[keep[q] * k + j] === w[i * k + j];
      if (same) {
        index[i] = q;
        break;
      }
    }
  }
  return { index, keep: keep.subarray(0, n) };
}

const STATIC = 35044; // THREE.StaticDrawUsage
/** Welds a BufferGeometry in place. Leaves alone what is written to later, such as tyre marks: it needs its full size. */
export function weldGeometry(g, BufferAttribute) {
  if (g.index) return;
  const own = Object.entries(g.attributes).filter(([, a]) => !a.isInstancedBufferAttribute);
  if (!own.length || own.some(([, a]) => a.isInterleavedBufferAttribute || (a.usage ?? STATIC) !== STATIC)) return;
  const { index, keep } = weld(
    own.map(([, a]) => [a.array, a.itemSize]),
    g.attributes.position.count,
  );
  if (keep.length > index.length * 0.9) return;
  for (const [name, a] of own) {
    const out = new a.array.constructor(keep.length * a.itemSize);
    keep.forEach((v, i) => {
      for (let j = 0; j < a.itemSize; j++) out[i * a.itemSize + j] = a.array[v * a.itemSize + j];
    });
    g.setAttribute(name, new BufferAttribute(out, a.itemSize, a.normalized));
  }
  g.setIndex(new BufferAttribute(keep.length < 65536 ? new Uint16Array(index) : index, 1));
}
