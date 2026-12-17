import { useRef, useState } from 'react';
import { store } from './lib.js';

const STEPS = [
  { emoji: '💞', title: 'Bienvenue sur Loove', text: 'Donnez-vous des missions sur la vraie carte de votre ville. Chaque mission validée rapporte des points à échanger contre des récompenses.' },
  { emoji: '👥', title: 'Tout ton cercle', text: 'Invite tes amis avec ton lien, crée des cercles, discute, envoie photos et vocaux, et propose des activités à une personne ou à tout un groupe.' },
  { emoji: '✨', title: 'Ton humeur, tes matchs', text: 'Dis comment tu te sens, même différemment selon les personnes. Si un proche ressent la même chose : c\'est un MATCH, avec une idée à faire ensemble.' },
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
        <p className="wl-emoji" aria-hidden="true">{s.emoji}</p>
        <h1 id="wl-t">{s.title}</h1>
        <p>{s.text}</p>
        {last && (
          <div className="wl-geo">
            <p className="small">📍 Loove a besoin de ta position pour la carte, les missions qui se valident à l'arrivée et les alertes.</p>
            <button className="btn ghost sm" disabled={geo === 'ok'} onClick={() => {
              if (!navigator.geolocation) { setGeo('no'); return; }
              navigator.geolocation.getCurrentPosition(() => setGeo('ok'), e => setGeo(e.code === 1 ? 'no' : 'later'), { timeout: 15000 });
            }}>{geo === 'ok' ? 'Position activée ✓' : 'Activer ma position'}</button>
            {geo === 'no' && <p className="small err">Refusée : tu pourras l'autoriser dans les réglages du téléphone.</p>}
          </div>
        )}
      </div>
      <div className="wl-dots" role="img" aria-label={`Étape ${i + 1} sur ${STEPS.length}`}>{STEPS.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
      <div className="row">
        {i > 0 && <button className="btn ghost" onClick={() => setI(i - 1)}>Retour</button>}
        <button className="btn" onClick={() => (last ? end() : setI(i + 1))}>{last ? 'C\'est parti 🚀' : 'Suivant'}</button>
      </div>
    </div>
  );
}
