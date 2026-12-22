// Epub viewer tests: a generated epub fixture (zip built with jszip) renders
// its chapters and content, a fixed-layout book degrades to the plain chapter
// list with the honest limit note, and docs/formats.md has the epub line with
// that limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { renderEpub } from '../src/viewers/epub.js';

const CT = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<Rootfile Full-Path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
</Types>`;

const CONTAINER = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

const page = (title, body) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title></head>
<body><h1>${title}</h1>${body}</body></html>`;

// { title, chapters: [[title, body]], fixedLayout } -> epub bytes.
export async function buildEpub({ title = 'Test book', chapters = [], fixedLayout = false } = {}) {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip');
  zip.file('META-INF/container.xml', CONTAINER);
  const items = chapters
    .map(
      (_, i) =>
        `<item id="c${i}" href="chapter${i}.xhtml" media-type="application/xhtml+xml"/>`,
    )
    .join('');
  const refs = chapters.map((_, i) => `<itemref idref="c${i}"/>`).join('');
  const layout = fixedLayout
    ? '<meta name="layout" content="pre-paginated"/>'
    : '';
  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title>${title}</dc:title>${layout}
</metadata>
<manifest>${items}</manifest>
<spine>${refs}</spine>
</package>`,
  );
  chapters.forEach(([t, body], i) => zip.file(`OEBPS/chapter${i}.xhtml`, page(t, body)));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

test('a generated epub renders its chapter list and content', async () => {
  const bytes = await buildEpub({
    title: 'Field notes',
    chapters: [
      ['Chapter one', '<p>Hello from chapter one.</p>'],
      ['Chapter two', '<p>Second chapter text.</p>'],
    ],
  });
  const html = await renderEpub(bytes);
  assert.match(html, /<p class="kv-epub-title">Field notes<\/p>/);
  assert.match(html, /<li><a href="#kv-epub-c0">Chapter one<\/a><\/li>/);
  assert.match(html, /id="kv-epub-c0"/);
  assert.match(html, /Hello from chapter one\./);
  assert.match(html, /Second chapter text\./);
});

test('a script inside a chapter is stripped', async () => {
  const bytes = await buildEpub({
    chapters: [['Evil', '<p>ok</p><script>alert(1)</script>']],
  });
  const html = await renderEpub(bytes);
  assert.match(html, /<p>ok<\/p>/);
  assert.ok(!html.includes('<script'));
});

test('fixed-layout books degrade to a plain chapter list', async () => {
  const bytes = await buildEpub({
    title: 'Picture book',
    fixedLayout: true,
    chapters: [['Spread 1', '<p>image spread</p>']],
  });
  const html = await renderEpub(bytes);
  assert.match(html, /Fixed-layout book: shown as a plain chapter list\./);
  assert.match(html, /<li><a href="#kv-epub-c0">Spread 1<\/a><\/li>/);
  // No inline reader sections: only the list.
  assert.ok(!html.includes('kv-epub-chapter'));
});

test('docs/formats.md documents epub and its honest limit', async () => {
  const md = await readFile(
    new URL('../../../docs/formats.md', import.meta.url),
    'utf8',
  );
  const row = md.split('\n').find((l) => l.includes('| epub ') || l.startsWith('| epub'));
  assert.ok(row, 'epub row missing from docs/formats.md');
  assert.match(row, /epub\.js/);
  assert.match(row, /fixed-layout/i);
  assert.match(row, /chapter list/i);
});
