import { on as shows } from '../../shared/features.js';
import { useEffect, useState } from 'react';
import { countryOf } from './Delivery.jsx';
import { reverseGeocode } from './lib.js';

/* Order a taxi / ride to a place, with the apps that work where the place is:
   Cyprus: Bolt (main app; Uber doesn't operate there) and Cabcy (licensed taxis) · France and elsewhere: Uber and Bolt.
   Uber opens straight on the ride with the destination filled in (its public ride link, pickup = where I am).
   Bolt and Cabcy have no public link to a destination: their app opens (from its App Store page: « Ouvrir ») with the address copied. */

export const TAXIS = {
  uber: { name: 'Uber', color: '#000000', ink: '#fff', countries: ['FR', ''], direct: true,
    url: p => `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${p.lat}&dropoff[longitude]=${p.lng}`
      + `&dropoff[nickname]=${encodeURIComponent(p.name || 'Destination')}${p.address ? `&dropoff[formatted_address]=${encodeURIComponent(p.address)}` : ''}` },
  bolt: { name: 'Bolt', color: '#34d186', ink: '#0b2b1b', countries: ['CY', 'FR', ''], url: () => 'https://apps.apple.com/app/id675033630' },
  cabcy: { name: 'Cabcy', color: '#ffcc00', ink: '#2b2300', countries: ['CY'], url: () => 'https://apps.apple.com/app/id1506369107' },
};
export const taxisFor = c => Object.entries(TAXIS).filter(([, a]) => a.countries.includes(c || ''));

// what a driver app understands: a real street address for "Maison" or an unnamed point, the place's name otherwise
const GENERIC = new Set(['', 'maison', 'destination', 'point sur la carte', 'ma position']);
const destText = (p, found) => p.address || (!GENERIC.has(String(p.name || '').trim().toLowerCase()) ? p.name : '') || found || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;

function go(k, p, toast, found) {
  const a = TAXIS[k];
  const text = destText(p, found);
  // both start within the tap (phones require it): copying the address, opening the app
  let copy = null;
  if (!a.direct) { try { copy = navigator.clipboard?.writeText(text) || null; } catch { copy = null; } }
  const link = document.createElement('a');
  link.href = a.url(p); link.target = '_blank'; link.rel = 'noopener noreferrer';
  document.body.appendChild(link); link.click(); link.remove();
  if (a.direct) toast?.(`${a.name} s'ouvre`, `Destination : ${p.name || text}. Vérifie le prix, puis commande.`);
  else {
    const said = ok => toast?.(`${a.name} s'ouvre`, ok ? `« ${text} » est copié : colle-le comme destination` : `Destination à saisir : « ${text} »`);
    if (copy) copy.then(() => said(true), () => said(false)); else said(false);
  }
}

/** a row of taxi apps for this place (lat, lng, name, address?) */
export function TaxiRow(props) { return shows('taxi') ? <TaxiRowOn {...props} /> : null; }
function TaxiRowOn({ place, toast, label = 'Y aller en taxi' }) {
  const ok = !!place && Number.isFinite(+place.lat) && Number.isFinite(+place.lng);
  const p = ok ? { ...place, lat: +place.lat, lng: +place.lng } : null;
  const generic = ok && !p.address && GENERIC.has(String(p.name || '').trim().toLowerCase());
  // "Maison" means nothing to a driver: find its street address beforehand (the copy must happen within the tap)
  const [found, setFound] = useState('');
  useEffect(() => {
    if (!generic) return undefined;
    let live = true;
    reverseGeocode({ lat: p.lat, lng: p.lng }).then(a => { if (live) setFound(a || ''); });
    return () => { live = false; };
  }, [generic, p?.lat, p?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ok) return null;
  const c = countryOf(p.lat, p.lng);
  return (
    <div className="taxirow" role="group" aria-label={label}>
      <p className="state">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 17h14v-5l-2-5H7l-2 5z" /><path d="M9 7l1-3h4l1 3" /><circle cx="8" cy="17" r="1.8" /><circle cx="16" cy="17" r="1.8" /></svg>
        {label}{c === 'CY' ? ' (Uber n\'existe pas à Chypre)' : ''}
      </p>
      <div className="taxiapps">
        {taxisFor(c).map(([k, a]) => (
          <button key={k} type="button" className="taxi-app" style={{ '--app': a.color, '--ink': a.ink }} onClick={() => go(k, p, toast, found)}
            aria-label={`Commander un ${a.name} ${a.direct ? 'avec la destination remplie' : '(adresse copiée)'}`}>
            <i aria-hidden="true">{a.name[0]}</i><span><b>{a.name}</b><small>{a.direct ? 'destination remplie' : 'adresse copiée'}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}
