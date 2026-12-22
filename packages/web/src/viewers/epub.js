// epub viewer: chapter list + reader. epub.js (BSD-2) is the reference
// library for the format; here the container (a zip) is read directly with
// node's zlib so the web package keeps no new runtime dependency, and chapter
// markup goes through the same DOMPurify sanitiser docx.js uses. Fixed-layout
// books (rendition:layout=pre-paginated) cannot be paginated here, so they
// degrade to a plain chapter list (empty-state pattern). No network call.
import zlib from 'node:zlib';
import { SIZE_LIMIT_BYTES, tooLargeHtml } from './table.js';
import { sanitizeDocxHtml } from './docx.js';
import { escapeText as esc } from './text.js';

// bytes (Uint8Array/Buffer) -> Map<name, Buffer> for the zip members we need.
// Minimal central-directory reader: stored (0) and deflate (8) only.
function unzip(bytes) {
  const b = Buffer.from(bytes);
  const files = new Map();
  let eocd = -1;
  for (let i = b.length - 22; i >= 0 && i > b.length - 65558; i--) {
    if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip file');
  let off = b.readUInt32LE(eocd + 16);
  const count = b.readUInt16LE(eocd + 10);
  for (let n = 0; n < count; n++) {
    if (b.readUInt32LE(off) !== 0x02014b50) break;
    const method = b.readUInt16LE(off + 10);
    const compSize = b.readUInt32LE(off + 20);
    const nameLen = b.readUInt16LE(off + 28);
    const extraLen = b.readUInt16LE(off + 30);
    const commentLen = b.readUInt16LE(off + 32);
    const lho = b.readUInt32LE(off + 42);
    const name = b.toString('utf8', off + 46, off + 46 + nameLen);
    const lhNameLen = b.readUInt16LE(lho + 26);
    const lhExtraLen = b.readUInt16LE(lho + 28);
    const data = b.subarray(lho + 30 + lhNameLen + lhExtraLen, lho + 30 + lhNameLen + lhExtraLen + compSize);
    files.set(name, method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data));
    off += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const text = (x) => String(x ?? '').trim();

// Minimal XML element reader: first element matching tag (local name), its
// text and attributes. Namespaces are ignored on purpose.
function firstTag(xml, tag) {
  const m = xml.match(new RegExp(`<(?:[^>]*[\\s:])?${tag}(\\s[^>]*)?>`, 'i'));
  if (!m) return null;
  const attrs = {};
  for (const a of (m[1] || '').matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) attrs[a[1]] = a[2];
  const inner = xml.slice(m.index + m[0].length).match(new RegExp(`^(.*?)</(?:[^>]*[\\s:])?${tag}>`, 'is'));
  return { attrs, text: inner ? inner[1] : '' };
}

function attrsOf(xml, tag) {
  const el = firstTag(xml, tag);
  return el ? el.attrs : {};
}

// bytes -> { title, fixedLayout, chapters: [{ id, title, html }] } or null.
export async function parseEpub(bytes) {
  const zip = unzip(bytes);
  const containerXml = text(zip.get('META-INF/container.xml'));
  const opfPath = firstTag(containerXml, 'rootfile')?.attrs?.['full-path'];
  if (!opfPath) throw new Error('no OPF in container');
  const opf = text(zip.get(opfPath));
  if (!opf) throw new Error('empty OPF');

  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const decode = (href) => decodeURIComponent(href);

  const manifest = new Map(); // id -> { href, mediaType }
  for (const m of opf.matchAll(/<item\s[^>]*>/g)) {
    const el = m[0];
    const id = (el.match(/\bid\s*=\s*"([^"]*)"/) || [])[1];
    const href = (el.match(/\bhref\s*=\s*"([^"]*)"/) || [])[1];
    const mediaType = (el.match(/\bmedia-type\s*=\s*"([^"]*)"/) || [])[1];
    if (id && href) manifest.set(id, { href: decode(href), mediaType });
  }

  const spine = [];
  const spineEl = firstTag(opf, 'spine');
  for (const r of (spineEl?.text || '').matchAll(/<itemref\s[^>]*>/g)) {
    const idref = (r[0].match(/\bidref\s*=\s*"([^"]*)"/) || [])[1];
    if (idref) spine.push(idref);
  }

  const pkgAttrs = attrsOf(opf, 'package');
  const metaEl = firstTag(opf, 'metadata')?.text || opf;
  const fixedLayout =
    pkgAttrs.layout === 'pre-paginated' ||
    /property\s*=\s*"rendition:layout"\s+[^>]*content\s*=\s*"pre-paginated"/.test(metaEl) ||
    /<meta\s[^>]*name\s*=\s*"layout"[^>]*content\s*=\s*"pre-paginated"/.test(metaEl);

  const docTitle = firstTag(metaEl, 'title')?.text || '';

  const chapters = [];
  for (const idref of spine) {
    const item = manifest.get(idref);
    if (!item || !/x?html/.test(item.mediaType || '')) continue;
    const doc = text(zip.get(base + item.href));
    if (!doc) continue;
    const body = firstTag(doc, 'body')?.text || '';
    const title =
      firstTag(doc, 'h1')?.text?.replace(/<[^>]*>/g, '') ||
      firstTag(doc, 'h2')?.text?.replace(/<[^>]*>/g, '') ||
      firstTag(doc, 'title')?.text ||
      `Chapter ${chapters.length + 1}`;
    chapters.push({
      id: idref,
      title: text(title),
      // Strip scripts/handlers first (sanitizeDocxHtml keeps structural tags).
      html: await sanitizeDocxHtml(body),
    });
  }

  return {
    title: text(docTitle) || 'Untitled book',
    fixedLayout,
    chapters,
  };
}

// { title, fixedLayout, chapters } -> the chapter list (<nav> + <ol>), with a
// plain note when the book is fixed-layout (its limit).
export function epubChapterList(parsed) {
  const items = parsed.chapters
    .map((c, i) => `<li><a href="#kv-epub-c${i}">${esc(c.title)}</a></li>`)
    .join('');
  const note = parsed.fixedLayout
    ? `<p class="kv-epub-limit" role="note">Fixed-layout book: shown as a plain chapter list.</p>`
    : '';
  return (
    `<nav class="kv-epub-toc" role="navigation" aria-label="Chapters">` +
    `<ol>${items}</ol></nav>${note}`
  );
}

// bytes + options -> html. Every spine chapter renders inline (anchored
// sections); over the size limit we show the plain message + download link.
export async function renderEpub(bytes, { name = 'book.epub', size = null } = {}) {
  const len = size ?? (bytes && (bytes.byteLength ?? bytes.length)) ?? 0;
  if (len > SIZE_LIMIT_BYTES) return tooLargeHtml(name, len);
  const parsed = await parseEpub(bytes);
  const reader = parsed.fixedLayout
    ? ''
    : parsed.chapters
        .map(
          (c, i) =>
            `<section id="kv-epub-c${i}" class="kv-epub-chapter"><h2>${esc(c.title)}</h2>${c.html}</section>`,
        )
        .join('');
  return (
    `<div class="kv-epub"><p class="kv-epub-title">${esc(parsed.title)}</p>` +
    `${epubChapterList(parsed)}<div class="kv-epub-reader">${reader}</div></div>`
  );
}
