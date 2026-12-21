// The map without internet: around the places that matter (where I am, home, my places), the map pieces are
// downloaded ahead in the background, once every few days, so the map still shows offline or on a weak signal.
// The service worker keeps them (see sw.js). Small: about a hundred pieces per place, all zooms included.
import { store } from './lib.js';

const RINGS = [[8, 90], [9, 50], [10, 25], [11, 12], [12, 7], [13, 4], [14, 2.5]]; // [zoom, radius in km]
const EVERY = 3 * 86400_000;
const tileXY = (lat, lng, z) => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};

/** tile addresses around one point, for a source's template ({z}/{x}/{y}) */
export function tilesAround(template, { lat, lng }, rings = RINGS, maxzoom = 14) {
  const out = [];
  for (const [z, km] of rings) {
    if (z > maxzoom) continue;
    const dLat = km / 111, dLng = km / (111 * Math.cos((lat * Math.PI) / 180));
    const [x0, y0] = tileXY(lat + dLat, lng - dLng, z), [x1, y1] = tileXY(lat - dLat, lng + dLng, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push(template.replace('{z}', z).replace('{x}', x).replace('{y}', y));
  }
  return out;
}

let running = false;
/** download ahead the map around these points (skipped offline, on a metered "save data" connection, or if done lately) */
export async function prefetchMap(map, points) {
  if (running || !navigator.onLine || navigator.connection?.saveData || !('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return 0;
  const src = map?.getSource?.('openmaptiles');
  const template = src?.tiles?.[0];
  if (!template) return 0;
  const done = (() => { try { return JSON.parse(store.get('loove_offline_map') || '{}'); } catch { return {}; } })();
  const now = Date.now();
  const todo = points.filter(Boolean).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .map(p => ({ ...p, key: `${p.lat.toFixed(2)},${p.lng.toFixed(2)}` }))
    .filter((p, i, a) => a.findIndex(q => q.key === p.key) === i && !(now - (done[p.key] || 0) < EVERY && done._t === template));
  if (!todo.length) return 0;
  running = true;
  try {
    const urls = new Set();
    for (const p of todo) for (const u of tilesAround(template, p, p.small ? RINGS.slice(4) : RINGS, src.maxzoom || 14)) urls.add(u);
    // fonts for labels in Latin and Greek (Cyprus), even for streets not yet seen
    const st = map.getStyle?.();
    if (st?.glyphs) {
      const fonts = new Set();
      for (const l of st.layers || []) { const f = l.layout?.['text-font']; if (Array.isArray(f) && f.every(x => typeof x === 'string')) fonts.add(f.join(',')); }
      for (const f of fonts) for (const r of ['0-255', '256-511', '768-1023', '8192-8447']) urls.add(st.glyphs.replace('{fontstack}', encodeURIComponent(f)).replace('{range}', r));
    }
    const list = [...urls];
    let got = 0;
    const worker = async () => {
      while (list.length) {
        if (!navigator.onLine) return;
        const u = list.shift();
        try { const r = await fetch(u, { mode: 'cors' }); if (r.ok) got++; } catch { /* next */ }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (got) {
      for (const p of todo) done[p.key] = now;
      done._t = template;
      store.set('loove_offline_map', JSON.stringify(done));
    }
    return got;
  } finally { running = false; }
}
