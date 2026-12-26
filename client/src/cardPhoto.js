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

/** Without internet, the binder still shows its paintings: in the background, the small copy of each card I own
 *  is fetched once (the service worker keeps it). A few at a time, when the phone is idle, never twice per version. */
const kept = new Set();
let keeping = false;
export async function cacheOwnedArt(list) {
  if (keeping || !navigator.onLine || !('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
  await refresh();
  const todo = list.filter(id => ids.has(id) && !kept.has(photoUrl(id)));
  if (!todo.length) return;
  keeping = true;
  const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 300)));
  try {
    for (let i = 0; i < todo.length; i += 4) {
      if (!navigator.onLine) break;
      await idle();
      await Promise.all(todo.slice(i, i + 4).map(id => { const u = photoUrl(id); return fetch(u).then(() => kept.add(u)).catch(() => {}); }));
    }
  } finally { keeping = false; }
}
