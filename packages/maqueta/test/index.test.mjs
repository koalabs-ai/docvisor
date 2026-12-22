import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { name, mount, normalizeModel, litParts, layout, depths, LAYOUTS } from '../src/index.js';

const model = JSON.parse(readFileSync(new URL('../embed/model.json', import.meta.url)));

function fakeRenderer(log) {
  return () => ({
    setPixelRatio() {}, setSize() {},
    render(scene) { log.scene = scene; },
    dispose() { log.disposed = (log.disposed || 0) + 1; },
    forceContextLoss() { log.lost = (log.lost || 0) + 1; },
  });
}
function dom() {
  const { window } = new JSDOM('<main><div></div><div></div></main>');
  window.HTMLCanvasElement.prototype.getContext = () => null;
  return window.document.querySelectorAll('div');
}

test('package maqueta loads', () => {
  assert.equal(name, '@koa-visor/maqueta');
});

test('normalizeModel drops edges to unknown parts and refuses bad input', () => {
  const m = normalizeModel({ parts: [{ id: 'a' }, { id: 'b' }], edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'x' }] });
  assert.equal(m.edges.length, 1);
  assert.equal(m.dropped.length, 1);
  assert.throws(() => normalizeModel({}), /parts/);
  assert.throws(() => normalizeModel({ parts: [{ id: 'a' }, { id: 'a' }] }), /duplicated/);
});

test('every layout places every part, without randomness', () => {
  const m = normalizeModel(model);
  for (const l of LAYOUTS) {
    const a = layout(m, l);
    assert.equal(a.size, m.parts.length);
    assert.ok([...a.values()].every((p) => p.every(Number.isFinite)));
    assert.deepEqual(a, layout(m, l));
  }
  assert.equal(depths(m).get('shop'), 0);
  assert.equal(depths(m).get('oven'), 2);
  assert.throws(() => layout(m, 'spiral'), /unknown layout/);
});

test('role and part views light only their parts', () => {
  const m = normalizeModel(model);
  assert.equal(litParts(m, { view: 'system' }), null);
  assert.deepEqual([...litParts(m, { view: 'role', role: 'baker' })].sort(), ['oven', 'stock']);
  assert.ok(litParts(m, { view: 'part', part: 'shop' }).has('orders'));
});

test('two mounts are independent and dispose frees only its own', () => {
  const [a, b] = dom(), la = {}, lb = {};
  const one = mount(a, model, { still: true, createRenderer: fakeRenderer(la) });
  const two = mount(b, model, { still: true, layout: 'graph', view: 'role', createRenderer: fakeRenderer(lb) });
  assert.equal(a.querySelectorAll('canvas').length, 1);
  assert.equal(b.querySelectorAll('canvas').length, 1);
  assert.notEqual(la.scene, lb.scene);
  two.update({ layout: 'layers' });
  assert.equal(one.state.layout, 'ring');
  assert.equal(two.state.layout, 'layers');
  one.dispose();
  one.dispose();
  assert.equal(la.disposed, 1);
  assert.equal(la.lost, 1);
  assert.equal(lb.disposed, undefined);
  assert.equal(a.querySelectorAll('canvas').length, 0);
  assert.equal(b.querySelectorAll('canvas').length, 1);
  two.dispose();
});

test('a bad option or renderer failure leaves no canvas behind', () => {
  const [a] = dom();
  assert.throws(() => mount(a, model, { view: 'nope' }), /unknown view/);
  assert.throws(() => mount(a, model, { createRenderer: () => { throw new Error('no webgl'); } }), /no webgl/);
  assert.equal(a.children.length, 0);
});

test('the engine uses no element ids, no globals and no network', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const f of readdirSync(dir)) {
    const code = readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /getElementById|querySelector|\bfetch\(|XMLHttpRequest|\blocation\b|localStorage|\bwindow\.|\bdocument\./, f);
  }
});
