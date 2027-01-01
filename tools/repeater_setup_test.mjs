// node --test tools/repeater_setup_test.mjs : the installer's parts that can go wrong quietly. Offline, a few seconds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLAYER, download, install, untar } from './repeater_setup.mjs';
import { convert, toHalf } from './repeater_convert.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'repeater-')); test.after(() => rmSync(dir, { recursive: true, force: true }));
const data = Buffer.from(Array.from({ length: 200000 }, (_, i) => i * 7 % 251)), sha = createHash('sha256').update(data).digest('hex'), quick = { sha, pause: 1, idle: 300 };
async function serve(answer, run) { const seen = [], s = createServer((q, r) => { seen.push(q.headers.range); answer(q, r, seen.length); }); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); try { return await run(`http://127.0.0.1:${s.address().port}/f`, seen); } finally { s.closeAllConnections(); s.close(); } }
const ranged = (q, r, upto) => { const from = +(q.headers.range?.match(/\d+/)?.[0] || 0); r.writeHead(from ? 206 : 200, { 'content-length': data.length - from }); if (upto) r.write(data.subarray(from, upto)); else r.end(data.subarray(from)); };

test('the installer fetches every file of the player', () => {
  for (const f of PLAYER) assert.ok(existsSync(join(ROOT, f)), f);
  const here = (d, o = []) => { for (const e of readdirSync(join(ROOT, d), { withFileTypes: true })) e.isDirectory() ? e.name !== 'local' && here(d + '/' + e.name, o) : o.push(d + '/' + e.name); return o; }; assert.deepEqual(here('misc/repeater').filter(f => !PLAYER.includes(f)), []);
});
test('a download that goes quiet is picked up where it stopped', () => serve((q, r, n) => ranged(q, r, n === 1 && 90000), async (url, seen) => { const f = join(dir, 'a'); await download(url, f, quick); assert.deepEqual(readFileSync(f), data); assert.equal(seen[1], 'bytes=90000-'); assert.ok(!existsSync(f + '.part')); }));
test('a server that ignores the range does not double the start', () => serve((q, r) => r.end(data), async url => { const f = join(dir, 'b'); writeFileSync(f + '.part', data.subarray(0, 5000)); await download(url, f, quick); assert.deepEqual(readFileSync(f), data); }));
test('a damaged file is fetched again, and never kept', () => serve((q, r, n) => n < 2 ? r.end('wrong') : ranged(q, r), async url => { const f = join(dir, 'c'); await download(url, f, quick); assert.deepEqual(readFileSync(f), data); }));
test('a missing file fails at once and names the address', () => serve((q, r) => { r.writeHead(404); r.end(); }, async (url, seen) => { await assert.rejects(download(url, join(dir, 'd'), quick), e => e.message.includes(url) && /404/.test(e.message)); assert.equal(seen.length, 1); }));
test('it refuses a folder that holds something else, or a checkout', async () => {
  const a = join(dir, 'mine'); mkdirSync(a); writeFileSync(join(a, 'thesis.txt'), 'x'); await assert.rejects(install(a, 'http://127.0.0.1:1/', () => { }), /already holds something else/); assert.deepEqual(readdirSync(a), ['thesis.txt']);
  const b = join(dir, 'git'); mkdirSync(join(b, 'site', '.git'), { recursive: true }); await assert.rejects(install(b, 'http://127.0.0.1:1/', () => { }), /git checkout/);
});
test('a file comes out of a tar whole', () => { const head = (n, l) => { const h = Buffer.alloc(512); h.write(n, 0); h.write(l.toString(8).padStart(11, '0'), 124); return h; }, pad = b => Buffer.concat([b, Buffer.alloc((512 - b.length % 512) % 512)]); const tar = Buffer.concat([head('x', 3), pad(Buffer.from('abc')), head('y/z', 700), pad(data.subarray(0, 700)), Buffer.alloc(1024)]); assert.deepEqual(untar(tar, 'y/z'), data.subarray(0, 700)); assert.throws(() => untar(tar, 'q'), /not in the package/); });

test('half precision rounds as IEEE 754 does', () => { for (const [x, h] of [[0, 0], [1, 0x3c00], [-2, 0xc000], [.5, 0x3800], [1 / 3, 0x3555], [1 + 2 ** -11, 0x3c00], [1 + 3 * 2 ** -11, 0x3c02], [2 ** -14, 0x0400], [3 * 2 ** -24, 3], [1e-12, 2], [-1e-12, 0x8002], [1e9, 0x70e2], [Infinity, 0x7c00]]) assert.equal(toHalf(x), h, `${x}`); });
const le = v => { const o = []; for (; v > 127; v >>= 7) o.push(v & 127 | 128); return [...o, v]; }, n = (f, v) => [...le(f * 8), ...le(v)], m = (f, b) => { b = typeof b === 'string' ? [...Buffer.from(b)] : b; return [...le(f * 8 + 2), ...le(b.length), ...b]; };
const node = (op, i, o, a = []) => m(1, [...i.flatMap(x => m(1, x)), ...o.flatMap(x => m(2, x)), ...m(4, op), ...a]), eq = s => m(5, [...m(1, 'equation'), ...m(4, s), ...n(20, 3)]), onnx = nodes => Buffer.from([...n(1, 8), ...m(7, [...nodes.flat(), ...m(5, [...n(2, 1), ...m(8, 'w'), ...m(9, [0, 0, 128, 63])]), ...m(11, m(1, 'x')), ...m(12, m(1, 'y'))])]);
test('attention becomes Transpose and MatMul, and the normalisation stays in full precision', () => {
  const src = onnx([node('Mul', ['x', 'w'], ['a']), node('ReduceL2', ['a'], ['b']), node('Div', ['a', 'b'], ['c']), node('Einsum', ['c', 'a'], ['d'], eq('b h i d, b h j d -> b h i j')), node('Einsum', ['d', 'a'], ['y'], eq('bhij,bhjd->bhid'))]), ops = h => Buffer.concat(convert(src, h)).toString('latin1');
  for (const h of [false, true]) { const s = ops(h); assert.ok(!s.includes('Einsum')); assert.equal(s.split('MatMul').length - 1, 2); assert.equal(s.split('Transpose').length - 1, 1); }
  assert.equal(ops(false).split('Cast').length - 1, 0); const s = ops(true); assert.ok(s.includes('a/1'), 'the normalisation reads a full-precision copy'); assert.ok(s.includes('c/10'), 'and its result goes back to half'); assert.ok(s.includes('y/half'), 'the output stays full');
});
test('another model is refused, not mangled', () => { assert.throws(() => convert(onnx([node('Mul', ['x', 'w'], ['y'])]), true), /not the export/); assert.throws(() => convert(Buffer.from('<html>sorry</html>'), true)); });
