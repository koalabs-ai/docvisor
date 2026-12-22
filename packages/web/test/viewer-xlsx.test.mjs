import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseXlsx, renderXlsx } from '../src/viewers/xlsx.js';

function book(sheets, bookType = 'xlsx') {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  }
  return XLSX.write(wb, { type: 'array', bookType });
}

test('xlsx renders as a table with columns and rows', () => {
  const bytes = book({ Stock: [['name', 'qty'], ['bolt', 10], ['widget', 2]] });
  const [s] = parseXlsx(bytes);
  assert.deepEqual(s.columns, ['name', 'qty']);
  assert.equal(s.rows.length, 2);
  const html = renderXlsx(bytes);
  assert.match(html, /<table class="kv-table">/);
  assert.match(html, /<td>bolt<\/td>/);
  assert.match(html, /2 of 2 rows/);
});

test('filter narrows the rows and every sheet is shown', () => {
  const bytes = book({ A: [['n'], ['apple'], ['pear']], B: [['n'], ['kiwi']] });
  const html = renderXlsx(bytes, { query: 'app' });
  assert.match(html, /1 of 2 rows/);
  assert.match(html, /data-sheet="B"/);
});

test('cell text is escaped, never markup', () => {
  const bytes = book({ S: [['h'], ['<script>alert(1)</script>']] });
  const html = renderXlsx(bytes);
  assert.ok(!html.includes('<script'));
  assert.match(html, /&lt;script&gt;/);
});

test('a macro-enabled xlsm renders as data only', () => {
  const bytes = book({ M: [['a', 'b'], ['1', '2']] }, 'xlsm');
  const html = renderXlsx(bytes);
  assert.match(html, /<td>1<\/td>/);
  assert.ok(!/<script|vbaProject|onerror|javascript:/i.test(html));
  const wb = XLSX.read(bytes, { type: 'array', bookVBA: false });
  assert.equal(wb.vbaraw, undefined);
});

test('an oversized file gets the plain message and a download link', () => {
  const html = renderXlsx(new Uint8Array(10), { name: 'big.xlsx', size: 300 * 1024 });
  assert.match(html, /too large/);
  assert.match(html, /Download big\.xlsx/);
});
