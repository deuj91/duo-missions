import { useState } from 'react';
import { fmtDate, money } from './lib.js';

export default function Shop({ me, partner, rewards, purchases, balance, busy, onBuy, onUse, onAdd, onIdeas, onRemove }) {
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState(1000);
  const avail = rewards.filter(r => r.offeredBy === partner.id);
  const mine = rewards.filter(r => r.offeredBy === me.id);
  const owed = purchases.filter(p => p.seller === me.id && !p.usedAt);
  const got = purchases.filter(p => p.buyer === me.id).slice(0, 20);
  return (
    <div className="panel">
      <div className="panel-head"><h3>Boutique du duo</h3><span className="cash big">{money(balance)}</span></div>
      <h4>Offertes par {partner.name}</h4>
      {avail.length ? (
        <div className="list">{avail.map(r => (
          <div className="item" key={r.id}>
            <span className="tx"><b>{r.title}</b><small>{balance >= r.cost ? 'Disponible' : `Il te manque ${money(r.cost - balance)}`}</small></span>
            <button className="btn sm" disabled={busy || balance < r.cost} onClick={() => onBuy(r)} aria-label={`Débloquer ${r.title} pour ${money(r.cost)}`}>{money(r.cost)}</button>
          </div>
        ))}</div>
      ) : <p className="muted">{partner.name} n'a encore rien proposé.</p>}

      {owed.length > 0 && (<>
        <h4>Tu dois offrir</h4>
        <div className="list">{owed.map(p => (
          <div className="item" key={p.id}>
            <span className="tx"><b>{p.title}</b><small>Débloqué par {partner.name} · {fmtDate(p.createdAt)}</small></span>
            <button className="btn ghost sm" disabled={busy} onClick={() => onUse(p)}>Offert</button>
          </div>
        ))}</div>
      </>)}

      {got.length > 0 && (<>
        <h4>Tes bons</h4>
        <div className="list">{got.map(p => (
          <div className="item" key={p.id}>
            <span className="tx"><b>{p.title}</b><small>{p.usedAt ? 'Profité' : `À réclamer auprès de ${partner.name}`}</small></span>
            <span className="cash">{money(p.cost)}</span>
          </div>
        ))}</div>
      </>)}

      <h4>Ce que tu offres à {partner.name}</h4>
      {mine.length ? (
        <div className="list">{mine.map(r => (
          <div className="item" key={r.id}>
            <span className="tx"><b>{r.title}</b><small>{money(r.cost)}</small></span>
            <button className="btn danger sm" disabled={busy} onClick={() => onRemove(r)}>Retirer</button>
          </div>
        ))}</div>
      ) : (<>
        <p className="muted">Propose des récompenses que {partner.name} pourra débloquer avec son argent.</p>
        <button className="btn ghost" disabled={busy} onClick={onIdeas}>Ajouter 4 idées de récompenses</button>
      </>)}
      <form className="inline" style={{ marginTop: 12 }} onSubmit={e => { e.preventDefault(); if (title.trim().length >= 2) { onAdd(title.trim(), cost); setTitle(''); } }}>
        <input className="in" maxLength={60} placeholder="Nouvelle récompense" value={title} onChange={e => setTitle(e.target.value)} aria-label="Nouvelle récompense" />
        <select className="in narrow" value={cost} onChange={e => setCost(+e.target.value)} aria-label="Prix">
          {[250, 500, 1000, 1500, 2500, 5000].map(v => <option key={v} value={v}>{money(v)}</option>)}
        </select>
        <button className="btn" type="submit" disabled={busy || title.trim().length < 2}>Ajouter</button>
      </form>
    </div>
  );
}
