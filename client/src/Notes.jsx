import { useState } from 'react';
import { useSwipeRef } from './gestures.js';
import { api, distanceKm, fmtKm } from './lib.js';

/** Writing a word to hide on the map for my duo: here, or a spot chosen on the map. */
export function NoteCompose({ duo, myPos, picked, notes = [], me, onPickMap, onClose, onDone, toast, names }) {
  const sw = useSwipeRef(onClose);
  const [body, setBody] = useState(() => sessionStorage.getItem('loove_note_body') || '');
  const [hint, setHint] = useState(() => sessionStorage.getItem('loove_note_hint') || '');
  const [busy, setBusy] = useState(false);
  const pos = picked || myPos;
  const mine = notes.filter(n => n.from === me.id && !n.openedAt);
  const keep = (b, h) => { sessionStorage.setItem('loove_note_body', b); sessionStorage.setItem('loove_note_hint', h); };
  async function send() {
    setBusy(true);
    try {
      await api('POST', '/notes', { to: duo.id, lat: pos.lat, lng: pos.lng, body: body.trim(), hint: hint.trim() });
      keep('', ''); onDone?.();
    } catch (e) { toast?.(e.message, '', 'bad'); }
    setBusy(false);
  }
  return (
    <div ref={sw} className="sheet on notes-sheet" role="dialog" aria-modal="true" aria-label="Cacher un mot" data-testid="note-compose">
      <div className="sheet-h"><h2>💌 Cacher un mot</h2><button className="x" onClick={onClose} aria-label="Fermer">×</button></div>
      <p className="muted small">{duo.name} verra une zone d'environ 250 m sur sa carte. Le mot ne s'ouvre que quand il ou elle passe vraiment à l'endroit exact.</p>
      <label className="f" htmlFor="nb">Ton mot</label>
      <textarea id="nb" className="in" rows={4} maxLength={500} value={body} onChange={e => { setBody(e.target.value); keep(e.target.value, hint); }} placeholder="Là où on s'est embrassés la première fois…" />
      <label className="f" htmlFor="nh">Un indice (facultatif)</label>
      <input id="nh" className="in" maxLength={80} value={hint} onChange={e => { setHint(e.target.value); keep(body, e.target.value); }} placeholder="Notre banc préféré 🌳" />
      <div className="note-where">
        <span>{picked ? '📍 Endroit choisi sur la carte' : myPos ? '📍 Ici, là où tu es' : 'Position inconnue'}</span>
        <button className="btn ghost sm" onClick={() => onPickMap?.()}>{picked ? 'Changer' : 'Choisir sur la carte'}</button>
      </div>
      <button className="btn wide" disabled={busy || !pos || !body.trim()} onClick={send}>Cacher le mot pour {duo.name}</button>
      {mine.length > 0 && (
        <div className="note-mine">
          <p className="f">Tes mots pas encore trouvés</p>
          <ul>
            {mine.map(n => (
              <li key={n.id}><span>« {n.body.length > 40 ? `${n.body.slice(0, 39)}…` : n.body} »<small>pour {names(n.to)}{n.hint ? ` · ${n.hint}` : ''}</small></span>
                <button className="btn ghost sm" onClick={() => api('DELETE', `/notes/${n.id}`).then(onDone, e => toast?.(e.message, '', 'bad'))}>Retirer</button></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** A hidden word: locked (hint, how far, « Je suis sur place ») or open (the words). */
export function NoteView({ note, me, myPos, acc, names, onClose, onOpened }) {
  const sw = useSwipeRef(onClose);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(false);
  const mineToFind = note.to === me.id && !note.openedAt;
  const d = myPos ? distanceKm(myPos, note.zone) : null;
  async function tryOpen() {
    if (!myPos) { setMsg('Active ta position pour ouvrir le mot'); return; }
    setBusy(true); setMsg('');
    try {
      const r = await api('POST', `/notes/${note.id}/open`, { lat: myPos.lat, lng: myPos.lng, acc: acc || 0 });
      setFresh(true); onOpened?.(r);
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  }
  return (
    <div ref={sw} className="sheet on notes-sheet" role="dialog" aria-modal="true" aria-label="Mot caché" data-testid="note-view">
      <div className="sheet-h"><h2>{mineToFind ? '🔒 Mot caché' : '💌 Mot caché'}</h2><button className="x" onClick={onClose} aria-label="Fermer">×</button></div>
      <p className="muted small">De {note.from === me.id ? 'toi' : names(note.from)} pour {note.to === me.id ? 'toi' : names(note.to)}</p>
      {note.hint && <p className="note-hint">Indice : <b>{note.hint}</b></p>}
      {mineToFind ? (<>
        <div className="note-lock" aria-hidden="true"><span>💌</span><i /></div>
        <p className="center">{d == null ? 'Il est quelque part dans la zone en pointillé.' : d * 1000 < 300 ? `La zone est tout près (${fmtKm(d)}). Cherche l'endroit exact !` : `La zone est à ${fmtKm(d)} de toi.`}</p>
        {msg && <p className="note-temp" data-testid="note-temp">{msg}</p>}
        <button className="btn wide" disabled={busy} onClick={tryOpen}>Je suis sur place : ouvrir</button>
      </>) : (
        <div className={`note-open${fresh ? ' fresh' : ''}`} data-testid="note-body">
          <p>{note.body}</p>
          <small>{note.openedAt ? `Trouvé le ${new Date(note.openedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : `Pas encore trouvé par ${names(note.to)}`}</small>
        </div>
      )}
    </div>
  );
}
