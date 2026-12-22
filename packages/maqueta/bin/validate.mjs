#!/usr/bin/env node
// Checks maqueta models against schema/model.schema.json plus what a schema cannot say:
// unique ids, references to existing parts, no self edges. No dependencies.
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const schema = JSON.parse(readFileSync(new URL('../schema/model.schema.json', import.meta.url)));

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

// The subset of JSON Schema that model.schema.json uses, so the file stays the single source of the shape.
function check(value, rule, at, errors) {
  if (rule.enum && !rule.enum.includes(value)) errors.push(`${at}: must be one of ${rule.enum.join(', ')}`);
  if (rule.type) {
    const types = [].concat(rule.type);
    const t = typeOf(value);
    if (!types.includes(t) || (t === 'number' && !Number.isFinite(value))) return errors.push(`${at}: must be ${types.join(' or ')}`);
  }
  if (rule.minLength !== undefined && typeof value === 'string' && value.length < rule.minLength) errors.push(`${at}: must not be empty`);
  if (rule.exclusiveMinimum !== undefined && value <= rule.exclusiveMinimum) errors.push(`${at}: must be greater than ${rule.exclusiveMinimum}`);
  if (rule.items && Array.isArray(value)) value.forEach((v, i) => check(v, rule.items, `${at}[${i}]`, errors));
  if (typeOf(value) !== 'object') return;
  for (const key of rule.required || []) if (!Object.hasOwn(value, key)) errors.push(`${at}: missing "${key}"`);
  for (const [key, v] of Object.entries(value)) {
    if (rule.properties && Object.hasOwn(rule.properties, key)) check(v, rule.properties[key], `${at}.${key}`, errors);
    else if (rule.additionalProperties === false) errors.push(`${at}: unknown property "${key}"`);
  }
}

export function validate(model) {
  const errors = [];
  check(model, schema, 'model', errors);
  const list = (v) => (Array.isArray(v) ? v : []);
  const ids = (items, label) => {
    const seen = new Set();
    for (const { id } of items.filter((x) => typeof x?.id === 'string')) {
      if (seen.has(id)) errors.push(`duplicated ${label} id "${id}"`);
      seen.add(id);
    }
    return seen;
  };
  const parts = ids(list(model?.parts), 'part');
  ids(list(model?.roles), 'role');
  const known = (id, at) => { if (typeof id === 'string' && !parts.has(id)) errors.push(`${at}: unknown part "${id}"`); };
  list(model?.edges).forEach((e, i) => {
    known(e?.from, `model.edges[${i}]`);
    known(e?.to, `model.edges[${i}]`);
    if (typeof e?.from === 'string' && e.from === e.to) errors.push(`model.edges[${i}]: "${e.from}" points to itself`);
  });
  list(model?.roles).forEach((r, i) => list(r?.parts).forEach((id) => known(id, `model.roles[${i}]`)));
  list(model?.gaps).forEach((g, i) => known(g?.part, `model.gaps[${i}]`));
  return errors;
}

function main(files) {
  if (!files.length) {
    console.error('usage: node validate.mjs file.json...');
    return 1;
  }
  let failed = 0;
  for (const file of files) {
    let errors;
    try {
      errors = validate(JSON.parse(readFileSync(file, 'utf8')));
    } catch (err) {
      errors = [err.message];
    }
    if (errors.length) failed = 1;
    for (const e of errors) console.error(`${file}: ${e}`);
    if (!errors.length) console.log(`${file}: ok`);
  }
  return failed;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
