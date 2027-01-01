/* Repeater on this computer, with the six-part splitter.

     node tools/repeater_local.mjs --models <dir> [--port 8791] [--open --profile <dir>]

   Serves this repo on 127.0.0.1 only. The one thing it changes is `window.REPEATER` in misc/repeater/index.html, so the
   published page never asks for a model. The weights stay outside the repo (their licence is not settled) and are sent with
   `no-store`, so the browser keeps no second copy. --open starts Chrome or Edge with its whole profile, caches included,
   in the folder given by --profile. */
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i < 0 ? def : process.argv[i + 1]; };
const SITE = resolve(fileURLToPath(new URL('..', import.meta.url))), MODELS = resolve(arg('models', join(SITE, '..', 'models'))), PORT = +arg('port', 8791);
const HOME = 'https://miya9756.github.io/mingyang-song.github.io/', PAGE = '/misc/repeater/', OFF = 'window.REPEATER={split:false}', ON = "window.REPEATER={split:true,models:'/local/models/'}";
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

// a URL path inside `base`, or null when it points anywhere else
export function inside(base, path) { const f = resolve(base, '.' + sep + path); return f === base || f.startsWith(base + sep) ? f : null; }

const server = createServer(async (req, res) => {
  const no = (code, text) => { res.writeHead(code, { 'content-type': 'text/plain' }); res.end(text); };
  try {
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '')) return no(403, 'local only');      // another site's name pointed at this port
    if (req.method !== 'GET' && req.method !== 'HEAD') return no(405, 'GET only');
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/') { res.writeHead(302, { location: PAGE }); return res.end(); }
    const model = path.startsWith('/local/models/'); let file = model ? inside(MODELS, path.slice(14)) : inside(SITE, path.slice(1));
    if (!file || /[\\/]\.git([\\/]|$)/.test(file)) return no(403, 'no');
    if ((await stat(file)).isDirectory()) { if (!path.endsWith('/')) { res.writeHead(302, { location: path + '/' }); return res.end(); } file = join(file, 'index.html'); }
    const head = { 'content-type': TYPE[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'credentialless', 'cross-origin-resource-policy': 'same-origin' };      // isolation gives the small models several CPU threads
    if (path === PAGE || path === PAGE + 'index.html') { const html = await readFile(file, 'utf8'); if (!html.includes(OFF)) return no(500, `misc/repeater/index.html no longer contains "${OFF}"`); res.writeHead(200, head); return res.end(existsSync(join(SITE, 'index.html')) ? html.replace(OFF, ON) : html.replace(OFF, ON).replaceAll('href="../../"', `href="${HOME}"`)); }      // an installed copy has the player alone, without the rest of the site
    res.writeHead(200, { ...head, 'content-length': (await stat(file)).size }); if (req.method === 'HEAD') return res.end(); createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch (e) { no(e.code === 'ENOENT' ? 404 : 500, e.code === 'ENOENT' ? 'not found' : 'error'); }
});

function open(url) {
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean), exe = [...['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].flatMap(p => roots.map(r => join(r, p))), ...['Google Chrome', 'Microsoft Edge'].map(n => `/Applications/${n}.app/Contents/MacOS/${n}`), ...['google-chrome', 'google-chrome-stable', 'chromium', 'microsoft-edge'].map(n => '/usr/bin/' + n)].find(existsSync), profile = resolve(arg('profile', join(MODELS, '..', 'browser')));
  if (!exe) return console.log(`No Chrome or Edge found. Open ${url} yourself.`);
  spawn(exe, [`--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--force-high-performance-gpu', url], { detached: true, stdio: 'ignore' }).unref();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const url = `http://127.0.0.1:${PORT}${PAGE}`, go = () => { console.log(`Repeater: ${url}\nModels:   ${MODELS}\nClose this window to stop.`); if (process.argv.includes('--open')) open(url); };
  server.on('error', e => { if (e.code !== 'EADDRINUSE') throw e; console.log(`Port ${PORT} is taken, most likely by a Repeater that is already running.`); if (process.argv.includes('--open')) open(url); });
  server.listen(PORT, '127.0.0.1', go);
}
