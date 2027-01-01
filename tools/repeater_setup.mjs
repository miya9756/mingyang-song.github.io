/* Repeater on your own computer: installs the version that splits a song into six parts.

     node repeater_setup.mjs [--dir <folder>]

   Everything goes into one folder (./Repeater unless --dir says otherwise): the player, the models, the browser's own cache
   and a start file. Nothing else on the computer is touched, so deleting that folder removes it all. Run it again to update
   the player or to finish an interrupted download. Needs Node 20 or newer and nothing else.

   The models are not part of the site and are not passed on by it: each comes from the address its publisher put it at, and
   is checked against a known SHA-256. HF_ENDPOINT is honoured. --from <address> takes the player from another copy of the site. */
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { chmod, mkdir, open, readFile, readdir, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const HF = (process.env.HF_ENDPOINT || 'https://huggingface.co').replace(/\/$/, '');
export const PLAYER = ['assets/web_icon.png', 'LICENSE',
  ...['three.core.min.js', 'three.webgpu.min.js'].map(f => 'misc/museum/room/vendor/' + f),
  ...['index.html', 'watch.js', 'engine.js', 'bloom.js', 'split6.js', 'split6-worker.js'].map(f => 'misc/repeater/' + f),
  ...['index.json', 'bass.mp3', 'cello.mp3', 'choir.mp3', 'drums.mp3', 'flute.mp3', 'glock.mp3', 'guitar.mp3', 'piano.mp3', 'violin.mp3', 'vsec.mp3'].map(f => 'misc/repeater/sound/' + f),
  'tools/repeater_local.mjs', 'tools/repeater_convert.mjs'];
const EXPORT = { url: HF + '/elicwhite/bs-roformer-sw-6stem-onnx/resolve/a744f80957374e1735ad70fa122670b7961da8cc/bs_roformer_sw_6stem_fp16.onnx', sha: 'd3d2bac77a7023282cb5f35a5807179e34076b60589867b572275f1a8ec36444', size: 352778874 };
const ORT = { url: 'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz', size: 34e6 };
const SPLITTER = { 'bs6_16.onnx': '2d207ab8d973620b99910ae869cbbfa84cb65c84458f9f9af653efc1f3f25fe8', 'bs6_32.onnx': '4c085ab3500c1a55ea4355e20a60580347e78bb503efa894a2fa65c76ae052a9' };      // what repeater_convert.mjs makes of EXPORT; a changed converter needs new numbers
const RUNTIME = { 'ort.mjs': ['package/dist/ort.webgpu.bundle.min.mjs', 'c90275ffcd0e74e8929f527840ce9339399bfd45f11a74887e4b81a893907b70'], 'ort.wasm': ['package/dist/ort-wasm-simd-threaded.asyncify.wasm', 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec'] };
const SMALL = {
  'notes.onnx': { url: 'https://raw.githubusercontent.com/spotify/basic-pitch/dfb20ef559dff1792e11e022f3f0c7008c1dee6d/basic_pitch/saved_models/icassp_2022/nmp.onnx', sha: '2c3c1d144bfa61ad236e92e169c13535c880469a12a047d4e73451f2c059a0ec', size: 230444 },
  'tags.onnx': { url: HF + '/k2-fsa/sherpa-onnx-ced-small-audio-tagging-2024-04-19/resolve/afbf166bdf847d68f2adfe0c358be20d704c2289/model.int8.onnx', sha: 'ccb9f661014c047e5878a140eda1d816b5579a9ac32a196f062240872e32f489', size: 22626947 } };

const wait = ms => new Promise(r => setTimeout(r, ms)), mb = n => Math.round(n / 1e6);
const hash = async file => { const h = createHash('sha256'); for await (const b of createReadStream(file)) h.update(b); return h.digest('hex'); };
const good = async (file, sha) => existsSync(file) && await hash(file) === sha;
class Final extends Error { }      // trying again would not help

/* To `file`, through `file`.part. Picks up where an earlier run stopped, and tries again when the line goes quiet. */
export async function download(url, file, { sha, size = 0, label = '', tries = 5, idle = 30000, pause = 2000 } = {}) {
  const part = file + '.part'; let shown = 0;
  for (let n = 1; ; n++) {
    const stop = new AbortController(); let timer; const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(Error('no answer')), idle); };
    try {
      let have = existsSync(part) ? (await stat(part)).size : 0; alive();
      const r = await fetch(url, { signal: stop.signal, headers: have ? { range: `bytes=${have}-` } : {} });
      if (r.status === 416) { await r.body?.cancel(); await rm(part); throw Error('the partial file did not fit'); } if (!r.ok) throw new (r.status < 500 && r.status !== 429 && r.status !== 408 ? Final : Error)(`the server answered ${r.status}`);
      if (r.status !== 206) have = 0; const all = have + +(r.headers.get('content-encoding') ? 0 : r.headers.get('content-length')) || size, out = createWriteStream(part, { flags: have ? 'a' : 'w' }); let failed; out.on('error', e => { failed = e; stop.abort(e); });
      try { for await (const b of r.body) { alive(); if (!out.write(b)) await once(out, 'drain').catch(() => { }); have += b.length; if (label && performance.now() - shown > 250) { shown = performance.now(); process.stdout.write(`\r  ${label}  ${mb(have)} of ${mb(all)} MB   `); } } }
      finally { await new Promise(ok => { out.once('close', ok); out.end(); if (out.closed) ok(); }); }
      if (failed) throw new Final(failed.code === 'ENOSPC' ? 'the disk is full' : failed.message);
      if (sha && await hash(part) !== sha) { await rm(part); throw Error('the file arrived damaged'); }
      await rename(part, file); if (label) process.stdout.write(`\r  ${label}  done${' '.repeat(24)}\n`); return;
    } catch (e) { if (e instanceof Final || n >= tries) throw new Final(`Could not download ${url}\n  (${stop.signal.reason?.message || e.cause?.code || e.message})`); await wait(pause * n); } finally { clearTimeout(timer); }
  }
}

// one file out of an unpacked tar
export function untar(tar, name) {
  const s = (a, n) => tar.toString('utf8', a, a + n).split('\0')[0]; for (let p = 0; p + 512 <= tar.length;) { const size = parseInt(s(p + 124, 12), 8) || 0, pre = s(p + 345, 155); if ((pre ? pre + '/' : '') + s(p, 100) === name) return tar.subarray(p + 512, p + 512 + size); p += 512 + Math.ceil(size / 512) * 512; }
  throw new Final(`${name} is not in the package`);
}
async function save(file, chunks, sha) {      // written beside, checked, then put in place, so a half-written model never looks finished
  const f = await open(file + '.part', 'w'), h = createHash('sha256'); try { for (const c of chunks) { h.update(c); for (let o = 0; o < c.length;) o += (await f.write(c, o)).bytesWritten; } } finally { await f.close(); }
  if (h.digest('hex') !== sha) { await rm(file + '.part'); throw new Final(`${file} did not come out as expected`); } await rename(file + '.part', file);
}

async function player(from, site) {
  const got = await Promise.all(PLAYER.map(async f => { for (let n = 1; ; n++) try { const r = await fetch(new URL(f, from), { signal: AbortSignal.timeout(60000), cache: 'no-store' }); if (!r.ok) throw Error(`the server answered ${r.status}`); return [f, Buffer.from(await r.arrayBuffer())]; } catch (e) { if (n >= 4) throw new Final(`Could not download ${new URL(f, from)}\n  (${e.cause?.code || e.message})`); await wait(1000 * n); } }));
  for (const [f, b] of got) { await mkdir(dirname(join(site, f)), { recursive: true }); await writeFile(join(site, f), b); }      // only once all have arrived, so an update never leaves a mixture
}

const WIN = '@echo off\r\ntitle Repeater\r\ncd /d "%~dp0"\r\nnode site\\tools\\repeater_local.mjs --models models --profile browser --open\r\npause\r\n';
const NIX = '#!/bin/sh\ncd "$(dirname "$0")" && exec node site/tools/repeater_local.mjs --models models --profile browser --open\n';

export async function install(dir, from, say = console.log) {
  const site = join(dir, 'site'), models = join(dir, 'models'), at = f => join(models, f);
  if (existsSync(join(site, '.git'))) throw new Final(`${site} is a git checkout. Choose another folder with --dir.`);
  if (existsSync(dir) && (await readdir(dir)).length && !existsSync(join(site, 'misc', 'repeater'))) throw new Final(`${dir} already holds something else. Choose another folder with --dir.`);
  await mkdir(models, { recursive: true }); say(`Installing into ${dir}\n`);
  const miss = async list => { const o = []; for (const [f, sha] of list) if (!await good(at(f), sha)) o.push(f); return o; };
  const big = await miss(Object.entries(SPLITTER)), rt = await miss(Object.entries(RUNTIME).map(([f, v]) => [f, v[1]])), few = await miss(Object.entries(SMALL).map(([f, v]) => [f, v.sha]));
  const need = (big.length ? 1100e6 : 0) + (rt.length ? 70e6 : 0) + 40e6, disk = await statfs(dir), free = disk.bavail * disk.bsize; if (free < need) throw new Final(`Not enough space: this needs ${mb(need)} MB and ${mb(free)} MB are free.`);

  say('The player'); await player(from, site); say('  done');
  if (few.length || rt.length) say('Note finder, instrument recogniser and runtime');
  for (const f of few) await download(SMALL[f].url, at(f), { ...SMALL[f], label: f });
  if (rt.length) { const tgz = at('ort.tgz'); await download(ORT.url, tgz, { ...ORT, label: 'runtime' }); const tar = gunzipSync(await readFile(tgz)); for (const f of rt) await save(at(f), [untar(tar, RUNTIME[f][0])], RUNTIME[f][1]); await rm(tgz); }
  if (big.length) {
    say('The six-part splitter\n  Its publisher states no clear licence for the trained weights. Use it privately and do not pass it on.');
    const raw = at('export.onnx'); if (!await good(raw, EXPORT.sha)) { await rm(raw, { force: true }); await download(EXPORT.url, raw, { ...EXPORT, label: 'splitter' }); }
    const { convert } = await import(pathToFileURL(join(site, 'tools', 'repeater_convert.mjs'))), b = await readFile(raw); for (const f of big) await save(at(f), convert(b, f === 'bs6_16.onnx'), SPLITTER[f]); await rm(raw); say('  prepared for the graphics card');
  }
  const name = process.platform === 'win32' ? 'start.cmd' : process.platform === 'darwin' ? 'start.command' : 'start.sh'; await writeFile(join(dir, name), process.platform === 'win32' ? WIN : NIX); if (process.platform !== 'win32') await chmod(join(dir, name), 0o755); return join(dir, name);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
  try {
    if (+process.versions.node.split('.')[0] < 20) throw new Final(`This needs Node 20 or newer, and this is ${process.version}. Get it from https://nodejs.org`);
    const start = await install(resolve(arg('--dir') || 'Repeater'), arg('--from', 'https://miya9756.github.io/mingyang-song.github.io/')); console.log(`\nReady. To start it, open\n  ${start}`);
  } catch (e) { console.error(`\n${e instanceof Final ? e.message : e.stack}\n\nOnce that is sorted out, run the same command again. It carries on from where it stopped.`); process.exitCode = 1; }
}
