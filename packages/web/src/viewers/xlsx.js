// xlsx table viewer: SheetJS community, data only. Macros (.xlsm vbaProject), formulas and
// cell HTML are never read, run or rendered; every cell is escaped text. Reuses table.js
// for the size limit and the row filter. No network call.
import * as XLSX from 'xlsx';
import { SIZE_LIMIT_BYTES, tooLargeHtml, filterRows } from './table.js';

function esc(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

// bytes (Uint8Array/ArrayBuffer/Buffer) -> [{ name, columns, rows }]; rows are objects keyed by column.
export function parseXlsx(bytes) {
  const wb = XLSX.read(bytes, {
    type: 'array', bookVBA: false, cellFormula: false, cellHTML: false, cellStyles: false,
  });
  return wb.SheetNames.map((name) => {
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: false, blankrows: false });
    if (grid.length === 0) return { name, columns: [], rows: [] };
    const seen = new Map();
    const columns = grid[0].map((h, i) => {
      let c = String(h).trim() || `Column ${i + 1}`;
      const n = seen.get(c) || 0;
      seen.set(c, n + 1);
      if (n) c = `${c} (${n + 1})`;
      return c;
    });
    const rows = grid.slice(1).map((cells) => {
      const row = {};
      columns.forEach((c, i) => { row[c] = String(cells[i] ?? ''); });
      return row;
    });
    return { name, columns, rows };
  });
}

function sheetHtml({ name, columns, rows }, query) {
  const view = filterRows(rows, query);
  const head = columns.map((c) => `<th data-field="${esc(c)}">${esc(c)}</th>`).join('');
  const body = view
    .map((row) => `<tr>${columns.map((c) => `<td>${esc(row[c] ?? '')}</td>`).join('')}</tr>`)
    .join('');
  return (
    `<section class="kv-sheet" data-sheet="${esc(name)}"><h3 class="kv-sheet-name">${esc(name)}</h3>` +
    `<table class="kv-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>` +
    `<p class="kv-note">${view.length} of ${rows.length} rows</p></section>`
  );
}

export function renderXlsx(bytes, { query = '', name = 'file.xlsx', size = null } = {}) {
  const len = size ?? (bytes && (bytes.byteLength ?? bytes.length)) ?? 0;
  if (len > SIZE_LIMIT_BYTES) return tooLargeHtml(name, len);
  const sheets = parseXlsx(bytes);
  return (
    `<div class="kv-table-wrap">` +
    `<input class="kv-filter" type="search" placeholder="Filter rows" value="${esc(query)}">` +
    sheets.map((s) => sheetHtml(s, query)).join('') +
    `</div>`
  );
}
