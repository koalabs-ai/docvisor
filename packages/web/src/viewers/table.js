// CSV table viewer (data-table pattern, koa-base): declared columns,
// sort and filter over row sets, and a size limit with a plain message
// plus a download link instead of a long page. Dependency-free.

export const SIZE_LIMIT_BYTES = 256 * 1024;
export const TOO_LARGE_MESSAGE = 'This file is too large to display.';

export function overLimit(size, limit = SIZE_LIMIT_BYTES) {
  return size > limit;
}

export function tooLargeHtml(name, size, limit = SIZE_LIMIT_BYTES) {
  return (
    `<div class="kv-too-large" role="status">` +
    `<p>${esc(TOO_LARGE_MESSAGE)}</p>` +
    `<a class="kv-download" href="#" data-download="${esc(name)}" ` +
    `download="${esc(name)}">Download ${esc(name)}</a>` +
    `</div>`
  );
}

export function parseCsv(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '');
  if (lines.length === 0) return { columns: [], rows: [] };
  const columns = lines[0].split(',').map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const cells = line.split(',');
    const row = {};
    columns.forEach((c, i) => { row[c] = (cells[i] ?? '').trim(); });
    return row;
  });
  return { columns, rows };
}

export function filterRows(rows, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) => Object.values(row).some((v) => String(v).toLowerCase().includes(q)));
}

export function sortRows(rows, field, dir = 'asc') {
  if (!field) return rows;
  const mul = dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a[field], y = b[field];
    const xn = Number(x), yn = Number(y);
    if (!Number.isNaN(xn) && !Number.isNaN(yn) && x !== '' && y !== '') return (xn - yn) * mul;
    return String(x).localeCompare(String(y)) * mul;
  });
}

export function renderTable(text, { query = '', sortField = null, sortDir = 'asc', name = 'file.csv', size = null } = {}) {
  if (size !== null && overLimit(size)) return tooLargeHtml(name, size);
  const { columns, rows } = parseCsv(text);
  const view = sortRows(filterRows(rows, query), sortField, sortDir);
  const head = columns
    .map((c) => `<th data-field="${esc(c)}">${esc(c)}</th>`)
    .join('');
  const body = view
    .map((row) => `<tr>${columns.map((c) => `<td>${esc(row[c] ?? '')}</td>`).join('')}</tr>`)
    .join('');
  return (
    `<div class="kv-table-wrap">` +
    `<input class="kv-filter" type="search" placeholder="Filter rows" value="${esc(query)}">` +
    `<table class="kv-table"><thead><tr>${head}</tr></thead>` +
    `<tbody>${body}</tbody></table>` +
    `<p class="kv-note">${view.length} of ${rows.length} rows</p>` +
    `</div>`
  );
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}
