// The model of "a system": parts, edges, roles, gaps. Pure: no DOM, no three.
// The shape is written down in ../schema/model.schema.json; samples are in ../examples/.
const list = (v) => (Array.isArray(v) ? v : []);
const str = (v, fallback = '') => (typeof v === 'string' && v ? v : fallback);

export const VIEWS = ['system', 'role', 'part'];

export function normalizeModel(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.parts)) throw new TypeError('maqueta: model.parts must be an array');
  const byId = new Map();
  for (const p of input.parts) {
    const id = str(p?.id);
    if (!id) throw new TypeError('maqueta: every part needs a string id');
    if (byId.has(id)) throw new TypeError(`maqueta: duplicated part id "${id}"`);
    byId.set(id, { id, name: str(p.name, id), size: Number.isFinite(p.size) && p.size > 0 ? p.size : 1, color: str(p.color) });
  }
  // An edge "from -> to" reads "from needs to". Edges to unknown parts are dropped and reported.
  const dropped = [];
  const edges = [];
  for (const e of list(input.edges)) {
    if (byId.has(e?.from) && byId.has(e?.to) && e.from !== e.to) edges.push({ from: e.from, to: e.to, kind: ['soft', 'event'].includes(e.kind) ? e.kind : 'hard' });
    else dropped.push(e);
  }
  const roles = list(input.roles).filter((r) => str(r?.id)).map((r) => ({ id: r.id, name: str(r.name, r.id), parts: list(r.parts).filter((x) => byId.has(x)) }));
  const gaps = list(input.gaps).filter((g) => str(g?.name)).map((g) => ({ name: g.name, part: byId.has(g.part) ? g.part : null }));
  return { title: str(input.title), parts: [...byId.values()], edges, roles, gaps, dropped };
}

// Which parts stay lit in a view. null = all of them.
export function litParts(model, { view = 'system', role = null, part = null } = {}) {
  if (view === 'role') {
    const r = model.roles.find((x) => x.id === role) || model.roles[0];
    return r ? new Set(r.parts) : null;
  }
  if (view === 'part') {
    const id = model.parts.some((p) => p.id === part) ? part : model.parts[0]?.id;
    return new Set([id, ...model.edges.filter((e) => e.from === id || e.to === id).flatMap((e) => [e.from, e.to])]);
  }
  return null;
}
