// mount(el, model, options): draws a system model inside any element.
// No element ids, no module state, no network: each call owns its canvas, scene and listeners.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { normalizeModel, VIEWS } from './model.js';
import { LAYOUTS } from './layout.js';
import { buildScene, disposeTree } from './scene.js';

function webglRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.shadowMap.enabled = true;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  return r;
}

function roomEnvironment(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  const target = pm.fromScene(room, 0.04);
  room.dispose(); pm.dispose();
  return target;
}

export function mount(el, input, options = {}) {
  if (!el?.ownerDocument) throw new TypeError('maqueta: mount needs a DOM element');
  const model = normalizeModel(input);
  const state = { view: 'system', layout: 'ring', role: null, part: null };
  const check = (next) => {
    if (next.view !== undefined && !VIEWS.includes(next.view)) throw new TypeError(`maqueta: unknown view "${next.view}"`);
    if (next.layout !== undefined && !LAYOUTS.includes(next.layout)) throw new TypeError(`maqueta: unknown layout "${next.layout}"`);
    for (const k of Object.keys(state)) if (next[k] !== undefined) state[k] = next[k];
  };
  check(options);
  const still = Boolean(options.still);
  const doc = el.ownerDocument, win = doc.defaultView;

  const canvas = doc.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  el.appendChild(canvas);
  let renderer;
  try {
    renderer = (options.createRenderer || webglRenderer)(canvas);
  } catch (err) {
    canvas.remove();
    throw err;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background || '#f1ebe0');
  const environment = options.createRenderer ? null : roomEnvironment(renderer);
  if (environment) { scene.environment = environment.texture; scene.environmentIntensity = 0.35; }
  scene.add(new THREE.HemisphereLight('#fff6e6', '#d8cdb8', 0.9));
  const sun = new THREE.DirectionalLight('#fff0d8', 1.8);
  sun.position.set(-22, 48, 36); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 160 });
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 2000);
  const controls = still ? null : new OrbitControls(camera, canvas);
  if (controls) { controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.47; }

  let built = null, height = 1, frame = 0, disposed = false;

  // Hide the labels that would cover a more important one
  function declutter(width) {
    const taken = [], p = new THREE.Vector3();
    for (const s of [...built.labels].sort((a, b) => b.userData.prio - a.userData.prio)) {
      p.copy(s.position).project(camera);
      const x = ((p.x + 1) / 2) * width, y = ((1 - p.y) / 2) * height, w = s.userData.px * s.userData.aspect, h = s.userData.px;
      const box = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
      s.visible = !taken.some((t) => box[0] < t[1] && box[1] > t[0] && box[2] < t[3] && box[3] > t[2]);
      if (s.visible) taken.push(box);
    }
  }
  const draw = () => { camera.updateMatrixWorld(); declutter(height * camera.aspect); renderer.render(scene, camera); };

  // Camera distance so that every point is inside the picture
  function fit() {
    const centre = new THREE.Box3().setFromPoints(built.points).getCenter(new THREE.Vector3());
    const dir = new THREE.Vector3(0.04, camera.aspect < 1 ? 1.15 : 0.8, 0.58).normalize();
    let lo = 4, hi = 1500;
    for (let i = 0; i < 30; i++) {
      const d = (lo + hi) / 2;
      camera.position.copy(centre).addScaledVector(dir, d); camera.lookAt(centre); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      const inside = built.points.every((q) => { const v = q.clone().project(camera); return v.z < 1 && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.92; });
      if (inside) hi = d; else lo = d;
    }
    camera.position.copy(centre).addScaledVector(dir, hi); camera.lookAt(centre);
    if (controls) { controls.target.copy(centre); controls.update(); }
  }

  function resize() {
    if (disposed) return;
    const width = el.clientWidth || 640;
    height = el.clientHeight || Math.round(width * 0.62);
    renderer.setPixelRatio(Math.min(win?.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height; camera.updateProjectionMatrix();
    for (const s of built.labels) {
      // sizeAttenuation is off: scale is a fraction of the view height at distance 1
      const h = (s.userData.px / height) * 2 * Math.tan((camera.fov * Math.PI) / 360);
      s.scale.set(h * s.userData.aspect, h, 1);
    }
    fit();
    draw();
  }

  function rebuild() {
    if (built) { scene.remove(built.group); disposeTree(built.group); }
    built = buildScene(model, state, doc);
    scene.add(built.group);
    resize();
  }

  rebuild();
  const observer = win?.ResizeObserver ? new win.ResizeObserver(resize) : null;
  observer?.observe(el);
  if (controls && win?.requestAnimationFrame) {
    const loop = () => { frame = win.requestAnimationFrame(loop); if (controls.update()) draw(); };
    loop();
  }

  return {
    model,
    canvas,
    get state() { return { ...state, still }; },
    update(next = {}) { if (disposed) return; check(next); rebuild(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (frame) win.cancelAnimationFrame(frame);
      observer?.disconnect();
      controls?.dispose();
      scene.remove(built.group); disposeTree(built.group);
      environment?.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      // dispose() alone keeps the context; browsers allow only about 16 live ones
      renderer.forceContextLoss?.();
      canvas.remove();
    },
  };
}
