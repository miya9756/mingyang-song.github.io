/* Repeater · sound: original demo song, synthesiser, MIDI parser, approximate audio transcription.
   所有音符统一成 {t, d, inst, p, v}：秒、秒、'piano'|'guitar'|'bass'|'drums'、MIDI 音高或鼓件名、力度 0..1 */
(() => {
'use strict';
const SR = 44100;
const DRUMS = ['tom1', 'tom2', 'ride', 'floor', 'kick', 'snare', 'hat', 'crash'];

/* ───────── 示范曲《零点以前》：D 大调，172 BPM，原创 ───────── */
function composeDemo() {
  const bpm = 172, beat = 60 / bpm, e8 = beat / 2, bar = beat * 4, N = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const add = (inst, t, d, p, v, x) => N.push({ inst, t: Math.max(0, t + (rnd() - .5) * .006), d, p, v: Math.min(1, v * (.94 + rnd() * .12)), ...x });
  const names = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pitch = s => 12 * (+s.at(-1) + 1) + names[s[0]] + (s[1] === '#' ? 1 : 0);
  const line = (b0, bars, v, oct, sing) => bars.forEach((txt, i) => {
    let k = 0;
    for (const tok of txt.split(' ')) {
      const [n, l] = tok.split(':'); const len = +l;
      if (n !== '-') {
        const t = (b0 + i) * bar + k * e8, p = pitch(n), acc = k === 0 || len >= 3 ? 1 : .86;
        add('piano', t, len * e8 * .95, p, v * acc);
        if (oct) add('piano', t, len * e8 * .95, p + (p < 78 ? 12 : -12), v * acc * .62);
        if (sing) N.push({ inst: 'vocals', t, d: len * e8 * (len > 2 ? .97 : len > 1 ? .8 : .62), p: p > 81 ? p - 12 : p, v: .8 * acc });
      }
      k += len;
    }
  });
  // 根音(吉他低把位)、三和弦音级
  const C = { G: [43, 0, 4, 7], A: [45, 0, 4, 7], Fm: [42, 0, 3, 7], Bm: [47, 0, 3, 7], D: [50, 0, 4, 7], Em: [40, 0, 3, 7] };
  const bassRoot = r => { let p = r - 12; while (p < 28) p += 12; while (p > 40) p -= 12; return p; };
  const power = (b, c, v) => { const r = C[c][0]; for (let k = 0; k < 8; k++) for (const o of [0, 7, 12]) add('guitar', b * bar + k * e8, e8 * (k % 4 === 3 ? .5 : .9), r + o, v * (k % 2 ? .72 : .95), { drive: 1 }); };
  const ring = (b, c, len, v) => { for (const o of [0, 7, 12]) add('guitar', b * bar, len * bar, C[c][0] + o, v, { drive: 1 }); };
  const arpG = (b, c, v) => { const [r, , th, f] = C[c], q = [0, f, 12, 12 + th, 12 + f, 12 + th, 12, f]; q.forEach((o, k) => { let p = r + o; if (p > 74) p -= 12; add('guitar', b * bar + k * e8, e8 * 2.2, p, v * (k % 4 ? .8 : 1)); }); };
  const bass8 = (b, c, v) => { const r = bassRoot(C[c][0]); for (let k = 0; k < 8; k++) add('bass', b * bar + k * e8, e8 * .92, k === 3 || k === 7 ? r + 12 : k === 6 ? r + 7 : r, v * (k % 2 ? .8 : 1)); };
  const bassL = (b, c, v) => { const r = bassRoot(C[c][0]); add('bass', b * bar, e8 * 2.8, r, v); add('bass', b * bar + 3 * e8, e8 * 2.8, r, v * .85); add('bass', b * bar + 6 * e8, e8 * 1.8, r + 7, v * .8); };
  const D = (b, k, p, v) => add('drums', b * bar + k * e8, .1, p, v);
  const pat = (b, s, p, v) => [...s].forEach((c, i) => c !== '.' && D(b, i / 2, p, v * (c === 'x' ? 1 : .55)));
  const lh = (b, c, v) => { const r = bassRoot(C[c][0]) + 12; [0, 3, 6].forEach(k => { add('piano', b * bar + k * e8, e8 * 2.6, r, v); add('piano', b * bar + k * e8, e8 * 2.6, r + 12, v * .8); }); };
  const comp = (b, c, v) => { const [r, , th, f] = C[c]; const base = r + 12 > 60 ? r : r + 12; [1, 3, 5, 7].forEach(k => [th, f, 12].forEach(o => add('piano', b * bar + k * e8, e8 * .7, base + o, v))); };

  let b = 0;
  // 引子：钢琴独奏，十六分五声音阶上行
  const run = { G: [67, 71, 74, 78, 81, 78, 74, 71], A: [69, 73, 76, 78, 81, 78, 76, 73], Fm: [66, 69, 73, 76, 81, 76, 73, 69], Bm: [71, 74, 78, 81, 83, 81, 78, 74] };
  ['G', 'A', 'Fm', 'Bm'].forEach((c, i) => { run[c].concat(run[c].slice(0, 6), [86, 85]).forEach((p, k) => add('piano', (b + i) * bar + k * e8 / 2, e8 * .9, p, .5 + .22 * (k % 4 === 0) + i * .05)); lh(b + i, c, .5); });
  pat(3, '........x.xxx.xx', 'snare', .7); pat(3, '............x.x.', 'floor', .8);
  b = 4;
  // 全员进入
  ['G', 'A', 'Fm', 'Bm'].forEach((c, i) => { power(b + i, c, .72); bass8(b + i, c, .85); pat(b + i, 'x.....x.x.x.....', 'kick', .95); pat(b + i, '....x.......x...', 'snare', .95); pat(b + i, 'x.o.x.o.x.o.x.o.', i % 2 ? 'ride' : 'hat', .6); });
  D(b, 0, 'crash', .9); D(b + 2, 0, 'crash', .7);
  line(b, ['A5:1 F#5:1 D5:1 F#5:1 A5:2 B5:2', 'A5:1 E5:1 C#5:1 E5:1 A5:2 G5:2', 'F#5:1 E5:1 C#5:1 E5:1 F#5:2 A5:2', 'B5:3 A5:1 F#5:2 D5:2'], .8, true);
  pat(b + 3, '........x.x.....', 'tom1', .8); pat(b + 3, '..........xx....', 'tom2', .8); pat(b + 3, '..............xx', 'floor', .9);
  b = 8;
  // 主歌：收下来
  ['Bm', 'G', 'D', 'A', 'Bm', 'G', 'Em', 'A'].forEach((c, i) => { arpG(b + i, c, .62); bassL(b + i, c, .66); pat(b + i, 'x.......x.x.....', 'kick', .75); pat(b + i, '....x.......x...', 'snare', .5); pat(b + i, 'x.o.x.o.x.o.x.o.', 'hat', .42); });
  D(b, 0, 'crash', .5);
  line(b, ['F#5:2 E5:1 D5:1 B4:2 D5:2', 'B4:3 A4:1 G4:2 A4:2', 'F#4:1 A4:1 D5:2 E5:2 F#5:2', 'E5:5 -:1 A4:1 C#5:1', 'D5:2 E5:1 F#5:1 F#5:2 A5:2', 'G5:3 F#5:1 D5:2 B4:2', 'E5:2 F#5:1 G5:1 B5:2 G5:2', 'A5:4 -:4'], .46, false, true);
  b = 16;
  // 推进
  ['Em', 'Fm', 'G', 'A'].forEach((c, i) => { ring(b + i, c, .95, .6 + i * .06); bass8(b + i, c, .66 + i * .07); pat(b + i, 'x...x...x...x...', 'kick', .7 + i * .08); if (i < 2) pat(b + i, 'x...x...x...x...', 'snare', .4 + i * .12); });
  pat(b + 2, 'x.x.x.x.x.x.x.x.', 'snare', .62); pat(b + 3, 'xxxxxxxx', 'snare', .75); pat(b + 3, '........x.x.....', 'tom1', .9); pat(b + 3, '..........x.x...', 'tom2', .9); pat(b + 3, '............x.x.', 'floor', 1);
  line(b, ['G5:1 F#5:1 E5:1 G5:1 B5:4', 'A5:1 G5:1 F#5:1 A5:1 C#6:4', 'B5:1 A5:1 G5:1 B5:1 D6:4', 'C#6:2 B5:1 A5:1 E5:1 A4:1 B4:1 C#5:1'], .56, false, true);
  b = 20;
  // 副歌
  ['G', 'A', 'Fm', 'Bm', 'G', 'A', 'D', 'D', 'G', 'A', 'Fm', 'Bm', 'Em', 'A', 'D', 'D'].forEach((c, i) => {
    power(b + i, c, .8); bass8(b + i, c, .95); comp(b + i, c, .36);
    pat(b + i, i % 2 ? 'x.x...x.x.....x.' : 'x.....x.x.x.....', 'kick', 1); pat(b + i, '....x.......x..' + (i % 4 === 3 ? 'o' : '.'), 'snare', 1);
    pat(b + i, 'x.x.x.x.x.x.x.x.', i < 8 ? 'hat' : 'ride', .62); if (i % 4 === 0) D(b + i, 0, 'crash', .95);
  });
  pat(b + 7, '........x.x.....', 'tom1', .9); pat(b + 7, '..........x.x...', 'tom2', .9); pat(b + 7, '............xxxx', 'floor', .95);
  pat(b + 15, 'x.x.............', 'tom1', .9); pat(b + 15, '......x.x.......', 'tom2', .9); pat(b + 15, '..........x.x.xx', 'floor', 1);
  line(b, ['D5:1 E5:1 F#5:3 A5:3', 'E5:2 E5:1 F#5:1 E5:2 C#5:2', 'A4:1 C#5:1 F#5:3 E5:3', 'D5:4 -:1 B4:1 C#5:1 D5:1', 'B5:3 A5:3 F#5:2', 'E5:2 F#5:1 G5:1 A5:2 E5:2', 'F#5:6 D5:2', '-:2 A4:2 D5:2 E5:2',
    'D5:1 E5:1 F#5:3 A5:3', 'E5:2 E5:1 F#5:1 E5:2 A5:2', 'C#6:3 B5:3 A5:2', 'B5:3 A5:1 F#5:4', 'G5:3 F#5:3 E5:2', 'F#5:2 E5:2 C#5:2 E5:2', 'D5:8', '-:8'], .66, true, true);
  line(b + 15, ['D6:2 A5:2 F#5:2 A5:2'], .85, true);
  // the second dial: strings under the build and chorus, bells on top, a flute answering the verse
  const hold = (b, c, len, v, up) => { const [r, , th, f] = C[c]; for (const o of up) add('strings', b * bar, len * bar * .98, (r + o + (o % 12 === 4 ? th - 4 : o % 12 === 7 ? f - 7 : 0)), v); }, bells = (b, c, v, st = 1) => { const [r, , th, f] = C[c], q = [24, 24 + f, 24 + th, 36, 24 + f, 24 + th].map(o => { let p = r + o; while (p > 91) p -= 12; while (p < 64) p += 12; return p; }); for (let k = 0; k < 8; k += st) add('mallets', b * bar + k * e8, .3, q[k % 6], v * (k % 4 ? .75 : 1)); };
  ['G', 'A', 'Fm', 'Bm'].forEach((c, i) => bells(i, c, .5, 2)); ['Em', 'Fm', 'G', 'A'].forEach((c, i) => hold(16 + i, c, 1, .55 + i * .08, [12, 19, 28]));
  ['G', 'A', 'Fm', 'Bm', 'G', 'A', 'D', 'D', 'G', 'A', 'Fm', 'Bm', 'Em', 'A', 'D', 'D'].forEach((c, i) => { hold(20 + i, c, 1, .72, i > 7 ? [12, 19, 28] : [12, 19]); if (i > 7) bells(20 + i, c, .5); });
  [['F#5', 8, 5, 3], ['E5', 9, 4, 2], ['D5', 9, 6, 2], ['A5', 11, 4, 4], ['F#5', 12, 6, 2], ['D5', 13, 5, 3], ['G5', 14, 6, 2], ['E5', 15, 4, 2], ['C#5', 15, 6, 2]].forEach(([p, br, k, l]) => add('winds', br * bar + k * e8, l * e8 * .95, pitch(p) + 12, .7, { kind: 'flute' }));
  b = 36;
  // 尾声：钟声落地
  ['G', 'A', 'D'].forEach((c, i) => { ring(b + i, c, i === 2 ? 1.9 : .95, .7); add('bass', (b + i) * bar, bar * (i === 2 ? 1.9 : .95), bassRoot(C[c][0]), .85); D(b + i, 0, 'kick', 1); D(b + i, 0, 'crash', .85); lh(b + i, c, .5); });
  pat(b + 1, '........x.x.x.x.', 'snare', .8); pat(b + 1, '............x.x.', 'floor', .9);
  line(b, ['B5:3 A5:3 F#5:2', 'E5:2 F#5:2 A5:2 C#6:2', 'D6:2 A5:2 F#5:2 D5:2', 'D4:2 A4:2 D5:2 D6:2'], .7);
  N.sort((a, c) => a.t - c.t); linkVocals(N);
  return { grid: true, title: 'Before Midnight', sub: 'Original demo · 172 BPM', bpm, dur: 40 * bar + 1.6, notes: N };
}

/* ───────── Canon in D as a music box: piano and bells, going round for ever, arranged by Claude ─────────
   A real canon at one turn's distance. The piano plays variation k while the bells play the one it has just finished, and the
   variations run a b c d e d c b, so the last bell phrase belongs to the first piano phrase and the circle has no seam. */
function composeBox() {
  const bpm = 69, beat = 60 / bpm, ch = 2 * beat, turn = 8 * ch, u = ch / 8, N = [];
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, hum = s => (rnd() + rnd()) * s;
  const names = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, pitch = s => 12 * (+s.at(-1) + 1) + names[s[0]] + (s[1] === '#' ? 1 : 0), H = s => s.split('|').map(c => { const [b, ...v] = c.trim().split(' ').map(pitch); return { b, v }; });
  const add = (inst, t, d, p, v, x) => N.push({ inst, t: t + hum(inst === 'mallets' ? .004 : .007), d, p, v: v * (.94 + rnd() * .12), g: inst === 'piano' ? 1.9 : 3, ...x });      // g: played softly, but close to the microphone
  const plain = H('D2 A3 D4 F#4|A1 A3 C#4 E4|B1 A3 D4 F#4|F#1 A3 C#4 E4|G1 B3 D4 G4|F#2 A3 D4 F#4|G1 B3 D4 G4|A1 A3 C#4 E4'), shade = H('B1 A3 D4 F#4|A1 A3 C#4 E4|G1 B3 D4 F#4|F#1 A3 D4 F#4|E2 B3 D4 G4|F#2 A3 D4 F#4|G1 B3 D4 G4|A1 A3 C#4 E4');
  const V = {
    a: 'F#5:8 E5:8 D5:8 C#5:8 B4:8 A4:8 B4:8 C#5:8',
    b: 'D5:8 C#5:8 B4:8 A4:8 G4:8 F#4:8 G4:8 E4:8',
    c: 'D5:4 F#5:4 A5:4 G5:4 F#5:4 D5:4 F#5:4 E5:4 D5:4 B4:4 D5:4 A5:4 G5:4 B5:4 A5:4 G5:4',
    d: 'F#5:4 D5:4 E5:4 C#6:4 D6:4 F#6:4 A6:4 A5:4 B5:4 G5:4 A5:4 F#5:4 D5:4 D6:4 D6:6 C#6:2',
    e: 'D6:2 C#6:2 D6:2 D5:2 C#5:2 A5:2 E5:2 F#5:2 D5:2 D6:2 C#6:2 B5:2 C#6:2 F#6:2 A6:2 B6:2 G6:2 F#6:2 E6:2 G6:2 F#6:2 E6:2 D6:2 C#6:2 B5:2 A5:2 G5:2 F#5:2 E5:2 G5:2 F#5:2 E5:2' };
  const order = 'abcdedcb', low = { d: -12, e: -12 }, high = { a: 12, b: 12, c: 12 }, soft = { a: 1, b: 1, c: .92, d: .9, e: .8 };      // where each voice sits, and a lighter touch where there are more notes
  const line = (k, inst, name, up, v, ride) => { let q = 0; for (const s of V[name].split(' ')) { const [n, l] = s.split(':'), len = +l, t = k * turn + q * u; add(inst, t, len * u * (inst === 'piano' ? 1.05 : 1), pitch(n) + up, v * soft[name] * (.94 + .1 * Math.sin(Math.PI * (q % 32 + len / 2) / 32))); if (ride) N.push({ inst: 'vocals', silent: 1, t, d: len * u * .985, p: pitch(n), v: .8 }); q += len; } };
  [...order].forEach((name, k) => {
    (k % 2 ? shade : plain).forEach(({ b, v: q }, i) => { const t = k * turn + i * ch; [[0, b < 36 ? b + 12 : b], [2, q[0] - 12 <= b + 12 ? q[1] - 12 : q[0] - 12], [4, q[2] - 12], [6, q[1] - 12]].forEach(([s, p], j) => add('piano', t + s * u, (8 - s) * u * 1.04, p, j ? .27 : .34)); });
    line(k, 'piano', name, low[name] || 0, .5, true); line(k, 'mallets', order[(k + 7) % 8], high[order[(k + 7) % 8]] || 0, .27);
  });
  for (const n of N) if (n.t < .1) n.v *= .84;      // the round must not announce where it starts
  N.sort((a, c) => a.t - c.t); linkVocals(N);
  return { grid: true, full: true, loop: true, title: 'Canon in D', sub: 'Pachelbel, arr. Claude', bpm, dur: 8 * turn, notes: N };
}

/* ───────── Canon in D: ground bass and variations by Johann Pachelbel (d. 1706), arranged as a piano ballad by Claude ─────────
   A night and a dawn. The tune never changes; the harmony under it does. It opens over B minor, for piano alone, and comes
   home to Pachelbel's own ground when the strings arrive. One chord lasts two beats, one turn of the ground eight chords. */
function composeCanon({ kit = false } = {}) {      // kit: with drums and guitars, ?song=kit
  const bpm = 72, beat = 60 / bpm, ch = 2 * beat, turn = 8 * ch, u = ch / 8, N = [];
  let seed = 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, hum = s => (rnd() + rnd() - 1) * s;
  const names = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, pitch = s => 12 * (+s.at(-1) + 1) + names[s[0]] + (s[1] === '#' ? 1 : 0), P = s => s.split(' ').map(pitch);
  const add = (inst, t, d, p, v, x, loose = .009) => N.push({ inst, t: Math.max(0, t + hum(loose)), d, p, v: Math.min(1, Math.max(.06, v * (.94 + rnd() * .12))), ...x });
  const H = s => s.split('|').map(c => { const [b, ...v] = P(c.trim()); return { b, v }; });
  const dawn = H('D2 A3 D4 F#4|A1 A3 C#4 E4|B1 A3 D4 F#4|F#1 A3 C#4 E4|G1 B3 D4 G4|F#2 A3 D4 F#4|G1 B3 D4 G4|A1 A3 C#4 E4'),      // Pachelbel's ground
    night = H('B1 A3 D4 F#4|A1 A3 C#4 E4|G1 B3 D4 F#4|F#1 A3 D4 F#4|E2 B3 D4 G4|F#2 A3 D4 F#4|G1 B3 D4 F#4|A#1 C#4 E4 F#4'),      // the same tune heard from B minor: Bm7 A Gmaj7 D/F# Em7 D/F# Gmaj7 F#7/A#
    paling = [...night.slice(0, 6), ...H('G1 B3 D4 G4|A1 A3 C#4 E4')], lifting = [...night.slice(0, 6), ...H('G1 B3 D4 G4|B1 A3 D#4 F#4')];      // turning to D; turning to E
  const V = {
    a: 'F#5:8 E5:8 D5:8 C#5:8 B4:8 A4:8 B4:8 C#5:8',
    b: 'D5:8 C#5:8 B4:8 A4:8 G4:8 F#4:8 G4:8 E4:8',
    c: 'D5:4 F#5:4 A5:4 G5:4 F#5:4 D5:4 F#5:4 E5:4 D5:4 B4:4 D5:4 A5:4 G5:4 B5:4 A5:4 G5:4',
    d: 'F#5:4 D5:4 E5:4 C#6:4 D6:4 F#6:4 A6:4 A5:4 B5:4 G5:4 A5:4 F#5:4 D5:4 D6:4 D6:6 C#6:2',
    e: 'D6:2 C#6:2 D6:2 D5:2 C#5:2 A5:2 E5:2 F#5:2 D5:2 D6:2 C#6:2 B5:2 C#6:2 F#6:2 A6:2 B6:2 G6:2 F#6:2 E6:2 G6:2 F#6:2 E6:2 D6:2 C#6:2 B5:2 A5:2 G5:2 F#5:2 E5:2 G5:2 F#5:2 E5:2' };
  // a melody line; ride: it also travels the outer ring, without a sound of its own
  const line = (k, inst, name, up, v, o = {}) => { let q = 0, prev = -1; for (const s of V[name].split(' ')) { const [n, l] = s.split(':'), len = +l; if (q >= (o.from || 0) && q < (o.to || 64)) { let p = pitch(n) + up; if (o.top) while (p > o.top) p -= 12; const t = k * turn + q * u, arch = .9 + .2 * Math.sin(Math.PI * (q % 32 + len / 2) / 32) + (o.grow || 0) * q / 64;
    add(inst, t + (o.late || 0), len * u * (o.len || 1.02), p, v * arch, { ...o.x, leg: prev >= 0 }, .012); if (o.octave) add(inst, t + .006, len * u, p + o.octave, v * arch * .62, { ...o.x, leg: prev >= 0 }, .008); if (o.ride) N.push({ inst: 'vocals', silent: 1, t, d: len * u * .985, p: pitch(n), v: .8 }); prev = p; } q += len; } };
  const each = (k, h, fn, a = 0, b = 8) => { for (let i = a; i < b; i++) fn(k * turn + i * ch, h[i], i); };
  // piano hands. still: a bass note, its fifth, and one soft chord. flow: sixteenths that rise and fall through the chord, pedal down
  const still = (k, h, key, v, a, b) => each(k, h, (t, { b: r, v: q }) => { add('piano', t, ch * 1.04, r + key, v); add('piano', t + 2 * u, 6.2 * u, q[0] - 12 + key, v * .66); q.forEach((p, j) => add('piano', t + 4 * u + j * .018, 4.1 * u, p + key, v * (j === 2 ? .7 : .58))); }, a, b);
  const flow = (k, h, key, v, o = {}) => each(k, h, (t, { b: r, v: q }, i) => { add('piano', t, ch * 1.04, r + key, v * 1.08); if (o.deep) add('piano', t, ch * 1.02, r + 12 + key, v * .8); [[1, q[0] - 12], [2, q[1] - 12], [3, q[0]], [4, q[1]], [5, q[2]], [6, q[1]], [7, q[0]]].forEach(([s, p]) => add('piano', t + s * u, (8 - s) * u * 1.03, p + key, v * (s === 5 ? .78 : .6) * (1 + .08 * Math.sin(i)), {}, .011)); }, o.a, o.b);
  const chords = (k, h, key, v) => each(k, h, (t, { b: r, v: q }) => { for (const s of [0, 4]) { [q[2], q[0] + 12, q[1] + 12].forEach((p, j) => add('piano', t + s * u + j * .006, 3.9 * u, p + key, v * (s ? .78 : 1) * (j === 2 ? 1 : .85))); add('piano', t + s * u, 4 * u, r + 12 + key, v * (s ? .6 : .9)); } add('piano', t, ch, r + key, v); });
  const strings = (k, h, key, v, o = {}) => each(k, h, (t, { b: r, v: q }, i) => { const g = v * (o.grow ? .62 + .5 * i / 7 : 1); add('strings', t, ch * 1.04, r + key + (r < 36 ? 12 : 0) + 12 * (r < 30), g, { pad: 1, leg: i > (o.a || 0) }); if (!o.low) for (const p of o.high ? [q[0] + 12, q[1] + 12] : [q[1], q[2]]) add('strings', t, ch * 1.04, p + key, g * .86, { pad: 1, leg: i > (o.a || 0) }); }, o.a, o.b);
  const bass = (k, h, key, v, walk) => each(k, h, (t, { b: r, v: q }) => { let p = r + key; if (p < 28) p += 12; if (!walk) return add('bass', t, ch * .97, p, v); add('bass', t, 5.7 * u, p, v); add('bass', t + 6 * u, 1.8 * u, p + 12 > 50 ? p : p + 12, v * .7); });
  const arp = (k, h, key, v) => kit && each(k, h, (t, { v: q }) => [[0, q[0] - 12], [2, q[1]], [3, q[2]], [4, q[0]], [6, q[1]], [7, q[2]]].forEach(([s, p]) => add('guitar', t + s * u, (8 - s) * u * .95, p + key, v * (s ? .78 : 1))));
  const swell = (k, h, key, v) => kit && each(k, h, (t, { b: r, v: q }) => { let p = r + key; while (p < 40) p += 12; for (const x of [0, 7, 12]) if (x !== 7 || q.some(y => (y - r - 7) % 12 === 0)) add('guitar', t, ch * .98, p + x, v, { drive: 1, wide: 1 }); });
  // without a drummer the inner strings keep the pulse: short bows in eighths, leaning on the beat
  const pulse = (k, h, key, v, o = {}) => !kit && each(k, h, (t, { v: q }, i) => { for (let s = 0; s < 8; s += 2) for (const p of [q[0], q[1]]) add('strings', t + s * u, 1.5 * u, p + key, v * (s === 0 ? 1.15 : s === 4 ? 1 : .74) * (o.grow ? .5 + .6 * (i + s / 8) / 8 : 1), { pad: 1, det: 1 }); });
  const bell = (k, key, v, L) => L.forEach(([q, n]) => add('mallets', k * turn + q * u, .5, pitch(n) + key, v));
  const D = (t, p, v, x) => kit && N.push({ inst: 'drums', t: Math.max(0, t + hum(.006)), d: .1, p, v: Math.min(1, v * (.9 + rnd() * .2)), ...x }), L = { X: 1, x: .78, o: .5, '-': .28 };
  const bar = (k, b, p, s, v = 1, x) => [...s.replace(/ /g, '')].forEach((c, i) => L[c] && D(k * turn + b * 2 * ch + i * u, p, L[c] * v, x)), bars = (k, p, s, v, a = 0, b = 4, x) => { for (let i = a; i < b; i++) bar(k, i, p, s, v, x); };
  const ride = { ride: 1 }, flute = { kind: 'flute' };
  // seams: what is ending rings on, and what is coming reaches back. s is counted in sixteenths from the start of turn k, so a negative s is the end of the turn before
  const at = (k, s) => k * turn + s * u;
  const tail = (k, L, v, rel) => { for (const n of P(L)) add('strings', at(k, 0), 3 * u, n, v, { pad: 1, leg: 1, rel }); };                       // the last chord, let go slowly
  const rise = (k, s, len, L, v) => { for (const n of P(L)) add('strings', at(k, s), len * u, n, v, { pad: 1, leg: 1, grow: 1 }); };      // a chord that comes out of nothing
  const roll = (k, s, v, every = .36) => { for (let x = s; x < -.7; x += every) D(at(k, x), 'crash', v * (.16 + .84 * ((x - s) / -s) ** 1.7), { roll: 1 }); };   // soft mallets on the cymbal
  const lead = (k, inst, L, v, o = {}) => { const q = L.split(' '), st = o.step || 1, s0 = -q.length * st; q.forEach((n, i) => { const g = v * (.62 + .38 * (i + 1) / q.length); add(inst, at(k, s0 + i * st), st * u * 1.06, pitch(n), g, { ...o.x, leg: i > 0 }); if (o.octave) add(inst, at(k, s0 + i * st) + .005, st * u, pitch(n) + o.octave, g * .6); }); };   // a few notes that walk into the next downbeat

  // night · piano alone, then the left hand starts to move
  still(0, night, 0, .34); line(0, 'piano', 'a', 0, .5, { ...ride, late: .012 });
  flow(1, paling, 0, .31); line(1, 'piano', 'b', 12, .5, { ...ride, late: .01 }); strings(1, paling, 0, .3, { low: 1, a: 4, grow: 1 });
  rise(2, -8, 8, 'E3 A3', .24); lead(2, 'strings', 'A3 C#4 E4', .42, { step: 2, x: { cello: 1 } });
  // first light · the cello has the tune, Pachelbel's ground returns; the violin follows one turn later, in canon
  flow(2, dawn, 0, .5); line(2, 'strings', 'a', -12, .5, { ...ride, x: { cello: 1 } }); bell(2, 0, .2, [[28, 'A5'], [60, 'E6']]);
  flow(3, dawn, 0, .52); arp(3, dawn, 0, .46); bass(3, dawn, 0, .5); line(3, 'strings', 'a', 0, .52, ride); line(3, 'strings', 'b', -12, .4, { x: { cello: 1 } }); bell(3, 0, .22, [[12, 'A5'], [28, 'C#6'], [44, 'D6'], [60, 'E6']]); bars(3, 'ride', 'o... .... -... ....', .5, 2);
  lead(3, 'strings', 'A4 C#5 E5', .34, { step: 2 }); roll(4, -8, .2);
  // the clouds come back once more, and the pulse starts under them
  flow(4, paling, 0, .58); arp(4, paling, 0, .48); bass(4, paling, 0, .6, 1); strings(4, paling, 0, .36, { grow: 1 }); line(4, 'strings', 'c', 0, .58, { ...ride, grow: .2 }); line(4, 'winds', 'a', 12, .4, { x: flute });
  pulse(4, paling, 0, .3, { grow: 1 }); bars(4, 'kick', 'x... .... ..o. ....', .6); bars(4, 'snare', '.... x... .... x...', .55, 0, 3, { rim: 1 }); bars(4, 'hat', 'o.-. o.-. o.-. o.-.', .62); bar(4, 3, 'snare', '.... x... --oo xxXX', .66); bar(4, 3, 'floor', '.... .... ..o. x.xx', .62);
  lead(5, 'piano', 'A4 B4 C#5 D5 E5 F#5 G5 A5', .48, { octave: -12 }); rise(5, -8, 7.2, 'A3 E4 C#5', .26); roll(5, -12, .27);
  // sunrise
  const held = [...dawn.slice(0, 7), ...H('A1 A3 D4 E4')], chorus = (k, key, v, h = dawn) => { bass(k, h, key, .8 * v, 1); swell(k, h, key, .34 * v); strings(k, h, key, .42 * v); pulse(k, h, key, .36 * v); bars(k, 'kick', 'X... ..x. ..X. ....', .86 * v); bars(k, 'snare', '.... X... .... X..-', .8 * v, 0, 3); bars(k, 'hat', 'x.o. x.o. x.o. x.o.', .74 * v); D(k * turn, 'crash', .86 * v); D(k * turn + 4 * ch, 'crash', .6 * v); };
  chorus(5, 0, 1); flow(5, dawn, 0, .62, { deep: 1 }); line(5, 'strings', 'a', 12, .7, ride); line(5, 'strings', 'a', 0, .5, { x: { pad: 1 } }); line(5, 'piano', 'a', 0, .84, { octave: 12 }); line(5, 'strings', 'b', -12, .5, { x: { cello: 1 } }); bar(5, 3, 'snare', '.... X... .... X.oo', .8);
  chorus(6, 0, 1.03, held); chords(6, held, 0, .64); line(6, 'strings', 'd', 0, .84, ride); line(6, 'strings', 'a', 0, .52, { x: { pad: 1 }, to: 56 }); line(6, 'winds', 'c', 12, .42, { x: flute, top: 93 }); bar(6, 3, 'snare', '.... X... .... ....', .8); D(7 * turn - 2 * u, 'hat', .4, { open: 1 });
  lead(6, 'strings', 'B4 C#5 D5 E5', .46); roll(6, -4, .3);
  // the room empties: piano, and one violin far away. Then a breath, and up a tone
  still(7, lifting, 0, .32); line(7, 'piano', 'a', 0, .5, { ...ride, late: .014 }); line(7, 'strings', 'b', 0, .34, { from: 32, to: 56 }); D(7 * turn, 'crash', .34); bell(7, 0, .22, [[28, 'F#6'], [60, 'D#6']]);
  tail(7, 'F#3 D4 A4', .27, 4); each(7, lifting, (t, { b }, i) => add('strings', t, ch * 1.04, b + (b < 36 ? 12 : 0), [.24, .17, .12, .1, .11, .15, .2][i], { pad: 1, leg: 1 }), 0, 7);
  rise(8, -24, 8, 'F#3 D4', .16); rise(8, -16, 8, 'D4 G4', .24); rise(8, -8, 7.2, 'B2 F#3 B3 D#4 A4', .33); lead(8, 'piano', 'B4 C#5 D#5 F#5', .56, { octave: -12 }); roll(8, -8, .36, .2); D(at(8, -2), 'floor', .26); D(at(8, -1), 'floor', .36);
  chorus(8, 2, 1.06); flow(8, dawn, 2, .68, { deep: 1 }); line(8, 'strings', 'a', 14, .78, ride); line(8, 'strings', 'a', 2, .58, { x: { pad: 1 } }); line(8, 'piano', 'a', 2, .9, { octave: 12 }); line(8, 'strings', 'c', -10, .5, { x: { cello: 1 } }); line(8, 'winds', 'b', 14, .44, { x: flute }); bell(8, 2, .32, [[0, 'D6'], [12, 'A5'], [16, 'F#6'], [32, 'B5'], [44, 'D6'], [56, 'C#6']]); bar(8, 3, 'snare', '.... X... ..-- ooxx', .84); bar(8, 3, 'tom1', '.... .... .... x...', .7); bar(8, 3, 'floor', '.... .... .... ..xX', .78);
  chorus(9, 2, 1.08); chords(9, dawn, 2, .72); line(9, 'strings', 'e', 2, .8, ride); line(9, 'strings', 'a', 14, .5, { x: { pad: 1 } }); line(9, 'winds', 'a', 14, .46, { x: flute }); line(9, 'strings', 'b', -10, .54, { x: { cello: 1 } }); bar(9, 3, 'snare', '.... X... .... ....', .8);
  lead(9, 'strings', 'B5 C#6 D#6', .6); roll(9, -4, .34);
  // morning · the piano is alone again, in the new key, and the bells remember the beginning
  still(10, dawn, 2, .33); line(10, 'piano', 'a', 2, .48, { ...ride, late: .014 }); tail(10, 'E3 B3 G#4', .28, 4); each(10, dawn, (t, { b }, i) => add('strings', t, ch * 1.04, b + 2 + (b < 36 ? 12 : 0), [.24, .18, .14, .12, .1, .08][i], { pad: 1, leg: 1 }), 0, 6); D(10 * turn, 'crash', .3); bell(10, 2, .2, [[44, 'D6'], [60, 'E6']]);
  { const t = 11 * turn, Z = 8; [['D2', 0, .4], ['A2', .1, .3], ['F#3', .22, .3], ['A3', .34, .3], ['E4', .46, .34], ['F#4', .6, .36], ['D5', .86, .46]].forEach(([n, at, v]) => add('piano', t + at, Z - at, pitch(n) + 2, v)); N.push({ inst: 'vocals', silent: 1, t: t + .86, d: 4, p: 74, v: .7 }); for (const n of P('D3 A3')) add('strings', t, Z * .62, n + 2, .2, { pad: 1 }); [['A5', 2.2], ['D6', 2.95], ['F#6', 3.8]].forEach(([n, at], i) => add('mallets', t + at, .5, pitch(n) + 2, .22 - i * .03)); }
  // breathing time: slower at the edges, a pull at the end of quiet phrases, a held breath before the last chorus
  const ease = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, pace = t => { const k = Math.min(11, Math.floor(t / turn)), x = t / turn - k, base = [.88, .95, .98, 1, 1.01, 1.04, 1.04, .9, 1.04, 1.03, .88, .8][k], sigh = [.16, .14, .07, .05, .13, .02, .18, .42, .03, .28, .34, 0][k]; return base * (1 - sigh * ease((x - .8) / .2)) * (k === 0 || k === 7 || k === 10 ? 1 - .05 * Math.sin(Math.PI * 4 * x) ** 2 : 1); };
  const step = .02, W = [0]; for (let i = 1; i * step < 11 * turn + 12; i++) W.push(W[i - 1] + step / pace((i - .5) * step)); const warp = t => { const q = t / step, i = Math.min(W.length - 2, Math.floor(q)); return W[i] + (W[i + 1] - W[i]) * (q - i); };
  for (const n of N) { const e = warp(n.t + n.d); n.t = warp(n.t); n.d = e - n.t; } const beats = []; for (let t = 0; t < 11 * turn + 6; t += beat) beats.push(warp(t));
  N.sort((a, c) => a.t - c.t); linkVocals(N);
  return { grid: false, full: true, title: 'Canon in D', sub: 'Pachelbel, arr. Claude', bpm, beats, dur: warp(11 * turn) + 11, notes: N };
}

/* ───────── the same piece for a full band: ?song=band ─────────
   One chord lasts two beats, one turn of the ground eight chords. The voices really do enter in canon, one turn apart. */
function composeCanonBand() {
  const bpm = 100, beat = 60 / bpm, ch = 2 * beat, turn = 8 * ch, u = ch / 8, N = [];
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, hum = (s = .007) => (rnd() + rnd() - 1) * s;
  const add = (inst, t, d, p, v, x) => N.push({ inst, t: Math.max(0, t + hum()), d, p, v: Math.min(1, Math.max(.05, v * (.94 + rnd() * .12))), ...x });
  const names = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, pitch = s => 12 * (+s.at(-1) + 1) + names[s[0]] + (s[1] === '#' ? 1 : 0), P = s => s.split(' ').map(pitch);
  // ground, and one close voicing per chord that moves by step as the tune does
  const bassN = P('D2 A1 B1 F#1 G1 D2 G1 A1'), voic = ['F#4 A4 D5', 'E4 A4 C#5', 'D4 F#4 B4', 'C#4 F#4 A4', 'B3 D4 G4', 'A3 D4 F#4', 'B3 D4 G4', 'C#4 E4 A4'].map(P), gtr = ['D3 A3 D4 F#4', 'A2 E3 A3 C#4', 'B2 F#3 B3 D4', 'F#2 C#3 F#3 A3', 'G2 D3 G3 B3', 'D3 A3 D4 F#4', 'G2 D3 G3 B3', 'A2 E3 A3 C#4'].map(P);
  // the variations, eight chords each; note:length in eighths of a chord
  const V = {
    a: 'F#5:8 E5:8 D5:8 C#5:8 B4:8 A4:8 B4:8 C#5:8',
    b: 'D5:8 C#5:8 B4:8 A4:8 G4:8 F#4:8 G4:8 E4:8',
    c: 'D5:4 F#5:4 A5:4 G5:4 F#5:4 D5:4 F#5:4 E5:4 D5:4 B4:4 D5:4 A5:4 G5:4 B5:4 A5:4 G5:4',
    d: 'F#5:4 D5:4 E5:4 C#6:4 D6:4 F#6:4 A6:4 A5:4 B5:4 G5:4 A5:4 F#5:4 D5:4 D6:4 D6:6 C#6:2',
    e: 'D6:2 C#6:2 D6:2 D5:2 C#5:2 A5:2 E5:2 F#5:2 D5:2 D6:2 C#6:2 B5:2 C#6:2 F#6:2 A6:2 B6:2 G6:2 F#6:2 E6:2 G6:2 F#6:2 E6:2 D6:2 C#6:2 B5:2 A5:2 G5:2 F#5:2 E5:2 G5:2 F#5:2 E5:2',
    f: 'D5:2 E5:2 F#5:2 G5:2 A5:2 E5:2 A5:2 G5:2 F#5:2 B5:2 A5:2 G5:2 A5:2 G5:2 F#5:2 E5:2 D5:2 B4:2 B5:2 C#6:2 D6:2 C#6:2 B5:2 A5:2 G5:2 F#5:2 E5:2 B5:2 A5:2 B5:2 A5:2 G5:2',
    g: 'A5:2 F#5:1 G5:1 A5:2 F#5:1 G5:1 A5:1 A4:1 B4:1 C#5:1 D5:1 E5:1 F#5:1 G5:1 F#5:2 D5:1 E5:1 F#5:2 F#4:1 G4:1 A4:1 B4:1 A4:1 G4:1 A4:1 F#4:1 G4:1 A4:1 G4:2 B4:1 A4:1 G4:2 F#4:1 E4:1 F#4:1 E4:1 D4:1 E4:1 F#4:1 G4:1 A4:1 B4:1 G4:2 B4:1 A4:1 B4:2 C#5:1 D5:1 A4:1 B4:1 C#5:1 D5:1 E5:1 F#5:1 G5:1 A5:1' };
  const line = (k, inst, name, up, v, o = {}) => { let q = 0, prev = -1; for (const s of V[name].split(' ')) { const [n, l] = s.split(':'), len = +l; let p = pitch(n) + up; if (o.top) while (p > o.top) p -= 12;
    const t = k * turn + q * u, arch = 1 + .09 * Math.sin(Math.PI * q / 64) + .05 * Math.sin(Math.PI * (q % 32) / 32), acc = q % 8 === 0 ? 1.04 : q % 2 ? .88 : .96, d = len * u * (o.gate ?? 1), x = { ...o.x, leg: prev >= 0 && !o.detache };
    if (inst === 'vocals') N.push({ inst, t, d: len * u * .985, p, v: Math.min(1, v * arch), ...x }); else add(inst, t, d, p, v * arch * acc, x); prev = p; q += len; } };
  const each = (k, fn, a = 0, b = 8) => { for (let i = a; i < b; i++) fn(k * turn + i * ch, i); };
  const bass = (k, v, pat = 'long') => each(k, (t, i) => { const b = bassN[i] < 28 ? bassN[i] + 12 : bassN[i], nx = bassN[(i + 1) % 8], R = { long: [[0, 8, 0, 1]], half: [[0, 5.6, 0, 1], [6, 1.8, 7, .74]], push: [[0, 2.8, 0, 1], [3, .9, 0, .7], [4, 1.8, 12, .8], [6, 1.8, 7, .78]], drive: [0, 1, 2, 3, 4, 5, 6, 7].map(j => [j, .86, j === 3 ? 12 : j === 6 ? 7 : j === 7 ? 12 : 0, j % 4 ? j % 2 ? .7 : .8 : 1]) }[pat]; for (const [at, len, x, g] of R) { let p = b + x; if (p > 50) p -= 12; add('bass', t + at * u, len * u, p, v * g); } });
  const piano = (k, v, o = {}) => each(k, (t, i) => { const r = bassN[i] + (bassN[i] < 33 ? 12 : 0), q = voic[i].map(p => p + (o.up || 0)); if (!o.noBass) { add('piano', t, ch * 1.02, r, v * .95); if (o.oct) add('piano', t, ch * 1.02, r + 12, v * .7); }
    const seq = o.still ? [[0, 0, 8], [0, 1, 8], [0, 2, 8]] : o.fast ? [[0, 0], [1, 1], [2, 2], [3, 1], [4, 0], [5, 1], [6, 2], [7, 1]] : [[1, 0], [2, 1], [3, 2], [4, 1], [5, 2], [6, 1], [7, 0]]; for (const [at, j, len] of seq) add('piano', t + at * u + (o.still ? j * .014 : 0), (len || 8 - at) * u, q[j], v * (j === 2 ? .84 : .66) * (at % 4 ? .92 : 1)); }, o.a, o.b);
  const arp = (k, v) => each(k, (t, i) => [0, 1, 2, 3, 2, 1, 2, 1].forEach((j, n) => add('guitar', t + n * u, (8 - n) * u * .92, gtr[i][j], v * (n ? n % 2 ? .74 : .84 : 1))));
  const chug = (k, v, o = {}) => each(k, (t, i) => { const r = gtr[i][0], R = o.ring ? [[0, 7.9, 1]] : [[0, 2.9, 1], [3, .8, .7], [4, 2.6, .9], [7, .8, .72]]; for (const [at, len, g] of R) for (const x of [0, 7, 12]) add('guitar', t + at * u, len * u, r + x, v * g, { drive: 1, wide: 1 }); });
  const pad = (k, v, o = {}) => each(k, (t, i) => { const q = voic[i]; for (const p of o.high ? [q[1] + 12, q[2]] : o.thin ? [q[0]] : [q[0], q[2]]) add('strings', t, ch * 1.03, p, v * (.9 + .2 * i / 8), { pad: 1, leg: i > 0 }); if (!o.noLow) add('strings', t, ch * 1.03, bassN[i] + (bassN[i] < 36 ? 24 : 12), v * .95, { pad: 1, leg: i > 0 }); });
  const bell = (k, v, steps) => each(k, (t, i) => steps.forEach(([at, j, up]) => { let p = voic[i][j] + 12 * (up ?? 2); while (p > 91) p -= 12; add('mallets', t + at * u, .4, p, v * (at ? .8 : 1)); }));
  const D = (t, p, v, x) => N.push({ inst: 'drums', t: Math.max(0, t + hum(.0045)), d: .1, p, v: Math.min(1, v * (.92 + rnd() * .16)), ...x }), L = { X: 1, x: .78, o: .45, '-': .24 };
  // patterns in sixteenths: 16 steps are two chords
  const pat = (k, half, p, s, v = 1) => [...s.replace(/ /g, '')].forEach((c, i) => L[c] && D(k * turn + half * 2 * ch + i * u, p, L[c] * v)), loop = (k, p, s, v, a = 0, b = 4) => { for (let h = a; h < b; h++) pat(k, h, p, s, v); };
  const open = (k, half, step, v) => D(k * turn + half * 2 * ch + step * u, 'hat', v, { open: 1 });

  // 0  piano alone
  piano(0, .46);
  // 1-4  the canon: violin, then flute, then choir, each one turn behind the last
  piano(1, .44); line(1, 'strings', 'a', 0, .6);
  piano(2, .42); bass(2, .5); line(2, 'strings', 'b', 0, .58); line(2, 'winds', 'a', 12, .5, { x: { kind: 'flute' } }); pad(2, .3, { thin: 1 }); loop(2, 'ride', 'o... .... o... ....', .5, 2, 4);
  piano(3, .36); arp(3, .5); bass(3, .62, 'half'); line(3, 'strings', 'c', 0, .62); line(3, 'winds', 'b', 12, .46, { x: { kind: 'flute' } }); line(3, 'vocals', 'a', 0, .62); pad(3, .32, { thin: 1 });
  loop(3, 'kick', 'x... .... x.o. ....', .62); loop(3, 'hat', 'o.-. o.-. o.-. o.-.', .62); loop(3, 'snare', '.... .... .... ....', 1); D(3 * turn, 'crash', .42); pat(3, 3, 'snare', '.... .... ..-- -ooo', .8);
  piano(4, .36, { noBass: 1 }); arp(4, .54); bass(4, .7, 'push'); line(4, 'strings', 'd', 0, .66); line(4, 'winds', 'c', 12, .46, { x: { kind: 'flute' }, top: 93 }); line(4, 'vocals', 'b', 12, .6); pad(4, .36); bell(4, .36, [[0, 2], [4, 1]]);
  loop(4, 'kick', 'X... ..x. x.x. ....', .74); loop(4, 'snare', '.... X..- .-.. X...', .66); loop(4, 'hat', 'x.o. x.o. x.o. x.o.', .7); D(4 * turn, 'crash', .6); pat(4, 3, 'tom1', '.... .... xx.. ....', .8); pat(4, 3, 'tom2', '.... .... ..xx ....', .82); pat(4, 3, 'floor', '.... .... .... xxXX', .86);
  // 5-6  the whole band: piano leads, then the violin
  chug(5, .74); bass(5, .86, 'drive'); line(5, 'strings', 'e', 0, .84); piano(5, .6, { still: 1, oct: 1 }); line(5, 'vocals', 'a', 0, .74); pad(5, .4);
  loop(5, 'kick', 'X..x ..X. x.X. ....', .95); loop(5, 'snare', '.... X..- .-.. X..-', .95); loop(5, 'hat', 'x.o. x.o. x.o. x.o.', .9); for (const h of [0, 2]) D(5 * turn + h * 2 * ch, 'crash', h ? .7 : .95); for (const h of [1, 3]) open(5, h, 14, .6);
  chug(6, .76); bass(6, .88, 'drive'); line(6, 'piano', 'f', 0, .86); line(6, 'piano', 'f', -12, .6); line(6, 'strings', 'd', 0, .7); line(6, 'vocals', 'b', 12, .74); pad(6, .44); line(6, 'winds', 'a', 12, .42, { x: { kind: 'flute' } });
  loop(6, 'kick', 'X..x ..X. x.X. ..x.', .95); loop(6, 'snare', '.... X..- .-.. X..-', .95, 0, 3); pat(6, 3, 'snare', '.... X..- xoox XxXX', .95); loop(6, 'ride', 'x.o. x.o. x.o. x.o.', .8, 0, 3); D(6 * turn, 'crash', .95); D(6 * turn + 4 * ch, 'crash', .72); pat(6, 3, 'hat', 'x.o. x.o. .... ....', .8);
  // 7  it all drops away: bells carry the tune over held strings
  D(7 * turn, 'crash', .6); D(7 * turn, 'kick', .7); line(7, 'mallets', 'c', 12, .5, { top: 91 }); pad(7, .4); line(7, 'winds', 'a', 0, .5, { x: { kind: 'flute' } }); piano(7, .3, { still: 1, a: 4 }); bass(7, .4);
  // 8  and gathers again
  piano(8, .44, { fast: 1 }); arp(8, .56); bass(8, .66, 'half'); line(8, 'vocals', 'a', 0, .72); line(8, 'strings', 'b', 12, .6); pad(8, .42); loop(8, 'kick', 'x... x... x... x...', .7); pat(8, 2, 'snare', 'o-o- o-o- o-o- o-o-', .7); pat(8, 3, 'snare', 'oooo oooo xxxx xxXX', .86); pat(8, 2, 'floor', 'x... x... x... x...', .5); pat(8, 3, 'floor', 'x.x. x.x. x.x. x.x.', .6); bell(8, .34, [[0, 2], [2, 1], [4, 0], [6, 1]]);
  // 9-10  the fast variation: guitar, then violin over everything
  chug(9, .6, { ring: 1 }); bass(9, .9, 'drive'); line(9, 'guitar', 'g', 0, .92, { x: { drive: 1, lead: 1 } }); line(9, 'vocals', 'b', 12, .8); pad(9, .5, { high: 1 }); piano(9, .56, { still: 1, oct: 1 });
  loop(9, 'kick', 'X.x. ..X. x.X. ..x.', .97); loop(9, 'snare', '.... X..- .-.. X..-', .97); loop(9, 'ride', 'x.o. x.o. x.o. x.o.', .86); for (const h of [0, 1, 2]) D(9 * turn + h * 2 * ch, 'crash', h ? .6 : 1);
  chug(10, .78); bass(10, .92, 'drive'); line(10, 'strings', 'g', 12, .86); line(10, 'piano', 'f', 0, .74); line(10, 'vocals', 'a', 0, .84); pad(10, .46);
  loop(10, 'kick', 'X.x. ..X. x.X. x.x.', .98, 0, 3); loop(10, 'snare', '.... X..- .-.. X..o', .98, 0, 3); pat(10, 3, 'kick', 'X... X... X... X...', .9); pat(10, 3, 'snare', 'X..o X.xx oxXx XXXX', .98); loop(10, 'ride', 'x.o. x.o. x.o. x.o.', .86); D(10 * turn, 'crash', 1); D(10 * turn + 4 * ch, 'crash', .85);
  // 11  the theme once more, broad, slowing into  12  home
  chug(11, .64, { ring: 1 }); bass(11, .86, 'half'); line(11, 'vocals', 'a', 0, .92); line(11, 'strings', 'a', 12, .82); line(11, 'winds', 'b', 12, .5, { x: { kind: 'flute' } }); pad(11, .52); piano(11, .6, { fast: 1, oct: 1 }); bell(11, .4, [[0, 2], [2, 1], [4, 0], [6, 1]]); loop(11, 'kick', 'X... .... X... ....', .9); loop(11, 'snare', '.... .... X... ....', .9, 0, 3); loop(11, 'ride', 'x... x... x... x...', .8); D(11 * turn, 'crash', 1); D(11 * turn + 4 * ch, 'crash', .8); pat(11, 3, 'floor', '.... .... x.x. xxxx', .8); pat(11, 3, 'snare', '.... .... .... oxxX', .8);
  { const t = 12 * turn, H = 6; add('bass', t, H, 38, .84); for (const p of P('D3 A3 D4')) add('guitar', t, H, p, .6, { drive: 1, wide: 1 }); P('D2 A2 D3 F#3 A3 D4 F#4 A4 D5').forEach((p, i) => add('piano', t + i * .045, H, p, .62)); for (const p of P('D3 A3 F#4 D5')) add('strings', t, H, p, .5, { pad: 1, leg: 1 }); add('strings', t, H, pitch('F#5'), .6, { leg: 1 }); add('winds', t, H * .8, pitch('A5'), .44, { kind: 'flute' }); N.push({ inst: 'vocals', t, d: H * .85, p: 74, v: .86, leg: 1 }); P('D5 F#5 A5 D6 F#6').forEach((p, i) => add('mallets', t + .1 + i * .17, .5, p, .42)); D(t, 'kick', .95); D(t, 'crash', .95); }
  // the last turn broadens: time stretches by up to a third over its final two chords
  const A = 11 * turn + 6 * ch, B = 12 * turn, E = .34, rub = t => t < 3 * turn ? .05 * Math.sin(Math.PI * t / (2 * ch)) ** 2 * Math.sin(Math.PI * t / (3 * turn)) : 0, warp = t => t <= A ? t + rub(t) : t <= B ? t + E * (t - A) ** 2 / (2 * (B - A)) : B + E * (B - A) / 2 + (t - B); for (const n of N) { const e = warp(n.t + n.d); n.t = warp(n.t); n.d = e - n.t; }
  for (const n of N) if (n.inst === 'vocals') n.silent = 1; N.sort((a, c) => a.t - c.t); linkVocals(N);
  return { grid: true, title: 'Canon in D', sub: 'Full band, arr. Claude', bpm, dur: warp(12 * turn) + 7.4, notes: N };
}

// A vocal note that runs straight into the next one is a slide
function linkVocals(N) { const V = N.filter(n => n.inst === 'vocals'); V.forEach((n, i) => { const x = V[i + 1]; if (x && x.t - n.t - n.d < .05) { n.next = x; n.d = Math.max(.03, x.t - n.t); x.from = n.p; } n.vowel = (i * 7 + n.p) % 3; }); }

/* ───────── 合成器：全部先算成缓冲，再交给 Web Audio ───────── */
const cache = new Map();
const f0 = p => 440 * 2 ** ((p - 69) / 12);
function buf(key, sec, fill) {
  if (!cache.has(key)) { const b = new AudioBuffer({ length: Math.ceil(sec * SR), sampleRate: SR, numberOfChannels: 1 }); fill(b.getChannelData(0)); cache.set(key, b); }
  return cache.get(key);
}
function pianoBuf(p) {
  return buf('p' + p, Math.max(1.2, 5 - (p - 21) * .042), x => {
    const f = f0(p), B = 7e-5 * 2 ** ((p - 48) / 12), low = Math.max(0, (60 - p) / 40);
    for (let n = 1; n <= 22; n++) {
      const fn = n * f * Math.sqrt(1 + B * n * n); if (fn > 15000) break;
      const amp = Math.abs(Math.sin(Math.PI * n / 8.3)) * n ** (-1.05 + low * .35) * Math.exp(-n * .07), tau = (3.2 - (p - 21) * .028) / (1 + .22 * n);
      for (const [det, g] of [[-.35, .5], [.4, .5]]) {              // 双弦微失谐
        const w = 2 * Math.PI * (fn + det * n ** .5) / SR, c = 2 * Math.cos(w), d1 = Math.exp(-1 / (SR * tau * .28)), d2 = Math.exp(-1 / (SR * tau));
        let a = 0, s = Math.sin(w), e1 = amp * g * .62, e2 = amp * g * .38;
        for (let i = 0; i < x.length; i++) { x[i] += a * (e1 + e2); const t = c * s - a; a = s; s = t; e1 *= d1; e2 *= d2; }
      }
    }
    for (let i = 0, y = 0; i < SR * .03; i++) { y += .25 * (Math.random() * 2 - 1 - y); x[i] += y * .5 * Math.exp(-i / (SR * .006)); }
    finish(x, .8, .0015);
  });
}
function pluckBuf(p, kind) {
  return buf(kind + p, kind === 'b' ? 2.2 : 2.8, x => {
    const f = f0(p), per = SR / f - .5, L = Math.floor(per), fr = per - L, d = new Float32Array(L + 1);
    for (let i = 0, y = 0; i <= L; i++) { y += (kind === 'b' ? .25 : .7) * (Math.random() * 2 - 1 - y); d[i] = y; }
    const pp = Math.floor(L * .17), c = d.slice(); for (let i = 0; i <= L; i++) d[i] = c[i] - c[(i + pp) % (L + 1)] * .8;   // 拨弦位置
    const damp = kind === 'b' ? .996 : .9975 - Math.max(0, p - 60) * .00006; let k = 0, last = 0;
    for (let i = 0; i < x.length; i++) { const a = d[k], n = d[(k + 1) % (L + 1)], v = a * fr + n * (1 - fr); x[i] = v; d[k] = damp * (.5 * v + .5 * last); last = v; k = (k + 1) % (L + 1); }
    if (kind === 'b') for (let i = 0; i < x.length; i++) x[i] = x[i] * .8 + .55 * Math.sin(2 * Math.PI * f * i / SR) * Math.exp(-i / (SR * .9));
    finish(x, .8, .002);
  });
}
function malletBuf(p) { return buf('m' + p, 2.4, x => { const f = f0(p); for (const [r, a, t] of [[1, 1, .75], [3.93, .32, .28], [9.2, .12, .09], [2.0, .06, .5]]) { if (f * r > 16000) continue; const w = TAU_ * f * r / SR; for (let i = 0; i < x.length; i++) x[i] += a * Math.sin(w * i) * Math.exp(-i / (SR * t)); } for (let i = 0; i < 500; i++) x[i] += (Math.random() * 2 - 1) * .12 * Math.exp(-i / 90); finish(x, .8, .001); }); }
const TAU_ = Math.PI * 2;
function drumBuf(k) {
  const len = { kick: .5, snare: .45, hat: .14, open: .6, tom1: .6, tom2: .7, floor: .9, crash: 2.6, ride: 1.6 }[k];
  return buf('d' + k, len, x => {
    const nz = () => Math.random() * 2 - 1, metal = [2.0, 3.01, 4.17, 5.43, 6.79, 8.21]; let ph = 0, lp = 0, hp = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR; let v = 0;
      if (k === 'kick') { ph += 2 * Math.PI * (46 + 130 * Math.exp(-t / .028)) / SR; v = Math.sin(ph) * Math.exp(-t / .15) + nz() * .35 * Math.exp(-t / .004); }
      else if (k === 'snare') { const n = nz(); hp = n - (lp += .12 * (n - lp)); v = hp * .75 * Math.exp(-t / .1) + (Math.sin(2 * Math.PI * 188 * t) + .6 * Math.sin(2 * Math.PI * 331 * t)) * .5 * Math.exp(-t / .07); }
      else if (/tom|floor/.test(k)) { const f = { tom1: 168, tom2: 128, floor: 88 }[k]; ph += 2 * Math.PI * f * (1 + .5 * Math.exp(-t / .04)) / SR; v = Math.sin(ph) * Math.exp(-t / (len * .28)) + nz() * .18 * Math.exp(-t / .012); }
      else { const n = nz(); hp = n - (lp += .62 * (n - lp)); let m = 0; for (const r of metal) m += Math.sign(Math.sin(2 * Math.PI * (k === 'ride' ? 590 : 480) * r * t)); m /= 6;
        const tau = { hat: .032, open: .2, crash: .75, ride: .5 }[k]; v = (hp * (k === 'ride' ? .45 : 1) + m * (k === 'ride' ? .28 : .16)) * Math.exp(-t / tau) + (k === 'ride' ? .35 * Math.sin(2 * Math.PI * 3150 * t) * Math.exp(-t / .16) : 0); }
      x[i] = v;
    }
    if (/hat|open|crash|ride/.test(k)) for (let q = 0; q < 2; q++) { let a = 0, y = 0; for (let i = 0; i < x.length; i++) { y = .62 * (y + x[i] - a); a = x[i]; x[i] = y; } }
    finish(x, .85, .0004);
  });
}
function finish(x, peak, att) {
  let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); const g = peak / (m || 1), A = att * SR, R = Math.min(x.length, SR * .06);
  for (let i = 0; i < x.length; i++) x[i] *= g * Math.min(1, i / A) * Math.min(1, (x.length - i) / R);
}

/* ───────── recorded instruments: one MP3 per instrument, a click at 50 ms marks the origin whatever the decoder adds ───────── */
const BANK = { z: null, job: null };
function loadBank(base = './sound/') {
  return BANK.job ||= (async () => { const C = new OfflineAudioContext(2, 64, 48000), idx = await (await fetch(base + 'index.json')).json(), out = {};
    await Promise.all(Object.keys(idx).map(async k => { const r = await fetch(`${base}${k}.mp3`); if (!r.ok) throw Error(k); const b = await C.decodeAudioData(await r.arrayBuffer()), ch = [...Array(b.numberOfChannels)].map((_, c) => b.getChannelData(c)), S = b.sampleRate; let o = 0; while (o < S && Math.abs(ch[0][o]) < .4) o++; if (o >= S) throw Error(k + ' has no marker');
      out[k] = idx[k].map(([p, l, at, d, ls, le]) => { const q = Math.round(d * S), s = o + Math.round(at * S), z = C.createBuffer(ch.length, q, S); ch.forEach((x, c) => z.copyToChannel(x.subarray(s, s + q), c)); return { p, l, d, ls, le, z }; }); }));
    return BANK.z = out; })().catch(e => { BANK.job = null; console.warn('recorded instruments not loaded', e); return null; });
}
class Band {
  constructor(ctx) {
    this.ctx = ctx; this.live = new Set();
    const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; }, F = (t, f, q = .7, g = 0) => { const n = ctx.createBiquadFilter(); n.type = t; n.frequency.value = f; n.Q.value = q; n.gain.value = g; return n; };
    const chain = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n[0]; };
    this.master = G(.8);
    // master: rumble out, a little glue, a touch of air, then a limiter
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -20; glue.knee.value = 12; glue.ratio.value = 2; glue.attack.value = .025; glue.release.value = .22; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .09;
    this.tap = G(1); chain(this.master, F('highpass', 28), F('peaking', 320, .8, -1.5), F('peaking', 75, .8, -2), F('highshelf', 6500, .7, 3.5), glue, G(1.05), lim, G(.94), this.tap, ctx.destination);
    // hall: a handful of early reflections, then a tail whose treble dies first
    const rev = ctx.createConvolver(), R = ctx.sampleRate, ir = new AudioBuffer({ length: Math.ceil(R * 2.8), sampleRate: R, numberOfChannels: 2 })   /* must match the device rate */;
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c), pre = Math.round(R * .021); let lo = 0, hi = 0; for (const [ms, g] of [[11, .5], [17, .42], [23, .36], [31, .33], [41, .27], [53, .22], [67, .18]]) x[Math.round(R * (ms + c * 2.3 + (ms * 7 % 3)) / 1000)] += g * (c ^ (ms % 2) ? -1 : 1) * .55; for (let i = pre; i < x.length; i++) { const t = (i - pre) / R, n = Math.random() * 2 - 1; lo += .09 * (n - lo); hi += .5 * (n - hi); x[i] += (lo * 2.1 * Math.exp(-t / .46) + (hi - lo) * .75 * Math.exp(-t / .27)) * Math.min(1, t / .03) * .62; } }
    rev.buffer = ir; rev.normalize = true; chain(rev, F('highpass', 180), G(1.5), this.master);
    this.bus = {};
    for (const [k, vol, send, pan] of [['piano', .8, .2, -.1], ['guitar', .7, .1, 0], ['bass', .8, .02, 0], ['drums', .9, .12, 0], ['vocals', .7, .42, 0], ['strings', .8, .32, 0], ['winds', .7, .34, .22], ['mallets', .6, .34, -.2], ['other', .9, 0, 0]]) {
      const g = G(1), lvl = G(vol), p = ctx.createStereoPanner(), s = G(send); p.pan.value = pan; chain(g, lvl, p, this.master); lvl.connect(s); s.connect(rev); this.bus[k] = g; g.level = lvl;
    }
    const sh = ctx.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const v = i / 1024 - 1; cv[i] = Math.tanh(v * 5 + .12) - Math.tanh(.12); } sh.curve = cv; sh.oversample = '2x';
    // Voice: a glottal saw through three shared vowel banks (ah, oh, eh)
    this.vowels = [[[820, 1, 9], [1260, .55, 10], [2850, .2, 12], [3700, .1, 14]], [[480, 1, 8], [880, .6, 9], [2700, .12, 12], [3500, .06, 14]], [[560, 1, 9], [1900, .42, 11], [2650, .25, 12], [3800, .1, 14]]].map(bank => { const i = G(1); for (const [fq, g, q] of bank) { const b = F('bandpass', fq, q * .55), o = G(g * 2.4); i.connect(b); b.connect(o); o.connect(this.bus.vocals); } const lo = F('lowpass', 420), o = G(.35); i.connect(lo); lo.connect(o); o.connect(this.bus.vocals); return i; });
    this.drive = G(.75); chain(this.drive, F('highpass', 110), sh, F('peaking', 750, .8, 3), F('lowpass', 3600), F('lowpass', 5200), G(.3), this.bus.guitar);
    // three amps: left and right rhythm, and a lead with an echo; a speaker cabinet is mostly a steep low-pass
    const amp = (gain, pan, out, hi) => { const a = G(gain), s = ctx.createWaveShaper(), t = ctx.createWaveShaper(), c1 = new Float32Array(2049), p = ctx.createStereoPanner(); for (let i = 0; i < 2049; i++) { const v = i / 1024 - 1; c1[i] = Math.tanh(v * 3.2 + .18) - Math.tanh(.18); } s.curve = t.curve = c1; s.oversample = t.oversample = '4x'; p.pan.value = pan; chain(a, F('highpass', 130), F('peaking', 800, .7, 4), s, F('highpass', 90), t, F('lowpass', hi, .9), F('lowpass', hi * 1.15, .6), F('peaking', 2300, 1, 3), F('peaking', 420, 1, -3), F('highpass', 85), G(out), p, this.bus.guitar); return a; };
    this.ampL = amp(1.1, -.82, .2, 4300); this.ampR = amp(1.1, .82, .2, 4000); this.lead = amp(1.9, .06, .26, 4700);
    { const d = ctx.createDelay(1), fb = G(.28), lp = F('lowpass', 2600), o = G(.2), e = G(1); this.leadWet = e; e.connect(d); d.delayTime.value = .45; d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(o); o.connect(this.bus.guitar); }
    this.vox = G(1); chain(this.vox, F('highpass', 170), F('peaking', 3000, .8, 2.5), F('highshelf', 6000, .7, 3), this.bus.vocals);
    this.keys = G(1); chain(this.keys, F('peaking', 260, .8, -3), F('peaking', 2600, .7, 4), F('highshelf', 3200, .7, 7), this.bus.piano);
    this.kit = G(1); chain(this.kit, F('peaking', 380, .9, -3), F('highshelf', 5500, .7, 4), this.bus.drums); this.boot = G(1); chain(this.boot, F('peaking', 80, .9, -3.5), F('peaking', 320, 1, -4), F('peaking', 3600, 1, 9), this.bus.drums);
    this.bow = G(1); chain(this.bow, F('highpass', 120), F('peaking', 480, .8, -2), F('highshelf', 5200, .7, 3.5), this.bus.strings);
    this.low = G(1); chain(this.low, F('lowpass', 2600, .6), F('peaking', 90, .9, 2.5), F('peaking', 750, .9, 2), this.bus.bass);
    this.clean = G(.62); chain(this.clean, F('highpass', 90), F('peaking', 2600, .8, 3), F('lowpass', 7000), this.bus.guitar);
  }
  sing(n, when) {
    const { ctx } = this, g = ctx.createGain(), end = when + n.d, f = f0(n.p), a = n.from ? .02 : .035, os = [0, 7].map(c => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = c - 3; o.frequency.setValueAtTime(n.from ? f0(n.from) : f * .965, when); o.frequency.exponentialRampToValueAtTime(f, when + .05); return o; }), lfo = ctx.createOscillator(), dep = ctx.createGain();
    lfo.frequency.value = 5.6; dep.gain.setValueAtTime(0, when); if (n.d > .3) { dep.gain.setValueAtTime(0, when + .2); dep.gain.linearRampToValueAtTime(26, when + .5); } lfo.connect(dep); for (const o of os) { dep.connect(o.detune); o.connect(g); }
    const v = .2 * n.v; g.gain.setValueAtTime(n.from ? v * .55 : 0, when); g.gain.linearRampToValueAtTime(v, when + a); g.gain.setValueAtTime(v, Math.max(when + a, end - .02)); g.gain.linearRampToValueAtTime(n.next ? v * .5 : 0, end + (n.next ? .012 : .07)); g.gain.linearRampToValueAtTime(0, end + .08);
    g.connect(this.vowels[n.vowel || 0]); for (const o of [...os, lfo]) { o.start(when); o.stop(end + .1); this.live.add(o); o.onended = () => { this.live.delete(o); if (o === lfo) g.disconnect(); }; }
  }
  blow(n, when) {                                                // bowed strings and winds: shaped oscillators
    const { ctx } = this, bow = n.inst === 'strings', kind = n.kind || (bow ? 'bow' : 'reed'), g = ctx.createGain(), f = ctx.createBiquadFilter(), end = when + n.d, fq = f0(n.p), v = n.v ** 1.2 * (bow ? .13 : kind === 'flute' ? .3 : .15), at = Math.min(n.d * .4, bow ? .09 : .035), rel = bow ? .16 : .08;
    const os = (bow ? [-7, 0, 8] : kind === 'flute' ? [0] : [-3, 4]).map(c => { const o = ctx.createOscillator(); o.type = kind === 'flute' ? 'triangle' : kind === 'reed' ? 'square' : 'sawtooth'; o.frequency.value = fq; o.detune.value = c; o.connect(f); return o; }), lfo = ctx.createOscillator(), dep = ctx.createGain(); lfo.frequency.value = bow ? 5.8 : 5.1; dep.gain.setValueAtTime(0, when); if (n.d > .35) { dep.gain.setValueAtTime(0, when + .18); dep.gain.linearRampToValueAtTime(bow ? 14 : 10, when + .5); } lfo.connect(dep); for (const o of os) dep.connect(o.detune);
    f.type = 'lowpass'; const top = Math.min(9000, fq * (bow ? 6 : kind === 'brass' ? 7 : 5) + 900 * n.v); f.frequency.setValueAtTime(fq * 1.6, when); f.frequency.linearRampToValueAtTime(top, when + at * 1.6); f.frequency.setTargetAtTime(top * .7, when + at * 2, .3);
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(v, when + at); g.gain.setValueAtTime(v, Math.max(when + at, end - .02)); g.gain.linearRampToValueAtTime(0, end + rel); f.connect(g); g.connect(this.bus[n.inst]); for (const o of [...os, lfo]) { o.start(when); o.stop(end + rel + .02); this.live.add(o); o.onended = () => { this.live.delete(o); if (o === lfo) g.disconnect(); }; }
  }
  // one recorded note: nearest sample, tuned, looped while it lasts
  zone(k, p, l, step = 0) { const Z = BANK.z[k]; let b = null, d = 1e9; for (const z of Z) { const e = typeof p === 'string' ? (z.p === p ? 0 : 1e6) : Math.abs(z.p - p) + (z.p < p ? .3 : 0), q = e + (l != null && z.l !== l ? 50 : 0); if (q < d - 1e-9) { d = q; b = z; } } if (typeof p === 'string') { const s = Z.filter(z => z.p === p && z.l === b.l); return s[step % s.length]; } return b; }
  voice(z, p, when, d, g, { off = 0, att = .002, rel = .12, out, lp, cents = 0, pan } = {}) {
    const { ctx } = this, s = ctx.createBufferSource(), e = ctx.createGain(); s.buffer = z.z; if (typeof p === 'number') s.playbackRate.value = 2 ** ((p - z.p + cents / 100) / 12); if (z.le) { s.loop = true; s.loopStart = z.ls; s.loopEnd = z.le; }
    let tail = s; if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .5; f.frequency.value = lp; s.connect(f); tail = f; } tail.connect(e); let last = e; if (pan != null) { const q = ctx.createStereoPanner(); q.pan.value = pan; e.connect(q); last = q; } last.connect(out);
    const end = when + Math.max(d, att + .01); e.gain.setValueAtTime(0, when); e.gain.linearRampToValueAtTime(g, when + att); if (d < 1e6) { e.gain.setValueAtTime(g, end); e.gain.setTargetAtTime(0, end, rel / 3); s.start(when, off); s.stop(end + rel * 2.2); } else s.start(when, off);
    this.live.add(s); s.onended = () => { this.live.delete(s); last.disconnect(); }; return e;
  }
  sampled(n, when) {
    const B = this.bus, v = n.v, k = n.inst, fast = n.d < .2;
    if (k === 'piano') { const mix = clamp01((v - .42) / .36), vol = .95 * v ** 1.5 * (n.g || 1); for (const [l, g] of [[0, Math.cos(mix * Math.PI / 2)], [1, Math.sin(mix * Math.PI / 2)]]) if (g > .05) this.voice(this.zone('piano', n.p, l), n.p, when, n.d, vol * g, { out: this.keys, rel: .32, att: .0015, lp: 1800 + 15000 * v ** 1.3 }); }
    else if (k === 'guitar') { const l = v > .6 || n.drive ? 1 : 0; if (n.lead) { const e = this.voice(this.zone('guitar', n.p, 1), n.p, when, n.d, .9 * v, { out: this.lead, rel: .05, off: n.leg ? .012 : 0, att: .004 }); e.connect(this.leadWet); } else if (n.drive) { const z = this.zone('guitar', n.p, 1); this.voice(z, n.p, when, n.d, .5 * v, { out: this.ampL, rel: .06 }); this.voice(z, n.p, when + .013, n.d, .5 * v, { out: this.ampR, rel: .06, cents: 7, off: .004 }); } else this.voice(this.zone('guitar', n.p, l), n.p, when, n.d, 1.15 * v ** 1.3, { out: B.guitar, rel: .25, lp: 2500 + 7000 * v, pan: .32 }); }
    else if (k === 'bass') this.voice(this.zone('bass', n.p), n.p, when, n.d, 1.05 * v ** 1.2, { out: this.low, rel: .09 });
    else if (k === 'mallets') this.voice(this.zone('glock', n.p), n.p, when, 1e9, 1.5 * v ** 1.1 * (n.g || 1), { out: B.mallets });
    else if (k === 'drums') { const name = n.open ? 'open' : n.rim ? 'rim' : n.p; if (name === 'hat' && this.opened) { this.opened.gain.setTargetAtTime(0, when, .02); this.opened = null; } const e = this.voice(this.zone('drums', name, v < .5 && /snare|hat/.test(name) ? 0 : 1, this.rr = (this.rr || 0) + 1), name, when, 1e9, { kick: .86, snare: .82, rim: .5, hat: .46, open: .42, tom1: .62, tom2: .66, floor: .74, crash: .62, ride: .52 }[name] * v ** 1.25, { out: name === 'kick' ? this.boot : this.kit, att: n.roll ? .035 : .0005, lp: name === 'kick' ? 0 : n.roll ? 2200 + 11000 * v : 7000 + 14000 * v }); if (n.open) this.opened = e; }
    else if (k === 'strings') { const low = n.p < 59 || n.cello, sect = n.pad || low; if (sect) this.voice(this.zone(low ? 'cello' : 'vsec', n.p), n.p, when, n.d, (n.cello ? .85 : .5) * v, { out: this.bow, att: n.det ? .03 : n.grow ? n.d * .93 : n.cello ? .07 : n.leg ? .14 : .1, off: n.leg ? .12 : n.det ? .06 : 0, rel: n.rel || (n.det ? .16 : .34), pan: low ? .35 : -.3 }); else this.voice(this.zone('violin', n.p), n.p, when, n.d + (fast ? .01 : .03), 1.05 * v, { out: this.bow, off: fast ? .11 : n.leg ? .07 : 0, att: fast ? .012 : n.leg ? .035 : .03, rel: fast ? .07 : .2, lp: 3200 + 9000 * v, pan: -.16 }); }
    else if (k === 'winds') this.voice(this.zone('flute', n.p), n.p, when, n.d + .02, .9 * v, { out: B.winds, off: n.leg ? .09 : 0, att: n.leg ? .03 : .02, rel: .14 });
    else if (k === 'vocals') { const o = { out: this.vox, off: n.leg || n.from ? .1 : 0, att: n.d < .25 ? .03 : .09, rel: .3 }; this.voice(this.zone('choir', n.p), n.p, when, n.d, .62 * v, o); if (n.p > 62) this.voice(this.zone('choir', n.p - 12), n.p - 12, when, n.d, .4 * v, { ...o, cents: 4 }); }
  }
  play(n, when = this.ctx.currentTime) {
    if (n.silent) return;      // a line that only travels the outer ring
    if (BANK.z && !(n.inst === 'winds' && n.kind !== 'flute') && !(n.inst === 'mallets' && n.p < 60)) return this.sampled(n, when);
    if (n.inst === 'vocals') return this.sing(n, when); if (n.inst === 'strings' || n.inst === 'winds') return this.blow(n, when);
    const { ctx } = this, s = ctx.createBufferSource(), g = ctx.createGain(); let out = this.bus[n.inst], vol = n.v ** 1.4, end = when + n.d, rel = .12;
    if (n.inst === 'piano') {
      const base = Math.round(n.p / 3) * 3; s.buffer = pianoBuf(base); s.playbackRate.value = 2 ** ((n.p - base) / 12);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 + 9000 * n.v ** 1.6 + (n.p - 21) * 25; s.connect(f); f.connect(g); vol *= .55;
    } else if (n.inst === 'guitar') { s.buffer = pluckBuf(n.p, 'g'); s.connect(g); out = n.drive ? this.drive : this.clean; vol *= .6; rel = .07; }
    else if (n.inst === 'mallets') { const base = Math.round(n.p / 4) * 4; s.buffer = malletBuf(base); s.playbackRate.value = 2 ** ((n.p - base) / 12); s.connect(g); vol *= .5; end = Infinity; }
    else if (n.inst === 'bass') { s.buffer = pluckBuf(n.p, 'b'); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500 + 1600 * n.v; s.connect(f); f.connect(g); vol *= .8; rel = .06; }
    else { s.buffer = drumBuf(n.open ? 'open' : n.p); s.connect(g); vol *= { kick: 1, snare: .8, hat: .3, tom1: .8, tom2: .8, floor: .9, crash: .42, ride: .3 }[n.p]; end = Infinity; }
    g.gain.setValueAtTime(vol, when); s.start(when);
    if (end < Infinity) { g.gain.setValueAtTime(vol, end); g.gain.setTargetAtTime(0, end, rel / 3); s.stop(end + rel * 2.5); }
    g.connect(out); this.live.add(s); s.onended = () => { this.live.delete(s); g.disconnect(); };
  }
  hush() { for (const s of this.live) { try { s.stop(); } catch { } } this.live.clear(); }
}

/* ───────── 标准 MIDI 文件 ───────── */
const GM = { 35: 'kick', 36: 'kick', 37: 'snare', 38: 'snare', 39: 'snare', 40: 'snare', 41: 'floor', 43: 'floor', 45: 'tom2', 47: 'tom2', 48: 'tom1', 50: 'tom1', 42: 'hat', 44: 'hat', 46: 'hat', 49: 'crash', 52: 'crash', 55: 'crash', 57: 'crash', 51: 'ride', 53: 'ride', 59: 'ride' };
function parseMidi(ab, title) {
  const v = new DataView(ab), str = o => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (ab.byteLength < 14 || str(0) !== 'MThd') throw Error('That is not a standard MIDI file.');
  const div = v.getUint16(12); if (div & 0x8000) throw Error('SMPTE-timed MIDI files are not supported yet.');
  const tempo = [], raw = []; let o = 8 + v.getUint32(4);
  while (o + 8 <= ab.byteLength) {
    const end = Math.min(ab.byteLength, o + 8 + v.getUint32(o + 4)); if (str(o) !== 'MTrk') { o = end; continue; }
    let i = o + 8, tick = 0, st = 0, vox = false; const first = raw.length; const prog = Array(16).fill(0), on = {}; const vl = () => { let x = 0, b; do { b = v.getUint8(i++); x = x << 7 | b & 127; } while (b & 128); return x; };
    while (i < end) {
      tick += vl(); let b = v.getUint8(i); if (b & 128) { st = b; i++; }
      if (st === 255) { const ty = v.getUint8(i++), l = vl(); if (ty === 3) { let s = ''; for (let q = 0; q < l; q++) s += String.fromCharCode(v.getUint8(i + q)); if (/vocal|voice|vox|sing|melody|lyric/i.test(s)) vox = true; } if (ty === 0x51) tempo.push([tick, v.getUint8(i) << 16 | v.getUint8(i + 1) << 8 | v.getUint8(i + 2)]); i += l; if (ty === 0x2f) break; continue; }
      if (st === 240 || st === 247) { const l = vl(); i += l; continue; }
      const h = st >> 4, ch = st & 15, a = v.getUint8(i++), c = h === 12 || h === 13 ? 0 : v.getUint8(i++), key = ch * 128 + a;
      if (h === 12) prog[ch] = a;
      else if (h === 9 && c) (on[key] ||= []).push(raw[raw.push({ a: tick, b: tick + div / 4, ch, p: a, v: c / 127, prog: prog[ch] }) - 1]);
      else if (h === 8 || h === 9) { const n = on[key]?.shift(); if (n) n.b = Math.max(tick, n.a + 1); }
    }
    if (vox) for (let q = first; q < raw.length; q++) raw[q].vox = true;
    o = end;
  }
  tempo.sort((a, b) => a[0] - b[0]); if (!tempo.length || tempo[0][0] > 0) tempo.unshift([0, 500000]);
  const map = []; let sec = 0; tempo.forEach(([t, us], i) => { if (i) sec += (t - tempo[i - 1][0]) * tempo[i - 1][1] / 1e6 / div; map.push([t, sec, us]); });
  const at = t => { let l = 0, r = map.length - 1; while (l < r) { const m = l + r + 1 >> 1; map[m][0] <= t ? l = m : r = m - 1; } return map[l][1] + (t - map[l][0]) * map[l][2] / 1e6 / div; };
  const notes = [];
  for (const n of raw) {
    const t = at(n.a), d = Math.max(.05, at(n.b) - t), base = { t, d, v: n.v };
    if (n.ch === 9) { const k = GM[n.p]; if (k) notes.push({ ...base, inst: 'drums', p: k, open: n.p === 46 }); }
    else if (n.vox || (n.prog >= 52 && n.prog <= 54) || n.prog === 85) notes.push({ ...base, inst: 'vocals', p: fold(n.p, 48, 88) });
    else if ((n.prog >= 8 && n.prog < 16) || n.prog === 46 || n.prog === 108 || n.prog === 112 || n.prog === 114) notes.push({ ...base, inst: 'mallets', p: fold(n.p, 60, 91) });
    else if ((n.prog >= 40 && n.prog < 52 && n.prog !== 47) || (n.prog >= 88 && n.prog < 96) || n.prog === 110) notes.push({ ...base, inst: 'strings', p: fold(n.p, 48, 93) });
    else if ((n.prog >= 56 && n.prog < 80) || n.prog === 109 || n.prog === 111) notes.push({ ...base, inst: 'winds', p: fold(n.p, 46, 93), kind: n.prog < 64 ? 'brass' : n.prog < 72 ? 'reed' : 'flute' });
    else if ((n.prog >= 24 && n.prog < 32) || (n.prog >= 104 && n.prog < 108)) notes.push({ ...base, inst: 'guitar', p: fold(n.p, 40, 85), drive: n.prog > 28 ? 1 : 0 });
    else if (n.prog >= 32 && n.prog < 40) notes.push({ ...base, inst: 'bass', p: fold(n.p, 28, 60) });
    else if (n.prog < 112) notes.push({ ...base, inst: 'piano', p: fold(n.p, 21, 108) });
  }
  if (!notes.length) throw Error('No notes found in that MIDI file.');
  notes.sort((a, b) => a.t - b.t); linkVocals(notes);
  const bpm = Math.round(6e7 / map[0][2]);
  return { grid: map.length === 1, title, sub: `MIDI · ${notes.length} notes · ${bpm} BPM`, bpm, dur: Math.max(...notes.map(n => n.t + n.d)) + 1.5, notes };
}
const fold = (p, a, b) => { while (p < a) p += 12; while (p > b) p -= 12; return p; };

/* ───────── 音频近似扒谱：在 Worker 里跑，函数必须自包含 ───────── */
function transcribe(x, sr, role) {
  const fft = N => {
    const co = new Float32Array(N / 2), si = new Float32Array(N / 2), rev = new Uint32Array(N), re = new Float32Array(N), im = new Float32Array(N), w = new Float32Array(N), bits = Math.log2(N);
    for (let i = 0; i < N / 2; i++) { co[i] = Math.cos(2 * Math.PI * i / N); si[i] = Math.sin(2 * Math.PI * i / N); }
    for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= (i >> b & 1) << bits - 1 - b; rev[i] = r; w[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N); }
    return (c, out) => {
      for (let i = 0; i < N; i++) { const j = rev[i], q = c - N / 2 + j; re[i] = q >= 0 && q < x.length ? x[q] * w[j] : 0; im[i] = 0; }
      for (let s = 2; s <= N; s <<= 1) for (let i = 0, h = s / 2, k = N / s; i < N; i += s) for (let j = 0; j < h; j++) { const a = i + j, b = a + h, cr = co[j * k], ci = -si[j * k], tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; }
      for (let i = 0; i < N / 2; i++) out[i] = Math.hypot(re[i], im[i]) * 4 / N;
    };
  };
  const peaks = (f, hop, k, floor, gap) => {
    const out = [], W = Math.round(.5 / hop); let sum = 0, mx = 0; const pre = new Float64Array(f.length + 1); for (let i = 0; i < f.length; i++) { pre[i + 1] = pre[i] + f[i]; mx = Math.max(mx, f[i]); }
    const srt = Float32Array.from(f).sort(), top = srt[Math.floor(srt.length * .985)] || mx;
    for (let i = 1; i < f.length - 1; i++) { const a = Math.max(0, i - W), b = Math.min(f.length, i + W); sum = (pre[b] - pre[a]) / (b - a); if (f[i] >= f[i - 1] && f[i] > f[i + 1] && f[i] > sum * k + top * floor) { const l = out.at(-1); if (l && (i - l[0]) * hop < gap) { if (f[i] > l[1]) out[out.length - 1] = [i, f[i]]; } else out.push([i, f[i]]); } }
    return out.map(([i, v]) => [i * hop, Math.min(1, .45 + .55 * v / top)]);
  };
  const notes = [], all = role === 'mix';
  if (role === 'vocals') {                                      // one voice: normalised autocorrelation, then split into notes
    const y = new Float32Array(x.length >> 1), s2 = sr / 2, H = Math.round(s2 / 100), W = 640, F = Math.floor((y.length - W - 200) / H), pit = new Float32Array(F), en = new Float32Array(F); for (let i = 0; i < y.length; i++) y[i] = (x[2 * i] + x[2 * i + 1]) / 2;
    const lo = Math.floor(s2 / 1050), hi = Math.ceil(s2 / 85); let mx = 0;
    for (let i = 0; i < F; i++) {
      const o = i * H; let e = 0; for (let j = 0; j < W; j++) e += y[o + j] ** 2; en[i] = Math.sqrt(e / W); mx = Math.max(mx, en[i]); if (en[i] < .012) continue;
      const nac = new Float32Array(hi + 2); let eb = 0; for (let j = 0; j < W; j++) eb += y[o + lo + j] ** 2; let best = 0;
      for (let L = lo; L <= hi; L++) { let c = 0; for (let j = 0; j < W; j += 2) c += y[o + j] * y[o + L + j]; nac[L] = 2 * c / Math.sqrt(e * eb + 1e-9); best = Math.max(best, nac[L]); eb += y[o + L + W] ** 2 - y[o + L] ** 2; }
      if (best < .62) continue; for (let L = lo + 1; L < hi; L++) if (nac[L] > best * .9 && nac[L] >= nac[L - 1] && nac[L] >= nac[L + 1]) { const a = nac[L - 1], b = nac[L], c = nac[L + 1]; pit[i] = 69 + 12 * Math.log2(s2 / (L + .5 * (a - c) / (a - 2 * b + c || 1)) / 440); break; }
    }
    const med = Float32Array.from(pit); for (let i = 3; i < F - 3; i++) { const q = [...pit.subarray(i - 3, i + 4)].filter(v => v).sort((a, b) => a - b); med[i] = q.length > 3 ? q[q.length >> 1] : 0; }
    let st = -1, sum = 0, cnt = 0, dev = 0; const mid = (a, b) => { const q = [...med.subarray(a, b)].filter(v => v).sort((c, d) => c - d); return q[q.length >> 1]; }, close = e => { if (st >= 0 && e - st >= 7) notes.push({ inst: 'vocals', t: st * H / s2 + .005, d: (e - st) * H / s2, p: Math.round(mid(st + (e - st > 14 ? 5 : 2), e)), v: Math.min(1, .45 + .55 * en[Math.min(F - 1, st + 4)] / mx) }); st = -1; };
    for (let i = 0; i < F; i++) {
      const p = med[i], ok = p && en[i] > mx * .05; if (!ok) { close(i); continue; } if (st < 0) { st = i; sum = p; cnt = 1; dev = 0; continue; }
      if (cnt < 5) { sum = p * (cnt + 1); cnt++; continue; } dev = Math.abs(p - sum / cnt) > .72 ? dev + 1 : 0; const re = i > 6 && i - st > 8 && en[i] > 2.3 * Math.min(en[i - 3], en[i - 5]) && en[i] > mx * .2; if (dev >= 5 || re) { const cut = i - (re ? 0 : 4); close(cut); st = cut; sum = p; cnt = 1; dev = 0; } else if (!dev) { sum += p; cnt++; }
    }
    close(F); return notes;
  }
  if (all || role === 'drums') {
    const N = 1024, H = Math.round(sr / 100), hop = H / sr, F = Math.floor(x.length / H), run = fft(N), bin = f => Math.round(f * N / sr), bands = [[35, 115], [160, 420], [1800, 5200], [7000, 10500]];
    const E = bands.map(() => new Float32Array(F)), m = new Float32Array(N / 2);
    for (let i = 0; i < F; i++) { run(i * H, m); bands.forEach(([a, b], k) => { let s = 0; for (let j = Math.max(1, bin(a)); j <= bin(b); j++) s += m[j] * m[j]; E[k][i] = Math.log10(1 + 3e4 * s); }); }
    const fl = E.map(e => { const o = new Float32Array(F); for (let i = 2; i < F; i++) o[i] = Math.max(0, e[i] - Math.min(e[i - 1], e[i - 2])); return o; });
    const sn = new Float32Array(F); for (let i = 1; i < F - 1; i++) sn[i] = Math.sqrt(Math.max(fl[1][i - 1], fl[1][i], fl[1][i + 1]) * fl[2][i]);
    const K = peaks(fl[0], hop, 1.6, .3, .09), S = peaks(sn, hop, 2.2, .6, .09), T = peaks(fl[3], hop, 1.3, .22, .07);
    const add = (p, a) => a.forEach(([t, v]) => notes.push({ inst: 'drums', p, t, d: .1, v }));
    add('kick', K); add('snare', S);
    for (const [t, v] of T) { const i = Math.round(t / hop), j = Math.min(F - 1, i + Math.round(.22 / hop)), sus = E[3][j] / (E[3][i] + 1e-6); notes.push({ inst: 'drums', p: v > .93 && sus > .72 ? 'crash' : 'hat', t, d: .1, v: v * .8 }); }
  }
  if (role !== 'drums') {
    // 起音用短窗(准)，音高用长窗(细)
    const n0 = 1024, h0 = Math.round(sr / 100), hop0 = h0 / sr, F0 = Math.floor(x.length / h0), r0 = fft(n0), m0 = new Float32Array(n0 / 2), P0 = 20, np = 84;
    const cfg = { bass: [['bass', 28, 55, 1, 40, 900]], guitar: [['guitar', 40, 80, 3, 120, 3000]], piano: [['piano', 36, 96, 4, 100, 5000]], other: [['piano', 48, 96, 3, 200, 5000]], vocals: [], mix: [['bass', 28, 46, 1, 40, 260], ['guitar', 47, 63, 2, 180, 900], ['piano', 64, 93, 3, 600, 3500]] }[role];
    const fx = cfg.map(() => new Float32Array(F0)), hist = [new Float32Array(n0 / 2), new Float32Array(n0 / 2)];
    for (let i = 0; i < F0; i++) { r0(i * h0, m0); const old = hist[i & 1]; cfg.forEach((c, k) => { let s = 0; for (let j = Math.max(1, Math.floor(c[4] * n0 / sr)); j <= c[5] * n0 / sr; j++) s += Math.max(0, Math.log1p(300 * m0[j]) - old[j]); fx[k][i] = s; }); for (let j = 0; j < n0 / 2; j++) old[j] = Math.log1p(300 * m0[j]); }
    const table = N => Array.from({ length: np }, (_, p) => [1, 2, 3, 4, 5, 6, 7].map(h => 440 * 2 ** ((p + P0 - 69) / 12) * h * N / sr)), tabs = { 4096: table(4096), 8192: table(8192) }, ffts = { 4096: fft(4096), 8192: fft(8192) }, hw = [1, .9, .75, .6, .45, .35, .3];
    const sal = (N, t) => { const m = new Float32Array(N / 2), S = new Float32Array(np); ffts[N](Math.round(t * sr), m); let mx = 0; for (let j = 0; j < N / 2; j++) mx = Math.max(mx, m[j] = Math.log1p(300 * m[j])); if (mx < .05) return S;
      const at = b => { const j = b | 0; return j + 1 < N / 2 ? m[j] + (m[j + 1] - m[j]) * (b - j) : 0; }, tab = tabs[N];
      for (let p = 0; p < np; p++) { let s = 0; for (let h = 0; h < 7; h++) { const b = tab[p][h]; const w = Math.max(2.5, b * .029); s += hw[h] * (at(b) - .5 * (at(Math.max(0, b - w)) + at(b + w))); } S[p] = Math.max(0, s) * (at(tab[p][0]) > mx * .12 ? 1 : .35); } return S; };
    cfg.forEach(([inst, a, b, k], c) => {
      const N = inst === 'bass' ? 8192 : 4096, on = peaks(fx[c], hop0, 1.3, .22, .08);
      on.forEach(([t, v], q) => {
        const lim = on[q + 1]?.[0] ?? F0 * hop0, S = sal(N, t + (inst === 'bass' ? .1 : .075)), r = S.slice(), old = inst === 'bass' ? null : sal(N, t - .09); let first = 0;
        for (let z = 0; z < k; z++) {
          let bp = -1, bv = 0; for (let p = a - P0; p <= Math.min(np - 1, b - P0); p++) { const s = old ? r[p] - .45 * old[p] : r[p]; if (s > bv) { bv = s; bp = p; } }
          if (bp < 0 || bv < Math.max(.12, first * .5)) break; first ||= bv;
          for (const d of [24, 19, 12]) if (bp - d >= a - P0 && r[bp - d] > bv * { bass: .42, guitar: .62, piano: .85 }[inst]) { bp -= d; break; }   // 倍音误判往下拉
          let e = 1; while (e < 14 && t + e * .14 < lim + 1 && sal(4096, t + .075 + e * .14)[bp] > S[bp] * .45) e++;
          notes.push({ inst, p: bp + P0, t, d: Math.max(.09, inst === 'piano' ? Math.min(e * .14, 2) : Math.min(e * .14, lim - t - .01)), v });
          for (const h of [0, 12, 19, 24, 28, 31, 34]) for (const s of [-1, 0, 1]) if (r[bp + h + s] !== undefined) r[bp + h + s] *= h ? .5 : 0;
        }
      });
    });
  }
  return notes;
}
async function analyse(buffer, role) {
  const sr = 22050, off = new OfflineAudioContext(1, Math.ceil(buffer.duration * sr), sr), s = off.createBufferSource(); s.buffer = buffer; s.connect(off.destination); s.start();
  const x = (await off.startRendering()).getChannelData(0); let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); if (m < 1e-4) return []; for (let i = 0; i < x.length; i++) x[i] /= m;
  let url;
  try {
    url = URL.createObjectURL(new Blob([`onmessage=e=>postMessage((${transcribe})(...e.data))`], { type: 'text/javascript' })); const w = new Worker(url);
    return await new Promise((ok, no) => { w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = e => { e.preventDefault(); no(e); }; w.postMessage([x, sr, role]); });
  } catch { return transcribe(x, sr, role); } finally { url && URL.revokeObjectURL(url); }
}
const roleOf = name => { const s = name.toLowerCase(); for (const [k, r] of [['drums', /drum|鼓/], ['bass', /bass|贝斯/], ['guitar', /guitar|吉他/], ['piano', /piano|钢琴/], ['vocals', /vocal|人声/], ['other', /other|其他/]]) if (r.test(s)) return k; return 'mix'; };

const clamp01 = x => Math.min(1, Math.max(0, x));
window.Engine = { loadBank, bank: BANK, linkVocals, SR, DRUMS, composeDemo, composeBox, composeCanon, composeCanonBand, Band, parseMidi, analyse, transcribe, roleOf };
})();
