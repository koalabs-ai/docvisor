// Docx viewer tests: generated fixtures render headings and a table, a script
// tag inside the document is never rendered or executable, and an oversize
// file gets the plain message plus a download link.
import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { renderDocx } from '../src/viewers/docx.js';

// Minimal docx (OOXML zip) fixture builder; jszip is already in the tree via mammoth.

const CT = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

function p(style, xml) {
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${xml}</w:t></w:r></w:p>`;
}

function cell(xml) {
  return `<w:tc><w:tcPr/><w:p><w:r><w:t xml:space="preserve">${xml}</w:t></w:r></w:p></w:tc>`;
}

// headings: ['Title', ...], rows: [[...cells], ...] -> docx bytes with one table.
export async function buildDocx({ headings = [], paragraphs = [], table = [] } = {}) {
  const body = [
    ...headings.map((h, i) => p(i === 0 ? 'Heading1' : 'Heading2', h)),
    ...paragraphs.map((t) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`),
  ];
  if (table.length) {
    const [head, ...rows] = table;
    body.push(
      `<w:tbl><w:tblPr/><w:tr>${head.map((c) => cell(c)).join('')}</w:tr>` +
      rows.map((r) => `<w:tr>${r.map((c) => cell(c)).join('')}</w:tr>`).join('') +
      `</w:tbl>`,
    );
  }
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr/></w:body></w:document>`;
  const zip = new JSZip();
  zip.file('[Content_Types].xml', CT);
  zip.file('_rels/.rels', RELS);
  zip.file('word/document.xml', doc);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

test('a generated docx renders headings and a table', async () => {
  const bytes = await buildDocx({
    headings: ['Quarterly report', 'Details'],
    paragraphs: ['Intro text.'],
    table: [['item', 'qty'], ['bolt', '10'], ['widget', '2']],
  });
  const html = await renderDocx(bytes);
  assert.match(html, /<h1[^>]*>Quarterly report<\/h1>/);
  assert.match(html, /<h2[^>]*>Details<\/h2>/);
  assert.match(html, /<table/);
  assert.match(html, /<td[^>]*><p>bolt<\/p><\/td>/);
  assert.match(html, /<td[^>]*><p>10<\/p><\/td>/);
});

test('a docx containing a script tag renders without it', async () => {
  const bytes = await buildDocx({
    headings: ['Safe title'],
    paragraphs: ['before &lt;script&gt;window.pwned = true;&lt;/script&gt; after'],
    table: [['a'], ['&lt;img src=x onerror="alert(1)"&gt;']],
  });
  const html = await renderDocx(bytes);
  assert.ok(!html.includes('<script'), 'no script element may survive');
  assert.ok(!/<[a-z]+[^>]*onerror/i.test(html), 'no event handler attributes may survive');
  assert.ok(!/<img/i.test(html));
  assert.match(html, /<h1[^>]*>Safe title<\/h1>/);
  assert.match(html, /before &lt;script&gt;/);
});

test('an oversize file shows the plain message and a download link', async () => {
  const html = await renderDocx(new Uint8Array(10), { name: 'big.docx', size: 300 * 1024 });
  assert.match(html, /too large/);
  assert.match(html, /Download big\.docx/);
});
