import { useEffect, useState } from 'react';
import { api, COLORS } from './lib.js';
import { MiniCard } from './Cards.jsx';
import { usePhotos } from './cardPhoto.js';

const ago = iso => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return m <= 1 ? 'à l\'instant' : `il y a ${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} j`;
};

/** The top of « Nous »: the card of the day, our sagas side by side, what my partner found lately, my companion. */
export default function Hub({ me, onGo }) {
  const [d, setD] = useState(null);
  usePhotos();
  useEffect(() => {
    const load = () => api('GET', '/collection/hub').then(setD).catch(() => {});
    load();
    window.addEventListener('dm-collect', load);
    return () => window.removeEventListener('dm-collect', load);
  }, []);
  if (!d) return null;
  const meC = COLORS[me?.slot] || '#7c5cff', paC = COLORS[d.partner?.slot] || '#ff5f98';
  const started = d.sagas.filter(s => s.me || s.them);
  const shown = (started.length ? started : d.sagas).slice(0, 6);
  return (
    <section className="chub" aria-label="Votre collection" data-testid="hub">
      <div className="chub-top">
        <button type="button" className="chub-day" onClick={() => onGo('collection')} aria-label={`Carte du jour : ${d.today.name}, ${d.today.saga}${d.today.have ? ', dans ton classeur' : ', à trouver'}`} data-testid="hub-today">
          <span className="chub-card"><MiniCard c={{ ...d.today, isNew: false }} small /></span>
          <span className="chub-day-tx">
            <small>Carte du jour</small>
            <b>{d.today.name}</b>
            <span>{`${d.today.icon} ${d.today.saga}`}</span>
            <em className={d.today.have ? 'ok' : ''}>{d.today.have ? '✓ Dans ton classeur' : 'À trouver'}</em>
          </span>
        </button>
        <div className="chub-side">
          {d.booster && (
            <button type="button" className="chub-pack" onClick={() => onGo('collection')} data-testid="hub-booster">
              <span className="hp-foil" aria-hidden="true"><b>B</b></span>
              <span><b>Booster gratuit</b><small>À ouvrir aujourd'hui</small></span>
            </button>
          )}
          {d.pet && (
            <button type="button" className={`chub-pet${d.pet.asleep ? ' asleep' : ''}`} onClick={() => onGo('pet')} data-testid="hub-pet">
              {d.pet.stage > 0
                ? <img src={`/pets/${d.pet.species}-paint.webp`} alt="" aria-hidden="true" loading="lazy" />
                : <span className="chub-egg" aria-hidden="true">🥚</span>}
              <span><b>{d.pet.name}</b><small>{d.pet.asleep ? '💤 Endormi' : d.pet.stage === 0 ? 'Un œuf à réchauffer' : d.pet.mood || 'Ton compagnon'}</small></span>
            </button>
          )}
        </div>
      </div>

      <div className="chub-sagas" data-testid="hub-sagas">
        <div className="chub-h">
          <h3>Nos sagas</h3>
          {d.partner && <span className="chub-legend"><i style={{ background: meC }} />Toi<i style={{ background: paC }} />{d.partner.name}</span>}
        </div>
        {shown.map(s => (
          <button key={s.id} type="button" className={`chub-saga${s.done ? ' done' : ''}`} onClick={() => onGo('collection')} aria-label={`${s.name} : toi ${s.me} sur ${s.total}${d.partner ? `, ${d.partner.name} ${s.them} sur ${s.total}` : ''}`}>
            <span className="hs-ic" aria-hidden="true">{s.done ? '♛' : s.icon}</span>
            <span className="hs-main">
              <b>{s.name}</b>
              <span className="hs-bar" aria-hidden="true"><i style={{ width: `${(s.me / s.total) * 100}%`, background: meC }} /></span>
              {d.partner && <span className="hs-bar" aria-hidden="true"><i style={{ width: `${(s.them / s.total) * 100}%`, background: paC }} /></span>}
            </span>
            <span className="hs-n" aria-hidden="true">{s.me}{d.partner && <small>{s.them}</small>}</span>
          </button>
        ))}
      </div>

      {d.partner && d.recent.length > 0 && (
        <div className="chub-recent" data-testid="hub-recent">
          <div className="chub-h"><h3>{`${d.partner.name} a trouvé`}</h3></div>
          <div className="hr-row">
            {d.recent.map(c => (
              <button key={c.id} type="button" className="hr-card" onClick={() => onGo('collection')} aria-label={`${c.name}, ${ago(c.at)}${c.mine ? ', tu l\'as aussi' : ', tu ne l\'as pas encore'}`}>
                <MiniCard c={c} small />
                <small>{c.mine ? '✓ Toi aussi' : ago(c.at)}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
