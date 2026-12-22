import test from 'node:test';
import assert from 'node:assert/strict';
import { name } from '../src/index.js';

test('package cli loads', () => {
  assert.equal(name, '@koa-visor/cli');
});
