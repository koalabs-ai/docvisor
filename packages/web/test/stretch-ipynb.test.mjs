// ipynb viewer tests: a generated notebook fixture renders its cells, output
// html is sanitised (script stripped), widgets show the honest limit notice,
// and nothing from the notebook is executed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderIpynb } from '../src/viewers/ipynb.js';

// Minimal nbformat v4 notebook: JSON.parse is the whole "generation".
function buildIpynb({ cells }) {
  return Buffer.from(JSON.stringify({
    cells,
    metadata: { kernelspec: { name: 'python3' } },
    nbformat: 4,
    nbformat_minor: 5,
  }));
}

test('a generated ipynb renders code and markdown cells', async () => {
  const bytes = buildIpynb({
    cells: [
      { cell_type: 'markdown', source: ['# Demo\n', 'some **text**'], metadata: {} },
      { cell_type: 'code', source: ['print("hi")'], outputs: [], metadata: {}, execution_count: 1 },
    ],
  });
  const html = await renderIpynb(bytes);
  assert.match(html, /kv-ipynb-cell/);
  assert.match(html, /kv-ipynb-code/);
  assert.match(html, /kv-ipynb-md/);
  assert.match(html, /print\(&quot;hi&quot;\)/); // source is escaped, never run
  assert.match(html, /some \*\*text\*\*/);
});

test('stream output renders and html output is sanitised', async () => {
  const bytes = buildIpynb({
    cells: [{
      cell_type: 'code', source: 'x', execution_count: 1, metadata: {},
      outputs: [
        { output_type: 'stream', name: 'stdout', text: ['hello\n'] },
        {
          output_type: 'display_data', data: {
            'text/html': ['<b>bold</b><script>alert(1)</script>'],
          }, metadata: {},
        },
      ],
    }],
  });
  const html = await renderIpynb(bytes);
  assert.match(html, /<pre class="kv-ipynb-out">hello\n<\/pre>/);
  assert.match(html, /<b>bold<\/b>/);
  assert.ok(!html.includes('<script>'), 'script must be stripped');
  assert.ok(!html.toLowerCase().includes('onerror'), 'handlers must be stripped');
});

test('widget output shows the honest limit notice, not the widget', async () => {
  const bytes = buildIpynb({
    cells: [{
      cell_type: 'code', source: 'w', execution_count: 2, metadata: {},
      outputs: [{
        output_type: 'display_data',
        data: { 'application/vnd.jupyter.widget-view+json': { model_id: 'm1' } },
        metadata: {},
      }],
    }],
  });
  const html = await renderIpynb(bytes);
  assert.match(html, /Widgets and interactive outputs are not shown\./);
  assert.ok(!html.includes('model_id'));
});

test('error output renders the escaped traceback', async () => {
  const bytes = buildIpynb({
    cells: [{
      cell_type: 'code', source: '1/0', execution_count: 3, metadata: {},
      outputs: [{
        output_type: 'error', ename: 'ZeroDivisionError',
        evalue: 'division by zero', traceback: ['<b>ZeroDivisionError</b> trace'],
      }],
    }],
  });
  const html = await renderIpynb(bytes);
  assert.match(html, /kv-ipynb-error/);
  assert.ok(!html.includes('<b>'), 'traceback html must be escaped');
});

test('oversize notebook gets the plain message with a download link', async () => {
  const big = Buffer.alloc(300 * 1024, 1);
  const html = await renderIpynb(big, { name: 'big.ipynb' });
  assert.match(html, /download/i);
});
