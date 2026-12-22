// @koa-visor/core block registry: one canonical place for the koa-* fenced block types.
// Pure functions: YAML in, static HTML out. No DOM access, no network, no JavaScript in the
// fallback output — every block renders as a still image / plain HTML a no-JS viewer can show.
// A block whose referenced file is missing (or empty) renders a visible notice with the path,
// never a throw; an unknown block kind renders the source as visible code with a notice.
import * as yaml from 'js-yaml';
import { esc, safeUrl } from './index.js';

// Every block declares: the YAML field that names its main file (fileField, when any),
// and a fallback() that returns static HTML (no <script>, no on* handlers) from the parsed data.
export const BLOCKS = {
  'koa-maqueta': {
    fileField: 'maqueta',
    schema: { maqueta: 'path (required): maqueta bundle to mount', title: 'string: caption', height: 'number: css px height' },
    fallback(d) {
      return `<figure class="koa-block-fallback koa-maqueta"${d.height ? ` style="min-height:${Number(d.height) | 0}px"` : ''}><div class="koa-block-placeholder" role="img" aria-label="maqueta ${esc(d.title || d.maqueta)}">maqueta</div>${cap(d.title, d.maqueta)}</figure>`;
    },
  },
  'koa-diagram': {
    fileField: null, // mermaid text inline, or a pre-rendered still via `src`
    schema: { mermaid: 'string: mermaid source (inline)', src: 'path: pre-rendered still image', alt: 'string: still alt text' },
    fallback(d) {
      if (d.src) {
        const img = imgTag(d.src, d.alt || 'diagram');
        return img ? `<figure class="koa-block-fallback koa-diagram">${img}</figure>` : `<figure class="koa-block-fallback koa-diagram"></figure>`;
      }
      return `<figure class="koa-block-fallback koa-diagram"><pre class="koa-diagram-source">${esc(d.mermaid || '')}</pre></figure>`;
    },
  },
  'koa-gallery': {
    fileField: 'images',
    schema: { images: 'list of paths (required): the gallery images', title: 'string: caption' },
    fallback(d) {
      const first = Array.isArray(d.images) && d.images.length ? d.images[0] : null;
      const n = Array.isArray(d.images) ? d.images.length : 0;
      return `<figure class="koa-block-fallback koa-gallery">${imgTag(first, d.title || 'gallery image 1 of ' + n)}${cap(d.title, `${n} image${n === 1 ? '' : 's'}`)}</figure>`;
    },
  },
  'koa-video': {
    fileField: 'src',
    schema: { src: 'path (required): video file', poster: 'path: still shown in the fallback', title: 'string: caption' },
    fallback(d) {
      const poster = d.poster || '';
      return `<figure class="koa-block-fallback koa-video">${imgTag(poster, d.title || 'video still')}${cap(d.title, d.src)}</figure>`;
    },
  },
  'koa-table': {
    fileField: 'data', // optional: inline rows work too; only a given-but-missing path reports
    inlineIf: (d) => Array.isArray(d.rows) && d.rows.length,
    schema: { data: 'path to csv/json (required) or inline rows', columns: 'list: column order', title: 'string: caption' },
    fallback(d) {
      const rows = Array.isArray(d.rows) ? d.rows : [];
      const cols = Array.isArray(d.columns) && d.columns.length ? d.columns : (rows[0] || []);
      const body = rows.slice(1).map((r) => '<tr>' + cols.map((_c, i) => `<td>${esc(r[i] != null ? r[i] : '')}</td>`).join('') + '</tr>').join('');
      const head = cols.map((c) => `<th>${esc(String(c))}</th>`).join('');
      return `<figure class="koa-block-fallback koa-table">${d.title ? `<figcaption>${esc(d.title)}</figcaption>` : ''}<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></figure>`;
    },
  },
  'koa-plan': {
    fileField: null,
    schema: { steps: 'list of {title, detail} or strings (required): plan steps', title: 'string: caption' },
    fallback(d) {
      const steps = Array.isArray(d.steps) ? d.steps : [];
      const li = steps.map((s) => typeof s === 'string' ? `<li>${esc(s)}</li>` : `<li><strong>${esc(s.title || '')}</strong>${s.detail ? ` — ${esc(s.detail)}` : ''}</li>`).join('');
      return `<figure class="koa-block-fallback koa-plan">${d.title ? `<figcaption>${esc(d.title)}</figcaption>` : ''}<ol>${li}</ol></figure>`;
    },
  },
  'koa-sketch': {
    fileField: 'src',
    schema: { src: 'path (required): sketch image', title: 'string: caption' },
    fallback(d) {
      return `<figure class="koa-block-fallback koa-sketch">${imgTag(d.src, d.title || 'sketch')}${d.title ? `<figcaption>${esc(d.title)}</figcaption>` : ''}</figure>`;
    },
  },
};

export const BLOCK_NAMES = Object.keys(BLOCKS);

// every URL a block renders goes through safeUrl: a rejected one is dropped (the image is omitted)
const imgTag = (url, alt) => {
  const u = safeUrl(url, 'image');
  return u == null || u === '' ? '' : `<img src="${esc(u)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
};

const cap = (title, sub) => `<figcaption>${title ? esc(title) : ''}${sub ? `<span class="koa-block-ref">${esc(sub)}</span>` : ''}</figcaption>`;

/** Parse the YAML body of one koa-* fenced block into a mapping. Throws only on non-mapping bodies. */
export function parseBlockData(body) {
  const v = yaml.load(body);
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('block body must be a YAML mapping');
  return v;
}

/**
 * Render one block to static fallback HTML.
 * name: block kind ('koa-table', ...). bodyOrData: raw fenced text or an already-parsed mapping.
 * opts.exists(path): optional predicate; when it returns false (or the file field is empty),
 * the notice fallback with the path is returned — never a throw.
 * Returns { name, html, missing } where missing is the reported path or null.
 */
export function renderBlock(name, bodyOrData, opts = {}) {
  const def = BLOCKS[name];
  if (!def) {
    const src = typeof bodyOrData === 'string' ? bodyOrData : yaml.dump(bodyOrData);
    return { name, html: unknownBlockHtml(name, src), missing: null };
  }
  let d;
  try {
    d = typeof bodyOrData === 'string' ? parseBlockData(bodyOrData) : bodyOrData;
  } catch (e) {
    return { name, html: noticeHtml(name, 'invalid block body: ' + e.message), missing: null };
  }
    const fileField = def.fileField;
    if (fileField && !(def.inlineIf && def.inlineIf(d))) {
    const v = d[fileField];
    const paths = Array.isArray(v) ? v : [v];
    const first = paths.find((p) => p == null || p === '' || (opts.exists ? !opts.exists(p) : false));
    if (v == null || v === '' || (Array.isArray(v) && !v.length) || first != null) {
      const p = first != null ? first : (Array.isArray(v) ? v[0] : v);
      return { name, html: missingFileHtml(name, p), missing: String(p ?? '') || '(no path given)' };
    }
  }
  return { name, html: def.fallback(d), missing: null };
}

function noticeHtml(name, msg) {
  return `<div class="koa-block koa-block-notice" data-block="${esc(name)}" role="note"><strong>Block "${esc(name)}" not rendered:</strong> ${esc(msg)}</div>`;
}

function missingFileHtml(name, path) {
  return noticeHtml(name, `file not found: ${String(path ?? '(no path given)')}`);
}

function unknownBlockHtml(name, src) {
  return `<div class="koa-block koa-block-unknown" data-block="${esc(name)}" role="note"><strong>Unknown block "${esc(name)}".</strong> Known kinds: ${BLOCK_NAMES.map(esc).join(', ')}.\n<pre><code>${esc(src)}</code></pre></div>`;
}
