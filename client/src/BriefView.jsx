import { on as shows } from '../../shared/features.js';
import { useState } from 'react';
import { TaxiRow } from './Taxi.jsx';
import { distanceKm, fmtKm, fmtDate, initial, money, catIcon, COLORS, navApps, store, addToCalendar } from './lib.js';
import { PLACE_TYPES } from './places.js';
import { OffersSection } from './Offers.jsx';
import { DueChip } from './MissionCard.jsx';

export function Brief({ m, me, partner, newIds, myPos, now, onOpen, who }) {
  const km = distanceKm(myPos, m);
  // the other person of the mission: my couple or a friend
  const person = id => (id === me.id ? me : who?.(id) || partner || { name: '?', slot: 'B' });
  const from = person(m.fromUser), to = person(m.toUser);
  const st = m.betLost ? `😬 Pari perdu · ${fmtDate(m.cancelledAt || m.createdAt)}` : m.status === 'cancelled' ? `Annulée le ${fmtDate(m.cancelledAt || m.createdAt)}`
    : m.status === 'validated' ? `Réussie le ${fmtDate(m.validatedAt)}`
    : m.status === 'done' ? (m.fromUser === me.id ? 'À valider' : 'En attente de validation')
      : m.toUser === me.id ? `À faire pour ${from.name}` : `En cours chez ${to.name}`;
  return (
    <button className={`brief${m.status === 'validated' || m.status === 'cancelled' ? ' past' : ''}${m.status === 'cancelled' ? ' cancelled' : ''}`}
      onClick={() => (m.status === 'cancelled' ? null : onOpen(m))} aria-disabled={m.status === 'cancelled' || undefined}>
      <span className="bicon" style={{ borderColor: COLORS[to.slot] || to.color || '#b98cff' }} dangerouslySetInnerHTML={{ __html: catIcon(m.category, 18) }} />
      <span className="tx">
        <span className="btop">
          <span className="ini sm" aria-hidden="true">{initial(from.name)}</span>
          <b>{m.title}</b>
        </span>
        <small>
          {newIds.has(m.id) && <span className="tag new">Nouvelle</span>} {st}
          {km != null && (m.status === 'open' || m.status === 'done') ? ` · ${fmtKm(km)}` : ''}
        </small>
        <DueChip iso={m.dueAt} now={now} status={m.status} />
      </span>
      {shows('scores') && <span className={`cash${m.status === 'cancelled' && !m.betLost ? ' off' : ''}${m.betLost ? ' minus' : ''}`}>{m.betLost ? `−${money(m.points)}` : m.bet && m.status !== 'validated' ? `🎲 ${money(m.points * 2)}` : money(m.points)}</span>}
    </button>
  );
}

/* the daily challenge: I take it up myself (my partner validates it), or I send it in one tap */
function Challenge({ challenge, missions, me, partner, busy, onChallenge, onOpen }) {
  const today = m => m.challengeDay === challenge.day;
  const mine = missions.find(m => today(m) && m.toUser === me.id);
  const sent = missions.find(m => today(m) && m.toUser === partner.id);
  const state = !mine ? null : mine.status === 'validated' ? 'won' : mine.status === 'done' ? 'wait' : mine.status === 'open' ? 'todo' : 'other';
  return (
    <section className={`challenge${state === 'won' ? ' won' : ''}`} aria-label="Défi du jour">
      <div className="ch-top"><span className="ch-tag">Défi du jour</span><i dangerouslySetInnerHTML={{ __html: catIcon(challenge.category, 18, 'currentColor') }} /></div>
      <h3>{challenge.title}</h3>
      {challenge.description && <p className="muted">{challenge.description}</p>}
      {!mine && <button className="btn" disabled={busy} onClick={() => onChallenge('take')}>Je relève le défi</button>}
      {state === 'todo' && <><p className="ch-state">Défi relevé : à toi de jouer 💪</p><button className="btn" onClick={() => onOpen(mine.id)}>C'est fait ✓</button></>}
      {state === 'wait' && <p className="ch-state">Bravo ! {partner.name} doit valider pour ton point ✓</p>}
      {state === 'won' && <p className="ch-state">Défi réussi 🎉 +{mine.points} point{mine.points > 1 ? 's' : ''}</p>}
      {!sent ? <button className="link ch-send" disabled={busy} onClick={() => onChallenge('send')}>ou l'envoyer à {partner.name}</button>
        : <p className="muted small ch-sent">{sent.status === 'validated' ? `${partner.name} a réussi ce défi 🎉` : `Aussi envoyé à ${partner.name} ✓`}</p>}
    </section>
  );
}

export default function BriefView({ missions, me, partner, newIds, myPos, now, onOpen, onCreate, challenge, onChallenge, dates = [], onDate, offers = [], onOffer, onNewOffer, busy, onMissions, toast, embedded = false }) {
  const byDue = (a, b) => (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity) || b.createdAt.localeCompare(a.createdAt);
  const toValidate = missions.filter(m => m.fromUser === me.id && m.status === 'done');
  const forMe = missions.filter(m => m.toUser === me.id && m.status !== 'validated').sort(byDue);
  const given = missions.filter(m => m.fromUser === me.id && m.status === 'open').sort(byDue);
  if (embedded) return (
    <div className="brief-in">
      {shows('defi') && challenge && <Challenge challenge={challenge} missions={missions} me={me} partner={partner} busy={busy} onChallenge={onChallenge} onOpen={onOpen} />}
      {shows('services') && <OffersSection offers={offers} me={me} partner={partner} now={now} myPos={myPos} busy={busy} onAct={onOffer} onNew={onNewOffer} />}
      <Dates toast={toast} dates={dates} me={me} partner={partner} now={now} myPos={myPos} busy={busy} onDate={onDate} />
    </div>
  );
  return (
    <div className="view brief-view" tabIndex={-1}>
      <div className="vhead">
        <h2 className="title">Brief</h2>
        <button className="btn sm" onClick={onCreate}>Nouvelle mission</button>
      </div>
      {shows('defi') && challenge && <Challenge challenge={challenge} missions={missions} me={me} partner={partner} busy={busy} onChallenge={onChallenge} onOpen={onOpen} />}
      {shows('services') && <OffersSection offers={offers} me={me} partner={partner} now={now} myPos={myPos} busy={busy} onAct={onOffer} onNew={onNewOffer} />}
      <Dates toast={toast} dates={dates} me={me} partner={partner} now={now} myPos={myPos} busy={busy} onDate={onDate} />
      <button className="brief-sum" onClick={onMissions} aria-label="Voir les missions en cours">
        <span><b>{forMe.length}</b> pour toi</span>
        <span><b>{given.length}</b> chez {partner.name}</span>
        {toValidate.length > 0 && <span className="hot"><b>{toValidate.length}</b> à valider</span>}
        <i aria-hidden="true">›</i>
      </button>
    </div>
  );
}

const whenLabel = (iso, now) => {
  const d = new Date(iso), today = new Date(now);
  const day = d.toDateString() === today.toDateString() ? 'Aujourd\'hui'
    : d.toDateString() === new Date(now + 86400_000).toDateString() ? 'Demain'
      : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
};

/** Dates: proposals to answer, proposals waiting, and the next ones agreed. */
function Dates({ dates, me, partner, now, myPos, busy, onDate, toast }) {
  const [nav, setNav] = useState(null);
  const live = dates.filter(d => (d.status === 'pending' || d.status === 'accepted') && Date.parse(d.at) > now - 3 * 3600_000).sort((a, b) => a.at.localeCompare(b.at));
  if (!live.length) return null;
  return (
    <section className="bsec dates" aria-label="Rendez-vous">
      <h3>Rendez-vous<span className="count">{live.length}</span></h3>
      <div className="list">
        {live.map(d => {
          const t = PLACE_TYPES[d.type];
          const forMe = d.status === 'pending' && d.to === me.id;
          const km = distanceKm(myPos, d);
          return (
            <article key={d.id} className={`date ${d.status}`} data-testid="date">
              <div className="d-top">
                <span className="placeico sm" style={{ background: t?.color || 'var(--pink)' }} aria-hidden="true">
                  {t && <svg width="14" height="14" viewBox="0 0 24 24" fill={t.mode === 'fill' ? '#fff' : 'none'} stroke={t.mode === 'fill' ? 'none' : '#fff'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={t.path} /></svg>}
                </span>
                <span className="d-tx"><b>{d.place}</b><small>{whenLabel(d.at, now)}{km != null ? ` · ${fmtKm(km)}` : ''}</small></span>
              </div>
              {d.note && <p className="d-note">« {d.note} »</p>}
              <p className="d-state">{d.status === 'accepted' ? 'C\'est noté pour vous deux ✓' : forMe ? `${partner.name} te propose ce rendez-vous` : `En attente de la réponse de ${partner.name}`}</p>
              {nav === d.id ? (
                <><div className="navapps">
                  {navApps().map((a, i) => <a key={a.id} className={`btn sm${i ? ' ghost' : ''}`} href={a.url(d)} target="_blank" rel="noreferrer" onClick={() => { store.set('dm_nav', a.id); setNav(null); }}>{a.label}</a>)}
                </div>
                <TaxiRow place={{ lat: d.lat, lng: d.lng, name: d.place }} toast={toast} /></>
              ) : (
                <div className="row tight">
                  {forMe && <button className="btn ghost sm" disabled={busy} onClick={() => onDate(d, 'decline')}>Pas dispo</button>}
                  {forMe && <button className="btn sm" disabled={busy} onClick={() => onDate(d, 'accept')}>J'accepte ✓</button>}
                  {d.status === 'accepted' && <button className="btn ghost sm" onClick={() => window.dispatchEvent(new CustomEvent('dm-navigate', { detail: { lat: d.lat, lng: d.lng, name: d.place } }))}>Itinéraire</button>}
                  {d.status === 'accepted' && <button className="btn ghost sm" onClick={() => setNav(d.id)}>{shows('taxi') ? 'Taxi, autres applis' : 'Autres applis'}</button>}
                  {d.status === 'accepted' && Date.parse(d.at) > now && <button className="btn ghost sm" onClick={() => addToCalendar('date', d.id).catch(e => toast?.('Calendrier', e.message))}>Ajouter au calendrier</button>}
                  {!forMe && <button className="btn ghost sm" disabled={busy} onClick={() => onDate(d, 'cancel')}>Annuler</button>}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
