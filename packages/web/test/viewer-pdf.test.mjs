// Pdf viewer tests: fixtures are generated in code (no binary files). A
// 3-page pdf exposes page 1 text through the text layer and search finds a
// known word; an oversize input gets the plain message plus a download link;
// a 200-page pdf measures first-page time into test/out/pdf-first-page.json
// ({ms, target_ms: 2000}), failing only above 10 s in the lane (2 s with
// VISOR_STRICT_PERF=1, checked on atl).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { renderPdf, searchPdf, parsePdf } from '../src/viewers/pdf.js';
import { SIZE_LIMIT_BYTES } from '../src/viewers/table.js';

// Minimal PDF 1.4 generator: n pages, one text line per page, Helvetica.
// xref offsets are computed properly so any parser accepts it.
function buildPdf(lines) {
  const enc = (s) => s.replace(/([()\\])/g, '\\$1');
  const objs = [];
  const n = lines.length;
  const kids = Array.from({ length: n }, (_, i) => `${4 + i * 2} 0 R`).join(' ');
  objs[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`;
  objs[3] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`;
  lines.forEach((line, i) => {
    const page = 4 + i * 2;
    const content = 5 + i * 2;
    objs[page] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${content} 0 R >>`;
    objs[content] = `<< /Length ${`BT /F1 12 Tf 72 720 Td (${enc(line)}) Tj ET`.length} >>\nstream\nBT /F1 12 Tf 72 720 Td (${enc(line)}) Tj ET\nendstream`;
  });
  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

test('a 3-page pdf exposes page 1 text and search finds a word', async () => {
  const bytes = buildPdf([
    'Quarterly report for the board',
    'Page two has other words',
    'Page three closes the deck',
  ]);
  const { pages } = await parsePdf(bytes);
  assert.equal(pages.length, 3);
  assert.match(pages[0].text, /Quarterly report/);

  const matches = await searchPdf(bytes, 'quarterly');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].page, 1);

  const html = await renderPdf(bytes, { name: 'deck.pdf', query: 'quarterly' });
  assert.match(html, /kv-pdf-page/);
  assert.match(html, /<mark>Quarterly<\/mark>/);
  assert.match(html, /kv-pdf-thumb/);
});

test('an oversize pdf shows the plain message and a download link', async () => {
  const html = await renderPdf(new Uint8Array(8), {
    name: 'big.pdf',
    size: SIZE_LIMIT_BYTES + 1,
  });
  assert.match(html, /big\.pdf/);
  assert.match(html, /download/i);
});

test('200-page pdf: first-page time under the lane budget', async () => {
  const lines = Array.from({ length: 200 }, (_, i) => `Page ${i + 1} filler text`);
  const bytes = buildPdf(lines);
  const t0 = performance.now();
  const { pages } = await parsePdf(bytes);
  const firstPageMs = performance.now() - t0;
  assert.match(pages[0].text, /Page 1 /);

  const outDir = path.join(import.meta.dirname, 'out');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, 'pdf-first-page.json'),
    JSON.stringify({ ms: Math.round(firstPageMs), target_ms: 2000 }, null, 2),
  );

  const strict = process.env.VISOR_STRICT_PERF === '1';
  const budget = strict ? 2000 : 10000;
  assert.ok(
    firstPageMs <= budget,
    `first page took ${Math.round(firstPageMs)} ms, budget ${budget} ms`,
  );
});
