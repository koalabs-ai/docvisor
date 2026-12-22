// koa-visor CLI core: static server bound to loopback + static-site copy. Node built-ins only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

export const name = '@koa-visor/cli';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.pdf': 'application/pdf',
};

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function listing(dir, urlPath) {
  const items = fs.readdirSync(dir, { withFileTypes: true })
    .map((e) => `<li><a href="${esc(path.posix.join(urlPath, e.name))}${e.isDirectory() ? '/' : ''}">${esc(e.name)}</a></li>`)
    .join('');
  return `<!doctype html><meta charset="utf-8"><title>koa visor</title><h1>koa visor</h1><ul>${items}</ul>`;
}

/**
 * Serve a file (its directory, that file as index) or a folder on 127.0.0.1.
 * Resolves to {server, port, close}. port 0 = random free port.
 */
export function startServer(target, { port = 0 } = {}) {
  const abs = path.resolve(target);
  const st = fs.statSync(abs);
  const root = st.isDirectory() ? abs : path.dirname(abs);
  const indexName = st.isDirectory() ? 'index.html' : path.basename(abs);
  const server = http.createServer((req, res) => {
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    } catch {
      res.writeHead(400).end('bad request');
      return;
    }
    if (rel.split('/').includes('..') || rel.includes('\0')) {
      res.writeHead(403).end('forbidden');
      return;
    }
    let p = path.join(root, rel);
    if (p !== root && !p.startsWith(root + path.sep)) {
      res.writeHead(403).end('forbidden');
      return;
    }
    try {
      let s = fs.statSync(p);
      if (s.isDirectory()) {
        const idx = path.join(p, rel === '/' ? indexName : 'index.html');
        if (fs.existsSync(idx)) {
          p = idx;
          s = fs.statSync(p);
        } else {
          res.writeHead(200, { 'content-type': TYPES['.html'] }).end(listing(p, rel.endsWith('/') ? rel : rel + '/'));
          return;
        }
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      resolve({
        server,
        port: server.address().port,
        close: () => new Promise((r) => { server.close(() => r()); server.closeAllConnections?.(); }),
      });
    });
  });
}

/** Copy a static site folder to out. Returns the number of files copied. */
export function build(folder, out) {
  const src = path.resolve(folder);
  const dst = path.resolve(out);
  if (!fs.statSync(src).isDirectory()) throw new Error('build: not a folder: ' + src);
  if (dst === src || dst.startsWith(src + path.sep)) throw new Error('build: out must be outside the source folder');
  fs.cpSync(src, dst, { recursive: true });
  let n = 0;
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(d, e.name)); else n++; } };
  walk(dst);
  return n;
}
