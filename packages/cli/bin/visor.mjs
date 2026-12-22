#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { startServer, build } from '../src/index.js';

const [a, b, c, d] = process.argv.slice(2);
if (!a || a === '-h' || a === '--help') {
  console.log('usage: visor <file|folder>\n       visor build <folder> --out <dir>');
  process.exit(a ? 0 : 2);
}
if (a === 'build') {
  if (!b || c !== '--out' || !d) { console.error('usage: visor build <folder> --out <dir>'); process.exit(2); }
  console.log(`copied ${build(b, d)} files to ${d}`);
} else {
  const { port } = await startServer(a, { port: 0 });
  const url = `http://127.0.0.1:${port}/`;
  console.log(url);
  spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
