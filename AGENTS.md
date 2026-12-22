---
type: agents-card
name: "koa-visor · reglas para agentes"
slug: koa-visor-agents
owner: koa-labs
status: live
tags: [agents]
last_updated: 2026-12-22
related: [koa-visor]
---

# AGENTS.md — koa-visor

Rich document viewer. One render pipeline (`packages/core`) for a web app (`packages/web`), a CLI (`packages/cli`) and a 3D model engine (`packages/maqueta`).

## Commands

- Test everything: `npm test` (node test runner, `packages/*/test/*.test.mjs`).
- Docs check: `grep -qF 'implemented from vendor docs, not run' docs/formats.md && test -s llms.txt`.

## Rules

- Add a format in `packages/web/src/viewers/` and register its extension in `index.js` with a test beside it; then add its row to `docs/formats.md`.
- A format is `verified` only if a test runs it. Otherwise write `implemented from vendor docs, not run`.
- Untrusted content is escaped or sanitized; `.koa` files are never executed.
- No network calls inside a viewer. Nothing is published without the maintainer.
- Work in a git worktree, not the shared checkout. Apache-2.0; see `LICENSE`, `NOTICE`, `TRADEMARKS.md`.

## Where to read

`README.md`, `docs/formats.md`, `docs/faq.md`, `docs/blocks.md`, `docs/formats/koa.md`.
