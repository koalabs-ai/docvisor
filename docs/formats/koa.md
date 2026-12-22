# The `.koa` format

A `.koa` file is a small text document whose body is a list of **KOALang lines**, shown as an
**op table**. Decided (D4, 21-dec-2026): the reader **never executes** anything — it only parses
each line well enough to display it, and never calls the `koalang` binary, its Go API, or any
other runtime. A `.koa` file is data, not code.

## Shape of a file

```
---
title: Op table
kind: koa
---

tl n=5 +raw
sq "select 1" db=main limit=10
in 0ea2 "checking the lane" +dry
```

- **Frontmatter is optional.** When present it is YAML (`---` fenced) parsed with the same
  rules as markdown frontmatter; a broken or non-object frontmatter is ignored (shown as
  `null`), never fatal.
- **Body:** one KOALang line per row. Blank lines and lines starting with `#` are skipped.
  Trailing `\r` is tolerated.

## A KOALang line

A line is: `code value... key=value... +flag`.

- **code** — first token; the op name (noun or its sigil, e.g. `tl`, `sq`, `is`, `je`, `in`, `ic`).
- **values** — positional values after the code, in slot order. A value with spaces is
  `"quoted"`.
- **key=value** — named options; the value may also be `"quoted"`.
- **+flag** — boolean flags starting with `+`.

## Parser contract (`packages/core/src/koa.js`)

`parseKoa({ path, text })` returns:

| field | meaning |
| --- | --- |
| `kind` | always `'koa'` |
| `meta` | frontmatter object or `null` |
| `title` | `meta.title` or `'Untitled'` |
| `rows` | one entry per body line (see below) |

Each row is `{ line, code, values, options, flags, ok, error }`:

- `line` — 1-based line number in the file (body lines are counted over the whole text, so the
  number matches the editor).
- `ok: true` — the line parsed; `code` is the first token, `values` the positional values
  (quotes stripped), `options` a `{ key: value }` map, `flags` an array of flag names without `+`.
- `ok: false` — the line is malformed (unterminated quote, empty code, or a stray quote);
  `error` is a short message. **The malformed line is still shown, with its line number** —
  never dropped, never fatal for the document.

Rendering is up to the UI: an op table with one row per line, `ok: false` rows marked as
malformed with their line number.

## What the reader must never do

- Never spawn `koalang`, never import or link the runtime, never interpret an op.
- Unknown codes, unknown flags and unknown options are **not** errors: the reader does not know
  the op vocabulary, it only tokenizes.
