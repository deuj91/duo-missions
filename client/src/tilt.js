/* Shiny cards follow the phone: tilting it moves the holographic sheen and the glare over every rare card,
   like real foil cards. Reads the gyroscope (iPhone asks once, on a tap), smooths it, and sets on the page
   --mx / --my (where the light is, in %) and --gx / --gy (-1..1, for a slight 3D lean). Desktop: the mouse. */
let started = false, asked = false, base = null, raf = 0;
const cur = { x: 0, y: 0 }, want = { x: 0, y: 0 };
const root = () => document.documentElement;

function apply() {
  raf = 0;
  cur.x += (want.x - cur.x) * 0.18; cur.y += (want.y - cur.y) * 0.18;
  const s = root().style;
  s.setProperty('--gx', cur.x.toFixed(3)); s.setProperty('--gy', cur.y.toFixed(3));
  s.setProperty('--mx', `${(50 + cur.x * 45).toFixed(1)}%`); s.setProperty('--my', `${(50 + cur.y * 45).toFixed(1)}%`);
  if (Math.abs(want.x - cur.x) > 0.002 || Math.abs(want.y - cur.y) > 0.002) raf = requestAnimationFrame(apply);
}
const kick = () => { if (!raf) raf = requestAnimationFrame(apply); };
const clamp = v => Math.max(-1, Math.min(1, v));

function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  // the way the phone is held when it starts is « flat »: only the tilt from there counts (and the start drifts back slowly)
  if (!base) base = { b: e.beta, g: e.gamma };
  base.b += (e.beta - base.b) * 0.004; base.g += (e.gamma - base.g) * 0.004;
  want.x = clamp((e.gamma - base.g) / 22); want.y = clamp((e.beta - base.b) / 22);
  if (!root().classList.contains('gyro')) root().classList.add('gyro');
  kick();
}
function onMouse(e) {
  want.x = clamp((e.clientX / innerWidth) * 2 - 1); want.y = clamp((e.clientY / innerHeight) * 2 - 1);
  kick();
}

/** Starts listening (call it from a tap: the iPhone only asks for the motion sensors inside a gesture). */
export async function startTilt() {
  if (typeof window === 'undefined' || matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const DO = window.DeviceOrientationEvent;
  if (DO && typeof DO.requestPermission === 'function') {
    if (asked) return;
    asked = true;
    try { if ((await DO.requestPermission()) !== 'granted') { asked = false; return; } } catch { asked = false; return; }
  }
  if (started) return;
  started = true;
  if (DO) window.addEventListener('deviceorientation', onOrient);
  if (matchMedia?.('(pointer: fine)').matches) window.addEventListener('pointermove', onMouse, { passive: true });
}

/** Android and computers need no permission: start at once. The iPhone waits for the first tap. */
export function initTilt() {
  if (typeof window === 'undefined') return;
  const DO = window.DeviceOrientationEvent;
  if (!(DO && typeof DO.requestPermission === 'function')) { startTilt(); return; }
  // only a tap on the cards asks (the binder, a booster, the home card), not any tap in the app
  const once = e => { if (!e.target?.closest?.('.tcard, .pack-wrap, .collection, .chub')) return; startTilt().then(() => { if (started) window.removeEventListener('pointerup', once, true); }); };
  window.addEventListener('pointerup', once, true);
}
