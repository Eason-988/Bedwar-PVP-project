#!/usr/bin/env node
/*
 * dev.mjs - build once, serve dist/, and rebuild when src/ changes.
 * Zero dependencies. Usage: node scripts/dev.mjs [--port 5173] [--no-watch]
 */
import { createServer } from 'node:http';
import { readFile, stat, watch } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');
const DIST = join(ROOT, 'dist');
const args = process.argv.slice(2);
const portArg = args.indexOf('--port');
const PORT = Number(portArg >= 0 ? args[portArg + 1] : process.env.PORT || 5173);
const WATCH = !args.includes('--no-watch');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
};

function build() {
  return new Promise((res, rej) => {
    const p = spawn(process.execPath, [join(ROOT, 'scripts', 'build.mjs')], { stdio: 'inherit' });
    p.on('exit', (code) => (code === 0 ? res() : rej(new Error(`build exited with ${code}`))));
  });
}

await build();

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    let file = join(DIST, path || 'index.html');
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end('Forbidden'); return; }
    if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
});

server.listen(PORT, () => console.log(`\n  Voxel Bed Wars dev server: http://localhost:${PORT}\n`));

if (WATCH && existsSync(join(ROOT, 'src'))) {
  let timer = null;
  let building = false;
  (async () => {
    try {
      for await (const _ of watch(join(ROOT, 'src'), { recursive: true })) {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          if (building) return;
          building = true;
          try { await build(); console.log('  rebuilt'); }
          catch (e) { console.error('  build failed:', e.message); }
          finally { building = false; }
        }, 120);
      }
    } catch (e) {
      console.warn('  watch unavailable, edits will not rebuild automatically:', e.message);
    }
  })();
}
