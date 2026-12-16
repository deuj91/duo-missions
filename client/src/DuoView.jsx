import { useRef, useState } from 'react';
import { money, complicity, rankOf, COLORS, initial, eur } from './lib.js';
import { useImage } from './ui.jsx';

const HEART = 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z';

function Portrait({ user, earned, mine, side, onPick }) {
  const url = useImage(user.avatarId);
  const rank = rankOf(earned);
  const input = useRef(null);
  return (
    <div className={`portrait ${side}${mine ? ' mine' : ''}`} style={{ '--c': COLORS[user.slot] }}>
      {url
        ? <img src={url} alt={`Photo de ${user.name}`} />
        : (
          <svg className="silhouette" viewBox="0 0 120 160" aria-hidden="true">
            <circle cx="60" cy="52" r="28" /><path d="M10 160c4-40 24-62 50-62s46 22 50 62z" />
            <text x="60" y="62" textAnchor="middle">{initial(user.name)}</text>
          </svg>
        )}
      <div className="pname">
        {side === 'left' && <span aria-hidden="true">‹ </span>}{user.name}{side === 'right' && <span aria-hidden="true"> ›</span>}
      </div>
      <div className="prank">Niv. {rank.level} · {rank.title}</div>
      {mine && (<>
        <input ref={input} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPick(f); }} aria-label="Ma photo de profil" />
        <button className="pchange" onClick={() => input.current?.click()}>{user.avatarId ? 'Changer ma photo' : 'Ajouter ma photo'}</button>
      </>)}
    </div>
  );
}

export default function DuoView({ state, busy, onAvatar, onGoal, onWallet, walletTodo = 0, children }) {
  const { me, partner, missions, balances, couple } = state;
  const bal = id => balances[id] || { earned: 0, spent: 0, balance: 0 };
  const hearts = complicity(missions);
  const together = bal(me.id).earned + bal(partner.id).earned;
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(couple.goalTitle || '');
  const [target, setTarget] = useState(couple.goalTarget || 5000);
  const pct = couple.goalTarget ? Math.min(100, Math.round((together / couple.goalTarget) * 100)) : 0;
  const left = me.slot === 'A' ? me : partner, right = me.slot === 'A' ? partner : me;

  return (
    <div className="view duo" tabIndex={-1}>
      <section className="stage" aria-label="Votre duo">
        <div className="portraits">
          <Portrait user={left} earned={bal(left.id).earned} mine={left.id === me.id} side="left" onPick={onAvatar} />
          <Portrait user={right} earned={bal(right.id).earned} mine={right.id === me.id} side="right" onPick={onAvatar} />
        </div>
        <div className="statsbar">
          <span className="hot" aria-label={`Complicité ${hearts} sur 4`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#ff3d8b" aria-hidden="true"><path d={HEART} /></svg>
            COMPLICITÉ ({hearts}/4)
          </span>
          <span className="sep" aria-hidden="true" />
          <span title="Ton argent">{money(bal(me.id).balance)}</span>
          <span className="sep" aria-hidden="true" />
          <span title="Objectif du duo">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
            {couple.goalTarget ? money(couple.goalTarget) : '—'}
          </span>
        </div>
      </section>

      <button className="panel potpanel" onClick={onWallet} aria-label="Ouvrir la cagnotte">
        <span className="panel-head"><span className="ptitle">Cagnotte</span><span className="link">Ouvrir ›</span></span>
        <span className="pots">
          <span className="pot" style={{ '--c': COLORS[me.slot] }}><small>Toi</small><b>{eur(state.wallet?.pots?.[me.id] || 0)}</b></span>
          <span className="pot" style={{ '--c': COLORS[partner.slot] }}><small>{partner.name}</small><b>{eur(state.wallet?.pots?.[partner.id] || 0)}</b></span>
        </span>
        {walletTodo > 0
          ? <span className="todo-money">{walletTodo} transfert{walletTodo > 1 ? 's' : ''} à traiter ›</span>
          : <span className="muted">Envoie de l'argent à {partner.name} pour payer ce que tu lui demandes d'acheter.</span>}
      </button>

      <div className="panel">
        <div className="panel-head">
          <h3>Objectif du duo</h3>
          <button className="link" onClick={() => setEditing(e => !e)}>{editing ? 'Annuler' : couple.goalTarget ? 'Modifier' : 'Fixer un objectif'}</button>
        </div>
        {editing ? (
          <form className="goalform" onSubmit={e => { e.preventDefault(); onGoal(title.trim(), Number(target)); setEditing(false); }}>
            <input className="in" maxLength={60} placeholder="Week-end à Rome" value={title} onChange={e => setTitle(e.target.value)} aria-label="Nom de l'objectif" />
            <div className="inline">
              <select className="in" value={target} onChange={e => setTarget(+e.target.value)} aria-label="Montant à atteindre">
                {[2000, 5000, 10000, 25000, 50000, 100000].map(v => <option key={v} value={v}>{money(v)}</option>)}
              </select>
              <button className="btn" type="submit" disabled={busy}>{title.trim() ? 'Enregistrer' : 'Retirer'}</button>
            </div>
          </form>
        ) : couple.goalTarget ? (<>
          <p className="goal"><b>{couple.goalTitle}</b><span>{money(together)} / {money(couple.goalTarget)}</span></p>
          <div className="bar big"><i style={{ width: `${pct}%` }} /></div>
          <p className="muted">{pct >= 100 ? 'Objectif atteint, bravo à vous deux !' : `Encore ${money(couple.goalTarget - together)} gagnés ensemble pour y arriver.`}</p>
        </>) : <p className="muted">Un rêve à deux (un voyage, un resto…) : chaque mission réussie vous en rapproche.</p>}
      </div>

      {children}
    </div>
  );
}
