// @koa-visor/core: the render pipeline. Pure functions, no DOM access of its own, no network.
// parse({ path, text }, opts) -> { kind, meta, title, html, headings, blocks, data }
// Untrusted input: every HTML string goes through DOMPurify. In Node pass a DOMPurify bound to a window
// (for example jsdom): createPurify(window). In a browser the default DOMPurify import works.
import { Marked } from 'marked';
import DOMPurify from 'dompurify';
import * as yaml from 'js-yaml';

export const LIMIT = { text: 5e6, docx: 25e6, pdf: 100e6 };
export const KINDS = { md: 'md', markdown: 'md', docx: 'docx', pdf: 'pdf', csv: 'csv', json: 'json', yaml: 'json', yml: 'json', txt: 'txt' };
export const MAX_CSV_ROWS = 2000;

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const slug = (t) => t.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-') || 'section';

export function kindOf(path) {
  return KINDS[String(path).split('.').pop().toLowerCase()] || 'txt';
}

/** Throws when `bytes` is over the limit for `kind` (md, csv, json, txt use the text limit). */
export function checkSize(bytes, kind) {
  const limit = LIMIT[kind] || LIMIT.text;
  if (bytes > limit) throw new Error('file too large (' + Math.round(bytes / 1e6) + ' MB, limit ' + Math.round(limit / 1e6) + ' MB)');
  return limit;
}

export function splitFrontmatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: null, body: src };
  let fm = null;
  try { fm = yaml.load(m[1]); } catch { fm = null; }
  return { meta: fm && typeof fm === 'object' && !Array.isArray(fm) ? fm : null, body: src.slice(m[0].length) };
}

export const DATA_IMAGE_CAP = 64 * 1024;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n', nbsp: '\u00a0' };
const decodeEntities = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));?/gi, (m, h, d, n) => {
  if (n) return Object.prototype.hasOwnProperty.call(NAMED, n.toLowerCase()) ? NAMED[n.toLowerCase()] : m;
  const cp = h ? parseInt(h, 16) : parseInt(d, 10);
  return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
});

/**
 * The one place that decides whether a URL may be rendered. kind: 'link' | 'image' | 'embed'.
 * Allows http:, https:, mailto: and relative paths; data: only for small raster images.
 * Returns the original value when safe, or null (the caller drops it, never rewrites it).
 */
export function safeUrl(value, kind = 'link') {
  if (value == null) return null;
  const raw = String(value);
  // decode entities (twice, for double encoding), then strip whitespace and control chars
  let v = decodeEntities(decodeEntities(raw));
  v = v.replace(/[\u0000-\u0020\u007f-\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]/g, '');
  if (!v) return null;
  if (v.startsWith('//') || v.startsWith('\\\\') || v.startsWith('/\\') || v.startsWith('\\/')) return null;
  const m = v.match(/^([^/?#]*?):/);
  if (!m) return raw;
  const scheme = m[1].toLowerCase();
  if (scheme === 'http' || scheme === 'https' || scheme === 'mailto') return raw;
  if (scheme === 'data' && kind === 'image') {
    if (raw.length > DATA_IMAGE_CAP) return null;
    return /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]*$/i.test(v) ? raw : null;
  }
  return null;
}

const EXTERNAL = /^[a-z][a-z0-9+.-]*:|^\/\//i;

function sanitize(html, purify, extra = {}) {
  const p = purify || DOMPurify;
  if (!p || p.isSupported === false || typeof p.sanitize !== 'function') {
    throw new Error('no DOM available: pass opts.purify (DOMPurify bound to a window, e.g. jsdom)');
  }
  const hook = (node) => {
    if (node.tagName === 'IMG') {
      const src = node.getAttribute('src') || '';
      if (EXTERNAL.test(src) && !/^data:image\//i.test(src)) { node.removeAttribute('src'); node.removeAttribute('srcset'); node.setAttribute('data-blocked', 'external'); }
    } else if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      if (/^https?:\/\//i.test(href)) { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer'); }
    }
  };
  p.addHook('afterSanitizeAttributes', hook);
  try {
    return p.sanitize(html, { ADD_ATTR: ['data-b', 'target'], FORBID_TAGS: ['style', 'form'], ...extra });
  } finally {
    p.removeHook('afterSanitizeAttributes', hook);
  }
}

function markdownToHtml(body, { headings, blocks, anchorHref }) {
  const used = new Set();
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading(t) {
        const id = slug(t.text);
        let u = id, n = 1;
        while (used.has(u)) u = id + '-' + n++;
        used.add(u);
        headings.push({ level: t.depth, text: t.text.replace(/[`*_]/g, ''), id: u });
        return `<h${t.depth} id="${u}" tabindex="-1">${this.parser.parseInline(t.tokens)}<a class="anchor" href="${esc(anchorHref(u))}" aria-label="Link to this section"></a></h${t.depth}>\n`;
      },
      code(t) {
        const lang = (t.lang || '').split(/\s/)[0];
        if (lang.startsWith('koa-')) { blocks.push({ lang, body: t.text }); return `<div class="koa-block" data-b="${blocks.length - 1}"></div>\n`; }
        if (lang === 'mermaid') { blocks.push({ lang: 'koa-diagram', body: '', mermaid: t.text }); return `<div class="koa-block" data-b="${blocks.length - 1}"></div>\n`; }
        return `<pre><code${lang ? ` class="language-${esc(lang)}"` : ''}>${esc(t.text)}</code></pre>\n`;
      },
      image(t) { const u = safeUrl(t.href, 'image'); return u == null ? esc(t.text || '') : `<img src="${esc(u)}" alt="${esc(t.text || '')}"${t.title ? ` title="${esc(t.title)}"` : ''} loading="lazy" decoding="async">`; },
      link(t) { const u = safeUrl(t.href, 'link'); const inner = this.parser.parseInline(t.tokens); return u == null ? inner : `<a href="${esc(u)}"${t.title ? ` title="${esc(t.title)}"` : ''}>${inner}</a>`; },
    },
  });
  const withWiki = body.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, s, l) => `<span class="chip">${esc((l || s).trim())}</span>`);
  return marked.parse(withWiki, { async: false });
}

export function parseCsv(t) {
  const rows = [];
  let r = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n') { r.push(f); rows.push(r); r = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f !== '' || r.length) { r.push(f); rows.push(r); }
  return rows;
}

/** Parse one document. input = { path, text } or a string (then opts.path names the kind). */
export function parse(input, opts = {}) {
  const path = typeof input === 'string' ? opts.path || 'document.md' : input.path;
  const text = typeof input === 'string' ? input : input.text;
  const kind = opts.kind || kindOf(path);
  const name = String(path).split('/').pop();
  if (kind === 'pdf' || kind === 'docx') throw new Error(kind + ' is binary: use its viewer in @koa-visor/web');
  checkSize(new TextEncoder().encode(text).length, kind);
  const out = { kind, path, meta: null, title: name, html: '', headings: [], blocks: [], data: null };

  if (kind === 'md') {
    const { meta, body } = splitFrontmatter(text);
    const anchorHref = opts.anchorHref || ((id) => '#' + id);
    const raw = markdownToHtml(body, { headings: out.headings, blocks: out.blocks, anchorHref });
    let html = sanitize(raw, opts.purify);
    // the title appears once: the first H1 of the body wins, otherwise the frontmatter name
    let title = meta && (meta.title || meta.name);
    const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/);
    if (h1) {
      const i = out.headings.findIndex((h) => h.level === 1);
      title = i >= 0 ? out.headings[i].text : h1[1].replace(/<[^>]+>/g, '').trim();
      if (i >= 0) out.headings.splice(i, 1);
      html = html.replace(h1[0], '');
    }
    out.meta = meta;
    out.title = title || name;
    out.html = html;
    return out;
  }
  if (kind === 'csv') {
    const rows = parseCsv(text);
    out.data = { rows: rows.slice(0, MAX_CSV_ROWS + 1), total: Math.max(0, rows.length - 1), truncated: rows.length > MAX_CSV_ROWS + 1 };
    return out;
  }
  if (kind === 'json') {
    const ext = String(path).split('.').pop().toLowerCase();
    try { out.data = ext === 'json' ? JSON.parse(text) : yaml.load(text); } catch (e) { throw new Error('not valid ' + ext + ': ' + e.message); }
    return out;
  }
  out.data = text;
  return out;
}

/** Parse the YAML body of one `koa-*` block; the same rule the viewers use. */
export function parseBlock(b) {
  if (b.mermaid != null) return { mermaid: b.mermaid };
  const v = yaml.load(b.body);
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('block body must be a YAML mapping');
  return v;
}

export const createPurify = (window) => DOMPurify(window);
