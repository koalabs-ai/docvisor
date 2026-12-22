// pdf viewer: pdfjs-dist (Apache-2.0) extracts the text layer per page and
// powers search. Uses the legacy build (works in node without a worker) and
// runs workerless. Reuses table.js for the size limit with a plain message
// and a download link. No network call.
import { SIZE_LIMIT_BYTES, tooLargeHtml } from './table.js';

// Legacy build: synchronous parser, no worker needed under node.
async function engine() {
  return import('pdfjs-dist/legacy/build/pdf.mjs');
}

// bytes (Uint8Array/ArrayBuffer/Buffer) -> { doc, pages: [{ num, text }] }
// text: one string per page, items joined with spaces (pdf.js gives positioned
// items; whitespace is lost, so we join with ' ' to keep words separable).
export async function parsePdf(bytes) {
  const pdfjs = await engine();
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes?.buffer ?? bytes);
  // pdfjs rejects Buffer (Uint8Array subclass); hand it a plain Uint8Array copy.
  const data = new Uint8Array(u8);
  const doc = await pdfjs.getDocument({
    data,
    useWorkerFetch: false,
    isEvalSupported: false,
    disableWorker: true,
  }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const text = content.items.map((it) => it.str).join(' ');
    pages.push({ num: n, text });
  }
  return { doc, pages };
}

// query (string, case-insensitive) -> [{ page, text }] snippets containing it.
export async function searchPdf(bytes, query) {
  const q = String(query).toLowerCase();
  if (!q) return [];
  const { pages } = await parsePdf(bytes);
  const matches = [];
  for (const p of pages) {
    if (p.text.toLowerCase().includes(q)) {
      matches.push({ page: p.num, text: p.text.slice(0, 300) });
    }
  }
  return matches;
}

// Thumbnails: rendering to canvas needs a native canvas backend under node,
// so the markup ships page-number placeholder tiles; the text layer per page
// is the real content. Each page is a section with the text layer inline.
function escHtml(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export async function renderPdf(bytes, { name = 'file.pdf', size = null, query = '' } = {}) {
  const len = size ?? (bytes && (bytes.byteLength ?? bytes.length)) ?? 0;
  if (len > SIZE_LIMIT_BYTES) return tooLargeHtml(name, len);
  const { pages } = await parsePdf(bytes);
  const thumbs = pages
    .map((p) => `<li class="kv-pdf-thumb" data-page="${p.num}">Page ${p.num}</li>`)
    .join('');
  const q = String(query).toLowerCase();
  const body = pages
    .map((p) => {
      const hit = q && p.text.toLowerCase().includes(q);
      const safe = escHtml(p.text);
      const text = hit
        ? safe.replace(
            new RegExp(escHtml(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'),
            (m) => `<mark>${m}</mark>`,
          )
        : safe;
      return `<section class="kv-pdf-page" data-page="${p.num}"><p class="kv-pdf-text">${text}</p></section>`;
    })
    .join('');
  return `<div class="kv-pdf"><ul class="kv-pdf-thumbs">${thumbs}</ul>${body}</div>`;
}
