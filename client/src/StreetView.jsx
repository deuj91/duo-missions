import { useEffect, useState } from 'react';
import { browserApps, store } from './lib.js';

let cfg = null; // { key } when the server has a Street View browser key
const loadCfg = () => (cfg ? Promise.resolve(cfg) : fetch('/api/config', { cache: 'no-store' }).then(r => r.json()).then(c => (cfg = c.streetView || { key: null })).catch(() => ({ key: null })));

export const panoUrl = p => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** Real photos of the street (Google Street View): inside the app when a key is set, otherwise in the browser or Google Maps. */
export default function StreetView({ pos, name, onClose }) {
  const [c, setC] = useState(cfg);
  useEffect(() => { loadCfg().then(setC); }, []);
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  if (!pos) return null;
  const title = name ? `Vue de la rue · ${name}` : 'Vue de la rue';
  return (
    <div className="sv" role="dialog" aria-modal="true" aria-label={title} data-testid="streetview">
      <header className="chat-h">
        <div className="chat-who" style={{ paddingLeft: 12 }}><b>{title}</b><small>Images Google Street View</small></div>
        <button className="xbtn" onClick={onClose} aria-label="Fermer la vue de la rue">×</button>
      </header>
      {c == null ? <p className="chat-empty">Chargement…</p>
        : c.key ? (
          <iframe className="sv-frame" title={title} allowFullScreen loading="lazy" referrerPolicy="no-referrer-when-downgrade"
            src={`https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(c.key)}&location=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}&fov=90&language=fr`} />
        ) : (
          <div className="sv-out">
            <p className="sv-ico" aria-hidden="true">👀</p>
            <p>Regarde la rue en vraies images, comme si tu y étais. Ouvrir avec :</p>
            <div className="navapps webapps">
              {browserApps(panoUrl(pos)).map((a, i) => (
                <a key={a.id} className={`btn${i ? ' ghost' : ''}`} href={a.url} target="_blank" rel="noreferrer" onClick={() => { store.set('dm_browser', a.id); onClose(); }}>{a.label}</a>
              ))}
            </div>
          </div>
        )}
    </div>
  );
}
