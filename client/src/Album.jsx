import { useEffect, useRef, useState } from 'react';
import { api, compressImage } from './lib.js';
import { useImage, Lightbox } from './ui.jsx';
import { VaultGate, vaultOpen } from './Lock.jsx';

/** Photo memories of the couple or of a circle: a grid, the newest first. */
export default function Album({ scope, title, me, names = {}, toast, missions = [], compact = false, vaultOnly = false, onClose }) {
  const [list, setList] = useState(null);
  const [draft, setDraft] = useState(null); // { data, caption, missionId }
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // { url, m }
  const [vault, setVault] = useState(vaultOnly); // the vault: photos shown only here, behind Face ID or a code
  const [gate, setGate] = useState(vaultOnly && !vaultOpen());
  const file = useRef(null);
  const load = (v = vault) => api('GET', `/memories?scope=${encodeURIComponent(scope)}${v ? '&vault=1' : ''}`).then(d => setList(d.memories)).catch(() => setList([]));
  const showVault = v => { setList(null); setVault(v); setGate(false); setOpen(null); load(v); };
  useEffect(() => {
    if (!gate) load();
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
      await api('POST', '/memories', { scope, data: draft.data, caption: draft.caption.trim(), ...(draft.missionId ? { missionId: draft.missionId } : {}), ...(vault ? { vault: true } : {}) });
      toast(vault ? 'Photo mise au coffre 🔐' : 'Souvenir ajouté 📸', vault ? 'Elle n\'apparaît que dans le coffre' : title || '');
      setDraft(null); load();
    } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  };
  const shown = compact ? (list || []).slice(0, 6) : list || [];
  const moveTo = async (m, v) => { try { await api('PUT', `/memories/${m.id}/vault`, { vault: v }); setOpen(null); load(); toast(v ? 'Mise au coffre 🔐' : 'Sortie du coffre', ''); } catch (e) { toast(e.message, '', 'bad'); } };
  if (gate) return <div className="album"><VaultGate onOpen={() => showVault(true)} onCancel={() => (vaultOnly ? onClose?.() : setGate(false))} /></div>;
  return (
    <div className={`album${vault ? ' in-vault' : ''}`}>
      {!compact && !vaultOnly && (
        <div className="seg al-seg" role="tablist" aria-label="Album ou coffre">
          <button type="button" role="tab" aria-selected={!vault} onClick={() => vault && showVault(false)}>Album</button>
          <button type="button" role="tab" aria-selected={vault} onClick={() => !vault && (vaultOpen() ? showVault(true) : setGate(true))} data-testid="vault-tab">Coffre 🔐</button>
        </div>
      )}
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
      ) : <button className="btn ghost al-add" onClick={() => file.current?.click()}>{vault ? '🔐 Ajouter au coffre' : '📸 Ajouter un souvenir'}</button>}
      {list == null ? <p className="muted small">Chargement…</p>
        : !list.length ? <p className="muted small">{vault ? 'Le coffre est vide. Les photos ajoutées ici ne s\'affichent nulle part ailleurs.' : 'Pas encore de souvenir : la première photo, c\'est maintenant ✨'}</p>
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
            {!compact && <button className="link" onClick={() => moveTo(open.m, !vault)}>{vault ? 'Sortir du coffre' : 'Mettre au coffre'}</button>}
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
