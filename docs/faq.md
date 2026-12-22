---
type: doc
name: "koa-visor FAQ"
slug: koa-visor-faq
status: draft
owner: koa-labs
tags: [viewer, open-source]
last_updated: 2026-12-22
related: ["[[koa-visor]]"]
---

# FAQ

## For people

**What is it?** A viewer for documents (markdown, docx, xlsx, pdf, csv, json, yaml, images, text, `.koa`) with one render pipeline behind a web app and a CLI.

**Can I use it today?** Not as a product. It is early and private; nothing is published. See [formats](formats.md) for what is tested.

**Is it safe to open a file I did not write?** The viewers escape text, show svg through `<img>`, sanitize docx and read xlsx as data only (no macros, no formulas). A file over the size limit is not rendered; you get a download link.

**Why do some formats say "not run"?** Because no test exercises them yet. We say so instead of guessing.

**Does it run my `.koa` files?** No. It only shows each line as a table row.

## For agents

**Where is the code?** `packages/core` (render pipeline, blocks, `.koa`), `packages/web` (viewers), `packages/cli`, `packages/maqueta` (3D engine). Read `AGENTS.md` first and `llms.txt` for the index.

**How do I test?** `npm test` at the repository root.

**How do I add a format?** Add the viewer in `packages/web/src/viewers/`, register the extension in `index.js`, write a test in `packages/web/test/`, then add a row to `docs/formats.md` with an honest status.

**What must I not do?** Do not publish, do not claim `verified` without a test, do not fetch from the network inside a viewer.
