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
  // fading into the 3D model: a fine dissolve (each pixel is either the painting or the model), never a see-through ghost
  if (uAlpha < 0.999) { float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (n > uAlpha) discard; }
  gl_FragColor = vec4(col, c.a);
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
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.7, metalness: 0, emissiveMap: map, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.32, transparent: false, opacity: 1 });
  // the scanned colours come out paler than the painting: give them back the painting's richness (saturation, contrast)
  m.onBeforeCompile = sh => {
    const grade = 'vec3 gradeC(vec3 c){ float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, 1.28); return clamp((c - 0.5) * 1.08 + 0.5, 0.0, 1.0); }\n';
    sh.fragmentShader = grade + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = gradeC(diffuseColor.rgb);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = gradeC(totalEmissiveRadiance / 0.32) * 0.32;');
  };
  const mesh = new THREE.Mesh(geo, m);
  const bb = geo.boundingBox, size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  const k = (PAINT_H * (paint.fill || 0.97)) / size.y;
  mesh.scale.setScalar(k);
  mesh.position.set(-c.x * k, -1.0 - bb.min.y * k, -c.z * k);
  mesh.renderOrder = 3;
  return { mesh, m };
}

/* ── Pieces (the professional way: like Live2D / Spine rigs) ──────────────────────────────────────────
   Each piece (body, head, wings, tail) is its own picture on its own surface, turning around its joint.
   Nothing is ever stretched: the drawing stays exactly as painted, and the body was repainted under the
   pieces so a moving wing or head never uncovers a hole. */
const PIECES = ['body', 'tail', 'wingL', 'wingR', 'head'];
export function loadPieces(paint) {
  return Promise.all([tex(paint.rig, false), ...PIECES.map(k => (paint.pieces[k] ? tex(paint.url.replace('-paint.webp', `-${k}.webp`), true) : Promise.resolve(null)))]);
}
export function paintPieces(paint, rigTex, maps) {
  const w = PAINT_H * paint.aspect, H = PAINT_H;
  const at = (x, y) => new THREE.Vector2((x - 0.5) * w, (1 - y) * H);
  const shared = {
    uRig: { value: rigTex }, uDepth: { value: 0.42 }, uFacing: { value: 1 }, uAlpha: { value: 1 }, uBlink: { value: 0 },
    uLid: { value: new THREE.Color(paint.lid) }, uLash: { value: new THREE.Color(paint.lash) },
  };
  const eyes = paint.eyes.map(e => new THREE.Vector4(e[0], 1 - e[1], e[2] * 1.06, e[3] * 1.06));
  while (eyes.length < 2) eyes.push(new THREE.Vector4(-9, -9, 0.01, 0.01));
  const group = new THREE.Group();
  const joints = {}, mats = [], geos = [];
  const pivots = { wingL: paint.hingeL, wingR: paint.hingeR, tail: paint.tail, head: paint.neck };
  const zs = { body: 0, tail: -0.004, wingL: -0.008, wingR: -0.008, head: 0.012 };
  PIECES.forEach((k, i) => {
    const r = paint.pieces[k]; const map = maps[i];
    if (!r || !map) return;
    const [x0, y0, x1, y1] = r;
    const pw = (x1 - x0) * w, ph = (y1 - y0) * H;
    const geo = new THREE.PlaneGeometry(pw, ph, Math.max(8, Math.round(140 * (x1 - x0))), Math.max(8, Math.round(140 * (y1 - y0))));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...shared, uMap: { value: map }, uRect: { value: new THREE.Vector4(x0, 1 - y1, x1 - x0, y1 - y0) }, uEyes: { value: eyes }, uIsHead: { value: k === 'head' ? 1 : 0 } },
      transparent: true, side: THREE.DoubleSide, depthWrite: false, depthTest: false,
      vertexShader: `
uniform sampler2D uRig; uniform vec4 uRect; uniform float uDepth, uFacing;
varying vec2 vUv; varying vec2 vPic;
void main() {
  vUv = uv; vPic = uRect.xy + uv * uRect.zw;            // where this point is on the whole painting
  float d = texture2D(uRig, vPic).a;                     // its relief
  vec3 p = position; p.z = (d - 0.45) * uDepth * uFacing;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: `
uniform sampler2D uMap; uniform vec4 uEyes[2]; uniform float uBlink, uAlpha, uIsHead; uniform vec3 uLid, uLash;
varying vec2 vUv; varying vec2 vPic;
void main() {
  vec4 c = texture2D(uMap, vUv);
  if (c.a < 0.02) discard;
  vec3 col = c.rgb;
  if (uIsHead > 0.5 && uBlink > 0.01) {
    for (int i = 0; i < 2; i++) {
      vec4 e = uEyes[i]; vec2 d = (vPic - e.xy) / e.zw;
      if (dot(d, d) < 1.0) {
        float t = -d.y, rr = length(d), edge = -1.0 + 2.5 * uBlink;
        float lid = smoothstep(edge + 0.06, edge - 0.06, t) * (1.0 - smoothstep(0.88, 1.0, rr));
        vec3 lidCol = uLid * mix(1.06, 0.84, clamp((t + 1.0) / 2.0, 0.0, 1.0)) * mix(1.0, 0.86, smoothstep(0.55, 1.0, rr));
        col = mix(col, lidCol, lid);
        float shut = smoothstep(0.65, 1.0, uBlink);
        float lashAt = mix(edge, 0.05 + 0.45 * (1.0 - d.x * d.x), shut);
        float lash = (1.0 - smoothstep(0.05, 0.16, abs(t - lashAt))) * smoothstep(0.05, 0.35, uBlink) * (1.0 - smoothstep(0.7, 0.95, abs(d.x)));
        col = mix(col, uLash, lash);
      }
    }
  }
  // fading into the 3D model: a fine dissolve (each pixel is either the painting or the model), never a see-through ghost
  if (uAlpha < 0.999) { float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (n > uAlpha) discard; }
  gl_FragColor = vec4(col, c.a);
  #include <colorspace_fragment>
}`,
    });
    const mesh = new THREE.Mesh(geo, m);
    const pv = pivots[k] ? at(pivots[k][0], pivots[k][1]) : new THREE.Vector2(0, 0);
    const joint = new THREE.Group(); joint.position.set(pv.x, pv.y, zs[k]);
    const c = at((x0 + x1) / 2, (y0 + y1) / 2);
    mesh.position.set(c.x - pv.x, c.y - pv.y, 0);
    mesh.renderOrder = 10 + i;   // drawn after (over) the 3D model while it fades
    joint.add(mesh); group.add(joint);
    joints[k] = joint; mats.push(m); geos.push(geo);
  });
  // the pose, read from the same values the single-picture version used
  const u = { ...shared, uFlap: { value: 0 }, uFold: { value: 0 }, uTail: { value: 0 }, uYaw: { value: 0 }, uPitch: { value: 0 }, uRoll: { value: 0 } };
  function pose() {
    const f = u.uFlap.value, fold = u.uFold.value;
    for (const [k, sd] of [['wingL', -1], ['wingR', 1]]) {
      const j = joints[k]; if (!j) continue;
      j.rotation.z = sd * f;
      j.scale.x = 1 - 0.18 * Math.abs(Math.sin(f * 1.4)) - 0.22 * fold;   // a wing beating seen a little edge-on
    }
    if (joints.tail) joints.tail.rotation.z = u.uTail.value * 0.8;
    if (joints.head) { joints.head.rotation.z = u.uRoll.value; joints.head.position.y = at(0, paint.neck[1]).y - u.uPitch.value * 0.03 * H; }
  }
  return { group, u, mats, geos, pose, joints };
}
