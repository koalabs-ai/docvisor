#!/usr/bin/env node
// maqueta still model.json [--view system] [--layout ring] [--role id] [--part id] --out a.png
// Writes a-1440.png and a-390.png: what a doc shows without WebGL or on paper.
// Serves the repository root on 127.0.0.1 (ES modules do not load from file://) and lets headless Chrome
// screenshot embed/index.html. STILL_CHROME names the browser (default: chromium). No dependencies.
import { execFile } from 'node:child_process';
import { readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { VIEWS } from '../src/model.js';
import { LAYOUTS } from '../src/layout.js';
import { validate } from './validate.mjs';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../../../', import.meta.url));
const SIZES = [[1440, 900], [390, 844]];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const PAGE = '/packages/maqueta/embed/index.html';
const MODEL = '/__still-model.json';
// embed.js writes its error into the page; without this a broken page would become a "good" still
const WATCH = `<script>new MutationObserver((_, o) => { const t = document.querySelector('main')?.textContent; if (t?.startsWith('Cannot draw')) { o.disconnect(); const x = new XMLHttpRequest(); x.open('POST', '/__fail', false); x.send(t); } }).observe(document, { subtree: true, childList: true });</script>`;
// Headless Chrome lays out a smaller viewport than the window (never narrower than 500), so size the page itself
const sized = (w, h) => `<style>html,body,main{width:${w}px!important;height:${h}px!important}</style>`;
const USAGE = 'usage: maqueta still model.json [--view system|role|part] [--layout ring|graph|layers] [--role id] [--part id] --out a.png';

const sizeOf = (width) => SIZES.find(([w]) => w === width) ?? [width, Math.round(width * 0.625)];

export function stillArgs(chrome, url, out, width) {
  const [, height] = sizeOf(width);
  return [chrome, '--headless', '--hide-scrollbars', '--force-device-scale-factor=1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--virtual-time-budget=10000', `--window-size=${width},${height}`, `--screenshot=${out}`, url];
}

function serve(model, failures) {
  return createServer((req, res) => {
    const send = (code, type, body) => { res.writeHead(code, { 'content-type': type }); res.end(body); };
    try {
      const { pathname, searchParams } = new URL(req.url, 'http://x');
      const path = decodeURIComponent(pathname);
      if (path === '/__fail') {
        let body = '';
        req.on('data', (d) => { body += d; });
        req.on('end', () => { failures.push(body.slice(0, 300)); send(204, 'text/plain'); });
        return;
      }
      if (path === MODEL) return send(200, TYPES['.json'], model);
      const file = resolve(root, `.${path}`);
      // only what the page needs: this package and three
      if (![`packages${sep}maqueta`, `node_modules${sep}three`].some((d) => file.startsWith(resolve(root, d) + sep))) return send(404, 'text/plain', 'no');
      const body = readFileSync(file);
      send(200, TYPES[extname(file)] || 'application/octet-stream', path === PAGE ? body.toString().replace('<main>', `${sized(...sizeOf(Number(searchParams.get('w'))))}${WATCH}<main>`) : body);
    } catch {
      send(404, 'text/plain', 'no');
    }
  });
}

export async function main(argv) {
  let values, positionals;
  try {
    const text = { type: 'string' };
    ({ values, positionals } = parseArgs({ args: argv[0] === 'still' ? argv.slice(1) : argv, allowPositionals: true, options: { view: text, layout: text, role: text, part: text, out: text } }));
  } catch (err) {
    console.error(`${err.message}\n${USAGE}`);
    return 1;
  }
  const { out, view = 'system', layout = 'ring', role, part } = values;
  if (positionals.length !== 1 || !out?.toLowerCase().endsWith('.png') || !VIEWS.includes(view) || !LAYOUTS.includes(layout)) {
    console.error(USAGE);
    return 1;
  }
  let model;
  try {
    model = readFileSync(positionals[0], 'utf8');
    const errors = validate(JSON.parse(model));
    if (errors.length) throw new Error(errors.join('; '));
  } catch (err) {
    console.error(`${positionals[0]}: ${err.message}`);
    return 1;
  }

  const failures = [];
  const server = serve(model, failures);
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const query = new URLSearchParams({ model: MODEL, view, layout, still: '1', ...(role && { role }), ...(part && { part }) });
  const url = `http://127.0.0.1:${server.address().port}${PAGE}?${query}`;
  const written = [];
  try {
    for (const [width] of SIZES) {
      const file = resolve(`${out.slice(0, -4)}-${width}.png`);
      rmSync(file, { force: true });
      written.push(file);
      const [cmd, ...args] = stillArgs(process.env.STILL_CHROME || 'chromium', `${url}&w=${width}`, file, width);
      await run(cmd, args, { timeout: 60000 });
      if (failures.length) throw new Error(failures[0]);
      if (!statSync(file, { throwIfNoEntry: false })?.size) throw new Error(`${cmd} wrote no picture`);
      console.log(file);
    }
    return 0;
  } catch (err) {
    for (const f of written) rmSync(f, { force: true });
    console.error(`maqueta still: ${err.message}`);
    return 1;
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
