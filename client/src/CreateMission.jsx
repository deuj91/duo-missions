import { useState } from 'react';
import { Avatar, useDictation, MicButton } from './ui.jsx';
import { searchPlaces } from './lib.js';

/* A mission is two things: what to get (or do), and where. Nothing else is asked. */
const MAX = 300;
export default function CreateMission({ draft, setDraft, partner, people = [], geo, busy, onPickMap, onPlace, onSubmit }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState('');
  // a mission prepared elsewhere (a place, a gift idea…) may come with a longer text: it is all in the one field
  const what = [draft.title, draft.description].filter(Boolean).join('\n');
  const write = t => setDraft(d => ({ ...d, title: t.slice(0, MAX), description: '' }));
  const dict = useDictation(t => write(what.trim() ? `${what.trim()} ${t}` : t.charAt(0).toUpperCase() + t.slice(1)));
  const ready = what.trim().length >= 2 && draft.pos;

  async function search(e) {
    e.preventDefault();
    if (q.trim().length < 3) return;
    setSearching(true); setErr(''); setResults(null);
    try {
      const r = await searchPlaces(q.trim(), geo.pos || null);
      setResults(r);
      if (!r.length) setErr('Aucun résultat, essaie une autre adresse.');
    } catch { setErr('Recherche indisponible pour le moment.'); } finally { setSearching(false); }
  }

  return (
    <form className="create simple" onSubmit={e => { e.preventDefault(); if (ready) onSubmit(); }}>
      {people.length > 1 && (
        <div className="forwho" role="radiogroup" aria-label="Pour qui ?">
          <div className="fw-list">
            {people.map(p => (
              <button key={p.id} type="button" role="radio" aria-checked={partner.id === p.id} className={`fw${partner.id === p.id ? ' on' : ''}`} onClick={() => setDraft(d => ({ ...d, to: p.id }))}>
                <Avatar user={p} size={30} /><span>{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="f" htmlFor="mt">Que faut-il récupérer ?</label>
      <div className="withmic">
        <textarea className="in" id="mt" rows={2} maxLength={MAX} required placeholder="Ex. : le colis au nom de Léa" value={what} onChange={e => write(e.target.value)} />
        <MicButton dict={dict} label="Dicter la mission" />
      </div>
      {dict?.on && <p className="small listening"><span className="dotpulse" /> Je t'écoute… parle normalement</p>}
      {dict?.err && <p className="err small">{dict.err}</p>}

      <p className="f" id="mw">Où ?</p>
      {draft.pos ? (
        <div className="place set">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg>
          <span>{draft.address || 'Point choisi sur la carte'}</span>
          <button type="button" className="link" onClick={() => setDraft(d => ({ ...d, pos: null, address: '' }))}>Changer</button>
        </div>
      ) : (<>
        <div className="inline">
          <input className="in" type="search" enterKeyHint="search" placeholder="Magasin ou adresse" value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') search(e); }} aria-labelledby="mw" />
          <button type="button" className="btn ghost" onClick={search} disabled={searching || q.trim().length < 3}>{searching ? '…' : 'Chercher'}</button>
        </div>
        {err && <p className="muted" role="alert">{err}</p>}
        {results?.length > 0 && (
          <div className="results">
            {results.map((r, i) => (
              <button type="button" key={i} className="result" onClick={() => { onPlace({ lat: r.lat, lng: r.lng }, r.label); setResults(null); setQ(''); }}>
                <b>{r.label}</b><small>{r.detail}</small>
              </button>
            ))}
          </div>
        )}
        <div className="row tight">
          <button type="button" className="btn ghost" onClick={onPickMap}>Toucher la carte</button>
          <button type="button" className="btn ghost" disabled={!geo.pos} onClick={() => onPlace(geo.pos)}>Ma position</button>
        </div>
      </>)}

      <div className="row send"><button className="btn" type="submit" disabled={!ready || busy}>Envoyer la mission à {partner.name}</button></div>
    </form>
  );
}
