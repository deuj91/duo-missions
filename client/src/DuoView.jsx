import { useEffect, useRef, useState } from 'react';
import { money, complicity, rankOf, COLORS, initial, eur, streaks, weekStartLocal, weekScore, store, seenLabel } from './lib.js';
import { useAvatar } from './ui.jsx';
import { MOODS } from '../../shared/moods.js';
import Album from './Album.jsx';
import ShopList from './ShopList.jsx';
import { dayKey } from '../../shared/challenges.js';

const HEART = 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z';
const CAM = 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z';

/** One of the two "characters": big portrait cut at an angle, name, rank and points. */
function Fighter({ user, earned, balance, mine, side, onPick, mood }) {
  const url = useAvatar(user.avatarId);
  const rank = rankOf(earned);
  const input = useRef(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (mine) return; const t = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(t); }, [mine]);
  const seen = mine ? '' : seenLabel(user, now);
  return (
    <div className={`portrait fighter ${side}${mine ? ' mine' : ''}`} style={{ '--c': COLORS[user.slot] }}>
      <div className="f-art">
        {url
          ? <img src={url} alt={`Photo de ${user.name}`} />
          : (
            <svg className="silhouette" viewBox="0 0 120 160" aria-hidden="true">
              <circle cx="60" cy="52" r="28" /><path d="M10 160c4-40 24-62 50-62s46 22 50 62z" />
              <text x="60" y="62" textAnchor="middle">{initial(user.name)}</text>
            </svg>
          )}
      </div>
      <div className="f-info">
        <div className="pname">{user.name}</div>
        {(mine || seen) && <div className={`f-seen${mine || user.online ? ' on' : ''}`} data-testid={mine ? 'my-presence' : 'their-presence'}>{mine ? 'En ligne' : seen}</div>}
        <div className="prank"><span>Niv. {rank.level}</span>{rank.title}</div>
        <div className="f-pts">{money(balance)}</div>
        {mood && mood.day === dayKey()
          ? (mine
            ? <button className="f-mood" data-testid="my-mood" onClick={() => window.dispatchEvent(new Event('dm-mood'))} aria-label="Changer mon humeur du jour">{MOODS[mood.mood]?.emoji} {mood.mood === 'other' ? mood.note : MOODS[mood.mood]?.label}</button>
            : <div className="f-mood" data-testid="their-mood">{MOODS[mood.mood]?.emoji} {mood.mood === 'other' ? mood.note : MOODS[mood.mood]?.label}</div>)
          : mine && <button className="f-mood ask" onClick={() => window.dispatchEvent(new Event('dm-mood'))}>Mon humeur ?</button>}
      </div>
      {mine && (<>
        <input ref={input} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPick(f); }} aria-label="Ma photo de profil" />
        <button className="pchange" onClick={() => input.current?.click()} aria-label={user.avatarId ? 'Changer ma photo' : 'Ajouter ma photo'}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d={CAM} /></svg>
          {user.avatarId ? '' : 'Ma photo'}
        </button>
      </>)}
    </div>
  );
}

/** A card that opens and closes (remembered on this phone). */
function Fold({ id, title, summary, children, defaultOpen = false }) {
  const [open, setOpen] = useState(() => { const v = store.get(`dm_fold_${id}`); return v == null ? defaultOpen : v === '1'; });
  const toggle = () => setOpen(o => { store.set(`dm_fold_${id}`, o ? '0' : '1'); return !o; });
  return (
    <section className={`fold${open ? ' open' : ''}`}>
      <button className="fold-head" aria-expanded={open} onClick={toggle}>
        <span className="ptitle">{title}</span>
        <span className="fold-sum">{summary}</span>
        <svg className="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}

export default function DuoView({ state, busy, onAvatar, onGoal, onWallet, walletTodo = 0, onGo, now = Date.now(), toast, children }) {
  const { me, partner, missions, balances, couple } = state;
  const bal = id => balances[id] || { earned: 0, spent: 0, balance: 0 };
  const hearts = complicity(missions);
  const together = bal(me.id).earned + bal(partner.id).earned;
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(couple.goalTitle || '');
  const [target, setTarget] = useState(couple.goalTarget || 20);
  const pct = couple.goalTarget ? Math.min(100, Math.round((together / couple.goalTarget) * 100)) : 0;
  const left = me.slot === 'A' ? me : partner, right = me.slot === 'A' ? partner : me;
  const week = weekScore(missions, [left.id, right.id], weekStartLocal(now));
  const run = streaks(missions, me.id, now);

  // everything waiting for me, in one place
  const todo = [
    [missions.filter(m => m.fromUser === me.id && m.status === 'done').length, n => `${n} mission${n > 1 ? 's' : ''} à valider`, () => onGo?.('brief')],
    [missions.filter(m => m.toUser === me.id && m.status === 'open').length, n => `${n} mission${n > 1 ? 's' : ''} à faire`, () => onGo?.('brief')],
    [(state.dates || []).filter(d => d.status === 'pending' && d.to === me.id).length, n => `${n} rendez-vous à accepter`, () => onGo?.('brief')],
    [(state.offers || []).filter(o => o.status === 'pending' && o.to === me.id).length, n => `${n} service${n > 1 ? 's' : ''} proposé${n > 1 ? 's' : ''} : réponds vite`, () => onGo?.('brief')],
    [(state.offers || []).filter(o => o.status === 'accepted' && o.from === me.id).length, n => `${n} commande${n > 1 ? 's' : ''} à prendre pour ${state.partner?.name || 'l\'autre'}`, () => onGo?.('brief')],
    [walletTodo, n => `${n} transfert${n > 1 ? 's' : ''} d'argent à traiter`, onWallet],
  ].filter(([n]) => n > 0);

  return (
    <div className="view duo" tabIndex={-1}>
      <section className="stage hero" aria-label="Votre duo">
        <div className="portraits fighters">
          <Fighter user={left} earned={bal(left.id).earned} balance={bal(left.id).balance} mine={left.id === me.id} side="left" onPick={onAvatar} mood={state.moods?.[left.id]} />
          <div className="vs" aria-label={`Score de la semaine : ${left.name} ${week[left.id]}, ${right.name} ${week[right.id]}`}>
            <small>Semaine</small>
            <b style={{ color: COLORS[left.slot] }}>{week[left.id]}</b>
            <i>VS</i>
            <b style={{ color: COLORS[right.slot] }}>{week[right.id]}</b>
          </div>
          <Fighter user={right} earned={bal(right.id).earned} balance={bal(right.id).balance} mine={right.id === me.id} side="right" onPick={onAvatar} mood={state.moods?.[right.id]} />
        </div>
      </section>

      <div className="statsbar kpis" role="list">
        <div className="kpi" role="listitem"><small>Mes points</small><b>{money(bal(me.id).balance)}</b></div>
        <div className="kpi" role="listitem"><small>Série</small><b>{run.current} j{run.current > 0 ? ' 🔥' : ''}</b></div>
        <div className="kpi hot" role="listitem" aria-label={`Complicité ${hearts} sur 4`}>
          <small>Complicité</small>
          <b className="hearts">{[0, 1, 2, 3].map(i => <svg key={i} width="15" height="15" viewBox="0 0 24 24" fill={i < hearts ? '#ff3d8b' : 'rgba(255,255,255,.18)'} aria-hidden="true"><path d={HEART} /></svg>)}<span className="hn">{hearts}/4</span></b>
        </div>
      </div>

      {todo.length > 0 && (
        <section className="nowcard" aria-label="À faire maintenant">
          <h3>À faire maintenant</h3>
          {todo.map(([n, label, go]) => (
            <button key={label(n)} className="now-item" onClick={go}><span className="dot" aria-hidden="true" />{label(n)}<span className="go" aria-hidden="true">›</span></button>
          ))}
        </section>
      )}

      <button className="panel potpanel card" onClick={onWallet} aria-label="Ouvrir la cagnotte">
        <span className="panel-head"><span className="ptitle">Cagnotte</span><span className="link">Ouvrir ›</span></span>
        <span className="pots">
          <span className="pot" style={{ '--c': COLORS[me.slot] }}><small>Toi</small><b>{eur(state.wallet?.pots?.[me.id] || 0)}</b></span>
          <span className="pot" style={{ '--c': COLORS[partner.slot] }}><small>{partner.name}</small><b>{eur(state.wallet?.pots?.[partner.id] || 0)}</b></span>
        </span>
        {walletTodo > 0 && <span className="todo-money">{walletTodo} transfert{walletTodo > 1 ? 's' : ''} à traiter ›</span>}
      </button>

      <div className="panel card moodcard" aria-label="Mood">
        <div className="panel-head">
          <h3>Mood</h3>
          <button className="link" onClick={() => { window.dispatchEvent(new Event('dm-mood')); document.querySelector('.moodbar')?.scrollIntoView?.({ block: 'nearest' }); }}>
            {state.moods?.[me.id]?.day === dayKey() ? 'Changer mon mood' : 'Donner mon mood'}
          </button>
        </div>
        {[me, partner].map(u => {
          const md = state.moods?.[u.id];
          const today = md && md.day === dayKey();
          return (
            <p key={u.id} className="mood-row" data-testid={u.id === me.id ? 'mood-me' : 'mood-partner'}>
              <span className="mood-who" style={{ color: COLORS[u.slot] }}>{u.id === me.id ? 'Toi' : u.name}</span>
              <span className="mood-val">{today ? `${MOODS[md.mood]?.emoji} ${md.mood === 'other' ? `« ${md.note} »` : MOODS[md.mood]?.label}` : 'Pas encore donné aujourd\'hui'}</span>
            </p>
          );
        })}
      </div>

      <div className="panel card goalcard">
        <div className="panel-head">
          <h3>Objectif du duo</h3>
          <button className="link" onClick={() => setEditing(e => !e)}>{editing ? 'Annuler' : couple.goalTarget ? 'Modifier' : 'Fixer un objectif'}</button>
        </div>
        {editing ? (
          <form className="goalform" onSubmit={e => { e.preventDefault(); onGoal(title.trim(), Number(target)); setEditing(false); }}>
            <input className="in" maxLength={60} placeholder="Week-end à Rome" value={title} onChange={e => setTitle(e.target.value)} aria-label="Nom de l'objectif" />
            <div className="inline">
              <select className="in" value={target} onChange={e => setTarget(+e.target.value)} aria-label="Points à atteindre">
                {[5, 10, 20, 30, 50, 100].map(v => <option key={v} value={v}>{money(v)}</option>)}
              </select>
              <button className="btn" type="submit" disabled={busy}>{title.trim() ? 'Enregistrer' : 'Retirer'}</button>
            </div>
          </form>
        ) : couple.goalTarget ? (<>
          <p className="goal"><b>{couple.goalTitle}</b><span>{money(together)} / {money(couple.goalTarget)}</span></p>
          <div className="bar big"><i style={{ width: `${pct}%` }} /></div>
          <p className="muted small">{pct >= 100 ? 'Objectif atteint, bravo à vous deux !' : `Encore ${money(couple.goalTarget - together)} à gagner ensemble.`}</p>
        </>) : <p className="muted small">Un rêve à deux (un voyage, un resto…) : chaque mission réussie vous en rapproche.</p>}
      </div>

      <Fold id="list" title="Liste de courses 🛒" summary="Partagée en direct">
        <ShopList scope={`couple:${state.couple.id}`} title="du couple" me={me} names={{ [partner.id]: partner.name }} toast={toast || (() => {})} />
      </Fold>
      <Fold id="album" title="Souvenirs 📸" summary="Vos photos, mission après mission" defaultOpen>
        <Album scope={`couple:${state.couple.id}`} title="Votre album" me={me} names={{ [partner.id]: partner.name }} toast={toast || (() => {})} compact
          missions={state.missions.filter(m => m.status === 'validated').slice(-20).reverse()} />
      </Fold>
      <Fold id="shop" title="Boutique" summary={`${state.rewards.filter(r => r.offeredBy === partner.id).length} récompense${state.rewards.filter(r => r.offeredBy === partner.id).length > 1 ? 's' : ''} · ${money(bal(me.id).balance)}`}>
        {children}
      </Fold>
    </div>
  );
}
