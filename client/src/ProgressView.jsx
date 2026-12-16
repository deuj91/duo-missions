import { money, rankOf, statsFor, streaks, ACHIEVEMENTS, COLORS, fmtDate } from './lib.js';
import { Avatar } from './ui.jsx';

function RankCard({ user, earned }) {
  const r = rankOf(earned);
  return (
    <div className="rank" style={{ '--c': COLORS[user.slot] }}>
      <Avatar user={user} size={44} />
      <div className="tx">
        <b>{user.name}</b>
        <small>Niveau {r.level} · {r.title}</small>
        <div className="bar"><i style={{ width: `${r.pct}%` }} /></div>
        <small className="muted">{r.next ? `${money(r.next - earned)} avant « ${r.nextTitle} »` : 'Rang maximum atteint'}</small>
      </div>
    </div>
  );
}

export default function ProgressView({ state, now }) {
  const { me, partner, missions, purchases, balances } = state;
  const bal = id => balances[id] || { earned: 0, spent: 0, balance: 0 };
  const s = statsFor(me.id, missions, purchases, now);
  const ps = statsFor(partner.id, missions, purchases, now);
  const run = streaks(missions, me.id, now);
  const tiles = [
    ['Missions réussies', s.done],
    ['Argent gagné', money(bal(me.id).earned)],
    ['Série en cours', `${run.current} j`],
    ['Meilleure série', `${run.best} j`],
    ['Missions données', s.given],
    ['Preuves en photo', s.photos],
  ];
  const journal = missions.filter(m => m.status === 'validated').sort((a, b) => (b.validatedAt || '').localeCompare(a.validatedAt || '')).slice(0, 8);
  const nameOf = id => (id === me.id ? me.name : partner.name);
  return (
    <div className="view progress-view" tabIndex={0} aria-label="Progression">
      <h2 className="title">Progression</h2>
      <div className="ranks">
        <RankCard user={me} earned={bal(me.id).earned} />
        <RankCard user={partner} earned={bal(partner.id).earned} />
      </div>

      <div className="tiles">
        {tiles.map(([l, v]) => <div className="tile" key={l}><b>{v}</b><small>{l}</small></div>)}
      </div>

      <h3 className="h3">Succès <span className="count">{s.unlocked.length}/{ACHIEVEMENTS.length}</span></h3>
      <div className="achs">
        {ACHIEVEMENTS.map(a => {
          const on = s.unlocked.includes(a.id);
          return (
            <div key={a.id} className={`ach${on ? ' on' : ''}`} aria-label={`${a.title} : ${a.desc}${on ? ' (débloqué)' : ' (verrouillé)'}`}>
              <span className="aicon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={a.icon} /></svg></span>
              <b>{a.title}</b><small>{a.desc}</small>
              {ps.unlocked.includes(a.id) && <i className="also" title={`${partner.name} l'a aussi`}>{partner.name} aussi</i>}
            </div>
          );
        })}
      </div>

      <h3 className="h3">Derniers exploits</h3>
      {journal.length ? (
        <div className="list">{journal.map(m => (
          <div className="item" key={m.id}>
            <span className="tx"><b>{m.title}</b><small>{nameOf(m.toUser)} · {fmtDate(m.validatedAt)}</small></span>
            <span className="cash">+{money(m.points)}</span>
          </div>
        ))}</div>
      ) : <p className="muted">Vos missions réussies s'afficheront ici.</p>}
    </div>
  );
}
