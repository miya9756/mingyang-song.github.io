/* Repeater · six-part song splitter. Arithmetic and logic only, no DOM: runs in a Web Worker, or in Node for the tests.
   mix → vocals, drums, bass, guitar, piano, other (BS-RoFormer on the GPU) → notes and beats.
   The published page does not use it: see `misc/repeater/` in CLAUDE.md. */
const SR = 44100, TAU = Math.PI * 2;

/* ───────── FFT: Stockham, any length made of 2, 3 and 5 ───────── */
export function makeFFT(n) {
  const fac = []; let m = n; for (const p of [4, 2, 3, 5]) while (m % p === 0) { fac.push(p); m /= p; } if (m > 1) throw Error('FFT length ' + n);
  const co = new Float64Array(n), si = new Float64Array(n); for (let i = 0; i < n; i++) { co[i] = Math.cos(TAU * i / n); si[i] = -Math.sin(TAU * i / n); }
  let br = new Float64Array(n), bi = new Float64Array(n);
  const s3 = Math.sqrt(3) / 2, c1 = Math.cos(TAU / 5), c2 = Math.cos(2 * TAU / 5), s1 = Math.sin(TAU / 5), s2 = Math.sin(2 * TAU / 5);
  return (re, im) => {                                          // in place, forward
    let xr = re, xi = im, yr = br, yi = bi, l = 1;
    for (const p of fac) {
      const s = n / (l * p), ls = l * s;
      for (let j = 0; j < l; j++) {
        const a = j * p * s, o = j * s, w1r = co[j * s], w1i = si[j * s];
        if (p === 2) for (let k = 0; k < s; k++) { const i0 = a + k, i1 = i0 + s, br_ = xr[i1] * w1r - xi[i1] * w1i, bi_ = xr[i1] * w1i + xi[i1] * w1r, q = o + k; yr[q] = xr[i0] + br_; yi[q] = xi[i0] + bi_; yr[q + ls] = xr[i0] - br_; yi[q + ls] = xi[i0] - bi_; }
        else {
          const w2r = co[2 * j * s], w2i = si[2 * j * s];
          if (p === 3) for (let k = 0; k < s; k++) { const i0 = a + k, i1 = i0 + s, i2 = i1 + s, q = o + k, b = xr[i1] * w1r - xi[i1] * w1i, c = xr[i1] * w1i + xi[i1] * w1r, d = xr[i2] * w2r - xi[i2] * w2i, e = xr[i2] * w2i + xi[i2] * w2r, tr = b + d, ti = c + e, ur = xr[i0] - .5 * tr, ui = xi[i0] - .5 * ti, vr = s3 * (c - e), vi = -s3 * (b - d); yr[q] = xr[i0] + tr; yi[q] = xi[i0] + ti; yr[q + ls] = ur + vr; yi[q + ls] = ui + vi; yr[q + 2 * ls] = ur - vr; yi[q + 2 * ls] = ui - vi; }
          else {
            const w3r = co[3 * j * s], w3i = si[3 * j * s];
            if (p === 4) for (let k = 0; k < s; k++) { const i0 = a + k, i1 = i0 + s, i2 = i1 + s, i3 = i2 + s, q = o + k, b = xr[i1] * w1r - xi[i1] * w1i, c = xr[i1] * w1i + xi[i1] * w1r, d = xr[i2] * w2r - xi[i2] * w2i, e = xr[i2] * w2i + xi[i2] * w2r, f = xr[i3] * w3r - xi[i3] * w3i, g = xr[i3] * w3i + xi[i3] * w3r, ar = xr[i0] + d, ai = xi[i0] + e, cr = xr[i0] - d, ci = xi[i0] - e, er = b + f, ei = c + g, gr = c - g, gi = f - b; yr[q] = ar + er; yi[q] = ai + ei; yr[q + ls] = cr + gr; yi[q + ls] = ci + gi; yr[q + 2 * ls] = ar - er; yi[q + 2 * ls] = ai - ei; yr[q + 3 * ls] = cr - gr; yi[q + 3 * ls] = ci - gi; }
            else { const w4r = co[4 * j * s], w4i = si[4 * j * s]; for (let k = 0; k < s; k++) { const i0 = a + k, i1 = i0 + s, i2 = i1 + s, i3 = i2 + s, i4 = i3 + s, q = o + k, b = xr[i1] * w1r - xi[i1] * w1i, c = xr[i1] * w1i + xi[i1] * w1r, d = xr[i2] * w2r - xi[i2] * w2i, e = xr[i2] * w2i + xi[i2] * w2r, f = xr[i3] * w3r - xi[i3] * w3i, g = xr[i3] * w3i + xi[i3] * w3r, h = xr[i4] * w4r - xi[i4] * w4i, z = xr[i4] * w4i + xi[i4] * w4r, ar = b + h, ai = c + z, cr = d + f, ci = e + g, er = b - h, ei = c - z, gr = d - f, gi = e - g, x0 = xr[i0], y0 = xi[i0], pr = x0 + c1 * ar + c2 * cr, pi = y0 + c1 * ai + c2 * ci, qr = x0 + c2 * ar + c1 * cr, qi = y0 + c2 * ai + c1 * ci, ur = s1 * ei + s2 * gi, ui = -(s1 * er + s2 * gr), vr = s2 * ei - s1 * gi, vi = -(s2 * er - s1 * gr); yr[q] = x0 + ar + cr; yi[q] = y0 + ai + ci; yr[q + ls] = pr + ur; yi[q + ls] = pi + ui; yr[q + 4 * ls] = pr - ur; yi[q + 4 * ls] = pi - ui; yr[q + 2 * ls] = qr + vr; yi[q + 2 * ls] = qi + vi; yr[q + 3 * ls] = qr - vr; yi[q + 3 * ls] = qi - vi; } }
          }
        }
      }
      l *= p; const tr = xr, ti = xi; xr = yr; xi = yi; yr = tr; yi = ti;
    }
    if (xr !== re) { re.set(xr); im.set(xi); }
  };
}

/* ───────── six parts from one model ─────────
   The network sees four seconds at a time as a spectrogram and answers with six. Neighbouring stretches overlap and are
   cross-faded with two ramps that add up to one. "other" is what the five named parts leave, so the six always sum to the song. */
export const STEMS = ['bass', 'drums', 'other', 'vocals', 'guitar', 'piano'], CHUNK = 176400, BINS = 1025, FRAMES = 345;      // the model's own order and sizes
const N = 2048, HOP = 512, SPEC = BINS * FRAMES, REST = 2;
let F;      // tables, made once per thread
const tables = () => F ||= (() => { const win = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(TAU * i / N)), sum = new Float64Array(CHUNK + N); for (let t = 0; t < FRAMES; t++) for (let i = 0; i < N; i++) sum[t * HOP + i] += win[i] ** 2; return { fft: makeFFT(N), re: new Float64Array(N), im: new Float64Array(N), win, sum }; })();
// one stretch of sound → the real and imaginary spectrograms of both channels. Two real signals share an FFT: left as the real part, right as the imaginary one.
export function forward(l, r) {
  const { fft, re, im, win } = tables(), a = new Float32Array(2 * SPEC), b = new Float32Array(2 * SPEC);
  for (let t = 0; t < FRAMES; t++) { const s = t * HOP - N / 2; for (let i = 0; i < N; i++) { let q = s + i; q = q < 0 ? -q : q >= CHUNK ? 2 * CHUNK - 2 - q : q; re[i] = l[q] * win[i]; im[i] = r[q] * win[i]; } fft(re, im);
    for (let k = 0; k < BINS; k++) { const j = (N - k) % N, o = k * FRAMES + t; a[o] = .5 * (re[k] + re[j]); b[o] = .5 * (im[k] - im[j]); a[SPEC + o] = .5 * (im[k] + im[j]); b[SPEC + o] = .5 * (re[j] - re[k]); } } return [a, b];
}
// and back, for the five named parts: left and right of each, one after the other
export function inverse(a, b) {
  const { fft, re, im, win, sum } = tables(), y = new Float32Array(2 * 6 * CHUNK), yL = new Float64Array(CHUNK + N), yR = new Float64Array(CHUNK + N);
  for (let j = 0; j < 6; j++) { if (j === REST) continue; yL.fill(0); yR.fill(0); const l = 2 * j * SPEC, r = l + SPEC;
    for (let t = 0; t < FRAMES; t++) { for (let k = 0; k < BINS; k++) { const o = k * FRAMES + t, p = a[l + o], q = b[l + o], u = a[r + o], v = b[r + o]; if (k && k < N / 2) { re[k] = p - v; im[k] = q + u; re[N - k] = p + v; im[N - k] = u - q; } else { re[k] = p; im[k] = u; } } fft(im, re);      // swapped parts give the inverse
      for (let i = 0, s = t * HOP; i < N; i++, s++) { yL[s] += re[i] * win[i]; yR[s] += im[i] * win[i]; } }
    for (let i = 0, o = 2 * j * CHUNK; i < CHUNK; i++) { const g = 1 / sum[i + N / 2] / N; y[o + i] = yL[i + N / 2] * g; y[o + CHUNK + i] = yR[i + N / 2] * g; } } return y;
}
export async function separateSix(L, R, run, { overlap = .25, tick = () => { }, dsp = { forward, inverse } } = {}) {
  const len = L.length, fade = Math.round(CHUNK * overlap), step = CHUNK - fade, count = Math.max(1, Math.ceil((len - fade) / step)), out = Object.fromEntries(STEMS.map((k, j) => [k, j === REST ? [L.slice(), R.slice()] : [new Float32Array(len), new Float32Array(len)]]));
  const prep = async c => { const at = c * step, l = new Float32Array(CHUNK), r = new Float32Array(CHUNK); l.set(L.subarray(at, at + CHUNK)); r.set(R.subarray(at, at + CHUNK)); let top = 0; for (let i = 0; i < CHUNK; i += 5) top = Math.max(top, Math.abs(l[i]), Math.abs(r[i])); return top < 1e-4 ? null : dsp.forward(l, r); };
  const lay = (c, y) => { const at = c * step, to = Math.min(CHUNK, len - at), xs = out.other; STEMS.forEach((name, j) => { if (j === REST) return; for (const ch of [0, 1]) { const o = (2 * j + ch) * CHUNK, d = out[name][ch], x = xs[ch]; for (let i = 0; i < to; i++) { const v = y[o + i] * (c && i < fade ? (i + .5) / fade : 1) * (c + 1 < count && i >= step ? 1 - (i - step + .5) / fade : 1); d[at + i] += v; x[at + i] -= v; } } }); };
  // the GPU never waits for arithmetic: the next stretch is prepared, and the last one turned back into sound, while it works
  const ahead = c => { const p = c < count ? prep(c) : null; p?.catch(() => { }); return p; }, tail = []; let next = ahead(0), checked = false;
  for (let c = 0; c < count; c++) { const x = await next; next = ahead(c + 1); if (x) { const y = await run(x[0], x[1]); if (!checked) { checked = true; for (const s of y) for (let i = 0; i < s.length; i += 997) if (!Number.isFinite(s[i])) throw Error('bad numbers from the GPU'); } const p = Promise.resolve(dsp.inverse(y[0], y[1])).then(z => lay(c, z)); p.catch(() => { }); tail.push(p); if (tail.length > 3) await tail.shift(); } tick(1 / count); }
  await Promise.all(tail); return out;
}

/* ───────── small helpers ───────── */
const pct = (a, p) => { const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p / 100)))]; };
const smooth = (a, w) => { const o = new Float32Array(a.length), h = w >> 1; let s = 0; const P = new Float64Array(a.length + 1); for (let i = 0; i < a.length; i++) P[i + 1] = P[i] + a[i]; for (let i = 0; i < a.length; i++) { const l = Math.max(0, i - h), r = Math.min(a.length, i + h + 1); o[i] = (P[r] - P[l]) / (r - l); } return o; };
export const mono = (a, b) => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = .5 * (a[i] + b[i]); return o; };
export const half = x => { const N = 31, h = new Float64Array(N * 2 + 1); let s = 0; for (let i = -N; i <= N; i++) { h[i + N] = (i ? Math.sin(Math.PI * i * .47) / (Math.PI * i) : .47) * (.5 + .5 * Math.cos(Math.PI * i / (N + 1))); s += h[i + N]; } const o = new Float32Array(x.length >> 1); for (let i = 0; i < o.length; i++) { let v = 0; const c = 2 * i; for (let k = -N; k <= N; k++) { const q = c + k; if (q >= 0 && q < x.length) v += x[q] * h[k + N]; } o[i] = v / s; } return o; };   // 44.1 → 22.05 kHz
function biquad(x, type, f, Q) { const w = TAU * f / SR, c = Math.cos(w), al = Math.sin(w) / 2 / Q, a0 = 1 + al, k = type === 'lp' ? (1 - c) : (1 + c), b0 = k / 2 / a0, b1 = (type === 'lp' ? k : -k) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0; let u = 0, v = 0; for (let i = 0; i < x.length; i++) { const q = x[i], y = b0 * q + u; u = b1 * q - a1 * y + v; v = b0 * q - a2 * y; x[i] = y; } }
function bandEnv(sig, lo, hi, hop = 220) { const x = Float64Array.from(sig); for (let pass = 0; pass < 2; pass++) { for (const Q of [.5412, 1.3066]) { biquad(x, 'hp', lo, Q); if (hi < SR / 2.2) biquad(x, 'lp', hi, Q); } x.reverse(); } const K = Math.floor(x.length / hop), e = new Float32Array(K); for (let k = 0; k < K; k++) { let s = 0; for (let i = k * hop; i < (k + 1) * hop; i++) s += x[i] ** 2; e[k] = s / hop; } const o = new Float32Array(K); for (let k = 0; k < K; k++) o[k] = Math.log10(1e-7 + (e[k] + e[Math.max(0, k - 1)]) / 2); return o; }
const flux = e => { const o = new Float32Array(e.length); for (let i = 4; i < e.length; i++) o[i] = Math.max(0, e[i] - Math.min(e[i - 2], e[i - 3])); return o; };
const HT = 220 / SR;
const level = x => { const h = 882, o = new Float32Array(Math.ceil(x.length / h)); for (let b = 0; b < o.length; b++) { let s = 0; const e = Math.min(x.length, (b + 1) * h); for (let i = b * h; i < e; i++) s += x[i] * x[i]; o[b] = 10 * Math.log10(s / h + 1e-12); } return o; };      // dB every 20 ms

/* ───────── drums ───────── */
export function drumHits(d) {
  const E = { kick: bandEnv(d, 35, 95), body: bandEnv(d, 160, 330), wire: bandEnv(d, 2500, 6500), hat: bandEnv(d, 8000, 15000) }, F = {}; for (const k in E) F[k] = flux(E[k]);
  if (pct(E.kick, 97) < -5.5 && pct(E.wire, 97) < -5.5) return { hits: [], F };
  const pick = (f, thr, gap = .09) => { const w = 10, out = []; for (let i = w; i < f.length - w; i++) { if (f[i] <= thr) continue; let top = 1; for (let k = i - w; k <= i + w; k++) if (f[k] > f[i]) { top = 0; break; } if (top && !(out.length && (i - out.at(-1)) * HT < gap)) out.push(i); } return out; };
  const loud = (e, i) => { let m = -9; for (let k = i; k < Math.min(e.length, i + 6); k++) m = Math.max(m, e[k]); return m; }, mx3 = (f, i) => Math.max(f[i - 1] || 0, f[i], f[i + 1] || 0), sn = new Float32Array(F.body.length); for (let i = 0; i < sn.length; i++) sn[i] = Math.sqrt(mx3(F.body, i) * mx3(F.wire, i));
  const p97 = {}, p99 = {}; for (const k in E) { p97[k] = pct(E[k], 97); p99[k] = pct(E[k], 99); } const vel = (k, i) => Math.min(1, Math.max(.35, 1 + (loud(E[k], i) - p99[k]) * .45)), hits = [];
  for (const i of pick(F.kick, .7)) if (loud(E.kick, i) > p97.kick - 1.1) hits.push([i * HT + .012, 'kick', vel('kick', i)]);
  for (const i of pick(sn, .55)) if (loud(E.wire, i) > p97.wire - .8) hits.push([i * HT, 'snare', vel('wire', i)]);
  for (const i of pick(F.hat, .4, .08)) if (loud(E.hat, i) > p97.hat - 1.7) { const l = vel('hat', i), sus = E.hat[Math.min(E.hat.length - 1, i + Math.round(.35 / HT))] - loud(E.hat, i); hits.push([i * HT, sus > -.75 && l > .93 ? 'crash' : 'hat', l]); }
  return { hits: hits.sort((a, b) => a[0] - b[0]), F };
}

/* ───────── beats: autocorrelation tempo, then dynamic programming (Ellis 2007) ───────── */
export function findBeats(F, band, hits) {
  const n = F.kick.length, o = new Float32Array(n), G = [flux(bandEnv(band, 200, 900)), flux(bandEnv(band, 900, 3500))]; for (let i = 0; i < n; i++) o[i] = F.kick[i] + F.wire[i] + .4 * F.hat[i] + .5 * ((G[0][i] || 0) + (G[1][i] || 0));
  const s = smooth(o, 5); let m = 0, v = 0; for (const x of s) m += x / n; for (const x of s) v += (x - m) ** 2 / n; const sd = Math.sqrt(v) || 1, z = s.map(x => (x - m) / sd);
  let best = 0, bs = -1e9; for (let L = Math.round(60 / 210 / HT); L <= Math.round(60 / 60 / HT); L++) { let a = 0; for (let i = L; i < n; i++) a += z[i] * z[i - L]; const bpm = 60 / (L * HT), w = Math.exp(-.5 * (Math.log2(bpm / 125) / .9) ** 2), q = a / (n - L) * w; if (q > bs) { bs = q; best = L; } }
  const P = best, D = new Float32Array(n), B = new Int32Array(n).fill(-1), lo = Math.round(P * .6), hi = Math.round(P * 1.7), pen = new Float32Array(hi + 1); for (let t = lo; t <= hi; t++) pen[t] = -160 * Math.log(t / P) ** 2;
  for (let i = 0; i < n; i++) { let q = 0, a = -1; for (let t = lo; t <= hi && t <= i; t++) { const u = D[i - t] + pen[t]; if (u > q) { q = u; a = i - t; } } D[i] = z[i] + q; B[i] = a; }
  let e = n - 1; for (let i = Math.max(0, n - 2 * P); i < n; i++) if (D[i] > D[e]) e = i; let beats = []; for (; e >= 0; e = B[e]) beats.push(e * HT); beats.reverse(); if (beats.length < 9) return { beats: null, bpm: 120 };
  const near = t => { let l = 0, r = beats.length - 1; while (r - l > 1) { const q = l + r >> 1; beats[q] <= t ? l = q : r = q; } return t - beats[l] < beats[r] - t ? l : r; }, off = hits.filter(h => h[1] !== 'hat').map(h => h[0] - beats[near(h[0])]).filter(x => Math.abs(x) < .1).sort((a, b) => a - b); if (off.length > 20) { const q = off[off.length >> 1]; beats = beats.map(b => b + q); }
  const ph = [0, 0, 0, 0]; for (const [t, k] of hits) { const i = near(t); if (Math.abs(t - beats[i]) < .06) { if (k === 'kick') ph[i % 4] += 1; else if (k === 'snare') { ph[i % 4] -= .7; } else if (k === 'crash') ph[i % 4] += 3; } } const top = ph.indexOf(Math.max(...ph));   // the bar starts where kicks and crashes gather
  const per = beats[1] - beats[0], pad = (4 - top) % 4; for (let i = 0; i < pad; i++) beats.unshift(beats[0] - per); const d = beats.slice(1).map((b, i) => b - beats[i]).sort((a, b) => a - b); return { beats, bpm: Math.round(60 / d[d.length >> 1] * 10) / 10 };
}

/* ───────── notes: Basic Pitch posteriors → events (port of its note creation, Apache-2.0, Spotify) ───────── */
export async function pitchNotes(x22, run, { lo, hi, on, fr, ms }, tick) {
  const WIN = 43844, hop = WIN - 30 * 256, len = x22.length, NW = Math.ceil((len + 3840) / hop), note = [], onset = [], times = [], BS = run.batch || 4;
  for (let b = 0; b < NW; b += BS) { const m = Math.min(BS, NW - b), x = new Float32Array(BS * WIN); for (let q = 0; q < m; q++) { const s = (b + q) * hop - 3840; for (let i = Math.max(0, -s); i < WIN && s + i < len; i++) x[q * WIN + i] = x22[s + i]; } const [N, O] = await run('notes', x, [BS, WIN, 1]); for (let q = 0; q < m; q++) for (let f = 15; f < 157; f++) { const t = ((b + q) * hop + (f - 15) * 256) / 22050; if (t * 22050 >= len) break; const o = (q * 172 + f) * 88; note.push(N.subarray(o, o + 88)); onset.push(O.subarray(o, o + 88)); times.push(t); } tick(m / NW); }
  const T = note.length, P0 = 21, a = Math.max(0, lo - P0), z = Math.min(88, hi - P0), E = new Float32Array(T * 88), R = new Float32Array(T * 88), O = new Float32Array(T * 88); let mo = 0, md = 1e-9;
  for (let t = 0; t < T; t++) for (let p = a; p < z; p++) { E[t * 88 + p] = R[t * 88 + p] = note[t][p]; O[t * 88 + p] = onset[t][p]; mo = Math.max(mo, onset[t][p]); }
  const df = new Float32Array(T * 88); for (let t = 2; t < T; t++) for (let p = a; p < z; p++) { const i = t * 88 + p, d = Math.max(0, Math.min(E[i] - E[i - 88], E[i] - E[i - 176])); df[i] = d; md = Math.max(md, d); } for (let i = 0; i < O.length; i++) O[i] = Math.max(O[i], df[i] * mo / md);
  const minL = Math.round(ms / 1000 * 22050 / 256), ev = [], TOL = 11, clear = (i, p) => { R[i * 88 + p] = 0; if (p < 87) R[i * 88 + p + 1] = 0; if (p > 0) R[i * 88 + p - 1] = 0; }, amp = (s, e, p) => { let q = 0; for (let i = s; i < e; i++) q += E[i * 88 + p]; return q / (e - s); };
  for (let t = T - 2; t > 0; t--) for (let p = z - 1; p >= a; p--) { const i = t * 88 + p; if (O[i] < on || O[i] <= O[i - 88] || O[i] <= O[i + 88]) continue; let e = t + 1, k = 0; while (e < T - 1 && k < TOL) { k = R[e * 88 + p] < fr ? k + 1 : 0; e++; } e -= k; if (e - t <= minL) continue; for (let j = t; j < e; j++) clear(j, p); ev.push([times[t], times[e], p + P0, amp(t, e, p)]); }
  const left = []; for (let i = 0; i < R.length; i++) if (R[i] > fr) left.push(i); left.sort((x, y) => R[y] - R[x]); const R0 = left.map(i => R[i]);
  left.forEach((i, q) => { if (R[i] !== R0[q]) return; const m = i / 88 | 0, p = i % 88; R[i] = 0; let e = m + 1, k = 0; while (e < T - 1 && k < TOL) { k = R[e * 88 + p] < fr ? k + 1 : 0; clear(e, p); e++; } const end = e - 1 - k; e = m - 1; k = 0; while (e > 0 && k < TOL) { k = R[e * 88 + p] < fr ? k + 1 : 0; clear(e, p); e--; } const st = e + 1 + k; if (end - st > minL) ev.push([times[st], times[end], p + P0, amp(st, end, p)]); });
  return ev.sort((x, y) => x[0] - y[0]);
}

/* ───────── local key: 32 s windows against the twelve diatonic scales ───────── */
function keyTrack(ev, dur) { const S = 8, N = Math.ceil(dur / S) + 1, K = []; for (let w = 0; w < N; w++) { const h = new Float64Array(12), c = w * S; for (const [a, b, p, v] of ev) if (b > c - 16 && a < c + 16) h[p % 12] += Math.min(1, b - a) * v; const tot = h.reduce((x, y) => x + y, 0) || 1; let bk = 0, bv = 0; for (let k = 0; k < 12; k++) { let s = 0; for (const d of [0, 2, 4, 5, 7, 9, 11]) s += h[(k + d) % 12]; if (s > bv) { bv = s; bk = k; } } K.push([bk, bv / tot]); } return (t, p) => { const [k, f] = K[Math.min(N - 1, Math.max(0, Math.round(t / S)))]; return f < .86 || [0, 2, 4, 5, 7, 9, 11].includes((p - k + 144) % 12); }; }

/* ───────── who is playing: AudioSet tagger (CED-small) over 10 s windows ───────── */
export const TAGS = {"sing":[[27,"singing"],[28,"choir"],[32,"male singing"],[33,"female singing"],[255,"a capella"],[254,"vocal music"],[238,"opera"],[29,"yodeling"],[37,"humming"],[34,"child singing"],[35,"synthetic singing"],[30,"chant"]],"guitar":[[140,"guitar"],[141,"electric guitar"],[143,"acoustic guitar"],[144,"slide guitar"],[147,"banjo"],[149,"mandolin"],[151,"ukulele"],[146,"guitar"],[139,"guitar"],[145,"guitar"],[148,"sitar"],[150,"zither"]],"keys":[[153,"piano"],[154,"electric piano"],[152,"keyboard"],[155,"organ"],[156,"organ"],[157,"Hammond organ"],[158,"synth"],[159,"synth"],[160,"harpsichord"],[209,"accordion"]],"strings":[[189,"strings"],[190,"strings"],[191,"violin"],[193,"cello"],[194,"double bass"],[192,"strings"],[184,"orchestra"]],"winds":[[185,"brass"],[186,"french horn"],[187,"trumpet"],[188,"trombone"],[195,"woodwind"],[196,"flute"],[197,"saxophone"],[198,"clarinet"],[208,"harmonica"],[210,"bagpipes"],[211,"didgeridoo"]],"mallets":[[179,"mallets"],[180,"marimba"],[181,"glockenspiel"],[182,"vibraphone"],[183,"steelpan"],[178,"bells"],[205,"bells"],[200,"bells"]]};
export const to16k = x => { const H = 44, K = []; for (let p = 0; p < 160; p++) { const h = new Float64Array(2 * H + 1), fr = (p * 441 % 160) / 160; let s = 0; for (let i = -H; i <= H; i++) { const t = i - fr, c = .345; h[i + H] = (Math.abs(t) < 1e-9 ? c : Math.sin(Math.PI * t * c) / (Math.PI * t)) * (.5 + .5 * Math.cos(Math.PI * t / (H + 1))); s += h[i + H]; } for (let i = 0; i < h.length; i++) h[i] /= s; K.push(h); } const n = Math.floor(x.length * 160 / 441), o = new Float32Array(n); for (let i = 0; i < n; i++) { const c = Math.floor(i * 441 / 160), h = K[i % 160]; let v = 0; for (let k = -H; k <= H; k++) { const q = c + k; if (q >= 0 && q < x.length) v += x[q] * h[k + H]; } o[i] = v; } return o; };
const melBank = (() => { const m = f => 2595 * Math.log10(1 + f / 700), im = q => 700 * (10 ** (q / 2595) - 1), p = Array.from({ length: 66 }, (_, i) => im(m(8000) * i / 65)); return Array.from({ length: 64 }, (_, b) => { const r = []; for (let k = 0; k <= 256; k++) { const f = k * 31.25, w = Math.min((f - p[b]) / (p[b + 1] - p[b]), (p[b + 2] - f) / (p[b + 2] - p[b + 1])); if (w > 0) r.push([k, w]); } return r; }); })();
export async function tagWindow(x, a, n, run) {
  let pk = 1e-3, e = 0; for (let i = a; i < a + n; i++) { pk = Math.max(pk, Math.abs(x[i])); e += x[i] ** 2; } if (Math.sqrt(e / n) < .003) return null;
  const T = 1 + Math.floor(n / 160), out = new Float32Array(64 * T), fft = makeFFT(512), re = new Float64Array(512), im = new Float64Array(512); let top = -200; const g = .7 / pk, at = i => x[a + (i < 0 ? -i : i >= n ? 2 * n - 2 - i : i)] * g;
  for (let t = 0; t < T; t++) { for (let i = 0; i < 512; i++) { re[i] = at(t * 160 - 256 + i) * (.5 - .5 * Math.cos(TAU * i / 512)); im[i] = 0; } fft(re, im); for (let b = 0; b < 64; b++) { let s = 0; for (const [k, w] of melBank[b]) s += w * (re[k] ** 2 + im[k] ** 2); const d = 10 * Math.log10(Math.max(s, 1e-10)); out[b * T + t] = d; top = Math.max(top, d); } }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], top - 120); const p = await run('tags', out, [1, 64, T]), o = { names: {} }; for (const k in TAGS) { o[k] = 0; for (const [i, nm] of TAGS[k]) { o[k] = Math.max(o[k], p[i]); o.names[nm] = Math.max(o.names[nm] || 0, p[i]); } } return o;
}

export function voiceNotes(x, sing) { x = half(x); let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] /= m || 1; return sing(x, 22050, 'vocals'); }      // sing: the engine's single-voice transcriber
export async function tagParts(x, list, run) { const o = []; for (const [at, n] of list) { const q = to16k(x.subarray(Math.round(at * SR), Math.round((at + n) * SR))); o.push(await tagWindow(q, 0, q.length, run)); } return o; }

/* ───────── the whole job ─────────
   crew: run(re, im) for the big model; the rest take one part in mono at 44.1 kHz and may run anywhere: notes(x, options) →
   [[from, to, pitch, strength]], tags(x, [[from, length]] in seconds) → scores, drums(x) → hits, voice(x) → notes. */
const GATE = { strings: .1, winds: .08, mallets: .13, keys: .08 }, WIN = 10;
export async function splitSix(L, R, crew, progress = () => { }) {
  const len = L.length, dur = len / SR; let pk = 0; for (let i = 0; i < len; i += 3) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); if (pk < 1e-3) throw Error('the file is silent');
  let done = 0; progress(0, 'split'); const S = await separateSix(L, R, crew.run, { overlap: crew.overlap, dsp: crew.dsp, tick: p => progress(done += p * .84, 'split') });
  const step = p => progress(Math.min(.99, done += p), 'notes'), M = {}, E = {}; step(0); for (const k of STEMS) { M[k] = mono(...S[k]); E[k] = level(M[k]); }
  // A part counts where it is really heard. The model leaves a whisper of every instrument in every part, and the note finder would happily transcribe it.
  const loud = pct(level(mono(L, R)), 95), W = Math.max(1, Math.ceil(dur / WIN)), here = {}, floor = {}; for (const k of STEMS) { here[k] = Array.from({ length: W }, (_, w) => { const e = E[k].subarray(w * WIN * 50, (w + 1) * WIN * 50); return e.length && pct(e, 90) > loud - 32; }); floor[k] = Math.max(loud - 42, pct(E[k], 95) - 30); }
  const any = k => here[k].some(v => v), heard = (k, t) => { if (!here[k][Math.min(W - 1, t / WIN | 0)]) return false; let m = -200; for (let b = Math.max(0, t * 50 | 0), e = b + 7; b < e && b < E[k].length; b++) m = Math.max(m, E[k][b]); return m > floor[k]; };
  const find = async (k, o, part) => { const ev = any(k) ? await crew.notes(M[k], o) : []; step(part); return ev.filter(e => heard(k, e[0])); };
  const spans = (k, every) => here[k].flatMap((v, w) => v && w % every === 0 && Math.min(dur, (w + 1) * WIN) - w * WIN > 1.5 ? [w] : []), ask = async (k, every, part) => { const ws = spans(k, every), o = Array(W).fill(null); if (ws.length) { const got = await crew.tags(M[k], ws.map(w => [w * WIN, Math.min(WIN, dur - w * WIN)])); ws.forEach((w, i) => { o[w] = got[i] || null; }); } step(part); return o; };
  const [{ hits, F }, sung, evB, evG, evP, evO, tO, tG, tP, tV] = await Promise.all([crew.drums(M.drums), any('vocals') ? crew.voice(M.vocals) : [], find('bass', { lo: 27, hi: 64, on: .45, fr: .3, ms: 90 }, .02), find('guitar', { lo: 39, hi: 90, on: .5, fr: .32, ms: 90 }, .02), find('piano', { lo: 24, hi: 105, on: .45, fr: .3, ms: 80 }, .02), find('other', { lo: 39, hi: 100, on: .5, fr: .32, ms: 90 }, .02), ask('other', 1, .03), ask('guitar', 3, .01), ask('piano', 3, .01), ask('vocals', 3, .01)]);
  const band = new Float32Array(len); for (const k of ['guitar', 'piano', 'other']) for (let i = 0; i < len; i++) band[i] += M[k][i]; const { beats, bpm } = dur > 6 ? findBeats(F, band, hits) : { beats: null, bpm: 120 };
  const ok = keyTrack([...evG, ...evP, ...evO, ...evB], dur), weak = (e, d, a) => !ok(e[0], e[2]) && (e[1] - e[0] < d || e[3] < a), notes = [], put = (inst, [a, b, p, v], lift) => notes.push({ inst, t: a, d: b - a, p, v: Math.min(1, lift + v) });
  // bass: one note at a time, the stronger one wins
  { const keep = []; for (const e of evB.filter(e => e[2] >= 28 && e[2] <= 53 && e[1] - e[0] >= .07 && !weak(e, .2, .45)).sort((x, y) => y[3] * (y[1] - y[0]) ** .3 - x[3] * (x[1] - x[0]) ** .3)) if (keep.every(k => Math.min(e[1], k[1]) - Math.max(e[0], k[0]) < .35 * Math.min(e[1] - e[0], k[1] - k[0]))) keep.push([...e]); keep.sort((x, y) => x[0] - y[0]); keep.forEach((k, i) => { const n = keep[i + 1]; if (n) k[1] = Math.min(k[1], n[0] - .01); }); for (const k of keep) if (k[1] - k[0] > .05) put('bass', k, .4); }
  for (const e of evG) if (e[1] - e[0] >= .08 && !weak(e, .15, .42)) put('guitar', e, .35); for (const e of evP) if (e[1] - e[0] >= .06 && !weak(e, .12, .4)) put('piano', e, .4);
  // everything else plays on the second dial. The tagger says every ten seconds who is there; length and height decide between them. A synthesiser is bowed when it holds and struck when it does not.
  const near = (w, k) => { let v = 0, c = 0; for (const [d, g] of [[-1, .25], [0, .5], [1, .25]]) if (tO[w + d]) { v += tO[w + d][k] * g; c += g; } v = c ? v / c : 0; return v >= GATE[k] ? v : 0; }, who = Array.from({ length: W }, (_, w) => ({ strings: near(w, 'strings'), winds: near(w, 'winds'), mallets: near(w, 'mallets'), keys: near(w, 'keys') })), rest = evO.filter(e => e[1] - e[0] >= .08 && !weak(e, .15, .42)), long = { strings: 0, winds: 0, mallets: 0 };
  rest.forEach((e, i) => { const [a, b, p] = e, d = b - a, s = who[Math.min(W - 1, a / WIN | 0)]; let top = true; for (let k = i - 1; k >= 0 && k > i - 24; k--) if (rest[k][1] > a + .04 && rest[k][2] > p) top = false; for (let k = i + 1; k < rest.length && rest[k][0] < a + .06; k++) if (rest[k][2] > p) top = false;
    const fit = { strings: .75 * Math.log(s.strings + .4 * s.keys + .02) + 1.2 * ((d > .4 ? .9 : -.5) + (p >= 55 ? .2 : 0)), winds: s.winds ? .75 * Math.log(s.winds) + 1.2 * ((top ? 1.1 : -1.4) + (d > .16 ? .3 : -.5) + (p >= 53 && p <= 91 ? .2 : -2)) : -99, mallets: .75 * Math.log(s.mallets + .4 * s.keys + .01) + 1.2 * ((d < .35 ? .5 : -1) + (p >= 72 ? .7 : -.6)) }, inst = Object.keys(fit).reduce((x, y) => fit[y] > fit[x] ? y : x); long[inst] += d; put(inst, e, .35); });
  for (const [t, k, v] of hits) notes.push({ inst: 'drums', p: k, t, d: .1, v });
  if (any('vocals')) { let last = null; for (const n of sung.sort((a, b) => a.t - b.t)) { if (n.d < .085 || n.p < 43 || !heard('vocals', n.t)) continue; if (n.d < .3 && !ok(n.t, n.p)) n.p += ok(n.t, n.p - 1) ? -1 : 1; if (last && last.p === n.p && n.t - last.t - last.d < .03 && last.d < .12) { last.d = n.t + n.d - last.t; continue; } notes.push(last = n); } }
  // names for the line under the title: one per family, the surest first
  const fam = {}, name = (t, ks, sure) => { const sc = {}; for (const o of t) if (o) for (const k of ks) for (const [, nm] of TAGS[k]) sc[nm] = (sc[nm] || 0) + (o.names[nm] > .1 ? o.names[nm] : 0); for (const k of ks) { const best = TAGS[k].map(x => x[1]).reduce((a, b) => (sc[b] || 0) > (sc[a] || 0) ? b : a); if (sc[best] > .15 || sure) fam[k] ??= [best, (sc[best] || 0) + (sure ? 1 : 0)]; } };
  if (any('vocals')) { name(tV.map(o => o && { names: Object.fromEntries(['male singing', 'female singing', 'choir', 'child singing'].map(k => [k, o.names[k] || 0])) }), ['sing'], true); } if (any('guitar')) name(tG, ['guitar'], true); if (any('piano')) name(tP, ['keys'], true); if (any('other')) name(tO, ['strings', 'winds', 'mallets', 'keys'], false);
  const lead = Object.keys(long).reduce((a, b) => long[b] > long[a] ? b : a);
  progress(1, 'notes'); return { notes: notes.sort((a, b) => a.t - b.t), beats, bpm, names: Object.values(fam).sort((a, b) => b[1] - a[1]).map(x => x[0]), dur, stems: S, here: Object.fromEntries(STEMS.map(k => [k, any(k)])), leadInst: long[lead] ? lead : null };
}
