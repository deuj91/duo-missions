import { on as shows } from '../../shared/features.js';
import { useEffect, useRef, useState } from 'react';
import { TaxiRow } from './Taxi.jsx';
import { distanceKm, fmtKm, fmtDate, initial, money, dueLabel, navApps, store, compressImage, eur, parseEuros, addToCalendar, loadImage } from './lib.js';
import { shareMission } from './shareCard.js';
import { Photo } from './ui.jsx';

const PIN = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg>;
const CLOCK = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" /></svg>;

export function DueChip({ iso, now, status }) {
  if (!iso || status === 'validated') return null;
  const d = dueLabel(iso, now);
  if (status === 'done' && d.late) return null;
  return <span className={`due${d.late ? ' late' : d.soon ? ' soon' : ''}`}>{CLOCK}{d.text}</span>;
}

/** Mission sheet shown over the map, in the style of an open-world mission card. */
export default function MissionCard({ m, me, nameOf, myPos, isNew, busy, now, onClose, onDone, onValidate, onReject, onCancel, onPhoto, myPot = 0, budgetTx, onStopRepeat, onReact, toast, onReplay, onReveal, onNudge, personOf, onStep }) {
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    setSharing(true);
    try {
      const p = id => personOf?.(id) || { name: nameOf(id) };
      const [doer, giver] = [p(m.toUser), p(m.fromUser)];
      const [dp, gp] = await Promise.all([doer.avatarId ? loadImage(doer.avatarId) : null, giver.avatarId ? loadImage(giver.avatarId) : null]);
      const r = await shareMission({ title: m.title, doer: doer.id === me.id ? me.name : doer.name, giver: giver.id === me.id ? me.name : giver.name, points: shows('scores') ? m.points : 0, when: m.validatedAt ? new Date(m.validatedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '', doerPhoto: dp, giverPhoto: gp });
      if (r === 'downloaded') toast?.('Image enregistrée 📸', 'Publie-la en story depuis ta galerie');
    } catch (e) { toast?.('Partage impossible', e.message, 'bad'); }
    setSharing(false);
  };
  const km = distanceKm(myPos, m);
  const mineToDo = m.toUser === me.id, iGave = m.fromUser === me.id;
  const [full, setFull] = useState(false);
  const [step, setStep] = useState(null); // null | 'proof' | 'nav'
  const [shot, setShot] = useState(null);
  const [err, setErr] = useState('');
  const [spent, setSpent] = useState('');
  const file = useRef(null);
  useEffect(() => { setFull(false); setStep(null); setShot(null); setErr(''); setSpent(''); }, [m.id, m.status]);
  const spentC = parseEuros(spent);
  const spentBad = spent.trim() !== '' && (spentC == null || spentC > myPot);
  const askSpent = false; // the money pot is gone from the app
  const long = m.description.length > 110 || m.description.split('\n').length > 3;

  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setErr('');
    try { setShot(await compressImage(f)); } catch (x) { setErr(x.message); }
  }

  const nudgedRecently = m.nudgedAt && Date.now() - new Date(m.nudgedAt).getTime() < 2 * 3600_000;
  if (m.masked && mineToDo) return (
    <article className="mcard mystery-card" aria-label="Mission mystère">
      <button className="x" onClick={onClose} aria-label="Fermer la mission">×</button>
      <div className="myst-box" aria-hidden="true"><span className="myst-gift">🎁</span><i /><i /><i /></div>
      <h3>Mission mystère</h3>
      <p className="state">{nameOf(m.fromUser)} t'a préparé une surprise{m.address && !/^point/i.test(m.address) ? ` : rendez-vous à ${m.address}` : ' : le lieu est sur la carte'}. Ouvre-la pour découvrir ce qu'il faut faire.{shows('scores') && <> <b className="cash">{money(m.points)}</b></>}</p>
      <DueChip iso={m.dueAt} now={now} status={m.status} />
      <div className="row"><button className="btn" disabled={busy} onClick={onReveal}>Découvrir la mission</button></div>
    </article>
  );
  return (
    <article className={`mcard${m.mystery && m.revealedAt && Date.now() - new Date(m.revealedAt).getTime() < 8000 && mineToDo ? ' revealed' : ''}`} aria-label={`Mission : ${m.title}`}>
      {isNew && <span className="newtag">Nouvelle mission</span>}
      <button className="x" onClick={onClose} aria-label="Fermer la mission">×</button>
      <div className="mhead">
        <span className="ini" aria-hidden="true">{initial(nameOf(m.fromUser))}</span>
        <h3>{m.title}</h3>
      </div>
      <p className="likes"><span className="plus">+</span>♥ {nameOf(m.fromUser)} appréciera ça{shows('scores') && <> <b className="cash">{money(m.points)}</b></>}</p>
      {m.description && <p className={`desc${long && !full ? ' clamp' : ''}`} onClick={() => setFull(f => !f)}>{m.description}</p>}
      {long && <button className="more" onClick={() => setFull(f => !f)}>{full ? 'Réduire' : 'Lire tout le message'}</button>}
      {(m.recur || m.autoDone) && (
        <p className="chips">
          {m.recur && <span className="chip">🔁 {m.recur === 'daily' ? 'Chaque jour' : 'Chaque semaine'}</span>}
          {m.autoDone && <span className="chip">📍 {m.autoAt ? 'Réussie à l\'arrivée' : 'Réussie dès l\'arrivée'}</span>}
          {m.recur && iGave && m.status !== 'validated' && <button className="more" disabled={busy} onClick={onStopRepeat}>Arrêter la répétition</button>}
        </p>
      )}
      <p className="addr">
        {PIN}<span>{m.address || 'Point sur la carte'}</span>
        <DueChip iso={m.dueAt} now={now} status={m.status} />
        {km != null && <b className="km">{fmtKm(km)}</b>}
      </p>


      {m.proofId && m.status !== 'open' && (
        <div className="proof"><Photo id={m.proofId} alt={`Preuve : ${m.title}`} onOpen={onPhoto} /><span>Photo envoyée par {nameOf(m.toUser)}</span></div>
      )}

      {m.status === 'done' && mineToDo && <p className="state">Bravo ! En attente de validation par {nameOf(m.fromUser)}.</p>}
      {m.status === 'open' && iGave && <p className="state">En cours chez {nameOf(m.toUser)} · donnée le {fmtDate(m.createdAt)}</p>}
      {m.steps && (
        <ol className="quest" aria-label="Étapes de la quête" data-testid="quest">
          {m.steps.map((s, i) => {
            const st = i < m.stepIdx || m.status !== 'open' ? 'ok' : i === m.stepIdx ? 'now' : 'next';
            return (
              <li key={i} className={`q-${st}${s.locked ? ' locked' : ''}`}>
                <span className="q-dot" aria-hidden="true">{st === 'ok' ? '✓' : s.locked ? '🔒' : i + 1}</span>
                <span className="q-tx"><b>{s.title}</b>{!s.locked && s.address && <small>{s.address}</small>}{s.locked && <small>Se dévoile à l'étape d'avant</small>}</span>
              </li>
            );
          })}
        </ol>
      )}
      {m.bet && (m.status === 'open' || m.status === 'done') && <p className="chips"><span className="chip bet-chip" data-testid="bet-chip">🎲 Pari : {money(m.points * 2)} si réussie avant {new Date(m.dueAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}{new Date(m.dueAt).toDateString() !== new Date().toDateString() ? ` le ${new Date(m.dueAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : ''}, sinon −{money(m.points)}</span></p>}
      {m.betLost && <p className="chips"><span className="chip bet-chip lost">😬 Pari perdu : −{money(m.points)}</span></p>}
      {m.mystery && iGave && m.status === 'open' && <p className="chips"><span className="chip" data-testid="mystery-state">🎁 {m.revealedAt ? `Découverte à ${new Date(m.revealedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : `Mystère : ${nameOf(m.toUser)} ne l'a pas encore ouverte`}</span></p>}
      {m.status === 'done' && iGave && <p className="state">{nameOf(m.toUser)} dit l'avoir faite ({fmtDate(m.doneAt)}).</p>}
      {m.status === 'validated' && <p className="state">Mission réussie le {fmtDate(m.validatedAt)}.</p>}

      {step === 'nav' ? (
        <div className="navpick" role="group" aria-label="Ouvrir l'itinéraire avec">
          <p className="state">Ouvrir l'itinéraire avec :</p>
          <div className="navapps">
            {navApps().map((a, i) => (
              <a key={a.id} className={`btn${i ? ' ghost' : ''}`} href={a.url(m)} target="_blank" rel="noreferrer"
                onClick={() => { store.set('dm_nav', a.id); setStep(null); }}>{a.label}</a>
            ))}
          </div>
          <TaxiRow place={{ lat: m.lat, lng: m.lng, name: m.place || m.title }} toast={toast} />
          <button className="more" onClick={() => setStep(null)}>Annuler</button>
        </div>
      ) : step === 'proof' ? (
        <div className="proofstep">
          <p className="state">Une photo pour le prouver ? (facultatif){m.budget > 0 ? ' Le ticket, par exemple.' : ''}</p>
          {shot && <img className="preview" src={shot} alt="Aperçu de ta photo" />}
          <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={pick} aria-label="Photo de preuve" />
          {askSpent && (
            <div className="spent">
              <label className="f" htmlFor="spent">Payé avec ta cagnotte (facultatif)</label>
              <div className="amount">
                <input className="in" id="spent" inputMode="decimal" autoComplete="off" placeholder={m.budget ? (Math.min(m.budget, myPot) / 100).toFixed(2).replace('.', ',') : '0'}
                  value={spent} onChange={e => setSpent(e.target.value)} />
                <span aria-hidden="true">€</span>
              </div>
              <p className={`small ${spentBad ? 'err' : 'muted'}`}>{spentBad ? (spentC == null ? 'Montant invalide' : `Ta cagnotte contient ${eur(myPot)}`) : `Dans ta cagnotte : ${eur(myPot)}`}</p>
            </div>
          )}
          {err && <p className="err">{err}</p>}
          <div className="row">
            <button className="btn ghost" disabled={busy} onClick={() => file.current?.click()}>{shot ? 'Reprendre' : 'Prendre une photo'}</button>
            <button className="btn" disabled={busy || spentBad} onClick={() => onDone(shot, spentC || 0)}>{shot ? 'Envoyer avec la photo' : 'Envoyer sans photo'}</button>
          </div>
        </div>
      ) : (<>
        <div className="row">
          {m.status === 'open' && mineToDo && (<>
            <button className="btn ghost" data-testid="go-nav" onClick={() => window.dispatchEvent(new CustomEvent('dm-navigate', { detail: { lat: m.lat, lng: m.lng, name: m.place || m.title } }))}>Itinéraire</button>
            {m.steps
              ? <button className="btn" disabled={busy} onClick={onStep} data-testid="quest-step">J'y suis : étape {m.stepIdx + 1}/{m.steps.length}</button>
              : <button className="btn" disabled={busy} onClick={() => setStep('proof')}>C'est fait !</button>}
          </>)}
          {m.status === 'open' && iGave && onNudge && (
            <button className="btn ghost" disabled={busy || nudgedRecently} onClick={onNudge}>{nudgedRecently ? `Relancé·e à ${new Date(m.nudgedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : `Relancer ${nameOf(m.toUser)} 👀`}</button>
          )}
          {m.status === 'done' && iGave && (<>
            <button className="btn ghost" disabled={busy} onClick={onReject}>Pas encore</button>
            <button className="btn" disabled={busy} onClick={onValidate}>{shows('scores') ? <>Valider {money(m.points)}</> : 'Valider'}</button>
          </>)}
          {m.status === 'validated' && (
            <button className="btn share-btn" disabled={sharing} onClick={share} data-testid="share-mission">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>
              {sharing ? 'Préparation…' : 'Partager en story'}
            </button>
          )}
          {(m.status === 'validated' || m.status === 'cancelled') && onReplay && (
            <button className="btn ghost" onClick={() => onReplay(m)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
              Rejouer cette mission
            </button>
          )}
          {m.status === 'open' && m.dueAt && new Date(m.dueAt) > new Date() && (
            <button className="btn ghost" disabled={busy} onClick={() => addToCalendar('mission', m.id).catch(e => toast?.('Calendrier', e.message))}>Ajouter au calendrier</button>
          )}
        </div>
        {m.status === 'open' && mineToDo && <button className="more" onClick={() => setStep('nav')}>{shows('taxi') ? '🚕 Taxi ou autre appli' : '🧭 Ouvrir dans une autre appli'}</button>}
      </>)}
      {(m.status === 'done' || m.status === 'validated') && !step && <Reactions m={m} me={me} nameOf={nameOf} busy={busy} onReact={onReact} />}
      {(m.status === 'open' || m.status === 'done') && !step && (iGave || mineToDo) && (
        <button className="more cancel" disabled={busy} onClick={onCancel}>Annuler la mission</button>
      )}
    </article>
  );
}

const EMOJIS = ['❤️', '😍', '😂', '🔥', '👏', '🥹'];
/** An emoji and/or a little note from each of the two, on a mission that is done. */
function Reactions({ m, me, nameOf, busy, onReact }) {
  const mine = m.reactions?.find(r => r.user === me.id);
  const theirs = m.reactions?.find(r => r.user !== me.id);
  const [note, setNote] = useState(mine?.note || '');
  const [writing, setWriting] = useState(false);
  useEffect(() => { setNote(mine?.note || ''); setWriting(false); }, [m.id, mine?.note]);
  return (
    <div className="reacts" aria-label="Réactions">
      {theirs && (
        <p className="their" data-testid="their-reaction">
          <span className="bubble">{theirs.emoji || '💬'}</span>
          <span><b>{nameOf(theirs.user)}</b>{theirs.note ? ` : « ${theirs.note} »` : ' a réagi'}</span>
        </p>
      )}
      <div className="emojis" role="group" aria-label="Ta réaction">
        {EMOJIS.map(e => (
          <button key={e} className={`emo${mine?.emoji === e ? ' on' : ''}`} disabled={busy} aria-pressed={mine?.emoji === e} aria-label={`Réagir ${e}`}
            onClick={() => (mine?.emoji === e && !mine?.note ? onReact(null) : onReact({ emoji: mine?.emoji === e ? null : e, note: mine?.note || '' }))}>{e}</button>
        ))}
        <button className={`emo${writing || mine?.note ? ' on' : ''}`} aria-label="Écrire un petit mot" onClick={() => setWriting(w => !w)}>💬</button>
      </div>
      {mine?.note && !writing && <p className="small muted">Ton mot : « {mine.note} »</p>}
      {writing && (
        <form className="inline" onSubmit={e => { e.preventDefault(); onReact({ emoji: mine?.emoji || null, note: note.trim() }); setWriting(false); }}>
          <input className="in" maxLength={140} placeholder={`Un petit mot pour ${nameOf(m.fromUser === me.id ? m.toUser : m.fromUser)}`} value={note}
            onChange={e => setNote(e.target.value)} aria-label="Petit mot" autoFocus />
          <button className="btn sm" type="submit" disabled={busy || (!note.trim() && !mine?.emoji)}>Envoyer</button>
        </form>
      )}
    </div>
  );
}
