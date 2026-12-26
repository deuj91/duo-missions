/* The companion in 3D (three.js): a little creature built from soft shapes, in a toy-like cel shading. It breathes,
   blinks, looks at your finger, wags its tail, smiles or sulks with its mood, falls asleep when tired, and reacts to
   what you do (eats, jumps, purrs). Its parts and colours come from shared/pets.js; it grows with its stage. */
import * as THREE from 'three';

const TAU = Math.PI * 2;
function toonRamp() {
  const t = new THREE.DataTexture(new Uint8Array([70, 150, 215, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}
function radialTexture(inner = 'rgba(0,0,0,.55)', outer = 'rgba(0,0,0,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createPet(canvas, opts) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 1.5, 4.9); camera.lookAt(0, 0.98, 0);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x334466, 1.15); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(2.2, 4, 3.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.1); rim.position.set(-2.5, 2.2, -3); scene.add(rim);
  const ramp = toonRamp();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.001; scene.add(shadow);
  const auraTex = radialTexture('rgba(255,255,255,.9)', 'rgba(255,255,255,0)');

  let look = opts.look, stage = opts.stage, pet = null, parts = {};
  let smile = opts.smile ?? 0.6, asleep = !!opts.asleep, sad = false;
  const toDispose = [];
  const mat = (color, extra = {}) => {
    const { plain, ...o } = extra;
    const m = look.metal && !plain ? new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.42, ...o })
      : look.crystal && !plain ? new THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.1, flatShading: true, emissive: new THREE.Color(color).multiplyScalar(0.25), ...o })
        : new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...o });
    toDispose.push(m); return m;
  };
  const geo = g => { toDispose.push(g); return g; };
  const sphere = (r, color, x = 0, y = 0, z = 0, s = [1, 1, 1], m = null) => {
    const me = new THREE.Mesh(geo(new THREE.SphereGeometry(r, 32, 24)), m || mat(color));
    me.position.set(x, y, z); me.scale.set(...s); return me;
  };
  const cone = (r, h, color, m = null) => new THREE.Mesh(geo(new THREE.ConeGeometry(r, h, 24)), m || mat(color));

  function buildEgg() {
    const g = new THREE.Group();
    const egg = sphere(0.55, look.belly, 0, 0.72, 0, [0.95, 1.25, 0.95]);
    g.add(egg);
    const spotM = mat(look.body);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU, y = 0.45 + (i % 3) * 0.28;
      const sp = sphere(0.09 + (i % 2) * 0.04, look.body, Math.cos(a) * 0.5, y, Math.sin(a) * 0.5, [1, 1, 0.35], spotM);
      sp.lookAt(0, y, 0); g.add(sp);
    }
    parts = { egg: g };
    return g;
  }

  function buildCreature() {
    const L = look, g = new THREE.Group();
    const bodyM = mat(L.body), bellyM = mat(L.belly), accM = mat(L.accent);
    const bodyGeo = L.crystal ? geo(new THREE.IcosahedronGeometry(0.62, 1)) : geo(new THREE.SphereGeometry(0.62, 40, 30));
    const body = new THREE.Mesh(bodyGeo, bodyM); body.position.set(0, 0.64, 0); body.scale.set(1, 0.92, 1.02); g.add(body);
    const belly = sphere(0.5, L.belly, 0, 0.58, 0.28, [0.88, 0.86, 0.62], bellyM); g.add(belly);
    // legs
    const legs = new THREE.Group();
    const biped = !!L.beak;
    const legPos = biped ? [[-0.2, 0.12, 0.1], [0.2, 0.12, 0.1]] : [[-0.32, 0.14, 0.26], [0.32, 0.14, 0.26], [-0.3, 0.14, -0.26], [0.3, 0.14, -0.26]];
    for (const [x, y, z] of legPos) {
      const leg = new THREE.Mesh(geo(new THREE.CapsuleGeometry(biped ? 0.06 : 0.12, biped ? 0.16 : 0.12, 6, 14)), biped ? mat('#ffb83d') : bodyM);
      leg.position.set(x, y, z); legs.add(leg);
    }
    g.add(legs);
    // head
    const head = new THREE.Group(); head.position.set(0, 1.3, 0.1); g.add(head);
    const skull = L.crystal ? new THREE.Mesh(geo(new THREE.IcosahedronGeometry(0.48, 1)), bodyM) : sphere(0.5, L.body, 0, 0, 0, [1.06, 0.95, 1], bodyM);
    head.add(skull);
    let mouthZ = 0.47, mouthY = -0.19;
    if (L.snout) {
      head.add(sphere(0.25, L.belly, 0, -0.13, 0.4, [1.05, 0.74, 0.95], bellyM));
      const nm = mat('#2a1a14');
      head.add(sphere(0.025, '#000', -0.07, -0.08, 0.64, [1, 1, 1], nm), sphere(0.025, '#000', 0.07, -0.08, 0.64, [1, 1, 1], nm));
      mouthZ = 0.6; mouthY = -0.2;
    }
    if (L.beak) {
      const bk = cone(0.11, 0.26, '#ffb83d'); bk.rotation.x = Math.PI / 2; bk.position.set(0, -0.08, 0.56); head.add(bk);
    }
    // eyes (white, iris, light) — screen eyes for the robot
    const eyes = new THREE.Group(); head.add(eyes);
    const eyeL = new THREE.Group(), eyeR = new THREE.Group();
    for (const [e, x] of [[eyeL, -0.19], [eyeR, 0.19]]) {
      e.position.set(x, 0.07, 0.4);
      if (L.screen) {
        const scr = new THREE.Mesh(geo(new THREE.CircleGeometry(0.1, 24)), new THREE.MeshBasicMaterial({ color: L.eye }));
        toDispose.push(scr.material); scr.position.z = 0.06; e.add(scr);
      } else {
        e.add(sphere(0.13, '#ffffff', 0, 0, 0, [1, 1.08, 0.62], mat('#ffffff', { plain: true })));
        e.add(sphere(0.088, L.eye, 0, -0.005, 0.06, [1, 1.08, 0.6], new THREE.MeshBasicMaterial({ color: L.eye })));
        e.add(sphere(0.06, '#0a0a12', 0, -0.005, 0.085, [1, 1.08, 0.5], new THREE.MeshBasicMaterial({ color: 0x0a0a12 })));
        e.add(sphere(0.028, '#fff', 0.035, 0.045, 0.12, [1, 1, 1], new THREE.MeshBasicMaterial({ color: 0xffffff })));
      }
      eyes.add(e);
    }
    if (L.screen) head.add(sphere(0.34, '#151a26', 0, 0.04, 0.24, [1.1, 0.62, 0.55], mat('#151a26', { plain: true })));
    // closed eyes (asleep): two little arcs
    const shut = new THREE.Group(); shut.visible = false; head.add(shut);
    for (const x of [-0.19, 0.19]) {
      const arc = new THREE.Mesh(geo(new THREE.TorusGeometry(0.075, 0.016, 8, 20, Math.PI)), mat('#1a1020', { plain: true }));
      arc.position.set(x, 0.05, 0.47); arc.rotation.z = Math.PI; shut.add(arc);
    }
    // mouth: an arc that smiles or sulks
    const mouth = new THREE.Mesh(geo(new THREE.TorusGeometry(0.085, 0.02, 8, 24, Math.PI)), mat('#3a1022', { plain: true }));
    mouth.position.set(0, mouthY, mouthZ); mouth.visible = !L.beak; head.add(mouth);
    // cheeks
    const cheekM = new THREE.MeshBasicMaterial({ color: 0xff7aa8, transparent: true, opacity: 0.5 }); toDispose.push(cheekM);
    const cheeks = [sphere(0.075, '#f9a', -0.32, -0.08, 0.34, [1, 0.55, 0.3], cheekM), sphere(0.075, '#f9a', 0.32, -0.08, 0.34, [1, 0.55, 0.3], cheekM)];
    head.add(...cheeks);
    // ears
    const ears = new THREE.Group(); head.add(ears);
    if (L.ears === 'cat' || L.ears === 'fox') {
      const big = L.ears === 'fox';
      for (const s of [-1, 1]) {
        const ear = new THREE.Group();
        const outer = cone(big ? 0.17 : 0.13, big ? 0.44 : 0.3, L.body, bodyM); ear.add(outer);
        const inner = cone(big ? 0.1 : 0.08, big ? 0.3 : 0.2, L.accent, mat(L.ears === 'fox' ? L.accent : '#ff9ec4')); inner.position.set(0, -0.03, 0.05); ear.add(inner);
        ear.position.set(s * (big ? 0.27 : 0.28), big ? 0.42 : 0.38, -0.02); ear.rotation.z = -s * (big ? 0.45 : 0.35); ears.add(ear);
      }
    } else if (L.ears === 'tuft') {
      for (const s of [-1, 1]) { const t = cone(0.08, 0.26, L.body, bodyM); t.position.set(s * 0.3, 0.42, 0); t.rotation.z = -s * 0.55; ears.add(t); }
    } else if (L.ears === 'bolt') {
      for (const s of [-1, 1]) { const b = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 16)), accM); b.rotation.z = Math.PI / 2; b.position.set(s * 0.52, 0, 0); ears.add(b); }
    }
    // horns
    const horns = new THREE.Group(); head.add(horns);
    const hornM = mat(L.horns === 'unicorn' ? '#ffd36b' : L.horns === 'crystal' ? L.accent : '#fff3d6', L.horns === 'crystal' ? { emissive: new THREE.Color(L.glow).multiplyScalar(0.5) } : {});
    if (L.horns === 'dragon') {
      for (const s of [-1, 1]) { const h = cone(0.065, 0.34, '#fff3d6', hornM); h.position.set(s * 0.18, 0.42, -0.08); h.rotation.set(-0.55, 0, -s * 0.18); horns.add(h); }
    } else if (L.horns === 'crystal') {
      for (const [x, y, z, sc] of [[-0.16, 0.42, -0.05, 0.12], [0.16, 0.42, -0.05, 0.12], [0, 0.5, -0.12, 0.15]]) { const c = new THREE.Mesh(geo(new THREE.OctahedronGeometry(sc)), hornM); c.position.set(x, y, z); c.scale.set(0.7, 1.6, 0.7); horns.add(c); }
    } else if (L.horns === 'unicorn') {
      const h = cone(0.06, 0.52, '#ffd36b', hornM); h.position.set(0, 0.55, 0.16); h.rotation.x = 0.35; horns.add(h);
    } else if (L.horns === 'antenna') {
      const st = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 8)), mat('#8a8f9e')); st.position.set(0, 0.6, 0); horns.add(st);
      const bulb = sphere(0.065, L.glow, 0, 0.78, 0, [1, 1, 1], new THREE.MeshBasicMaterial({ color: L.glow })); horns.add(bulb); parts.bulb = bulb;
    }
    if (L.crest) for (let i = -1; i <= 1; i++) { const c = cone(0.06, 0.3, L.accent, accM); c.position.set(i * 0.1, 0.5, -0.05 - Math.abs(i) * 0.04); c.rotation.set(-0.4, 0, -i * 0.35); head.add(c); }
    if (L.gills) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const c = cone(0.05, 0.26, L.accent, accM); c.position.set(s * (0.45 + i * 0.02), 0.12 - i * 0.12, -0.05); c.rotation.z = -s * (1.1 + i * 0.25); head.add(c); }
    if (L.mane) { const cols = ['#ffb8e8', '#b8e2ff', '#e8c8ff', '#fff0b8', '#c8ffe8']; cols.forEach((c, i) => head.add(sphere(0.13, c, 0, 0.36 - i * 0.12, -0.38 - i * 0.04, [1, 0.9, 0.9]))); }
    // wings
    const wings = new THREE.Group(); wings.position.set(0, 0.98, -0.3); g.add(wings);
    if (L.wings !== 'none') {
      const shape = new THREE.Shape();
      if (L.wings === 'bat') {
        shape.moveTo(0, 0); shape.lineTo(0.9, 0.55); shape.quadraticCurveTo(0.8, 0.2, 0.95, 0.05);
        shape.quadraticCurveTo(0.7, 0.02, 0.72, -0.18); shape.quadraticCurveTo(0.48, -0.1, 0.45, -0.3); shape.quadraticCurveTo(0.25, -0.12, 0, -0.1);
      } else {
        shape.moveTo(0, 0); shape.quadraticCurveTo(0.5, 0.55, 1.0, 0.35); shape.quadraticCurveTo(0.85, 0.2, 0.95, 0.05);
        shape.quadraticCurveTo(0.75, 0.0, 0.8, -0.15); shape.quadraticCurveTo(0.5, -0.12, 0.5, -0.28); shape.quadraticCurveTo(0.2, -0.2, 0, -0.1);
      }
      const wgeo = geo(new THREE.ShapeGeometry(shape, 20));
      const wm = mat(L.wings === 'bat' ? L.accent : L.body, { side: THREE.DoubleSide });
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group(); pivot.position.x = s * 0.18;
        const w = new THREE.Mesh(wgeo, wm); w.scale.set(s, 1, 1); w.rotation.y = s * 0.35; pivot.add(w);
        if (L.wings === 'feather') { const tip = new THREE.Mesh(wgeo, mat(L.accent, { side: THREE.DoubleSide })); tip.scale.set(s * 0.6, 0.6, 1); tip.position.set(s * 0.42, -0.05, 0.01); tip.rotation.y = s * 0.35; pivot.add(tip); }
        wings.add(pivot);
      }
    }
    // tail
    const tail = new THREE.Group(); tail.position.set(0, 0.5, -0.5); g.add(tail);
    if (L.tail === 'dragon' || L.tail === 'cat') {
      const n = L.tail === 'cat' ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const t = i / n, r = (L.tail === 'cat' ? 0.07 : 0.17) * (1 - t * 0.65);
        const seg = sphere(r, L.body, 0, L.tail === 'cat' ? t * t * 0.9 : t * 0.35, -t * (L.tail === 'cat' ? 0.55 : 0.75), [1, 1, 1], bodyM); tail.add(seg);
        if (L.spikes && i % 2 === 0) { const sp = cone(0.05 * (1 - t * 0.5), 0.14, L.accent, accM); sp.position.set(0, t * 0.35 + r * 0.9, -t * 0.75); tail.add(sp); }
      }
      if (L.tail === 'dragon') { const tip = cone(0.1, 0.2, L.accent, accM); tip.position.set(0, 0.38, -0.82); tip.rotation.x = -1.2; tail.add(tip); }
      if (L.stripes) tail.children.forEach((c, i) => { if (i % 2) c.material = mat(L.accent, { emissive: new THREE.Color(L.accent).multiplyScalar(0.8) }); });
    } else if (L.tail === 'fox3') {
      // three big fluffy tails fanned up behind, their tips glowing: seen over the shoulders
      for (const a of [-1.05, 0, 1.05]) {
        const arm = new THREE.Group(); arm.rotation.order = 'ZXY'; arm.rotation.set(1.05, 0, a * 0.85); tail.add(arm);
        arm.add(sphere(0.26, L.body, 0, 0, -0.5, [0.95, 0.95, 2.4], bodyM));
        arm.add(sphere(0.18, L.accent, 0, 0, -1.05, [1, 1, 1.25], mat(L.accent, { emissive: new THREE.Color(L.glow).multiplyScalar(0.35) })));
      }
    } else if (L.tail === 'feather') {
      for (const a of [-0.35, 0, 0.35]) { const t = sphere(0.12, L.accent, Math.sin(a) * 0.3, 0.2, -0.5, [0.8, 0.5, 3.2], accM); t.rotation.set(0.55, a, 0); tail.add(t); }
    } else if (L.tail === 'axolotl') {
      tail.add(sphere(0.3, L.body, 0, 0.05, -0.32, [0.35, 0.8, 1.6], bodyM));
    } else if (L.tail === 'mane') {
      ['#ffb8e8', '#b8e2ff', '#e8c8ff', '#fff0b8'].forEach((c, i) => tail.add(sphere(0.12, c, 0, 0.1 + i * 0.03, -0.22 - i * 0.14, [1, 1, 1.2])));
    }
    if (L.spikes) for (let i = 0; i < 3; i++) { const sp = cone(0.06, 0.16, L.accent, accM); sp.position.set(0, 1.18 - i * 0.18, -0.36 - i * 0.08); sp.rotation.x = -0.4 - i * 0.3; g.add(sp); }
    if (L.crystal) for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(geo(new THREE.OctahedronGeometry(0.12)), hornM); c.position.set((i - 1.5) * 0.18, 1.0 - Math.abs(i - 1.5) * 0.1, -0.45); c.scale.set(0.7, 1.7, 0.7); c.rotation.z = (i - 1.5) * 0.3; g.add(c); }
    if (L.stripes) for (const y of [0.45, 0.68, 0.9]) { const r = new THREE.Mesh(geo(new THREE.TorusGeometry(0.5 + (y - 0.68) * -0.3, 0.018, 8, 40)), mat(L.accent, { emissive: new THREE.Color(L.accent) })); r.position.y = y; r.rotation.x = Math.PI / 2; r.scale.set(1.02, 1.02, 1); g.add(r); }
    // the great stages: an aura, then a halo and orbiting sparks
    let aura = null, halo = null, sparks = null;
    if (stage >= 3) {
      aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: auraTex, color: L.glow, transparent: true, opacity: 0.55, depthWrite: false })); toDispose.push(aura.material);
      aura.scale.set(3.2, 3.2, 1); aura.position.set(0, 0.95, -0.6); scene.add(aura);
    }
    if (stage >= 4) {
      halo = new THREE.Mesh(geo(new THREE.TorusGeometry(0.28, 0.025, 10, 40)), new THREE.MeshBasicMaterial({ color: 0xffe08a })); toDispose.push(halo.material);
      halo.position.set(0, 1.98, 0.05); halo.rotation.x = Math.PI / 2.4; g.add(halo);
      const pts = new Float32Array(36 * 3); for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; pts.set([Math.cos(a) * 1.1, 0.4 + Math.sin(a * 3) * 0.25, Math.sin(a) * 1.1], i * 3); }
      const pg = geo(new THREE.BufferGeometry()); pg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      sparks = new THREE.Points(pg, new THREE.PointsMaterial({ color: L.glow, size: 0.07, transparent: true, opacity: 0.9, depthWrite: false })); toDispose.push(sparks.material); g.add(sparks);
    }
    parts = { body, belly, head, eyes, eyeL, eyeR, shut, mouth, cheeks, cheekM, ears, wings, tail, legs, aura, halo, sparks, bulb: parts.bulb };
    return g;
  }

  function build() {
    if (pet) { scene.remove(pet); if (parts.aura) scene.remove(parts.aura); }
    toDispose.splice(0).forEach(x => x.dispose?.());
    parts = {};
    pet = stage === 0 ? buildEgg() : buildCreature();
    const sc = [0.85, 0.78, 0.9, 1.0, 1.08][stage] || 1;
    pet.userData.scale = sc; pet.scale.setScalar(sc);
    scene.add(pet);
    rim.color.set(look.glow || '#ffffff');
    hemi.groundColor.set(look.accent || '#334466');
  }
  build();

  // pointer: the creature looks at the finger; a drag turns it
  let target = { x: 0, y: 0 }, spin = 0, spinV = 0, drag = null;
  const onMove = e => {
    const r = canvas.getBoundingClientRect();
    target = { x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 };
    if (drag != null) { spinV = (e.clientX - drag) * 0.012; spin += spinV; drag = e.clientX; }
  };
  const onDown = e => { drag = e.clientX; };
  const onUp = () => { drag = null; };
  canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp);

  // reactions
  let react = null; // { kind, t0 }
  let nextBlink = 2, blinkT = -1, nextIdle = 6, idle = null;
  const clock = new THREE.Clock();
  let raf = 0, running = true;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function frame() {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    const P = parts, base = pet.userData.scale;
    const speed = reduce ? 0.4 : 1;
    // turning back slowly to a 3/4 view when the finger lets go
    if (drag == null) { spin += (-0.28 - spin) * 0.03; }
    pet.rotation.y = spin + (stage === 0 ? Math.sin(t * 2) * 0.05 : 0);
    let y = 0, sx = 1, sy = 1;
    if (stage === 0) {
      // the egg wobbles, more and more as it is warmed
      pet.rotation.z = Math.sin(t * 6) * 0.03 * (1 + (opts.warms || 0)) * speed;
      if (react) { const k = (t - react.t0); pet.rotation.z += Math.sin(k * 40) * 0.12 * Math.max(0, 1 - k); if (k > 1) react = null; }
    } else {
      const breathe = asleep ? Math.sin(t * 1.1) * 0.05 : Math.sin(t * 2.2) * 0.025;
      P.body.scale.y = 0.92 * (1 + breathe); P.belly.scale.y = 0.86 * (1 + breathe);
      y = asleep ? -0.06 : Math.sin(t * 1.7 * speed) * 0.035;
      // the head follows the finger (awake), or nods down asleep
      const hx = asleep ? 0.35 : target.y * 0.25, hy = asleep ? 0 : target.x * 0.45;
      P.head.rotation.x += (hx - P.head.rotation.x) * 0.08; P.head.rotation.y += (hy - P.head.rotation.y) * 0.08;
      // eyes: open, blinking, half-closed when sad, shut asleep
      P.eyes.visible = !asleep; P.shut.visible = asleep;
      if (!asleep) {
        nextBlink -= dt;
        if (nextBlink <= 0) { blinkT = 0; nextBlink = 2.5 + Math.random() * 3; }
        let ey = sad ? 0.62 : 1;
        if (blinkT >= 0) { blinkT += dt; const k = blinkT / 0.16; ey *= k < 1 ? Math.abs(1 - 2 * k) * 0.9 + 0.1 : 1; if (k >= 1) blinkT = -1; }
        P.eyeL.scale.y = P.eyeR.scale.y = ey;
      }
      // mouth: a smile that grows with the mood, a sulk when it is sad
      const s = asleep ? 0.15 : smile;
      P.mouth.rotation.z = s >= 0 ? Math.PI : 0;
      P.mouth.scale.set(1, 0.25 + Math.abs(s) * 0.95, 1);
      P.mouth.position.y = (s >= 0 ? -0.19 : -0.25) + (P.mouth.userData.dy || 0);
      P.cheekM.opacity = asleep ? 0.25 : Math.max(0.12, s * 0.65);
      P.ears.rotation.x = sad && !asleep ? 0.35 : 0;
      // tail and wings
      const wag = asleep ? 0.05 : 0.18 + Math.max(0, smile) * 0.25;
      P.tail.rotation.y = Math.sin(t * (asleep ? 1 : 3.2 + smile * 2) * speed) * wag;
      if (P.wings.children.length) {
        const flap = react && (react.kind === 'play' || react.kind === 'evolve') ? Math.sin(t * 22) * 0.6 : Math.sin(t * 2.4) * (asleep ? 0.02 : 0.08);
        P.wings.children.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (asleep ? -0.4 : 0) + (i ? -flap : flap); });
      }
      if (P.bulb) P.bulb.scale.setScalar(1 + Math.sin(t * 4) * 0.15);
      if (P.halo) P.halo.rotation.z = t * 0.8;
      if (P.sparks) P.sparks.rotation.y = t * 0.5;
      if (P.aura) { P.aura.material.opacity = 0.4 + Math.sin(t * 1.5) * 0.15; P.aura.position.y = 0.95 + y; }
      // idle life: a look around, a little hop, a yawn when it is tired
      if (!asleep && !react) {
        nextIdle -= dt;
        if (nextIdle <= 0) { idle = { kind: smile < 0.2 ? 'yawn' : Math.random() < 0.5 ? 'look' : 'hop', t0: t }; nextIdle = 5 + Math.random() * 6; }
      }
      if (idle) {
        const k = t - idle.t0;
        if (idle.kind === 'hop') y += Math.max(0, Math.sin(Math.min(k / 0.5, 1) * Math.PI)) * 0.18;
        if (idle.kind === 'look') P.head.rotation.y += Math.sin(Math.min(k / 1.6, 1) * TAU) * 0.5;
        if (idle.kind === 'yawn') { P.mouth.rotation.z = Math.PI; P.mouth.scale.set(0.8, 1.6 * Math.sin(Math.min(k / 1.2, 1) * Math.PI) + 0.2, 1); }
        if (k > 1.6) idle = null;
      }
      // reactions to what you do
      if (react) {
        const k = t - react.t0;
        if (react.kind === 'eat') { P.head.rotation.x = Math.max(0, Math.sin(k * 14)) * 0.3; P.mouth.scale.y = 0.3 + Math.abs(Math.sin(k * 14)) * 1.2; if (k > 1.3) react = null; }
        else if (react.kind === 'play') { const u = Math.min(k / 0.9, 1); y += Math.sin(u * Math.PI) * 0.55; pet.rotation.y += u * TAU; if (k > 1.1) react = null; }
        else if (react.kind === 'hug') { const u = Math.min(k / 0.8, 1); sx = 1 + Math.sin(u * Math.PI) * 0.08; sy = 1 - Math.sin(u * Math.PI) * 0.08; P.cheekM.opacity = 0.75; if (k > 0.9) react = null; }
        else if (react.kind === 'evolve') { const u = Math.min(k / 1.6, 1); pet.rotation.y += u * TAU * 2; y += Math.sin(u * Math.PI) * 0.4; if (k > 1.7) react = null; }
        else if (react.kind === 'sad') { P.head.rotation.y = Math.sin(k * 10) * 0.25; if (k > 0.8) react = null; }
        else react = null;
      }
    }
    pet.position.y = y;
    pet.scale.set(base * sx, base * sy, base * sx);
    shadow.scale.setScalar(1 - y * 0.6); shadow.material.opacity = 0.9 - y;
    renderer.render(scene, camera);
  }

  function resize() {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  const vis = () => { if (document.hidden) { running = false; cancelAnimationFrame(raf); } else if (!running) { running = true; clock.getDelta(); frame(); } };
  document.addEventListener('visibilitychange', vis);
  frame();

  return {
    set({ look: l, stage: s, smile: m, asleep: a, sad: sd, warms }) {
      let rebuild = false;
      if (l && l !== look) { look = l; rebuild = true; }
      if (s != null && s !== stage) { stage = s; rebuild = true; }
      if (warms != null) opts.warms = warms;
      if (rebuild) build();
      if (m != null) smile = m;
      if (a != null) asleep = a;
      if (sd != null) sad = sd;
    },
    react(kind) { react = { kind, t0: clock.elapsedTime }; idle = null; },
    dispose() {
      running = false; cancelAnimationFrame(raf); ro.disconnect();
      document.removeEventListener('visibilitychange', vis);
      canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerdown', onDown); window.removeEventListener('pointerup', onUp);
      toDispose.forEach(x => x.dispose?.()); ramp.dispose(); auraTex.dispose(); shadow.geometry.dispose(); shadow.material.map.dispose(); shadow.material.dispose(); renderer.dispose();
    },
  };
}
