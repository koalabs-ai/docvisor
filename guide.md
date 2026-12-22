---
title: How a small bakery runs (invented)
---

# Visitor guide

This guide shows what koa-visor can render with markdown: headings,
paragraphs, lists and an embedded block. Everything on this page is
invented; no real business is described.

## What you are looking at

The document below embeds a `koa-maqueta` block that points at the bakery
example model shipped with the maqueta package
(`packages/maqueta/examples/bakery.json`). The block renders as an
interactive model where the viewer allows scripts, and as a labeled
placeholder figure in the no-JavaScript fallback.

```koa-maqueta
maqueta: packages/maqueta/examples/bakery.json
title: A small bakery (invented example)
height: 420
```

## Try it

- Open `plan.md` to see a task list.
- Open `sample.org` for an org-mode document with a table.
- Open `data.csv` for a plain csv table.

## Where to read more

- `docs/blocks.md` — every block kind and its schema.
- `docs/formats/koa.md` — the `.koa` op-table format.
