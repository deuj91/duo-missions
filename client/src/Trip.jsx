import { useEffect, useRef, useState } from 'react';
import { api, fmtKm } from './lib.js';

/* "Je rentre": a trip shared with chosen people, with a live arrival time; "bien arrivé·e" in one tap */

const MODES = [['walk', '🚶', 'À pied'], ['bike', '🚲', 'Vélo'], ['car', '🚗', 'Voiture'], ['transit', '🚌', 'Bus']];
const hhmm = iso => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const mins = iso => Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60000));

const here = () => new Promise((ok, ko) => {
  if (!navigator.geolocation) { ko(new Error('Position indisponible sur ce téléphone')); return; }
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
    e => ko(new Error(e.code === 1 ? 'Active ta localisation pour partager ton trajet' : 'Position introuvable, réessaie dehors')), { enableHighAccuracy: true, timeout: 15000, maximumAge: 20000 });
});

/* who to tell: the couple (ticked by default), friends, circles */
function Who({ c, people, setPeople, circles, setCircles }) {
  const all = [...(c.partner ? [{ ...c.partner, couple: true }] : []), ...c.friends];
  const tog = (list, set, id) => set(list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  return (
    <>
      <p className="state">Qui prévenir ?</p>
      <ul className="pick">
        {all.map(p => <li key={p.id}><label><input type="checkbox" checked={people.includes(p.id)} onChange={() => tog(people, setPeople, p.id)} /> {p.name}{p.couple ? ' 💞' : ''}</label></li>)}
        {c.circles.map(g => <li key={g.id}><label><input type="checkbox" checked={circles.includes(g.id)} onChange={() => tog(circles, setCircles, g.id)} /> {g.emoji || '👥'} {g.name} <small className="muted">(cercle)</small></label></li>)}
      </ul>
    </>
  );
}

export function TripForm({ c, busyAct, onDone }) {
  const [people, setPeople] = useState(c.partner ? [c.partner.id] : []);
  const [circles, setCircles] = useState([]);
  const [mode, setMode] = useState('car');
  const [dest, setDest] = useState(c.home ? 'home' : 'place');
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [place, setPlace] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const setHome = async () => {
    setErr('');
    try { const p = await here(); if (await busyAct(() => api('PUT', '/me/home', p), ['Maison enregistrée 🏠', 'Ta position actuelle'])) setDest('home'); } catch (e) { setErr(e.message); }
  };
  const search = async e => {
    e.preventDefault(); setErr('');
    try { const p = await here(); const d = await api('GET', `/places/search?q=${encodeURIComponent(q.trim())}&lat=${p.lat.toFixed(5)}&lng=${p.lng.toFixed(5)}`); setFound(d.places); if (!d.places.length) setErr('Aucun lieu trouvé'); } catch (e2) { setErr(e2.message); }
  };
  return (
    <div className="pp-form trip-form">
      <p className="state">Où vas-tu ?</p>
      <div className="opicks" role="radiogroup" aria-label="Destination">
        <button type="button" role="radio" aria-checked={dest === 'home'} className={`chip${dest === 'home' ? ' on' : ''}`} onClick={() => (c.home ? setDest('home') : setHome())}>🏠 Maison</button>
        <button type="button" role="radio" aria-checked={dest === 'place'} className={`chip${dest === 'place' ? ' on' : ''}`} onClick={() => setDest('place')}>📍 Un autre lieu</button>
      </div>
      {!c.home && <p className="muted small">Pas encore de maison : touche « Maison » quand tu y es, elle sera enregistrée ici.</p>}
      {c.home && dest === 'home' && <button className="link" onClick={setHome}>Ma maison a changé : l'enregistrer ici</button>}
      {dest === 'place' && (place ? (
        <p className="state">📍 <b>{place.name}</b> <button className="link" onClick={() => setPlace(null)}>changer</button></p>
      ) : (
        <form className="inline" onSubmit={search}>
          <input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="Gare, resto, chez Sam…" aria-label="Chercher la destination" />
          <button className="btn sm" disabled={q.trim().length < 2}>Chercher</button>
        </form>
      ))}
      {dest === 'place' && !place && found?.length > 0 && (
        <ul className="members">{found.slice(0, 5).map(f => (
          <li key={f.gid}><span className="pp-tx"><b>{f.name}</b><small>{f.address} · {fmtKm(f.dist / 1000)}</small></span><button className="btn sm ghost" onClick={() => setPlace({ name: f.name, lat: f.lat, lng: f.lng })}>Choisir</button></li>
        ))}</ul>
      )}
      <p className="state">Comment ?</p>
      <div className="opicks" role="radiogroup" aria-label="Moyen de transport">
        {MODES.map(([k, e, l]) => <button type="button" key={k} role="radio" aria-checked={mode === k} className={`chip${mode === k ? ' on' : ''}`} onClick={() => setMode(k)}>{e} {l}</button>)}
      </div>
      <Who c={c} people={people} setPeople={setPeople} circles={circles} setCircles={setCircles} />
      {err && <p className="err small" role="alert">{err}</p>}
      <div className="row">
        <button className="btn" disabled={busy || (!people.length && !circles.length) || (dest === 'home' ? !c.home : !place)} onClick={async () => {
          setErr(''); setBusy(true);
          try {
            const from = await here();
            const r = await busyAct(() => api('POST', '/trips', { dest: dest === 'home' ? 'home' : place, mode, people, circles, from }), ['C\'est parti 🚀', 'Ils suivent ton arrivée en direct']);
            if (r) onDone();
          } catch (e) { setErr(e.message); } finally { setBusy(false); }
        }}>Partager mon trajet</button>
      </div>
      <p className="muted small">Ta position est envoyée seulement pendant le trajet, tant que Loove est ouverte (même appli fermée avec l'appli iPhone).</p>
    </div>
  );
}

export function ArrivedForm({ c, busyAct, onDone }) {
  const [people, setPeople] = useState(c.partner ? [c.partner.id] : []);
  const [circles, setCircles] = useState([]);
  const [where, setWhere] = useState('');
  return (
    <div className="pp-form">
      <Who c={c} people={people} setPeople={setPeople} circles={circles} setCircles={setCircles} />
      <input className="in" maxLength={60} placeholder="Où ? (facultatif, ex. : à la maison)" value={where} onChange={e => setWhere(e.target.value)} aria-label="Où es-tu arrivé·e" />
      <div className="row"><button className="btn" disabled={!people.length && !circles.length} onClick={async () => {
        if (await busyAct(() => api('POST', '/arrived', { people, circles, where: where.trim() }), ['Ils savent que tu es bien arrivé·e ✅', ''])) onDone();
      }}>✅ Prévenir</button></div>
    </div>
  );
}

/* the bar at the top while a trip is going on (mine, or someone I follow) */
export function TripBar({ state, reload, toast }) {
  const trips = state.circle?.trips || [];
  const me = state.me;
  const [, tick] = useState(0);
  const [hide, setHide] = useState(() => new Set());
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 30_000); return () => clearInterval(t); }, []);
  const name = id => (state.partner?.id === id ? state.partner.name : null) || state.circle.friends?.find(f => f.id === id)?.name || state.circle.people?.[id]?.name || '';
  const shown = trips.filter(t => !hide.has(t.id) && (t.status === 'active' || (t.status === 'arrived' && t.by !== me.id)));
  if (!shown.length) return null;
  return (
    <div className="tripbars" aria-live="polite">
      {shown.slice(0, 2).map(t => {
        const mine = t.by === me.id;
        const home = t.dest.name === 'Maison';
        if (t.status === 'arrived') {
          return (
            <div key={t.id} className="tripbar done" data-testid="trip">
              <span>✅ <b>{name(t.by)}</b> est bien arrivé·e {home ? 'à la maison' : `à ${t.dest.name}`}</span>
              <button className="xbtn sm" onClick={() => setHide(h => new Set(h).add(t.id))} aria-label="Masquer">×</button>
            </div>
          );
        }
        const eta = t.etaAt ? `arrivée ~${hhmm(t.etaAt)}${mins(t.etaAt) <= 60 ? ` (${mins(t.etaAt)} min)` : ''}` : 'en route';
        return (
          <div key={t.id} className="tripbar" data-testid="trip">
            <span className="tb-ic" aria-hidden="true">{MODES.find(m => m[0] === t.mode)?.[1] || '🚗'}</span>
            <span className="tb-tx">
              <b>{mine ? `Tu ${home ? 'rentres' : `vas à ${t.dest.name}`}` : `${name(t.by)} ${home ? 'rentre' : `va à ${t.dest.name}`}`}</b>
              <small>{eta}{t.dist != null ? ` · ${fmtKm(t.dist / 1000)}` : ''}</small>
            </span>
            {mine ? (<>
              <button className="btn sm" onClick={() => api('POST', `/trips/${t.id}/arrived`).then(reload).then(() => toast('Bien arrivé·e ✅', 'Ils sont prévenus')).catch(e => toast(e.message, '', 'bad'))}>Arrivé·e</button>
              <button className="btn sm ghost" onClick={() => api('POST', `/trips/${t.id}/cancel`).then(reload).catch(e => toast(e.message, '', 'bad'))}>Arrêter</button>
            </>) : <button className="btn sm ghost" onClick={() => window.dispatchEvent(new CustomEvent('dm-focus-user', { detail: { id: t.by, trip: t } }))}>Voir</button>}
          </div>
        );
      })}
    </div>
  );
}

/* without the map (no couple yet): still send the position while my own trip goes on */
export function useTripSender(state) {
  const active = (state?.circle?.trips || []).some(t => t.by === state.me.id && t.status === 'active');
  const last = useRef(0);
  useEffect(() => {
    if (!active || !navigator.geolocation) return undefined;
    const id = navigator.geolocation.watchPosition(p => {
      if (Date.now() - last.current < 8000) return;
      last.current = Date.now();
      api('PUT', '/location', { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }).catch(() => {});
    }, () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);
}
