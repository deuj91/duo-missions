import { useEffect, useState } from 'react';
import { initial, loadImage } from './lib.js';

/* My friends who share their live position with me: who, where, and their photo once loaded. */
export function useFriendsPos(friends) {
  const [photos, setPhotos] = useState({}); // avatarId -> url
  const seen = (friends || []).filter(f => f.location);
  const want = seen.map(f => f.avatarId).filter(Boolean).join();
  useEffect(() => {
    let live = true;
    for (const id of want ? want.split(',') : []) loadImage(id).then(u => { if (live && u) setPhotos(p => (p[id] === u ? p : { ...p, [id]: u })); });
    return () => { live = false; };
  }, [want]);
  const key = JSON.stringify(seen.map(f => [f.id, f.name, f.location, photos[f.avatarId] || null]));
  const [list, setList] = useState([]);
  useEffect(() => { setList(seen.map(f => ({ id: f.id, name: f.name, location: f.location, photo: photos[f.avatarId] || null }))); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return list;
}

const STALE = 5 * 60_000;
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function friendPinHtml(f, now = Date.now()) {
  const stale = now - Date.parse(f.location.at) > STALE, min = Math.max(0, Math.round((now - Date.parse(f.location.at)) / 60000));
  const ago = min < 1 ? 'à l\'instant' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h`;
  const face = f.photo ? `<img src="${esc(f.photo)}" alt="">` : `<b>${esc(initial(f.name))}</b>`;
  return `<div class="mate${stale ? ' stale' : ''}" style="--c:#b98cff"><div class="mate-face">${face}</div>${f.location.driving && !stale ? '<span class="mate-drive">🚗</span>' : ''}<span class="mate-tag">${esc(f.name)} · ${stale ? 'app fermée · ' : ''}${ago}</span></div>`;
}
