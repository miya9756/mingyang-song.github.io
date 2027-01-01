/* Turns the public ONNX export of BS-RoFormer-SW into the two files the splitter loads, with Node alone.

   The export computes in full precision (its weights are stored in half, each behind a Cast) and writes attention as Einsum,
   which the WebGPU backend runs one number at a time. Both files get Transpose + MatMul instead. `half` also computes in half
   precision, except for the normalisations, where real music overflows it. See CLAUDE.md, `misc/repeater/`.

   An ONNX file is protobuf: a list of (field, wire type, value). Only the fields named here are read; the rest is copied. */
const F32 = 1, F16 = 10, FULL = new Set(['ReduceL2', 'Clip', 'Expand', 'Div']);

function fields(b, p = 0, end = b.length) {
  const out = [], int = () => { let r = 0, m = 1; for (;;) { const c = b[p++]; r += (c & 127) * m; if (c < 128) return r; m *= 128; } };      // exact up to 2^53; negative numbers are only ever copied
  while (p < end) { const at = p, t = int(), n = Math.floor(t / 8), w = t % 8; let v, body; if (w === 0) v = int(); else { const size = w === 2 ? int() : w === 5 ? 4 : w === 1 ? 8 : NaN; if (!(p + size <= end)) throw Error('not an ONNX file'); body = b.subarray(p, p += size); } out.push({ n, v, body, raw: b.subarray(at, p) }); }
  return out;
}
const utf = b => new TextDecoder().decode(b), bytes = s => new TextEncoder().encode(s);
const int = v => { const o = []; for (; v > 127; v = Math.floor(v / 128)) o.push(v % 128 + 128); o.push(v); return o; };
const size = parts => parts.reduce((a, p) => a + p.length, 0);
const num = (n, v) => [Uint8Array.from([...int(n * 8), ...int(v)])], msg = (n, parts) => [Uint8Array.from([...int(n * 8 + 2), ...int(size(parts))]), ...parts], text = (n, s) => msg(n, [bytes(s)]);
const attr = (name, type, body) => msg(5, [...text(1, name), ...body, ...num(20, type)]), node = (op, inp, out, attrs = []) => msg(1, [...inp.flatMap(s => text(1, s)), ...out.flatMap(s => text(2, s)), ...text(3, 'r/' + out[0]), ...text(4, op), ...attrs]);
const cast = (from, to, type) => node('Cast', [from], [to], attr('to', 2, num(3, type)));

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function toHalf(x) {      // nearest, ties to even; finite numbers stay finite, and small ones do not become zero
  if (x && Math.abs(x) < 1e-7) x = Math.sign(x) * 1e-7; if (Number.isFinite(x) && Math.abs(x) > 1e4) x = Math.sign(x) * 1e4;
  f32[0] = x; const u = u32[0], s = u >>> 16 & 0x8000, e = (u >>> 23 & 255) - 112, m = u & 0x7fffff; if (e >= 31) return s | 0x7c00 | (e === 143 && m ? 0x200 : 0);
  const shift = e > 0 ? 13 : 14 - e, v = e > 0 ? e << 23 | m : m | 0x800000; if (shift > 25) return s; const lo = v & (1 << shift) - 1, h = v >>> shift, mid = 1 << shift - 1; return s | h + (lo > mid || lo === mid && h & 1 ? 1 : 0);
}
function halfTensor(t, name) {
  const raw = t.find(f => f.n === 9)?.body, list = t.filter(f => f.n === 4), b = raw || Uint8Array.from(list.flatMap(f => [...f.body])), v = new DataView(b.buffer, b.byteOffset, b.length), h = new Uint8Array(b.length / 2), o = new DataView(h.buffer);
  for (let i = 0; i < h.length; i += 2) o.setUint16(i, toHalf(v.getFloat32(i * 2, true)), true);
  return [...t.filter(f => f.n === 1).map(f => f.raw), ...num(2, F16), ...text(8, name), ...msg(9, [h])];
}

/* file: the export, as bytes. Returns the new file as a list of byte chunks, most of them views into `file`. */
export function convert(file, half) {
  const model = fields(file), graph = fields(model.find(f => f.n === 7)?.body || []), type = new Map(), fixed = new Set(), tensor = new Map(), out = [], made = new Map(), plain = new Map(); let sums = 0;
  const nodes = graph.filter(f => f.n === 1).map(f => { const a = fields(f.body), names = n => a.filter(x => x.n === n).map(x => utf(x.body)); return { raw: f.raw, a, in: names(1), out: names(2), op: names(4)[0], attr: k => { const q = a.filter(x => x.n === 5).map(x => fields(x.body)).find(x => utf(x.find(y => y.n === 1).body) === k); return q; } }; });
  const inits = graph.filter(f => f.n === 5).map(f => ({ raw: f.raw, t: fields(f.body) })); for (const i of inits) { i.name = utf(i.t.find(f => f.n === 8).body); type.set(i.name, i.t.find(f => f.n === 2).v); fixed.add(i.name); tensor.set(i.name, i.t); }
  const names = n => graph.filter(f => f.n === n).map(f => utf(fields(f.body).find(x => x.n === 1).body)), ins = names(11), outs = names(12); for (const n of ins) type.set(n, F32);
  for (const q of nodes) {      // what every value is, and whether it can be worked out before any music arrives
    const val = () => fields(q.attr('value').find(x => x.n === 5).body);
    const t = q.op === 'Constant' ? val().find(x => x.n === 2).v : q.op === 'Cast' ? q.attr('to').find(x => x.n === 3).v : q.op === 'Shape' ? 7 : q.op === 'Equal' ? 9 : q.op === 'ConstantOfShape' ? (q.attr('value') ? val().find(x => x.n === 2).v : F32) : type.get(q.in[q.op === 'Where' ? 1 : 0]);
    q.fixed = q.op === 'Shape' || q.in.every(n => !n || fixed.has(n)); for (const o of q.out) { type.set(o, t); if (q.fixed) fixed.add(o); } if (q.op === 'Constant' && t === F32) tensor.set(q.out[0], val()); if (q.op === 'Cast' && t === F32 && tensor.has(q.in[0]) && type.get(q.in[0]) === F16) plain.set(q.out[0], q.in[0]);
  }
  const put = parts => { out.push(...parts); }, extra = [];
  const as = (name, t) => {      // the name under which `name` can be read as type t; converts it once
    const have = type.get(name); if (!half || have === t || have !== F32 && have !== F16) return name; const key = name + '/' + t; if (made.has(key)) return made.get(key);
    if (t === F16 && plain.has(name)) { made.set(key, plain.get(name)); return plain.get(name); }      // a weight: skip its Cast
    made.set(key, key); type.set(key, t); if (t === F16 && tensor.has(name)) extra.push(...msg(5, halfTensor(tensor.get(name), key))); else put(cast(name, key, t)); return key;
  };
  for (const q of nodes) {
    const eq = q.op === 'Einsum' && !q.fixed && utf(q.attr('equation').find(x => x.n === 4).body).replace(/ /g, '');
    if (q.op === 'Constant' || q.fixed) { put([q.raw]); continue; }
    const t = half && !FULL.has(q.op) ? F16 : F32; let inp = q.in.map(n => n && as(n, t)), op = q.op, a = q.a.filter(x => x.n === 5).map(x => x.raw);
    if (eq) { if (eq === 'bhid,bhjd->bhij') { const k = q.out[0] + '/kT'; put(node('Transpose', [inp[1]], [k], attr('perm', 7, [0, 1, 3, 2].flatMap(v => num(8, v))))); inp = [inp[0], k]; } else if (eq !== 'bhij,bhjd->bhid') throw Error(`unknown Einsum ${eq}`); op = 'MatMul'; a = []; sums++; }
    if (half && op === 'Cast' && type.get(q.out[0]) === F32) a = attr('to', 2, num(3, F16));      // the export's own casts to full precision
    if (half) for (const o of q.out) if (type.get(o) === F32) type.set(o, t);
    const res = q.out.map(o => outs.includes(o) && type.get(o) === F16 ? o + '/half' : o); put(half || eq ? node(op, inp, res, a) : [q.raw]); q.out.forEach((o, i) => { if (res[i] !== o) put(cast(res[i], o, F32)); });
  }
  if (!sums) throw Error('no attention found: this is not the export it was written for');
  // weights that nothing reads any more would only take up graphics memory
  const used = new Set(outs), last = fields(Buffer.concat(out.length ? out : [])).map(f => { const a = fields(f.body); return { f, in: a.filter(x => x.n === 1).map(x => utf(x.body)), out: a.filter(x => x.n === 2).map(x => utf(x.body)) }; }).reverse().filter(q => { const k = q.out.some(o => used.has(o)); if (k) for (const n of q.in) used.add(n); return k; }).reverse();
  const g = [...last.map(q => q.f.raw), ...graph.filter(f => f.n === 2 || f.n === 11 || f.n === 12).map(f => f.raw), ...inits.filter(i => used.has(i.name)).map(i => i.raw), ...extra];
  return [...model.filter(f => f.n !== 7 && f.n !== 14).map(f => f.raw), ...msg(7, g)];
}
