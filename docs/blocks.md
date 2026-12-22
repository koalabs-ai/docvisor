# koa-visor block registry

Canonical place for the `koa-*` fenced block kinds koa-visor renders: `packages/core/src/blocks.js`. Every markdown document can embed one as a fenced code block; the body is YAML.

```markdown
```koa-sketch
src: assets/wireframe.png
title: First pass
```
```

## Blocks and schemas

| Block | Purpose | Schema (YAML) |
|---|---|---|
| `koa-maqueta` | Interactive maqueta bundle | `maqueta`: path (required) · `title`: caption · `height`: css px |
| `koa-diagram` | Mermaid or pre-rendered diagram | `mermaid`: inline source, or `src`: still image · `alt` · `title` |
| `koa-gallery` | Image set | `images`: list of paths (required) · `title` |
| `koa-video` | Video | `src`: path (required) · `poster`: still · `title` |
| `koa-table` | Data table | `data`: path to csv/json (required), or inline `rows` + `columns` · `title` |
| `koa-plan` | Ordered plan | `steps`: list of strings or `{title, detail}` (required) · `title` |
| `koa-sketch` | Single image | `src`: path (required) · `title` |

## Fallback rule

Each block **declares a still-image fallback**: rendering produces static HTML only — no `<script>`, no `on*` handlers, no `javascript:` URLs. A no-JavaScript viewer still shows every block:

- image-bearing blocks render `<img>` (first gallery image, poster, sketch, still);
- `koa-diagram` without `src` renders the mermaid source as preformatted text;
- `koa-table` renders a plain `<table>`;
- `koa-plan` renders a plain `<ol>`;
- `koa-maqueta` renders a labeled placeholder figure with its caption.

## Failure rules

- **Missing file** — a block whose required file field is empty or does not exist (checked with `opts.exists(path)`, provided by the viewer) renders a visible notice containing the path. It never throws and never crashes the document.
- **Unknown block kind** — a `koa-<something>` not in the registry renders the original source as visible code inside a notice listing the known kinds.
- **Invalid YAML body** (not a mapping) — visible notice with the parse error.

## API

```js
import { BLOCKS, BLOCK_NAMES, parseBlockData, renderBlock } from '@koa-visor/core/blocks.js';

renderBlock('koa-sketch', 'src: s.png', { exists: (p) => fs.existsSync(p) });
// -> { name, html, missing }  missing is the reported path or null
```

Test: `cd 07_tools/koa-visor && node --test packages/core/test/blocks.test.mjs`
