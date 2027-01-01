import { AgendaRow } from './Agenda.jsx';
import { on as shows } from '../../shared/features.js';
import { useEffect, useRef, useState } from 'react';
import { BirthPick, birthOk } from './BirthPick.jsx';
import { signOf } from './zodiac.js';
import { ThinkButton, useThinkPress } from './Think.jsx';
import { money, complicity, rankOf, COLORS, initial, streaks, weekStartLocal, weekScore, store, seenLabel, lookOf, TITLES } from './lib.js';
import { useAvatar } from './ui.jsx';
import { MOODS } from '../../shared/moods.js';
import ShopList from './ShopList.jsx';
import StoriesBar from './Stories.jsx';
import LoyaltyCard from './Loyalty.jsx';
import { TogetherCard, SouvenirsRow } from './Together.jsx';
import { WheelRow } from './Wheel.jsx';
import { ProfileRow } from './Themes.jsx';
import { TitlesRow } from './Cards.jsx';
import { AvatarCard, PersonalizeRow } from './Rewards.jsx';
import { AssistantRow, CalendarRow, LevelCard, OurDatesRow, ShopRow, VaultRow } from './Extras.jsx';
import { dayKey } from '../../shared/challenges.js';

const HEART = 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z';
const CAM = 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z';

/** a number that rolls to its new value (points won), instantly when motion is reduced */
function useCountUp(value, ms = 700) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current, b = value;
    from.current = value;
    if (a === b || typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(b); return undefined; }
    let raf, t0;
    const step = t => { t0 ??= t; const k = Math.min(1, (t - t0) / ms); setShown(Math.round(a + (b - a) * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}
function Rolling({ value, fmt = v => v }) { return <>{fmt(useCountUp(value))}</>; }

/** One of the two "characters": big portrait cut at an angle, name, rank and points. */
function Fighter({ user, earned, balance, mine, side, onPick, mood, birthday, onThink }) {
  const press = useThinkPress(mine ? null : user, onThink, onThink);
  const sign = signOf(birthday);
  const url = useAvatar(user.avatarId);
  const rank = rankOf(earned);
  const input = useRef(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (mine) return; const t = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(t); }, [mine]);
  const seen = mine ? '' : seenLabel(user, now);
  return (
    <div className={`portrait fighter ${side}${mine ? ' mine' : ''}`} style={{ '--c': COLORS[user.slot] }}>
      <div className={`f-art${mine ? '' : ' think-ok'}${lookOf(user.id).frame ? ` ${lookOf(user.id).frame}` : ''}`} {...(mine ? {} : press)}>
        {url
          ? <img src={url} alt={`Photo de ${user.name}`} draggable={false} />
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
        {shows('scores') && <div className="prank"><span>Niv. {rank.level}</span>{TITLES[lookOf(user.id).title] || rank.title}</div>}
        {sign && <div className="f-sign" aria-label={`Signe : ${sign.name}`}><b aria-hidden="true">{sign.sym}</b>{sign.name}</div>}
        {shows('scores') && <div className="f-pts"><Rolling value={balance} fmt={money} /></div>}
        {!shows('humeur') ? null : mood && mood.day === dayKey()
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
/** « Votre parcours »: every way the duo grows, in one card — the couple's level, the season, loyalty, trophies, titles. */
const PARCOURS = [['couple', 'Couple'], ['saison', 'Saison'], ['fidelite', 'Fidélité'], ['succes', 'Succès'], ['titres', 'Titres']];
export function Parcours({ panes, summary = null }) {
  const [tab, setTab] = useState(() => { const v = store.get('loove_parcours'); return PARCOURS.some(([k]) => k === v) ? v : 'couple'; });
  const box = useRef(null);
  const pick = k => { setTab(k); store.set('loove_parcours', k); };
  useEffect(() => {
    // a trophy just won (its notification): show the trophies
    const on = e => { if (e.detail !== 'progress') return; pick('succes'); setTimeout(() => box.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 60); };
    window.addEventListener('dm-fold', on);
    return () => window.removeEventListener('dm-fold', on);
  }, []);
  const shown = PARCOURS.filter(([k]) => panes[k]);
  const cur = panes[tab] ? tab : shown[0]?.[0];
  return (
    <section className="parcours" ref={box} aria-label="Votre parcours" data-testid="parcours" data-fold="progress">
      <div className="pc-head"><h3>Votre parcours</h3>{summary && <small>{summary}</small>}</div>
      <div className="pc-tabs" role="tablist" aria-label="Votre parcours">
        {shown.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={cur === k} className={cur === k ? 'on' : ''} onClick={() => pick(k)} data-testid={`parcours-${k}`}>{l}</button>
        ))}
      </div>
      <div className="pc-pane" role="tabpanel" key={cur}>{panes[cur]}</div>
    </section>
  );
}

function Fold({ id, title, summary, children, defaultOpen = false }) {
  const [open, setOpen] = useState(() => { const v = store.get(`dm_fold_${id}`); return v == null ? defaultOpen : v === '1'; });
  const toggle = () => setOpen(o => { store.set(`dm_fold_${id}`, o ? '0' : '1'); return !o; });
  const box = useRef(null);
  useEffect(() => {
    const on = e => { if (e.detail !== id) return; setOpen(true); store.set(`dm_fold_${id}`, '1'); setTimeout(() => box.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 60); };
    window.addEventListener('dm-fold', on);
    return () => window.removeEventListener('dm-fold', on);
  }, [id]);
  return (
    <section className={`fold${open ? ' open' : ''}`} ref={box} data-fold={id}>
      <button className="fold-head" aria-expanded={open} onClick={toggle}>
        <span className="ptitle">{title}</span>
        <span className="fold-sum">{summary}</span>
        <svg className="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && <div className="fold-body">{children}</div>}
    </section>
  );
}

/** Upcoming birthdays of my partner and my people (the next 30 days), and mine. */
function upcomingBirthdays(state, now) {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const inDays = md => {
    if (!md) return null;
    const [mo, da] = md.split('-').map(Number);
    const on = y => { const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; return new Date(y, mo - 1, mo === 2 && da === 29 && !leap ? 28 : da); };
    let d = on(today.getFullYear()); if (d < today) d = on(today.getFullYear() + 1);
    return { n: Math.round((d - today) / 86400000), d };
  };
  const people = [state.partner, ...Object.values(state.circle?.people || {})].filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const p of people) {
    if (seen.has(p.id) || !p.birthday) continue;
    seen.add(p.id);
    const x = inDays(p.birthday);
    if (x && x.n <= 30) out.push({ id: p.id, name: p.name, ...x });
  }
  const mine = state.me.birthDate && inDays(state.me.birthDate.slice(-5));
  if (mine && mine.n === 0) out.push({ id: state.me.id, name: state.me.name, me: true, ...mine });
  return out.sort((a, b) => a.n - b.n);
}
const dayLabel = d => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

function BirthAsk({ busy, onBirth }) {
  const [v, setV] = useState('');
  const [later, setLater] = useState(() => Date.now() - Number(store.get('loove_birth_later') || 0) < 7 * 86400_000);
  if (later) return null;
  return (
    <form className="birthask" onSubmit={e => { e.preventDefault(); if (birthOk(v)) onBirth(v); }}>
      <span className="ba-ic" aria-hidden="true">🎂</span>
      <div className="ba-tx">
        <label htmlFor="ba-date"><b>Ton anniversaire</b></label>
        <small>Le jour et le mois seulement : tes proches pensent à ton anniversaire, et vous découvrez vos signes.</small>
        <div className="inline">
          <BirthPick id="ba-date" value={v} onChange={setV} />
          <button className="btn sm" type="submit" disabled={busy || !birthOk(v)}>Enregistrer</button>
        </div>
        <button type="button" className="link" onClick={() => { store.set('loove_birth_later', String(Date.now())); setLater(true); }}>Plus tard</button>
      </div>
    </form>
  );
}

export default function DuoView({ state, busy, onAvatar, onGoal, onGo, season = null, now = Date.now(), toast, children, brief = null, progress = null, onBirth, recap = null }) {
  const { me, partner, missions, balances, couple } = state;
  const bal = id => balances[id] || { earned: 0, spent: 0, balance: 0 };
  const hearts = complicity(missions);
  const thought = r => (r instanceof Error ? toast?.(r.message, '', 'bad') : toast?.(`💓 Envoyé à ${partner.name}`, 'Son téléphone vient de vibrer'));
  const together = bal(me.id).earned + bal(partner.id).earned;
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(couple.goalTitle || '');
  const [target, setTarget] = useState(couple.goalTarget || 20);
  const pct = couple.goalTarget ? Math.min(100, Math.round((together / couple.goalTarget) * 100)) : 0;
  const left = me.slot === 'A' ? me : partner, right = me.slot === 'A' ? partner : me;
  const week = weekScore(missions, [left.id, right.id], weekStartLocal(now));
  const run = streaks(missions, me.id, now);
  const bdays = upcomingBirthdays(state, now);

  // everything waiting for me, in one place
  const todo = [
    [missions.filter(m => m.fromUser === me.id && m.status === 'done').length, n => `${n} mission${n > 1 ? 's' : ''} à valider`, () => onGo?.('missions')],
    [missions.filter(m => m.toUser === me.id && m.status === 'open').length, n => `${n} mission${n > 1 ? 's' : ''} à faire`, () => onGo?.('missions')],
    [(state.dates || []).filter(d => d.status === 'pending' && d.to === me.id).length, n => `${n} rendez-vous à accepter`, () => document.querySelector('.bsec.dates')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })],
    shows('services') && [(state.offers || []).filter(o => o.status === 'pending' && o.to === me.id).length, n => `${n} service${n > 1 ? 's' : ''} proposé${n > 1 ? 's' : ''} : réponds vite`, () => document.querySelector('.offers')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })],
    shows('services') && [(state.offers || []).filter(o => o.status === 'accepted' && o.from === me.id).length, n => `${n} commande${n > 1 ? 's' : ''} à prendre pour ${state.partner?.name || 'l\'autre'}`, () => document.querySelector('.offers')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })],
  ].filter(x => x && x[0] > 0);

  return (
    <div className="view duo" tabIndex={-1}>
      <StoriesBar me={me} toast={toast} />
      <TogetherCard couple={state.couple} partner={state.partner} reload={() => window.dispatchEvent(new Event('dm-reload'))} toast={toast} />
      <section className="stage hero" aria-label="Votre duo">
        <div className="portraits fighters">
          <Fighter user={left} earned={bal(left.id).earned} balance={bal(left.id).balance} mine={left.id === me.id} side="left" onPick={onAvatar} onThink={thought} mood={state.moods?.[left.id]} birthday={left.id === me.id ? me.birthDate : left.birthday} />
          {shows('scores') ? <div className="vs" aria-label={`Score de la semaine : ${left.name} ${week[left.id]}, ${right.name} ${week[right.id]}`}>
            <small>Semaine</small>
            <b style={{ color: COLORS[left.slot] }}>{week[left.id]}</b>
            <i>VS</i>
            <b style={{ color: COLORS[right.slot] }}>{week[right.id]}</b>
          </div> : <div className="vs duo-heart" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="#ff3d8b"><path d={HEART} /></svg></div>}
          <Fighter user={right} earned={bal(right.id).earned} balance={bal(right.id).balance} mine={right.id === me.id} side="right" onPick={onAvatar} onThink={thought} mood={state.moods?.[right.id]} birthday={right.id === me.id ? me.birthDate : right.birthday} />
        </div>
      </section>

      {shows('scores') && <div className="statsbar kpis" role="list">
        <div className="kpi" role="listitem"><small>Mes points</small><b><Rolling value={bal(me.id).balance} fmt={money} /></b></div>
        <div className="kpi" role="listitem"><small>Série</small><b>{run.current} j{run.current > 0 ? ' 🔥' : ''}</b></div>
        <div className="kpi hot" role="listitem" aria-label={`Complicité ${hearts} sur 4`}>
          <small>Complicité</small>
          <b className="hearts">{[0, 1, 2, 3].map(i => <svg key={i} width="15" height="15" viewBox="0 0 24 24" fill={i < hearts ? '#ff3d8b' : 'rgba(255,255,255,.18)'} aria-hidden="true"><path d={HEART} /></svg>)}<span className="hn">{hearts}/4</span></b>
        </div>
      </div>}
      {partner && <div className="think-row"><div><div className="think-btns"><ThinkButton user={partner} toast={toast} />{shows('michemin') && <button className="mid-btn" data-testid="midpoint-btn" onClick={() => window.dispatchEvent(new CustomEvent('dm-midpoint'))}><span className="ic" aria-hidden="true">📍</span>À mi-chemin</button>}{shows('mots') && <button className="mid-btn" data-testid="note-btn" onClick={() => window.dispatchEvent(new CustomEvent('dm-note-new'))}><span className="ic" aria-hidden="true">💌</span>Cacher un mot</button>}{shows('idees') && <button className="mid-btn" data-testid="plan-btn" onClick={() => window.dispatchEvent(new CustomEvent('dm-plan'))}><span className="ic" aria-hidden="true">✨</span>Idée de sortie</button>}{shows('envies') && <button className="mid-btn" data-testid="wish-btn" onClick={() => window.dispatchEvent(new CustomEvent('dm-wishes'))}><span className="ic" aria-hidden="true">📌</span>À faire ensemble</button>}</div></div></div>}

      {recap}
      <section className="nowcard" aria-label="Aujourd'hui">
        <h3>Aujourd'hui</h3>
        {bdays.map(b => (
          <div key={b.id} className={`bday${b.n === 0 ? ' today' : ''}`} data-testid="birthday">
            <span className="bd-ic" aria-hidden="true">🎂</span>
            <span>{b.me ? <b>Joyeux anniversaire {b.name} !</b> : b.n === 0 ? <><b>C'est l'anniversaire de {b.name}</b> aujourd'hui</> : <>Anniversaire de <b>{b.name}</b> {b.n === 1 ? 'demain' : `dans ${b.n} jours`}<small>{dayLabel(b.d)}</small></>}</span>
          </div>
        ))}
        {todo.map(([n, label, go]) => (
          <button key={label(n)} className="now-item" onClick={go}><span className="dot" aria-hidden="true" />{label(n)}<span className="go" aria-hidden="true">›</span></button>
        ))}
        {!todo.length && !bdays.length && <p className="muted small now-empty">{shows('defi') ? 'Rien qui attend : envoie une mission ou relève le défi du jour.' : 'Rien qui attend.'}</p>}
      </section>
      {!me.birthDate && onBirth && <BirthAsk busy={busy} onBirth={onBirth} />}
      {brief}
      {/* the duo's progression in one place, then avatars and every shortcut */}
      {shows('scores') && <Parcours summary={`Niv. ${rankOf(bal(me.id).earned).level} · ${rankOf(bal(me.id).earned).title}`}
        panes={{ couple: <LevelCard />, saison: season, fidelite: shows('fidelite') ? <LoyaltyCard /> : null, succes: progress, titres: <TitlesRow /> }} />}
      <AvatarCard me={me} partner={state.partner} />
      {shows('jeudansnous') && <CalendarRow />}
      <div className="nous-tiles">
        <WheelRow />
        <AgendaRow tile />
        <OurDatesRow duo={partner} />
        <SouvenirsRow />
        <VaultRow scope={state.couple?.id ? `couple:${state.couple.id}` : null} me={me} names={{ [me.id]: me.name, [partner.id]: partner.name }} title={partner.name} />
        {shows('jeudansnous') && <ShopRow />}
        <PersonalizeRow me={me} hasCouple={true} />
        <ProfileRow me={me} />
        <AssistantRow />
      </div>
      {shows('scores') && <div className="panel card goalcard">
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
      </div>}

      <Fold id="list" title="Liste de courses" summary="Partagée en direct">
        <ShopList scope={`couple:${state.couple.id}`} title="du couple" me={me} names={{ [partner.id]: partner.name }} toast={toast || (() => {})} />
      </Fold>
      {shows('recompenses') && <Fold id="shop" title="Boutique" summary={`${state.rewards.filter(r => r.offeredBy === partner.id).length} récompense${state.rewards.filter(r => r.offeredBy === partner.id).length > 1 ? 's' : ''} · ${money(bal(me.id).balance)}`}>
        {children}
      </Fold>}
    </div>
  );
}
