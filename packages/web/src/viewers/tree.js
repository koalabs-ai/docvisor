// JSON / YAML tree viewer. Renders a collapsible <details>-based tree,
// dependency-free. Files over the size limit get the plain message plus
// a download link instead of being parsed.

import { SIZE_LIMIT_BYTES, overLimit, tooLargeHtml } from './table.js';

export { SIZE_LIMIT_BYTES, overLimit, tooLargeHtml };

// Minimal YAML subset parser: nested maps by indentation, scalar leaves.
export function parseYaml(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n')
    .filter((l) => l.trim() !== '' && !/^\s*#/.test(l));
  let i = 0;

  function parseBlock(indent) {
    const obj = {};
    while (i < lines.length) {
      const line = lines[i];
      const lead = line.length - line.trimStart().length;
      if (lead < indent) break;
      if (lead > indent) { i++; continue; }
      const m = line.trim().match(/^([^:]+):\s*(.*)$/);
      if (!m) { i++; continue; }
      const key = m[1].trim().replace(/^["']|["']$/g, '');
      const rest = m[2].trim();
      i++;
      if (rest === '') {
        obj[key] = parseBlock(i < lines.length ? lines[i].length - lines[i].trimStart().length : Infinity) || null;
      } else {
        obj[key] = scalar(rest);
      }
    }
    return obj;
  }

  function scalar(s) {
    s = s.replace(/^["']|["']$/g, '');
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null' || s === '~') return null;
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
    return s;
  }

  return parseBlock(0);
}

export function parseInput(text) {
  const t = String(text).trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    try { return JSON.parse(t); } catch { /* fall through */ }
  }
  return parseYaml(t);
}

export function renderTree(node, label = 'root') {
  const inner = build(node);
  return `<div class="kv-tree"><details open><summary class="kv-tree-root">${esc(label)}</summary>${inner}</details></div>`;
}

export function renderTreeFile(text, { name = 'file', size = null } = {}) {
  if (size !== null && overLimit(size)) return tooLargeHtml(name, size);
  return renderTree(parseInput(text), name);
}

function build(node) {
  if (node === null) return '<span class="kv-leaf kv-null">null</span>';
  if (Array.isArray(node)) {
    if (node.length === 0) return '<span class="kv-leaf">[]</span>';
    return node.map((item, idx) => (
      `<div class="kv-tree-node"><details open><summary>${idx}</summary>${build(item)}</details></div>`
    )).join('');
  }
  if (typeof node === 'object') {
    const keys = Object.keys(node);
    if (keys.length === 0) return '<span class="kv-leaf">{}</span>';
    return keys.map((k) => (
      `<div class="kv-tree-node"><details open><summary class="kv-key">${esc(k)}</summary>${build(node[k])}</details></div>`
    )).join('');
  }
  return `<span class="kv-leaf">${esc(String(node))}</span>`;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}
