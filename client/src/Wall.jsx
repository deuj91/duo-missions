import { useEffect, useRef, useState } from 'react';
import { api, compressImage, loadImage } from './lib.js';

/* Chat wallpapers: original ready-made themes (drawn for Loove) or a photo from the phone, per conversation or for all */
export const WALLS = [
  ['vice', 'Coucher Vice'], ['nuit', 'Nuit étoilée'], ['coeurs', 'Cœurs'], ['ocean', 'Océan'], ['aurore', 'Aurore'], ['neon', 'Néon'],
  ['galaxie', 'Galaxie'], ['montagnes', 'Montagnes'], ['motifs', 'Petits dessins'], ['plage', 'Plage'], ['pastel', 'Pastel'], ['confettis', 'Confettis'],
];
const LIGHT = new Set(['pastel', 'confettis', 'plage', 'ocean']);

export const wallFor = (walls, convId) => (walls || {})[convId] || (walls || {})['*'] || null;

/** the CSS background of a chat, from its wallpaper ({ wall, dim, image }) */
export function useWallStyle(w) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let live = true;
    if (w?.wall === 'photo' && w.image) loadImage(w.image).then(u => live && setUrl(u));
    else setUrl(w?.wall && w.wall !== 'none' ? `/walls/${w.wall}.svg` : null);
    return () => { live = false; };
  }, [w?.wall, w?.image]);
  if (!url) return null;
  const d = (w.dim ?? 30) / 100;
  return { backgroundImage: `linear-gradient(rgba(8, 10, 24, ${d}), rgba(8, 10, 24, ${d})), url("${url}")`, backgroundSize: 'cover', backgroundPosition: 'center' };
}

export function WallPicker({ conv, current, partnerName, onClose, onPreview, toast, reload }) {
  const [pick, setPick] = useState(() => current || { wall: 'none', dim: 30, image: null });
  const [all, setAll] = useState(false);
  const [both, setBoth] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef(null);
  const set = p => { const n = { ...pick, ...p }; setPick(n); onPreview(n); };
  const canBoth = conv.kind === 'couple' || conv.kind === 'dm';
  const fromPhone = async f => {
    if (!f) return;
    setBusy(true);
    try {
      const data = await compressImage(f, 1600, 1_100_000);
      const { id } = await api('POST', '/images', { kind: 'wall', data });
      set({ wall: 'photo', image: id, dim: Math.max(pick.dim, 25) });
    } catch (e) { toast(e.message || 'Photo illisible', 'Essaie une autre photo', 'bad'); } finally { setBusy(false); }
  };
  const save = async () => {
    setBusy(true);
    try {
      await api('PUT', '/walls', { conv: all ? '*' : conv.id, wall: pick.wall, dim: pick.dim, imageId: pick.image, both: !all && both });
      if (all) await api('PUT', '/walls', { conv: conv.id, wall: 'none' }).catch(() => {}); // this chat follows the one for all
      await reload?.();
      toast('Fond d\'écran enregistré 🎨', all ? 'Pour toutes tes discussions' : both ? `Aussi chez ${partnerName}` : '');
      onClose(true);
    } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  };
  return (
    <div className="wallpick" role="dialog" aria-label="Fond d'écran de la discussion">
      <div className="wp-h"><b>Fond d'écran</b><button className="xbtn sm" onClick={() => onClose(false)} aria-label="Fermer le choix du fond">×</button></div>
      <div className="wp-grid" role="radiogroup" aria-label="Thèmes">
        <button role="radio" aria-checked={pick.wall === 'none'} className="wp-t none" onClick={() => set({ wall: 'none', image: null })}><span>Par défaut</span></button>
        <button className={`wp-t photo${pick.wall === 'photo' ? ' on' : ''}`} role="radio" aria-checked={pick.wall === 'photo'} disabled={busy} onClick={() => file.current?.click()}>
          <span>{busy ? '…' : '📷'}<br />Ma photo</span>
        </button>
        {WALLS.map(([k, l]) => (
          <button key={k} role="radio" aria-checked={pick.wall === k} aria-label={l} className="wp-t" onClick={() => set({ wall: k, image: null, dim: LIGHT.has(k) ? 10 : pick.dim })}
            style={{ backgroundImage: `url(/walls/${k}.svg)` }}><span>{l}</span></button>
        ))}
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={e => { fromPhone(e.target.files?.[0]); e.target.value = ''; }} aria-label="Photo de la galerie" />
      {pick.wall !== 'none' && (
        <label className="wp-dim">Assombrir <input type="range" min="0" max="70" step="5" value={pick.dim} onChange={e => set({ dim: Number(e.target.value) })} aria-label="Assombrir le fond" /> <small>{pick.dim} %</small></label>
      )}
      <label className="wp-opt"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Pour toutes mes discussions</label>
      {canBoth && !all && <label className="wp-opt"><input type="checkbox" checked={both} onChange={e => setBoth(e.target.checked)} /> Aussi chez {partnerName} 💞</label>}
      <button className="btn wide" disabled={busy} onClick={save}>Enregistrer</button>
    </div>
  );
}
