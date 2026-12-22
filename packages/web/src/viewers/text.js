// Plain text / code viewer: escaped text in <pre>, with the same size limit as table.js.
import { overLimit, tooLargeHtml } from './table.js';

export function escapeText(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function renderText(text, { name = 'file.txt', size = null } = {}) {
  const bytes = size ?? Buffer.byteLength(String(text));
  if (overLimit(bytes)) return tooLargeHtml(name, bytes);
  return `<pre class="kv-text"><code>${escapeText(text)}</code></pre>`;
}
