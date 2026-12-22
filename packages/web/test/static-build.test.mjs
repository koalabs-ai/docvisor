import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(webDir, 'scripts', 'build-static.mjs');

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? listFiles(p) : [p];
  });
}

test('build-static emits dist with no absolute URLs', () => {
  const out = mkdtempSync(join(tmpdir(), 'visor-static-'));
  execFileSync(process.execPath, [script, out], { cwd: webDir });

  const indexHtml = readFileSync(join(out, 'index.html'), 'utf8');
  // The entry is loaded via a relative path.
  assert.match(indexHtml, /src="\.\/src\/index\.js"/);

  // No src/href may start with / or a scheme (http:, https:, //).
  const attrs = [...indexHtml.matchAll(/\b(src|href)\s*=\s*"([^"]*)"/g)];
  assert.ok(attrs.length > 0, 'index.html should reference at least one asset');
  for (const [, , url] of attrs) {
    assert.ok(!url.startsWith('/') && !url.startsWith('//') && !/^[a-z]+:/i.test(url),
      `absolute or remote URL in index.html: ${url}`);
  }

  // Copied JS files contain no absolute http(s) URLs of their own.
  const jsFiles = listFiles(join(out, 'src')).filter((f) => f.endsWith('.js'));
  assert.ok(jsFiles.some((f) => f.endsWith('index.js')), 'src/index.js must be copied');
  for (const f of jsFiles) {
    const text = readFileSync(f, 'utf8');
    assert.ok(!/https?:\/\//.test(text),
      `absolute URL in copied file ${relative(out, f)}`);
  }
});
