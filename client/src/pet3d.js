/* The companion in 3D (three.js), drawn like the cards: chibi proportions, huge glossy eyes with sparkling lights,
   soft fur or glossy scales lit by a studio light (environment map), glowing magic (bloom), sparkles floating around.
   It breathes, blinks with real eyelids, looks at your finger, smiles or sulks with its mood, falls asleep when tired,
   and reacts to what you do. Its parts and colours come from shared/pets.js; it changes shape as it grows. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { loadPaint, paintMesh, paintMouth, loadPaintModel, paintModelMesh, loadPieces, paintPieces } from './petPaint.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col = c => new THREE.Color(c);
const lighten = (c, k) => col(c).lerp(col('#ffffff'), k);
const darken = (c, k) => col(c).lerp(col('#000000'), k);

/* ---------- procedural textures (made once) ---------- */
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// a height drawing turned into a normal map (scales, fur, feathers)
function normalFrom(w, h, drawHeight, strength = 2) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); drawHeight(g, w, h);
  const src = g.getImageData(0, 0, w, h).data, out = g.createImageData(w, h), d = out.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x - 1, y) - H(x + 1, y)) * strength, dy = (H(x, y - 1) - H(x, y + 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
let TEX = null;
function textures() {
  if (TEX) return TEX;
  const drawScales = (g, w) => {
    const r = w / 10;
    // rows from the top: each lower row overlaps the one above, every scale raised at its tip with a keel down its middle
    for (let row = -2; row < 14; row++) for (let i = -1; i < 11; i++) {
      const x = i * r + (row % 2 ? r / 2 : 0), y = row * r * 0.62;
      g.save(); g.translate(x, y);
      g.beginPath(); g.moveTo(-r * 0.52, -r * 0.35); g.quadraticCurveTo(-r * 0.55, r * 0.35, 0, r * 0.62); g.quadraticCurveTo(r * 0.55, r * 0.35, r * 0.52, -r * 0.35); g.closePath();
      const gr = g.createLinearGradient(0, -r * 0.4, 0, r * 0.62); gr.addColorStop(0, '#202020'); gr.addColorStop(0.55, '#b0b0b0'); gr.addColorStop(0.85, '#ffffff'); gr.addColorStop(1, '#707070');
      g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = r * 0.06; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = r * 0.07; g.beginPath(); g.moveTo(0, -r * 0.2); g.lineTo(0, r * 0.5); g.stroke();
      g.restore();
    }
  };
  const scales = normalFrom(512, 512, drawScales, 4);
  const scaleH = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); drawScales(g, w); }, false);
  const fur = normalFrom(256, 256, g => {
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * 256, y = Math.random() * 256, l = 6 + Math.random() * 10, a = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      g.strokeStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.4})`; g.lineWidth = 1 + Math.random();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }, 1.6);
  const plates = normalFrom(128, 128, (g, w, h) => {
    for (let y = 0; y < h; y += 16) { const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#000'); gr.addColorStop(0.3, '#fff'); gr.addColorStop(1, '#222'); g.fillStyle = gr; g.fillRect(0, y, w, 16); }
  }, 2.5);
  const feathers = normalFrom(256, 256, (g, w) => {
    const r = w / 6;
    for (let row = -1; row < 8; row++) for (let i = -1; i < 7; i++) {
      const x = i * r + (row % 2 ? r / 2 : 0), y = row * r * 0.6;
      const gr = g.createLinearGradient(x, y - r * 0.5, x, y + r * 0.5); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * 0.42, r * 0.6, 0, 0, Math.PI); g.fill();
    }
  }, 2.2);
  const spark = canvasTex(64, 64, (g, w) => {
    const c = w / 2, gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.85)'); gr.addColorStop(0.45, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(c, 4); g.lineTo(c, w - 4); g.moveTo(4, c); g.lineTo(w - 4, c); g.stroke();
  });
  const soft = canvasTex(128, 128, (g, w) => { const c = w / 2, gr = g.createRadialGradient(c, c, 2, c, c, c); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  for (const t of [fur, feathers]) t.repeat.set(4, 4);
  for (const t of [scales, scaleH]) t.repeat.set(3.5, 2.8);
  plates.repeat.set(1, 3);
  TEX = { scales, scaleH, fur, plates, feathers, spark, soft };
  return TEX;
}
// the eye: a glossy iris painted like the cards (rim, gradient, pupil, sparkling lights)
function eyeTexture(color, slit) {
  return canvasTex(256, 256, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#fbfbff'; g.fillRect(0, 0, w, w);
    const iris = g.createRadialGradient(c, c * 1.08, 4, c, c, c * 0.78);
    iris.addColorStop(0, lighten(color, 0.55).getStyle()); iris.addColorStop(0.45, col(color).getStyle()); iris.addColorStop(0.85, darken(color, 0.45).getStyle()); iris.addColorStop(1, darken(color, 0.75).getStyle());
    g.fillStyle = iris; g.beginPath(); g.arc(c, c, c * 0.8, 0, TAU); g.fill();
    g.strokeStyle = lighten(color, 0.4).getStyle(); g.globalAlpha = 0.35; g.lineWidth = 2;
    for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; g.beginPath(); g.moveTo(c + Math.cos(a) * c * 0.32, c + Math.sin(a) * c * 0.32); g.lineTo(c + Math.cos(a) * c * 0.74, c + Math.sin(a) * c * 0.74); g.stroke(); }
    g.globalAlpha = 1;
    g.fillStyle = '#0b0612';
    if (slit) { g.beginPath(); g.ellipse(c, c, c * 0.12, c * 0.5, 0, 0, TAU); g.fill(); } else { g.beginPath(); g.arc(c, c, c * 0.36, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(c - c * 0.28, c - c * 0.3, c * 0.2, c * 0.16, -0.5, 0, TAU); g.fill();
    g.beginPath(); g.arc(c + c * 0.3, c + c * 0.3, c * 0.08, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(c + c * 0.05, c - c * 0.42, c * 0.05, 0, TAU); g.fill();
    const low = g.createRadialGradient(c, c * 1.55, 2, c, c * 1.5, c * 0.5); low.addColorStop(0, 'rgba(255,255,255,.35)'); low.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = low; g.beginPath(); g.arc(c, c, c * 0.8, 0, TAU); g.fill();
  });
}
function gradientBg(top, mid, glow) {
  return canvasTex(64, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(0.62, mid); gr.addColorStop(1, top);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = g.createRadialGradient(w / 2, h * 0.52, 2, w / 2, h * 0.52, h * 0.45); r.addColorStop(0, `${glow}88`); r.addColorStop(1, `${glow}00`);
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
}

export function createPet(canvas, opts) {
  const T = textures();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env; scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.set(0, 1.5, 4.7); camera.lookAt(0, 1.0, 0);
  const key = new THREE.DirectionalLight(0xfff4e6, 1.45); key.position.set(2.5, 4.5, 3.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.7); rim.position.set(-3, 2.5, -3.5); scene.add(rim);
  const fill = new THREE.HemisphereLight(0xffffff, 0x223355, 0.35); scene.add(fill);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: T.soft, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 96), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.004; scene.add(ring);
  const NS = 70, spPos = new Float32Array(NS * 3), spSeed = [];
  for (let i = 0; i < NS; i++) spSeed.push([Math.random() * TAU, 0.8 + Math.random() * 1.6, Math.random() * 2.6, 0.3 + Math.random() * 0.8]);
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const spMat = new THREE.PointsMaterial({ map: T.spark, size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff });
  const sparks = new THREE.Points(spGeo, spMat); scene.add(sparks);
  // flames it breathes when it's happy (additive points that bloom)
  const NF = 260, fPos = new Float32Array(NF * 3), fCol = new Float32Array(NF * 3), fVel = new Float32Array(NF * 3), fLife = new Float32Array(NF), fMax = new Float32Array(NF);
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3)); fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  const fMat = new THREE.PointsMaterial({ map: T.spark, size: 0.5, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const flames = new THREE.Points(fGeo, fMat); flames.frustumCulled = false; scene.add(flames);
  const fireLight = new THREE.PointLight(0xff8a2a, 0, 4, 1.6); scene.add(fireLight);
  let fNext = 0;
  const mPos = new THREE.Vector3(), mDir = new THREE.Vector3();
  function emitFire(n, from, dir, power = 1) {
    for (let k = 0; k < n; k++) {
      const i = fNext; fNext = (fNext + 1) % NF;
      fPos[i * 3] = from.x + (Math.random() - 0.5) * 0.04; fPos[i * 3 + 1] = from.y + (Math.random() - 0.5) * 0.04; fPos[i * 3 + 2] = from.z;
      const sp = (2.2 + Math.random() * 0.9) * power;
      fVel[i * 3] = dir.x * sp + (Math.random() - 0.5) * 1.0; fVel[i * 3 + 1] = dir.y * sp + (Math.random() - 0.5) * 0.9; fVel[i * 3 + 2] = dir.z * sp + (Math.random() - 0.5) * 0.9;
      fMax[i] = fLife[i] = 0.5 + Math.random() * 0.35;
    }
  }
  // what each companion breathes out when it's happy: flames, frost, spirit wisps, bubbles, sparks, a rainbow…
  const tmpC = new THREE.Color();
  function breathColor(kind, l, i, c) {
    switch (kind) {
      case 'frost': return c.setRGB(0.75 * l, 1.05 * l, 1.6 * l);
      case 'spirit': return c.setRGB(0.4 * l, 1.4 * l, 1.6 * l);
      case 'bubbles': return c.setRGB(0.75 * l, 1.15 * l, 1.5 * l);
      case 'sparks': return c.setRGB(0.6 * l, 1.4 * l, 1.8 * l);
      case 'rainbow': c.setHSL((i * 0.083) % 1, 0.9, 0.62); return c.multiplyScalar(1.5 * l);
      case 'stars': return c.setRGB(1.6 * l, 1.3 * l, 0.4 * l);
      case 'crystal': return c.setRGB(0.5 * l, 1.6 * l, 1.4 * l);
      case 'neon': return i % 2 ? c.setRGB(1.8 * l, 0.3 * l, 1.2 * l) : c.setRGB(0.3 * l, 1.4 * l, 1.8 * l);
      default: return c.setRGB(1.6 * l, (0.18 + 0.85 * l * l) * l, 0.5 * l * l * l * l);
    }
  }
  const breathLight = { fire: 0xff8a2a, frost: 0x9fd8ff, spirit: 0x7affe0, bubbles: 0x9fe0ff, sparks: 0x6fd6ff, rainbow: 0xffb0f0, stars: 0xffd23f, crystal: 0x5effd8, neon: 0xff2ea6 };
  function stepFire(dt) {
    let any = false;
    for (let i = 0; i < NF; i++) {
      if (fLife[i] <= 0) { fCol[i * 3] = fCol[i * 3 + 1] = fCol[i * 3 + 2] = 0; continue; }
      any = true; fLife[i] -= dt;
      const l = Math.max(0, fLife[i] / fMax[i]);
      fPos[i * 3] += fVel[i * 3] * dt; fPos[i * 3 + 1] += fVel[i * 3 + 1] * dt; fPos[i * 3 + 2] += fVel[i * 3 + 2] * dt;
      fVel[i * 3] *= 0.95; fVel[i * 3 + 2] *= 0.95; fVel[i * 3 + 1] = fVel[i * 3 + 1] * 0.95 + 0.9 * dt;
      // white-yellow at the mouth, orange, then red as it fades
      breathColor(look.paint?.breath, l, i, tmpC); fCol[i * 3] = tmpC.r; fCol[i * 3 + 1] = tmpC.g; fCol[i * 3 + 2] = tmpC.b;
    }
    fGeo.attributes.position.needsUpdate = true; fGeo.attributes.color.needsUpdate = true;
    return any;
  }
  // little "z" floating up while it sleeps
  const zTex = canvasTex(64, 64, (c) => { c.fillStyle = '#fff'; c.font = 'bold 52px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('z', 32, 34); });
  const zzz = [0, 1, 2].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false, opacity: 0 })); scene.add(sp); return sp; });
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 1.25); composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let look = opts.look, stage = opts.stage, habitat = opts.habitat || ['#120d2b', '#2a1b5c', '#7c5cff'];
  let smile = opts.smile ?? 0.6, asleep = !!opts.asleep, sad = !!opts.sad;
  let pet = null, P = {};
  const disposables = [];
  const keep = x => { disposables.push(x); return x; };
  function setBackground() {
    if (scene.background?.dispose) scene.background.dispose();
    scene.background = gradientBg(habitat[0], habitat[1], habitat[2]);
    ring.material.color.set(look.glow || '#ffffff'); spMat.color.set(lighten(look.glow || '#fff', 0.4));
    rim.color.set(lighten(look.glow || '#ffffff', 0.35));
  }

  /* ---------- materials ---------- */
  function skin(color, kind = 'soft', extra = {}) {
    const L = look;
    let m;
    if (L.metal && kind !== 'plain' && kind !== 'glow') m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.85, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2, ...extra });
    else if (L.crystal && kind !== 'plain' && kind !== 'glow') m = new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.08, transmission: 0.55, thickness: 0.6, ior: 1.45, iridescence: 0.6, clearcoat: 1, emissive: col(color).multiplyScalar(0.12), flatShading: true, ...extra });
    else if (kind === 'scales') m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.35, sheen: 0.2, sheenColor: lighten(color, 0.4), normalMap: T.scales, normalScale: new THREE.Vector2(0.7, 0.7), displacementMap: T.scaleH, displacementScale: 0.04, displacementBias: -0.02, ...extra });
    else if (kind === 'fur') m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.85, sheen: 0.6, sheenRoughness: 0.5, sheenColor: lighten(color, 0.35), normalMap: T.fur, normalScale: new THREE.Vector2(0.45, 0.45), ...extra });
    else if (kind === 'feathers') m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, sheen: 0.4, sheenColor: lighten(color, 0.4), normalMap: T.feathers, normalScale: new THREE.Vector2(0.3, 0.3), ...extra });
    else if (kind === 'plates') m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, clearcoat: 0.3, normalMap: T.plates, normalScale: new THREE.Vector2(0.5, 0.5), ...extra });
    else if (kind === 'gloss') m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15, ...extra });
    else if (kind === 'glow') m = new THREE.MeshStandardMaterial({ color, emissive: col(color), emissiveIntensity: 2.2, roughness: 0.4, ...extra });
    else m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 0.5, sheenColor: lighten(color, 0.5), ...extra });
    return keep(m);
  }
  const G = g => keep(g);
  const mesh = (geo, m, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) => { const me = new THREE.Mesh(geo, m); me.position.set(...p); me.scale.set(...s); me.rotation.set(...r); return me; };
  const ball = (rad, m, p, s, r) => mesh(G(new THREE.SphereGeometry(rad, m.displacementMap ? 160 : 48, m.displacementMap ? 120 : 32)), m, p, s, r);
  // a tapered, curved horn/spike/tail: a tube whose radius shrinks to a point
  function taper(points, r0, m, seg = 24) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p)));
    const RAD = m.displacementMap ? 48 : 12; if (m.displacementMap) seg = Math.max(seg, 64);
    const geo = new THREE.TubeGeometry(curve, seg, 1, RAD, false);
    const pos = geo.attributes.position, n = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ring2 = Math.floor(i / (RAD + 1)), t = ring2 / seg; curve.getPointAt(Math.min(t, 1), c);
      n.fromBufferAttribute(pos, i).sub(c).multiplyScalar(r0 * (1 - t * 0.96)); pos.setXYZ(i, c.x + n.x, c.y + n.y, c.z + n.z);
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(G(geo), m);
  }
  // a smooth chibi body: a lathe profile (pear shape)
  function bodyGeo(w = 0.62, h = 1.05, fine = false) {
    const pts = [], N = fine ? 120 : 24;
    for (let i = 0; i <= N; i++) { const t = i / N, a = t * Math.PI; const r = Math.sin(a) * w * (1 + 0.18 * Math.sin(a * 0.9 + 0.6) - 0.12 * t); pts.push(new THREE.Vector2(Math.max(0.001, r), -Math.cos(a) * h / 2)); }
    return G(new THREE.LatheGeometry(pts, fine ? 192 : 64));
  }

  /* ---------- the egg ---------- */
  function buildEgg() {
    const L = look, g = new THREE.Group();
    const tex = canvasTex(512, 256, (c, w, h) => {
      c.fillStyle = lighten(L.belly, 0.2).getStyle(); c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { c.fillStyle = col(i % 3 ? L.body : L.accent).getStyle(); c.globalAlpha = 0.85; c.beginPath(); c.ellipse(Math.random() * w, 30 + Math.random() * (h - 60), 10 + Math.random() * 22, 8 + Math.random() * 16, Math.random() * 3, 0, TAU); c.fill(); }
    });
    const eggM = keep(new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.6, sheenColor: lighten(L.glow, 0.4) }));
    const pts = []; for (let i = 0; i <= 32; i++) { const t = i / 32, a = t * Math.PI; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * 0.55 * (1 - 0.18 * t)), -Math.cos(a) * 0.72)); }
    const egg = new THREE.Mesh(G(new THREE.LatheGeometry(pts, 64)), eggM); egg.position.y = 0.74; g.add(egg);
    const crack = skin(L.glow, 'glow');
    const cracks = new THREE.Group(); egg.add(cracks);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1, pts2 = []; const y = 0.35 - k * 0.12;
      for (let i = 0; i < 6; i++) { const aa = a + i * 0.18; pts2.push([Math.cos(aa) * 0.56, y + (i % 2 ? 0.05 : -0.05), Math.sin(aa) * 0.56]); }
      const cr = taper(pts2, 0.018, crack, 16); cr.visible = false; cracks.add(cr);
    }
    const glow = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: T.soft, color: col(L.glow), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })));
    glow.scale.set(2.6, 2.6, 1); glow.position.set(0, 0.8, -0.4); g.add(glow);
    P = { egg, cracks, glow };
    return g;
  }

  /* ---------- the creature ---------- */
  function buildCreature() {
    const L = look, g = new THREE.Group(), st = stage;
    const grown = [0, 0, 0.45, 0.85, 1][st]; // how far it is from a baby (wings, horns, spikes grow)
    const kind = L.metal ? 'metal' : L.crystal ? 'crystal' : L.beak || L.wings === 'feather' ? 'feathers' : ['fox', 'cat'].includes(L.ears) || L.mane || L.tail === 'fox3' ? 'fur' : L.gills ? 'gloss' : 'scales';
    const bodyM = skin(L.body, kind), bellyM = skin(L.belly, kind === 'scales' ? 'plates' : kind);
    const accM = skin(L.accent, kind === 'fur' ? 'fur' : 'gloss');
    const glowM = skin(L.glow, 'glow');
    const ivoryM = skin('#fff4dc', 'gloss');
    // small parts (legs, eyelids) keep a smooth skin of the same colour
    const smoothM = bodyM.displacementMap ? skin(L.body, 'gloss', { roughness: 0.4, clearcoat: 0.5 }) : bodyM;
    const headR = 0.55 - grown * 0.06, bodyH = 1.0 + grown * 0.22;
    const body = mesh(L.crystal ? G(new THREE.IcosahedronGeometry(0.62, 2)) : bodyGeo(0.6 + grown * 0.04, bodyH, !!bodyM.displacementMap), bodyM, [0, 0.56 + grown * 0.08, 0], [1, 1, 0.95]);
    g.add(body);
    const belly = ball(0.46, bellyM, [0, 0.52 + grown * 0.06, 0.26], [0.85, 0.95 + grown * 0.15, 0.55]); g.add(belly);
    belly.userData.sy = belly.scale.y;
    const legs = new THREE.Group(); g.add(legs);
    const biped = !!L.beak;
    const legPos = biped ? [[-0.2, 0.1, 0.12], [0.2, 0.1, 0.12]] : [[-0.3, 0.12, 0.24], [0.3, 0.12, 0.24], [-0.28, 0.12, -0.24], [0.28, 0.12, -0.24]];
    for (const [x, y, z] of legPos) {
      if (biped) {
        const lm = skin('#ffb83d', 'gloss');
        legs.add(mesh(G(new THREE.CapsuleGeometry(0.045, 0.16, 6, 12)), lm, [x, y + 0.04, z]));
        for (const a of [-0.5, 0, 0.5]) legs.add(mesh(G(new THREE.CapsuleGeometry(0.025, 0.1, 4, 8)), lm, [x + Math.sin(a) * 0.06, 0.02, z + 0.06], [1, 1, 1], [Math.PI / 2, 0, a]));
      } else {
        legs.add(mesh(G(new THREE.CapsuleGeometry(0.13, 0.12, 8, 18)), smoothM, [x, y, z]));
        if (L.horns === 'unicorn') legs.add(mesh(G(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 20)), skin('#ffd36b', 'gloss', { metalness: 0.6 }), [x, 0.04, z]));
        else if (z > 0 && !L.metal && !L.crystal) for (const c of [-0.06, 0, 0.06]) legs.add(mesh(G(new THREE.ConeGeometry(0.025, 0.07, 10)), ivoryM, [x + c, 0.04, z + 0.12], [1, 1, 1], [Math.PI / 2.4, 0, 0]));
      }
    }
    const head = new THREE.Group(); head.position.set(0, 1.28 + grown * 0.2, 0.12); g.add(head);
    // the head keeps finer scales than the body
    const headM = bodyM.displacementMap ? skin(L.body, 'scales', { displacementScale: 0.018, displacementBias: -0.009 }) : bodyM;
    head.add(L.crystal ? mesh(G(new THREE.IcosahedronGeometry(headR, 2)), bodyM) : ball(headR, headM, [0, 0, 0], [1.08, 0.96, 1]));
    let screen = null, mouth = null, mouthOpen = null;
    const lids = [], pupils = [], eyeGroups = [], shut = [];
    if (L.screen) {
      // the robot's face is a screen that draws its eyes and mouth
      const tex = canvasTex(256, 160, () => {});
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      screen = { tex, draw: (s, a, blink) => {
        const c = tex.image.getContext('2d'), w = 256, h = 160; c.fillStyle = '#0b1220'; c.fillRect(0, 0, w, h);
        c.fillStyle = L.eye; c.shadowColor = L.eye; c.shadowBlur = 18; c.strokeStyle = L.eye; c.lineWidth = 10; c.lineCap = 'round';
        for (const x of [82, 174]) {
          if (a || blink) { c.beginPath(); c.arc(x, 62, 22, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); }
          else if (s > 0.6) { c.beginPath(); c.arc(x, 82, 24, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
          else { c.beginPath(); c.ellipse(x, 66, 18, s < 0 ? 15 : 25, 0, 0, TAU); c.fill(); }
        }
        c.beginPath(); if (s >= 0) c.arc(128, 96, 18 + s * 8, 0.15 * Math.PI, 0.85 * Math.PI); else c.arc(128, 132, 18, 1.2 * Math.PI, 1.8 * Math.PI); c.stroke();
        tex.needsUpdate = true;
      } };
      const visorGeo = new THREE.SphereGeometry(headR * 1.015, 48, 32, Math.PI / 2 - 0.95, 1.9, Math.PI / 2 - 0.62, 1.15);
      head.add(mesh(G(visorGeo), keep(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.15, metalness: 0.2 })), [0, 0.02, 0], [1.08, 0.96, 1]));
    } else {
      let mouthY = -0.2, mouthZ = headR * 0.92;
      if (L.snout) {
        head.add(ball(0.27, bellyM, [0, -0.15, headR * 0.72], [1.05, 0.72, 0.9]));
        const nm = skin('#2a1a14', 'gloss');
        head.add(ball(0.03, nm, [-0.08, -0.08, headR * 0.72 + 0.24]), ball(0.03, nm, [0.08, -0.08, headR * 0.72 + 0.24]));
        mouthY = -0.24; mouthZ = headR * 0.72 + 0.2;
      }
      if (L.beak) head.add(mesh(G(new THREE.ConeGeometry(0.1, 0.24, 24)), skin('#ffb83d', 'gloss'), [0, -0.08, headR * 0.98], [1, 1, 0.8], [Math.PI / 2, 0, 0]));
      const eyes = new THREE.Group(); head.add(eyes);
      const eyeM = keep(new THREE.MeshPhysicalMaterial({ map: eyeTexture(L.eye, L.horns === 'dragon' || L.ears === 'cat'), roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 }));
      const er = 0.15 + (1 - grown) * 0.03;
      for (const s of [-1, 1]) {
        const e = new THREE.Group(); e.position.set(s * headR * 0.42, 0.06, headR * 0.78); e.rotation.y = s * 0.32; eyes.add(e); eyeGroups.push(e);
        // closed eyes (asleep): a soft curved line with lashes
        const cl = mesh(G(new THREE.TorusGeometry(er * 0.8, 0.016, 8, 32, Math.PI)), skin('#2a1424', 'plain'), [s * headR * 0.42, 0.04, headR * 0.86], [1, 0.7, 1], [0, s * 0.32, Math.PI]); cl.visible = false; head.add(cl); shut.push(cl);
        const eb = ball(er, eyeM, [0, 0, 0], [1, 1.12, 0.7]); eb.rotation.y = -Math.PI / 2; e.add(eb); pupils.push(eb);
        e.add(ball(er * 0.16, skin('#ffffff', 'glow', { emissiveIntensity: 1.2 }), [-er * 0.32, er * 0.38, er * 0.62]));
        const lid = new THREE.Group(); e.add(lid);
        lid.add(mesh(G(new THREE.SphereGeometry(er * 1.08, 32, 16, 0, TAU, 0, Math.PI / 2)), smoothM, [0, 0, 0], [1, 1.12, 0.78]));
        lid.rotation.x = -1.35; lids.push(lid);
        e.add(mesh(G(new THREE.TorusGeometry(er * 1.02, 0.012, 6, 32, Math.PI)), skin('#1a0f1e', 'plain'), [0, 0.01, 0.02], [1, 1.12, 0.7]));
      }
      mouth = new THREE.Mesh(G(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(-0.08, 0, 0), V(0, -0.07, 0.02), V(0.08, 0, 0)), 16, 0.014, 8, false)), skin('#3a1022', 'plain'));
      mouth.position.set(0, mouthY, mouthZ); mouth.visible = !L.beak; head.add(mouth);
      mouthOpen = new THREE.Group(); mouthOpen.position.set(0, mouthY - 0.02, mouthZ - 0.01); head.add(mouthOpen);
      mouthOpen.add(ball(0.07, skin('#3a0d1e', 'plain'), [0, 0, 0], [1.1, 0.75, 0.4]));
      mouthOpen.add(ball(0.045, skin('#ff6f91', 'gloss'), [0, -0.025, 0.012], [1.1, 0.6, 0.4]));
      mouthOpen.visible = false;
    }
    const blushM = keep(new THREE.SpriteMaterial({ map: T.soft, color: 0xff6f9a, transparent: true, opacity: 0.55, depthWrite: false }));
    for (const s of [-1, 1]) { const sp = new THREE.Sprite(blushM); sp.scale.set(0.2, 0.12, 1); sp.position.set(s * headR * 0.62, -0.12, headR * 0.8); head.add(sp); }
    const ears = new THREE.Group(); head.add(ears);
    if (L.ears === 'cat' || L.ears === 'fox') {
      const big = L.ears === 'fox';
      for (const s of [-1, 1]) {
        const ear = new THREE.Group(); ear.position.set(s * headR * 0.55, headR * 0.72, -0.02); ear.rotation.set(-0.1, 0, -s * (big ? 0.42 : 0.32)); ears.add(ear);
        ear.add(mesh(G(new THREE.ConeGeometry(big ? 0.19 : 0.15, big ? 0.48 : 0.32, 32)), bodyM, [0, big ? 0.2 : 0.14, 0], [1, 1, 0.55]));
        ear.add(mesh(G(new THREE.ConeGeometry(big ? 0.12 : 0.09, big ? 0.34 : 0.22, 32)), skin(big ? L.accent : '#ffaacb', 'fur'), [0, big ? 0.17 : 0.12, 0.05], [1, 1, 0.4]));
        if (L.stripes) ear.add(mesh(G(new THREE.ConeGeometry(0.05, 0.1, 16)), glowM, [0, 0.3, 0.01]));
        if (big) for (const k of [0, 1]) head.add(mesh(G(new THREE.ConeGeometry(0.07, 0.22, 12)), bodyM, [s * (headR * 0.98), -0.12 - k * 0.1, 0.12], [1, 1, 0.5], [0, 0, -s * (1.9 + k * 0.3)]));
      }
    } else if (L.ears === 'tuft') {
      for (const s of [-1, 1]) for (const k of [0, 1]) head.add(mesh(G(new THREE.ConeGeometry(0.07, 0.3 - k * 0.08, 16)), k ? accM : bodyM, [s * (headR * 0.6 + k * 0.05), headR * 0.78, -k * 0.04], [1, 1, 0.5], [0, 0, -s * (0.55 + k * 0.2)]));
    } else if (L.ears === 'bolt') {
      for (const s of [-1, 1]) { ears.add(mesh(G(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 24)), accM, [s * headR * 1.04, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2])); ears.add(ball(0.04, glowM, [s * headR * 1.1, 0, 0])); }
    }
    const hornM = L.horns === 'unicorn' ? skin('#ffd36b', 'gloss', { metalness: 0.7, roughness: 0.25 }) : ivoryM;
    const hs = 0.55 + grown * 0.6;
    if (L.horns === 'dragon') {
      for (const s of [-1, 1]) { const h = taper([[0, 0, 0], [s * 0.04, 0.14 * hs, -0.06], [s * 0.06, 0.26 * hs, -0.2 * hs]], 0.07, hornM); h.position.set(s * headR * 0.38, headR * 0.72, -0.05); head.add(h); }
      for (const s of [-1, 1]) head.add(mesh(G(new THREE.ConeGeometry(0.06, 0.2, 16)), accM, [s * headR * 0.98, 0.02, -0.06], [1, 1, 0.35], [0, 0, -s * 1.9]));
    } else if (L.horns === 'crystal') {
      const cm = skin(L.accent, 'plain', { emissive: col(L.glow), emissiveIntensity: 0.8, roughness: 0.1, metalness: 0.1, transmission: 0.3, flatShading: true });
      for (const [x, y, z, sc, r] of [[-0.18, 0.7, -0.05, 0.11, 0.3], [0.18, 0.7, -0.05, 0.11, -0.3], [0, 0.8, -0.14, 0.14, 0], [-0.08, 0.62, -0.28, 0.08, 0.5], [0.08, 0.62, -0.28, 0.08, -0.5]]) head.add(mesh(G(new THREE.OctahedronGeometry(sc * (0.7 + grown * 0.5))), cm, [x, y * headR + 0.05, z], [0.6, 1.8, 0.6], [0, 0, r]));
    } else if (L.horns === 'unicorn') {
      const h = taper([[0, 0, 0], [0, 0.25 * hs, 0.06], [0, 0.55 * hs, 0.16]], 0.065, hornM, 32); h.position.set(0, headR * 0.82, 0.12); head.add(h);
      for (let k = 0; k < 4; k++) head.add(mesh(G(new THREE.TorusGeometry(0.05 - k * 0.01, 0.008, 6, 20)), skin('#fff6c8', 'glow', { emissiveIntensity: 1.4 }), [0, headR * 0.82 + 0.07 + k * 0.11 * hs, 0.14 + k * 0.03], [1, 1, 1], [Math.PI / 2 - 0.3, 0, 0]));
    } else if (L.horns === 'antenna') {
      head.add(mesh(G(new THREE.CylinderGeometry(0.016, 0.016, 0.32, 8)), skin('#9aa3b5', 'gloss', { metalness: 0.8 }), [0, headR + 0.14, 0]));
      const bulb = ball(0.07, glowM, [0, headR + 0.33, 0]); head.add(bulb); P.bulb = bulb;
    }
    if (L.crest) for (let i = -2; i <= 2; i++) { const c = taper([[0, 0, 0], [i * 0.03, 0.14, -0.04], [i * 0.07, 0.3 * (0.7 + grown * 0.5), -0.12]], 0.045, i % 2 ? accM : glowM, 16); c.position.set(i * 0.05, headR * 0.86, -0.02 - Math.abs(i) * 0.03); head.add(c); }
    if (L.gills) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const stem = new THREE.Group(); stem.position.set(s * headR * 0.92, 0.18 - i * 0.14, -0.04); stem.rotation.z = -s * (0.9 + i * 0.35); head.add(stem);
      stem.add(mesh(G(new THREE.CapsuleGeometry(0.025, 0.24, 4, 8)), accM, [0, 0.14, 0]));
      const fm = skin(lighten(L.accent, 0.3), 'gloss');
      for (let k = 0; k < 4; k++) stem.add(mesh(G(new THREE.ConeGeometry(0.03, 0.1, 8)), fm, [0.03, 0.06 + k * 0.06, 0], [1, 1, 0.5], [0, 0, -0.9]), mesh(G(new THREE.ConeGeometry(0.03, 0.1, 8)), fm, [-0.03, 0.06 + k * 0.06, 0], [1, 1, 0.5], [0, 0, 0.9]));
    }
    if (L.mane) {
      ['#ffb8e8', '#b8e2ff', '#e8c8ff', '#fff0b8', '#c8ffe8', '#ffc8d8'].forEach((c, i) => { const m2 = taper([[0, 0, 0], [0.12, -0.12, -0.08], [0.18, -0.34, -0.14]], 0.12, skin(c, 'fur'), 18); m2.position.set(-0.06 + (i % 2) * 0.08, headR * 0.7 - i * 0.12, -headR * 0.5 - i * 0.05); m2.rotation.y = (i % 2 ? 0.6 : -0.6) + Math.PI; head.add(m2); });
      head.add(mesh(G(new THREE.SphereGeometry(0.16, 24, 16)), skin('#ffb8e8', 'fur'), [0.04, headR * 0.8, headR * 0.45], [1, 0.6, 0.7]));
    }
    if (L.ears === 'fox') head.add(mesh(G(new THREE.OctahedronGeometry(0.05)), glowM, [0, headR * 0.55, headR * 0.84], [0.8, 1.4, 0.4]));
    if (L.beak && L.ears === 'tuft') head.add(mesh(G(new THREE.TorusGeometry(0.06, 0.01, 6, 24)), glowM, [0, headR * 0.62, headR * 0.8], [1, 1, 1], [0.3, 0, 0]));
    // wings: bones and a membrane (bat), or layered feathers
    const wings = new THREE.Group(); wings.position.set(0, 0.95 + grown * 0.2, -0.28); g.add(wings);
    const ws = 0.55 + grown * 0.7;
    if (L.wings === 'bat') {
      const memM = skin(L.accent, 'plain', { side: THREE.DoubleSide, roughness: 0.5, sheen: 0.6, sheenColor: lighten(L.accent, 0.5) });
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group(); pivot.position.x = s * 0.2; pivot.scale.setScalar(ws); wings.add(pivot);
        const shape = new THREE.Shape();
        shape.moveTo(0, 0); shape.quadraticCurveTo(0.4, 0.5, 0.95, 0.62); shape.quadraticCurveTo(0.86, 0.32, 1.0, 0.12);
        shape.quadraticCurveTo(0.78, 0.12, 0.76, -0.12); shape.quadraticCurveTo(0.55, -0.02, 0.48, -0.26); shape.quadraticCurveTo(0.28, -0.08, 0, -0.08);
        const inner = new THREE.Group(); inner.scale.x = s; inner.rotation.y = s * 0.4; pivot.add(inner);
        inner.add(new THREE.Mesh(G(new THREE.ShapeGeometry(shape, 24)), memM));
        for (const [x, y] of [[0.95, 0.62], [1.0, 0.12], [0.76, -0.12], [0.48, -0.26]]) inner.add(taper([[0, 0, 0.005], [x * 0.5, y * 0.55 + 0.05, 0.02], [x, y, 0.01]], 0.028, bodyM, 12));
      }
    } else if (L.wings === 'feather') {
      const fM = [skin(L.body, 'feathers'), skin(L.accent, 'feathers'), L.crest ? skin(L.glow, 'glow', { emissiveIntensity: 0.9 }) : skin(lighten(L.accent, 0.2), 'feathers')];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group(); pivot.position.x = s * 0.22; pivot.scale.setScalar(ws * 0.95); wings.add(pivot);
        for (let row = 0; row < 3; row++) for (let k = 0; k < 6 - row; k++) {
          const a = 0.2 + k * 0.22, len = 0.5 - row * 0.12 + k * 0.03;
          pivot.add(mesh(G(new THREE.SphereGeometry(0.1, 16, 12)), fM[row], [s * (0.15 + Math.cos(a) * len * 0.8), 0.1 + Math.sin(a) * len * 0.5 - row * 0.06, -0.02 - row * 0.02], [0.55, 2.2 - row * 0.4, 0.25], [0, s * 0.35, s * (1.1 - a)]));
        }
      }
    }
    const tail = new THREE.Group(); tail.position.set(0, 0.45, -0.48); g.add(tail);
    if (L.tail === 'dragon') {
      const tl = 0.7 + grown * 0.5;
      tail.add(taper([[0, 0, 0], [0, 0.05, -0.3 * tl], [0, 0.22, -0.6 * tl], [0, 0.45, -0.75 * tl]], 0.2, bodyM, 32));
      tail.add(mesh(G(new THREE.ConeGeometry(0.11, 0.22, 4)), accM, [0, 0.5, -0.78 * tl], [1, 1, 0.3], [-0.6, 0, 0]));
      if (L.spikes) for (let i = 0; i < 4; i++) tail.add(mesh(G(new THREE.ConeGeometry(0.045, 0.13, 12)), accM, [0, 0.13 + i * 0.07, -0.12 - i * 0.16 * tl], [1, 1, 1], [-0.5, 0, 0]));
    } else if (L.tail === 'cat') {
      tail.add(taper([[0, 0, 0], [0.05, 0.25, -0.28], [0.1, 0.65, -0.32], [0.02, 0.85, -0.18]], 0.07, bodyM, 32));
      if (L.stripes) for (let k = 0; k < 3; k++) tail.add(mesh(G(new THREE.TorusGeometry(0.06, 0.012, 6, 20)), glowM, [0.05 + k * 0.02, 0.2 + k * 0.22, -0.26 - k * 0.03], [1, 1, 1], [1.2, 0, 0]));
    } else if (L.tail === 'fox3') {
      for (const a of [-0.9, 0, 0.9]) {
        const arm = new THREE.Group(); arm.rotation.order = 'ZXY'; arm.rotation.set(1.0, 0, a * 0.8); tail.add(arm);
        arm.add(mesh(G(new THREE.SphereGeometry(0.26, 32, 24)), bodyM, [0, 0, -0.52], [0.95, 0.95, 2.4]));
        arm.add(mesh(G(new THREE.SphereGeometry(0.18, 24, 16)), skin(L.accent, 'glow', { emissiveIntensity: 0.7 }), [0, 0, -1.08], [1, 1, 1.3]));
      }
    } else if (L.tail === 'feather') {
      [-0.4, -0.13, 0.13, 0.4].forEach((a, i) => { tail.add(taper([[0, 0, 0], [Math.sin(a) * 0.3, 0.1, -0.35], [Math.sin(a) * 0.55, 0.38, -0.6]], 0.07, i % 2 ? skin(L.accent, 'feathers') : glowM, 18)); tail.add(ball(0.07, glowM, [Math.sin(a) * 0.56, 0.4, -0.62])); });
    } else if (L.tail === 'axolotl') {
      tail.add(mesh(G(new THREE.SphereGeometry(0.3, 32, 24)), bodyM, [0, 0.06, -0.3], [0.3, 0.75, 1.5]));
      tail.add(mesh(G(new THREE.SphereGeometry(0.3, 32, 24)), skin(L.accent, 'gloss', { transparent: true, opacity: 0.7 }), [0, 0.1, -0.36], [0.12, 0.95, 1.6]));
    } else if (L.tail === 'mane') {
      ['#ffb8e8', '#b8e2ff', '#e8c8ff', '#fff0b8'].forEach((c, i) => tail.add(taper([[0, 0, 0], [(i - 1.5) * 0.06, -0.05, -0.3], [(i - 1.5) * 0.12, -0.3, -0.45]], 0.1, skin(c, 'fur'), 18)));
    }
    if (L.spikes) for (let i = 0; i < 4; i++) g.add(mesh(G(new THREE.ConeGeometry(0.05 + grown * 0.02, 0.14 + grown * 0.08, 14)), accM, [0, 1.08 + grown * 0.15 - i * 0.2, -0.36 - i * 0.07], [1, 1, 0.7], [-0.45 - i * 0.28, 0, 0]));
    if (L.crystal) {
      const cm = skin(L.accent, 'plain', { emissive: col(L.glow), emissiveIntensity: 0.6, roughness: 0.08, transmission: 0.4, flatShading: true });
      for (let i = 0; i < 5; i++) g.add(mesh(G(new THREE.OctahedronGeometry(0.1 + (i % 2) * 0.04 + grown * 0.04)), cm, [(i - 2) * 0.16, 1.0 + grown * 0.15 - Math.abs(i - 2) * 0.1, -0.42], [0.6, 1.8, 0.6], [0.3, 0, (i - 2) * 0.3]));
      const core = ball(0.14, glowM, [0, 0.6, 0.05]); g.add(core); P.core = core;
    }
    if (L.stripes) for (const y of [0.38, 0.6, 0.82]) g.add(mesh(G(new THREE.TorusGeometry(0.56 - Math.abs(y - 0.6) * 0.5, 0.016, 8, 64)), glowM, [0, y, 0], [1.02, 1, 0.97], [Math.PI / 2, 0, 0]));
    if (L.metal) {
      for (const a of [-0.6, -0.2, 0.2, 0.6]) g.add(ball(0.025, skin('#c9ced8', 'gloss', { metalness: 1 }), [Math.sin(a) * 0.6, 0.85, Math.cos(a) * 0.6 * 0.95]));
      const heart = ball(0.08, glowM, [0, 0.62, 0.52], [1, 1, 0.5]); g.add(heart); P.core = heart;
    }
    let aura = null, halo = null, runes = null;
    if (st >= 3) {
      aura = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: T.soft, color: col(L.glow), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })));
      aura.scale.set(3.4, 3.4, 1); aura.position.set(0, 1.1, -0.7); g.add(aura);
    }
    if (st >= 4) {
      halo = mesh(G(new THREE.TorusGeometry(0.3, 0.022, 10, 64)), skin('#ffe08a', 'glow', { emissiveIntensity: 2.6 }), [0, head.position.y + headR + 0.32, 0.05], [1, 1, 1], [Math.PI / 2.3, 0, 0]); g.add(halo);
      runes = new THREE.Group(); g.add(runes);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; runes.add(mesh(G(new THREE.OctahedronGeometry(0.04)), glowM, [Math.cos(a) * 1.15, 0.5, Math.sin(a) * 1.15], [0.7, 1.5, 0.3])); }
    }
    P = { body, belly, head, lids, pupils, eyeGroups, shut, mouth, mouthOpen, blushM, ears, wings, tail, aura, halo, runes, bulb: P.bulb, core: P.core, screen };
    return g;
  }

  // painted (sculpted) companions already carry their shading in the texture: softer rim, a little less environment
  function lightFor(sculpted, painted = false) {
    // the painting keeps its own colours: a neutral tone curve instead of the filmic one
    renderer.toneMapping = painted ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
    rim.intensity = sculpted ? 0.9 : 1.7; key.intensity = sculpted ? 1.6 : 1.45;
    scene.environmentIntensity = sculpted ? 0.42 : 0.55; renderer.toneMappingExposure = sculpted ? 1.0 : 0.92;
  }

  /* A painted companion: its card illustration on a relief surface, bent by its rig (see petPaint.js). */
  function buildPaint() {
    const g = new THREE.Group();
    const spinner = new THREE.Group(); spinner.position.y = 1.0; g.add(spinner);
    const L = look, st = stage, paint = L.paint;
    P = { model: true, paint, spinner, mesh: null, u: null, h: { x: 0, y: 0, z: 0 }, headM: new THREE.Matrix3(), born: 0, blink: 0, nextBlink: 2 };
    const mine = P;
    // in pieces (body, head, wings, tail moving at their joints) when the painting has been cut up, else one picture
    (paint.pieces ? loadPieces(paint).then(([rigTex, ...maps]) => {
      const pc = paintPieces(paint, rigTex, maps); pc.mats.forEach(keep); pc.geos.forEach(keep);
      return { mesh: pc.group, u: pc.u, pose: pc.pose };
    }) : loadPaint(paint).then(([map, rigTex]) => {
      const { mesh, u, m, geo } = paintMesh(paint, map, rigTex); keep(m); keep(geo);
      return { mesh, u, pose: null };
    })).then(({ mesh, u, pose }) => {
      if (P !== mine) return;
      mesh.position.y = -1.0;
      spinner.add(mesh); P.mesh = mesh; P.u = u; P.pose = pose; P.born = now();
      lightFor(true, true);
      // and its real 3D model, for when you turn it (loaded quietly afterwards)
      if (paint.model && opts.fullTurn) {
        loadPaintModel(paint.model).then(({ geo, map: m3 }) => {
          if (P !== mine) return;
          const { mesh: solid, m: sm } = paintModelMesh(paint, geo, m3); keep(sm);
          solid.visible = false; spinner.add(solid); P.solid = solid;
        }).catch(() => {});
      }
    }).catch(() => { if (P === mine) { scene.remove(pet); disposables.splice(0).forEach(x => x.dispose?.()); P = {}; pet = buildCreature(); pet.userData.scale = [0.95, 0.82, 0.92, 1.0, 1.05][stage] || 1; pet.scale.setScalar(pet.userData.scale); scene.add(pet); } });
    if (st >= 3) {
      const aura = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: T.soft, color: col(L.glow), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })));
      aura.scale.set(3.6, 3.6, 1); aura.position.set(0, 1.1, -0.8); g.add(aura); P.aura = aura;
    }
    if (st >= 4) {
      const halo = mesh(G(new THREE.TorusGeometry(0.32, 0.022, 10, 64)), skin('#ffe08a', 'glow', { emissiveIntensity: 2.6 }), [0, 0, 0], [1, 1, 1], [Math.PI / 2.3, 0, 0]);
      spinner.add(halo); halo.position.y = 1.4; P.halo = halo;
    }
    return g;
  }

  function build() {
    lightFor(false);
    if (pet) scene.remove(pet);
    disposables.splice(0).forEach(x => x.dispose?.());
    P = {};
    pet = stage === 0 ? buildEgg() : look.paint ? buildPaint() : buildCreature();
    const sc = (P.model ? [1, 0.9, 0.95, 1.0, 1.04] : [0.95, 0.82, 0.92, 1.0, 1.05])[stage] || 1;
    pet.userData.scale = sc; pet.scale.setScalar(sc);
    scene.add(pet);
    setBackground();
    bloom.strength = stage >= 3 ? 0.75 : 0.55;
  }
  build();

  // drag with a finger to spin it all the way round; it keeps its momentum, then settles facing you
  let target = { x: 0, y: 0 }, spin = -0.3, shown = -0.3, drag = null, spinVel = 0, dragged = 0, lastMove = 0;
  const onMove = e => {
    const r = canvas.getBoundingClientRect();
    target = { x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 };
    if (drag != null) {
      const d = (e.clientX - drag) * 0.012, tm = performance.now(), gap = Math.max(8, tm - (lastMove || tm - 16)) / 1000;
      spin += d; spinVel = spinVel * 0.6 + (d / gap) * 0.4; dragged += Math.abs(e.clientX - drag); drag = e.clientX; lastMove = tm;
    }
  };
  let tap = null;
  // a spin is not a tap: swallow the click that follows a drag (it would cuddle it or change page)
  const eatClick = ev => { ev.stopPropagation(); ev.preventDefault(); };
  const onDown = e => { drag = e.clientX; spinVel = 0; lastMove = performance.now(); dragged = 0; tap = { x: e.clientX, y: e.clientY, t: performance.now() }; canvas.setPointerCapture?.(e.pointerId); };
  const onUp = e => {
    if (drag != null && dragged > 10) { window.addEventListener('click', eatClick, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', eatClick, { capture: true }), 400); }
    if (drag != null && performance.now() - lastMove > 90) spinVel = 0;
    drag = null;
    // a quick tap on a sculpted companion: it shows off (if it's awake and in the mood)
    if (tap && e && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && performance.now() - tap.t < 350 && P.model && P.mesh && !asleep && stage > 0 && (!react || react.idle)) {
      const r = Math.random(), kind = sad ? 'sigh' : smile > 0.55 ? (r < 0.3 ? 'salto' : r < 0.55 ? (P.paint ? 'hop' : 'spin') : r < 0.8 ? 'fire' : 'fly') : 'hop';
      react = { kind, t0: now() }; nextIdle = 7;
    }
    tap = null;
  };
  canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp);

  let react = null, nextBlink = 2, blinkT = -1, nextIdle = 5, idle = null, lastFace = '';
  const clock = new THREE.Clock();
  let raf = 0, running = true;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const lerp = (a, b, k) => a + (b - a) * k;

  const ease = u => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  const TURN = 0.52; const softTurn = v => TURN * Math.tanh(v / TURN);
  const euler = new THREE.Euler(0, 0, 0, 'YXZ'), m4 = new THREE.Matrix4();
  let fireOn = 0;
  // what a happy companion does by itself, now and then
  function pickIdle() {
    if (sad) return 'sigh';
    if (smile > 0.55) { const r = Math.random(), spinOk = !P.paint; return r < 0.2 ? 'fly' : r < 0.38 ? 'fire' : r < 0.52 ? 'salto' : r < 0.68 ? (spinOk ? 'spin' : 'hop') : r < 0.84 ? 'look' : 'hop'; }
    return Math.random() < 0.5 ? 'look' : 'hop';
  }
  function modelFrame(t, dt, sp) {
    let y = asleep ? -0.1 : Math.sin(t * 1.7 * sp) * 0.035, sx = 1, sy = 1, px = 0, pitch = asleep ? 0.14 : 0, roll = 0, extraSpin = 0;
    const breathe = asleep ? Math.sin(t * 1.1) * 0.035 : Math.sin(t * 2.2) * 0.018;
    sy += breathe; sx -= breathe * 0.4;
    let flap = asleep ? -0.4 : sad ? -0.28 + Math.sin(t * 1.4) * 0.03 : Math.sin(t * 2.3 * sp) * 0.12;
    let fold = asleep ? 0.8 : sad ? 0.4 : 0.06 + Math.sin(t * 1.1) * 0.04;
    const wag = asleep ? 0.06 : sad ? 0.1 : 0.22 + Math.max(0, smile) * 0.35;
    let tail = Math.sin(t * (asleep ? 0.8 : 2.4 + smile * 2.2) * sp) * wag;
    let hx = asleep ? 0.5 : sad ? 0.34 : target.y * 0.28, hy = asleep ? 0.28 : target.x * 0.55, hz = asleep ? 0.22 : 0;
    let fire = 0;
    if (!asleep && !react) { nextIdle -= dt; if (nextIdle <= 0) { react = { kind: pickIdle(), t0: t, idle: true }; nextIdle = 6 + Math.random() * 6; } }
    if (react) {
      const k = t - react.t0, kind = react.kind;
      if (kind === 'play' || kind === 'salto') {
        // a backflip, wings beating, and a little landing squash
        const u = Math.min(k / 1.1, 1);
        y += Math.sin(u * Math.PI) * 0.62; pitch = -TAU * ease(u); flap = Math.sin(t * 24) * 0.75; fold = -0.05; tail *= 2;
        if (k > 1.1) { const v = Math.min((k - 1.1) / 0.22, 1); sy *= 1 - Math.sin(v * Math.PI) * 0.12; sx *= 1 + Math.sin(v * Math.PI) * 0.08; }
        if (k > 1.32) react = smile > 0.6 && (kind === 'play' || Math.random() < 0.5) ? { kind: 'fire', t0: t, idle: react.idle } : null;
      } else if (kind === 'fly') {
        // takes off, hovers in a figure of eight, breathes fire mid-air, lands
        const h = k < 0.7 ? ease(k / 0.7) * 0.42 : k < 3.4 ? 0.42 + Math.sin((k - 0.7) * 3) * 0.06 : 0.42 * (1 - ease(Math.min((k - 3.4) / 0.7, 1)));
        y += h; flap = Math.sin(t * (k < 0.7 ? 20 : 15)) * (k < 0.7 ? 0.85 : 0.65); fold = -0.08;
        if (k > 0.7 && k < 3.4) { const q = k - 0.7; px = Math.sin(q * 2.3) * 0.32; roll = -Math.cos(q * 2.3) * 0.25; pitch = 0.16; extraSpin = Math.sin(q * 2.3) * 0.35; }
        if (k > 1.6 && k < 2.9) { const side = react.side || (react.side = Math.random() < 0.5 ? -1 : 1); extraSpin = side * (P.paint ? 0.26 : 1.0) * Math.sin(Math.min((k - 1.6) / 1.3, 1) * Math.PI); px *= 0.4; if (k > 1.8 && k < 2.7) { fire = 1; hx = -0.05; hy = Math.sin((k - 1.8) * 4) * 0.15; } }
        tail = Math.sin(t * 6) * 0.35;
        if (k > 4.1) react = null;
      } else if (kind === 'fire') {
        // breathes in (head back, chest up) then a jet of flames
        // turns to the side so the flames are seen in profile, then back
        const side = react.side || (react.side = Math.random() < 0.5 ? -1 : 1);
        extraSpin = side * (P.paint ? 0.26 : 1.0) * (k < 0.35 ? ease(k / 0.35) : k < 1.5 ? 1 : 1 - ease(Math.min((k - 1.5) / 0.35, 1)));
        if (k < 0.35) { hx = -0.32 * ease(k / 0.35); sy *= 1 + 0.06 * ease(k / 0.35); flap = 0.15; }
        else if (k < 1.45) { fire = 1; hx = 0.06; hy = Math.sin((k - 0.35) * 3.2) * 0.18; flap = 0.25 + Math.sin(t * 14) * 0.15; y += 0.03; }
        if (k > 1.9) react = null;
      } else if (kind === 'hug') {
        const u = Math.min(k / 0.9, 1);
        sx *= 1 + Math.sin(u * Math.PI) * 0.08; sy *= 1 - Math.sin(u * Math.PI) * 0.07;
        flap = Math.sin(t * 22) * 0.3; tail = Math.sin(t * 12) * 0.45; hx = -0.1; hz = Math.sin(u * Math.PI) * 0.15;
        if (smile > 0.7 && k > 0.5 && k < 0.85) fire = 0.5;
        if (k > 1.0) react = null;
      } else if (kind === 'eat') {
        hx = 0.12 + Math.max(0, Math.sin(k * 14)) * 0.3; tail = Math.sin(t * 9) * 0.4;
        if (k > 1.3) react = null;
      } else if (kind === 'evolve') {
        const u = Math.min(k / 1.6, 1); extraSpin = P.paint ? Math.sin(u * TAU * 2) * 0.3 : u * TAU * 2; y += Math.sin(u * Math.PI) * 0.5; flap = Math.sin(t * 20) * 0.7;
        bloom.strength = 0.6 + Math.sin(u * Math.PI) * 1.4;
        if (k > 1.6 && k < 2.6) fire = 1;
        if (k > 2.7) { react = null; bloom.strength = stage >= 3 ? 0.75 : 0.55; }
      } else if (kind === 'sad') { hy = Math.sin(k * 10) * 0.25; hx = 0.25; if (k > 0.8) react = null; }
      else if (kind === 'sigh') { hx = 0.3 + Math.sin(Math.min(k / 1.6, 1) * Math.PI) * 0.15; hy = Math.sin(k * 3) * 0.2; if (k > 1.6) react = null; }
      else if (kind === 'spin') {
        // a pirouette: a little jump and a full turn on itself
        const u = Math.min(k / 1.0, 1);
        extraSpin = TAU * ease(u); y += Math.sin(u * Math.PI) * 0.35; flap = Math.sin(t * 20) * 0.5; tail = Math.sin(t * 10) * 0.4;
        if (k > 1.15) react = null;
      }
      else if (kind === 'hop') { y += Math.max(0, Math.sin(Math.min(k / 0.5, 1) * Math.PI)) * 0.2; flap = Math.sin(t * 18) * 0.3; if (k > 0.6) react = null; }
      else if (kind === 'look') { hy += Math.sin(Math.min(k / 1.6, 1) * TAU) * 0.5; if (k > 1.6) react = null; }
      else react = null;
    }
    // natural motion: it stretches going up and squashes coming down, and its wings, tail and head lag a
    // little behind the body (follow-through), so moves feel springy instead of mechanical
    if (P.paint) {
      const vy = (y - (P.py ?? y)) / Math.max(dt, 1e-3), vx = (px - (P.px ?? px)) / Math.max(dt, 1e-3);
      P.py = y; P.px = px;
      P.vy = lerp(P.vy || 0, vy, 0.25); P.vx = lerp(P.vx || 0, vx, 0.2);
      const st = Math.max(-0.09, Math.min(0.09, P.vy * 0.05));
      sy *= 1 + st; sx *= 1 - st * 0.6;
      flap += Math.max(-0.35, Math.min(0.35, -P.vy * 0.12));
      tail += Math.max(-0.4, Math.min(0.4, -P.vx * 0.25));
      roll += Math.max(-0.12, Math.min(0.12, -P.vx * 0.05));
    }
    // pop in when the model appears
    const born = P.mesh ? Math.min((t - P.born) / 0.45, 1) : 0;
    const pop = born < 1 ? 1 - Math.pow(1 - born, 3) * Math.cos(born * 7) : 1;
    if (P.mesh) P.mesh.visible = born > 0;
    sx *= pop; sy *= pop;
    pet.position.x = px;
    if (P.paint) {
      // it turns for real (all the way round, like a paper figure: from behind you see it mirrored);
      // looking at your finger is a small turn of the whole body, never a stretch of the face; a flip is a roll
      pet.rotation.y = shown + extraSpin + P.h.y * 0.35;
      const facing = Math.cos(pet.rotation.y) >= 0 ? 1 : -1;
      // seen from the side, it keeps some volume: the relief grows as it turns away
      if (P.u) { P.u.uFacing.value = facing; P.u.uDepth.value = 0.42 + 0.55 * Math.abs(Math.sin(pet.rotation.y)); }
      // with its 3D model: the painting faces you, the real 3D takes over as soon as it turns away, and back
      if (P.solid && P.u) {
        const away = Math.abs(Math.atan2(Math.sin(pet.rotation.y), Math.cos(pet.rotation.y)));
        // no ghosting: the 3D appears solid underneath, and the painting fades away on top of it
        const b = Math.min(1, Math.max(0, (away - 0.38) / 0.36)), blend = b * b * (3 - 2 * b);
        P.u.uAlpha.value = 1 - blend; P.mesh.visible = blend < 0.995 && P.mesh.visible;
        P.solid.visible = blend > 0.002; P.solid.material.opacity = 1; P.solid.material.transparent = false; P.solid.material.depthWrite = true;
      }
      P.spinner.rotation.set(0, 0, pitch * (react && (react.kind === 'salto' || react.kind === 'play') ? 1 : 0) + roll * 0.6);
    } else { pet.rotation.y = shown + extraSpin; P.spinner.rotation.set(pitch, 0, roll); }
    P.h.x = lerp(P.h.x, hx, 0.12); P.h.y = lerp(P.h.y, hy, 0.12); P.h.z = lerp(P.h.z, hz, 0.08);
    euler.set(P.h.x, P.h.y, P.h.z); P.headM.setFromMatrix4(m4.makeRotationFromEuler(euler));
    if (P.u && P.paint) {
      // blinking now and then; eyes shut while asleep, half-closed when sad
      P.nextBlink -= dt;
      if (P.nextBlink <= 0) { P.blinkT = t; P.nextBlink = 2.5 + Math.random() * 3.5; }
      const bk = P.blinkT != null ? Math.max(0, 1 - Math.abs((t - P.blinkT) / 0.09 - 1)) : 0;
      const lidTarget = asleep ? 1 : Math.max(bk, sad ? 0.3 : 0);
      P.blink = asleep || sad ? lerp(P.blink, lidTarget, 0.12) : lidTarget;
      const uu = P.u;
      uu.uFlap.value = flap * 0.7; uu.uFold.value = fold * 0.6; uu.uTail.value = tail * 0.6;
      uu.uYaw.value = 0; uu.uPitch.value = P.h.x * 0.6; uu.uRoll.value = P.h.z * 0.5 + P.h.y * 0.08; uu.uBlink.value = P.blink;
      P.pose?.();
    }
    if (P.aura) P.aura.material.opacity = 0.38 + Math.sin(t * 1.4) * 0.14;
    if (P.halo) P.halo.rotation.z = t * 0.8;
    // flames from the mouth, in the direction the head points
    fireOn = lerp(fireOn, fire, 0.25);
    if (P.mesh && fire > 0) {
      pet.position.y = y; pet.scale.set(pet.userData.scale * sx, pet.userData.scale * sy, pet.userData.scale * sx);
      pet.updateMatrixWorld(true);
      if (P.paint) {
        paintMouth(P.paint, P.u, mPos); P.mesh.localToWorld(mPos);
        const sd = react?.side || (pet.rotation.y < 0 ? -1 : 1);
        mDir.set(sd * 0.85, 0.12, 0.5).normalize();
      }
      emitFire(Math.max(1, Math.round(dt * 220 * fire)), mPos, mDir, 0.8 + fire * 0.4);
      fireLight.position.copy(mPos).addScaledVector(mDir, 0.4);
    }
    fireLight.intensity = fireOn * 2.5; fireLight.color.set(breathLight[look.paint?.breath] || 0xff8a2a);
    // z's above its head while it sleeps
    zzz.forEach((z, i) => {
      if (!asleep) { z.material.opacity = 0; return; }
      const q = ((t * 0.35 + i / 3) % 1);
      z.position.set(0.35 + q * 0.35 + Math.sin(q * 6) * 0.05, 1.8 + q * 0.8, 0.3);
      z.scale.setScalar(0.14 + q * 0.18); z.material.opacity = Math.sin(q * Math.PI) * 0.8;
    });
    return { y, sx, sy };
  }

  // tests can drive the clock frame by frame (window.__pet.manual) to film the animations
  let manual = null;
  const now = () => (manual ? manual.t : clock.elapsedTime);
  function frame() {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    draw();
  }
  function draw() {
    const dt = manual ? manual.dt : Math.min(clock.getDelta(), 0.05), t = manual ? (manual.t += manual.dt) : clock.elapsedTime, sp = reduce ? 0.4 : 1;
    const base = pet.userData.scale;
    // the turn follows the finger smoothly and keeps its momentum, the same at 60 or 120 images a second.
    // A painted companion turns like a living picture: it leans with your finger (up to about 30°, resisting more
    // and more), then springs back to face you with a little bounce, so you always see its painting, never a cardboard edge
    if (drag == null && P.paint) {
      if (P.held) { spin = softTurn(spin); P.held = false; spinVel = 0; }
      spinVel += (-spin * 70 - spinVel * 9) * dt; spin += spinVel * dt;
    } else if (drag != null && P.paint) P.held = true;
    else if (drag == null) {
      spin += spinVel * dt; spinVel *= Math.exp(-dt * 2.6);
      if (Math.abs(spinVel) < 0.6) { spinVel = 0; const rest = P.paint ? 0 : -0.3; spin = lerp(spin, Math.round((spin - rest) / TAU) * TAU + rest, 1 - Math.exp(-dt * 4)); }
    }
    shown = lerp(shown, P.paint ? softTurn(spin) : spin, 1 - Math.exp(-dt * (drag == null ? (P.paint ? 30 : 14) : 20)));
    pet.rotation.y = shown;
    let y = 0, sx = 1, sy = 1;
    for (let i = 0; i < NS; i++) { const [a, r, h0, v] = spSeed[i]; const hh = (h0 + t * v * 0.25 * sp) % 2.6; spPos.set([Math.cos(a + t * 0.1) * r, hh, Math.sin(a + t * 0.1) * r - 0.2], i * 3); }
    spGeo.attributes.position.needsUpdate = true; spMat.opacity = 0.65 + Math.sin(t * 2) * 0.25;
    ring.material.opacity = 0.18 + Math.sin(t * 1.5) * 0.08;
    if (stage === 0) {
      const w = opts.warms || 0;
      pet.rotation.z = Math.sin(t * 5) * 0.03 * (1 + w) * sp;
      P.cracks.children.forEach((c, i) => { c.visible = i < w; });
      P.glow.material.opacity = 0.35 + w * 0.12 + Math.sin(t * 3) * 0.1;
      if (react) { const k = t - react.t0; pet.rotation.z += Math.sin(k * 40) * 0.12 * Math.max(0, 1 - k); if (k > 1) react = null; }
    } else if (P.model) {
      ({ y, sx, sy } = modelFrame(t, dt, sp));
    } else {
      const breathe = asleep ? Math.sin(t * 1.1) * 0.045 : Math.sin(t * 2.2) * 0.022;
      P.body.scale.y = 1 + breathe; P.belly.scale.y = P.belly.userData.sy * (1 + breathe);
      y = asleep ? -0.05 : Math.sin(t * 1.7 * sp) * 0.03;
      const hx = asleep ? 0.38 : target.y * 0.22, hy = asleep ? 0.15 : target.x * 0.45;
      P.head.rotation.x = lerp(P.head.rotation.x, hx, 0.08); P.head.rotation.y = lerp(P.head.rotation.y, hy, 0.08);
      P.head.rotation.z = lerp(P.head.rotation.z, asleep ? 0.18 : 0, 0.05);
      nextBlink -= dt;
      if (nextBlink <= 0 && !asleep) { blinkT = 0; nextBlink = 2.4 + Math.random() * 3.2; }
      let open = asleep ? 0 : sad ? 0.45 : 1;
      if (blinkT >= 0) { blinkT += dt; const k = blinkT / 0.17; open *= k < 1 ? Math.abs(1 - 2 * k) : 1; if (k >= 1) blinkT = -1; }
      // blinking squashes the eye; sad lowers the lids; asleep the eyes are closed lines
      const lidOpen = asleep ? 1 : sad ? 0.45 : 1;
      for (const lid of P.lids) lid.rotation.x = lerp(-0.05, -1.45, lidOpen);
      for (const e of P.eyeGroups) { e.visible = !asleep; e.scale.y = asleep ? 1 : Math.max(0.08, open / (sad ? 0.45 : 1)); }
      for (const c of P.shut) c.visible = asleep;
      for (const pu of P.pupils) { pu.rotation.y = -Math.PI / 2 + target.x * 0.18; pu.rotation.x = target.y * 0.14; }
      const s = asleep ? 0.2 : smile;
      if (P.mouth) {
        P.mouth.scale.set(1, s >= 0 ? 0.3 + s * 1.1 : -0.3 + s * 0.9, 1);
        P.mouthOpen.visible = !asleep && s > 0.85;
        P.mouth.visible = !P.mouthOpen.visible && !look.beak;
      }
      if (P.screen) {
        const blink = blinkT >= 0, k2 = `${asleep}|${Math.round(s * 4)}|${blink}`;
        if (k2 !== lastFace) { P.screen.draw(s, asleep, blink); lastFace = k2; }
      }
      P.blushM.opacity = asleep ? 0.3 : Math.max(0.15, s * 0.7);
      P.ears.rotation.x = lerp(P.ears.rotation.x, sad && !asleep ? 0.4 : 0, 0.08);
      const wag = asleep ? 0.04 : 0.15 + Math.max(0, smile) * 0.25;
      P.tail.rotation.y = Math.sin(t * (asleep ? 1 : 3 + smile * 2) * sp) * wag;
      const flapping = react && (react.kind === 'play' || react.kind === 'evolve');
      P.wings.children.forEach((w, i) => { const f = flapping ? Math.sin(t * 22) * 0.7 : Math.sin(t * 2.3) * (asleep ? 0.02 : 0.1); w.rotation.y = (i ? -1 : 1) * ((asleep ? -0.5 : 0) + f); });
      if (P.bulb) P.bulb.scale.setScalar(1 + Math.sin(t * 4) * 0.18);
      if (P.core) P.core.material.emissiveIntensity = 1.6 + Math.sin(t * 2.5) * 0.8;
      if (P.halo) P.halo.rotation.z = t * 0.8;
      if (P.runes) { P.runes.rotation.y = t * 0.45; P.runes.position.y = Math.sin(t) * 0.08; }
      if (P.aura) P.aura.material.opacity = 0.38 + Math.sin(t * 1.4) * 0.14;
      if (!asleep && !react) { nextIdle -= dt; if (nextIdle <= 0) { idle = { kind: smile < 0.2 ? 'yawn' : Math.random() < 0.5 ? 'look' : 'hop', t0: t }; nextIdle = 5 + Math.random() * 6; } }
      if (idle) {
        const k = t - idle.t0;
        if (idle.kind === 'hop') y += Math.max(0, Math.sin(Math.min(k / 0.5, 1) * Math.PI)) * 0.16;
        if (idle.kind === 'look') P.head.rotation.y += Math.sin(Math.min(k / 1.6, 1) * TAU) * 0.45;
        if (idle.kind === 'yawn' && P.mouthOpen) { P.mouthOpen.visible = true; P.mouthOpen.scale.set(0.9, 0.6 + Math.sin(Math.min(k / 1.2, 1) * Math.PI) * 1.2, 1); P.mouth.visible = false; }
        if (k > 1.6) { idle = null; P.mouthOpen?.scale.set(1, 1, 1); }
      }
      if (react) {
        const k = t - react.t0;
        if (react.kind === 'eat') { P.head.rotation.x = Math.max(0, Math.sin(k * 14)) * 0.28; if (P.mouthOpen) { P.mouthOpen.visible = Math.sin(k * 14) > 0; P.mouth.visible = !P.mouthOpen.visible && !look.beak; } if (k > 1.3) react = null; }
        else if (react.kind === 'play') { const u = Math.min(k / 0.9, 1); y += Math.sin(u * Math.PI) * 0.55; pet.rotation.y += u * TAU; if (k > 1.1) react = null; }
        else if (react.kind === 'hug') { const u = Math.min(k / 0.8, 1); sx = 1 + Math.sin(u * Math.PI) * 0.08; sy = 1 - Math.sin(u * Math.PI) * 0.07; P.blushM.opacity = 0.85; if (k > 0.9) react = null; }
        else if (react.kind === 'evolve') { const u = Math.min(k / 1.6, 1); pet.rotation.y += u * TAU * 2; y += Math.sin(u * Math.PI) * 0.4; bloom.strength = 0.6 + Math.sin(u * Math.PI) * 1.4; if (k > 1.7) { react = null; bloom.strength = stage >= 3 ? 0.75 : 0.55; } }
        else if (react.kind === 'sad') { P.head.rotation.y = Math.sin(k * 10) * 0.25; if (k > 0.8) react = null; }
        else react = null;
      }
    }
    pet.position.y = y;
    if (!P.model) pet.position.x = 0;
    pet.scale.set(base * sx, base * sy, base * sx);
    shadow.scale.setScalar(1 - y * 0.5); shadow.material.opacity = 0.55 - y * 0.6;
    stepFire(dt);
    if (!P.model) { fireLight.intensity = 0; zzz.forEach(z => { z.material.opacity = 0; }); }
    composer.render();
  }

  function resize() {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h;
    camera.position.z = w / h < 0.9 ? 4.7 / Math.max(0.62, w / h / 0.9) : 4.7; camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  const vis = () => { if (document.hidden) { running = false; cancelAnimationFrame(raf); } else if (!running && !manual) { running = true; clock.getDelta(); frame(); } };
  document.addEventListener('visibilitychange', vis);
  frame();

  return {
    set({ look: l, stage: s, smile: m, asleep: a, sad: sd, warms, habitat: hb }) {
      let rebuild = false;
      if (l && JSON.stringify(l) !== JSON.stringify(look)) { look = l; rebuild = true; }
      if (s != null && s !== stage) { stage = s; rebuild = true; }
      if (hb && hb !== habitat) { habitat = hb; if (!rebuild) setBackground(); }
      if (warms != null) opts.warms = warms;
      if (rebuild) build();
      if (m != null) smile = m;
      if (a != null) asleep = a;
      if (sd != null) sad = sd;
    },
    react(kind) { react = { kind, t0: now() }; idle = null; },
    manual(dt = 1 / 30) { running = false; cancelAnimationFrame(raf); manual = { t: clock.elapsedTime, dt }; },
    step(n = 1) { for (let i = 0; i < n; i++) draw(); },
    turn(v) { spin = v; shown = v; },
    dispose() {
      running = false; cancelAnimationFrame(raf); ro.disconnect();
      document.removeEventListener('visibilitychange', vis);
      canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerdown', onDown); window.removeEventListener('pointerup', onUp);
      disposables.forEach(x => x.dispose?.()); scene.background?.dispose?.(); env.dispose(); pmrem.dispose();
      spGeo.dispose(); spMat.dispose(); fGeo.dispose(); fMat.dispose(); zTex.dispose(); zzz.forEach(z => z.material.dispose()); shadow.geometry.dispose(); shadow.material.dispose(); ring.geometry.dispose(); ring.material.dispose();
      composer.dispose?.(); renderer.dispose();
    },
  };
}
