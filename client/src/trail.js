/* The light trail behind a person on the map (bought in the shop, seen by their close ones).
   It follows them as they move and fades from its tail: as they move on, the oldest part goes out (at most
   about 220 m behind them, and nothing older than 90 s), so a person standing still slowly loses their trail. */
import { TRAILS } from '../../shared/rewards.js';

const MAX_M = 220, MAX_MS = 90_000, STEP_M = 3;
const R = 6371000, rad = d => (d * Math.PI) / 180;
const dist = (a, b) => { const x = rad(b.lng - a.lng) * Math.cos(rad((a.lat + b.lat) / 2)), y = rad(b.lat - a.lat); return Math.sqrt(x * x + y * y) * R; };
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

// the trail's colours along its length: transparent at the tail, full at the head
function gradient(colors) {
  const stops = ['interpolate', ['linear'], ['line-progress'], 0, rgba(colors[0], 0)];
  const n = colors.length;
  colors.forEach((c, i) => { const p = n === 1 ? 1 : 0.35 + (0.65 * i) / (n - 1); stops.push(Math.min(1, Math.max(0.05, p)), rgba(c, i === n - 1 ? 1 : 0.85)); });
  // keep the stops strictly increasing
  const out = stops.slice(0, 5);
  let last = 0;
  for (let i = 5; i < stops.length; i += 2) { const p = Math.max(stops[i], last + 0.01); out.push(p, stops[i + 1]); last = p; }
  return out;
}
function icon(kind, color) {
  const s = 48, c = document.createElement('canvas');
  c.width = c.height = s;
  const x = c.getContext('2d');
  x.fillStyle = color; x.shadowColor = color; x.shadowBlur = 8;
  x.beginPath();
  if (kind === 'heart') {
    x.moveTo(24, 38); x.bezierCurveTo(6, 26, 8, 10, 18, 11); x.bezierCurveTo(21, 11, 23, 13, 24, 16); x.bezierCurveTo(25, 13, 27, 11, 30, 11); x.bezierCurveTo(40, 10, 42, 26, 24, 38);
  } else {
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 7 : 16, a = (Math.PI / 5) * i - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](24 + Math.cos(a) * r, 24 + Math.sin(a) * r); }
  }
  x.closePath(); x.fill();
  return x.getImageData(0, 0, s, s);
}

/** Keeps the trails of the people shown and draws them on a MapLibre map. */
export function createTrails() {
  const hist = new Map(); // key → [{ lng, lat, t }]
  let timer = null;
  const ids = k => ({ src: `trail-${k}`, glow: `trail-${k}-glow`, core: `trail-${k}-core`, dots: `trail-${k}-dots`, dsrc: `trail-${k}-pts` });
  function trim(list, now) {
    while (list.length && now - list[0].t > MAX_MS) list.shift();
    let len = 0;
    for (let i = list.length - 1; i > 0; i--) { len += dist(list[i], list[i - 1]); if (len > MAX_M) { list.splice(0, i - 1); break; } }
  }
  function draw(map, k, style) {
    const list = hist.get(k) || [];
    const id = ids(k);
    const now = Date.now();
    const line = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: list.length > 1 ? list.map(p => [p.lng, p.lat]) : [] } };
    const pts = { type: 'FeatureCollection', features: list.slice(0, -1).filter((_, i) => i % 2 === 0).map(p => ({ type: 'Feature', properties: { a: Math.max(0, 1 - (now - p.t) / MAX_MS) }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) };
    if (!map.getSource(id.src)) {
      map.addSource(id.src, { type: 'geojson', lineMetrics: true, data: line });
      map.addLayer({ id: id.glow, type: 'line', source: id.src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 12, 17, 34], 'line-blur': ['interpolate', ['linear'], ['zoom'], 12, 5, 17, 16], 'line-opacity': 0.7, 'line-gradient': gradient(style.c) } });
      map.addLayer({ id: id.core, type: 'line', source: id.src, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3, 17, 8], 'line-gradient': gradient(['#ffffff', ...style.c.slice(-1)]) } });
    } else map.getSource(id.src).setData(line);
    // stars or hearts sown along the trail, fading with time
    if (style.dots) {
      const img = `trail-${style.dots}-${style.c[0]}`;
      if (!map.hasImage(img)) map.addImage(img, icon(style.dots, style.c[0]), { pixelRatio: 2 });
      if (!map.getSource(id.dsrc)) {
        map.addSource(id.dsrc, { type: 'geojson', data: pts });
        map.addLayer({ id: id.dots, type: 'symbol', source: id.dsrc, layout: { 'icon-image': img, 'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 17, 1.3], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport' }, paint: { 'icon-opacity': ['get', 'a'] } });
      } else map.getSource(id.dsrc).setData(pts);
    }
  }
  function remove(map, k) {
    const id = ids(k);
    for (const l of [id.dots, id.core, id.glow]) if (map.getLayer(l)) map.removeLayer(l);
    for (const s of [id.dsrc, id.src]) if (map.getSource(s)) map.removeSource(s);
    hist.delete(k);
  }
  const styles = new Map(); // key → trail id
  return {
    /** A new position for someone; trail: their trail's id (or null: none). */
    update(map, k, pos, trail) {
      if (!map) return;
      const style = TRAILS.find(t => t.id === trail);
      try {
        if (!style || !pos) { if (styles.get(k) !== null) { remove(map, k); styles.set(k, null); } return; }
        if (styles.get(k) && styles.get(k) !== trail) remove(map, k); // another trail: start again
        styles.set(k, trail);
        const list = hist.get(k) || [];
        const now = Date.now(), last = list[list.length - 1];
        if (!last || dist(last, pos) >= STEP_M) list.push({ lng: pos.lng, lat: pos.lat, t: now });
        else last.t = now; // standing still: the head stays fresh, the tail keeps fading
        trim(list, now);
        hist.set(k, list);
        draw(map, k, style);
        if (!timer) timer = setInterval(() => { // the tail fades even without a new position
          const t = Date.now();
          for (const [kk, l] of hist) { trim(l, t); const st = TRAILS.find(x => x.id === styles.get(kk)); if (st) try { draw(map, kk, st); } catch { /* map gone */ } }
        }, 1500);
      } catch (e) { console.warn('traînée :', e.message); }
    },
    stop() { clearInterval(timer); timer = null; },
    /** for the tests: how many points each trail keeps */
    sizes() { return Object.fromEntries([...hist].map(([k, l]) => [k, l.length])); },
  };
}
