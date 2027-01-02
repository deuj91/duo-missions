import { useState } from 'react';
import { api } from './lib.js';

/* report someone (a message, a profile), and block them at the same time by default */
const REASONS = [['harcèlement', 'Harcèlement'], ['contenu choquant', 'Contenu choquant'], ['arnaque', 'Arnaque'], ['faux profil', 'Faux profil'], ['autre', 'Autre']];
export function ReportForm({ p, messageId, storyId, busyAct, onDone }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [block, setBlock] = useState(true);
  return (
    <form className="pp-form" onSubmit={async e => {
      e.preventDefault();
      const r = await busyAct(() => api('POST', '/reports', { userId: p.id, reason, details: details.trim(), block, ...(messageId ? { messageId } : {}), ...(storyId ? { storyId } : {}) }),
        ['Signalement envoyé', block ? `${p.name} est bloqué·e` : 'Merci, on va regarder']);
      if (r) onDone();
    }}>
      <p className="state">Pourquoi signaler {p.name} ?</p>
      <div className="opicks" role="radiogroup" aria-label="Raison">
        {REASONS.map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={reason === k} className={`chip${reason === k ? ' on' : ''}`} onClick={() => setReason(k)}>{l}</button>)}
      </div>
      <textarea className="in" rows={3} maxLength={500} placeholder="Ce qui s'est passé (facultatif)" value={details} onChange={e => setDetails(e.target.value)} aria-label="Détails" />
      {(messageId || storyId) && <p className="muted small">Une copie de ce contenu est envoyée à l'équipe de Balisou, qui la regarde sous 24 heures.</p>}
      <label className="check"><input type="checkbox" checked={block} onChange={e => setBlock(e.target.checked)} /> Bloquer aussi {p.name}</label>
      <div className="row"><button className="btn bad" type="submit" disabled={!reason}>Signaler</button></div>
    </form>
  );
}
