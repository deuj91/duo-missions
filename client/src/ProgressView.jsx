import { money, rankOf, statsFor, streaks, ACHIEVEMENTS, COLORS, fmtDate, weekStartLocal, weekScore, recapLine, seasons } from './lib.js';
import { Avatar } from './ui.jsx';

function RankCard({ user, earned, onReplay }) {
  const r = rankOf(earned);
  return (
    <div className="rank" style={{ '--c': COLORS[user.slot] }}>
      <Avatar user={user} size={44} />
      <div className="tx">
        <b>{user.name}</b>
        <small>Niveau {r.level} · {r.title}</small>
        <div className="bar"><i style={{ width: `${r.pct}%` }} /></div>
        <small className="muted">{r.next ? `${money(r.next - earned)} avant « ${r.nextTitle} »` : 'Rang maximum atteint'}</small>
        {onReplay && r.level > 1 && <button className="link lu-replay" onClick={onReplay}>Revoir le passage de niveau</button>}
      </div>
    </div>
  );
}

export default function ProgressView({ state, now, onReplay, embedded = false }) {
  const { me, partner, missions, purchases, balances } = state;
  const bal = id => balances[id] || { earned: 0, spent: 0, balance: 0 };
  const s = statsFor(me.id, missions, purchases, now, { dates: state.dates || [], otherId: partner.id });
  const ps = statsFor(partner.id, missions, purchases, now, { dates: state.dates || [], otherId: me.id });
  const seas = seasons(missions, [me.id, partner.id], now);
  const run = streaks(missions, me.id, now);
  const tiles = [
    ['Missions réussies', s.done],
    ['Points gagnés', money(bal(me.id).earned)],
    ['Série en cours', `${run.current} j`],
    ['Meilleure série', `${run.best} j`],
    ['Missions données', s.given],
    ['Preuves en photo', s.photos],
  ];
  const journal = missions.filter(m => m.status === 'validated').sort((a, b) => (b.validatedAt || '').localeCompare(a.validatedAt || '')).slice(0, 8);
  const nameOf = id => (id === me.id ? me.name : partner.name);
  const wk = weekStartLocal(now);
  const week = weekScore(missions, [me.id, partner.id], wk);
  const last = weekScore(missions, [me.id, partner.id], wk - 7 * 86400_000, wk);
  const top = Math.max(1, week[me.id], week[partner.id]);
  const lead = week[me.id] === week[partner.id] ? (week[me.id] ? 'Égalité pour l\'instant' : 'La semaine commence : à vous de jouer !')
    : `${week[me.id] > week[partner.id] ? 'Tu mènes' : `${partner.name} mène`} · récap dimanche soir`;
  return (
    <div className={embedded ? 'progress-in' : 'view progress-view'} tabIndex={embedded ? undefined : 0} aria-label="Progression">
      {!embedded && <h2 className="title">Progression</h2>}
      <section className="panel weekly" aria-label="Score de la semaine">
        <div className="panel-head"><h3>Cette semaine</h3><small className="muted">missions faites pour l'autre</small></div>
        {[me, partner].map(u => (
          <div key={u.id} className="wrow" style={{ '--c': COLORS[u.slot] }}>
            <Avatar user={u} size={34} />
            <span className="wname">{u.id === me.id ? 'Toi' : u.name}</span>
            <span className="wbar"><i style={{ width: `${(week[u.id] / top) * 100}%` }} /></span>
            <b className="wn" data-testid={u.id === me.id ? 'week-me' : 'week-partner'}>{week[u.id]}</b>
          </div>
        ))}
        <p className="muted small">{lead}</p>
        <p className="small lastweek">Semaine dernière : {recapLine(me, partner, last)}</p>
      </section>
      <section className="panel season" aria-label="Saisons">
        <div className="panel-head"><h3>Saison de {seas[0].label.split(' ')[0].toLowerCase()}</h3>
          <small className="muted">{seas[0].champion ? `${seas[0].champion === me.id ? 'Tu mènes' : `${partner.name} mène`} ${Math.max(seas[0].score[me.id], seas[0].score[partner.id])}–${Math.min(seas[0].score[me.id], seas[0].score[partner.id])}` : 'À égalité'}</small></div>
        <p className="season-score" data-testid="season"><b style={{ color: COLORS[me.slot] }}>{seas[0].score[me.id]}</b><span>–</span><b style={{ color: COLORS[partner.slot] }}>{seas[0].score[partner.id]}</b></p>
        {seas.length > 1 && (
          <ul className="champions">
            {seas.slice(1).map(x => (
              <li key={x.label}><span>{x.label}</span><b>{x.champion ? `🏆 ${x.champion === me.id ? 'Toi' : partner.name}` : 'Égalité'}</b><small>{x.score[me.id]}–{x.score[partner.id]}</small></li>
            ))}
          </ul>
        )}
      </section>
      <div className="ranks">
        <RankCard user={me} earned={bal(me.id).earned} onReplay={onReplay} />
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
