import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKoa, tokenizeKoaLine } from '../src/koa.js';

test('tokenizeKoaLine: code, values, quoted value, key=value, +flag', () => {
  const t = tokenizeKoaLine('sq "select 1, 2" db=main limit=10 +raw');
  assert.equal(t.code, 'sq');
  assert.deepEqual(t.values, ['select 1, 2']);
  assert.deepEqual(t.options, { db: 'main', limit: '10' });
  assert.deepEqual(t.flags, ['raw']);
});

test('tokenizeKoaLine: sigil or full name both work as code', () => {
  assert.equal(tokenizeKoaLine('tl n=3').code, 'tl');
  assert.equal(tokenizeKoaLine('"todo list" +full').code, 'todo list');
});

test('tokenizeKoaLine: unterminated quote is malformed', () => {
  assert.equal(tokenizeKoaLine('in abc "oops'), null);
});

test('tokenizeKoaLine: empty line is not a token list', () => {
  assert.equal(tokenizeKoaLine('   '), null);
});

test('parseKoa: op table, frontmatter optional', () => {
  const doc = parseKoa({ path: 'x.koa', text: '---\ntitle: Op table\n---\n\ntl n=5 +raw\n# comment\n\nin 0ea2 "a note" +dry\n' });
  assert.equal(doc.kind, 'koa');
  assert.equal(doc.title, 'Op table');
  assert.deepEqual(doc.rows.map((r) => [r.line, r.code, r.ok]), [[5, 'tl', true], [8, 'in', true]]);
  assert.deepEqual(doc.rows[1].values, ['0ea2', 'a note']);
});

test('parseKoa: no frontmatter gives null meta', () => {
  const doc = parseKoa({ path: 'y.koa', text: 'tl n=1\n' });
  assert.equal(doc.meta, null);
  assert.equal(doc.title, 'Untitled');
  assert.equal(doc.rows[0].line, 1);
});

test('parseKoa: malformed line is kept and shows its line number, doc is not fatal', () => {
  const doc = parseKoa({ path: 'z.koa', text: '---\ntitle: T\n---\nt "unterminated\nsq "select 1" +raw\n' });
  assert.equal(doc.rows.length, 2);
  assert.equal(doc.rows[0].ok, false);
  assert.equal(doc.rows[0].line, 4);
  assert.ok(doc.rows[0].error);
  assert.equal(doc.rows[1].ok, true);
});

test('parseKoa: rejects non-.koa paths', () => {
  assert.throws(() => parseKoa({ path: 'a.md', text: '' }));
});
