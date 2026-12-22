// Positions on the floor, one [x, z] per part. Deterministic and pure.
export const LAYOUTS = ['ring', 'graph', 'layers'];
const GAP = 7;

// Depth over hard edges: a part that needs nothing is 0. Cycles stop at the first repeat.
export function depths(model) {
  const needs = new Map(model.parts.map((p) => [p.id, []]));
  for (const e of model.edges) if (e.kind === 'hard') needs.get(e.from).push(e.to);
  const done = new Map();
  const walk = (id, seen) => {
    if (done.has(id)) return done.get(id);
    if (seen.has(id)) return 0;
    seen.add(id);
    const d = needs.get(id).reduce((m, x) => Math.max(m, walk(x, seen) + 1), 0);
    seen.delete(id);
    done.set(id, d);
    return d;
  };
  for (const p of model.parts) walk(p.id, new Set());
  return done;
}

function force(model) {
  const ids = model.parts.map((p) => p.id), n = ids.length;
  const pos = ids.map((_, i) => { const a = (i / n) * Math.PI * 2; const r = 10 + (i % 3) * 3; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const vel = ids.map(() => [0, 0]);
  const at = new Map(ids.map((id, i) => [id, i]));
  const steps = 300;
  for (let it = 0; it < steps; it++) {
    const cool = 1 - it / (steps + 20);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = pos[i][0] - pos[j][0], dz = pos[i][1] - pos[j][1], d2 = dx * dx + dz * dz + 0.01, d = Math.sqrt(d2), f = 60 / d2;
      vel[i][0] += (dx / d) * f; vel[i][1] += (dz / d) * f; vel[j][0] -= (dx / d) * f; vel[j][1] -= (dz / d) * f;
    }
    for (const e of model.edges) {
      const a = at.get(e.from), b = at.get(e.to), dx = pos[b][0] - pos[a][0], dz = pos[b][1] - pos[a][1], d = Math.hypot(dx, dz) + 0.01, f = (d - 9) * (e.kind === 'soft' ? 0.01 : 0.025);
      vel[a][0] += (dx / d) * f; vel[a][1] += (dz / d) * f; vel[b][0] -= (dx / d) * f; vel[b][1] -= (dz / d) * f;
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { vel[i][k] -= pos[i][k] * 0.004; pos[i][k] += vel[i][k] * cool; vel[i][k] *= 0.8; }
  }
  const mx = pos.reduce((s, p) => s + p[0], 0) / (n || 1), mz = pos.reduce((s, p) => s + p[1], 0) / (n || 1);
  return new Map(ids.map((id, i) => [id, [pos[i][0] - mx, pos[i][1] - mz]]));
}

export function layout(model, name = 'ring') {
  if (!LAYOUTS.includes(name)) throw new TypeError(`maqueta: unknown layout "${name}"`);
  if (name === 'graph') return force(model);
  const depth = depths(model);
  const groups = [];
  for (const p of model.parts) (groups[depth.get(p.id)] ||= []).push(p.id);
  const rows = groups.filter(Boolean);
  const out = new Map();
  if (name === 'layers') {
    rows.forEach((ids, r) => ids.forEach((id, i) => out.set(id, [(i - (ids.length - 1) / 2) * GAP, (r - (rows.length - 1) / 2) * GAP * 1.4])));
    return out;
  }
  // ring: the parts that need nothing in the middle, each depth one ring further out
  let radius = 0;
  rows.forEach((ids, r) => {
    if (r === 0 && ids.length === 1) return out.set(ids[0], [0, 0]);
    radius = Math.max(radius + GAP * 1.3, (ids.length * GAP) / (2 * Math.PI));
    ids.forEach((id, i) => { const a = (i / ids.length) * Math.PI * 2 + r * 0.4; out.set(id, [Math.cos(a) * radius, Math.sin(a) * radius]); });
  });
  return out;
}
