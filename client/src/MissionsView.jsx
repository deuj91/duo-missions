import { useState } from 'react';
import { Brief } from './BriefView.jsx';

/* Every mission I gave or received (couple and friends): "En cours" (to do, waiting for a check) and "Passées" (won or cancelled) */
export default function MissionsView({ missions, me, partner, newIds, myPos, now, onOpen, onCreate, who }) {
  const [part, setPart] = useState('now');
  const byDue = (a, b) => (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity) || b.createdAt.localeCompare(a.createdAt);
  const live = missions.filter(m => m.status === 'open' || m.status === 'done');
  const toValidate = live.filter(m => m.fromUser === me.id && m.status === 'done');
  const forMe = live.filter(m => m.toUser === me.id).sort(byDue);
  const theirs = live.filter(m => m.fromUser === me.id && m.status === 'open').sort(byDue);
  const endAt = m => m.status === 'cancelled' ? m.cancelledAt || m.createdAt : m.validatedAt || m.createdAt;
  const past = missions.filter(m => m.status === 'validated' || m.status === 'cancelled').sort((a, b) => (endAt(b) || '').localeCompare(endAt(a) || '')).slice(0, 150);
  const won = past.filter(m => m.status === 'validated').length;
  const props = { me, partner, newIds, myPos, now, onOpen, who };
  // a plain function (a component defined in render would remount the cards every tick and swallow taps)
  const section = (title, list, empty) => (
    <section className="bsec" key={title}>
      <h3>{title}<span className="count">{list.length}</span></h3>
      {list.length ? <div className="list">{list.map(m => <Brief key={m.id} m={m} {...props} />)}</div> : <p className="muted empty-line">{empty}</p>}
    </section>
  );
  return (
    <div className="view missions-view" tabIndex={-1}>
      <div className="vhead">
        <h2 className="title">Missions</h2>
        <button className="btn sm" onClick={onCreate}>Nouvelle mission</button>
      </div>
      <div className="seg missions-seg" role="tablist" aria-label="Missions">
        <button role="tab" aria-selected={part === 'now'} onClick={() => setPart('now')}>En cours <span>{live.length}</span></button>
        <button role="tab" aria-selected={part === 'past'} onClick={() => setPart('past')}>Passées <span>{past.length}</span></button>
      </div>
      {part === 'now' ? (<>
        {toValidate.length > 0 && section('À valider par toi', toValidate)}
        {section('Pour toi', forMe, 'Rien à faire pour le moment.')}
        {section('Données par toi', theirs, 'Aucune mission en cours chez tes proches.')}
      </>) : (
        <section className="bsec">
          <p className="muted past-sum">{won} réussie{won > 1 ? 's' : ''}{past.length - won ? ` · ${past.length - won} annulée${past.length - won > 1 ? 's' : ''}` : ''}</p>
          {past.length ? <div className="list">{past.map(m => <Brief key={m.id} m={m} {...props} />)}</div> : <p className="muted empty-line">Pas encore de mission terminée.</p>}
        </section>
      )}
    </div>
  );
}
