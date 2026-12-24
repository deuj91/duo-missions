import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, getToken } from './lib.js';
import { Sheet } from './ui.jsx';
import QR from './QR.jsx';
import { setAccent, ACCENTS } from './theme.js';

const KINDS = [['accent', 'Couleurs de l\'app'], ['frame', 'Cadres de profil'], ['wall', 'Fonds de discussion']];
const toast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));

/** Themes won by playing: app colours, profile frames (seen by everyone), chat wallpapers. Locked ones show how to get them. */
export function ThemesSheet({ onClose, hasCouple }) {
  const [d, setD] = useState(null);
  const [look, setLook] = useState({});
  const load = () => Promise.all([api('GET', '/unlocks'), api('GET', '/season').catch(() => ({ look: {} }))]).then(([u, s]) => { setD(u); setLook(s.look || {}); }).catch(e => toast(e.message, '', 'bad'));
  useEffect(() => { load(); }, []);
  async function use(x) {
    try {
      if (x.kind === 'accent') {
        setAccent(x.key);
        if (hasCouple) await api('PUT', '/couple/accent', { accent: x.key });
        toast(`🎨 ${x.name}`, hasCouple ? 'Pour vous deux' : 'Appliquée');
      } else if (x.kind === 'frame') {
        const on = look.frame === x.key;
        const next = { ...look, frame: on ? undefined : x.key };
        const r = await api('PUT', '/look', next);
        setLook(r.look); toast(on ? 'Cadre retiré' : `✨ ${x.name}`, on ? '' : 'Tout le monde le voit autour de ta photo');
      } else if (x.kind === 'wall') {
        await api('PUT', '/walls', { conv: '*', wall: x.key, dim: 30 });
        window.dispatchEvent(new Event('dm-reload'));
        toast(`🖼️ ${x.name}`, 'Pour toutes tes discussions');
      }
    } catch (e) { toast(e.message, '', 'bad'); }
  }
  return createPortal(
    <Sheet open title="🎨 Mes thèmes" onClose={onClose}>
      <div data-testid="themes">
        {!d ? <p className="muted">Chargement…</p> : (<>
          <p className="muted small">Gagne-les en jouant : missions réussies, séries avec tes amis, paliers de fidélité et roue du jour. Ils restent à toi pour toujours.</p>
          {KINDS.map(([k, title]) => (
            <section key={k} className="th-sec">
              <h4>{title}</h4>
              <div className="th-grid">
                {d.items.filter(x => x.kind === k).map(x => (
                  <button key={x.id} type="button" className={`th-item${x.have ? '' : ' locked'}${(k === 'frame' && look.frame === x.key) ? ' on' : ''}`} onClick={() => (x.have ? use(x) : toast(`🔒 ${x.name}`, x.how))}
                    aria-label={x.have ? `${x.name} : utiliser` : `${x.name}, verrouillé : ${x.how}`} data-testid={`th-${x.id}`}>
                    <span className={`th-art ${k} ${x.key}`} style={k === 'accent' ? { background: x.color } : undefined}>{!x.have && <i aria-hidden="true">🔒</i>}</span>
                    <b>{x.name.replace(/^(Couleur|Cadre|Fond) /, '')}</b>
                    <small>{x.have ? (k === 'frame' && look.frame === x.key ? 'Porté' : 'Utiliser') : x.how}</small>
                    {!x.have && x.progress && <span className="th-bar" aria-hidden="true"><i style={{ width: `${(x.progress.cur / x.progress.goal) * 100}%` }} /></span>}
                  </button>
                ))}
              </div>
            </section>
          ))}
          <p className="muted small">Les 6 couleurs de base restent dans Réglages : {ACCENTS.map(a => a[1]).join(', ')}.</p>
        </>)}
      </div>
    </Sheet>, document.body);
}

/** My public profile: a pseudo, on/off, the link to put in a bio and its QR code. */
export function ProfileSheet({ me, onClose }) {
  const [p, setP] = useState(null);
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('GET', '/profile').then(x => { setP(x); setHandle(x.handle || me.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 16)); }).catch(e => toast(e.message, '', 'bad')); }, [me.name]);
  async function save(next) {
    const before = p;
    if (next.public !== undefined) setP(x => ({ ...x, public: next.public })); // the switch moves at once
    setBusy(true);
    try { setP(await api('PUT', '/profile', next)); } catch (e) { setP(before); toast(e.message, '', 'bad'); }
    setBusy(false);
  }
  const url = p?.url ? `${location.origin}${p.url}` : '';
  async function share() {
    const text = `Ajoute-moi sur Loove 💌 ${url}`;
    try { if (navigator.share) await navigator.share({ title: 'Mon profil Loove', text, url }); else { await navigator.clipboard.writeText(url); toast('Lien copié', 'Colle-le dans ta bio Instagram ou TikTok'); } } catch { /* cancelled */ }
  }
  void getToken;
  return createPortal(
    <Sheet open title="🌐 Mon profil public" onClose={onClose}>
      <div className="pub" data-testid="public-profile">
        {!p ? <p className="muted">Chargement…</p> : !p.canPublic ? <p className="muted">Le profil public est réservé aux 16 ans et plus.</p> : (<>
          <p className="muted small">Une page à mettre dans ta bio : ton prénom, ton palier, tes missions et tes thèmes, avec un bouton pour t'ajouter. Jamais ta photo, ta position ni ton âge.</p>
          <label className="f" htmlFor="pub-handle">Ton pseudo</label>
          <div className="pub-row">
            <span className="pub-at" aria-hidden="true">@</span>
            <input id="pub-handle" className="in" value={handle} onChange={e => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 20))} autoCapitalize="none" autoCorrect="off" spellCheck="false" />
            <button className="btn sm" disabled={busy || handle === p.handle || handle.length < 3} onClick={() => save({ handle })} data-testid="pub-save">OK</button>
          </div>
          <label className="check"><input type="checkbox" checked={p.public} disabled={!p.handle} onChange={e => save({ public: e.target.checked })} data-testid="pub-toggle" /><span><b>Profil visible par tout le monde</b><small>{p.handle ? 'Tu peux le retirer quand tu veux' : 'Choisis d\'abord ton pseudo'}</small></span></label>
          {p.public && url && (<>
            <div className="linkbox" data-testid="pub-link">{url.replace(/^https?:\/\//, '')}</div>
            <div className="qrbox"><QR value={url} label={`QR code du profil de ${me.name}`} /><p className="muted small">On le scanne avec l'appareil photo pour t'ajouter.</p></div>
            <div className="pub-btns"><button className="btn" onClick={share}>Partager mon profil</button><a className="btn ghost" href={url} target="_blank" rel="noreferrer">Voir ma page</a></div>
          </>)}
        </>)}
      </div>
    </Sheet>, document.body);
}

/** Lines in « Nous »: themes and public profile. */
export function ThemesRow({ hasCouple }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { const o = () => setOpen(true); window.addEventListener('dm-themes-open', o); return () => window.removeEventListener('dm-themes-open', o); }, []);
  return <>
    <button type="button" className="souv-row" onClick={() => setOpen(true)} data-testid="themes-row"><span aria-hidden="true">🎨</span><b>Mes thèmes</b><small>Couleurs, cadres et fonds à débloquer</small><i aria-hidden="true">›</i></button>
    {open && <ThemesSheet onClose={() => setOpen(false)} hasCouple={hasCouple} />}
  </>;
}
export function ProfileRow({ me }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="souv-row" onClick={() => setOpen(true)} data-testid="profile-row"><span aria-hidden="true">🌐</span><b>Mon profil public</b><small>Un lien et un QR code pour t'ajouter</small><i aria-hidden="true">›</i></button>
    {open && <ProfileSheet me={me} onClose={() => setOpen(false)} />}
  </>;
}
