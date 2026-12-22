import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEWERS, viewerFor } from '../src/viewers/index.js';
import { renderImage, renderImageBytes } from '../src/viewers/image.js';
import { renderText } from '../src/viewers/text.js';

test('every plan extension maps to its viewer', () => {
  const want = { csv: 'table', xlsx: 'xlsx', json: 'tree', yaml: 'tree', yml: 'tree',
    docx: 'docx', pdf: 'pdf', png: 'image', jpg: 'image', jpeg: 'image', svg: 'image',
    txt: 'text', js: 'text', mjs: 'text', py: 'text', sh: 'text', ts: 'text',
    css: 'text', html: 'text', md: 'text', toml: 'text' };
  for (const [ext, v] of Object.entries(want)) {
    assert.equal(VIEWERS[ext], v, ext);
    assert.equal(viewerFor(`a.${ext}`), v, ext);
  }
});

test('viewerFor is case-insensitive and falls back to text', () => {
  assert.equal(viewerFor('REPORT.PDF'), 'pdf');
  assert.equal(viewerFor('x.unknownext'), 'text');
  assert.equal(viewerFor('Makefile'), 'text');
});

test('svg is shown through <img>, never inlined', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
  const html = renderImageBytes(Buffer.from(svg), { name: 'a.svg' });
  assert.ok(html.includes('<img'));
  assert.ok(!html.includes('<svg'));
  assert.ok(html.includes('data:image/svg+xml;base64,'));
});

test('image rejects javascript: src', () => {
  assert.ok(!renderImage('javascript:alert(1)').includes('<img'));
});

test('text is escaped and size limited', () => {
  const html = renderText('<b>"x" & \'y\'</b>');
  assert.ok(html.includes('<pre'));
  assert.ok(!html.includes('<b>'));
  assert.ok(html.includes('&lt;b&gt;'));
  assert.ok(renderText('x', { name: 'big.txt', size: 10 * 1024 * 1024 }).includes('too large'));
});
