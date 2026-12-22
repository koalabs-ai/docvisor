import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseOrg, safeOrgUrl, slugOrg } from '../src/org.js';

const sampleOrg = readFileSync(new URL('./fixtures/sample.org', import.meta.url), 'utf8');
const sampleMd = readFileSync(new URL('./fixtures/sample.md', import.meta.url), 'utf8');

/** Pure-JS Markdown outline extractor matching packages/core/src/index.js when node_modules is absent. */
function extractMarkdownOutline(mdText) {
  const headings = [];
  const used = new Set();
  let title = null;
  let inFence = false;
  for (const line of mdText.split(/\r?\n/)) {
    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,6})\s+(.+?)\s*$/);
    if (!m) continue;
    const level = m[1].length;
    const text = m[2].replace(/[`*_]/g, '').trim();
    if (level === 1 && title === null) {
      title = text;
      continue;
    }
    const base = slugOrg(text);
    let uid = base;
    let n = 1;
    while (used.has(uid)) uid = `${base}-${n++}`;
    used.add(uid);
    headings.push({ level, text, id: uid });
  }
  return { title, headings };
}

test('sample.org and sample.md produce the exact same title and headings outline', async () => {
  const orgDoc = parseOrg({ path: 'docs/sample.org', text: sampleOrg });
  const expectedMd = extractMarkdownOutline(sampleMd);

  assert.equal(orgDoc.kind, 'org');
  assert.equal(orgDoc.title, 'Bakery Operations Guide');
  assert.equal(orgDoc.title, expectedMd.title);
  assert.deepEqual(orgDoc.headings, expectedMd.headings);
  assert.deepEqual(
    orgDoc.headings.map((h) => [h.level, h.text, h.id]),
    [
      [2, 'Overview', 'overview'],
      [3, 'Daily Goals', 'daily-goals'],
      [2, 'Production Schedule', 'production-schedule'],
      [3, 'Sample Command', 'sample-command'],
    ]
  );

  // When jsdom + marked are installed in node_modules, also compare directly against core parse().
  const { JSDOM } = await import('jsdom').catch(() => ({}));
  if (JSDOM) {
    const { parse, createPurify } = await import('../src/index.js');
    const purify = createPurify(new JSDOM('').window);
    const mdDoc = parse({ path: 'docs/sample.md', text: sampleMd }, { purify });
    assert.equal(orgDoc.title, mdDoc.title);
    assert.deepEqual(orgDoc.headings, mdDoc.headings);
  }
});

test('#+TITLE:, headings (*, **), and TODO / DONE keywords', () => {
  const src = [
    '#+TITLE: Sprint Plan',
    '',
    '* TODO Draft parser',
    '** DONE Add link filter',
  ].join('\n');
  const doc = parseOrg({ path: 'plan.org', text: src });
  assert.equal(doc.title, 'Sprint Plan');
  assert.equal(doc.meta.title, 'Sprint Plan');
  assert.equal(doc.headings.length, 2);
  assert.equal(doc.headings[0].level, 2);
  assert.equal(doc.headings[0].text, 'Draft parser');
  assert.equal(doc.headings[0].todo, 'TODO');
  assert.equal(doc.headings[1].level, 3);
  assert.equal(doc.headings[1].text, 'Add link filter');
  assert.equal(doc.headings[1].todo, 'DONE');
  assert.match(doc.html, /class="org-todo org-todo-todo">TODO<\/span>/);
  assert.match(doc.html, /class="org-todo org-todo-done">DONE<\/span>/);
});

test('headings without #+TITLE: preserve levels * and **', () => {
  const doc = parseOrg('* Top section\n** Child section\n');
  assert.equal(doc.title, 'Top section');
  assert.deepEqual(
    doc.headings.map((h) => [h.level, h.text]),
    [
      [1, 'Top section'],
      [2, 'Child section'],
    ]
  );
  assert.match(doc.html, /<h1 id="top-section"/);
  assert.match(doc.html, /<h2 id="child-section"/);
});

test(':PROPERTIES: drawers populate document meta and heading properties without leaking into HTML', () => {
  const src = [
    ':PROPERTIES:',
    ':ID: doc-root-01',
    ':CATEGORY: viewer',
    ':END:',
    '#+TITLE: Drawer Demo',
    '',
    '* Architecture',
    ':PROPERTIES:',
    ':CUSTOM_ID: arch-sec',
    ':OWNER: core',
    ':END:',
    'Clean body paragraph.',
  ].join('\n');
  const doc = parseOrg({ path: 'drawer.org', text: src });
  assert.equal(doc.meta.id, 'doc-root-01');
  assert.equal(doc.meta.category, 'viewer');
  assert.deepEqual(doc.headings[0].properties, { custom_id: 'arch-sec', owner: 'core' });
  assert.ok(!doc.html.includes(':PROPERTIES:'));
  assert.ok(!doc.html.includes('doc-root-01'));
  assert.match(doc.html, /<p>Clean body paragraph\.<\/p>/);
});

test('unordered and ordered lists with nesting', () => {
  const src = [
    '- Alpha',
    '  - Nested bullet one',
    '  - Nested bullet two',
    '- Beta',
    '  1. Step one',
    '  2. Step two',
  ].join('\n');
  const doc = parseOrg(src);
  assert.match(doc.html, /<ul><li>Alpha<ul><li>Nested bullet one<\/li><li>Nested bullet two<\/li><\/ul><\/li><li>Beta<ol><li>Step one<\/li><li>Step two<\/li><\/ol><\/li><\/ul>/);
});

test('table with a header rule renders thead and tbody', () => {
  const src = [
    '| Name  | Count |',
    '|-------+-------|',
    '| Loaf  |    12 |',
    '| Roll  |    24 |',
  ].join('\n');
  const doc = parseOrg(src);
  assert.match(doc.html, /<table><thead><tr><th>Name<\/th><th>Count<\/th><\/tr><\/thead><tbody><tr><td>Loaf<\/td><td>12<\/td><\/tr><tr><td>Roll<\/td><td>24<\/td><\/tr><\/tbody><\/table>/);
});

test('#+BEGIN_SRC lang ... #+END_SRC renders code blocks and registers koa-* / mermaid blocks', () => {
  const src = [
    '#+BEGIN_SRC js',
    'const x = 1 < 2;',
    '#+END_SRC',
    '',
    '#+BEGIN_SRC koa-maqueta',
    'maqueta: demo/bakery.json',
    'title: Bakery',
    '#+END_SRC',
    '',
    '#+BEGIN_SRC mermaid',
    'graph LR; A-->B',
    '#+END_SRC',
  ].join('\n');
  const doc = parseOrg(src);
  assert.match(doc.html, /<pre><code class="language-js">const x = 1 &lt; 2;<\/code><\/pre>/);
  assert.equal(doc.blocks.length, 2);
  assert.equal(doc.blocks[0].lang, 'koa-maqueta');
  assert.equal(doc.blocks[1].lang, 'koa-diagram');
  assert.equal(doc.blocks[1].mermaid, 'graph LR; A-->B');
  assert.match(doc.html, /<div class="koa-block" data-b="0"><\/div>/);
  assert.match(doc.html, /<div class="koa-block" data-b="1"><\/div>/);
});

test('links: safe schemes render anchors; unsafe schemes (javascript:, data:, file:) are dropped', () => {
  const src = [
    'Safe: [[https://example.org/a][Example]] and [[mailto:hola@koalabs.ai]] and [[./local.org][Local]] and [[#sec][Anchor]].',
    'Bad1: [[javascript:alert(1)]]',
    'Bad2: [[javascript:alert(2)][Click me]]',
    'Bad3: [[data:text/html,x][t]]',
    'Bad4: [[file:///etc/passwd][secret file]]',
    'Bad5: [[java&#09;script:alert(3)][obfuscated]]',
    'Raw tag: <script>alert(9)</script>',
  ].join('\n\n');
  const doc = parseOrg(src);

  assert.match(doc.html, /<a href="https:\/\/example\.org\/a" target="_blank" rel="noopener noreferrer">Example<\/a>/);
  assert.match(doc.html, /<a href="mailto:hola@koalabs\.ai">mailto:hola@koalabs\.ai<\/a>/);
  assert.match(doc.html, /<a href="\.\/local\.org">Local<\/a>/);
  assert.match(doc.html, /<a href="#sec">Anchor<\/a>/);

  for (const forbidden of ['javascript:', 'data:text/html', 'file://', 'alert(1)', 'alert(2)', 'alert(3)', '<script>']) {
    assert.ok(!doc.html.includes(forbidden), `unexpected unsafe substring in html: ${forbidden}`);
  }

  // Link labels of dropped links remain as plain escaped text.
  assert.match(doc.html, /Bad2: Click me/);
  assert.match(doc.html, /Bad3: t/);
  assert.match(doc.html, /Bad4: secret file/);
  assert.match(doc.html, /Bad5: obfuscated/);
  assert.match(doc.html, /&lt;script&gt;alert\(9\)&lt;\/script&gt;/);

  assert.equal(safeOrgUrl('javascript:alert(1)'), null);
  assert.equal(safeOrgUrl('data:text/html,x'), null);
  assert.equal(safeOrgUrl('file:///etc/passwd'), null);
  assert.equal(safeOrgUrl('//evil.example/x'), null);
});

test('empty file and file with only a title', () => {
  const empty = parseOrg({ path: 'notes/empty.org', text: '' });
  assert.equal(empty.kind, 'org');
  assert.equal(empty.title, 'empty.org');
  assert.equal(empty.meta, null);
  assert.equal(empty.html, '');
  assert.deepEqual(empty.headings, []);
  assert.deepEqual(empty.blocks, []);
  assert.equal(empty.data, null);

  const titleOnly = parseOrg({ path: 'notes/only.org', text: '#+TITLE: Just A Title\n' });
  assert.equal(titleOnly.title, 'Just A Title');
  assert.equal(titleOnly.meta.title, 'Just A Title');
  assert.equal(titleOnly.html, '');
  assert.deepEqual(titleOnly.headings, []);
  assert.deepEqual(titleOnly.blocks, []);
});
