import { useMemo } from 'react';
import { store } from './lib.js';
import { Avatar } from './ui.jsx';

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
      <p className="muted small">Choisis avec qui tu joues maintenant. Il est choisi d'avance pour les messages, « Je rentre » et les idées d'activités. Les missions à points restent avec ton couple.</p>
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
      <button type="button" className="btn ghost" onClick={onInvite}>Inviter un ami sur Loove</button>
    </div>
  );
}
