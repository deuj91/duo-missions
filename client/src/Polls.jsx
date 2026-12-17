import { useState } from 'react';
import { api } from './lib.js';

/** Polls of a circle: vote in one tap; when everyone has voted (or it is closed), the winner becomes an activity. */
export default function Polls({ g, c, me, busyAct }) {
  const [form, setForm] = useState(false);
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const polls = (c.polls || []).filter(p => p.circleId === g.id);
  const admin = g.admin === me.id;
  return (
    <div className="pp-form polls">
      <p className="state">{g.emoji || '👥'} <b>{g.name}</b> · {g.members.length} membres</p>
      {form ? (
        <form onSubmit={async e => {
          e.preventDefault();
          const options = opts.map(o => o.trim()).filter(Boolean);
          if (await busyAct(() => api('POST', '/polls', { circleId: g.id, question: q.trim(), options }), ['Sondage lancé 📊', q.trim()])) { setForm(false); setQ(''); setOpts(['', '']); }
        }}>
          <label className="f" htmlFor="pq">Question</label>
          <input id="pq" className="in" maxLength={80} required value={q} onChange={e => setQ(e.target.value)} placeholder="Quel soir pour le resto ?" />
          <p className="f">Choix</p>
          {opts.map((o, i) => (
            <div key={i} className="inline poll-opt">
              <input className="in" maxLength={40} value={o} onChange={e => setOpts(l => l.map((x, k) => (k === i ? e.target.value : x)))} placeholder={['Vendredi', 'Samedi', 'Dimanche', 'Autre'][i] || `Choix ${i + 1}`} aria-label={`Choix ${i + 1}`} />
              {opts.length > 2 && <button type="button" className="ic sm" onClick={() => setOpts(l => l.filter((_, k) => k !== i))} aria-label={`Retirer le choix ${i + 1}`}>×</button>}
            </div>
          ))}
          {opts.length < 6 && <button type="button" className="link" onClick={() => setOpts(l => [...l, ''])}>+ Ajouter un choix</button>}
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => setForm(false)}>Annuler</button>
            <button className="btn" disabled={!q.trim() || opts.filter(o => o.trim()).length < 2}>Lancer</button>
          </div>
        </form>
      ) : <button className="btn wide" onClick={() => setForm(true)}>📊 Nouveau sondage</button>}
      {!polls.length && !form && <p className="muted small">Pas de sondage : pose une question, chacun vote, et le choix gagnant devient une activité du cercle.</p>}
      {polls.map(p => {
        const total = Object.keys(p.votes).length;
        const mine = p.votes[me.id];
        const closed = p.status === 'closed';
        return (
          <article key={p.id} className={`poll${closed ? ' closed' : ''}`} data-testid="poll">
            <b className="poll-q">{p.question}</b>
            <small className="muted">{closed ? `Terminé · « ${p.options[p.winner]} » l'emporte 🎉 (activité créée)` : `${total}/${g.members.length} ont voté${p.by === me.id ? ' · lancé par toi' : ` · par ${c.names[p.by] || '?'}`}`}</small>
            <ul>
              {p.options.map((o, k) => {
                const n = Object.values(p.votes).filter(v => v === k).length;
                const pct = total ? Math.round((n / total) * 100) : 0;
                return (
                  <li key={k}>
                    <button className={`poll-btn${mine === k ? ' on' : ''}${closed && p.winner === k ? ' win' : ''}`} disabled={closed} aria-pressed={mine === k}
                      onClick={() => busyAct(() => api('POST', `/polls/${p.id}/vote`, { choice: k }), null)}>
                      <i style={{ width: `${pct}%` }} aria-hidden="true" />
                      <span>{o}</span><small>{n}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
            {!closed && (p.by === me.id || admin) && total > 0 && <button className="link" onClick={() => busyAct(() => api('POST', `/polls/${p.id}/close`), ['Sondage clôturé', 'Le choix gagnant devient une activité'])}>Clôturer maintenant</button>}
          </article>
        );
      })}
    </div>
  );
}
