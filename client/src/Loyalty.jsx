import { useEffect, useState } from 'react';
import { api } from './lib.js';
import { TIERS, tierIndex, UNLOCKS, EARN } from '../../shared/loyalty.js';
import { Sheet } from './ui.jsx';

/* The loyalty programme: your tier (Bronze → Couronne) from the last 90 days, what you've unlocked, what's next. */
export function useLoyalty() {
  const [d, setD] = useState(null);
  useEffect(() => {
    const load = () => api('GET', '/loyalty').then(setD).catch(() => {});
    load();
    window.addEventListener('dm-tier', load);
    return () => window.removeEventListener('dm-tier', load);
  }, []);
  return d;
}

export default function LoyaltyCard() {
  const d = useLoyalty();
  const [open, setOpen] = useState(false);
  if (!d) return null;
  const t = TIERS[tierIndex(d.tier)], n = d.next && TIERS[tierIndex(d.next.tier)];
  const pct = n ? Math.min(100, Math.round(((d.score - t.min) / (n.min - t.min)) * 100)) : 100;
  return (
    <>
      <button className={`loy-card t-${t.id}`} onClick={() => setOpen(true)} data-testid="loyalty-card" aria-label={`Fidélité : palier ${t.name}, ${d.score} points`}>
        <span className="loy-badge" aria-hidden="true">{t.icon}</span>
        <span className="loy-main">
          <b>Palier {t.name}</b>
          <span className="loy-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
          <small>{n ? `${d.score} pts · encore ${d.next.left} pour ${n.icon} ${n.name}` : `${d.score} pts · tu es tout en haut 👑`}</small>
        </span>
        <span className="loy-go" aria-hidden="true">›</span>
      </button>
      {open && <LoyaltySheet d={d} onClose={() => setOpen(false)} />}
    </>
  );
}

function LoyaltySheet({ d, onClose }) {
  const cur = tierIndex(d.tier);
  return (
    <Sheet open onClose={onClose} title={`${TIERS[cur].icon} Palier ${TIERS[cur].name}`} label="Programme de fidélité">
      <div className="loy-sheet" data-testid="loyalty-sheet">
        <p className="muted small">Tes points des 90 derniers jours : {d.score}. Plus tu joues, plus tu montes, et plus tu débloques de bonus.</p>
        <ol className="loy-ladder">
          {TIERS.map((t, i) => (
            <li key={t.id} className={i < cur ? 'done' : i === cur ? 'cur' : ''} style={{ '--tc': t.color }}>
              <span aria-hidden="true">{t.icon}</span><b>{t.name}</b><small>{t.min} pts</small>
            </li>
          ))}
        </ol>
        <h3>Bonus</h3>
        <ul className="loy-unlocks">
          {UNLOCKS.map((u, i) => {
            const ok = cur >= tierIndex(u.tier);
            return <li key={i} className={ok ? 'ok' : 'lock'}><span aria-hidden="true">{ok ? u.icon : '🔒'}</span>{u.text}<small>{TIERS[tierIndex(u.tier)].name}</small></li>;
          })}
        </ul>
        <h3>Gagner des points</h3>
        <ul className="loy-earn">{EARN.map((e, i) => <li key={i}><span aria-hidden="true">{e.icon}</span>{e.text}<b>+{e.pts}</b></li>)}</ul>
      </div>
    </Sheet>
  );
}
