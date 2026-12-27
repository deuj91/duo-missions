/* Painted companions: the companion's own illustration (the same picture as its card), brought to life in 3D.
   The painting sits on a finely divided surface lifted by a depth map, so it has real relief when it turns,
   and a small "rig" picture says which pixels are wings (red), tail (green), head (blue) and how deep they are
   (alpha). The vertex shader bends those parts (wings flap and fold, tail wags, head turns and nods) and the
   fragment shader draws its eyelids for blinking and sleeping. */
import * as THREE from 'three';

const texCache = new Map();
function tex(url, srgb) {
  if (!texCache.has(url)) {
    texCache.set(url, new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(url, t => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
        resolve(t);
      }, undefined, e => { texCache.delete(url); reject(e); });
    }));
  }
  return texCache.get(url);
}

export function loadPaint(paint) {
  return Promise.all([tex(paint.url, true), tex(paint.rig, false)]);
}

export const PAINT_H = 2.05; // height of the companion in the scene

/* plane-space position of a point given in picture coordinates (0..1, y going down) */
export function paintPoint(paint, p, out = new THREE.Vector2()) {
  const w = PAINT_H * paint.aspect;
  return out.set((p[0] - 0.5) * w, (1 - p[1]) * PAINT_H);
}

export function paintMesh(paint, map, rigTex) {
  const w = PAINT_H * paint.aspect;
  const geo = new THREE.PlaneGeometry(w, PAINT_H, 180, Math.round(180 / paint.aspect));
  geo.translate(0, PAINT_H / 2, 0);
  const v2 = p => paintPoint(paint, p);
  const eyes = paint.eyes.map(e => new THREE.Vector4(e[0], 1 - e[1], e[2] * 1.06, e[3] * 1.06));
  while (eyes.length < 2) eyes.push(new THREE.Vector4(-9, -9, 0.01, 0.01));
  const u = {
    uMap: { value: map }, uRig: { value: rigTex },
    uFlap: { value: 0 }, uFold: { value: 0 }, uTail: { value: 0 },
    uYaw: { value: 0 }, uPitch: { value: 0 }, uRoll: { value: 0 }, uBlink: { value: 0 }, uDepth: { value: 0.42 }, uFacing: { value: 1 }, uAlpha: { value: 1 },
    uHL: { value: v2(paint.hingeL) }, uHR: { value: v2(paint.hingeR) }, uTH: { value: v2(paint.tail) }, uNeck: { value: v2(paint.neck) },
    uMid: { value: (((paint.hingeL[0] + paint.hingeR[0]) / 2) - 0.5) * w }, uH: { value: PAINT_H },
    uEyes: { value: eyes }, uLid: { value: new THREE.Color(paint.lid) }, uLash: { value: new THREE.Color(paint.lash) },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, side: THREE.DoubleSide,
    vertexShader: `
uniform sampler2D uRig; uniform float uFlap, uFold, uTail, uYaw, uPitch, uRoll, uDepth, uMid, uH, uFacing;
uniform vec2 uHL, uHR, uTH, uNeck;
varying vec2 vUv; varying float vShade;
vec2 rot(vec2 p, vec2 c, float a) { p -= c; float s = sin(a), k = cos(a); return vec2(k * p.x - s * p.y, s * p.x + k * p.y) + c; }
void main() {
  vUv = uv;
  vec4 r = texture2D(uRig, uv);
  vec3 p = position;
  // wings: fold towards the shoulder, foreshorten as they beat, and swing up and down around the shoulder
  float sd = p.x < uMid ? -1.0 : 1.0; vec2 h = sd < 0.0 ? uHL : uHR;
  vec2 q = p.xy; q.x = h.x + (q.x - h.x) * (1.0 - 0.1 * abs(sin(uFlap * 1.4)) - 0.15 * uFold);
  q = rot(q, h, sd * uFlap);
  p.xy = mix(p.xy, q, r.r);
  // tail: swings around where it leaves the body, more at the tip
  p.xy = rot(p.xy, uTH, uTail * r.g);
  // head: tilts, and looks where it's told (a small shift in the picture plane plus a lean in depth)
  vec2 hq = rot(p.xy, uNeck, uRoll) + vec2(0.0, -uPitch * 0.02) * uH;
  p.xy = mix(p.xy, hq, r.b);
  // the relief always bulges towards the viewer, also when it has turned its back
  p.z = ((r.a - 0.45) * uDepth + r.b * uPitch * -0.06) * uFacing;
  vShade = 1.0 + (r.a - 0.6) * 0.18;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `
uniform sampler2D uMap; uniform vec4 uEyes[2]; uniform float uBlink, uAlpha; uniform vec3 uLid, uLash;
varying vec2 vUv; varying float vShade;
void main() {
  vec4 c = texture2D(uMap, vUv);
  if (c.a < 0.03) discard;
  vec3 col = c.rgb * vShade;
  // eyelids: come down from the top of each eye; closed, they make a happy curved line
  for (int i = 0; i < 2; i++) {
    vec4 e = uEyes[i];
    vec2 d = (vUv - e.xy) / e.zw;
    if (dot(d, d) < 1.0 && uBlink > 0.01) {
      float t = -d.y;                                   // -1 top of the eye .. 1 bottom (picture y goes up in uv)
      float rr = length(d);
      // the lid comes down and covers the whole eye; once shut, its lashes draw a sleepy smiling curve
      float edge = -1.0 + 2.5 * uBlink;
      float lid = smoothstep(edge + 0.06, edge - 0.06, t) * (1.0 - smoothstep(0.88, 1.0, rr));
      float g = clamp((t + 1.0) / 2.0, 0.0, 1.0);
      vec3 lidCol = uLid * mix(1.06, 0.84, g) * mix(1.0, 0.86, smoothstep(0.55, 1.0, rr));
      col = mix(col, lidCol, lid);
      float shut = smoothstep(0.65, 1.0, uBlink);
      float lashAt = mix(edge, 0.05 + 0.45 * (1.0 - d.x * d.x), shut);
      float lash = (1.0 - smoothstep(0.05, 0.16, abs(t - lashAt))) * smoothstep(0.05, 0.35, uBlink) * (1.0 - smoothstep(0.7, 0.95, abs(d.x)));
      col = mix(col, uLash, lash);
    }
  }
  gl_FragColor = vec4(col, c.a * uAlpha);
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.renderOrder = 2;
  return { mesh, u, m, geo };
}

/* Where the mouth is once the head has moved (plane space), to aim the flames. */
export function paintMouth(paint, u, out = new THREE.Vector3()) {
  const mo = paintPoint(paint, paint.mouth), nk = paintPoint(paint, paint.neck);
  const a = u.uRoll.value, s = Math.sin(a), k = Math.cos(a);
  const x = mo.x - nk.x, y = mo.y - nk.y;
  return out.set(k * x - s * y + nk.x , s * x + k * y + nk.y - u.uPitch.value * 0.02 * PAINT_H, 0.12);
}

/* The sculpted 3D model made from the same painting: shown while the companion is turned away. */
const glbCache = new Map();
export function loadPaintModel(url) {
  if (!glbCache.has(url)) {
    const p = Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')])
      .then(([{ GLTFLoader }, { MeshoptDecoder }]) => new Promise((resolve, reject) => {
        const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
        l.load(url, g => {
          let mesh = null; g.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
          if (!mesh) { reject(new Error('modèle vide')); return; }
          const geo = mesh.geometry; if (!geo.attributes.normal) geo.computeVertexNormals(); geo.computeBoundingBox();
          const map = mesh.material.map || null; if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
          resolve({ geo, map });
        }, undefined, reject);
      }));
    p.catch(() => glbCache.delete(url));
    glbCache.set(url, p);
  }
  return glbCache.get(url);
}

/* fits the 3D model on the painting: same height (the painted creature's), feet on the ground, centred */
export function paintModelMesh(paint, geo, map) {
  // lit softly, with a little of its own colour glowing so it is as bright as the painting next to it
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0, emissiveMap: map, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.42, transparent: true, opacity: 0 });
  const mesh = new THREE.Mesh(geo, m);
  const bb = geo.boundingBox, size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  const k = (PAINT_H * (paint.fill || 0.97)) / size.y;
  mesh.scale.setScalar(k);
  mesh.position.set(-c.x * k, -1.0 - bb.min.y * k, -c.z * k);
  mesh.renderOrder = 3;
  return { mesh, m };
}
