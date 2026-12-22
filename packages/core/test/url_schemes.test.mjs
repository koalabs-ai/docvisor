import test from 'node:test';
import assert from 'node:assert/strict';
import { safeUrl } from '../src/index.js';
import { renderBlock } from '../src/blocks.js';
import { parse } from '../src/index.js';

const ok = ['http://a.example/x', 'https://a.example/x', 'mailto:a@b.example', 'a/b.png', './x', '../y', '#anchor', '/abs/path'];
const bad = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', ' javascript:alert(1)', '&#106;avascript:alert(1)',
  '&#x6A;avascript:alert(1)', 'java&Tab;script:alert(1)', 'jav&#9;ascript:x', 'file:///etc/passwd', 'vbscript:x', '//evil.example/x',
  '\u0001javascript:x', 'data:text/html,<script>1</script>', 'data:image/svg+xml;base64,PHN2Zz4=', 'ftp://x', ''];
const png = 'data:image/png;base64,iVBORw0KGgo=';

test('allowed urls pass for link, image and embed', () => {
  for (const u of ok) for (const k of ['link', 'image', 'embed']) assert.equal(safeUrl(u, k), u, `${k} ${u}`);
});
test('dangerous urls are rejected', () => {
  for (const u of bad) for (const k of ['link', 'image', 'embed']) assert.equal(safeUrl(u, k), null, `${k} ${JSON.stringify(u)}`);
});
test('data: only for small raster images', () => {
  assert.equal(safeUrl(png, 'image'), png);
  assert.equal(safeUrl(png, 'link'), null);
  assert.equal(safeUrl(png, 'embed'), null);
  const big = 'data:image/png;base64,' + 'A'.repeat(64 * 1024);
  assert.equal(safeUrl(big, 'image'), null);
  assert.equal(safeUrl('data:image/svg+xml,<svg/>', 'image'), null);
  assert.equal(safeUrl('data:text/html,hi', 'image'), null);
});
test('blocks drop rejected urls', () => {
  const j = 'javascript:alert(1)';
  assert.ok(!/javascript/i.test(renderBlock('koa-diagram', { src: j }).html));
  assert.ok(!/javascript/i.test(renderBlock('koa-gallery', { images: [j] }, {}).html));
  assert.ok(!/javascript/i.test(renderBlock('koa-video', { src: 'v.mp4', poster: j }).html));
  assert.ok(!/javascript/i.test(renderBlock('koa-sketch', { src: j }).html));
  assert.match(renderBlock('koa-sketch', { src: 'a.png' }).html, /<img src="a.png"/);
});
test('markdown link and image drop rejected urls', async () => {
  const { JSDOM } = await import('jsdom').catch(() => ({}));
  if (!JSDOM) return;
  const { createPurify } = await import('../src/index.js');
  const purify = createPurify(new JSDOM('').window);
  const r = parse('[x](javascript:alert(1)) ![i](file:///etc/passwd) [ok](https://a.example)', { purify });
  assert.ok(!/javascript|file:/.test(r.html));
  assert.match(r.html, /href="https:\/\/a.example"/);
});
