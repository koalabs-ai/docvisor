// Turns a model + state into three.js objects. Everything it creates belongs to one group.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { layout } from './layout.js';
import { litParts } from './model.js';

const EDGE = { hard: '#4a4238', soft: '#8a7f6e', event: '#2f8f83' };
const PART = '#4f7396';
const DIM = 0.22;

// A text sprite of constant size on screen. `doc` is the host document; without a 2d context there is no label.
function label(doc, text, { color = '#2a2622', px = 22 } = {}) {
  const c = doc.createElement('canvas'), g = c.getContext('2d');
  if (!g) return null;
  const font = '600 44px system-ui,sans-serif';
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width + 40); c.height = 68;
  g.fillStyle = 'rgba(255,253,248,.94)'; g.fillRect(0, 0, c.width, c.height);
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 20, 35);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, sizeAttenuation: false, toneMapped: false }));
  s.renderOrder = 10;
  s.userData = { px, aspect: c.width / c.height };
  return s;
}

export function buildScene(model, { view, role, part, layout: name }, doc) {
  const group = new THREE.Group(), labels = [], points = [];
  const pos = layout(model, name), lit = litParts(model, { view, role, part });
  const isLit = (id) => !lit || lit.has(id);
  const max = Math.max(...model.parts.map((p) => p.size), 1);
  const height = new Map();
  const material = (color, on) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: !on, opacity: on ? 1 : DIM });
  const addLabel = (text, x, y, z, opts, prio) => {
    const s = label(doc, text, opts);
    if (!s) return;
    s.position.set(x, y, z); s.userData.prio = prio; labels.push(s); group.add(s);
  };

  for (const p of model.parts) {
    const [x, z] = pos.get(p.id), h = 0.8 + (4.2 * p.size) / max, on = isLit(p.id);
    height.set(p.id, h);
    const box = new THREE.Mesh(new RoundedBoxGeometry(3.6, h, 3.6, 3, 0.18), material(p.color || PART, on));
    box.position.set(x, h / 2, z); box.castShadow = box.receiveShadow = true; box.userData = { part: p.id };
    group.add(box);
    points.push(new THREE.Vector3(x - 2.5, 0, z - 2.5), new THREE.Vector3(x + 2.5, h + 2.4, z + 2.5));
    addLabel(p.name, x, h + 1.3, z, {}, (on ? 1000 : 0) + p.size);
  }

  for (const e of model.edges) {
    const [ax, az] = pos.get(e.from), [bx, bz] = pos.get(e.to);
    const a = new THREE.Vector3(ax, height.get(e.from), az), b = new THREE.Vector3(bx, height.get(e.to), bz);
    const top = Math.max(a.y, b.y) + 1 + a.distanceTo(b) * 0.2;
    const curve = new THREE.QuadraticBezierCurve3(a, new THREE.Vector3((ax + bx) / 2, top, (az + bz) / 2), b);
    const opacity = isLit(e.from) && isLit(e.to) ? 0.9 : 0.1;
    let line;
    if (e.kind === 'soft') {
      line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(32)), new THREE.LineDashedMaterial({ color: EDGE.soft, dashSize: 0.45, gapSize: 0.32, transparent: true, opacity }));
      line.computeLineDistances();
    } else line = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, e.kind === 'event' ? 0.1 : 0.06, 6), new THREE.MeshBasicMaterial({ color: EDGE[e.kind], transparent: true, opacity }));
    line.userData = { edge: e };
    group.add(line);
  }

  // Gaps: dashed empty boxes in a row in front of the model, or above their part
  const front = Math.max(0, ...[...pos.values()].map((p) => p[1])) + 8;
  const loose = model.gaps.filter((g) => !g.part);
  for (const g of model.gaps) {
    const i = loose.indexOf(g);
    const [x, z] = g.part ? pos.get(g.part) : [(i - (loose.length - 1) / 2) * 7, front];
    const y = g.part ? height.get(g.part) + 3.4 : 1.2;
    const src = new THREE.BoxGeometry(3, 2, 3);
    const box = new THREE.LineSegments(new THREE.EdgesGeometry(src), new THREE.LineDashedMaterial({ color: '#a8412f', dashSize: 0.4, gapSize: 0.3 }));
    src.dispose(); box.computeLineDistances(); box.position.set(x, y, z); box.userData = { gap: g.name };
    group.add(box);
    points.push(new THREE.Vector3(x - 2, 0, z - 2), new THREE.Vector3(x + 2, y + 2, z + 2));
    addLabel(g.name, x, y + 1.8, z, { color: '#a8412f' }, 500);
  }
  return { group, labels, points };
}

export function disposeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); }
  });
}
