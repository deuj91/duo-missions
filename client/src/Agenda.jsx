import { useEffect, useState } from 'react';
import { ALERTS, DEFAULT_ALERTS, REPEATS, daysBetween } from '../../shared/agenda.js';
import { api } from './lib.js';
import { appLang } from './i18n.js';

const EMOJIS = ['📅', '🩺', '💼', '🎂', '✈️', '🍽️', '🎓', '📄', '🚗', '💘'];
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const loc = () => (appLang() === 'ar' ? 'ar-u-nu-latn' : appLang());
const localDay = iso => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dayOf = e => (e.at ? localDay(e.at) : e.next); // the day it is for me
const timeOf = e => (e.at ? new Date(e.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');
const long = day => new Date(`${day}T12:00`).toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'long', ...(day.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) });
const inDays = n => (n <= 0 ? 'aujourd\'hui' : n === 1 ? 'demain' : `dans ${n} jours`);

export function useAgenda() {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('GET', '/agenda').then(d => { setList(d.dates); setErr(''); }).catch(e => setErr(e.message));
  useEffect(() => { load(); window.addEventListener('dm-agenda', load); return () => window.removeEventListener('dm-agenda', load); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { list, setList, err, load };
}
const openIt = () => window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'agenda' } }));

/** The next date, on a button that opens the list (menu « Nous et mes proches », and the « Nous » page). */
export function AgendaRow({ tile = false, onOpen = openIt }) {
  const { list } = useAgenda();
  const next = (list || []).find(e => !e.past);
  const sub = next ? <><span data-noi18n>{`${next.emoji ? `${next.emoji} ` : ''}${next.title}`}</span> · {inDays(daysBetween(today(), dayOf(next)))}</> : 'Rendez-vous et rappels, pour toi ou à plusieurs';
  return tile
    ? <button type="button" className="souv-row" onClick={onOpen} data-testid="agenda-row"><span aria-hidden="true">⏰</span><b>Mes dates</b><small>{sub}</small><i aria-hidden="true">›</i></button>
    : <button type="button" className="pp-places" onClick={onOpen} data-testid="agenda-open">Mes dates <small>{sub}</small></button>;
}

function DateForm({ c, ev, onDone, onSaved, toast }) {
  const [f, setF] = useState(() => (ev ? { title: ev.title, note: ev.note, emoji: ev.emoji, day: ev.day, time: ev.time || '', repeat: ev.repeat, alerts: ev.alerts, people: ev.people.map(p => p.id) }
    : { title: '', note: '', emoji: '📅', day: '', time: '', repeat: '', alerts: DEFAULT_ALERTS(false), people: [] }));
  const [touched, setTouched] = useState(!!ev); // the reminders were chosen by hand: the time no longer changes them
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = p => setF(x => ({ ...x, ...p }));
  const all = [...(c.partner ? [{ ...c.partner, couple: true }] : []), ...c.friends];
  const flip = (k, v) => set({ [k]: f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v] });
  async function save(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const body = { ...f, title: f.title.trim(), people: f.people.filter(id => all.some(p => p.id === id)) };
      const d = await (ev ? api('PUT', `/agenda/${ev.id}`, body) : api('POST', '/agenda', body));
      onSaved(d.dates);
      toast(ev ? 'Date modifiée' : '📅 Date notée', !body.alerts.length ? 'Sans rappel' : body.people.length ? 'Vous serez tous prévenus' : 'Tu recevras un rappel');
      onDone();
    } catch (e2) { setErr(e2.message); setBusy(false); }
  }
  return (
    <form className="pp-form ag-form" onSubmit={save} data-testid="agenda-form">
      <input className="in" required minLength={2} maxLength={60} placeholder="Ex. : dentiste, entretien, contrôle technique…" value={f.title} onChange={e => set({ title: e.target.value })} aria-label="Le nom de la date" />
      <div className="od-emo" role="radiogroup" aria-label="Icône">{EMOJIS.map(e => <button key={e} type="button" role="radio" aria-checked={f.emoji === e} onClick={() => set({ emoji: e })}>{e}</button>)}</div>
      <div className="ag-when">
        <label>Le jour<input className="in" type="date" required min={ev || f.repeat ? undefined : today()} value={f.day} onChange={e => set({ day: e.target.value })} /></label>
        <label>L'heure (facultatif)<input className="in" type="time" value={f.time} onChange={e => { const time = e.target.value; set({ time, ...(touched ? {} : { alerts: DEFAULT_ALERTS(!!time) }) }); }} /></label>
      </div>
      <p className="state">Me le rappeler</p>
      <div className="opicks" role="group" aria-label="Me le rappeler">
        {ALERTS.filter(a => f.time || a.days != null).map(a => <button key={a.k} type="button" aria-pressed={f.alerts.includes(a.k)} className={`chip${f.alerts.includes(a.k) ? ' on' : ''}`} onClick={() => { setTouched(true); flip('alerts', a.k); }}>{a.label}</button>)}
      </div>
      <p className="muted small">Les rappels en jours arrivent à 9 h.</p>
      <p className="state">Partager avec <small className="muted">(facultatif)</small></p>
      {!all.length ? <p className="muted small">Ajoute ton couple ou des amis pour partager une date.</p> : (
        <ul className="pick">{all.map(p => <li key={p.id}><label><input type="checkbox" checked={f.people.includes(p.id)} onChange={() => flip('people', p.id)} /> {p.name}{p.couple ? ' 💞' : ''}</label></li>)}</ul>
      )}
      <p className="muted small" data-testid="agenda-who">{f.people.length ? 'Ces personnes voient la date et reçoivent les mêmes rappels.' : 'Personne d\'autre ne voit cette date.'}</p>
      <label className="ag-rep">Répéter<select className="in" value={f.repeat} onChange={e => set({ repeat: e.target.value })}>{Object.entries(REPEATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <textarea className="in" rows={2} maxLength={300} placeholder="Note : adresse, papiers à apporter… (facultatif)" value={f.note} onChange={e => set({ note: e.target.value })} aria-label="Note" />
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row">
        <button type="button" className="btn ghost" onClick={onDone}>Annuler</button>
        <button className="btn" disabled={busy || !f.day || f.title.trim().length < 2} data-testid="agenda-save">{ev ? 'Enregistrer' : 'Ajouter la date'}</button>
      </div>
    </form>
  );
}

function Item({ e, meId, onEdit, onRemove }) {
  const day = dayOf(e);
  const [y, m, d] = day.split('-').map(Number);
  return (
    <li className={`ag-item${e.past ? ' past' : ''}`} data-testid="agenda-item">
      <span className="ag-day" aria-hidden="true"><b>{d}</b><small data-noi18n>{new Date(y, m - 1, d).toLocaleDateString(loc(), { month: 'short' })}</small></span>
      <span className="ag-tx">
        <b data-noi18n>{`${e.emoji ? `${e.emoji} ` : ''}${e.title}`}</b>
        <small><span data-noi18n>{`${long(day)}${e.at ? ` · ${timeOf(e)}` : ''}`}</span>{!e.past && <> · <span>{inDays(daysBetween(today(), day))}</span></>}</small>
        {e.repeat && <small>🔁 <span>{REPEATS[e.repeat]}</span></small>}
        {(e.people.length > 0 || !e.mine) && <small className="ag-ppl">👥 <span data-noi18n>{[...(e.mine ? [] : [e.by.name]), ...e.people.filter(p => p.id !== meId).map(p => p.name)].join(', ')}</span></small>}
        {e.note && <small className="ag-note" data-noi18n>{e.note}</small>}
        {!e.past && !e.alerts.length && <small>🔕 <span>Sans rappel</span></small>}
      </span>
      <span className="ag-acts">
        {e.mine && <button className="btn sm ghost" onClick={() => onEdit(e)} aria-label={`Modifier ${e.title}`}>Modifier</button>}
        <button className="ic sm" onClick={() => onRemove(e)} aria-label={e.mine ? `Supprimer ${e.title}` : `Retirer ${e.title} de ma liste`}>×</button>
      </span>
    </li>
  );
}

/** « Mes dates »: what is coming, a form to add one, the past ones folded. */
export default function AgendaPane({ c, me, toast }) {
  const { list, setList, err, load } = useAgenda();
  const [edit, setEdit] = useState(null); // null: list, 'new', or a date
  const saved = dates => { setList(dates); window.dispatchEvent(new Event('dm-agenda')); };
  async function remove(e) {
    const q = !e.mine ? 'Retirer cette date de ta liste ? Tu ne recevras plus ses rappels.' : e.people.length && !e.past ? 'Supprimer cette date pour tout le monde ? Les autres seront prévenus.' : 'Supprimer cette date ?';
    if (!confirm(q)) return;
    try { saved((await api('DELETE', `/agenda/${e.id}`)).dates); toast(e.mine ? 'Date supprimée' : 'Date retirée de ta liste', ''); } catch (x) { toast(x.message, '', 'bad'); }
  }
  if (edit) return <DateForm c={c} ev={edit === 'new' ? null : edit} toast={toast} onSaved={saved} onDone={() => setEdit(null)} />;
  const next = (list || []).filter(e => !e.past), past = (list || []).filter(e => e.past).reverse();
  return (
    <div className="pp-form agenda" data-testid="agenda">
      <button className="btn wide" onClick={() => setEdit('new')} data-testid="agenda-add">+ Ajouter une date</button>
      {err ? <p className="err">{err} <button className="link" onClick={load}>Réessayer</button></p> : !list ? <p className="muted">Chargement…</p> : <>
        {!next.length && <p className="state">Aucune date à venir. Note un rendez-vous : Balisou te le rappelle, et tu peux le partager pour être plusieurs à y penser.</p>}
        <ul className="ag-list">{next.map(e => <Item key={e.id} e={e} meId={me.id} onEdit={setEdit} onRemove={remove} />)}</ul>
        {past.length > 0 && <details className="ag-past"><summary>Dates passées <span className="count">{past.length}</span></summary><ul className="ag-list">{past.map(e => <Item key={e.id} e={e} meId={me.id} onEdit={setEdit} onRemove={remove} />)}</ul></details>}
        {typeof Notification !== 'undefined' && Notification.permission !== 'granted' && !window.Capacitor?.isNativePlatform?.() && <p className="muted small">🔔 Pour recevoir les rappels quand l'appli est fermée, active les notifications dans Réglages.</p>}
      </>}
    </div>
  );
}
