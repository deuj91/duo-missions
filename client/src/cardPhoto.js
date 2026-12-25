/* Which cards already have their painted illustration (made on the server by the image AI).
   Asked once, then again every few minutes while paintings arrive. */
import { useEffect, useState } from 'react';

let ids = new Set(), ver = {}, at = 0, pending = null;
const subs = new Set();
function refresh(force = false) {
  if (pending || (!force && Date.now() - at < 180_000)) return pending;
  pending = fetch('/api/card-art').then(r => (r.ok ? r.json() : { ids: [] })).then(d => {
    const next = new Set(d.ids || []);
    const v = d.v || {}, moved = Object.keys(v).some(k => ver[k] !== v[k]);
    ver = v;
    if (next.size !== ids.size || moved) { ids = next; subs.forEach(f => f()); }
    at = Date.now();
  }).catch(() => {}).finally(() => { pending = null; });
  return pending;
}
export const hasPhoto = id => ids.has(id);
// the small copy for the binder and the little cards; the full painting for the big card (v: changes when it is painted again)
export const photoUrl = (id, big = false) => `/api/card-art/${encodeURIComponent(id)}?v=${ver[id] || '0'}${big ? '' : '&s=1'}`;
/** Re-renders when the list of painted cards changes. */
export function usePhotos() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set(n => n + 1); subs.add(f); refresh(); return () => subs.delete(f); }, []);
  return ids;
}

// the binder asks for the paintings of the pages around the open one before they are turned: they show at once
const warm = new Map();
export function preloadPhotos(list, big = false) {
  for (const id of list) {
    if (!ids.has(id)) continue;
    const src = photoUrl(id, big);
    if (warm.has(src)) continue;
    const im = new Image();
    im.decoding = 'async';
    im.src = src;
    im.decode?.().catch(() => {});
    warm.set(src, im);
    if (warm.size > 700) warm.delete(warm.keys().next().value);
  }
}
