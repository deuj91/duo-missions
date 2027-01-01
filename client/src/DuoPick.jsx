import { AgendaRow } from './Agenda.jsx';
import { on as shows } from '../../shared/features.js';
import { useMemo } from 'react';
import { store } from './lib.js';
import { MOODS } from '../../shared/moods.js';
import { signOf } from './zodiac.js';
import { ThinkButton } from './Think.jsx';
import StoriesBar from './Stories.jsx';
import { Parcours } from './DuoView.jsx';
import LoyaltyCard from './Loyalty.jsx';
import { SouvenirsRow } from './Together.jsx';
import { WheelRow } from './Wheel.jsx';
import { ProfileRow } from './Themes.jsx';
import { TitlesRow } from './Cards.jsx';
import { AvatarCard, PersonalizeRow } from './Rewards.jsx';
import { AssistantRow, CalendarRow, OurDatesRow, ShopRow, VaultRow } from './Extras.jsx';
import { Avatar, useAvatar } from './ui.jsx';

/* « Mon duo du moment » : the person shown next to me at the top, chosen in one tap (my couple or a friend).
   It is picked in advance for messages, « Je rentre », « Bien arrivé·e » and activity ideas.
   Missions with points stay with the couple. Remembered on this phone. */
const key = meId => `loove_duo_${meId}`;
export const currentDuoId = () => store.get('loove_duo_current') || null;

export function useDuo(state) {
  const me = state.me;
  const people = useMemo(() => {
    const out = [];
    if (state.partner) out.push({ ...state.partner, relation: 'couple' });
    for (const f of state.circle?.friends || []) if (!out.some(p => p.id === f.id)) out.push({ ...f, relation: 'friend' });
    return out;
  }, [state.partner, state.circle?.friends]);
  const saved = store.get(key(me.id));
  const duo = people.find(p => p.id === saved) || people[0] || null;
  if (duo) store.set('loove_duo_current', duo.id);
  const choose = id => { store.set(key(me.id), id); store.set('loove_duo_current', id); };
  return { duo, people, choose, isCouple: !duo || duo.relation === 'couple' };
}

export function DuoPicker({ people, duo, onChoose, onInvite }) {
  return (
    <div className="duopick">
      <p className="muted small">Choisis avec qui tu joues maintenant : missions, messages, « Je rentre » et idées sont préparés pour ce duo.</p>
      <ul className="dp-list" role="radiogroup" aria-label="Mon duo du moment">
        {people.map(p => (
          <li key={p.id}>
            <button type="button" role="radio" aria-checked={duo?.id === p.id} className={`dp-row${duo?.id === p.id ? ' on' : ''}`} onClick={() => onChoose(p.id)}>
              <Avatar user={p} size={44} />
              <span className="dp-tx"><b>{p.name}</b><small>{p.relation === 'couple' ? 'Mon couple' : 'Ami·e'}{p.online ? ' · en ligne' : ''}</small></span>
              <span className="dp-check" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {people.length < 2 && <p className="muted small">Ajoute des amis pour former d'autres duos.</p>}
      <button type="button" className="btn ghost" onClick={onInvite}>Inviter un ami sur Balisou</button>
    </div>
  );
}

/* « Nous » with a friend: the two of us, and what we can do together right now */
const ACT_ICONS = {
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z" />,
  idea: <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />,
  home: <><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></>,
  ok: <><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16 10" /></>,
};
function Face({ user, color }) {
  const url = useAvatar(user.avatarId);
  return (
    <div className="f-art" style={{ '--c': color }}>
      {url ? <img src={url} alt={`Photo de ${user.name}`} /> : (
        <svg className="silhouette" viewBox="0 0 120 160" aria-hidden="true"><text x="60" y="62" textAnchor="middle">{(user.name || '?').trim().charAt(0).toUpperCase()}</text></svg>
      )}
    </div>
  );
}
export function FriendDuo({ state, duo, onCouple, now = Date.now(), recap = null, season = null }) {
  const me = state.me;
  const conv = (state.circle?.convs || []).find(v => v.kind === 'dm' && v.with?.includes(duo.id));
  const bday = (() => {
    if (!duo.birthday) return null;
    const [mo, da] = duo.birthday.split('-').map(Number);
    const t = new Date(now); t.setHours(0, 0, 0, 0);
    let d = new Date(t.getFullYear(), mo - 1, da); if (d < t) d = new Date(t.getFullYear() + 1, mo - 1, da);
    const n = Math.round((d - t) / 86400000);
    return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} · ${n === 0 ? 'aujourd\'hui 🎉' : n === 1 ? 'demain' : `dans ${n} jours`}`;
  })();
  const go = (name, detail) => window.dispatchEvent(new CustomEvent(name, detail ? { detail } : undefined));
  const actions = [
    ['chat', 'Écrire', `Discuter avec ${duo.name}`, () => go('dm-chat', conv ? { conv: conv.id } : undefined)],
    ['idea', 'Proposer', 'Une activité, une sortie', () => go('dm-people', { pane: 'activity', target: { kind: 'user', id: duo.id, name: duo.name } })],
    ['home', 'Je rentre', `${duo.name} suit ton trajet`, () => go('dm-people', { pane: 'trip' })],
    ['ok', 'Bien arrivé·e', 'Le prévenir en un tap', () => go('dm-people', { pane: 'arrived' })],
  ];
  return (
    <div className="view duo friend-duo" tabIndex={-1}>
      <StoriesBar me={me} />
      <AvatarCard me={me} partner={duo} />
      {shows('scores') && <Parcours panes={{ saison: season, fidelite: shows('fidelite') ? <LoyaltyCard /> : null, titres: <TitlesRow /> }} />}
      {shows('jeudansnous') && <CalendarRow />}
      <div className="nous-tiles">
        <WheelRow />
        <AgendaRow tile />
        <OurDatesRow duo={duo} />
        <SouvenirsRow />
        <VaultRow scope={conv?.id || null} me={me} names={{ [me.id]: me.name, [duo.id]: duo.name }} title={duo.name} />
        {shows('jeudansnous') && <ShopRow />}
        <PersonalizeRow me={me} hasCouple={false} />
        <ProfileRow me={me} />
        <AssistantRow />
      </div>
      <section className="stage hero" aria-label={`Votre duo : ${me.name} et ${duo.name}`}>
        <div className="portraits fighters">
          <div className="fighter left mine"><Face user={me} color="#4fb3ff" /><div className="f-info"><div className="pname">{me.name}</div></div></div>
          <div className="vs fd-mid" aria-hidden="true"><small>Duo</small><b className="fd-amp">&amp;</b><i>Ami·e</i></div>
          <div className="fighter right"><Face user={duo} color="#b98cff" /><div className="f-info"><div className="pname">{duo.name}</div>
            <div className={`f-seen${duo.online ? ' on' : ''}`}>{duo.online ? 'En ligne' : 'Hors ligne'}</div></div></div>
        </div>
      </section>
      <div className="fd-actions">
        {actions.map(([ic, label, sub, fn]) => (
          <button key={ic} className="fd-act" onClick={fn}>
            <span className="fd-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ACT_ICONS[ic]}</svg></span>
            <b>{label}</b><small>{sub}</small>
          </button>
        ))}
      </div>
      <div className="think-row"><div className="think-btns"><ThinkButton user={duo} />{shows('michemin') && <button className="mid-btn" data-testid="midpoint-btn" onClick={() => window.dispatchEvent(new CustomEvent('dm-midpoint'))}><span className="ic" aria-hidden="true">📍</span>À mi-chemin</button>}{shows('mots') && <button className="mid-btn" data-testid="note-btn" onClick={() => window.dispatchEvent(new CustomEvent('dm-note-new'))}><span className="ic" aria-hidden="true">💌</span>Cacher un mot</button>}{shows('idees') && <button className="mid-btn" data-testid="plan-btn" onClick={() => window.dispatchEvent(new CustomEvent('dm-plan'))}><span className="ic" aria-hidden="true">✨</span>Idée de sortie</button>}{shows('envies') && <button className="mid-btn" data-testid="wish-btn" onClick={() => window.dispatchEvent(new CustomEvent('dm-wishes'))}><span className="ic" aria-hidden="true">📌</span>À faire ensemble</button>}</div></div>
      {recap}
      <section className="nowcard fd-info" aria-label={`À propos de ${duo.name}`}>
        <h3>{duo.name}</h3>
        <p className="fd-row"><span>Anniversaire</span><b>{bday ? `${bday}${signOf(duo.birthday) ? ` · ${signOf(duo.birthday).sym} ${signOf(duo.birthday).name}` : ''}` : 'pas encore renseigné'}</b></p>
        {shows('humeur') && duo.mood && <p className="fd-row"><span>Son humeur envers toi</span><b>{duo.mood.mood === 'other' ? duo.mood.note : `${MOODS[duo.mood.mood]?.emoji || ''} ${MOODS[duo.mood.mood]?.label || ''}`}</b></p>}
      </section>
      <button className="panel fd-couple" onClick={onCouple || (() => window.dispatchEvent(new Event('dm-pair')))}>
        {onCouple ? <span><b>Revenir à mon couple</b><small>{shows('defi') ? <>Défis du jour, rendez-vous et récompenses avec {state.partner?.name}</> : 'Rendez-vous, courses et coffre-fort à deux'}</small></span>
          : <span><b>Former mon couple</b><small>{shows('defi') ? 'Défis du jour, rendez-vous, récompenses à deux' : 'Rendez-vous, courses et coffre-fort à deux'}</small></span>}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </button>
    </div>
  );
}

/* « Nous » before anyone: Balisou is played with someone */
export function NoDuo({ me }) {
  const go = (name, detail) => window.dispatchEvent(new CustomEvent(name, detail ? { detail } : undefined));
  return (
    <div className="view duo friend-duo noduo" tabIndex={-1}>
      <section className="stage hero" aria-label="Ton duo">
        <div className="portraits fighters">
          <div className="fighter left mine"><Face user={me} color="#4fb3ff" /><div className="f-info"><div className="pname">{me.name}</div></div></div>
          <div className="vs fd-mid" aria-hidden="true"><small>Duo</small><b className="fd-amp">&amp;</b><i>à venir</i></div>
          <div className="fighter right"><div className="f-art nd-empty" style={{ '--c': '#b98cff' }}><span aria-hidden="true">?</span></div><div className="f-info"><div className="pname">Ton duo</div></div></div>
        </div>
      </section>
      <section className="nowcard nd-card">
        <h3>Balisou se joue à deux</h3>
        <p className="muted">{shows('scores') ? 'Ton couple, un ami, une amie, ta sœur… Invite quelqu\'un : vous vous enverrez des missions sur la carte, avec des points à gagner.' : 'Ton couple, un ami, une amie, ta sœur… Invite quelqu\'un : vous vous enverrez des missions sur la carte.'}</p>
        <button className="btn" onClick={() => go('dm-people', { pane: 'invite' })}>Inviter un proche</button>
        <button className="btn ghost" onClick={() => go('dm-pair')}>Former mon couple</button>
      </section>
      <AvatarCard me={me} />
      <div className="nous-tiles">
        <WheelRow />
        {shows('jeudansnous') && <ShopRow />}
        <PersonalizeRow me={me} hasCouple={false} />
        {shows('scores') && <TitlesRow />}
        <ProfileRow me={me} />
        <AssistantRow />
      </div>
    </div>
  );
}
