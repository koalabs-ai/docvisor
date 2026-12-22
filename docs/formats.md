---
type: doc
name: "koa-visor formats"
slug: koa-visor-formats
status: draft
owner: koa-labs
tags: [viewer, open-source]
last_updated: 2026-12-22
related: ["[[koa-visor]]"]
---

# Formats

One row per format. The status column is honest: `verified` means a test in `packages/web/test` (or `packages/core/test` for `.koa`) runs the code path; `implemented from vendor docs, not run` means the code follows the library docs but nothing here has exercised it.

| Format | Extensions | Viewer | Status | Notes |
|---|---|---|---|---|
| Word | docx | `docx.js` (mammoth, DOMPurify) | verified | `viewer-docx.test.mjs`: headings, table, script removed, oversize message |
| Excel | xlsx | `xlsx.js` (SheetJS community) | verified | `viewer-xlsx.test.mjs`: columns, filter, escaping, xlsm as data only |
| PDF | pdf | `pdf.js` (pdfjs-dist) | verified | `viewer-pdf.test.mjs`: text layer, search, oversize, first-page time. Thumbnails: implemented from vendor docs, not run |
| CSV | csv | `table.js` | verified | `viewers-basic.test.mjs`: parse, sort, filter, size limit |
| JSON / YAML | json, yaml, yml | `tree.js` | verified | `viewers-basic.test.mjs`: tree render, size limit |
| Image (svg) | svg | `image.js` | verified | `viewers-registry.test.mjs`: shown through `<img>`, never inlined; `javascript:` src rejected |
| Image (raster) | png, jpg, jpeg | `image.js` | implemented from vendor docs, not run | Only the registry mapping is tested; no test decodes a raster file |
| Text and code | txt, js, mjs, cjs, ts, py, sh, css, html, md, toml, go, rs, sql, ini, log | `text.js` | verified | `viewers-registry.test.mjs`: escaped and size limited. Unknown extensions fall back to text |
| koa | koa | `packages/core/src/koa.js` | verified | `packages/core/test/koa.test.mjs`; the reader never executes a line, see [formats/koa.md](formats/koa.md) |
| EPUB | epub | `epub.js` (epub.js container conventions, zip read directly) | verified | `stretch-epub.test.mjs`: chapter list, content, script stripped, fixed-layout limit. Limit: fixed-layout books are shown as a plain chapter list |
| Jupyter notebook | ipynb | `ipynb.js` (nbformat JSON parsed directly, DOMPurify for output html) | verified | `stretch-ipynb.test.mjs`: cells render, output html sanitised, widget notice, oversize message. Limit: widgets and interactive outputs are not shown; notebooks are read, never run |

## Rules

- Nothing is rendered from untrusted markup: text is escaped, svg goes through `<img>`, docx goes through DOMPurify.
- A file over the size limit shows a plain message with a download link.
- A new format enters this table in the same change as its code, with the honest status.
