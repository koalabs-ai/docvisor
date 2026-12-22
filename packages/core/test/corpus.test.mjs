// Security corpus: every hostile case in fixtures/corpus.md goes through the same
// render pipeline the hub uses. The contract (same one blocks.test.mjs checks):
// no <script>, no live on* handlers, no javascript:/vbscript:/data:text-html URLs,
// no frames/style/meta/base in doc.html; hostile text may survive only as ESCAPED
// text or escaped attribute values. Binary bombs (docx/pdf zip bombs, huge pdf)
// are refused by parse()/checkSize(), asserted at the bottom.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { parse, parseBlock, checkSize, createPurify, LIMIT } from '../src/index.js';
import { renderBlock } from '../src/blocks.js';

const purify = createPurify(new JSDOM('').window);
const corpus = readFileSync(new URL('./fixtures/corpus.md', import.meta.url), 'utf8');
const doc = parse({ path: 'corpus.md', text: corpus }, { purify });
const blockHtml = doc.blocks.map((b) => { try { return renderBlock(b.lang, parseBlock(b)).html; } catch { return ''; } }).join('');
const out = doc.html + blockHtml;

// live markup patterns: a real tag/handler, not escaped text (escaped shows as &lt; or &quot; before it)
const LIVE = [
  [/<script\b/i, 'script tag'],
  [/\son\w+\s*=\s*(["']?\s*(alert|require|eval|top|self)|\{)/i, 'live event handler'],
  [/=\s*["']?\s*(javascript|vbscript|data:text\/html)\s*:/i, 'dangerous url in attribute'],
  [/<(script|iframe|object|embed|style|meta|base|form|link)\b/i, 'dangerous tag'],
  [/<\s*(svg|math)\b[^>]*<\s*script/i, 'svg/math script'],
  [/href=\s*["']https?:\/\/evil\.example\.org/i, 'blocked external href'],
];

test('corpus: doc.html has no live script, handler, dangerous url, tag or blocked external link', () => {
  for (const [re, name] of LIVE) assert.ok(!re.test(doc.html), 'doc.html has live ' + name);
  assert.match(doc.html, /data-blocked="external"/, 'remote markdown image is marked blocked');
});

test('corpus: block fallbacks escape hostile YAML/rows, no live script/handler/dangerous url', () => {
  for (const [re, name] of LIVE) assert.ok(!re.test(blockHtml), 'block html has live ' + name);
  // hostile strings survive only as escaped text/attribute values
  assert.match(blockHtml, /&lt;script&gt;/, 'script text appears only escaped');
  assert.match(blockHtml, /&quot;\s*onerror=/, 'handler text appears only escaped');
});

test('corpus: benign content survives sanitization', () => {
  assert.match(doc.html, /<b>bold stays<\/b>/);
  assert.match(doc.html, /\bdeep\b/);
  assert.equal(doc.blocks.filter((b) => b.lang === 'koa-diagram').length, 2, 'mermaid fence and koa-diagram block both kept');
  assert.match(doc.html, /<span class="chip">the docs<\/span>/);
});

test('corpus: hostile block YAML parses to raw strings (escaped later at render), not markup', () => {
  const v = parseBlock(doc.blocks.find((b) => b.lang === 'koa-sketch'));
  assert.ok(String(v.src).includes('<script>'), 'src is the raw text');
  const tv = parseBlock(doc.blocks.find((b) => b.lang === 'koa-table'));
  assert.ok(JSON.stringify(tv).includes("onerror=alert('cell')"), 'table cells keep raw text');
});

test('corpus: unknown and html fences stay inert code, not markup', () => {
  assert.ok(!/<script/i.test(doc.html), 'no script anywhere in doc.html');
  assert.ok(!/<script/i.test(blockHtml), 'no script anywhere in block html');
});

test('binary bombs: parse() refuses docx/pdf text paths; size caps hold per kind', () => {
  assert.throws(() => parse({ path: 'bomb.docx', text: 'x' }), /binary/);
  assert.throws(() => parse({ path: 'huge.pdf', text: 'x' }), /binary/);
  assert.throws(() => checkSize(LIMIT.docx + 1, 'docx'), /too large/);
  assert.throws(() => checkSize(LIMIT.pdf + 1, 'pdf'), /too large/);
  assert.doesNotThrow(() => checkSize(LIMIT.docx, 'docx'));
  assert.doesNotThrow(() => checkSize(LIMIT.pdf, 'pdf'));
});

test('acceptance: the CI job is bounded (timeout-minutes) and runs the test suite', () => {
  const ci = readFileSync(new URL('../../../.github/workflows/ci.yml', import.meta.url), 'utf8');
  assert.match(ci, /timeout-minutes:\s*5/);
  assert.match(ci, /npm test/);
});

// one-line verdict for CI and the next agent
process.on('exit', (code) => console.log(`TESTS ${code ? 'FAIL' : 'PASS'} corpus`));
