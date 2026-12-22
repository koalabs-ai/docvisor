import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main, stillArgs } from '../bin/still.mjs';

const bakery = fileURLToPath(new URL('../examples/bakery.json', import.meta.url));

// A stand-in browser: writes the --screenshot file, or fails when STUB_FAIL is set.
function stub(t) {
  const dir = mkdtempSync(join(tmpdir(), 'still-'));
  const chrome = join(dir, 'chrome');
  writeFileSync(chrome, `#!/usr/bin/env node
if (process.env.STUB_FAIL) process.exit(3);
const out = process.argv.find((a) => a.startsWith('--screenshot=')).slice(13);
require('node:fs').writeFileSync(out, process.argv.join(' '));
`);
  chmodSync(chrome, 0o755);
  process.env.STILL_CHROME = chrome;
  t.after(() => { delete process.env.STILL_CHROME; delete process.env.STUB_FAIL; rmSync(dir, { recursive: true, force: true }); });
  return dir;
}

test('stillArgs asks for a headless screenshot of the width', () => {
  const args = stillArgs('chromium', 'http://127.0.0.1/x', '/tmp/a-390.png', 390);
  assert.equal(args[0], 'chromium');
  for (const a of ['--headless', '--screenshot=/tmp/a-390.png', '--window-size=390,844']) assert.ok(args.includes(a), a);
  assert.equal(args.at(-1), 'http://127.0.0.1/x');
});

test('still writes the 1440 and 390 pictures', async (t) => {
  const dir = stub(t);
  assert.equal(await main(['still', bakery, '--view', 'system', '--out', join(dir, 'a.png')]), 0);
  for (const w of [1440, 390]) assert.ok(existsSync(join(dir, `a-${w}.png`)), `a-${w}.png`);
});

test('a missing model, a bad view or a failing browser exits non-zero and leaves no picture', async (t) => {
  const dir = stub(t);
  const out = join(dir, 'a.png');
  assert.equal(await main([join(dir, 'none.json'), '--out', out]), 1);
  assert.equal(await main([bakery, '--view', 'nope', '--out', out]), 1);
  process.env.STUB_FAIL = '1';
  assert.equal(await main([bakery, '--out', out]), 1);
  assert.ok(!existsSync(join(dir, 'a-1440.png')));
});
