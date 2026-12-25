import { useEffect, useRef, useState } from 'react';
import { api, fmtKm } from './lib.js';
import { PLACE_TYPES } from './places.js';
import { openState } from '../../shared/hours.js';
import { useDictation, MicButton } from './ui.jsx';

const QUICK = ['Pharmacie', 'Boulangerie', 'Supermarché', 'Bar', 'Café', 'Distributeur', 'Station-service', 'Fleuriste'];

/** "Je cherche une pharmacie": Google finds what is around, the nearest opens on the map at once. */
export default function MapSearch({ near, onPick, onClose, picked, onResults = () => {}, myPlaces = [] }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState(null); // { q, places }
  const [list, setList] = useState(true);
  const input = useRef(null);
  const dict = useDictation(t => go(t), { onInterim: t => setQ(t) });
  useEffect(() => { input.current?.focus(); }, []);

  async function go(text) {
    const s = (text ?? q).trim();
    if (s.length < 2) return;
    if (!near) { setErr('Active ta position pour trouver ce qui est près de toi'); return; }
    setQ(s); setBusy(true); setErr('');
    try {
      const d = await api('GET', `/places/search?q=${encodeURIComponent(s)}&lat=${near.lat.toFixed(5)}&lng=${near.lng.toFixed(5)}`);
      setRes({ q: s, places: d.places });
      if (!d.places.length) { onResults(null); setErr(`Aucun résultat pour « ${s} » autour de toi`); setList(true); return; }
      input.current?.blur();
      setList(false);
      // on the map: only these results (the other places step aside until the search is closed)
      onResults(d.places.map(toPlace));
      onPick(toPlace(d.places[0]), { auto: true }); // the nearest one, right away
    } catch (e) {
      setErr(e.status === 404 ? 'La recherche n\'est pas encore activée sur ce serveur' : e.message);
    } finally { setBusy(false); }
  }

  const n = res?.places.length || 0;
  if (res && n && !list) {
    return (
      <div className="msearch pill" role="search">
        <button className="mspill" onClick={() => setList(true)} aria-label={`Voir les ${n} résultats pour ${res.q}`}>
          <Lens /> <b>{res.q}</b> <span>· {n} résultat{n > 1 ? 's' : ''}</span>
        </button>
        <button className="msx" onClick={onClose} aria-label="Fermer la recherche">×</button>
      </div>
    );
  }
  return (
    <div className="msearch" role="search">
      <form className="msbar" onSubmit={e => { e.preventDefault(); go(); }}>
        <Lens />
        <input ref={input} className="in" type="search" enterKeyHint="search" maxLength={60} value={q} onChange={e => setQ(e.target.value)}
          placeholder="Que cherches-tu ?" aria-label="Rechercher un lieu autour de moi" />
        <MicButton dict={dict} label="Dicter la recherche" />
        <button className="btn sm" type="submit" disabled={busy || q.trim().length < 2}>{busy ? '…' : 'Chercher'}</button>
        <button type="button" className="msx" onClick={onClose} aria-label="Fermer la recherche">×</button>
      </form>
      {!res && myPlaces.length > 0 && (
        <div className="msquick mine" aria-label="Mes lieux">
          {myPlaces.map(z => <button key={z.id} type="button" className="chip" onClick={() => { onResults(null); onPick({ id: `z:${z.id}`, type: 'other', name: z.name, lat: z.lat, lng: z.lng, mine: true }); }}>{z.emoji} {z.name}</button>)}
        </div>
      )}
      {!res && (
        <div className="msquick" aria-label="Recherches rapides">
          {QUICK.map(x => <button key={x} type="button" className="chip" disabled={busy} onClick={() => go(x)}>{x}</button>)}
        </div>
      )}
      {dict?.on && <p className="small listening" role="status"><span className="dotpulse" /> {dict.live ? `« ${dict.live} »` : 'Je t\'écoute… dis ce que tu cherches'}</p>}
      {err && <p className="mserr" role="alert">{err}</p>}
      {n > 0 && (
        <ul className="msres" aria-label={`Résultats pour ${res.q}, du plus proche au plus loin`}>
          {res.places.map((p, i) => {
            const t = PLACE_TYPES[p.type] || PLACE_TYPES.other;
            const o = openState(p.hours);
            return (
              <li key={p.gid}>
                <button className={picked === `g:${p.gid}` ? 'on' : ''} onClick={() => { setList(false); onPick(toPlace(p)); }}>
                  <span className="msico" style={{ background: t.color }} aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill={t.mode === 'fill' ? '#fff' : 'none'} stroke={t.mode === 'fill' ? 'none' : '#fff'} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d={t.path} /></svg>
                  </span>
                  <span className="mstxt">
                    <b>{p.name}</b>
                    <small>{i === 0 && <em>La plus proche · </em>}{p.address}</small>
                    {o && <small className={`msopen ${o.open ? (o.soon ? 'soon' : 'open') : 'closed'}`}>{o.label}</small>}
                  </span>
                  <span className="mskm">{fmtKm(p.dist / 1000)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export const toPlace = p => ({ id: `g:${p.gid}`, gid: p.gid, type: PLACE_TYPES[p.type] ? p.type : 'other', name: p.name, lat: p.lat, lng: p.lng, address: p.address, hours: p.hours });

function Lens() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>;
}
