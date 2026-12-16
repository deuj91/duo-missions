import { useRef, useState } from 'react';
import { eur, parseEuros, payLinks, fmtDate, compressImage, COLORS } from './lib.js';
import { Photo } from './ui.jsx';

/** "Pay for real" buttons: opens the partner's Revolut / PayPal; Revolut gets the amount copied to the clipboard. */
export function PayButtons({ partner, cents, toast }) {
  const links = payLinks(partner.pay, cents);
  if (!links.length) return <p className="muted small">Pour envoyer l'argent en un clic, {partner.name} peut ajouter son Revolut ou son PayPal dans ses Réglages.</p>;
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

export default function Wallet({ state, busy, toast, onCredit, onSpend, onWithdraw, onPhoto, onOpenMission }) {
  const { me, partner, wallet, missions } = state;
  const pot = id => wallet.pots[id] || 0;
  const [mode, setMode] = useState(null); // null | 'credit' | 'spend' | 'withdraw'
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [shot, setShot] = useState(null);
  const [sent, setSent] = useState(null); // cents just credited → offer to pay for real
  const [err, setErr] = useState('');
  const file = useRef(null);
  const cents = parseEuros(amount);
  const nameOf = id => (id === me.id ? 'Toi' : partner.name);
  const titleOf = id => missions.find(m => m.id === id)?.title;

  const open = m => { setMode(m); setAmount(''); setNote(''); setShot(null); setErr(''); setSent(null); };
  const limit = mode === 'spend' ? pot(me.id) : mode === 'withdraw' ? pot(partner.id) : Infinity;
  const tooMuch = cents != null && cents > limit;

  async function submit(e) {
    e.preventDefault();
    if (cents == null) { setErr('Montant invalide (ex. 45,90)'); return; }
    if (tooMuch) return;
    const ok = await (mode === 'credit' ? onCredit(cents, note.trim()) : mode === 'spend' ? onSpend(cents, note.trim(), shot) : onWithdraw(cents, note.trim()));
    if (!ok) return;
    if (mode === 'credit') setSent(cents);
    setMode(null); setAmount(''); setNote(''); setShot(null);
  }

  const label = t => t.kind === 'credit' ? (t.by === me.id ? `Pour ${partner.name}` : `De ${partner.name}`)
    : t.kind === 'spend' ? `${nameOf(t.owner)} ${t.owner === me.id ? 'as' : 'a'} dépensé`
      : `${nameOf(t.by)} ${t.by === me.id ? 'as' : 'a'} repris`;

  return (
    <div className="wallet">
      <div className="pots">
        <div className="pot" style={{ '--c': COLORS[me.slot] }}><small>Ma cagnotte</small><b data-testid="pot-me">{eur(pot(me.id))}</b></div>
        <div className="pot" style={{ '--c': COLORS[partner.slot] }}><small>Cagnotte de {partner.name}</small><b data-testid="pot-partner">{eur(pot(partner.id))}</b></div>
      </div>
      <p className="muted small">De l'argent que vous vous confiez pour les achats des missions. L'app tient les comptes ; le virement, lui, se fait avec Revolut ou PayPal.</p>

      {sent != null && (
        <div className="paynow" role="status">
          <p><b>{eur(sent)} ajoutés à la cagnotte de {partner.name}.</b> Envoie-lui l'argent pour de vrai :</p>
          <PayButtons partner={partner} cents={sent} toast={toast} />
          <button className="more" onClick={() => setSent(null)}>C'est fait / plus tard</button>
        </div>
      )}

      {!mode ? (
        <div className="row">
          <button className="btn" onClick={() => open('credit')}>Créditer {partner.name}</button>
          <button className="btn ghost" disabled={!pot(me.id)} onClick={() => open('spend')}>J'ai dépensé</button>
        </div>
      ) : (
        <form className="walletform" onSubmit={submit}>
          <h4>{mode === 'credit' ? `Ajouter à la cagnotte de ${partner.name}` : mode === 'spend' ? 'Payé avec ma cagnotte' : `Reprendre de la cagnotte de ${partner.name}`}</h4>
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
          {err && <p className="err">{err}</p>}
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => setMode(null)}>Annuler</button>
            <button className="btn" type="submit" disabled={busy || cents == null || tooMuch}>
              {mode === 'credit' ? `Créditer ${cents ? eur(cents) : ''}` : mode === 'spend' ? 'Enregistrer' : 'Reprendre'}
            </button>
          </div>
        </form>
      )}

      {!mode && sent == null && (
        <div className="walletlinks">
          {payLinks(partner.pay).length > 0 && <details><summary>Envoyer de l'argent à {partner.name}</summary><PayButtons partner={partner} toast={toast} /></details>}
          {pot(partner.id) > 0 && <button className="link" onClick={() => open('withdraw')}>Reprendre de l'argent à {partner.name}</button>}
        </div>
      )}

      <h4>Historique</h4>
      {wallet.tx.length === 0 ? <p className="muted">Rien pour l'instant. Crédite {partner.name} pour sa prochaine course !</p> : (
        <ul className="txs">
          {wallet.tx.map(t => {
            const plus = t.kind === 'credit';
            const mt = t.missionId && titleOf(t.missionId);
            return (
              <li key={t.id} className="tx">
                <span className={`txi ${t.kind}`} aria-hidden="true">{plus ? '+' : '−'}</span>
                <span className="txb">
                  <b>{label(t)}</b>
                  <small>{[t.note, fmtDate(t.createdAt)].filter(Boolean).join(' · ')}</small>
                  {mt && <button className="link small" onClick={() => onOpenMission(t.missionId)}>Mission : {mt}</button>}
                </span>
                {t.proofId && <Photo id={t.proofId} alt={`Ticket : ${t.note || 'achat'}`} className="txphoto" onOpen={onPhoto} />}
                <b className={`txa ${t.kind}`}>{plus ? '+' : '−'}{eur(t.amount)}</b>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
