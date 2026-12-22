// Registry: file extension (no dot) -> viewer name.
export const VIEWERS = {
  csv: 'table',
  xlsx: 'xlsx',
  json: 'tree', yaml: 'tree', yml: 'tree',
  docx: 'docx',
  epub: 'epub',
  pdf: 'pdf',
  png: 'image', jpg: 'image', jpeg: 'image', svg: 'image',
  txt: 'text',
  js: 'text', mjs: 'text', cjs: 'text', ts: 'text', py: 'text', sh: 'text',
  css: 'text', html: 'text', md: 'text', toml: 'text', go: 'text', rs: 'text',
  sql: 'text', ini: 'text', log: 'text',
};

export function viewerFor(filename) {
  const s = String(filename || '');
  const i = s.lastIndexOf('.');
  const ext = i >= 0 ? s.slice(i + 1).toLowerCase() : '';
  return VIEWERS[ext] || 'text';
}
