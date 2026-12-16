import { useEffect, useState } from 'react';
import { distanceKm, fmtKm, navApps, store } from './lib.js';
import { PLACE_TYPES, googleUrl } from './places.js';

/** Small sheet for a good address tapped on the map: go there, look it up, or make it a mission. */
export default function PlaceCard({ place, myPos, partner, onClose, onMission }) {
  const t = PLACE_TYPES[place.type] || PLACE_TYPES.restaurant;
  const [nav, setNav] = useState(false);
  useEffect(() => setNav(false), [place.id]);
  const km = distanceKm(myPos, place);
  const title = place.name || t.label;
  return (
    <article className="mcard placecard" aria-label={`Adresse : ${title}`}>
      <button className="x" onClick={onClose} aria-label="Fermer">×</button>
      <div className="mhead">
        <span className="ini placeico" style={{ background: t.color }} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill={t.mode === 'fill' ? '#fff' : 'none'} stroke={t.mode === 'fill' ? 'none' : '#fff'} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d={t.path} /></svg>
        </span>
        <h3>{title}</h3>
      </div>
      <p className="addr"><span>{t.label}{place.name ? '' : ' (sans nom)'}</span>{km != null && <b className="km">{fmtKm(km)}</b>}</p>
      {nav ? (
        <div className="navpick" role="group" aria-label="Ouvrir l'itinéraire avec">
          <div className="navapps">
            {navApps().map((a, i) => (
              <a key={a.id} className={`btn${i ? ' ghost' : ''}`} href={a.url(place)} target="_blank" rel="noreferrer"
                onClick={() => { store.set('dm_nav', a.id); setNav(false); }}>{a.label}</a>
            ))}
          </div>
          <button className="more" onClick={() => setNav(false)}>Annuler</button>
        </div>
      ) : (<>
        <div className="row">
          <button className="btn ghost" onClick={() => setNav(true)}>Itinéraire</button>
          <button className="btn" onClick={() => onMission(place)}>Mission ici pour {partner.name}</button>
        </div>
        <a className="more gl" href={googleUrl(place)} target="_blank" rel="noreferrer">Avis et horaires sur Google Maps ›</a>
      </>)}
    </article>
  );
}
