/* Repeater · the six-part crew. One file, two roles: the lead runs the big model on the GPU and the logic, five helpers
   do its arithmetic, then find notes and name instruments on the CPU. Only the local build starts it (tools/repeater_local.mjs). */
import { splitSix, pitchNotes, tagParts, drumHits, voiceNotes, half, forward, inverse, BINS, FRAMES } from './split6.js';
const HELPERS = 5, DIMS = [1, 2, BINS, FRAMES];
let ort, S = {}, base, bits = 16;      // half precision is a third faster; a card that lacks it, or gets it wrong, falls back to full
const report = { got: 0, all: 0, say() { postMessage({ load: this.all ? this.got / this.all : 0, mb: this.all / 1e6 }); } };
async function grab(file, count) {
  const r = await fetch(base + file); if (!r.ok) throw Error(`${file} is missing from the model folder`); const n = +r.headers.get('content-length'); if (!count || !n) return new Uint8Array(await r.arrayBuffer());
  report.all += n; const out = new Uint8Array(n), rd = r.body.getReader(); let o = 0, shown = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; out.set(value, o); o += value.length; report.got += value.length; if (o - shown > 8e6) { shown = o; report.say(); } } if (o !== n) throw Error(`${file} arrived incomplete`); return out;
}
async function runtime(threads) { try { ort = await import(base + 'ort.mjs'); } catch { throw Error('the model folder was not found'); } ort.env.wasm.wasmBinary = (await grab('ort.wasm')).buffer; ort.env.wasm.numThreads = self.crossOriginIsolated ? threads : 1; ort.env.logLevel = 'error'; }

/* ── helpers ── one model call at a time in each: the runtime shares state between runs */
let line = Promise.resolve(); const queue = job => { const r = line.then(job); line = r.catch(() => { }); return r; };
const small = (k, x, dims) => queue(async () => { const s = S[k], out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, dims) }); return k === 'notes' ? [out['StatefulPartitionedCall:1'].data, out['StatefulPartitionedCall:2'].data] : out[s.outputNames[0]].data; }); small.batch = 8;
async function helper(d) {
  if (d.init) { base = d.init; self.window = self; await Promise.all([import('./engine.js'), runtime(3)]); for (const k of ['notes', 'tags']) S[k] = await ort.InferenceSession.create(await grab(k + '.onnx'), { executionProviders: ['wasm'] }); return true; }
  if (d.forward) return forward(...d.forward);
  if (d.inverse) return inverse(...d.inverse);
  if (d.drums) return drumHits(d.drums);
  if (d.voice) return voiceNotes(d.voice, self.Engine.transcribe);
  if (d.notes) return pitchNotes(half(d.notes.x), small, d.notes.o, () => { });
  if (d.tags) return tagParts(d.tags.x, d.tags.list, small);
}

/* ── lead ── */
let crew;
async function hire() {
  const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) throw Error('no WebGPU graphics card'); if (!ad.features.has('shader-f16')) bits = 32;
  let id = 0; const team = Array.from({ length: HELPERS }, () => { const w = new Worker(import.meta.url, { type: 'module' }), jobs = new Map(), h = { w, load: 0, ask(m, give = []) { h.load++; return new Promise((ok, no) => { jobs.set(++id, { ok, no }); w.postMessage({ ...m, id }, give); }).finally(() => h.load--); } }; w.onmessage = ({ data: d }) => { const j = jobs.get(d.id); jobs.delete(d.id); d.fail ? j?.no(Error(d.fail)) : j?.ok(d.r); }; w.onerror = e => { e.preventDefault(); for (const j of jobs.values()) j.no(Error(e.message || 'a helper stopped')); jobs.clear(); }; return h; });
  const free = () => team.reduce((a, b) => b.load < a.load ? b : a), c = { team, lost: null };
  try {
    await Promise.all([runtime(1).then(async () => { const m = await grab(`bs6_${bits}.onnx`, true); ort.env.webgpu.powerPreference = 'high-performance'; postMessage({ warm: true }); S.six = await ort.InferenceSession.create(m, { executionProviders: ['webgpu'] }); }), ...team.map(h => h.ask({ init: base }))]);
    (await ort.env.webgpu.device)?.lost?.then(i => { c.lost = i.message || 'the graphics driver restarted'; });
  } catch (e) { for (const h of team) h.w.terminate(); throw e; }
  return Object.assign(c, {
    async run(a, b) { if (c.lost) throw Error(c.lost); const [i, j] = S.six.inputNames, x = new ort.Tensor('float32', a, DIMS), y = new ort.Tensor('float32', b, DIMS), o = await S.six.run({ [i]: x, [j]: y }), r = await Promise.all(S.six.outputNames.map(n => o[n].getData(true))); return r; },
    dsp: { forward: (l, r) => free().ask({ forward: [l, r] }, [l.buffer, r.buffer]), inverse: (a, b) => free().ask({ inverse: [a, b] }, [a.buffer, b.buffer]) },
    notes: (x, o) => free().ask({ notes: { x, o } }), drums: x => free().ask({ drums: x }), voice: x => free().ask({ voice: x }),
    async tags(x, list) { const n = Math.min(HELPERS, list.length), got = await Promise.all(Array.from({ length: n }, (_, k) => free().ask({ tags: { x, list: list.filter((_, i) => i % n === k) } }))), out = []; got.forEach((g, k) => g.forEach((v, i) => { out[i * n + k] = v; })); return out; } });
}
async function lead({ L, R, models, precision, overlap }) {
  base = models; if (precision) bits = precision; const t0 = performance.now(), c = await (crew ||= hire()), t1 = performance.now(); let last = 0;
  c.overlap = overlap; const o = await splitSix(L, R, c, (p, stage) => { const n = performance.now(); if (n - last > 120 || p === 1) { last = n; postMessage({ p, stage }); } }); o.load = (t1 - t0) / 1000; o.took = (performance.now() - t1) / 1000; o.bits = bits;
  postMessage({ result: o }, Object.values(o.stems).flat().map(x => x.buffer));
}
onmessage = ({ data: d }) => { if (d.song) lead(d.song).catch(async e => { const c = await Promise.resolve(crew).catch(() => null); c?.team.forEach(h => h.w.terminate()); crew = null; S.six?.release?.(); S = {}; report.got = report.all = 0;
    if (/bad numbers/.test(e?.message) && bits === 16) { bits = 32; return lead({ ...d.song, precision: 32 }); } throw e; }).catch(e => postMessage({ error: String(e?.message || e) }));
  else helper(d).then(r => postMessage({ id: d.id, r }, d.forward ? r.map(x => x.buffer) : d.inverse ? [r.buffer] : []), e => postMessage({ id: d.id, fail: String(e?.message || e) })); };
