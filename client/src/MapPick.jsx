import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

/* Choose a point on a small map: the map moves under a fixed pin, like in ride apps. Plan or satellite (to find one's own roof). */
const PLAN = { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attrib: '&copy; OpenStreetMap', zoom: 19 };
const SAT = { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attrib: 'Imagerie © Esri, Maxar', zoom: 19,
  labels: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}' };

export default function MapPick({ start, onConfirm, onCancel }) {
  const el = useRef(null), map = useRef(null), layers = useRef([]);
  const [sat, setSat] = useState(false);
  const [center, setCenter] = useState(start);
  const [label, setLabel] = useState('');
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: true, attributionControl: true, zoomSnap: 0.5 }).setView([start.lat, start.lng], start.zoom || 17);
    m.attributionControl.setPrefix(false);
    const moved = () => { const c = m.getCenter(); setCenter({ lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) }); };
    m.on('moveend', moved);
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current; if (!m) return;
    layers.current.forEach(l => l.remove());
    const st = sat ? SAT : PLAN;
    layers.current = [L.tileLayer(st.url, { maxZoom: st.zoom, attribution: st.attrib }).addTo(m)];
    if (st.labels) layers.current.push(L.tileLayer(st.labels, { maxZoom: st.zoom }).addTo(m));
  }, [sat]);
  // the street under the pin (OpenStreetMap), only to reassure: the point itself is what counts
  useEffect(() => {
    let live = true; setLabel('');
    const t = setTimeout(() => {
      fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=fr&lat=${center.lat}&lon=${center.lng}`)
        .then(r => (r.ok ? r.json() : null)).then(d => {
          if (!live || !d?.address) return;
          const a = d.address;
          setLabel([[a.house_number, a.road].filter(Boolean).join(' '), a.city || a.town || a.village || a.suburb].filter(Boolean).join(', '));
        }).catch(() => {});
    }, 700);
    return () => { live = false; clearTimeout(t); };
  }, [center.lat, center.lng]);
  return (
    <div className="mappick">
      <div className="mp-map" ref={el} role="application" aria-label="Carte : déplace-la pour placer l'épingle" />
      <div className="mp-pin" aria-hidden="true">📍</div>
      <button type="button" className="mp-sat" onClick={() => setSat(v => !v)} aria-pressed={sat}>{sat ? '🗺️ Plan' : '🛰️ Satellite'}</button>
      <p className="mp-label" aria-live="polite">{label || 'Déplace la carte pour mettre l\'épingle sur le bon endroit'}</p>
      <div className="row">
        <button type="button" className="btn ghost" onClick={onCancel}>Annuler</button>
        <button type="button" className="btn" onClick={() => onConfirm({ lat: center.lat, lng: center.lng, name: label || 'Point choisi sur la carte' })}>Valider ce point</button>
      </div>
    </div>
  );
}
