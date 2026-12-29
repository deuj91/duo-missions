import { useRef, useState } from 'react';
import { store } from './lib.js';

const ICONS = {
  map: <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
  safe: <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6zM8.6 12.3l2.3 2.3 4.6-4.8" />,
  win: <path d="M7 4h10v4a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M9.5 17h5v3.5h-5z" />,
};
const STEPS = [
  { icon: 'map', title: 'Des missions sur votre vraie ville', text: 'Un café à rapporter, un resto à réserver, une surprise : envoie une mission à ton amour ou à un ami, sur la carte. Il la réussit, il gagne des points.' },
  { icon: 'safe', title: 'Toujours là l\'un pour l\'autre', text: '« Je rentre » suit ton trajet en direct jusqu\'à la maison, le SOS prévient tes proches en 2 secondes, et vos lieux vous préviennent tout seuls.' },
  { icon: 'win', title: 'Montez de niveau ensemble', text: 'Points, niveaux, récompenses à s\'offrir et rappels d\'anniversaires : chaque petit geste compte.' },
];

/** Three cards for someone who just arrived; swipe or tap "Suivant". Shown once per account and phone. */
export default function Welcome({ me }) {
  const key = `loove_welcome_${me.id}`;
  const [done, setDone] = useState(() => !!store.get(key) || store.get('loove_test_nowelcome') === '1');
  const [i, setI] = useState(0);
  const [geo, setGeo] = useState('');
  const x0 = useRef(null);
  if (done) return null;
  const end = () => { store.set(key, '1'); setDone(true); };
  const last = i === STEPS.length - 1;
  const s = STEPS[i];
  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="wl-t"
      onTouchStart={e => { x0.current = e.touches[0].clientX; }}
      onTouchEnd={e => { const dx = e.changedTouches[0].clientX - (x0.current ?? 0); if (dx < -50 && !last) setI(i + 1); else if (dx > 50 && i) setI(i - 1); x0.current = null; }}>
      <button className="link wl-skip" onClick={end}>Passer</button>
      <div className="wl-card" key={i}>
        <div className="wl-orb" aria-hidden="true"><svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{ICONS[s.icon]}</svg></div>
        <h1 id="wl-t">{s.title}</h1>
        <p>{s.text}</p>
        {last && (
          <div className="wl-geo">
            <p className="small">Balisou a besoin de ta position pour la carte, les trajets et les missions qui se valident à l'arrivée.</p>
            <button className="btn ghost sm" disabled={geo === 'ok'} onClick={() => {
              if (!navigator.geolocation) { setGeo('no'); return; }
              navigator.geolocation.getCurrentPosition(() => setGeo('ok'), e => setGeo(e.code === 1 ? 'no' : 'later'), { timeout: 15000, maximumAge: 60000 });
            }}>{geo === 'ok' ? 'Position activée ✓' : 'Activer ma position'}</button>
            {geo === 'no' && <p className="small err">Refusée : tu pourras l'autoriser dans les réglages du téléphone.</p>}
          </div>
        )}
      </div>
      <div className="wl-dots" role="img" aria-label={`Étape ${i + 1} sur ${STEPS.length}`}>{STEPS.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
      <div className="row">
        {i > 0 && <button className="btn ghost" onClick={() => setI(i - 1)}>Retour</button>}
        <button className="btn" onClick={() => (last ? end() : setI(i + 1))}>{last ? 'C\'est parti' : 'Suivant'}</button>
      </div>
    </div>
  );
}
