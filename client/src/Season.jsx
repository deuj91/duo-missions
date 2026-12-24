import { useEffect, useState } from 'react';
import { useSwipeRef } from './gestures.js';
import { api } from './lib.js';
import { victoryFx } from './victory.js';

const KIND = { frame: 'Cadre photo', effect: 'Effet de victoire', title: 'Titre', sound: 'Son de victoire' };
const ICON = { frame: '🖼️', effect: '✨', title: '🏷️', sound: '🎵' };
const left = end => { const d = Math.max(0, Math.ceil((new Date(end) - Date.now()) / 86400_000)); return d <= 1 ? 'dernier jour' : `encore ${d} jours`; };

/** The season card in Nous: tier, XP bar; tap = the pass with every reward. */
export default function SeasonCard({ toast, onChanged }) {
  const [s, setS] = useState(null);
  const [open, setOpen] = useState(false);
  const load = () => api('GET', '/season').then(setS).catch(() => setS(false));
  useEffect(() => { load(); }, []);
  if (!s) return null;
  const pct = s.next ? Math.round(((s.xp - s.prev) / (s.next - s.prev)) * 100) : 100;
  return (
    <>
      <button className="season-card glass" data-testid="season-pass" onClick={() => setOpen(true)} aria-label={`${s.name} : palier ${s.tier} sur 10, ${s.xp} XP. Voir le passe`}>
        <div className="sc-top">
          <span className="sc-tier" aria-hidden="true">{s.tier}</span>
          <div><b>{s.name}</b><small>Palier {s.tier}/10 · {s.xp} XP · {left(s.endsAt)}</small></div>
        </div>
        <span className="sc-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
        <small className="sc-next">{s.next ? `${s.next - s.xp} XP avant le palier ${s.tier + 1}${s.tiers[s.tier]?.reward ? ` : ${s.tiers[s.tier].reward.name}` : ''}` : 'Saison terminée à 100 % 👑'}</small>
      </button>
      {open && <SeasonSheet s={s} toast={toast} onClose={() => setOpen(false)} onLook={look => { setS(x => ({ ...x, look })); onChanged?.(); }} />}
    </>
  );
}

function SeasonSheet({ s, toast, onClose, onLook }) {
  const sw = useSwipeRef(onClose);
  const [busy, setBusy] = useState(false);
  const wear = async (kind, id) => {
    setBusy(true);
    try {
      const look = { ...s.look, [kind]: s.look[kind] === id ? '' : id };
      const r = await api('PUT', '/look', look);
      onLook(r.look);
      if (r.look[kind] === id && (kind === 'effect' || kind === 'sound')) victoryFx(r.look.effect, r.look.sound);
      toast?.(r.look[kind] === id ? 'Équipé ✓' : 'Retiré', '');
    } catch (e) { toast?.(e.message, '', 'bad'); }
    setBusy(false);
  };
  const owned = new Set(s.owned);
  const parts = [['missions', 'Missions réussies', 100], ['quests', 'Étapes de quêtes', 25], ['bets', 'Paris gagnés', 50], ['given', 'Missions données réussies', 40], ['notes', 'Mots cachés trouvés / trouvés par l\'autre', '60/30'], ['hearts', '« Pense à toi » (1 par jour et par personne)', 10]];
  return (
    <div ref={sw} className="sheet on season-sheet" role="dialog" aria-modal="true" aria-label={s.name} data-testid="season-sheet">
      <div className="sheet-h"><h2>{s.name}</h2><button className="x" onClick={onClose} aria-label="Fermer">×</button></div>
      <p className="muted small">Une nouvelle saison tous les 3 mois. Ce que tu gagnes reste à toi pour toujours. {left(s.endsAt)}.</p>
      <ol className="tiers">
        {s.tiers.map(t => {
          const got = s.tier >= t.n, r = t.reward;
          return (
            <li key={t.n} className={got ? 'got' : ''}>
              <span className="t-n">{t.n}</span>
              <span className="t-tx"><b>{r ? `${ICON[r.kind]} ${r.name}` : t.n === 1 ? 'Début de saison' : '—'}</b><small>{t.xp} XP</small></span>
              {r && (owned.has(r.id)
                ? <button className="btn sm ghost" disabled={busy} aria-pressed={s.look[r.kind] === r.id} onClick={() => wear(r.kind, r.id)}>{s.look[r.kind] === r.id ? 'Porté ✓' : 'Porter'}</button>
                : <span className="t-lock" aria-label="À gagner">🔒</span>)}
            </li>
          );
        })}
      </ol>
      <p className="f">Comment gagner de l'XP</p>
      <ul className="xp-how">
        {parts.map(([k, l, n]) => <li key={k}><span>{l}</span><b>+{n}</b><small>{s.parts[k] || 0} XP cette saison</small></li>)}
      </ul>
      <p className="muted small">{Object.entries(KIND).map(([k, l]) => `${l} : ${s.rewards.find(r => r.id === s.look[k])?.name.replace(/^[^:]+: /, '') || 'aucun'}`).join(' · ')}</p>
    </div>
  );
}
