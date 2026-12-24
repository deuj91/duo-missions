import { useEffect, useState } from 'react';
import { api } from './lib.js';
import { musicOf } from '../../shared/music.js';

const LOGO = {
  spotify: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1DB954" /><path d="M6.5 9.3c3.7-1.1 7.9-.8 11 1M7.2 12.4c3-.8 6.4-.5 9 .9M7.8 15.3c2.4-.6 5-.4 7 .7" stroke="#0b0d24" strokeWidth="1.7" strokeLinecap="round" fill="none" /></svg>,
  apple: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6" fill="#fa243c" /><path d="M15.5 6.5v8.2a2.2 2.2 0 1 1-1.4-2V8.6l-4.6 1v6.3a2.2 2.2 0 1 1-1.4-2V8.4z" fill="#fff" /></svg>,
  deezer: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6" fill="#a238ff" /><path d="M5 16h3M10 16h3M15 16h4M10 13h3M15 13h4M15 10h4M15 7h4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" /></svg>,
  youtube: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="5" fill="#ff0033" /><path d="M10 8.5v7l6-3.5z" fill="#fff" /></svg>,
};
const KIND = { track: 'Morceau', album: 'Album', playlist: 'Playlist', episode: 'Podcast', show: 'Podcast', artist: 'Artiste', video: 'Vidéo', station: 'Radio' };

/** A music link → the service's own player, loaded on tap (nothing is fetched before). */
export function MusicPlayer({ music, compact = false }) {
  const [on, setOn] = useState(false);
  if (!music) return null;
  return (
    <div className={`music-card ${music.service}${on ? ' on' : ''}${compact ? ' compact' : ''}`} data-testid="music">
      {on ? (
        <iframe title={`Lecteur ${music.name}`} src={music.embed} height={music.h} loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <button type="button" className="music-open" onClick={() => setOn(true)} data-testid="music-play">
          <span className="mu-logo">{LOGO[music.service]}</span>
          <span className="mu-tx"><b>{KIND[music.kind] || 'Musique'} {music.name}</b><small>Écouter ici, sans quitter Loove</small></span>
          <span className="mu-play" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24"><path d="M7 5v14l12-7z" fill="currentColor" /></svg></span>
        </button>
      )}
    </div>
  );
}

/** « Notre playlist » in « Nous »: one link per duo, played inside Loove; anyone of the two can change it. */
const gToast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
export function PlaylistCard({ duo, toast = gToast }) {
  const [pl, setPl] = useState(undefined);
  const [edit, setEdit] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!duo?.id) return undefined;
    let live = true;
    api('GET', `/playlist?with=${encodeURIComponent(duo.id)}`).then(d => live && setPl(d.playlist)).catch(() => live && setPl(null));
    const r = e => { if (e.detail?.by === duo.id) api('GET', `/playlist?with=${encodeURIComponent(duo.id)}`).then(d => live && setPl(d.playlist)).catch(() => {}); };
    window.addEventListener('dm-playlist', r);
    return () => { live = false; window.removeEventListener('dm-playlist', r); };
  }, [duo?.id]);
  async function save(v) {
    setBusy(true);
    try { const d = await api('PUT', '/playlist', { with: duo.id, url: v }); setPl(d.playlist); setEdit(false); setUrl(''); if (d.playlist) toast?.('🎵 Playlist enregistrée', `${duo.name} peut l'écouter aussi`); }
    catch (e) { toast?.(e.message, '', 'bad'); }
    setBusy(false);
  }
  if (!duo || pl === undefined) return null;
  const valid = !!musicOf(url);
  return (
    <section className="playlist" aria-label="Notre playlist" data-testid="playlist">
      <div className="pl-h"><b>🎵 Notre playlist</b>{pl && !edit && <button className="pl-change" onClick={() => setEdit(true)}>Changer</button>}</div>
      {pl && !edit ? <MusicPlayer music={pl.music} /> : (
        <div className="pl-edit">
          <p className="muted small">Colle le lien d'une playlist ou d'un morceau (Spotify, Apple Music, Deezer ou YouTube) : vous l'écouterez tous les deux ici.</p>
          <div className="pl-row">
            <input className="in" type="url" inputMode="url" placeholder="https://open.spotify.com/playlist/…" value={url} onChange={e => setUrl(e.target.value)} aria-label="Lien de la playlist" data-testid="playlist-url" />
            <button className="btn sm" disabled={busy || !valid} onClick={() => save(url)} data-testid="playlist-save">OK</button>
          </div>
          {url && !valid && <p className="err small">Ce lien n'est pas reconnu : copie-le depuis « Partager » dans l'app de musique.</p>}
          {pl && <div className="pl-row2"><button className="btn ghost sm" onClick={() => setEdit(false)}>Annuler</button><button className="btn ghost sm" onClick={() => save('')}>Retirer la playlist</button></div>}
        </div>
      )}
    </section>
  );
}
