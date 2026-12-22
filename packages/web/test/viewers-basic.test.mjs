import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCsv, sortRows, filterRows, renderTable, overLimit, TOO_LARGE_MESSAGE,
} from '../src/viewers/table.js';
import { parseYaml, parseInput, renderTree, renderTreeFile } from '../src/viewers/tree.js';

const CSV = 'name,qty\nbolt,10\nwidget,2\napple,7\n';

test('csv parses into declared columns and rows', () => {
  const { columns, rows } = parseCsv(CSV);
  assert.deepEqual(columns, ['name', 'qty']);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].name, 'bolt');
});

test('csv sorts by a column, both directions', () => {
  const { rows } = parseCsv(CSV);
  assert.equal(sortRows(rows, 'qty', 'asc')[0].name, 'widget');
  assert.equal(sortRows(rows, 'qty', 'desc')[0].name, 'bolt');
});

test('csv filters rows by query', () => {
  const { rows } = parseCsv(CSV);
  const view = filterRows(rows, 'app');
  assert.equal(view.length, 1);
  assert.equal(view[0].name, 'apple');
});

test('rendered table includes sort headers, filter input and row counts', () => {
  const html = renderTable(CSV, { name: 'data.csv', size: CSV.length });
  assert.match(html, /kv-filter/);
  assert.match(html, /data-field="qty"/);
  assert.match(html, /of 3 rows/);
});

test('json renders as a tree', () => {
  const html = renderTree({ a: { b: 1 } }, 'x.json');
  assert.match(html, /kv-key">a</);
  assert.match(html, /kv-leaf">1</);
});

test('yaml renders as a tree', () => {
  const tree = parseInput('root:\n  child: hello\n  n: 42\n  ok: true\n');
  assert.deepEqual(tree, { root: { child: 'hello', n: 42, ok: true } });
  const html = renderTree(tree, 'conf.yaml');
  assert.match(html, /kv-key">root</);
  assert.match(html, /kv-leaf">hello</);
});

test('a file over the size limit renders the plain message with a download link (csv)', () => {
  const big = CSV.length;
  assert.ok(overLimit(big, big - 1));
  const html = renderTable(CSV, { name: 'big.csv', size: 10 * 1024 * 1024 });
  assert.match(html, new RegExp(TOO_LARGE_MESSAGE));
  assert.match(html, /kv-download[^>]*big\.csv/);
  assert.doesNotMatch(html, /kv-table/);
});

test('a file over the size limit renders the plain message with a download link (tree)', () => {
  const html = renderTreeFile('a: 1\n', { name: 'big.yaml', size: 10 * 1024 * 1024 });
  assert.match(html, new RegExp(TOO_LARGE_MESSAGE));
  assert.match(html, /download="big\.yaml"/);
});
