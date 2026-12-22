import { useEffect, useState } from 'react';
import { api } from './lib.js';

/** « Territoires » card in Nous: how many zones of the city won together, a little mosaic, and « Voir sur la carte ». */
export default function TerritoryCard({ me, duo }) {
  const [t, setT] = useState(null);
  useEffect(() => {
    let live = true;
    api('GET', `/territory?with=${encodeURIComponent(duo.id)}`).then(d => live && setT(d)).catch(() => live && setT(false));
    return () => { live = false; };
  }, [duo.id]);
  if (!t) return null;
  // the mosaic: the cells around the busiest one, 7 × 5
  const best = t.best;
  const grid = [];
  if (best) {
    const by = new Map(t.cells.map(c => [`${Math.round(c.lat / t.size)}:${Math.round(c.lng / t.size)}`, c]));
    const cy = Math.round(best.lat / t.size), cx = Math.round(best.lng / t.size);
    for (let y = 2; y >= -2; y--) for (let x = -3; x <= 3; x++) grid.push(by.get(`${cy + y}:${cx + x}`) || null);
  }
  const lvl = c => (!c ? '' : c.n >= 8 ? ' l3' : c.n >= 3 ? ' l2' : ' l1');
  return (
    <button className="terr-card glass" data-testid="territory" onClick={() => t.zones && window.dispatchEvent(new CustomEvent('dm-territory', { detail: { data: t, title: `${me.name} & ${duo.name}` } }))}
      aria-label={t.zones ? `Territoires : ${t.zones} zones conquises. Voir sur la carte` : 'Territoires : aucune zone encore'}>
      <div className="terr-mosaic" aria-hidden="true">{best ? grid.map((c, i) => <i key={i} className={lvl(c)} />) : Array.from({ length: 35 }, (_, i) => <i key={i} />)}</div>
      <div className="terr-tx">
        <b>🗺️ Territoires</b>
        <small>{t.zones ? `${t.zones} zone${t.zones > 1 ? 's' : ''} de la ville conquise${t.zones > 1 ? 's' : ''} ensemble · ${t.missions} mission${t.missions > 1 ? 's' : ''}` : 'Chaque mission réussie colore un bout de votre ville. Lancez-vous !'}</small>
        {t.zones > 0 && <span className="terr-go">Voir sur la carte →</span>}
      </div>
    </button>
  );
}
