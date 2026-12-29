import { useEffect, useRef, useState } from 'react';
import { api, compressImage, loadImage } from './lib.js';
import { lockedWall } from '../../shared/unlocks.js';

/* Chat wallpapers: original ready-made themes (drawn for Balisou) or a photo from the phone, per conversation or for all */
export const WALLS = [
  ['vice', 'Coucher Vice'], ['nuit', 'Nuit étoilée'], ['coeurs', 'Cœurs'], ['ocean', 'Océan'], ['aurore', 'Aurore'], ['neon', 'Néon'],
  ['galaxie', 'Galaxie'], ['montagnes', 'Montagnes'], ['motifs', 'Petits dessins'], ['plage', 'Plage'], ['pastel', 'Pastel'], ['confettis', 'Confettis'],
  // to unlock by playing (Mes thèmes)
  ['braise', 'Braise'], ['cosmos', 'Cosmos'], ['cristal', 'Cristal'],
];
const LIGHT = new Set(['pastel', 'confettis', 'plage', 'ocean']);

export const wallFor = (walls, convId) => {
  const w = (walls && (walls[convId] || walls['*'])) || null;
  return w && typeof w === 'object' && w.wall ? w : null;
};

/** the CSS background of a chat, from its wallpaper ({ wall, dim, image }); never breaks on an empty or half-loaded one */
export function useWallStyle(w) {
  const wall = w && typeof w === 'object' ? w.wall : null;
  const image = wall === 'photo' ? w.image || null : null;
  const [photo, setPhoto] = useState({ id: null, url: null });
  useEffect(() => {
    let live = true;
    if (image) loadImage(image).then(u => live && setPhoto({ id: image, url: u || null }));
    return () => { live = false; };
  }, [image]);
  const url = wall === 'photo' ? (photo.id === image ? photo.url : null)
    : wall && WALLS.some(([k]) => k === wall) ? `/walls/${wall}.svg` : null;
  if (!url) return null;
  const dim = Number.isFinite(Number(w.dim)) ? Math.max(0, Math.min(70, Number(w.dim))) : 30;
  const d = dim / 100;
  return { backgroundImage: `linear-gradient(rgba(8, 10, 24, ${d}), rgba(8, 10, 24, ${d})), url("${url}")`, backgroundSize: 'cover', backgroundPosition: 'center' };
}

export function WallPicker({ conv, current, partnerName, onClose, onPreview, toast, reload }) {
  const [pick, setPick] = useState(() => ({ wall: 'none', dim: 30, image: null, ...(current || {}) }));
  const [all, setAll] = useState(false);
  const [both, setBoth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(''); // "Appliqué ✓" once saved
  const file = useRef(null);
  const canBoth = conv.kind === 'couple' || conv.kind === 'dm';
  // every choice is applied at once: saved a moment later (a quick series of taps sends only the last one)
  const latest = useRef({ pick, all, both });
  const timer = useRef(null), job = useRef(Promise.resolve());
  const push = async () => {
    timer.current = null;
    const { pick: p, all: a, both: b } = latest.current;
    setStatus('…');
    try {
      await api('PUT', '/walls', { conv: a ? '*' : conv.id, wall: p.wall, dim: p.dim, imageId: p.image, both: !a && b });
      if (a) await api('PUT', '/walls', { conv: conv.id, wall: 'none' }).catch(() => {}); // this chat follows the one for all
      await reload?.();
      setStatus(a ? 'Appliqué à toutes tes discussions ✓' : b ? `Appliqué, aussi chez ${partnerName} ✓` : 'Appliqué ✓');
    } catch (e) { setStatus(''); toast(e.message, '', 'bad'); }
  };
  const schedule = next => {
    latest.current = { ...latest.current, ...next };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { job.current = job.current.then(push); }, 450);
  };
  const set = p => { const n = { ...latest.current.pick, ...p }; setPick(n); onPreview(n); schedule({ pick: n }); };
  const close = async () => {
    if (timer.current) { clearTimeout(timer.current); job.current = job.current.then(push); }
    await job.current;
    onClose(true);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const fromPhone = async f => {
    if (!f) return;
    setBusy(true);
    try {
      const data = await compressImage(f, 1600, 1_100_000);
      const { id } = await api('POST', '/images', { kind: 'wall', data });
      set({ wall: 'photo', image: id, dim: Math.max(latest.current.pick.dim, 25) });
    } catch (e) { toast(e.message || 'Photo illisible', 'Essaie une autre photo', 'bad'); } finally { setBusy(false); }
  };
  return (
    <div className="wallpick" role="dialog" aria-label="Fond d'écran de la discussion">
      <div className="wp-h"><b>Fond d'écran</b><button className="xbtn sm" onClick={close} aria-label="Fermer le choix du fond">×</button></div>
      <div className="wp-grid" role="radiogroup" aria-label="Thèmes">
        <button role="radio" aria-checked={pick.wall === 'none'} className="wp-t none" onClick={() => set({ wall: 'none', image: null })}><span>Par défaut</span></button>
        <button className={`wp-t photo${pick.wall === 'photo' ? ' on' : ''}`} role="radio" aria-checked={pick.wall === 'photo'} disabled={busy} onClick={() => file.current?.click()}>
          <span>{busy ? '…' : '📷'}<br />Ma photo</span>
        </button>
        {WALLS.map(([k, l]) => {
          const lk = lockedWall(k), locked = lk && !(window.__looveWho?.owned || []).includes(lk.id);
          return (
            <button key={k} role="radio" aria-checked={pick.wall === k} aria-label={locked ? `${l}, verrouillé : ${lk.how}` : l} className={`wp-t${locked ? ' locked' : ''}`}
              onClick={() => (locked ? setStatus(`🔒 ${l} : ${lk.how}`) : set({ wall: k, image: null, dim: LIGHT.has(k) ? 10 : pick.dim }))}
              style={{ backgroundImage: `url(/walls/${k}.svg)` }}><span>{locked ? '🔒 ' : ''}{l}</span></button>
          );
        })}
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={e => { fromPhone(e.target.files?.[0]); e.target.value = ''; }} aria-label="Photo de la galerie" />
      {pick.wall !== 'none' && (
        <label className="wp-dim">Assombrir <input type="range" min="0" max="70" step="5" value={pick.dim} onChange={e => set({ dim: Number(e.target.value) })} aria-label="Assombrir le fond" /> <small>{pick.dim} %</small></label>
      )}
      <label className="wp-opt"><input type="checkbox" checked={all} onChange={e => { setAll(e.target.checked); schedule({ all: e.target.checked }); }} /> Pour toutes mes discussions</label>
      {canBoth && !all && <label className="wp-opt"><input type="checkbox" checked={both} onChange={e => { setBoth(e.target.checked); schedule({ both: e.target.checked }); }} /> Aussi chez {partnerName} 💞</label>}
      <p className="wp-status" role="status" aria-live="polite">{status === '…' ? 'Application…' : status || 'Touche un thème : il s\'applique tout de suite.'}</p>
      <button className="btn wide ghost" onClick={close}>Terminé</button>
    </div>
  );
}
