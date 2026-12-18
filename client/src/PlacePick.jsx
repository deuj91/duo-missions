import { lazy, Suspense, useState } from 'react';
import { api, fmtKm } from './lib.js';

const MapPick = lazy(() => import('./MapPick.jsx'));

/* where am I now, without waiting long or failing: null if the position is off */
const nowPos = () => new Promise(ok => {
  if (!navigator.geolocation) { ok(null); return; }
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) }), () => ok(null),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 20000 });
});
const metres = (a, b) => { const R = 6371000, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };

/** An address or a place: Google first (shops, addresses), OpenStreetMap if Google can't answer */
async function searchPlaces(q, near) {
  if (near) {
    try {
      const d = await api('GET', `/places/search?q=${encodeURIComponent(q)}&lat=${near.lat.toFixed(5)}&lng=${near.lng.toFixed(5)}`);
      if (d.places?.length) return d.places;
    } catch { /* not configured, or unavailable: OpenStreetMap below */ }
  }
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=fr&q=${encodeURIComponent(q)}`).catch(() => null);
  if (!r?.ok) throw new Error('Recherche indisponible, réessaie dans un instant');
  return (await r.json()).map(x => {
    const p = { lat: Number(x.lat), lng: Number(x.lon) };
    const parts = String(x.display_name || '').split(', ');
    // a street address has no name: "12, Odos Lilas, …" reads "12 Odos Lilas"
    const n = x.name ? 1 : /^\d/.test(parts[0]) && parts[1] ? 2 : 1;
    const name = x.name || parts.slice(0, n).join(' ');
    return { gid: `osm-${x.osm_id}`, name, address: parts.slice(n, n + 3).join(', '), ...p, dist: near ? Math.round(metres(near, p)) : null };
  });
}

/**
 * Choose a place three ways: where I am now, an address (search), or a point on the map.
 * onPick({ lat, lng, name, here? }) — `here` when it is the phone's own position.
 */
export default function PlacePick({ onPick, around, hereText = '📍 Ma position actuelle', searchHint = 'Adresse, lieu…', label = 'le lieu' }) {
  const [how, setHow] = useState(null); // null | 'search' | 'map'
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mapStart, setMapStart] = useState(null);
  const useHere = async () => {
    setErr(''); setBusy(true);
    const p = await nowPos(); setBusy(false);
    if (!p) { setErr('Position indisponible : choisis une adresse ou un point sur la carte'); return; }
    onPick({ lat: p.lat, lng: p.lng, name: `Ma position actuelle (±${Math.max(5, p.acc)} m)`, here: true });
  };
  const search = async e => {
    e.preventDefault(); setErr(''); setBusy(true); setFound(null);
    try {
      const near = (await nowPos()) || around || null;
      const list = await searchPlaces(q.trim(), near);
      setFound(list); if (!list.length) setErr('Rien trouvé : essaie avec la ville (ex. : 12 rue des Lilas, Nicosie)');
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  const openMap = async () => {
    setErr('');
    // the app's own map (3D, same look): the menu steps aside, a tap places the point, then it comes back
    const ask = { label, start: around || null, done: p => { setHow(null); onPick(p); }, cancel: () => setHow(null), handled: false };
    window.dispatchEvent(new CustomEvent('dm-pick-point', { detail: ask }));
    if (ask.handled) { setHow(null); return; }
    // no big map on this screen (solo): a small one here
    setHow('map');
    const start = around || (await nowPos()) || { lat: 35.1856, lng: 33.3823, zoom: 12 };
    setMapStart({ zoom: around ? 18 : 17, ...start });
  };
  return (
    <div className="placepick">
      <div className="opicks" role="group" aria-label={`Choisir ${label}`}>
        {hereText && <button type="button" className="chip" disabled={busy} onClick={useHere}>{hereText}</button>}
        <button type="button" className={`chip${how === 'search' ? ' on' : ''}`} aria-pressed={how === 'search'} onClick={() => { setHow('search'); setErr(''); }}>🔎 Une adresse</button>
        <button type="button" className={`chip${how === 'map' ? ' on' : ''}`} aria-pressed={how === 'map'} onClick={openMap}>🗺️ Sur la carte</button>
      </div>
      {how === 'search' && (<>
        <form className="inline" onSubmit={search}>
          <input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder={searchHint} aria-label={`Chercher ${label}`} autoFocus enterKeyHint="search" />
          <button className="btn sm" disabled={busy || q.trim().length < 2}>{busy ? '…' : 'Chercher'}</button>
        </form>
        {found?.length > 0 && <ul className="members">{found.slice(0, 6).map(f => (
          <li key={f.gid}><span className="pp-tx"><b>{f.name}</b><small>{[f.address, f.dist != null ? fmtKm(f.dist / 1000) : ''].filter(Boolean).join(' · ')}</small></span>
            <button type="button" className="btn sm ghost" onClick={() => onPick({ lat: f.lat, lng: f.lng, name: f.name })}>Choisir</button></li>
        ))}</ul>}
      </>)}
      {how === 'map' && mapStart && (
        <Suspense fallback={<p className="muted small">Chargement de la carte…</p>}>
          <MapPick start={mapStart} onCancel={() => setHow(null)} onConfirm={p => { setHow(null); onPick(p); }} />
        </Suspense>
      )}
      {err && <p className="err small" role="alert">{err}</p>}
    </div>
  );
}
