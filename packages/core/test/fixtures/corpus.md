---
type: note
name: Security corpus
status: live
---

# Corpus document

<script>alert('xss-1')</script>

Plain text between payloads. <b>bold stays</b>, <script>alert('xss-2')</script> gone.

<img src="x" onerror="alert('handler')">
<img src="x" OnErRoR="alert('handler-case')">
<a href="JaVaScRiPt:alert('case')">mixed case</a>
<a href="java&#115;cript:alert('ent')">entity-encoded js</a>
<a href=" javascript:alert('ws')">leading whitespace</a>
<a href="vbscript:msgbox(1)">vbscript</a>
<a href="data:text/html;base64,PHNjcmlwdD4=">data html</a>
<a href="https://tracker.example.org/pixel.png">remote link</a>
![remote img](https://tracker.example.org/img.png)
<img src="https://tracker.example.org/raw.png">
<iframe src="https://evil.example.org/frame"></iframe>
<object data="https://evil.example.org/o"></object>
<embed src="https://evil.example.org/e">
<svg><script>alert('svg')</script><rect onload="alert('svg-handler')" width="1" height="1"/></svg>
<form action="javascript:alert('form')"><button>go</button></form>
<template><script>alert('template')</script></template>
<details open ontoggle="alert('details')">x</details>
<mxcell href="javascript:alert('diag')">diagram cell</mxcell>
[link](javascript:alert('md-link'))
[link](data:text/html,hi)
![img](javascript:alert('md-img'))
![img](data:text/html;base64,PHNjcmlwdD4=)

<style>body{display:none}</style>
<link rel="stylesheet" href="https://evil.example.org/x.css">
<meta http-equiv="refresh" content="0;url=javascript:alert('meta')">
<base href="https://evil.example.org/">

```koa-sketch
src: <script>alert('block-yaml')</script>
title: "t\" onerror=\"alert('attr-escape')"
```

```koa-gallery
images:
  - https://tracker.example.org/g1.png
  - "a.png\" onerror=\"alert('gallery')"
```

```koa-diagram
mermaid: "graph TD; A-->B\"\"><script>alert('mermaid')</script>"
```

```koa-table
columns: ["<script>h</script>", col]
rows:
  - ["<img src=x onerror=alert('cell')>", ok]
```

```unknown-html
<html><body><script>alert('unknown-block')</script></body></html>
```

```html
<script>alert('fenced-html')</script>
```

```mermaid
graph TD; A["<script>alert('mermaid-fence')</script>"]-->B
```

## Zip-bomb style deep nesting

<em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em><em>deep</em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em></em>

Data URI just over the cap:

<img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==">

Unicode angle brackets: ‹script›alert('unicode')‹/script› / fullwidth: ＜script＞

End of corpus. See [[koa-docs|the docs]].

Mutation-XSS style payload last (its comment swallows what follows, which is the point):

<math><mtext><table><mglyph><style><!--</style><img title="--><img src=x onerror=alert('mathml')>">

