import { useState } from 'react';
import { api } from './lib.js';
import { LooveDays, daysSince, nextRound, togetherLabel } from './ChatExtras.jsx';

/** « Ensemble depuis… »: the Balisou rings with our number of days, the next round date; the day can be set or changed. */
export function TogetherCard({ couple, partner, reload, toast }) {
  const since = couple?.togetherSince || null;
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState(since || '');
  const today = new Date(); const max = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  async function save(v) {
    try { await api('PUT', '/couple/since', { date: v || null }); setEdit(false); reload?.(); if (v) toast?.('💞 C\'est noté', `${daysSince(v)} jours ensemble`); }
    catch (e) { toast?.(e.message, '', 'bad'); }
  }
  if (!couple || !partner) return null;
  if (!since || edit) {
    return (
      <section className="together set" aria-label="Depuis quand êtes-vous ensemble" data-testid="together">
        <LooveDays date={max} label={false} />
        <div className="tg-tx">
          <b>Depuis quand êtes-vous ensemble ?</b>
          <small>Votre compteur de jours, et une petite fête à chaque date ronde.</small>
          <span className="tg-row">
            <input type="date" max={max} min="1940-01-01" value={val} onChange={e => setVal(e.target.value)} aria-label="Le jour où vous vous êtes mis ensemble" data-testid="together-date" />
            <button className="btn sm" disabled={!val} onClick={() => save(val)} data-testid="together-save">OK</button>
            {since && <button className="btn ghost sm" onClick={() => { setEdit(false); setVal(since); }}>Annuler</button>}
          </span>
        </div>
      </section>
    );
  }
  const n = daysSince(since), nx = nextRound(since);
  return (
    <section className={`together${n > 0 && (n % 100 === 0 || n % 365 === 0) ? ' party' : ''}`} aria-label={`${n} jours ensemble`} data-testid="together">
      <LooveDays date={since} size="lg" />
      <div className="tg-tx">
        <b>Ensemble depuis {togetherLabel(since)}</b>
        <small>{nx ? (nx.in === 1 ? `Demain : ${nx.label} ensemble 🎉` : `Plus que ${nx.in} jours avant vos ${nx.label}`) : ''}</small>
      </div>
      <button className="tg-edit" onClick={() => setEdit(true)} aria-label="Changer la date">✎</button>
    </section>
  );
}

/** A short line to open my Souvenirs (my stories after their 24 h). */
export function SouvenirsRow() {
  return (
    <button type="button" className="souv-row" onClick={() => window.dispatchEvent(new Event('dm-souvenirs-open'))} data-testid="souvenirs-row">
      <span aria-hidden="true">📸</span><b>Mes souvenirs</b><small>Tes stories passées, rien que pour toi</small><i aria-hidden="true">›</i>
    </button>
  );
}
