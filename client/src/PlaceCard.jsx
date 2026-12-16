import { useEffect, useState } from 'react';
import { distanceKm, fmtKm, navApps, store, reverseStreetTown, browserApps } from './lib.js';
import { PLACE_TYPES, googleUrl } from './places.js';

/** Sheet for a good address tapped on the map: Google page in the browser of your choice, route, or make it a mission. */
export default function PlaceCard({ place, myPos, partner, onClose, onMission }) {
  const t = PLACE_TYPES[place.type] || PLACE_TYPES.restaurant;
  const [step, setStep] = useState(null); // null | 'nav' | 'web'
  const [where, setWhere] = useState({ street: '', town: '' });
  useEffect(() => {
    setStep(null); setWhere({ street: '', town: '' });
    let live = true;
    reverseStreetTown(place).then(a => { if (live) setWhere(a); });
    return () => { live = false; };
  }, [place.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const km = distanceKm(myPos, place);
  const title = place.name || t.label;
  const web = googleUrl(place, where.town);
  const line = [where.street, where.town].filter(Boolean).join(', ');
  return (
    <article className="mcard placecard" aria-label={`Adresse : ${title}`} style={{ '--pc': t.color }}>
      <button className="x" onClick={onClose} aria-label="Fermer">×</button>
      <div className="mhead">
        <span className="ini placeico" style={{ background: t.color }} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill={t.mode === 'fill' ? '#fff' : 'none'} stroke={t.mode === 'fill' ? 'none' : '#fff'} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d={t.path} /></svg>
        </span>
        <h3>{title}</h3>
      </div>
      <p className="addr"><span className="ptype">{t.label}</span><span>{line || ' '}</span>{km != null && <b className="km">{fmtKm(km)}</b>}</p>
      {step === 'nav' ? (
        <div className="navpick" role="group" aria-label="Ouvrir l'itinéraire avec">
          <p className="state">Itinéraire avec :</p>
          <div className="navapps">
            {navApps().map((a, i) => (
              <a key={a.id} className={`btn${i ? ' ghost' : ''}`} href={a.url(place)} target="_blank" rel="noreferrer"
                onClick={() => { store.set('dm_nav', a.id); setStep(null); }}>{a.label}</a>
            ))}
          </div>
          <button className="more" onClick={() => setStep(null)}>Annuler</button>
        </div>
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
        <div className="row">
          <button className="btn ghost" onClick={() => setStep('nav')}>Itinéraire</button>
          <button className="btn ghost gbtn" onClick={() => setStep('web')}>
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5z" /><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23.5z" /><path fill="#FBBC05" d="M5.6 14.2a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4z" /><path fill="#EA4335" d="M12 5.1c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3C6.5 7.1 9 5.1 12 5.1z" /></svg>
            Voir sur Google
          </button>
        </div>
        <div className="row"><button className="btn" onClick={() => onMission(place)}>Mission ici pour {partner.name}</button></div>
      </>)}
    </article>
  );
}
