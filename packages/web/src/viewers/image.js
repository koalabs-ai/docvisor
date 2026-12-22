// Image viewer: always an <img> with a data/blob/http(s) src. SVG is never
// inlined as markup (scripts could run); the browser sandboxes it inside <img>.
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' };

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function mimeFor(name) {
  const ext = String(name).split('.').pop().toLowerCase();
  return MIME[ext] || 'application/octet-stream';
}

export function renderImage(src, { name = 'image', alt = null } = {}) {
  const s = String(src);
  if (!/^(data:image\/|blob:|https?:)/i.test(s)) {
    return `<div class="kv-image-error" role="status">This image cannot be displayed.</div>`;
  }
  return `<img class="kv-image" src="${esc(s)}" alt="${esc(alt ?? name)}">`;
}

export function renderImageBytes(bytes, { name = 'image' } = {}) {
  const b64 = Buffer.from(bytes).toString('base64');
  return renderImage(`data:${mimeFor(name)};base64,${b64}`, { name });
}
