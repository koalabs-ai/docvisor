// @koa-visor/core diagram + math: Mermaid and KaTeX, rendered to SVG/HTML, loaded only when a doc uses them.
// Nothing here runs at import time: mermaid and katex are pulled in by dynamic import() on first use, so a doc
// with neither never loads them. No network: both are bundled npm packages; mermaid runs with securityLevel
// 'strict'. Mermaid needs a DOM: in a browser the page's own; in Node a jsdom window is installed once.
import { esc } from './index.js';

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*mermaid\b/m;
const MATH = /(^|[^\\$])\$\$[^$]+\$\$|(^|[^\\$\w])\$[^\s$][^$\n]*[^\s$\\]\$(?![\w$])|\\\([^\n]+?\\\)|\\\[[\s\S]+?\\\]/;

export const THEMES = {
  light: { mermaid: 'default', ink: '#1a1a1a', paper: '#ffffff' },
  dark: { mermaid: 'dark', ink: '#e8e8e8', paper: '#1a1a1a' },
};

/** Which heavy renderers does this markdown use? Pure text test, loads nothing. */
export function usesDiagrams(markdown) {
  const text = String(markdown || '');
  return { mermaid: FENCE.test(text) || /^ {0,3}(`{3,}|~{3,})\s*koa-diagram\b[\s\S]*?\bmermaid:/m.test(text), math: MATH.test(text) };
}

let mermaidPromise = null;
let katexPromise = null;
export const loaded = { mermaid: false, katex: false };

async function ensureDom() {
  if (typeof document !== 'undefined' && globalThis.window) return;
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
  const w = dom.window;
  for (const k of ['window', 'document', 'navigator', 'DOMParser', 'Element', 'SVGElement', 'HTMLElement', 'Node']) {
    if (!(k in globalThis) || k === 'window' || k === 'document') {
      try { Object.defineProperty(globalThis, k, { value: k === 'window' ? w : w[k], configurable: true, writable: true }); } catch { /* read-only global: keep it */ }
    }
  }
  // jsdom has no layout: give SVG text a fixed box so mermaid can place labels.
  const box = function () { const n = (this.textContent || '').length; return { x: 0, y: 0, width: Math.max(8, n * 7), height: 16 }; };
  w.SVGElement.prototype.getBBox = box;
  w.SVGElement.prototype.getComputedTextLength = function () { return box.call(this).width; };
}

async function mermaidLib() {
  if (!mermaidPromise) {
    mermaidPromise = (async () => {
      await ensureDom();
      const m = (await import('mermaid')).default;
      loaded.mermaid = true;
      return m;
    })();
  }
  return mermaidPromise;
}

async function katexLib() {
  if (!katexPromise) katexPromise = import('katex').then((k) => { loaded.katex = true; return k.default; });
  return katexPromise;
}

let counter = 0;
export const MERMAID_CONFIG = (theme) => ({ startOnLoad: false, securityLevel: 'strict', theme, htmlLabels: false, flowchart: { htmlLabels: false } });

/** Mermaid source -> {svg, still}. `svg` is the live render; `still` is the same markup with a solid paper
 *  background, safe to store in the output for print (no script, no external reference). */
export async function renderMermaid(source, { theme = 'light' } = {}) {
  const t = THEMES[theme] || THEMES.light;
  const mermaid = await mermaidLib();
  mermaid.initialize(MERMAID_CONFIG(t.mermaid));
  const { svg } = await mermaid.render(`koa-mmd-${++counter}`, String(source));
  return { svg, still: stillSvg(svg, t) };
}

function stillSvg(svg, t) {
  const clean = svg.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+="[^"]*"/gi, '');
  return clean.replace(/<svg\b([^>]*)>/, (_m, attrs) => `<svg${attrs} data-still="1"><rect width="100%" height="100%" fill="${t.paper}"/>`);
}

/** TeX -> {html, still}. KaTeX emits HTML+MathML (not SVG), so the still wraps it in an SVG foreignObject. */
export async function renderMath(tex, { displayMode = false, theme = 'light' } = {}) {
  const t = THEMES[theme] || THEMES.light;
  const katex = await katexLib();
  const html = katex.renderToString(String(tex), { displayMode, throwOnError: false, trust: false, output: 'htmlAndMathml' });
  const still = `<svg xmlns="http://www.w3.org/2000/svg" data-still="1" width="100%" height="${displayMode ? 64 : 28}"><rect width="100%" height="100%" fill="${t.paper}"/>` +
    `<foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="color:${t.ink}">${html}</div></foreignObject></svg>`;
  return { html, still };
}

/** A koa-diagram block's mermaid text -> HTML figure with the live SVG; the still rides along for print. */
export async function renderDiagramBlock(source, opts = {}) {
  try {
    const { svg, still } = await renderMermaid(source, opts);
    return `<figure class="koa-diagram koa-diagram-svg">${svg}<template class="koa-diagram-still">${still}</template></figure>`;
  } catch (e) {
    return `<figure class="koa-block-fallback koa-diagram"><pre class="koa-diagram-source">${esc(String(source))}</pre><p class="koa-block-notice">diagram could not be rendered: ${esc(e.message || e)}</p></figure>`;
  }
}
