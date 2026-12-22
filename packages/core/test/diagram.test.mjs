import test from 'node:test';
import assert from 'node:assert/strict';
import { usesDiagrams, renderMermaid, renderMath, renderDiagramBlock, loaded, THEMES, MERMAID_CONFIG } from '../src/diagram.js';

test('a doc with neither mermaid nor math reports nothing and loads nothing', () => {
  const u = usesDiagrams('# Hello\n\nPrice is $5 and $10.\n\n```js\nconst a = 1;\n```\n');
  assert.deepEqual(u, { mermaid: false, math: false });
  assert.equal(loaded.mermaid, false);
  assert.equal(loaded.katex, false);
});

test('detects a mermaid fence, a koa-diagram block with mermaid text, and math', () => {
  assert.equal(usesDiagrams('```mermaid\ngraph TD; A-->B\n```').mermaid, true);
  assert.equal(usesDiagrams('```koa-diagram\nmermaid: graph TD; A-->B\n```').mermaid, true);
  assert.equal(usesDiagrams('Energy $E = mc^2$ here').math, true);
  assert.equal(usesDiagrams('$$\\int_0^1 x\\,dx$$').math, true);
  assert.equal(usesDiagrams('costs $5 and $6 total').math, false);
});

test('mermaid renders an SVG with strict security and returns a still for print', async () => {
  const r = await renderMermaid('graph TD; A[Start]-->B[End]');
  assert.equal(loaded.mermaid, true);
  assert.match(r.svg, /<svg\b/);
  assert.match(r.svg, /Start/);
  assert.match(r.still, /data-still="1"/);
  assert.doesNotMatch(r.still, /<script|\son\w+=/i);
  assert.equal(MERMAID_CONFIG('default').securityLevel, 'strict');
});

test('dark and light themes both produce readable output', async () => {
  const light = await renderMermaid('graph TD; A-->B', { theme: 'light' });
  const dark = await renderMermaid('graph TD; A-->B', { theme: 'dark' });
  assert.match(light.still, new RegExp(THEMES.light.paper));
  assert.match(dark.still, new RegExp(THEMES.dark.paper));
  assert.notEqual(light.svg, dark.svg);
});

test('a script in a label cannot survive strict mode', async () => {
  const r = await renderMermaid('graph TD; A["<script>alert(1)</script>"]-->B');
  assert.doesNotMatch(r.svg, /<script/i);
  assert.doesNotMatch(r.still, /<script/i);
});

test('katex renders math and a print still, without trusting input', async () => {
  const r = await renderMath('E = mc^2');
  assert.equal(loaded.katex, true);
  assert.match(r.html, /class="katex"/);
  assert.match(r.still, /data-still="1"/);
  const bad = await renderMath('\\href{javascript:alert(1)}{x}');
  assert.doesNotMatch(bad.html, /href="javascript:/);
});

test('a broken diagram renders a visible notice with the source, never a throw', async () => {
  const html = await renderDiagramBlock('this is not mermaid ((');
  assert.match(html, /koa-diagram/);
  assert.match(html, /this is not mermaid/);
});
