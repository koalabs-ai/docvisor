import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validate } from '../bin/validate.mjs';
import { normalizeModel, layout, LAYOUTS } from '../src/index.js';

const names = ['bakery', 'clinic', 'api'];
const file = (n) => fileURLToPath(new URL(`../examples/${n}.json`, import.meta.url));
const read = (n) => readFileSync(file(n), 'utf8');
const bin = fileURLToPath(new URL('../bin/validate.mjs', import.meta.url));

test('the examples are valid and have 5 to 8 parts, a role and a gap', () => {
  for (const n of names) {
    const m = JSON.parse(read(n));
    assert.deepEqual(validate(m), [], n);
    assert.ok(m.parts.length >= 5 && m.parts.length <= 8, n);
    assert.ok(m.roles.length >= 1 && m.gaps.length >= 1, n);
  }
});

test('a bad model gives errors', () => {
  const errors = validate({
    parts: [{ id: 'a' }, { id: 'a' }, { id: 'b', size: 0, extra: 1 }],
    edges: [{ from: 'a', to: 'x' }, { from: 'b', to: 'b' }, { from: 'a', to: 'b', kind: 'maybe' }],
    roles: [{ id: 'r', parts: ['y'] }],
    gaps: [{ part: 'z' }],
  }).join('\n');
  for (const want of [/duplicated part id "a"/, /greater than 0/, /unknown property "extra"/, /unknown part "x"/, /points to itself/, /one of hard, soft, event/, /unknown part "y"/, /unknown part "z"/, /missing "name"/]) {
    assert.match(errors, want);
  }
  assert.notDeepEqual(validate(null), []);
  assert.notDeepEqual(validate({}), []);
  assert.notDeepEqual(validate({ parts: {} }), []);
});

test('the command exits 0 on good files and 1 with a message on a bad one', () => {
  execFileSync(process.execPath, [bin, ...names.map(file)]);
  const bad = spawnSync(process.execPath, [bin, fileURLToPath(new URL('../package.json', import.meta.url))], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /missing "parts"/);
});

test('every layout places every part of every example', () => {
  for (const n of names) {
    const m = normalizeModel(JSON.parse(read(n)));
    assert.equal(m.dropped.length, 0, n);
    for (const l of LAYOUTS) {
      const at = layout(m, l);
      assert.equal(at.size, m.parts.length, `${n} ${l}`);
      assert.ok(m.parts.every((p) => at.get(p.id)?.every(Number.isFinite)), `${n} ${l}`);
    }
  }
});

test('the examples carry invented data only', () => {
  for (const n of names) assert.doesNotMatch(read(n), /https?:|www\.|[\w.+-]+@[\w-]+\.\w|100\.64\.|192\.168\./i, n);
});
