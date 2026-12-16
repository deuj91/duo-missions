import { useRef, useState } from 'react';
import { eur, parseEuros, payLinks, fmtDate, compressImage, COLORS } from './lib.js';
import { Photo } from './ui.jsx';

/** "Pay for real" buttons: opens the receiver's Revolut / PayPal; for Revolut the amount is copied to paste it. */
export function PayButtons({ to, cents, toast }) {
  const links = payLinks(to.pay, cents);
  if (!links.length) return <p className="muted small">{to.name} n'a pas encore ajouté son Revolut ou son PayPal (Réglages). Envoie l'argent comme d'habitude, puis touche « J'ai envoyé l'argent ».</p>;
  return (
    <div className="paybtns">
      {links.map((l, i) => (
        <a key={l.id} className={`btn${i ? ' ghost' : ''}`} href={l.url} target="_blank" rel="noreferrer"
          onClick={() => { if (l.typeAmount && cents) navigator.clipboard?.writeText((cents / 100).toFixed(2).replace('.', ',')).then(() => toast?.('Montant copié', `Colle-le dans ${l.label}`), () => {}); }}>
          Payer avec {l.label}
        </a>
      ))}
    </div>
  );
}

function Amount({ id, value, onChange, label }) {
  return (
    <div className="amount">
      <input className="in" id={id} inputMode="decimal" autoComplete="off" placeholder="0" value={value} onChange={e => onChange(e.target.value)} aria-label={label} />
      <span aria-hidden="true">€</span>
    </div>
  );
}

const STATUS = { approved: 'Confirmé ✓', refused: 'Pas reçu ✗', cancelled: 'Annulé', pending: 'En attente' };

/** Who receives the real money for a transfer: the pot owner for a credit, the partner for money given back. */
export const receiverOf = (t, me, partner) => (t.kind === 'credit' ? t.owner : (t.owner === me.id ? partner.id : me.id));
/** Transfers waiting on me (to send, or to confirm). */
export function myTodo(wallet, me, partner) {
  return (wallet?.tx || []).filter(t => t.status === 'pending' && t.kind !== 'spend'
    && (receiverOf(t, me, partner) === me.id ? true : !t.sentAt)).length;
}

/** One transfer still waiting: what to do depends on whether I send or receive the money. */
function Transfer({ t, me, partner, busy, toast, onAct, missionTitle }) {
  const iSend = t.by === me.id;
  const other = partner.name;
  const what = t.note || missionTitle || '';
  const title = t.kind === 'credit'
    ? (iSend ? `Tu envoies ${eur(t.amount)} à ${other}` : `${other} t'envoie ${eur(t.amount)}`)
    : (iSend ? `Tu rends ${eur(t.amount)} à ${other}` : `${other} te rend ${eur(t.amount)}`);
  return (
    <li className={`transfer${iSend ? ' out' : ' in'}`} data-testid="transfer">
      <div className="tr-head"><b>{title}</b>{what && <small>{missionTitle ? `Mission : ${what}` : what}</small>}</div>
      {iSend ? (<>
        {t.sentAt
          ? <p className="tr-state wait"><span className="dotpulse" /> Envoyé le {fmtDate(t.sentAt)} · en attente de la confirmation de {other}</p>
          : <p className="tr-state">1. Envoie l'argent · 2. Touche « J'ai envoyé l'argent ». {t.kind === 'credit' ? `La cagnotte de ${other} ne sera créditée que quand ${other} confirmera l'avoir reçu.` : `Le montant est mis de côté jusqu'à la confirmation de ${other}.`}</p>}
        {!t.sentAt && <PayButtons to={partner} cents={t.amount} toast={toast} />}
        <div className="row tight">
          <button className="btn ghost sm" disabled={busy} onClick={() => onAct(t, 'cancel')}>Annuler</button>
          {!t.sentAt && <button className="btn sm" disabled={busy} onClick={() => onAct(t, 'sent')}>J'ai envoyé l'argent</button>}
        </div>
      </>) : (<>
        <p className="tr-state">{t.sentAt ? `${other} dit l'avoir envoyé le ${fmtDate(t.sentAt)}. Vérifie ton compte, puis confirme.` : `${other} ne l'a pas encore envoyé. Confirme seulement quand l'argent est bien arrivé.`}</p>
        <div className="row tight">
          <button className="btn ghost sm" disabled={busy} onClick={() => onAct(t, 'refuse')}>Pas reçu</button>
          <button className="btn sm ok" disabled={busy} onClick={() => onAct(t, 'approve')}>Je l'ai reçu ✓</button>
        </div>
      </>)}
    </li>
  );
}

export default function Wallet({ state, busy, toast, onCredit, onSpend, onGiveBack, onAct, onPhoto, onOpenMission }) {
  const { me, partner, wallet, missions } = state;
  const pot = id => wallet.pots[id] || 0;
  const incoming = id => wallet.incoming?.[id] || 0;
  const [mode, setMode] = useState(null); // null | 'credit' | 'spend' | 'giveback'
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [shot, setShot] = useState(null);
  const [err, setErr] = useState('');
  const file = useRef(null);
  const cents = parseEuros(amount);
  const titleOf = id => missions.find(m => m.id === id)?.title;

  const open = m => { setMode(m); setAmount(''); setNote(''); setShot(null); setErr(''); };
  const limit = mode === 'credit' ? Infinity : pot(me.id);
  const tooMuch = cents != null && cents > limit;
  const pending = wallet.tx.filter(t => t.status === 'pending' && t.kind !== 'spend');
  const done = wallet.tx.filter(t => t.status !== 'pending' || t.kind === 'spend');

  async function submit(e) {
    e.preventDefault();
    if (cents == null) { setErr('Montant invalide (ex. 45,90)'); return; }
    if (tooMuch) return;
    const ok = await (mode === 'credit' ? onCredit(cents, note.trim()) : mode === 'spend' ? onSpend(cents, note.trim(), shot) : onGiveBack(cents, note.trim()));
    if (ok) setMode(null);
  }

  const label = t => {
    const mine = t.by === me.id;
    if (t.kind === 'credit') return mine ? `Envoyé à ${partner.name}` : `Reçu de ${partner.name}`;
    if (t.kind === 'spend') return t.owner === me.id ? 'Tu as dépensé' : `${partner.name} a dépensé`;
    return mine ? `Rendu à ${partner.name}` : `${partner.name} t'a rendu`;
  };
  const sign = t => (t.kind === 'credit' ? '+' : '−');

  return (
    <div className="wallet">
      <div className="pots">
        {[me, partner].map(u => (
          <div key={u.id} className="pot" style={{ '--c': COLORS[u.slot] }}>
            <small>{u.id === me.id ? 'Ma cagnotte' : `Cagnotte de ${u.name}`}</small>
            <b data-testid={u.id === me.id ? 'pot-me' : 'pot-partner'}>{eur(pot(u.id))}</b>
            {incoming(u.id) > 0 && <em data-testid={u.id === me.id ? 'wait-me' : 'wait-partner'}>+{eur(incoming(u.id))} en attente</em>}
          </div>
        ))}
      </div>
      <p className="muted small">L'argent passe par Revolut ou PayPal. Un transfert n'entre dans la cagnotte que quand la personne qui le reçoit confirme dans Loove qu'il est bien arrivé.</p>

      {pending.length > 0 && (<>
        <h4>En cours</h4>
        <ul className="transfers">
          {pending.map(t => <Transfer key={t.id} t={t} me={me} partner={partner} busy={busy} toast={toast} onAct={onAct} missionTitle={t.missionId ? titleOf(t.missionId) : ''} />)}
        </ul>
      </>)}

      {!mode ? (<>
        <div className="row">
          <button className="btn" onClick={() => open('credit')}>Envoyer à {partner.name}</button>
          <button className="btn ghost" disabled={!pot(me.id)} onClick={() => open('spend')}>J'ai dépensé</button>
        </div>
        {pot(me.id) > 0 && <button className="link" onClick={() => open('giveback')}>Rendre de l'argent à {partner.name}</button>}
      </>) : (
        <form className="walletform" onSubmit={submit}>
          <h4>{mode === 'credit' ? `Envoyer de l'argent à ${partner.name}` : mode === 'spend' ? 'Payé avec ma cagnotte' : `Rendre de l'argent à ${partner.name}`}</h4>
          <Amount id="wamount" value={amount} onChange={v => { setAmount(v); setErr(''); }} label="Montant en euros" />
          {Number.isFinite(limit) && <p className={`small ${tooMuch ? 'err' : 'muted'}`}>{tooMuch ? `Pas plus de ${eur(limit)}` : `Disponible : ${eur(limit)}`}</p>}
          <input className="in" maxLength={60} placeholder={mode === 'credit' ? 'Pour quoi ? (ex. Pull)' : mode === 'spend' ? 'Quoi ? (ex. Pull Zara)' : 'Note (facultatif)'}
            value={note} onChange={e => setNote(e.target.value)} aria-label="Note" style={{ marginTop: 8 }} />
          {mode === 'spend' && (<>
            <input ref={file} type="file" accept="image/*" capture="environment" hidden aria-label="Photo du ticket"
              onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { try { setShot(await compressImage(f)); } catch (x) { setErr(x.message); } } }} />
            {shot && <img className="preview" src={shot} alt="Aperçu du ticket" />}
            <button type="button" className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => file.current?.click()}>{shot ? 'Reprendre la photo' : 'Photo du ticket (facultatif)'}</button>
          </>)}
          {mode !== 'spend' && <p className="muted small">Étape suivante : tu envoies l'argent avec Revolut ou PayPal, et {partner.name} confirme quand il est arrivé.</p>}
          {err && <p className="err">{err}</p>}
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => setMode(null)}>Annuler</button>
            <button className="btn" type="submit" disabled={busy || cents == null || tooMuch}>
              {mode === 'spend' ? 'Enregistrer' : `Continuer${cents ? ` · ${eur(cents)}` : ''}`}
            </button>
          </div>
        </form>
      )}

      <h4>Historique</h4>
      {done.length === 0 ? <p className="muted">Rien pour l'instant.</p> : (
        <ul className="txs">
          {done.map(t => {
            const mt = t.missionId && titleOf(t.missionId);
            const off = t.status === 'refused' || t.status === 'cancelled';
            return (
              <li key={t.id} className={`tx${off ? ' off' : ''}`}>
                <span className={`txi ${t.kind}`} aria-hidden="true">{sign(t)}</span>
                <span className="txb">
                  <b>{label(t)}</b>
                  <small>{[t.note, fmtDate(t.decidedAt || t.createdAt)].filter(Boolean).join(' · ')}</small>
                  {t.kind !== 'spend' && <span className={`txs-st ${t.status}`}>{STATUS[t.status]}</span>}
                  {mt && <button className="link small" onClick={() => onOpenMission(t.missionId)}>Mission : {mt}</button>}
                </span>
                {t.proofId && <Photo id={t.proofId} alt={`Ticket : ${t.note || 'achat'}`} className="txphoto" onOpen={onPhoto} />}
                <b className={`txa ${t.kind}`}>{sign(t)}{eur(t.amount)}</b>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
