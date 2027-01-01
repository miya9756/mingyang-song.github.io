/* node tools/repeater_split_test.mjs : the splitter's arithmetic, with stand-ins for the models. No GPU, no weights. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { separateSix, splitSix, drumHits, STEMS, CHUNK, BINS, FRAMES } from '../misc/repeater/split6.js';
import { inside } from './repeater_local.mjs';
const SR = 44100, N = 2 * BINS * FRAMES, MIX = [.3, .2, .05, .25, .15, .05];      // what share of the mix the stand-in gives each part, in STEMS order
const share = async (re, im) => [re, im].map(x => { const o = new Float32Array(6 * N); MIX.forEach((g, k) => { for (let i = 0; i < N; i++) o[k * N + i] = x[i] * g; }); return o; });
const song = sec => { const n = Math.round(sec * SR), L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = .3 * Math.sin(i * .031) + .2 * Math.sin(i * .41) * Math.sin(i * 1e-4); R[i] = .25 * Math.sin(i * .027 + 1) + .05 * ((i * 7919 % 1000) / 500 - 1); } return [L, R]; };
const worst = (a, b, g = 1) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i] * g)); return m; };
const quiet = { notes: async () => [], tags: async () => [], voice: async () => [], drums: async x => drumHits(x) };

for (const sec of [.5, 3.9, 4, 9.3]) test(`parts keep their level from the first sample to the last, ${sec} s`, async () => {
  const [L, R] = song(sec), S = await separateSix(L, R, share);
  STEMS.forEach((k, j) => { assert.equal(S[k][0].length, L.length); assert.ok(worst(S[k][0], L, MIX[j]) < 2e-3, `${k} left ${worst(S[k][0], L, MIX[j])}`); assert.ok(worst(S[k][1], R, MIX[j]) < 2e-3, `${k} right`); });
});
test('the six parts add up to the song even when the model loses something', async () => {
  const [L, R] = song(7), lossy = async (a, b) => (await share(a, b)).map(x => x.map(v => v * .8)), S = await separateSix(L, R, lossy), sum = new Float32Array(L.length);
  for (const k of STEMS) for (let i = 0; i < sum.length; i++) sum[i] += S[k][0][i]; assert.ok(worst(sum, L) < 1e-5);
});
test('silent stretches never reach the model', async () => {
  const [L, R] = song(12); L.fill(0, 0, 5 * SR); R.fill(0, 0, 5 * SR); let calls = 0; await separateSix(L, R, (a, b) => { calls++; return share(a, b); }); const all = Math.ceil((12 * SR - CHUNK * .25) / (CHUNK * .75)); assert.ok(calls < all, `${calls} of ${all}`);
});
test('bad numbers from the GPU are an error, not noise', async () => {
  const [L, R] = song(5); await assert.rejects(separateSix(L, R, async (a, b) => (await share(a, b)).map(x => x.fill(NaN))), /bad numbers/);
});
test('a silent file is refused in words', async () => { await assert.rejects(splitSix(new Float32Array(SR * 8), new Float32Array(SR * 8), { run: share, ...quiet }), /silent/); });
test('a song without notes still comes back whole', async () => {
  const [L, R] = song(8), o = await splitSix(L, R, { run: share, ...quiet }); assert.deepEqual(Object.keys(o.stems).sort(), [...STEMS].sort()); assert.ok(Array.isArray(o.notes)); assert.ok(o.bpm > 0);
});
test('notes of a part that is not really there are dropped', async () => {
  const [L, R] = song(12), faint = async (re, im) => [re, im].map(x => { const o = new Float32Array(6 * N); for (let i = 0; i < N; i++) { o[0 * N + i] = x[i] * .5; o[4 * N + i] = x[i] * .497; o[5 * N + i] = x[i] * .002; } return o; });
  const o = await splitSix(L, R, { run: faint, ...quiet, notes: async () => [[1, 1.5, 60, .8], [3, 3.5, 64, .8]] }); assert.ok(o.notes.some(n => n.inst === 'guitar')); assert.ok(!o.notes.some(n => n.inst === 'piano'));
});
test('the published page keeps the splitter off', () => { assert.match(readFileSync(new URL('../misc/repeater/index.html', import.meta.url), 'utf8'), /window\.REPEATER=\{split:false\}/); });
test('the server stays inside its folders', () => { const b = process.platform === 'win32' ? 'E:\\a\\models' : '/a/models'; assert.ok(inside(b, 'x.onnx')); for (const p of ['../x', '..\\x', 'a/../../x', '../models2/x']) if (process.platform === 'win32' || !p.includes('\\')) assert.equal(inside(b, p), null, p); });
