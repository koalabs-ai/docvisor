import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { parse, parseBlock, parseCsv, checkSize, createPurify, kindOf, LIMIT, MAX_CSV_ROWS } from '../src/index.js';

const purify = createPurify(new JSDOM('').window);
const hostile = readFileSync(new URL('./fixtures/hostile.md', import.meta.url), 'utf8');
const doc = parse({ path: 'docs/hostile.md', text: hostile }, { purify });

test('hostile input: no script, handler, javascript: link, style or external URL survives', () => {
  for (const bad of ['<script', 'onerror', 'javascript:', '<style', 'tracker.example.org', 'alert(']) {
    assert.ok(!doc.html.includes(bad), 'output still has ' + bad);
  }
  assert.match(doc.html, /data-blocked="external"/);
});

test('regression 20-dec 1: the title appears once (first H1 leaves the body)', () => {
  assert.equal(doc.title, 'Real title');
  assert.ok(!/<h1\b/.test(doc.html));
  assert.ok(!doc.headings.some((h) => h.level === 1));
  assert.deepEqual(doc.headings.map((h) => h.text), ['Section']);
});

test('regression 20-dec 2: koa-* and mermaid fences become blocks, other code stays code', () => {
  assert.deepEqual(doc.blocks.map((b) => b.lang), ['koa-sketch', 'koa-future-block', 'koa-diagram']);
  assert.equal(doc.html.match(/class="koa-block"/g).length, 3);
  assert.equal(parseBlock(doc.blocks[0]).title, 'demo');
  assert.equal(parseBlock(doc.blocks[2]).mermaid.trim(), 'graph TD; A-->B');
});

test('regression 20-dec 3: frontmatter is metadata, not body; wikilinks become chips', () => {
  assert.equal(doc.meta.status, 'live');
  assert.ok(!doc.html.includes('type: note'));
  assert.match(doc.html, /<span class="chip">the docs<\/span>/);
});

test('regression 20-dec 4: a block body that is not a mapping is an error the viewer can show', () => {
  assert.throws(() => parseBlock({ lang: 'koa-sketch', body: '- a\n- b' }), /YAML mapping/);
});

test('size limits are active', () => {
  assert.throws(() => checkSize(LIMIT.text + 1, 'md'), /too large/);
  assert.doesNotThrow(() => checkSize(LIMIT.text, 'md'));
  assert.throws(() => parse({ path: 'big.md', text: 'x'.repeat(LIMIT.text + 1) }, { purify }), /too large/);
});

test('duplicate headings get unique ids; anchors use the given href builder', () => {
  const d = parse({ path: 'a.md', text: '## A\n\n## A\n' }, { purify, anchorHref: (id) => '#/a.md@' + id });
  assert.deepEqual(d.headings.map((h) => h.id), ['a', 'a-1']);
  assert.match(d.html, /href="#\/a\.md@a-1"/);
});

test('csv, json, yaml, text', () => {
  assert.deepEqual(parseCsv('a,b\n"x,1",2\n'), [['a', 'b'], ['x,1', '2']]);
  const big = parse({ path: 't.csv', text: 'h\n' + Array.from({ length: MAX_CSV_ROWS + 5 }, (_, i) => i).join('\n') });
  assert.equal(big.data.truncated, true);
  assert.equal(parse({ path: 'a.json', text: '{"a":1}' }).data.a, 1);
  assert.equal(parse({ path: 'a.yml', text: 'a: 2' }).data.a, 2);
  assert.throws(() => parse({ path: 'a.json', text: '{' }), /not valid json/);
  assert.equal(kindOf('x.unknown'), 'txt');
});

test('no DOM and no purify: fails loudly instead of returning unsanitised HTML', () => {
  assert.throws(() => parse({ path: 'a.md', text: '# x' }), /no DOM available/);
});

test('binary kinds are refused here', () => {
  assert.throws(() => parse({ path: 'a.pdf', text: '' }), /binary/);
});
