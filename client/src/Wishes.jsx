import { useState } from 'react';
import { api } from './lib.js';
import { useSwipeRef } from './gestures.js';

export const pairKey = (me, duo, couplePartner, coupleId) => (duo.id === couplePartner?.id && coupleId ? coupleId : `f:${[me.id, duo.id].sort().join(':')}`);

/** « À faire ensemble »: the duo's list of places to try and dreams; pinned on the map, ticked when done, one tap → a mission. */
export default function Wishes({ me, duo, pair, wishes, myPos, picked, focus, names, onPickMap, onMission, onClose, onChanged, toast }) {
  const sw = useSwipeRef(onClose);
  const [title, setTitle] = useState(() => sessionStorage.getItem('loove_wish') || '');
  const [where, setWhere] = useState(picked ? 'map' : 'none'); // none | here | map
  const [busy, setBusy] = useState(false);
  const list = wishes.filter(w => w.pair === pair);
  const todo = list.filter(w => !w.doneAt), done = list.filter(w => w.doneAt);
  const pos = where === 'here' ? myPos : where === 'map' ? picked : null;
  const keep = t => { setTitle(t); sessionStorage.setItem('loove_wish', t); };
  async function add() {
    setBusy(true);
    try {
      await api('POST', '/wishes', { with: duo.id, title: title.trim(), ...(pos ? { lat: pos.lat, lng: pos.lng, address: picked?.address || '' } : {}) });
      keep(''); setWhere('none'); onChanged?.();
    } catch (e) { toast?.(e.message, '', 'bad'); }
    setBusy(false);
  }
  const tick = async w => { try { await api('PUT', `/wishes/${w.id}`, { done: !w.doneAt }); onChanged?.(); if (!w.doneAt) toast?.('Fait ensemble ✅', w.title); } catch (e) { toast?.(e.message, '', 'bad'); } };
  const drop = async w => { try { await api('DELETE', `/wishes/${w.id}`); onChanged?.(); } catch (e) { toast?.(e.message, '', 'bad'); } };
  const row = w => (
    <li key={w.id} className={`${w.doneAt ? 'done' : ''}${focus === w.id ? ' focus' : ''}`}>
      <button className="w-tick" onClick={() => tick(w)} aria-pressed={!!w.doneAt} aria-label={w.doneAt ? `Décocher ${w.title}` : `Cocher ${w.title} : fait ensemble`}>{w.doneAt ? '✓' : ''}</button>
      <span className="w-tx"><b>{w.title}</b><small>{w.lat != null ? `📍 ${w.address || 'Sur la carte'} · ` : ''}{w.doneAt ? `fait le ${new Date(w.doneAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : `idée de ${w.by === me.id ? 'toi' : names(w.by)}`}</small></span>
      {!w.doneAt && <button className="btn sm ghost" onClick={() => onMission(w)} aria-label={`Faire de « ${w.title} » une mission`}>→ Mission</button>}
      <button className="w-x" onClick={() => drop(w)} aria-label={`Retirer ${w.title}`}>×</button>
    </li>
  );
  return (
    <div ref={sw} className="sheet on wishes-sheet" role="dialog" aria-modal="true" aria-label="À faire ensemble" data-testid="wishes">
      <div className="sheet-h"><h2>📌 À faire ensemble</h2><button className="x" onClick={onClose} aria-label="Fermer">×</button></div>
      <p className="muted small">Vos envies avec {duo.name} : restos à tester, lieux à voir, rêves. Celles qui ont un lieu s'affichent sur la carte.</p>
      <div className="w-add">
        <input className="in" maxLength={80} value={title} onChange={e => keep(e.target.value)} placeholder="Tester le resto japonais du port" aria-label="Nouvelle idée" />
        <div className="seg" role="radiogroup" aria-label="Lieu">
          {[['none', 'Sans lieu'], ['here', 'Ici'], ['map', picked ? 'Sur la carte ✓' : 'Sur la carte']].map(([k, l]) => (
            <button key={k} role="radio" aria-checked={where === k} className={where === k ? 'on' : ''} onClick={() => { if (k === 'map' && !picked) onPickMap(); else setWhere(k); }}>{l}</button>
          ))}
        </div>
        <button className="btn wide" disabled={busy || title.trim().length < 2 || (where === 'here' && !myPos)} onClick={add}>Ajouter à notre liste</button>
      </div>
      {todo.length > 0 && <ul className="w-list">{todo.map(row)}</ul>}
      {!list.length && <p className="muted center">Votre liste est vide : ajoutez votre première envie !</p>}
      {done.length > 0 && (<><p className="f">Déjà fait ensemble · {done.length}</p><ul className="w-list">{done.map(row)}</ul></>)}
    </div>
  );
}
