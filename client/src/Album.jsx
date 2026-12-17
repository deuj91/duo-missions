import { useEffect, useRef, useState } from 'react';
import { api, compressImage } from './lib.js';
import { useImage, Lightbox } from './ui.jsx';

/** Photo memories of the couple or of a circle: a grid, the newest first. */
export default function Album({ scope, title, me, names = {}, toast, missions = [], compact = false }) {
  const [list, setList] = useState(null);
  const [draft, setDraft] = useState(null); // { data, caption, missionId }
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // { url, m }
  const file = useRef(null);
  const load = () => api('GET', `/memories?scope=${encodeURIComponent(scope)}`).then(d => setList(d.memories)).catch(() => setList([]));
  useEffect(() => {
    load();
    const h = e => { if (e.detail?.conv === scope) load(); };
    window.addEventListener('dm-memory', h);
    return () => window.removeEventListener('dm-memory', h);
  }, [scope]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async e => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { setDraft({ data: await compressImage(f, 1600, 1_100_000), caption: '', missionId: '' }); } catch { toast('Photo illisible', 'Essaie une autre photo', 'bad'); }
  };
  const save = async () => {
    setBusy(true);
    try {
      await api('POST', '/memories', { scope, data: draft.data, caption: draft.caption.trim(), ...(draft.missionId ? { missionId: draft.missionId } : {}) });
      toast('Souvenir ajouté 📸', title || '');
      setDraft(null); load();
    } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  };
  const shown = compact ? (list || []).slice(0, 6) : list || [];
  return (
    <div className="album">
      <input ref={file} type="file" accept="image/*" hidden onChange={pick} aria-label="Choisir une photo" />
      {draft ? (
        <div className="al-draft">
          <img src={draft.data} alt="Aperçu du souvenir" />
          <input className="in" maxLength={140} placeholder="Une légende (facultatif)" value={draft.caption} onChange={e => setDraft({ ...draft, caption: e.target.value })} aria-label="Légende" />
          {missions.length > 0 && (
            <select className="in" value={draft.missionId} onChange={e => setDraft({ ...draft, missionId: e.target.value })} aria-label="Mission liée">
              <option value="">Pas de mission liée</option>
              {missions.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
            </select>
          )}
          <div className="row">
            <button className="btn ghost" onClick={() => setDraft(null)}>Annuler</button>
            <button className="btn" disabled={busy} onClick={save}>{busy ? 'Envoi…' : 'Ajouter aux souvenirs'}</button>
          </div>
        </div>
      ) : <button className="btn ghost al-add" onClick={() => file.current?.click()}>📸 Ajouter un souvenir</button>}
      {list == null ? <p className="muted small">Chargement…</p>
        : !list.length ? <p className="muted small">Pas encore de souvenir : la première photo, c'est maintenant ✨</p>
          : (
            <ul className="al-grid" aria-label={`Souvenirs${title ? ` : ${title}` : ''}`}>
              {shown.map(m => <Tile key={m.id} m={m} who={m.by === me.id ? 'Toi' : names[m.by] || ''} onOpen={url => setOpen({ url, m })} />)}
            </ul>
          )}
      {open && (
        <div className="al-view">
          <Lightbox url={open.url} onClose={() => setOpen(null)} />
          <div className="al-cap">
            {open.m.caption && <b>{open.m.caption}</b>}
            <small>{open.m.about ? `${open.m.about} · ` : ''}{open.m.by === me.id ? 'toi' : names[open.m.by] || ''} · {new Date(open.m.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</small>
            {open.m.by === me.id && <button className="link bad" onClick={async () => { try { await api('DELETE', `/memories/${open.m.id}`); setOpen(null); load(); } catch (e) { toast(e.message, '', 'bad'); } }}>Supprimer</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function Tile({ m, who, onOpen }) {
  const url = useImage(m.imageId);
  return (
    <li>
      <button className="al-tile" onClick={() => url && onOpen(url)} aria-label={`Souvenir${m.caption ? ` : ${m.caption}` : ''}, par ${who}`}>
        {url ? <img src={url} alt="" /> : <span className="photo-ph" />}
        {(m.caption || m.about) && <span className="al-t">{m.caption || m.about}</span>}
      </button>
    </li>
  );
}
