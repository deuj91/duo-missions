import { useState } from 'react';
import { api } from './lib.js';
import { musicOf } from '../../shared/music.js';
import { useDictation, MicButton } from './ui.jsx';

const LOGO = {
  spotify: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1DB954" /><path d="M6.5 9.3c3.7-1.1 7.9-.8 11 1M7.2 12.4c3-.8 6.4-.5 9 .9M7.8 15.3c2.4-.6 5-.4 7 .7" stroke="#0b0d24" strokeWidth="1.7" strokeLinecap="round" fill="none" /></svg>,
  apple: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6" fill="#fa243c" /><path d="M15.5 6.5v8.2a2.2 2.2 0 1 1-1.4-2V8.6l-4.6 1v6.3a2.2 2.2 0 1 1-1.4-2V8.4z" fill="#fff" /></svg>,
  deezer: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6" fill="#a238ff" /><path d="M5 16h3M10 16h3M15 16h4M10 13h3M15 13h4M15 10h4M15 7h4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" /></svg>,
  youtube: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="5" fill="#ff0033" /><path d="M10 8.5v7l6-3.5z" fill="#fff" /></svg>,
};
const KIND = { track: 'Morceau', album: 'Album', playlist: 'Playlist', episode: 'Podcast', show: 'Podcast', artist: 'Artiste', video: 'Vidéo', station: 'Radio' };

/** A music link → the service's own player, loaded on tap (nothing is fetched before). */
export function MusicPlayer({ music, compact = false, autoStart = false }) {
  const [on, setOn] = useState(autoStart);
  if (!music) return null;
  return (
    <div className={`music-card ${music.service}${on ? ' on' : ''}${compact ? ' compact' : ''}`} data-testid="music">
      {on ? (
        <iframe title={`Lecteur ${music.name}`} src={autoStart && music.service === 'youtube' ? `${music.embed}?autoplay=1&playsinline=1` : music.embed} height={music.h} loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <button type="button" className="music-open" onClick={() => setOn(true)} data-testid="music-play">
          <span className="mu-logo">{LOGO[music.service]}</span>
          <span className="mu-tx"><b>{KIND[music.kind] || 'Musique'} {music.name}</b><small>Écouter ici, sans quitter Balisou</small></span>
          <span className="mu-play" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24"><path d="M7 5v14l12-7z" fill="currentColor" /></svg></span>
        </button>
      )}
    </div>
  );
}

/** « Musique » in « Nous »: look for a song and listen to it right here (YouTube's own player, free).
 *  With a YouTube key on the server the results show in Balisou; without one, the search opens YouTube (app or site). */
const gToast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
const MOODS = [['💞', 'Love', 'chansons d\'amour'], ['🌙', 'Chill', 'chill music'], ['🎉', 'Soirée', 'hits soirée'], ['🏋️', 'Sport', 'workout music'], ['🎤', 'Rap FR', 'rap français'], ['📼', 'Années 2000', 'tubes années 2000']];
export function PlaylistCard({ duo, conv, toast = gToast, onNow }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null); // { available, results, q }
  const [busy, setBusy] = useState(false);
  const [now, setNow0] = useState(null); // { music, title }
  const setNow = v => { setNow0(v); onNow?.(v); };
  const link = musicOf(q);
  const dict = useDictation(t => { setQ(t); search(t); }, { onInterim: t => setQ(t) });
  const open = (url) => { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); };
  async function search(text) {
    const t = String(text || '').trim();
    if (t.length < 2 || busy) return;
    const m = musicOf(t);
    if (m) { setNow({ music: m, title: m.name }); setRes(null); return; }
    setBusy(true);
    try {
      const d = await api('GET', `/music/search?q=${encodeURIComponent(t)}`);
      if (d.available) setRes({ ...d, q: t });
      else { setRes({ available: false, results: [], q: t }); open(`https://www.youtube.com/results?search_query=${encodeURIComponent(t)}`); }
    } catch (e) { toast?.(e.message, '', 'bad'); }
    setBusy(false);
  }
  async function share() {
    if (!conv || !now) return;
    try { await api('POST', '/messages', { conv, body: now.music.url }); toast?.('🎵 Envoyé', duo ? `${duo.name} peut l'écouter dans votre discussion` : ''); }
    catch (e) { toast?.(e.message, '', 'bad'); }
  }
  return (
    <section className="playlist music-box" aria-label="Musique" data-testid="playlist">
      <div className="pl-h"><b>🎵 Musique</b><small>Écoute ici, gratuitement</small></div>
      <form className="pl-row" onSubmit={e => { e.preventDefault(); search(q); }}>
        <input className="in" type="search" enterKeyHint="search" placeholder="Un titre, un artiste… ou un lien" value={q} onChange={e => setQ(e.target.value)} aria-label="Chercher une musique" data-testid="music-q" />
        <MicButton dict={dict} label="Chercher à la voix" />
        <button className="btn sm" type="submit" disabled={busy || q.trim().length < 2} data-testid="music-go">{link ? 'Écouter' : 'Chercher'}</button>
      </form>
      {dict?.on && <p className="small listening" role="status"><span className="dotpulse" /> {dict.live ? `« ${dict.live} »` : 'Je t\'écoute… dis un titre ou un artiste'}</p>}
      <div className="mu-moods" role="group" aria-label="Envies">
        {MOODS.map(([e, t, s]) => <button key={t} type="button" onClick={() => { setQ(s); search(s); }}><span aria-hidden="true">{e}</span>{t}</button>)}
      </div>
      {now && (
        <div className="mu-now" data-testid="music-now">
          <MusicPlayer key={now.music.url} music={now.music} autoStart />
          <div className="pl-row2">
            {conv && duo && <button className="btn ghost sm" onClick={share} data-testid="music-share">{`Envoyer à ${duo.name}`}</button>}
            <button className="btn ghost sm" onClick={() => setNow(null)}>Fermer le lecteur</button>
          </div>
        </div>
      )}
      {res?.available && (
        <ul className="mu-res" aria-label="Résultats" data-testid="music-results">
          {res.results.length ? res.results.map(r => (
            <li key={r.id}><button type="button" onClick={() => { setNow({ music: musicOf(r.url), title: r.title }); window.scrollBy?.({ top: 0 }); }}>
              <img src={r.thumb} alt="" loading="lazy" width="96" height="54" />
              <span><b>{r.title}</b><small>{r.channel}</small></span>
              <i className="mu-play" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24"><path d="M7 5v14l12-7z" fill="currentColor" /></svg></i>
            </button></li>
          )) : <li className="muted small">Rien trouvé : essaie avec d'autres mots.</li>}
        </ul>
      )}
      {res && !res.available && (
        <div className="mu-out" data-testid="music-out">
          <p className="muted small">{`YouTube s'est ouvert avec « ${res.q} ». Pour l'écouter ici, appuie sur « Partager » › « Copier le lien » dans YouTube, puis colle-le ci-dessus.`}</p>
          <div className="pl-row2">
            <button className="btn ghost sm" onClick={() => open(`https://www.youtube.com/results?search_query=${encodeURIComponent(res.q)}`)}>{LOGO.youtube}YouTube</button>
            <button className="btn ghost sm" onClick={() => open(`https://music.youtube.com/search?q=${encodeURIComponent(res.q)}`)}>{LOGO.youtube}YouTube Music</button>
          </div>
        </div>
      )}
    </section>
  );
}
