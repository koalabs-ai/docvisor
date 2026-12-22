#!/usr/bin/env node
// Build a static, relative-path copy of the visor web app into dist-static/.
// Usage: node scripts/build-static.mjs [outdir]
// The output works from file:// and from any sub-path: every src/href is
// relative (./...), never absolute (/...) or remote (http...).
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const webDir = resolve(scriptDir, '..');
const outDir = resolve(process.argv[2] ?? join(webDir, 'dist-static'));

mkdirSync(outDir, { recursive: true });
cpSync(join(webDir, 'src'), join(outDir, 'src'), { recursive: true });

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>koa-visor</title>
</head>
<body>
  <div id="app"></div>
  <script type="module" src="./src/index.js"></script>
</body>
</html>
`;
writeFileSync(join(outDir, 'index.html'), html);

console.log(`OK static build -> ${outDir}`);
