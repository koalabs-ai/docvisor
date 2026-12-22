// ipynb viewer: parses the notebook JSON (nbformat v4, cell-level v3 fields
// tolerated) and renders cells as escaped text with outputs as sanitised html.
// Nothing is executed: the file's JSON is only read, source strings are
// escaped, and output html goes through DOMPurify before display. Reuses
// table.js for the size limit. Widgets and interactive outputs are not shown,
// so widget-bearing cells show an honest limit notice (empty-state pattern).
// No network call.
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

function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

// raw/text/lines source shapes (nbformat allows string or string[]) -> string.
function sourceText(src) {
  if (typeof src === 'string') return src;
  if (Array.isArray(src)) return src.join('');
  return '';
}

// Output html text is untrusted markup: sanitise before it touches the page.
export async function sanitizeOutputHtml(html) {
  const clean = await purifier();
  return clean.sanitize(String(html ?? ''), {
    ALLOWED_ATTR: ['href', 'src', 'alt', 'class'],
  });
}

// One output object (nbformat v4) -> html, sanitised. Widgets and any
// interactive output are not shown.
export async function outputHtml(out) {
  if (!out || typeof out !== 'object') return '';
  if (out.output_type === 'stream') {
    return `<pre class="kv-ipynb-out">${esc(sourceText(out.text))}</pre>`;
  }
  if (out.output_type === 'error') {
    return `<pre class="kv-ipynb-error">${esc(sourceText(out.traceback))}</pre>`;
  }
  if (out.output_type === 'display_data' || out.output_type === 'execute_result') {
    const data = out.data || {};
    if (data['text/html']) {
      return `<div class="kv-ipynb-html">${await sanitizeOutputHtml(sourceText(data['text/html']))}</div>`;
    }
    if (data['image/svg+xml']) {
      const svg = await sanitizeOutputHtml(sourceText(data['image/svg+xml']));
      const b64 = Buffer
        ? Buffer.from(svg).toString('base64')
        : btoa(unescape(encodeURIComponent(svg)));
      return `<img class="kv-ipynb-img" alt="notebook output" src="data:image/svg+xml;base64,${b64}">`;
    }
    if (data['image/png'] || data['image/jpeg']) {
      const [mime, b64] = data['image/png']
        ? ['image/png', data['image/png']]
        : ['image/jpeg', data['image/jpeg']];
      return `<img class="kv-ipynb-img" alt="notebook output" src="data:${mime};base64,${esc(b64)}">`;
    }
    if (data['text/plain']) {
      return `<pre class="kv-ipynb-out">${esc(sourceText(data['text/plain']))}</pre>`;
    }
  }
  // widget / vnd .* outputs are never executed or rendered: honest notice.
  return '<div class="kv-ipynb-limit" role="note">Widgets and interactive outputs are not shown.</div>';
}

// bytes (Uint8Array/ArrayBuffer/Buffer) -> html for the notebook body.
// The notebook is parsed, never run: source cells become escaped text.
export async function parseIpynb(bytes) {
  const nb = JSON.parse(new TextDecoder().decode(Buffer.from(bytes)));
  const cells = Array.isArray(nb.cells) ? nb.cells : [];
  const parts = [];
  for (const cell of cells) {
    if (!cell || typeof cell !== 'object') continue;
    const src = esc(sourceText(cell.source));
    const kind = cell.cell_type === 'markdown' ? 'md'
      : cell.cell_type === 'raw' ? 'raw' : 'code';
    parts.push(`<section class="kv-ipynb-cell kv-ipynb-${kind}"><pre class="kv-ipynb-src">${src}</pre>`);
    if (kind === 'code' && Array.isArray(cell.outputs)) {
      for (const out of cell.outputs) parts.push(await outputHtml(out));
    }
    parts.push('</section>');
  }
  return parts.join('');
}

export async function renderIpynb(bytes, { name = 'notebook.ipynb', size = null } = {}) {
  const len = size ?? (bytes && (bytes.byteLength ?? bytes.length)) ?? 0;
  if (len > SIZE_LIMIT_BYTES) return tooLargeHtml(name, len);
  const html = await parseIpynb(bytes);
  return `<div class="kv-ipynb">${html}</div>`;
}
