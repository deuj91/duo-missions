import { useEffect, useState } from 'react';
import { useSwipeRef } from './gestures.js';
import { api, distanceKm, fmtKm } from './lib.js';

const KINDS = [['café', 'Café ☕'], ['restaurant', 'Resto 🍝'], ['bar', 'Bar 🍹'], ['parc', 'Balade 🌳']];

/** The point halfway between two people (on the globe), and places around it. */
export function midpoint(a, b) {
  const r = Math.PI / 180, d = 180 / Math.PI;
  const [la1, lo1, la2, lo2] = [a.lat * r, a.lng * r, b.lat * r, b.lng * r];
  const bx = Math.cos(la2) * Math.cos(lo2 - lo1), by = Math.cos(la2) * Math.sin(lo2 - lo1);
  const lat = Math.atan2(Math.sin(la1) + Math.sin(la2), Math.sqrt((Math.cos(la1) + bx) ** 2 + by ** 2));
  const lng = lo1 + Math.atan2(by, Math.cos(la1) + bx);
  return { lat: lat * d, lng: ((lng * d + 540) % 360) - 180 };
}

// rough travel time: walking under 2 km, else by car in town
const mins = km => Math.max(1, Math.round(km < 2 ? km * 13 : 4 + km * 2.4));

/** « À mi-chemin »: halfway between me and my duo, a café / resto / bar there, sent to the chat in one tap. */
export default function Midpoint({ me, myPos, duo, onClose, onSent, onShow }) {
  const sw = useSwipeRef(onClose);
  const [kind, setKind] = useState('café');
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [sending, setSending] = useState('');
  const [m, setM] = useState(undefined); // { mid, km } | { mid: null, reason }
  useEffect(() => {
    let live = true;
    const q = myPos ? `&lat=${myPos.lat.toFixed(5)}&lng=${myPos.lng.toFixed(5)}` : '';
    api('GET', `/midpoint?with=${encodeURIComponent(duo.id)}${q}`).then(d => live && setM(d)).catch(e => { if (live) { setErr(e.message); setM(null); } });
    return () => { live = false; };
  }, [duo.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const mid = m?.mid || null;
  const me0 = myPos || null;
  useEffect(() => {
    if (!mid) return undefined;
    let live = true;
    setRes(null); setErr('');
    api('GET', `/places/search?q=${encodeURIComponent(kind)}&lat=${mid.lat.toFixed(5)}&lng=${mid.lng.toFixed(5)}`)
      .then(d => live && setRes(d.places || [])).catch(e => live && setErr(e.message));
    return () => { live = false; };
  }, [kind, mid?.lat, mid?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = m?.km || 0;
  // their time: half the way, then from the middle to the place (their exact position stays private)
  const theirKm = p => total / 2 + distanceKm(mid, p);
  const myKm = p => (me0 ? distanceKm(me0, p) : total / 2 + distanceKm(mid, p));

  async function propose(p) {
    setSending(p.gid || p.name);
    const url = `https://maps.apple.com/?q=${encodeURIComponent(p.name)}&ll=${p.lat},${p.lng}`;
    const body = `📍 On se retrouve à mi-chemin ? ${p.name}${p.address ? ` · ${p.address}` : ''}\nEnviron ${mins(myKm(p))} min pour moi, ${mins(theirKm(p))} min pour toi\n${url}`;
    try {
      const conv = duo.couple ? undefined : `dm:${[me.id, duo.id].sort().join(':')}`;
      await api('POST', '/messages', { conv, body });
      onSent?.(p);
    } catch (e) { setErr(e.message); }
    setSending('');
  }

  return (
    <div ref={sw} className="sheet on midpoint" role="dialog" aria-modal="true" aria-label="À mi-chemin" data-testid="midpoint">
      <div className="sheet-h"><h2>À mi-chemin</h2><button className="x" onClick={onClose} aria-label="Fermer">×</button></div>
      {m === undefined ? <p className="muted">Calcul du milieu…</p>
        : m?.reason === 'me' || (!m && !err) ? <p className="muted">Active ta position pour trouver le point de rencontre.</p>
        : m?.reason === 'them' ? <p className="muted">{duo.name} ne partage pas sa position en ce moment : demande-lui de l'activer pour trouver le milieu.</p>
        : !mid ? <p className="err">{err}</p>
          : (<>
            <div className="mp-line" aria-label={`${fmtKm(total)} entre vous`}>
              <span className="mp-dot a">Toi</span><i /><span className="mp-mid">{m.exact ? `½ · ${fmtKm(total / 2)}` : `≈ ${Math.max(1, Math.round(total / 2))} km chacun`}</span><i /><span className="mp-dot b">{duo.name}</span>
            </div>
            <button className="btn ghost sm" onClick={() => onShow?.(mid)}>Voir le point sur la carte</button>
            <div className="seg mp-kinds" role="tablist" aria-label="Type de lieu">
              {KINDS.map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>)}
            </div>
            {err && <p className="err">{err}</p>}
            {!res && !err && <p className="muted">Recherche autour du milieu…</p>}
            {res && !res.length && <p className="muted">Rien trouvé au milieu : essaie un autre type de lieu.</p>}
            <ul className="mp-list">
              {(res || []).map(p => {
                const a = mins(myKm(p)), b = mins(theirKm(p));
                return (
                  <li key={p.gid || p.name}>
                    <div className="mp-info"><b>{p.name}</b><small>{p.address}</small>
                      <span className="mp-times"><em>Toi {a} min</em><em>{duo.name} {b} min</em>{Math.abs(a - b) <= 3 && <em className="fair">équitable ✓</em>}</span>
                    </div>
                    <button className="btn sm" disabled={!!sending} onClick={() => propose(p)}>{sending === (p.gid || p.name) ? '…' : 'Proposer'}</button>
                  </li>
                );
              })}
            </ul>
          </>)}
    </div>
  );
}
