import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { startServer, build } from '../src/index.js';

function get(port, p) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p }, (res) => {
      let body = '';
      res.on('data', (x) => (body += x));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

test('serves a folder on loopback, listing contains koa, traversal refused', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visor-'));
  fs.writeFileSync(path.join(dir, 'a.txt'), 'hi');
  const { server, port, close } = await startServer(dir, { port: 0 });
  try {
    assert.equal(server.address().address, '127.0.0.1');
    const r = await get(port, '/');
    assert.equal(r.status, 200);
    assert.match(r.body, /koa/);
    assert.equal((await get(port, '/a.txt')).body, 'hi');
    assert.notEqual((await get(port, '/../x')).status, 200);
    assert.equal((await get(port, '/..%2fx')).status, 403);
  } finally {
    await close();
  }
});

test('a file argument serves its directory with that file as index', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visor-'));
  fs.writeFileSync(path.join(dir, 'doc.html'), '<p>doc koa</p>');
  const { port, close } = await startServer(path.join(dir, 'doc.html'));
  try {
    assert.match((await get(port, '/')).body, /doc koa/);
  } finally {
    await close();
  }
});

test('build copies a folder to out', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visor-'));
  fs.mkdirSync(path.join(dir, 'sub'));
  fs.writeFileSync(path.join(dir, 'index.html'), 'x');
  fs.writeFileSync(path.join(dir, 'sub', 'b.css'), 'y');
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'visor-out-')), 'site');
  assert.equal(build(dir, out), 2);
  assert.equal(fs.readFileSync(path.join(out, 'sub', 'b.css'), 'utf8'), 'y');
  assert.throws(() => build(dir, path.join(dir, 'inner')));
});
