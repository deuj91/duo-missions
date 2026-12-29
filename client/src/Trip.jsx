import { useEffect, useRef, useState } from 'react';
import { currentDuoId } from './DuoPick.jsx';
import { TaxiRow } from './Taxi.jsx';
import { api, fmtKm } from './lib.js';
import { isNative, backgroundLocation } from './native.js';
import PlacePick from './PlacePick.jsx';
import { readBattery, batteryLabel } from './battery.js';

/* "Je rentre": a trip shared with chosen people, with a live arrival time; "bien arrivé·e" in one tap */

const MODES = [['walk', '🚶', 'À pied'], ['bike', '🚲', 'Vélo'], ['car', '🚗', 'Voiture'], ['transit', '🚌', 'Bus'], ['taxi', '🚕', 'Taxi']];
const hhmm = iso => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const mins = iso => Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60000));

export const here = (why = 'partager ton trajet') => new Promise((ok, ko) => {
  if (!navigator.geolocation) { ko(new Error('Position indisponible sur ce téléphone')); return; }
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) }),
    e => ko(new Error(e.code === 1 ? `Active ta localisation pour ${why}` : 'Position introuvable, réessaie dehors')), { enableHighAccuracy: true, timeout: 15000, maximumAge: 15000 });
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

export function TripForm({ c, busyAct, onDone, toast }) {
  const [people, setPeople] = useState(() => { const d = currentDuoId(); return d && (c.byId?.[d] || c.partner?.id === d) ? [d] : c.partner ? [c.partner.id] : []; });
  const [circles, setCircles] = useState([]);
  const [mode, setMode] = useState('car');
  const [dest, setDest] = useState('home'); // "je rentre": home first, even before it is set (it is chosen right there)
  const [place, setPlace] = useState(null);
  const [homeEdit, setHomeEdit] = useState(!c.home); // choosing where home is (no home yet, or "modifier")
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const saveHome = async p => {
    setErr('');
    if (await busyAct(() => api('PUT', '/me/home', { lat: p.lat, lng: p.lng }), ['Maison enregistrée 🏠', p.here ? 'Ta position actuelle' : p.name])) { setHomeEdit(false); setDest('home'); }
  };
  return (
    <div className="pp-form trip-form">
      <p className="state">Où vas-tu ?</p>
      <div className="opicks" role="radiogroup" aria-label="Destination">
        <button type="button" role="radio" aria-checked={dest === 'home'} className={`chip${dest === 'home' ? ' on' : ''}`} onClick={() => setDest('home')}>🏠 Maison</button>
        <button type="button" role="radio" aria-checked={dest === 'place'} className={`chip${dest === 'place' ? ' on' : ''}`} onClick={() => setDest('place')}>📍 Un autre lieu</button>
      </div>
      {dest === 'home' && (homeEdit || !c.home ? (
        <div className="home-pick">
          <p className="state">{c.home ? 'Où est ta maison maintenant ?' : 'Où est ta maison ?'}</p>
          <PlacePick label="ta maison" hereText="📍 J'y suis" searchHint="Ton adresse (ex. : 12 rue des Lilas, Nicosie)" around={c.home || undefined} onPick={saveHome} />
          {c.home && <button className="link" onClick={() => setHomeEdit(false)}>Garder l'adresse actuelle</button>}
        </div>
      ) : (
        <p className="state">🏠 <b>Maison enregistrée</b> <button className="link" onClick={() => setHomeEdit(true)}>modifier l'adresse</button></p>
      ))}
      {dest === 'place' && (place ? (
        <p className="state">📍 <b>{place.name}</b> <button className="link" onClick={() => setPlace(null)}>changer</button></p>
      ) : (
        <>{(c.zones?.mine || []).filter(z => z.kind !== 'maison').length > 0 && (
          <div className="opicks" aria-label="Mes lieux">
            {c.zones.mine.filter(z => z.kind !== 'maison').map(z => <button type="button" key={z.id} className="chip" onClick={() => setPlace({ name: z.name, lat: z.lat, lng: z.lng })}>{z.emoji} {z.name}</button>)}
          </div>
        )}
        <PlacePick label="la destination" hereText={null} searchHint="Gare, resto, adresse…" around={c.home || undefined} onPick={p => setPlace({ name: p.name, lat: p.lat, lng: p.lng })} /></>
      ))}
      <p className="state">Comment ?</p>
      <div className="opicks" role="radiogroup" aria-label="Moyen de transport">
        {MODES.map(([k, e, l]) => <button type="button" key={k} role="radio" aria-checked={mode === k} className={`chip${mode === k ? ' on' : ''}`} onClick={() => setMode(k)}>{e} {l}</button>)}
      </div>
      {mode === 'taxi' && (dest === 'home' ? (c.home && !homeEdit) : place) && (
        <TaxiRow place={dest === 'home' ? { lat: c.home.lat, lng: c.home.lng, name: 'Maison', address: c.home.address } : place} toast={toast} label="Commander le taxi" />
      )}
      <Who c={c} people={people} setPeople={setPeople} circles={circles} setCircles={setCircles} />
      {err && <p className="err small" role="alert">{err}</p>}
      <div className="row">
        <button className="btn" disabled={busy || (!people.length && !circles.length) || (dest === 'home' ? !c.home || homeEdit : !place)} onClick={async () => {
          setErr(''); setBusy(true);
          try {
            const p = await here();
            const r = await busyAct(() => api('POST', '/trips', { dest: dest === 'home' ? 'home' : place, mode, people, circles, from: { lat: p.lat, lng: p.lng } }), ['C\'est parti 🚀', 'Ils suivent ton arrivée en direct']);
            if (r) onDone();
          } catch (e) { setErr(e.message); } finally { setBusy(false); }
        }}>Partager mon trajet</button>
      </div>
      <p className="muted small">📡 Ton arrivée est confirmée <b>uniquement par ta position GPS</b>, quand tu es sur place : pas de bouton « arrivé ».
        {isNative() ? ' Le suivi continue même appli fermée.' : ' Dans le navigateur, garde Balisou ouverte pendant le trajet (l\'écran reste allumé) : un iPhone coupe la position des sites fermés.'}</p>
    </div>
  );
}

export function ArrivedForm({ c, busyAct, onDone }) {
  const [people, setPeople] = useState(() => { const d = currentDuoId(); return d && (c.byId?.[d] || c.partner?.id === d) ? [d] : c.partner ? [c.partner.id] : []; });
  const [circles, setCircles] = useState([]);
  const [where, setWhere] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="pp-form">
      <Who c={c} people={people} setPeople={setPeople} circles={circles} setCircles={setCircles} />
      <input className="in" maxLength={60} placeholder="Où ? (facultatif, ex. : à la maison)" value={where} onChange={e => setWhere(e.target.value)} aria-label="Où es-tu arrivé·e" />
      {err && <p className="err small" role="alert">{err}</p>}
      <div className="row"><button className="btn" disabled={busy || (!people.length && !circles.length)} onClick={async () => {
        setErr(''); setBusy(true);
        try {
          const p = await here('confirmer où tu es');
          if (await busyAct(() => api('POST', '/arrived', { people, circles, where: where.trim(), ...p }), ['Ils savent que tu es bien arrivé·e ✅', 'Ta position GPS est jointe'])) onDone();
        } catch (e) { setErr(e.message); } finally { setBusy(false); }
      }}>{busy ? 'Position…' : '✅ Prévenir'}</button></div>
      <p className="muted small">📍 Ta position GPS du moment est jointe : ils voient où tu es vraiment arrivé·e.</p>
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
  const shown = trips.filter(t => !hide.has(t.id) && (t.status === 'active' || t.by !== me.id || t.status === 'expired'));
  if (!shown.length) return null;
  return (
    <div className="tripbars" aria-live="polite">
      {shown.slice(0, 2).map(t => {
        const mine = t.by === me.id;
        const home = t.dest.name === 'Maison';
        if (t.status !== 'active') {
          const where = home ? 'à la maison' : `à ${t.dest.name}`;
          const txt = t.status === 'arrived' ? <>✅ <b>{name(t.by)}</b> est bien arrivé·e {where} <small>· GPS {t.endedAt ? hhmm(t.endedAt) : ''}</small></>
            : t.status === 'expired' ? <>⚠️ {mine ? <>Ton arrivée {where} n'a pas pu être confirmée</> : <>Arrivée de <b>{name(t.by)}</b> {where} non confirmée</>}</>
              : <>⏹️ <b>{name(t.by)}</b> a arrêté son trajet (arrivée non confirmée)</>;
          return (
            <div key={t.id} className={`tripbar done${t.status === 'arrived' ? '' : ' warn'}`} data-testid="trip">
              <span>{txt}</span>
              <button className="xbtn sm" onClick={() => setHide(h => new Set(h).add(t.id))} aria-label="Masquer">×</button>
            </div>
          );
        }
        const quiet = t.lost || (t.at && Date.now() - Date.parse(t.at) > 3 * 60_000);
        const since = t.at ? Math.round((Date.now() - Date.parse(t.at)) / 60000) : null;
        const eta = t.etaAt ? `arrivée ~${hhmm(t.etaAt)}${mins(t.etaAt) <= 60 ? ` (${mins(t.etaAt)} min)` : ''}` : 'en route';
        return (
          <div key={t.id} className="tripbar" data-testid="trip">
            <span className="tb-ic" aria-hidden="true">{MODES.find(m => m[0] === t.mode)?.[1] || '🚗'}</span>
            <span className="tb-tx">
              <b>{mine ? `Tu ${home ? 'rentres' : `vas à ${t.dest.name}`}` : `${name(t.by)} ${home ? 'rentre' : `va à ${t.dest.name}`}`}</b>
              <small>{eta}{t.dist != null ? ` · ${fmtKm(t.dist / 1000)}` : ''}{!mine && t.battery ? ` · ${batteryLabel(t.battery)}` : ''}</small>
              {quiet ? <small className="tb-lost">📡 {mine ? 'Position non reçue : garde Balisou ouverte' : `Signal perdu${since ? ` depuis ${since} min` : ''}`}</small>
                : <small className="tb-gps">📡 Arrivée confirmée par GPS</small>}
            </span>
            {mine ? (<>
              <button className="btn sm" data-testid="trip-link" onClick={async () => {
                try {
                  const l = await api('POST', `/trips/${t.id}/link`);
                  const text = `Suis mon trajet en direct (Balisou, valable 2 h) : ${l.url}`;
                  if (navigator.share) await navigator.share({ title: 'Mon trajet en direct', text, url: l.url }).catch(() => {});
                  else { await navigator.clipboard?.writeText(l.url).catch(() => {}); toast('Lien de suivi copié 🔗', 'Envoie-le par SMS ou WhatsApp : il marche 2 h, sans l\'app'); }
                  window.dispatchEvent(new CustomEvent('dm-trip-link', { detail: l.url }));
                } catch (e) { toast(e.message, '', 'bad'); }
              }}>🔗 Lien de suivi</button>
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
  const active = (state?.circle?.trips || []).some(t => t.by === state.me.id && t.status === 'active')
    || (state?.circle?.sos || []).some(x => x.by === state.me.id && x.status === 'active');
  const shareBat = state?.me?.shareBattery !== false;
  const last = useRef(0);
  useEffect(() => {
    if (!active || !navigator.geolocation) return undefined;
    const id = navigator.geolocation.watchPosition(p => {
      if (Date.now() - last.current < 8000) return;
      last.current = Date.now();
      const pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
      (shareBat ? readBattery() : Promise.resolve(null)).then(b => api('PUT', '/location', { ...pos, ...(b || {}) })).catch(() => {});
    }, () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [active, shareBat]);
  useTripKeepAlive(active);
}

/* while my trip goes on: the iPhone app keeps following in the background; in a browser the screen stays on (else the phone stops the position) */
export function useTripKeepAlive(active, keepBackground = false) {
  useEffect(() => {
    if (!active) return undefined;
    backgroundLocation(true).catch(() => {});
    let lock = null, dead = false;
    const take = async () => {
      if (dead || isNative() || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
      try { lock = await navigator.wakeLock.request('screen'); } catch { /* refused: low battery… */ }
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      dead = true; document.removeEventListener('visibilitychange', take); lock?.release().catch(() => {});
      if (!keepBackground) backgroundLocation(false).catch(() => {});
    };
  }, [active, keepBackground]);
}
