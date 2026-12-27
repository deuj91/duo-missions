/* Guidance camera, like the big GPS apps: between two GPS fixes (about one a second) the position keeps moving
   along the road at your speed, so the map glides instead of jumping; on the route, you are drawn exactly on
   the road; the map turns with the road ahead (not with the phone's compass), and zooms in close, a little
   further out when you go fast. Everything is drawn every frame (requestAnimationFrame) and eased. */

const R = 6371000, D = Math.PI / 180;
function metres(a, b) { // [lng, lat]
  const k = Math.cos(((a[1] + b[1]) / 2) * D);
  return Math.hypot((b[0] - a[0]) * D * k, (b[1] - a[1]) * D) * R;
}
function bearing(a, b) {
  const y = Math.sin((b[0] - a[0]) * D) * Math.cos(b[1] * D);
  const x = Math.cos(a[1] * D) * Math.sin(b[1] * D) - Math.sin(a[1] * D) * Math.cos(b[1] * D) * Math.cos((b[0] - a[0]) * D);
  return (Math.atan2(y, x) / D + 360) % 360;
}
const angDiff = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;

/** A route prepared for fast lookups: cumulative distance at each point. */
export function prepRoute(coords) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + metres(coords[i - 1], coords[i]));
  return { coords, cum, len: cum[cum.length - 1] };
}
/** Distance along the route of the closest point to p, and how far p is from the road. Searches near a hint. */
export function project(rt, p, hintS = null) {
  const { coords, cum } = rt;
  let lo = 0, hi = coords.length - 1;
  if (hintS != null) { // only around where we were: avoids snapping onto a road that passes nearby later on
    while (lo < hi && cum[lo + 1] < hintS - 400) lo++;
    hi = lo; while (hi < coords.length - 1 && cum[hi] < hintS + 600) hi++;
  }
  const k = Math.cos(p[1] * D);
  let best = { s: 0, d: Infinity, pt: coords[0] };
  for (let i = Math.max(lo, 0); i < Math.min(hi, coords.length - 1); i++) {
    const a = coords[i], b = coords[i + 1];
    const ax = a[0] * k, ay = a[1], dx = (b[0] - a[0]) * k, dy = b[1] - a[1], L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((p[0] * k - ax) * dx + (p[1] - ay) * dy) / L)) : 0;
    const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const d = metres(q, p);
    if (d < best.d) best = { s: cum[i] + (cum[i + 1] - cum[i]) * t, d, pt: q };
  }
  return best;
}
/** The point at distance s along the route. */
export function pointAt(rt, s) {
  const { coords, cum, len } = rt;
  s = Math.max(0, Math.min(len, s));
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const seg = cum[hi] - cum[lo], t = seg ? (s - cum[lo]) / seg : 0;
  const a = coords[lo], b = coords[hi];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
/** The direction of the road ahead, looking a bit forward (so small kinks don't swing the map). */
export function roadBearing(rt, s, ahead = 25) {
  const a = pointAt(rt, Math.max(0, s - 4)), b = pointAt(rt, s + ahead);
  return metres(a, b) > 1 ? bearing(a, b) : null;
}

/**
 * The follower: give it each GPS fix (fix()), and ask it every frame where to draw you and the camera (frame()).
 */
export function createFollower() {
  let rt = null, last = null, prevFix = null, sDisp = null, posDisp = null, brg = null, zoom = null, speed = 0;
  return {
    setRoute(coords) { rt = coords?.length > 1 ? prepRoute(coords) : null; sDisp = null; },
    fix(f) { // { lat, lng, speed, at, acc, heading }
      const p = [f.lng, f.lat], at = f.at || performance.now();
      let v = Number.isFinite(f.speed) && f.speed >= 0 ? f.speed : null;
      if (v == null && prevFix) { const dt = (at - prevFix.at) / 1000; if (dt > 0.3) v = metres(prevFix.p, p) / dt; }
      speed = v == null ? speed * 0.8 : speed * 0.4 + Math.min(v, 60) * 0.6;
      const pr = rt ? project(rt, p, last?.on ? last.s : null) : null;
      const on = !!pr && pr.d < Math.max(30, (f.acc || 0) * 0.8);
      const course = prevFix && metres(prevFix.p, p) > 3 ? bearing(prevFix.p, p) : null;
      last = { p, at: performance.now(), s: pr?.s ?? 0, on, course, heading: f.heading };
      prevFix = { p, at };
    },
    frame(dt) {
      if (!last) return null;
      const age = Math.min((performance.now() - last.at) / 1000, 2); // never guess more than 2 s ahead
      const k = 1 - Math.exp(-dt * 5);
      let target, want;
      if (rt && last.on) {
        // on the road: slide along it at my speed, and face the road ahead
        const sPred = Math.min(rt.len, last.s + (speed > 0.7 ? speed * age : 0));
        if (sDisp == null || Math.abs(sPred - sDisp) > 120) sDisp = sPred;
        else if (sPred < sDisp && sDisp - sPred < 20) { /* a fix a little behind the glide: wait for it, never back up */ }
        else sDisp += (sPred - sDisp) * k;
        target = pointAt(rt, sDisp);
        want = roadBearing(rt, sDisp, Math.max(18, speed * 2.5));
      } else {
        // off the road: ease towards the fix, facing the way I'm actually going
        sDisp = null;
        target = last.p;
        want = speed > 1 ? (last.course ?? last.heading ?? null) : null;
      }
      posDisp = posDisp ? [posDisp[0] + (target[0] - posDisp[0]) * k, posDisp[1] + (target[1] - posDisp[1]) * k] : target;
      if (posDisp && metres(posDisp, target) > 150) posDisp = target;
      // standing still: the map keeps its direction (no spinning with the phone)
      if (want != null) brg = brg == null ? want : (brg + angDiff(brg, want) * (1 - Math.exp(-dt * 2.6)) + 360) % 360;
      // close in on foot, a little wider at speed (you see further ahead)
      const zWant = 18.4 - Math.min(1.6, Math.max(0, (speed - 2) / 14));
      zoom = zoom == null ? zWant : zoom + (zWant - zoom) * (1 - Math.exp(-dt * 0.8));
      return { lng: posDisp[0], lat: posDisp[1], bearing: brg, zoom, speed };
    },
    reset() { last = null; prevFix = null; sDisp = null; posDisp = null; brg = null; zoom = null; speed = 0; },
  };
}
