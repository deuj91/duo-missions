/* Sculpted companions: a real 3D model (GLB made from the card's painting) brought to life without a skeleton.
   The wings, tail and head are found by where they sit in the model (the "rig" numbers in shared/pets.js),
   and the vertex shader bends them: wings flap and fold, the tail wags, the head looks around and nods. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const cache = new Map();

export function loadPetModel(url) {
  if (!cache.has(url)) {
    const p = new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      loader.load(url, gltf => {
        let mesh = null;
        gltf.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
        if (!mesh) { reject(new Error('modèle vide')); return; }
        const geo = mesh.geometry;
        if (!geo.attributes.normal) geo.computeVertexNormals();
        geo.computeBoundingBox();
        const map = mesh.material.map || null;
        if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
        resolve({ geo, map });
      }, undefined, reject);
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url);
}

const n = v => {
  const s = (+v).toFixed(4);
  return s;
};
const v3 = a => `vec3(${n(a[0])},${n(a[1])},${n(a[2])})`;

/* A material that bends the model. The uniforms are driven every frame by pet3d.js. */
export function rigMaterial(map, rig) {
  // the painting carries the colours: a light satin finish, no sheen (it washed the reds out to pink)
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.58, metalness: 0, clearcoat: 0.18, clearcoatRoughness: 0.45 });
  const u = { uFlap: { value: 0 }, uFold: { value: 0 }, uTail: { value: 0 }, uHead: { value: new THREE.Matrix3() } };
  const W = rig.wing, T = rig.tail, H = rig.head;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = `uniform float uFlap; uniform float uFold; uniform float uTail; uniform mat3 uHead;
float sst(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
void petRig(inout vec3 p, inout vec3 nrm) {
  float ax = abs(p.x); float sd = p.x < 0.0 ? -1.0 : 1.0;
  float w = sst(${n(W.x[0])}, ${n(W.x[1])}, ax) * sst(${n(W.z[0])}, ${n(W.z[1])}, p.z) * (1.0 - sst(${n(W.z[2])}, ${n(W.z[3])}, p.z))
          * sst(${n(W.y[0])}, ${n(W.y[1])}, p.y) * (1.0 - sst(${n(W.y[2])}, ${n(W.y[3])}, p.y));
  float tl = max(sst(${n(T.z[0])}, ${n(T.z[1])}, p.z), sst(${n(T.x[0])}, ${n(T.x[1])}, p.x) * sst(${n(T.xz[0])}, ${n(T.xz[1])}, p.z))
           * (1.0 - sst(${n(T.y[0])}, ${n(T.y[1])}, p.y));
  float hd = sst(${n(H.y[0])}, ${n(H.y[1])}, p.y) * (1.0 - w);
  if (hd > 0.0) { vec3 pv = ${v3(H.pivot)}; p = mix(p, uHead * (p - pv) + pv, hd); nrm = mix(nrm, uHead * nrm, hd); }
  if (tl > 0.0) { vec3 pv = ${v3(T.pivot)}; mat3 R = rotY(uTail * tl); p = mix(p, R * (p - pv) + pv, tl); nrm = mix(nrm, R * nrm, tl); }
  if (w > 0.0) { vec3 pv = vec3(sd * ${n(W.hinge[0])}, ${n(W.hinge[1])}, ${n(W.hinge[2])}); mat3 R = rotY(sd * uFold) * rotZ(sd * uFlap);
    p = mix(p, R * (p - pv) + pv, w); nrm = mix(nrm, R * nrm, w); }
}
` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 rigPos = position; petRig(rigPos, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = rigPos;');
  };
  m.customProgramCacheKey = () => `pet-rig:${JSON.stringify(rig)}`;
  return { m, u };
}

/* Where the mouth is (and which way it points) once the head has turned: used to aim the flames. */
export function mouthOf(rig, headMat3, outPos, outDir) {
  const pv = new THREE.Vector3(...rig.head.pivot);
  outPos.fromArray(rig.mouth).sub(pv).applyMatrix3(headMat3).add(pv);
  outDir.set(0, -0.12, 1).applyMatrix3(headMat3).normalize();
}
