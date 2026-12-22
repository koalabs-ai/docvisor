// @koa-visor/core Org-mode reader.
// Zero external dependencies (Apache-2.0 safe; no GPL uniorg). Pure functions, no DOM, no network.
// Produces the same document tree shape as parse() in ./index.js:
//   { kind: 'org', path, meta, title, html, headings, blocks, data: null }

const TEXT_LIMIT = 5e6;
const TODO_KEYWORDS = new Set(['TODO', 'DONE', 'NEXT', 'WAITING', 'HOLD', 'CANCELLED', 'CANCELED', 'IN-PROGRESS']);

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  colon: ':', tab: '\t', newline: '\n', nbsp: '\u00a0',
};

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const slugOrg = (t) =>
  String(t)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-') || 'section';

function decodeEntities(s) {
  return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));?/gi, (m, h, d, n) => {
    if (n) {
      const k = n.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, k) ? NAMED_ENTITIES[k] : m;
    }
    const cp = h ? parseInt(h, 16) : parseInt(d, 10);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
  });
}

/**
 * Validate a link URL in an Org document.
 * Allows http:, https:, mailto: and relative paths (including #anchors).
 * Drops javascript:, data:, file:, vbscript:, protocol-relative //, and unknown schemes.
 */
export function safeOrgUrl(value) {
  if (value == null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  let v = decodeEntities(decodeEntities(raw));
  v = v.replace(/[\u0000-\u0020\u007f-\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]/g, '');
  if (!v) return null;
  if (v.startsWith('//') || v.startsWith('\\\\') || v.startsWith('/\\') || v.startsWith('\\/')) return null;
  const m = v.match(/^([^/?#]*?):/);
  if (!m) return raw;
  const scheme = m[1].toLowerCase();
  if (scheme === 'http' || scheme === 'https' || scheme === 'mailto') return raw;
  return null;
}

function formatPlainEmphasis(raw) {
  let s = esc(raw);
  s = s.replace(/(^|[\s({'"])\*([^\s*](?:[^*]*?[^\s*])?)\*(?=$|[\s.,;:!?)'"}])/g, '$1<strong>$2</strong>');
  s = s.replace(/(^|[\s({'"])\/([^\s/](?:[^/]*?[^\s/])?)\/(?=$|[\s.,;:!?)'"}])/g, '$1<em>$2</em>');
  s = s.replace(/(^|[\s({'"])\+([^\s+](?:[^+]*?[^\s+])?)\+(?=$|[\s.,;:!?)'"}])/g, '$1<del>$2</del>');
  return s;
}

function renderInlineNoLinks(text) {
  const tokenRe = /~([^~\n]+)~|=([^=\n]+)=/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) out += formatPlainEmphasis(text.slice(last, m.index));
    const code = m[1] !== undefined ? m[1] : m[2];
    out += `<code>${esc(code)}</code>`;
    last = m.index + m[0].length;
  }
  if (last < text.length) out += formatPlainEmphasis(text.slice(last));
  return out;
}

export function renderOrgInline(text) {
  const tokenRe = /~([^~\n]+)~|=([^=\n]+)=|\[\[([^\][\n]+)\](?:\[([^\][\n]*)\])?\]/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) out += formatPlainEmphasis(text.slice(last, m.index));
    if (m[1] !== undefined || m[2] !== undefined) {
      const code = m[1] !== undefined ? m[1] : m[2];
      out += `<code>${esc(code)}</code>`;
    } else {
      const rawUrl = m[3];
      const rawLabel = m[4];
      const safe = safeOrgUrl(rawUrl);
      if (safe !== null) {
        const inner = rawLabel !== undefined ? renderInlineNoLinks(rawLabel) : esc(rawUrl.trim());
        const ext = /^https?:\/\//i.test(safe) ? ' target="_blank" rel="noopener noreferrer"' : '';
        out += `<a href="${esc(safe)}"${ext}>${inner}</a>`;
      } else if (rawLabel !== undefined) {
        out += renderInlineNoLinks(rawLabel);
      }
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out += formatPlainEmphasis(text.slice(last));
  return out;
}

function plainHeadingText(text) {
  return text
    .replace(/\[\[([^\][\n]+)\](?:\[([^\][\n]*)\])?\]/g, (_m, u, l) => (l !== undefined ? l : u))
    .replace(/[~=*/+]/g, '')
    .trim();
}

function parseDrawer(lines, startIdx) {
  const props = {};
  let i = startIdx + 1;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (/^:END:\s*$/i.test(trimmed)) {
      return { props, nextIdx: i + 1 };
    }
    const pm = trimmed.match(/^:([A-Za-z0-9_+-]+):\s*(.*)$/);
    if (pm) {
      props[pm[1].toLowerCase()] = pm[2].trim();
    }
    i++;
  }
  return { props, nextIdx: i };
}

function renderTable(tableLines) {
  const parsed = tableLines.map((line) => {
    const trimmed = line.trim();
    if (/^\|[-+]+\|$/.test(trimmed)) return { rule: true, cells: [] };
    const inner = trimmed.replace(/^\|/, '').replace(/\|$/, '');
    return { rule: false, cells: inner.split('|').map((c) => c.trim()) };
  });

  const firstRuleIdx = parsed.findIndex((r) => r.rule);
  let headRows = [];
  let bodyRows = [];
  if (firstRuleIdx > 0) {
    headRows = parsed.slice(0, firstRuleIdx).filter((r) => !r.rule);
    bodyRows = parsed.slice(firstRuleIdx + 1).filter((r) => !r.rule);
  } else {
    bodyRows = parsed.filter((r) => !r.rule);
  }

  let html = '<table>';
  if (headRows.length > 0) {
    html += '<thead>';
    for (const r of headRows) {
      html += '<tr>' + r.cells.map((c) => `<th>${renderOrgInline(c)}</th>`).join('') + '</tr>';
    }
    html += '</thead>';
  }
  if (bodyRows.length > 0) {
    html += '<tbody>';
    for (const r of bodyRows) {
      html += '<tr>' + r.cells.map((c) => `<td>${renderOrgInline(c)}</td>`).join('') + '</tr>';
    }
    html += '</tbody>';
  }
  html += '</table>\n';
  return html;
}

function matchListItem(line) {
  const um = line.match(/^(\s*)([-+*])\s+(.*)$/);
  if (um) {
    // Only treat `* ` at column 0 as a list bullet if indented (column-0 `* ` is an Org heading).
    if (um[2] === '*' && um[1].length === 0) return null;
    return { indent: um[1].length, tag: 'ul', content: um[3] };
  }
  const om = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
  if (om) {
    return { indent: om[1].length, tag: 'ol', content: om[3] };
  }
  return null;
}

function renderList(lines, startIdx) {
  const stack = [];
  let html = '';
  let i = startIdx;

  const closeTopLevel = () => {
    const top = stack.pop();
    if (top.liOpen) html += '</li>';
    html += `</${top.tag}>`;
  };

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) break;
    const item = matchListItem(line);
    if (!item) {
      const lead = line.match(/^(\s+)/);
      if (stack.length > 0 && lead && lead[1].length > stack[stack.length - 1].indent) {
        html += ' ' + renderOrgInline(line.trim());
        i++;
        continue;
      }
      break;
    }

    while (stack.length > 0 && item.indent < stack[stack.length - 1].indent) {
      closeTopLevel();
    }

    if (stack.length === 0 || item.indent > stack[stack.length - 1].indent) {
      html += `<${item.tag}><li>`;
      stack.push({ indent: item.indent, tag: item.tag, liOpen: true });
    } else {
      const cur = stack[stack.length - 1];
      if (cur.tag !== item.tag) {
        closeTopLevel();
        html += `<${item.tag}><li>`;
        stack.push({ indent: item.indent, tag: item.tag, liOpen: true });
      } else {
        if (cur.liOpen) html += '</li>';
        html += '<li>';
        cur.liOpen = true;
      }
    }

    let body = item.content;
    const cb = body.match(/^\[( |X|x|-)\]\s+(.*)$/);
    if (cb) {
      const checked = cb[1].toLowerCase() === 'x' ? ' checked' : '';
      html += `<input type="checkbox" disabled${checked}> ${renderOrgInline(cb[2])}`;
    } else {
      html += renderOrgInline(body);
    }
    i++;
  }

  while (stack.length > 0) {
    closeTopLevel();
  }
  html += '\n';
  return { html, nextIdx: i };
}

/**
 * Parse an Org-mode document into the @koa-visor/core document tree.
 * Accepts `{ path, text }` or a raw org string (`opts.path` optional).
 */
export function parseOrg(input, opts = {}) {
  const path = typeof input === 'string' ? opts.path || 'document.org' : (input && input.path) || 'document.org';
  const text = typeof input === 'string' ? input : (input && input.text) || '';
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > TEXT_LIMIT) {
    throw new Error('file too large (' + Math.round(bytes / 1e6) + ' MB, limit ' + Math.round(TEXT_LIMIT / 1e6) + ' MB)');
  }

  const name = String(path).split('/').pop();
  const anchorHref = opts.anchorHref || ((id) => '#' + id);
  const lines = text.split(/\r?\n/);

  let meta = null;
  const setMeta = (k, v) => {
    if (!meta) meta = {};
    meta[k] = v;
  };

  // Pre-scan for #+TITLE: before choosing heading level offset so #+TITLE: acts as the sole H1.
  let hasTitleKeyword = false;
  for (const rawLine of lines) {
    if (/^\s*#\+title:\s*(.+)$/i.test(rawLine)) {
      hasTitleKeyword = true;
      break;
    }
  }
  const levelOffset = hasTitleKeyword ? 1 : 0;

  const headings = [];
  const blocks = [];
  const usedIds = new Set();
  const htmlParts = [];
  let seenHeading = false;
  let lastHeading = null;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Property drawer (:PROPERTIES: ... :END:)
    if (/^:PROPERTIES:\s*$/i.test(trimmed)) {
      const { props, nextIdx } = parseDrawer(lines, i);
      if (!seenHeading || !lastHeading) {
        for (const [k, v] of Object.entries(props)) setMeta(k, v);
      } else {
        lastHeading.properties = { ...(lastHeading.properties || {}), ...props };
      }
      i = nextIdx;
      continue;
    }

    // Fenced blocks: #+BEGIN_SRC, #+BEGIN_EXAMPLE, #+BEGIN_QUOTE
    const beginMatch = trimmed.match(/^#\+BEGIN_([A-Za-z0-9_-]+)(?:\s+(.*))?$/i);
    if (beginMatch) {
      const blockKind = beginMatch[1].toUpperCase();
      const argStr = (beginMatch[2] || '').trim();
      const endRe = new RegExp(`^#\\+END_${blockKind}\\s*$`, 'i');
      const bodyLines = [];
      i++;
      while (i < lines.length && !endRe.test(lines[i].trim())) {
        bodyLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const blockBody = bodyLines.join('\n');

      if (blockKind === 'SRC') {
        const lang = argStr.split(/\s+/)[0] || '';
        if (lang.startsWith('koa-')) {
          blocks.push({ lang, body: blockBody });
          htmlParts.push(`<div class="koa-block" data-b="${blocks.length - 1}"></div>\n`);
        } else if (lang === 'mermaid') {
          blocks.push({ lang: 'koa-diagram', body: '', mermaid: blockBody });
          htmlParts.push(`<div class="koa-block" data-b="${blocks.length - 1}"></div>\n`);
        } else {
          htmlParts.push(`<pre><code${lang ? ` class="language-${esc(lang)}"` : ''}>${esc(blockBody)}</code></pre>\n`);
        }
      } else if (blockKind === 'QUOTE') {
        htmlParts.push(`<blockquote><p>${renderOrgInline(blockBody.trim())}</p></blockquote>\n`);
      } else {
        htmlParts.push(`<pre><code>${esc(blockBody)}</code></pre>\n`);
      }
      continue;
    }

    // Keyword metadata lines (#+KEY: value) and Org comments (# ...)
    const kwMatch = trimmed.match(/^#\+([A-Za-z0-9_+-]+):\s*(.*)$/);
    if (kwMatch) {
      setMeta(kwMatch[1].toLowerCase(), kwMatch[2].trim());
      i++;
      continue;
    }
    if (trimmed.startsWith('#')) {
      i++;
      continue;
    }

    // Org heading (*, **, ...)
    const hm = line.match(/^(\*+)\s+(.*)$/);
    if (hm) {
      seenHeading = true;
      const stars = hm[1].length;
      const level = Math.min(6, stars + levelOffset);
      let rest = hm[2].trim();

      // Strip trailing :tag1:tag2:
      let tags = null;
      const tagMatch = rest.match(/\s+:([A-Za-z0-9_@#%:]+):\s*$/);
      if (tagMatch) {
        tags = tagMatch[1].split(':').filter(Boolean);
        rest = rest.slice(0, rest.length - tagMatch[0].length).trim();
      }

      // Extract leading TODO / DONE keyword
      let todo = null;
      const firstWord = rest.split(/\s+/)[0];
      if (firstWord && TODO_KEYWORDS.has(firstWord)) {
        todo = firstWord;
        rest = rest.slice(firstWord.length).trim();
      }

      // Optional priority cookie [#A]
      rest = rest.replace(/^\[#[A-Za-z0-9]\]\s+/, '');

      const cleanText = plainHeadingText(rest);
      const baseId = slugOrg(cleanText);
      let uid = baseId;
      let n = 1;
      while (usedIds.has(uid)) uid = `${baseId}-${n++}`;
      usedIds.add(uid);

      const entry = { level, text: cleanText, id: uid };
      if (todo) entry.todo = todo;
      if (tags && tags.length) entry.tags = tags;
      headings.push(entry);
      lastHeading = entry;

      const todoHtml = todo ? `<span class="org-todo org-todo-${esc(todo.toLowerCase())}">${esc(todo)}</span> ` : '';
      htmlParts.push(
        `<h${level} id="${uid}" tabindex="-1">${todoHtml}${renderOrgInline(rest)}<a class="anchor" href="${esc(anchorHref(uid))}" aria-label="Link to this section"></a></h${level}>\n`
      );
      i++;
      continue;
    }

    // Org table (| ... |)
    if (trimmed.startsWith('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      htmlParts.push(renderTable(tableLines));
      continue;
    }

    // Unordered / ordered list
    if (matchListItem(line)) {
      const { html: listHtml, nextIdx } = renderList(lines, i);
      htmlParts.push(listHtml);
      i = nextIdx;
      continue;
    }

    // Horizontal rule (-----)
    if (/^-{5,}$/.test(trimmed)) {
      htmlParts.push('<hr>\n');
      i++;
      continue;
    }

    // Paragraph: gather contiguous prose lines
    const paraLines = [];
    while (i < lines.length) {
      const pl = lines[i];
      const pt = pl.trim();
      if (
        !pt ||
        /^:PROPERTIES:\s*$/i.test(pt) ||
        /^#\+BEGIN_/i.test(pt) ||
        /^#\+([A-Za-z0-9_+-]+):/.test(pt) ||
        pt.startsWith('#') ||
        /^\*+\s+/.test(pl) ||
        pt.startsWith('|') ||
        matchListItem(pl) !== null ||
        /^-{5,}$/.test(pt)
      ) {
        break;
      }
      paraLines.push(pt);
      i++;
    }
    if (paraLines.length > 0) {
      htmlParts.push(`<p>${renderOrgInline(paraLines.join(' '))}</p>\n`);
    }
  }

  const firstH1 = headings.find((h) => h.level === 1);
  const title = (meta && (meta.title || meta.name)) || (firstH1 && firstH1.text) || name;

  return {
    kind: 'org',
    path,
    meta,
    title,
    html: htmlParts.join(''),
    headings,
    blocks,
    data: null,
  };
}

export const parse = parseOrg;
export default parseOrg;
