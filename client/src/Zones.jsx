import { useState } from 'react';
import { api, fmtKm } from './lib.js';
import { here } from './Trip.jsx';

/* Favourite zones: "Lyna est arrivée au travail 💼", told automatically by the GPS, without starting a trip */
export const ZONE_KINDS = [
  ['maison', '🏠', 'Maison'], ['travail', '💼', 'Travail'], ['sport', '🏋️', 'Sport'],
  ['ecole', '🎓', 'École'], ['famille', '👨‍👩‍👧', 'Famille'], ['autre', '📍', 'Autre'],
];
const AT = { maison: 'À la maison', travail: 'Au travail', sport: 'À la salle de sport', ecole: 'À l\'école', famille: 'Chez sa famille' };
const hhmm = iso => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/** "🏠 À la maison depuis 18:02" for a person, from the zones they share with me */
export function zoneLine(zones, personId) {
  const z = (zones?.others || []).find(x => x.by === personId && x.inside);
  if (!z) return '';
  return `${z.emoji} ${AT[z.kind] || `À ${z.name}`}${z.since ? ` depuis ${hhmm(z.since)}` : ''}`;
}

function ZoneForm({ c, zone, busyAct, onDone }) {
  const [kind, setKind] = useState(zone?.kind || 'maison');
  const [name, setName] = useState(zone?.name || 'Maison');
  const [spot, setSpot] = useState(zone ? { lat: zone.lat, lng: zone.lng, label: 'Emplacement actuel du lieu' } : null);
  const [radius, setRadius] = useState(zone?.radius || 150);
  const [people, setPeople] = useState(zone?.people || (c.partner ? [c.partner.id] : []));
  const [arrive, setArrive] = useState(zone ? zone.arrive : true);
  const [leave, setLeave] = useState(zone ? zone.leave : false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const all = [...(c.partner ? [{ ...c.partner, couple: true }] : []), ...c.friends];
  const pickKind = k => { setKind(k); const l = ZONE_KINDS.find(x => x[0] === k)[2]; if (!name || ZONE_KINDS.some(x => x[2] === name)) setName(k === 'autre' ? '' : l); };
  const hereNow = async () => { setErr(''); setBusy(true); try { const p = await here('enregistrer ce lieu'); setSpot({ lat: p.lat, lng: p.lng, here: true, label: `Ma position actuelle (±${Math.max(5, p.acc)} m)` }); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const search = async e => {
    e.preventDefault(); setErr('');
    try {
      const p = await here('chercher autour de toi');
      const d = await api('GET', `/places/search?q=${encodeURIComponent(q.trim())}&lat=${p.lat.toFixed(5)}&lng=${p.lng.toFixed(5)}`);
      setFound(d.places); if (!d.places.length) setErr('Aucun lieu trouvé');
    } catch (e2) { setErr(e2.message); }
  };
  const save = async () => {
    const body = { kind, name: name.trim(), lat: spot.lat, lng: spot.lng, radius, people, arrive, leave, ...(spot.here && !zone ? { here: true } : {}) };
    const ok = await busyAct(() => (zone ? api('PATCH', `/zones/${zone.id}`, body) : api('POST', '/zones', body)), [zone ? 'Lieu modifié' : `Lieu ajouté ${ZONE_KINDS.find(x => x[0] === kind)[1]}`, people.length ? 'Tes proches seront prévenus automatiquement' : '']);
    if (ok) onDone();
  };
  return (
    <div className="pp-form zone-form">
      <div className="opicks" role="radiogroup" aria-label="Type de lieu">
        {ZONE_KINDS.map(([k, e, l]) => <button type="button" key={k} role="radio" aria-checked={kind === k} className={`chip${kind === k ? ' on' : ''}`} onClick={() => pickKind(k)}>{e} {l}</button>)}
      </div>
      <input className="in" maxLength={30} value={name} onChange={e => setName(e.target.value)} placeholder="Nom (ex. : Chez maman)" aria-label="Nom du lieu" />
      <p className="state">Où ?</p>
      {spot ? <p className="state">📍 <b>{spot.label}</b> <button className="link" onClick={() => { setSpot(null); setFound(null); }}>changer</button></p> : (<>
        <button className="btn ghost wide" disabled={busy} onClick={hereNow}>{busy ? 'Position…' : '📍 J\'y suis : utiliser ma position'}</button>
        <form className="inline" onSubmit={search}>
          <input className="in" value={q} onChange={e => setQ(e.target.value)} placeholder="ou chercher une adresse, un lieu…" aria-label="Chercher l'emplacement" />
          <button className="btn sm" disabled={q.trim().length < 2}>Chercher</button>
        </form>
        {found?.length > 0 && <ul className="members">{found.slice(0, 5).map(f => (
          <li key={f.gid}><span className="pp-tx"><b>{f.name}</b><small>{f.address} · {fmtKm(f.dist / 1000)}</small></span>
            <button className="btn sm ghost" onClick={() => setSpot({ lat: f.lat, lng: f.lng, label: f.name })}>Choisir</button></li>
        ))}</ul>}
      </>)}
      <p className="state">Taille de la zone</p>
      <div className="opicks" role="radiogroup" aria-label="Taille de la zone">
        {[[100, 'Petite · 100 m'], [150, 'Normale · 150 m'], [300, 'Grande · 300 m'], [600, 'Quartier · 600 m']].map(([r, l]) => (
          <button type="button" key={r} role="radio" aria-checked={radius === r} className={`chip${radius === r ? ' on' : ''}`} onClick={() => setRadius(r)}>{l}</button>
        ))}
      </div>
      <p className="state">Qui prévenir ?</p>
      {!all.length ? <p className="muted small">Ajoute ton couple ou des amis pour les prévenir.</p> : (
        <ul className="pick">{all.map(p => (
          <li key={p.id}><label><input type="checkbox" checked={people.includes(p.id)} onChange={() => setPeople(l => (l.includes(p.id) ? l.filter(x => x !== p.id) : [...l, p.id]))} /> {p.name}{p.couple ? ' 💞' : ''}</label></li>
        ))}</ul>
      )}
      <label className="wp-opt"><input type="checkbox" checked={arrive} onChange={e => setArrive(e.target.checked)} /> Quand j'arrive</label>
      <label className="wp-opt"><input type="checkbox" checked={leave} onChange={e => setLeave(e.target.checked)} /> Quand je pars</label>
      {err && <p className="err small" role="alert">{err}</p>}
      <div className="row">
        <button className="btn ghost" onClick={onDone}>Annuler</button>
        <button className="btn" disabled={!spot || !name.trim()} onClick={save}>{zone ? 'Enregistrer' : 'Ajouter ce lieu'}</button>
      </div>
      <p className="muted small">📡 Détecté par le GPS quand Loove reçoit ta position (appli ouverte, ou appli iPhone même fermée).</p>
    </div>
  );
}

export function ZonesPane({ c, busyAct }) {
  const [edit, setEdit] = useState(null); // null: list, 'new', or a zone
  const mine = c.zones?.mine || [];
  const nameOf = id => (c.partner?.id === id ? c.partner.name : c.friends.find(f => f.id === id)?.name) || '?';
  if (edit) return <ZoneForm c={c} zone={edit === 'new' ? null : edit} busyAct={busyAct} onDone={() => setEdit(null)} />;
  return (
    <div className="pp-form zones">
      <p className="muted small">Tes proches sont prévenus tout seuls quand tu arrives ou pars d'un de tes lieux, sans lancer de trajet. Ils ne voient jamais l'adresse, seulement « à la maison », « au travail »…</p>
      {!mine.length && <p className="state">Aucun lieu pour l'instant.</p>}
      <ul className="members">
        {mine.map(z => (
          <li key={z.id} data-testid="zone">
            <span className="pp-tx"><b>{z.emoji} {z.name}</b>
              <small>{z.inside ? 'Tu y es · ' : ''}{z.people.length ? `${z.arrive ? 'arrivée' : ''}${z.arrive && z.leave ? ' et ' : ''}${z.leave ? 'départ' : ''} → ${z.people.map(nameOf).join(', ')}` : 'Personne n\'est prévenu'}</small></span>
            <button className="btn sm ghost" onClick={() => setEdit(z)} aria-label={`Modifier ${z.name}`}>Modifier</button>
            <button className="ic sm" onClick={() => busyAct(() => api('DELETE', `/zones/${z.id}`), ['Lieu supprimé', z.name])} aria-label={`Supprimer ${z.name}`}>×</button>
          </li>
        ))}
      </ul>
      {mine.length < 10 && <button className="btn wide" onClick={() => setEdit('new')}>+ Ajouter un lieu</button>}
    </div>
  );
}
