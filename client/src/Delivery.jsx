import { on as shows } from '../../shared/features.js';
import { useState } from 'react';
import { store } from './lib.js';

/* Order from a place through a delivery app chosen by the person (Wolt / Bolt Food / Foody in Cyprus, Uber Eats / Deliveroo in France…).
   Wolt and Uber Eats open their own search for the place's name (the app opens if it is installed).
   The others have no public link to a given shop: their app opens from the App Store page ("Ouvrir"), with the name copied to paste. */

export const FOOD_TYPES = new Set(['restaurant', 'fastfood', 'cafe', 'bar', 'icecream', 'grocery', 'pharmacy', 'florist']);

const WOLT_CY = [['nicosia', 35.1856, 33.3823], ['limassol', 34.6786, 33.0413], ['larnaca', 34.9229, 33.6233], ['paphos', 34.7754, 32.4245]];
const near = (list, lat, lng) => list.reduce((b, c) => ((c[1] - lat) ** 2 + (c[2] - lng) ** 2 < (b[1] - lat) ** 2 + (b[2] - lng) ** 2 ? c : b));
export const countryOf = (lat, lng) => (lat > 34.4 && lat < 35.8 && lng > 32.1 && lng < 34.7 ? 'CY'
  : lat > 41.2 && lat < 51.2 && lng > -5.3 && lng < 9.7 ? 'FR' : '');

export const APPS = {
  wolt: { name: 'Wolt', color: '#00c2e8', countries: ['CY'], search: true,
    url: (p) => `https://wolt.com/fr/cyp/${near(WOLT_CY, p.lat, p.lng)[0]}/search?q=${encodeURIComponent(p.name)}` },
  bolt: { name: 'Bolt Food', color: '#2ad37c', countries: ['CY', 'FR'], url: () => 'https://apps.apple.com/app/id1451492388' },
  foody: { name: 'Foody', color: '#ff2d55', countries: ['CY'], url: () => 'https://apps.apple.com/app/id1071407834' },
  ubereats: { name: 'Uber Eats', color: '#06c167', countries: ['FR'], search: true,
    url: (p) => `https://www.ubereats.com/fr/search?q=${encodeURIComponent(p.name)}` },
  deliveroo: { name: 'Deliveroo', color: '#00ccbc', countries: ['FR'], url: () => 'https://apps.apple.com/app/id1001501844' },
};
export const appsFor = c => Object.entries(APPS).filter(([, a]) => !c || a.countries.includes(c));
export const myApp = c => { const k = store.get(`loove_delivery_${c || 'any'}`); return APPS[k] && (!c || APPS[k].countries.includes(c)) ? k : null; };
const setMyApp = (c, k) => store.set(`loove_delivery_${c || 'any'}`, k || '');

/** open the app: a real tap (link), name copied when the app can't be sent straight to the shop */
function go(k, place, toast) {
  const a = APPS[k];
  // both start within the tap (phones require it): copying the name, opening the app
  let copy = null;
  if (!a.search) { try { copy = navigator.clipboard?.writeText(place.name) || null; } catch { copy = null; } }
  const link = document.createElement('a');
  link.href = a.url(place); link.target = '_blank'; link.rel = 'noopener noreferrer';
  document.body.appendChild(link); link.click(); link.remove();
  if (!a.search) {
    const said = ok => toast?.(`${a.name} s'ouvre`, ok ? `« ${place.name} » est copié : colle-le dans la recherche de l'appli` : `Cherche « ${place.name} » dans l'appli`);
    if (copy) copy.then(() => said(true), () => said(false)); else said(false);
  }
}

export function OrderButton(props) { return shows('livraison') ? <OrderButtonOn {...props} /> : null; }
function OrderButtonOn({ place, toast }) {
  const c = countryOf(place.lat, place.lng);
  const [ask, setAsk] = useState(false);
  const [keep, setKeep] = useState(true);
  const mine = myApp(c);
  if (!FOOD_TYPES.has(place.type) || !place.name) return null;
  return (
    <div className="order">
      <button className="btn order-btn" onClick={() => (mine ? go(mine, place, toast) : setAsk(true))}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h11l-1.5 8h-8z" /><circle cx="6" cy="19" r="1.6" /><circle cx="13" cy="19" r="1.6" /><path d="M14 9h3l3 4v4h-2" /></svg>
        {mine ? `Commander sur ${APPS[mine].name}` : 'Commander en livraison'}
      </button>
      {mine && <button className="link order-change" onClick={() => setAsk(true)}>changer d'appli</button>}
      {ask && (
        <div className="order-pick" role="dialog" aria-label="Commander avec quelle appli ?">
          <p className="state">Commander avec…</p>
          <ul>
            {appsFor(c).map(([k, a]) => (
              <li key={k}>
                <button className="order-app" style={{ '--app': a.color }} onClick={() => { if (keep) setMyApp(c, k); setAsk(false); go(k, place, toast); }}>
                  <i aria-hidden="true">{a.name[0]}</i><span><b>{a.name}</b><small>{a.search ? 'Ouvre la recherche de ce lieu' : 'Ouvre l\'appli, nom du lieu copié'}</small></span>
                </button>
              </li>
            ))}
          </ul>
          <label className="wp-opt"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} /> Toujours utiliser cette appli{c === 'CY' ? ' à Chypre' : c === 'FR' ? ' en France' : ''}</label>
          <button className="link" onClick={() => setAsk(false)}>Annuler</button>
        </div>
      )}
    </div>
  );
}

/* Settings: my delivery app, per country */
export function DeliverySettings() {
  const [, bump] = useState(0);
  return (
    <section className="deliveryset" aria-label="Livraison de repas">
      <p className="f">Livraison de repas <small className="muted">(le bouton « Commander » des restos et commerces)</small></p>
      {[['CY', 'À Chypre'], ['FR', 'En France']].map(([c, l]) => (
        <div key={c} className="dl-row">
          <span>{l}</span>
          <div className="seg" role="group" aria-label={`Appli de livraison ${l.toLowerCase()}`}>
            {appsFor(c).map(([k, a]) => <button key={k} type="button" aria-pressed={myApp(c) === k} onClick={() => { setMyApp(c, myApp(c) === k ? '' : k); bump(n => n + 1); }}>{a.name}</button>)}
          </div>
        </div>
      ))}
      <p className="muted small">Sans choix, Balisou te demande à chaque fois.</p>
    </section>
  );
}
