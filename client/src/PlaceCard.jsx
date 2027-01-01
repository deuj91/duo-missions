import { on as shows } from '../../shared/features.js';
import { useEffect, useState } from 'react';
import { OrderButton } from './Delivery.jsx';
import { TaxiRow } from './Taxi.jsx';
import { distanceKm, fmtKm, navApps, store, reverseStreetTown, browserApps, api } from './lib.js';
import { PLACE_TYPES, googleUrl, nearbyPhotos } from './places.js';
import { openState, weekLines } from '../../shared/hours.js';
import { OfferForm, MenuInfo } from './Offers.jsx';
import { MENU_TYPES } from '../../shared/menu.js';

// Google photos of the place, through our server (only if the server has a Google key; otherwise not asked again)
let photosOff = false;
const photoCache = new Map();
function usePlacePhotos(place) {
  const [data, setData] = useState(null);
  useEffect(() => {
    setData(null);
    let live = true;
    const ac = new AbortController();
    // no Google photos: free photos taken right around the place (Wikimedia Commons), clearly labelled as such
    const fallback = (g = {}) => nearbyPhotos(place, ac.signal)
      .then(ph => { if (live) setData({ source: 'commons', photos: ph, hours: g.hours || null, menu: g.menu || null }); })
      .catch(() => { if (live) setData({ source: 'none', photos: [], hours: g.hours || null, menu: g.menu || null }); });
    const withMenu = MENU_TYPES.has(place.type); // restaurants, bars, cafés: what they serve
    const k = `${place.name}|${place.lat.toFixed(4)}|${place.lng.toFixed(4)}`;
    if (photosOff || !place.name) fallback();
    else if (photoCache.has(k)) { const d = photoCache.get(k); if (d.found && d.photos.length) setData({ source: 'google', ...d }); else fallback(d); }
    else {
      api('GET', `/places/photos?name=${encodeURIComponent(place.name)}&lat=${place.lat}&lng=${place.lng}${withMenu ? '&menu=1' : ''}`)
        .then(d => { photoCache.set(k, d); if (!live) return; if (d.found && d.photos.length) setData({ source: 'google', ...d }); else fallback(d); })
        .catch(e => { if (e.status === 404) photosOff = true; if (live) fallback(); });
    }
    return () => { live = false; ac.abort(); };
  }, [place.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}

/** Sheet for a good address tapped on the map: Google page in the browser of your choice, route, or make it a mission. */
// the time the app suggests for a date, by kind of place (tomorrow if that time has passed)
export function suggestTime(type, now = new Date()) {
  const at = { bar: [20, 30], cinema: [20, 30], restaurant: [20, 0], fastfood: [19, 30], cafe: [16, 0], icecream: [16, 30] }[type];
  const d = new Date(now);
  if (!at) { d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 2); return d; }
  d.setHours(at[0], at[1], 0, 0);
  if (d.getTime() < now.getTime() + 30 * 60_000) d.setDate(d.getDate() + 1);
  return d;
}
const toLocalInput = d => {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function PlaceCard({ place, myPos, partner, onClose, onMission, onDate, onOffer, onStreet, onSave, saved, busy, toast }) {
  if (!partner?.id) { onDate = null; onOffer = null; }
  if (!shows('services')) onOffer = null; // rendez-vous and errands are for a couple
  const t = PLACE_TYPES[place.type] || PLACE_TYPES.restaurant;
  const [step, setStep] = useState(null); // null | 'nav' | 'web' | 'photos' | 'date'
  const [when, setWhen] = useState('');
  const [dnote, setDnote] = useState('');
  const gp = usePlacePhotos(place);
  const [zoom, setZoom] = useState(null);
  useEffect(() => setZoom(null), [place.id]);
  const [where, setWhere] = useState({ street: '', town: '' });
  useEffect(() => {
    setStep(null); setWhere({ street: '', town: '' }); setWhen(''); setDnote('');
    let live = true;
    reverseStreetTown(place).then(a => { if (live) setWhere(a); });
    return () => { live = false; };
  }, [place.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const km = distanceKm(myPos, place);
  const title = place.name || t.label;
  const web = googleUrl(place, where.town);
  const [noPhoto, setNoPhoto] = useState(false);
  useEffect(() => setNoPhoto(false), [place.id]);
  const line = [where.street, where.town].filter(Boolean).join(', ') || place.address || '';
  const hours = place.hours || gp?.hours || null;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(i); }, []);
  const open = openState(hours, now);
  const [week, setWeek] = useState(false);
  useEffect(() => setWeek(false), [place.id]);
  return (
    <article className="mcard placecard" aria-label={`Adresse : ${title}`} style={{ '--pc': t.color }}>
      {onSave && !place.mine && (
        <button className={`pc-star${saved ? ' on' : ''}`} disabled={busy || saved} onClick={() => onSave({ ...place, name: title })}
          aria-label={saved ? 'Dans mes lieux' : 'Enregistrer dans mes lieux'} title={saved ? 'Dans mes lieux' : 'Enregistrer dans mes lieux'}><svg width="20" height="20" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg></button>
      )}
      <button className="x" onClick={onClose} aria-label="Fermer">×</button>
      <div className="mhead">
        <span className="ini placeico" style={{ background: t.color }} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill={t.mode === 'fill' ? '#fff' : 'none'} stroke={t.mode === 'fill' ? 'none' : '#fff'} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d={t.path} /></svg>
        </span>
        <h3>{title}</h3>
      </div>
      <p className="addr"><span className="ptype">{t.label}</span><span>{line || ' '}</span>{km != null && <b className="km">{fmtKm(km)}</b>}</p>
      {open ? (
        <div className="hours">
          <button className={`hnow ${open.open ? (open.soon ? 'soon' : 'open') : 'closed'}`} aria-expanded={week} onClick={() => setWeek(w => !w)} data-testid="hours">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            <span>{open.label}</span><small aria-hidden="true">{week ? '▴' : '▾'}</small>
          </button>
          {week && <ul className="hweek">{weekLines(hours, now).map(l => <li key={l.text} className={l.today ? 'today' : ''}>{l.text.replace(/^./, c => c.toUpperCase())}</li>)}</ul>}
        </div>
      ) : gp != null && gp.source === 'google' && <p className="hours small muted">Horaires non indiqués sur Google</p>}
      {MENU_TYPES.has(place.type) && gp?.menu && step !== 'offer' && <MenuInfo menu={gp.menu} />}
      {gp == null ? <div className="gphotos"><div className="gstrip loading" aria-label="Chargement des photos"><span /><span /></div></div>
        : gp.photos.length > 0 && (
        <div className="gphotos" data-source={gp.source}>
          <div className="gstrip" aria-label={gp.source === 'google' ? `Photos de ${title}` : `Photos prises autour de ${title}`}>
            {gp.photos.map((ph, i) => (
              <button key={ph.url} className="gph" onClick={() => setZoom(i)} aria-label={`Agrandir la photo ${i + 1}`}>
                <img src={ph.url} alt={`${title}, photo ${i + 1}`} loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.parentElement.hidden = true; }} />
              </button>
            ))}
          </div>
          <p className="gmeta">
            {gp.source === 'google' && gp.rating != null && <span className="grate">★ {String(gp.rating).replace('.', ',')}{gp.reviews ? <small> ({gp.reviews} avis)</small> : null}</span>}
            <small className="muted">{gp.source === 'google'
              ? `Google${gp.photos.some(p => p.by) ? ` · Photos : ${[...new Set(gp.photos.map(p => p.by).filter(Boolean))].join(', ')}` : ''}`
              : 'Photos prises autour du lieu · Wikimedia Commons'}</small>
          </p>
        </div>
      )}
      {noPhoto && <p className="small muted nophoto" role="status">Pas encore de photo de ce lieu dans Balisou.</p>}
      {zoom != null && gp?.photos[zoom] && (
        <div className="gzoom" role="dialog" aria-modal="true" aria-label="Photo" onClick={() => setZoom(null)}>
          <img src={gp.photos[zoom].url.replace(/\/(\d+)px-/, '/1280px-')} alt={`${title}, photo ${zoom + 1}`} referrerPolicy="no-referrer"
            onError={e => { if (!e.currentTarget.dataset.small) { e.currentTarget.dataset.small = '1'; e.currentTarget.src = gp.photos[zoom].url; } }} />
          <p>{[gp.photos[zoom].by, gp.photos[zoom].license].filter(Boolean).join(' · ')}{gp.source === 'commons' ? ' · Wikimedia Commons' : ' · Google'}</p>
          <div className="gzoom-nav">
            <button className="btn ghost sm" disabled={zoom === 0} onClick={e => { e.stopPropagation(); setZoom(zoom - 1); }} aria-label="Photo précédente">‹</button>
            <button className="btn sm" onClick={() => setZoom(null)}>Fermer</button>
            <button className="btn ghost sm" disabled={zoom >= gp.photos.length - 1} onClick={e => { e.stopPropagation(); setZoom(zoom + 1); }} aria-label="Photo suivante">›</button>
          </div>
        </div>
      )}
      {step === 'nav' ? (
        <div className="navpick" role="group" aria-label="Ouvrir l'itinéraire avec">
          <p className="state">Itinéraire avec :</p>
          <div className="navapps">
            {navApps().map((a, i) => (
              <a key={a.id} className={`btn${i ? ' ghost' : ''}`} href={a.url(place)} target="_blank" rel="noreferrer"
                onClick={() => { store.set('dm_nav', a.id); setStep(null); }}>{a.label}</a>
            ))}
          </div>
          <TaxiRow place={{ ...place, name: title }} toast={toast} />
          <button className="more" onClick={() => setStep(null)}>Annuler</button>
        </div>
      ) : step === 'date' ? (
        <form className="dateform" onSubmit={async e => { e.preventDefault(); if (await onDate({ place: title, type: place.type, lat: place.lat, lng: place.lng, at: new Date(when).toISOString(), note: dnote.trim() })) setStep(null); }}>
          <p className="state">Proposer un rendez-vous à {partner.name}</p>
          <label className="f" htmlFor="dwhen">Quand ? (proposé par Balisou, modifiable)</label>
          <input className="in" id="dwhen" type="datetime-local" value={when} min={toLocalInput(new Date())} onChange={e => setWhen(e.target.value)} required />
          <input className="in" maxLength={140} placeholder="Un petit mot (facultatif)" value={dnote} onChange={e => setDnote(e.target.value)} aria-label="Petit mot" style={{ marginTop: 8 }} />
          {when && Date.parse(when) < Date.now() && <p className="err small">Cette heure est déjà passée.</p>}
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => setStep(null)}>Annuler</button>
            <button className="btn" type="submit" disabled={busy || !when || Date.parse(when) < Date.now()}>Envoyer la proposition</button>
          </div>
        </form>
      ) : step === 'offer' ? (
        <OfferForm place={{ ...place, name: title, menu: gp?.menu || null }} partner={partner} busy={busy} onSend={onOffer} onCancel={() => setStep(null)} />
      ) : step === 'web' ? (
        <div className="navpick" role="group" aria-label="Ouvrir la page Google avec">
          <p className="state">Avis, horaires et photos sur Google, ouvrir avec :</p>
          <div className="navapps webapps">
            {browserApps(web).map((a, i) => (
              <a key={a.id} className={`btn${i ? ' ghost' : ''}`} href={a.url} target="_blank" rel="noreferrer"
                onClick={() => { store.set('dm_browser', a.id); setStep(null); }}>{a.label}</a>
            ))}
          </div>
          <button className="more" onClick={() => setStep(null)}>Annuler</button>
        </div>
      ) : (<>
        <div className="row three">
          <button className="btn ghost" data-testid="go-nav" onClick={() => window.dispatchEvent(new CustomEvent('dm-navigate', { detail: { lat: place.lat, lng: place.lng, name: title } }))}>Itinéraire</button>
          {/* photos open inside the app (never a redirection) */}
          <button className="btn ghost" disabled={gp == null} onClick={() => (gp?.photos.length ? setZoom(0) : setNoPhoto(true))}>{gp == null ? 'Photos…' : `Photos${gp.photos.length ? ` (${gp.photos.length})` : ''}`}</button>
          <button className="btn ghost gbtn" onClick={() => setStep('web')}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5z" /><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23.5z" /><path fill="#FBBC05" d="M5.6 14.2a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4z" /><path fill="#EA4335" d="M12 5.1c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3C6.5 7.1 9 5.1 12 5.1z" /></svg>
            Google
          </button>
        </div>
        <OrderButton place={{ ...place, name: title }} toast={toast} />
        <div className="row">
          {onDate && <button className="btn ghost" onClick={() => { setWhen(toLocalInput(suggestTime(place.type))); setStep('date'); }}>Rendez-vous ici</button>}
          <button className="btn" onClick={() => onMission(place)}>Mission ici</button>
        </div>
        {onOffer && <button className="btn ghost offerbtn" onClick={() => setStep('offer')}>Je passe ici : je lui prends quelque chose ?</button>}
        {onStreet && <button className="btn ghost svrow" onClick={() => onStreet({ ...place, name: title })}>Voir la rue en vraies images</button>}

      </>)}
    </article>
  );
}
