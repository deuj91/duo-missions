import { on as shows } from '../../shared/features.js';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { RARITY } from '../../shared/collection.js';
import { CardArt, hasArt } from './cardArt.jsx';
import { usePhotos } from './cardPhoto.js';
import { PackOpen } from './Cards.jsx';

/* « Carnet de voyage »: real places (Cyprus, France, the world's wonders) that give their card to whoever goes there.
   The phone's position is checked on the server; a stamp once, and coins. */
const toast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
const km = m => (m >= 100000 ? `${Math.round(m / 1000).toLocaleString('fr')} km` : m >= 10000 ? `${Math.round(m / 1000)} km` : m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${m} m`);
const herePos = () => new Promise(ok => {
  const h = window.__looveHere;
  if (h && Date.now() - h.at < 120_000) return ok(h);
  if (!navigator.geolocation) return ok(null);
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 });
});

function Stamp({ p, onOpen }) {
  return (
    <button type="button" className={`stamp ${p.r}${p.have ? ' have' : ''}${p.here && !p.have ? ' here' : ''}`} style={{ '--rc': RARITY[p.r].color }} onClick={() => onOpen(p)} aria-label={p.have ? `${p.name}, ${p.city}` : `${p.name}, à visiter${p.dist != null ? `, à ${km(p.dist)}` : ''}`} data-testid="stamp">
      <span className="st-art">{p.have && hasArt(p.id) ? <CardArt id={p.id} still /> : <i aria-hidden="true">{p.icon}</i>}</span>
      <span className="st-tx"><b>{p.name}</b><small>{p.have ? `${p.city} · ${p.country}` : p.dist != null ? `à ${km(p.dist)}` : `${p.city} · ${p.country}`}</small></span>
      {p.have && <span className="st-ok" aria-hidden="true">✓</span>}
    </button>
  );
}

export function TravelSection(props) { return shows('voyages') ? <TravelSectionOn {...props} /> : null; }
function TravelSectionOn({ onClaimed }) {
  const [d, setD] = useState(null);
  const [pos, setPos] = useState(null);
  const [all, setAll] = useState(false);
  const [one, setOne] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pack, setPack] = useState(null);
  usePhotos();
  const load = async () => {
    const p = await herePos();
    setPos(p);
    api('GET', p ? `/travel?lat=${p.lat}&lng=${p.lng}` : '/travel').then(setD).catch(() => {});
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return null;
  const here = d.places.find(p => p.here && !p.have);
  // the shelf: found ones first (newest), then the nearest to visit
  const shelf = [...d.places.filter(p => p.have).sort((a, b) => (b.at || '').localeCompare(a.at || '')), ...d.places.filter(p => !p.have).sort((a, b) => (a.dist ?? 9e9) - (b.dist ?? 9e9))].slice(0, 12);
  async function claim(p) {
    setBusy(true);
    try {
      const r = await api('POST', '/travel/claim', { id: p.id, lat: pos?.lat, lng: pos?.lng });
      setPack({ cards: [r.card], coins: r.coins }); setOne(null); load();
    } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  const byCountry = d.places.reduce((m, p) => (m[p.country] = [...(m[p.country] || []), p], m), {});
  return <>
    <section className="travel" aria-label="Carnet de voyage" data-testid="travel">
      <div className="tv-head">
        <span className="tv-ic" aria-hidden="true">🧭</span>
        <div><b>Carnet de voyage</b><small>{`${d.found} tampon${d.found > 1 ? 's' : ''} sur ${d.total} · va sur place pour gagner la carte`}</small></div>
        <button type="button" className="tv-all" onClick={() => setAll(true)} data-testid="travel-all">Tout voir</button>
      </div>
      {here && (
        <div className="tv-here" data-testid="travel-here">
          <span aria-hidden="true">{here.icon}</span>
          <span className="tv-here-tx"><small>Tu y es !</small><b>{here.name}</b></span>
          <button className="btn sm" disabled={busy} onClick={() => claim(here)} data-testid="travel-claim">Tamponner</button>
        </div>
      )}
      <div className="tv-shelf">{shelf.map(p => <Stamp key={p.id} p={p} onOpen={setOne} />)}</div>
      {!pos && <small className="muted tv-loc">Active la localisation pour voir les lieux autour de toi.</small>}
    </section>
    {all && createPortal(
      <div className="pc-sheet" role="dialog" aria-modal="true" aria-label="Carnet de voyage" onClick={() => setAll(false)} data-testid="travel-sheet">
        <div className="pc-sheet-in tv-sheet" onClick={e => e.stopPropagation()}>
          <h3>Carnet de voyage</h3>
          <p className="muted small">{`${d.found} sur ${d.total}. Les tampons rapportent des pièces : ${d.coins.commune} à ${d.coins.legendaire} selon la rareté du lieu.`}</p>
          {Object.entries(byCountry).map(([c, list]) => (
            <section key={c} className="tv-country">
              <h4>{c}<small>{`${list.filter(p => p.have).length}/${list.length}`}</small></h4>
              <div className="tv-grid">{list.map(p => <Stamp key={p.id} p={p} onOpen={x => { setAll(false); setOne(x); }} />)}</div>
            </section>
          ))}
          <button className="btn ghost" onClick={() => setAll(false)}>Fermer</button>
        </div>
      </div>, document.body)}
    {one && createPortal(
      <div className="pc-sheet" role="dialog" aria-modal="true" aria-label={one.name} onClick={() => setOne(null)} data-testid="place-sheet">
        <div className="pc-sheet-in tv-one" onClick={e => e.stopPropagation()} style={{ '--rc': RARITY[one.r].color }}>
          <div className={`tv-big${one.have ? ' have' : ''}`}>{one.have && hasArt(one.id) ? <CardArt id={one.id} big /> : <i aria-hidden="true">{one.icon}</i>}</div>
          <h3>{one.name}</h3>
          <span className="pc-rar" style={{ color: RARITY[one.r].color }}>{`${RARITY[one.r].name} · ${one.city}, ${one.country}`}</span>
          <p>{one.text}</p>
          {one.have ? <p className="pc-ed-line">{`Tamponné le ${new Date(one.at).toLocaleDateString('fr', { day: 'numeric', month: 'long', year: 'numeric' })}`}</p>
            : one.here ? <button className="btn" disabled={busy} onClick={() => claim(one)} data-testid="place-claim">Tamponner mon carnet</button>
              : <p className="muted small">{one.dist != null ? `Tu en es à ${km(one.dist)}. Va sur place : la carte s'ajoute quand tu y es.` : 'Va sur place : la carte s\'ajoute quand tu y es.'}</p>}
          <button className="btn ghost" onClick={() => setOne(null)}>Fermer</button>
        </div>
      </div>, document.body)}
    {pack && <PackOpen cards={pack.cards} label="Carnet de voyage" look="explorateur" onDone={() => { toast(`+${pack.coins} pièces`, 'Un tampon de plus dans ton carnet'); setPack(null); window.dispatchEvent(new Event('dm-coins')); onClaimed?.(); }} />}
  </>;
}
