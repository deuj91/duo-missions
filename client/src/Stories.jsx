import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, compressImage, getToken, reverseGeocode } from './lib.js';
import { photoGps } from './exifGps.js';
import { Avatar } from './ui.jsx';
import { useSwipeRef } from './gestures.js';

/* Stories, like on Snap or Insta: a photo or a 30 s video with a caption, for 24 hours, for one's people.
   The bar of rings on top (a ring lights up when there's something new), the full-screen viewer with its little bars,
   a heart to like and a field to answer (the answer arrives in your chat, with the story recalled). */

const PHOTO_MS = 5500;
const mediaCache = new Map();
function loadMedia(id) {
  if (!mediaCache.has(id)) {
    const p = fetch(`/api/stories/media/${encodeURIComponent(id)}`, { headers: { authorization: `Bearer ${getToken()}` } })
      .then(r => (r.ok ? r.blob() : null)).then(b => (b ? URL.createObjectURL(b) : null)).catch(() => null);
    mediaCache.set(id, p);
    p.then(u => { if (!u) mediaCache.delete(id); });
  }
  return mediaCache.get(id);
}
const ago = iso => { const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h`; };
const readData = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(new Error('Fichier illisible')); r.readAsDataURL(f); });
const videoSecs = url => new Promise(ok => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => ok(v.duration || 0); v.onerror = () => ok(0); v.src = url; });

export function useStories() {
  const [list, setList] = useState(null);
  const load = useCallback(() => api('GET', '/stories').then(d => setList(d.stories)).catch(() => {}), []);
  useEffect(() => {
    load();
    const r = () => load();
    window.addEventListener('dm-story', r);
    return () => window.removeEventListener('dm-story', r);
  }, [load]);
  return [list, load];
}

/** the row of rings: mine first (with « + »), then my people, the ones with something new first */
const gToast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
export default function StoriesBar({ me, toast = gToast }) {
  const [list, reload] = useStories();
  const [open, setOpen] = useState(null); // index in list
  const maker = useStoryMaker(toast, reload);
  const mine = list?.find(g => g.user.id === me.id);
  const others = (list || []).filter(g => g.user.id !== me.id);

  return (
    <>
      <div className="stories-bar" role="list" aria-label="Stories" data-testid="stories-bar">
        <div role="listitem" className="sty-item">
          <span className="sty-wrap">
            <button className={`sty-ring me${mine ? ' has' : ''}`} onClick={() => (mine ? setOpen(list.indexOf(mine)) : maker.open())} aria-label={mine ? 'Voir ma story' : 'Ajouter une story'} data-testid="story-mine">
              <Avatar user={me} size={56} />
            </button>
            {mine && <button className="sty-plus" onClick={maker.open} aria-label="Ajouter une story">+</button>}
            {!mine && <span className="sty-plus" aria-hidden="true">+</span>}
          </span>
          <small>{mine ? 'Ta story' : 'Ajouter'}</small>
        </div>
        {others.map(g => (
          <div role="listitem" className="sty-item" key={g.user.id}>
            <button className={`sty-ring${g.unseen ? ' new' : ' seen'}`} onClick={() => setOpen(list.indexOf(g))} aria-label={`Story de ${g.user.name}${g.unseen ? ', nouveau' : ''}`}>
              <Avatar user={g.user} size={56} />
            </button>
            <small>{g.user.name}</small>
          </div>
        ))}
        {maker.input}
      </div>
      {maker.sheet}
      {open != null && list?.[open] && createPortal(<StoryViewer list={list} start={open} me={me} toast={toast} onClose={() => { setOpen(null); reload(); }} onDeleted={reload} />, document.body)}
    </>
  );
}

/** Picking a photo or a video and the « new story » screen, usable anywhere (the stories row, the home screen). */
export function useStoryMaker(toast, onSent) {
  const pick = useRef(null);
  const [draft, setDraft] = useState(null); // { kind, url, data | file, secs, gps }
  async function onFile(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try {
      if (/^video\//.test(f.type)) {
        const url = URL.createObjectURL(f), secs = await videoSecs(url);
        if (secs > 30.5) { URL.revokeObjectURL(url); toast('Vidéo trop longue', 'Une story vidéo dure 30 secondes au plus', 'bad'); return; }
        if (f.size > 9_400_000) { URL.revokeObjectURL(url); toast('Vidéo trop lourde', 'Filme un peu moins longtemps (30 s max)', 'bad'); return; }
        setDraft({ kind: 'video', url, file: f, secs: Math.round(secs * 10) / 10 || 10, gps: null });
      } else {
        const gps = await photoGps(f); // read before the photo is redrawn (that drops its tags)
        const data = await compressImage(f, 1440, 1_500_000);
        setDraft({ kind: 'photo', url: data, data, gps });
      }
    } catch (err) { toast(err.message, '', 'bad'); }
  }
  const close = () => { if (draft?.kind === 'video') URL.revokeObjectURL(draft.url); setDraft(null); };
  return {
    open: () => pick.current?.click(),
    input: <input ref={pick} type="file" accept="image/*,video/*" hidden onChange={onFile} aria-label="Choisir une photo ou une vidéo pour ta story" data-testid="story-file" />,
    // on top of everything, wherever it was opened from (the map has its own layers)
    sheet: draft && createPortal(<StoryCompose draft={draft} toast={toast} onClose={close} onSent={() => { setDraft(null); onSent?.(); window.dispatchEvent(new Event('dm-story')); }} />, document.body),
  };
}

// where I am now: the map's last fix if fresh, else ask the phone once (no answer → no place)
const herePos = () => {
  const h = window.__looveHere;
  if (h && Date.now() - h.at < 5 * 60e3) return Promise.resolve({ lat: h.lat, lng: h.lng });
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise(ok => navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { maximumAge: 300000, timeout: 8000 }));
};

function StoryCompose({ draft, onClose, onSent, toast }) {
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [place, setPlace] = useState(null); // { lat, lng, name, from: 'photo' | 'here' }
  const [withPlace, setWithPlace] = useState(true);
  const [locating, setLocating] = useState(true);
  const sw = useSwipeRef(onClose);
  useEffect(() => {
    let live = true;
    (async () => {
      const p = draft.gps ? { ...draft.gps, from: 'photo' } : await herePos().then(x => x && { ...x, from: 'here' });
      if (!live) return;
      if (!p) { setLocating(false); return; }
      setPlace({ ...p, name: '' });
      const name = await reverseGeocode(p);
      if (live) { setPlace(x => x && { ...x, name: name || 'Lieu de la photo' }); setLocating(false); }
    })();
    return () => { live = false; };
  }, [draft]);
  async function send() {
    setBusy(true);
    try {
      const data = draft.kind === 'video' ? await readData(draft.file) : draft.data;
      const pl = withPlace && place ? { lat: place.lat, lng: place.lng, name: place.name || '' } : undefined;
      await api('POST', '/stories', { kind: draft.kind, data, caption: caption.trim(), secs: draft.secs, ...(pl ? { place: pl } : {}) });
      toast('📸 Story publiée', 'Tes proches la voient pendant 24 heures');
      onSent();
    } catch (e) { toast(e.message, '', 'bad'); setBusy(false); }
  }
  return (
    <div ref={sw} className="sty-full compose" role="dialog" aria-modal="true" aria-label="Nouvelle story" data-testid="story-compose">
      {draft.kind === 'video' ? <video src={draft.url} autoPlay loop muted playsInline className="sty-media" /> : <img src={draft.url} alt="" className="sty-media" />}
      <button className="sty-x" onClick={onClose} aria-label="Annuler la story">✕</button>
      <div className="sty-compose-bar">
        {(place || locating) && (
          <button type="button" className={`sty-place-chip${withPlace && place ? ' on' : ''}`} onClick={() => setWithPlace(v => !v)} disabled={!place} aria-pressed={withPlace && !!place} data-testid="story-place-toggle"
            aria-label={place ? (withPlace ? `Lieu affiché : ${place.name || 'position'}. Toucher pour le retirer` : 'Lieu retiré. Toucher pour l\'afficher') : 'Recherche du lieu'}>
            <span aria-hidden="true">📍</span>
            <span className="t">{!place ? 'Recherche du lieu…' : withPlace ? (place.name || 'Position trouvée') : 'Sans lieu'}</span>
            {place && <span className="x" aria-hidden="true">{withPlace ? '✕' : '+'}</span>}
          </button>
        )}
        <input className="sty-caption-in" maxLength={200} value={caption} onChange={e => setCaption(e.target.value)} placeholder="Ajoute une légende…" aria-label="Légende" />
        <button className="btn" onClick={send} disabled={busy} data-testid="story-send">{busy ? 'Envoi…' : 'Publier ↗'}</button>
      </div>
    </div>
  );
}

function StoryViewer({ list, start, me, onClose, toast, onDeleted }) {
  const [gi, setGi] = useState(start);
  const g = list[gi];
  const [si, setSi] = useState(() => Math.max(0, list[start].stories.findIndex(s => !s.seen)));
  const s = g?.stories[si];
  const [url, setUrl] = useState(null);
  const [prog, setProg] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reply, setReply] = useState('');
  const [liked, setLiked] = useState(false);
  const [views, setViews] = useState(null);
  const [burst, setBurst] = useState(0);
  const video = useRef(null), t0 = useRef(0), acc = useRef(0);
  const sw = useSwipeRef(onClose);
  const mine = g?.user.id === me.id;

  const next = useCallback(() => {
    if (si < g.stories.length - 1) setSi(si + 1);
    else if (gi < list.length - 1) { setGi(gi + 1); setSi(Math.max(0, list[gi + 1].stories.findIndex(x => !x.seen))); }
    else onClose();
  }, [si, gi, g, list, onClose]);
  const prev = () => { if (si > 0) setSi(si - 1); else if (gi > 0) { setGi(gi - 1); setSi(0); } };

  // load, mark as seen, preload the next one
  useEffect(() => {
    if (!s) return;
    setUrl(null); setProg(0); acc.current = 0; setLiked(!!s.liked); setViews(null); setReply('');
    let live = true;
    loadMedia(s.media).then(u => live && setUrl(u));
    const n = g.stories[si + 1] || list[gi + 1]?.stories[0];
    if (n) loadMedia(n.media);
    if (!mine && !s.seen) { s.seen = true; api('POST', `/stories/${s.id}/view`).catch(() => {}); }
    return () => { live = false; };
  }, [s?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // the little bar fills up: 5.5 s for a photo, the length of the video
  const hold = paused || !!views || reply.length > 0 || !url;
  useEffect(() => {
    if (!s || hold) return undefined;
    if (s.kind === 'video') {
      const v = video.current; if (!v) return undefined;
      v.play().catch(() => {});
      const tick = () => { if (v.duration) setProg(v.currentTime / v.duration); };
      v.addEventListener('timeupdate', tick); v.addEventListener('ended', next);
      return () => { v.pause(); v.removeEventListener('timeupdate', tick); v.removeEventListener('ended', next); };
    }
    t0.current = performance.now();
    let raf;
    const step = now => { const p = (acc.current + now - t0.current) / PHOTO_MS; setProg(Math.min(1, p)); if (p >= 1) next(); else raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); acc.current += performance.now() - t0.current; };
  }, [s?.id, hold, url, next]); // eslint-disable-line react-hooks/exhaustive-deps

  async function like() {
    const on = !liked; setLiked(on); if (on) { setBurst(b => b + 1); navigator.vibrate?.(15); }
    s.liked = on;
    try { await api('POST', `/stories/${s.id}/like`, { on }); } catch (e) { setLiked(!on); toast(e.message, '', 'bad'); }
  }
  async function send(e) {
    e.preventDefault();
    const b = reply.trim(); if (!b) return;
    try { await api('POST', `/stories/${s.id}/reply`, { body: b }); setReply(''); toast(`💬 Réponse envoyée à ${g.user.name}`, 'Elle est dans votre discussion'); }
    catch (err) { toast(err.message, '', 'bad'); }
  }
  async function del() {
    if (!confirm('Supprimer cette story ?')) return;
    try { await api('DELETE', `/stories/${s.id}`); onDeleted(); onClose(); } catch (err) { toast(err.message, '', 'bad'); }
  }
  async function showViews() { setViews([]); try { setViews((await api('GET', `/stories/${s.id}/views`)).views); } catch { setViews(null); } }
  if (!g || !s) return null;

  return (
    <div ref={sw} className="sty-full" role="dialog" aria-modal="true" aria-label={`Story de ${g.user.name}`} data-testid="story-viewer">
      {url ? (s.kind === 'video' ? <video ref={video} key={s.id} src={url} className="sty-media" playsInline autoPlay /> : <img key={s.id} src={url} alt={s.caption || `Story de ${g.user.name}`} className="sty-media" />)
        : <div className="sty-media sty-loading" aria-label="Chargement" />}
      <div className="sty-bars" aria-hidden="true">{g.stories.map((x, i) => <i key={x.id}><b style={{ transform: `scaleX(${i < si ? 1 : i > si ? 0 : prog})` }} /></i>)}</div>
      <div className="sty-head">
        <Avatar user={g.user} size={34} />
        <b>{mine ? 'Ta story' : g.user.name}</b><small>{ago(s.at)}</small>
        {mine && <button className="sty-icon" onClick={del} aria-label="Supprimer cette story">🗑</button>}
        <button className="sty-icon" onClick={onClose} aria-label="Fermer la story">✕</button>
      </div>
      {/* tap left = back, right = next, hold = pause */}
      <button className="sty-tap l" aria-label="Story précédente" onClick={prev} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)} />
      <button className="sty-tap r" aria-label="Story suivante" onClick={next} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)} />
      {s.caption && <p className={`sty-caption${s.place ? ' with-place' : ''}`}>{s.caption}</p>}
      {s.place && (
        <button className="sty-place" data-testid="story-place" onClick={() => { const p = s.place; onClose(); window.dispatchEvent(new CustomEvent('dm-open', { detail: { kind: 'story_place', place: { ...p, name: p.name || `Story de ${g.user.name}` } } })); }}
          aria-label={`Voir sur la carte : ${s.place.name || 'lieu de la story'}`}>
          <span aria-hidden="true">📍</span><span className="t">{s.place.name || 'Voir le lieu'}</span><span className="go" aria-hidden="true">›</span>
        </button>
      )}
      {burst > 0 && <span key={burst} className="sty-burst" aria-hidden="true">❤️</span>}
      {mine ? (
        <button className="sty-views" onClick={showViews} data-testid="story-views">👁 {s.views || 0} vue{(s.views || 0) > 1 ? 's' : ''}{s.likes ? ` · ❤️ ${s.likes}` : ''}</button>
      ) : (
        <form className="sty-reply" onSubmit={send}>
          <input value={reply} onChange={e => setReply(e.target.value)} maxLength={1000} placeholder={`Répondre à ${g.user.name}…`} aria-label={`Répondre à ${g.user.name}`} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} data-testid="story-reply" />
          {reply.trim() ? <button className="sty-send" type="submit" aria-label="Envoyer la réponse">↑</button>
            : <button type="button" className={`sty-like${liked ? ' on' : ''}`} onClick={like} aria-pressed={liked} aria-label={liked ? 'Je n\'aime plus' : 'J\'aime'} data-testid="story-like">{liked ? '❤️' : '🤍'}</button>}
        </form>
      )}
      {views && (
        <div className="sty-sheet" role="dialog" aria-label="Qui a vu ta story">
          <div className="sty-sheet-h"><b>👁 {views.length} vue{views.length > 1 ? 's' : ''}</b><button className="sty-icon dark" onClick={() => setViews(null)} aria-label="Fermer">✕</button></div>
          {!views.length ? <p className="muted small">Personne pour l'instant.</p> : (
            <ul>{views.map(v => <li key={v.id}><Avatar user={v} size={32} /><span>{v.name}</span>{v.liked && <b aria-label="a aimé">❤️</b>}<small>{ago(v.at)}</small></li>)}</ul>
          )}
        </div>
      )}
    </div>
  );
}
