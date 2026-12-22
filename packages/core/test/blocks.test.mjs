import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS, BLOCK_NAMES, parseBlockData, renderBlock } from '../src/blocks.js';

const REQUIRED = ['koa-maqueta', 'koa-diagram', 'koa-gallery', 'koa-video', 'koa-table', 'koa-plan', 'koa-sketch'];

test('registry has the seven canonical blocks, each with a declared schema', () => {
  assert.deepEqual(BLOCK_NAMES.slice().sort(), REQUIRED.slice().sort());
  for (const name of REQUIRED) {
    assert.ok(BLOCKS[name].schema && Object.keys(BLOCKS[name].schema).length, name + ' declares a schema');
    assert.equal(typeof BLOCKS[name].fallback, 'function', name + ' declares a fallback');
  }
});

test('every fallback renders static HTML: no script tags, no on* handlers, no javascript: urls', () => {
  const samples = {
    'koa-maqueta': { maqueta: 'm/one', title: 'demo' },
    'koa-diagram': { mermaid: 'graph TD; A-->B' },
    'koa-gallery': { images: ['a.png', 'b.png'] },
    'koa-video': { src: 'v.mp4', poster: 'p.png' },
    'koa-table': { rows: [['h1', 'h2'], ['a', 'b']], columns: ['h1', 'h2'] },
    'koa-plan': { steps: [{ title: 'one', detail: 'do it' }, 'two'] },
    'koa-sketch': { src: 's.png', title: 'wire' },
  };
  for (const name of REQUIRED) {
    const { html } = renderBlock(name, samples[name]);
    assert.ok(!/<script/i.test(html), name + ': no <script>');
    assert.ok(!/\son\w+=/i.test(html), name + ': no on* handler');
    assert.ok(!/javascript:/i.test(html), name + ': no javascript: url');
    assert.ok(html.trim().length > 0, name + ': non-empty fallback');
  }
});

test('koa-table fallback is a plain HTML table without JavaScript', () => {
  const { html } = renderBlock('koa-table', 'title: T\nrows:\n  - [a, b]\n  - [1, 2]\ncolumns: [x, y]');
  assert.match(html, /<table>/);
  assert.match(html, /<th>x<\/th>/);
  assert.match(html, /<td>2<\/td>/);
});

test('a block with a missing file reports the path in a visible notice, not a crash', () => {
  const r = renderBlock('koa-sketch', 'src: assets/gone.png', { exists: () => false });
  assert.equal(r.missing, 'assets/gone.png');
  assert.match(r.html, /assets\/gone\.png/);
  assert.match(r.html, /koa-block-notice/);
  // empty file field also reports, no throw
  const r2 = renderBlock('koa-video', { src: '' });
  assert.equal(r2.missing, '(no path given)');
  // gallery: one missing image among several reports that one
  const r3 = renderBlock('koa-gallery', { images: ['ok.png', 'bad.png'] }, { exists: (p) => p !== 'bad.png' });
  assert.equal(r3.missing, 'bad.png');
});

test('unknown block renders visible source code with a notice naming the known kinds', () => {
  const r = renderBlock('koa-hologram', 'gimmick: yes');
  assert.match(r.html, /koa-block-unknown/);
  assert.match(r.html, /koa-hologram/);
  assert.match(r.html, /&lt;pre&gt;|<pre><code>/);
  assert.match(r.html, /koa-sketch/);
});

test('parseBlockData rejects non-mapping bodies with a clear error', () => {
  assert.throws(() => parseBlockData('- a\n- b'), /mapping/);
  assert.deepEqual(parseBlockData('src: x.png'), { src: 'x.png' });
});

test('raw fenced body strings parse the same as pre-parsed data', () => {
  const a = renderBlock('koa-plan', 'title: P\nsteps:\n  - first\n  - second');
  const b = renderBlock('koa-plan', { title: 'P', steps: ['first', 'second'] });
  assert.equal(a.html, b.html);
});
