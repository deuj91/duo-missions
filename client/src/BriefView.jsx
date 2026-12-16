import { distanceKm, fmtKm, fmtDate, initial, money, catIcon, COLORS } from './lib.js';
import { DueChip } from './MissionCard.jsx';

function Brief({ m, me, partner, newIds, myPos, now, onOpen }) {
  const km = distanceKm(myPos, m);
  const from = m.fromUser === me.id ? me : partner;
  const st = m.status === 'validated' ? `Réussie le ${fmtDate(m.validatedAt)}`
    : m.status === 'done' ? (m.fromUser === me.id ? 'À valider' : 'En attente de validation')
      : m.toUser === me.id ? 'À faire' : `En cours chez ${partner.name}`;
  return (
    <button className={`brief${m.status === 'validated' ? ' past' : ''}`} onClick={() => onOpen(m)}>
      <span className="bicon" style={{ borderColor: COLORS[m.toUser === me.id ? me.slot : partner.slot] }} dangerouslySetInnerHTML={{ __html: catIcon(m.category, 18) }} />
      <span className="tx">
        <span className="btop">
          <span className="ini sm" aria-hidden="true">{initial(from.name)}</span>
          <b>{m.title}</b>
        </span>
        <small>
          {newIds.has(m.id) && <span className="tag new">Nouvelle</span>} {st}
          {km != null && m.status !== 'validated' ? ` · ${fmtKm(km)}` : ''}
        </small>
        <DueChip iso={m.dueAt} now={now} status={m.status} />
      </span>
      <span className="cash">{money(m.points)}</span>
    </button>
  );
}

export default function BriefView({ missions, me, partner, newIds, myPos, now, onOpen, onCreate }) {
  const byDue = (a, b) => (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity) || b.createdAt.localeCompare(a.createdAt);
  const toValidate = missions.filter(m => m.fromUser === me.id && m.status === 'done');
  const forMe = missions.filter(m => m.toUser === me.id && m.status !== 'validated').sort(byDue);
  const given = missions.filter(m => m.fromUser === me.id && m.status === 'open').sort(byDue);
  const history = missions.filter(m => m.status === 'validated').sort((a, b) => (b.validatedAt || '').localeCompare(a.validatedAt || '')).slice(0, 40);
  const props = { me, partner, newIds, myPos, now, onOpen };
  const Section = ({ title, list, empty }) => (
    <section className="bsec">
      <h3>{title}<span className="count">{list.length}</span></h3>
      {list.length ? <div className="list">{list.map(m => <Brief key={m.id} m={m} {...props} />)}</div> : <p className="muted">{empty}</p>}
    </section>
  );
  return (
    <div className="view brief-view" tabIndex={-1}>
      <div className="vhead">
        <h2 className="title">Brief</h2>
        <button className="btn sm" onClick={onCreate}>+ Nouvelle mission</button>
      </div>
      {toValidate.length > 0 && <Section title="À valider par toi" list={toValidate} />}
      <Section title="Tes missions" list={forMe} empty="Rien à faire pour le moment. Profites-en !" />
      <Section title={`Données à ${partner.name}`} list={given} empty={`Aucune mission en cours chez ${partner.name}.`} />
      <Section title="Journal" list={history} empty="Pas encore de mission réussie." />
    </div>
  );
}
