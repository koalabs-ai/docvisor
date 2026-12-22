---
type: project
name: "koa-visor"
slug: koa-visor
status: draft
owner: koa-labs
tags: [viewer, open-source]
services: []
repos: []
live_urls: []
last_updated: 2026-12-21
related: ["[[koa-publish]]"]
---

# koa-visor

A rich document viewer. One render pipeline (`packages/core`) serves a static web app (`packages/web`), a CLI (`packages/cli`) and a mountable 3D model engine (`packages/maqueta`).

Status: early. `core` parses markdown; `maqueta` mounts a system model. Nothing here is published; releases wait for the maintainer.

## Packages

| Package | Purpose |
|---|---|
| `packages/core` | render pipeline (markdown, org, blocks) |
| `packages/web` | static app that shows a file or a folder |
| `packages/cli` | `visor <file or folder>` |
| `packages/maqueta` | generic 3D model engine, mountable in any element |

## maqueta

```js
import { mount } from '@koa-visor/maqueta';
const scene = mount(element, model, { view: 'system', layout: 'ring', still: false });
scene.update({ view: 'role', role: 'baker' });
scene.dispose();   // frees the WebGL context
```

Views: `system`, `role`, `part`. Layouts: `ring`, `graph`, `layers`. The element gives the size.
To see it, serve the repository root and open `packages/maqueta/embed/two.html` (two mounts) or `packages/maqueta/embed/index.html?model=model.json` (the iframe page).

## Install and 60-second demo

```sh
git clone <this repository> && cd koa-visor
npm install            # needs Node 20+
npm test               # runs every package test
```

Then serve the repository root (`python3 -m http.server`) and open `packages/maqueta/embed/two.html` to see two 3D mounts side by side. The `visor <file>` CLI is a stub for now.

## Formats

Which formats exist and which are verified by a test: [docs/formats.md](docs/formats.md). Questions: [docs/faq.md](docs/faq.md). Agents: [AGENTS.md](AGENTS.md) and [llms.txt](llms.txt).

## Demo

`demo/` has invented sample content (markdown guide with a maqueta block, a plan with a task list, an org file, a csv) — see `demo/README.md`.

## Test

`npm test`

## License

Apache-2.0, see `LICENSE` and `NOTICE`. Names and marks: `TRADEMARKS.md`.
