import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { Avatar, Sheet } from './ui.jsx';

/** « Qui voit ma position »: one switch per person, saved at once. My partner is on by default, friends are off. */
export default function LocationWho({ sharing, onShare, busy, onClose, onChanged, toast }) {
  const [people, setPeople] = useState(null);
  const [wait, setWait] = useState('');
  const [err, setErr] = useState('');
  const load = () => { setErr(''); api('GET', '/location/viewers').then(d => setPeople(d.people)).catch(e => setErr(e.message)); };
  useEffect(load, []);
  async function flip(p) {
    setWait(p.id);
    try { const d = await api('PUT', '/location/viewers', { id: p.id, allow: !p.allow }); setPeople(d.people); onChanged?.(); }
    catch (e) { toast(e.message, '', 'bad'); } finally { setWait(''); }
  }
  return createPortal(
    <Sheet open title="Qui voit ma position" onClose={onClose}>
      <p className="muted small">Seules les personnes activées te voient en direct sur leur carte. Elles ne reçoivent aucune notification quand tu changes.</p>
      {!sharing && (
        <div className="setting lw-off">
          <span><b>Le partage est coupé</b><small>Personne ne te voit pour l'instant</small></span>
          <button className="btn sm" disabled={busy} onClick={() => onShare(true)}>Partager</button>
        </div>
      )}
      {err ? <p className="err">{err} <button className="link" onClick={load}>Réessayer</button></p> : !people ? <p className="muted">Chargement…</p> : !people.length ? <p className="muted">Ajoute d'abord des amis dans Balisou.</p> : (
        <ul className="lw-list" data-testid="loc-who">
          {people.map(p => (
            <li key={p.id}>
              <Avatar user={p} size={40} />
              <span><b data-noi18n>{p.name}</b><small>{p.relation === 'couple' ? 'Mon couple' : 'Ami·e'} · {p.allow ? 'te voit' : 'ne te voit pas'}</small></span>
              <button type="button" role="switch" className="lw-sw" aria-checked={p.allow} aria-label={`Montrer ma position à ${p.name}`} disabled={!!wait} onClick={() => flip(p)}><i /></button>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">« Je rentre », le SOS et la position envoyée dans une discussion ont leurs propres destinataires.</p>
    </Sheet>, document.body);
}
