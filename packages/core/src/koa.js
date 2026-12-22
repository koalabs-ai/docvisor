// .koa reader: KOALang lines shown as an op table. Never executes, never calls koalang.
// A malformed line is kept and reported with its 1-based line number.
import { splitFrontmatter } from './index.js';

/** Tokenize one KOALang line: code value... key=value... +flag. Returns null when malformed. */
export function tokenizeKoaLine(line) {
  const tokens = [];
  const re = /"((?:[^"\\]|\\.)*)"|(\S+)/g;
  let m;
  while ((m = re.exec(line)) !== null) {
    if (m[1] !== undefined) tokens.push({ raw: m[0], text: m[1].replace(/\\(.)/g, '$1'), quoted: true });
    else tokens.push({ raw: m[0], text: m[2], quoted: false });
  }
  // An odd number of quotes means an unterminated string: malformed.
  if ((line.match(/"/g) || []).length % 2 !== 0) return null;
  if (tokens.length === 0) return null;
  const [head, ...rest] = tokens;
  const values = [];
  const options = {};
  const flags = [];
  for (const t of rest) {
    if (t.quoted || !/^[+]/.test(t.text)) {
      const kv = !t.quoted && t.text.includes('=') ? t.text.indexOf('=') : -1;
      if (kv > 0) options[t.text.slice(0, kv)] = t.text.slice(kv + 1);
      else values.push(t.text);
    } else flags.push(t.text.slice(1));
  }
  return { code: head.text, values, options, flags };
}

/** Parse a .koa document: optional frontmatter, body = KOALang lines as table rows. */
export function parseKoa({ path, text }) {
  if (!String(path).toLowerCase().endsWith('.koa')) throw new Error('not a .koa file: ' + path);
  const { meta, body } = splitFrontmatter(text);
  const rows = [];
  const lines = body.split(/\r?\n/);
  // Body lines are numbered over the whole file so the number matches the editor.
  const offset = text.length - body.length;
  const startLine = offset === 0 ? 1 : text.slice(0, offset).split(/\r?\n/).length;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].replace(/\r$/, '');
    const line = startLine + i;
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const tok = tokenizeKoaLine(raw);
    if (tok) rows.push({ line, ok: true, ...tok, error: null });
    else rows.push({ line, code: raw.trim().split(/\s+/)[0] || null, values: [], options: {}, flags: [], ok: false, error: 'malformed KOALang line' });
  }
  return { kind: 'koa', meta, title: (meta && meta.title) || 'Untitled', rows };
}
