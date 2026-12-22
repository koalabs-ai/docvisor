// docx viewer: mammoth (BSD-2) converts the document to HTML and DOMPurify
// sanitises it, so scripts or handlers inside the document never run. Reuses
// table.js for the size limit with a plain message and a download link.
// No network call. mammoth.convertToHtml is async; renderDocx awaits it.
import mammoth from 'mammoth';
import DOMPurify from 'dompurify';
import { SIZE_LIMIT_BYTES, tooLargeHtml } from './table.js';

// DOMPurify needs a window: in the browser the global one is there; under node
// (tests, CLI) jsdom provides it, imported dynamically so browser bundles never
// pull it in.
async function purifier() {
  if (typeof window !== 'undefined' && window.document) return DOMPurify(window);
  const { JSDOM } = await import('jsdom');
  return DOMPurify(new JSDOM('').window);
}

// html (string) -> html with scripts, handlers and dangerous tags stripped.
export async function sanitizeDocxHtml(html) {
  const clean = await purifier();
  return clean.sanitize(html, { ALLOWED_ATTR: ['href', 'src', 'alt', 'colspan', 'rowspan'] });
}

// bytes (Uint8Array/ArrayBuffer/Buffer) -> html for the document body.
export async function parseDocx(bytes) {
  const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
  return sanitizeDocxHtml(html);
}

export async function renderDocx(bytes, { name = 'file.docx', size = null } = {}) {
  const len = size ?? (bytes && (bytes.byteLength ?? bytes.length)) ?? 0;
  if (len > SIZE_LIMIT_BYTES) return tooLargeHtml(name, len);
  const html = await parseDocx(bytes);
  return `<div class="kv-docx">${html}</div>`;
}
