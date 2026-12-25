/* Which cards already have their painted illustration (made on the server by the image AI).
   Asked once, then again every few minutes while paintings arrive. */
import { useEffect, useState } from 'react';

let ids = new Set(), at = 0, pending = null;
const subs = new Set();
function refresh(force = false) {
  if (pending || (!force && Date.now() - at < 180_000)) return pending;
  pending = fetch('/api/card-art').then(r => (r.ok ? r.json() : { ids: [] })).then(d => {
    const next = new Set(d.ids || []);
    if (next.size !== ids.size) { ids = next; subs.forEach(f => f()); }
    at = Date.now();
  }).catch(() => {}).finally(() => { pending = null; });
  return pending;
}
export const hasPhoto = id => ids.has(id);
export const photoUrl = id => `/api/card-art/${encodeURIComponent(id)}`;
/** Re-renders when the list of painted cards changes. */
export function usePhotos() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set(n => n + 1); subs.add(f); refresh(); return () => subs.delete(f); }, []);
  return ids;
}
