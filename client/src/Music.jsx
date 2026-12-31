import { useEffect, useState } from 'react';
import { api } from './lib.js';
import { musicOf } from '../../shared/music.js';
import { useDictation, MicButton } from './ui.jsx';
import * as bg from './bgMusic.js';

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
/** what to type in another music app: the title without « (Official Video) » and the like */
const plain = t => String(t || '').replace(/[([][^)\]]*(official|officiel|clip|video|vidéo|audio|lyric|paroles|visuali[sz]er|prod|4k|hd)[^)\]]*[)\]]/gi, '').replace(/\s+/g, ' ').trim();
const Ic = ({ d, s = 18 }) => <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="currentColor" /></svg>;
const P = { play: 'M7 5v14l12-7z', pause: 'M7 5h4v14H7zM13 5h4v14h-4z', next: 'M5 5v14l10-7zM16 5h3v14h-3z', prev: 'M19 5v14L9 12zM5 5h3v14H5z' };
const mmss = s => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;

/** The player that goes on with the phone locked: cover, title, previous / pause / next, a bar to move in the song. */
export function BgPlayer() {
  const b = bg.useBg();
  const t = b.list[b.i];
  if (!t) return null;
  const len = b.len || t.seconds || 0;
  return (
    <div className="bg-player" data-testid="bg-player">
      <div className="bg-top">
        {t.cover ? <img src={t.cover} alt="" width="54" height="54" /> : <span className="bg-nocover" aria-hidden="true">🎵</span>}
        <span className="bg-tx" data-noi18n><b>{t.title}</b><small>{t.artist}</small></span>
        <button type="button" onClick={bg.prev} aria-label="Morceau précédent"><Ic d={P.prev} /></button>
        <button type="button" className="bg-main" onClick={bg.toggle} aria-label={b.playing ? 'Pause' : 'Lecture'} data-testid="bg-toggle">{b.loading ? <span className="bg-spin" aria-hidden="true" /> : <Ic d={b.playing ? P.pause : P.play} s={22} />}</button>
        <button type="button" onClick={bg.next} aria-label="Morceau suivant" data-testid="bg-next"><Ic d={P.next} /></button>
      </div>
      <div className="bg-bar"><small>{mmss(b.at)}</small><input type="range" min="0" max={Math.max(1, Math.round(len))} value={Math.min(Math.round(b.at), Math.round(len))} onChange={e => bg.seek(Number(e.target.value))} aria-label="Avancer dans le morceau" /><small>{mmss(len)}</small></div>
      <p className="bg-credit"><a href={t.url} target="_blank" rel="noopener noreferrer" data-noi18n>{t.copy || `© ${t.artist}`} · Audius</a> <a href="https://audius.org/open-music-license.pdf" target="_blank" rel="noopener noreferrer" data-noi18n>Open Music License</a><button type="button" onClick={bg.stop}>Arrêter</button></p>
    </div>
  );
}

const GENRES = [['top', '🔥', 'Populaire'], ['chill', '🌙', 'Chill'], ['love', '💞', 'Love'], ['party', '🎉', 'Soirée'], ['rap', '🎤', 'Rap'], ['pop', '✨', 'Pop'], ['latin', '💃', 'Latino']];
/** « Écran éteint »: free songs of independent artists, that go on when you leave the app. */
function FreeMusic({ toast }) {
  const b = bg.useBg();
  const [q, setQ] = useState('');
  const [g, setG] = useState('top'); // '' while showing a search
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  async function load(query, genre) {
    setBusy(true);
    try { setList((await api('GET', query ? `/music/free?q=${encodeURIComponent(query)}` : `/music/free?g=${genre}`)).results); setG(query ? '' : genre); }
    catch (e) { setList(l => l || []); toast?.(e.message, '', 'bad'); }
    setBusy(false);
  }
  useEffect(() => { load('', 'top'); }, []); // eslint-disable-line
  const cur = b.list[b.i]?.id;
  return (
    <div data-testid="free-music">
      <p className="muted small bg-intro">Cette musique continue quand tu sors de l'appli ou que tu éteins l'écran. Ce sont des artistes indépendants, en entier et sans pub.</p>
      <form className="pl-row" onSubmit={e => { e.preventDefault(); if (q.trim().length > 1) load(q.trim()); }}>
        <input className="in" type="search" enterKeyHint="search" placeholder="Un style, une ambiance, un artiste…" value={q} onChange={e => setQ(e.target.value)} aria-label="Chercher une musique libre" data-testid="free-q" />
        <button className="btn sm" type="submit" disabled={busy || q.trim().length < 2} data-testid="free-go">Chercher</button>
      </form>
      <div className="mu-moods" role="group" aria-label="Envies">
        {GENRES.map(([k, e, t]) => <button key={k} type="button" aria-pressed={g === k} onClick={() => { setQ(''); load('', k); }}><span aria-hidden="true">{e}</span>{t}</button>)}
      </div>
      <ul className="mu-res sq" aria-label="Résultats" aria-busy={busy} data-testid="free-results">
        {!list ? <li className="muted small">Je cherche…</li> : list.length ? list.map((t, i) => (
          <li key={t.id}><button type="button" aria-current={cur === t.id || undefined} onClick={() => (cur === t.id ? bg.toggle() : bg.play(list, i))}>
            {t.cover ? <img src={t.cover} alt="" loading="lazy" width="54" height="54" /> : <span className="bg-nocover" aria-hidden="true">🎵</span>}
            <span data-noi18n><b>{t.title}</b><small>{t.artist}</small></span>
            <i className="mu-play" aria-hidden="true"><Ic d={cur === t.id && b.playing ? P.pause : P.play} s={14} /></i>
          </button></li>
        )) : <li className="muted small">Rien trouvé : essaie avec d'autres mots.</li>}
      </ul>
    </div>
  );
}

export function PlaylistCard({ duo, conv, toast = gToast, onNow }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null); // { available, results, q }
  const [busy, setBusy] = useState(false);
  const [now, setNow0] = useState(null); // { music, title }
  const setNow = v => { if (v) bg.pause(); setNow0(v); onNow?.(v); }; // one music at a time
  const [side, setSide] = useState('all'); // 'all' = every song (YouTube), 'free' = goes on with the phone locked
  const free = bg.useBgNow();
  useEffect(() => { if (free) { setNow0(null); onNow?.(null); } }, [free]); // eslint-disable-line
  const link = musicOf(q);
  const dict = useDictation(t => { setQ(t); search(t); }, { onInterim: t => setQ(t) });
  const open = (url) => { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); };
  async function search(text, more = false) {
    const t = String(text || '').trim();
    if (t.length < 2 || busy) return;
    const m = musicOf(t);
    if (m) { setNow({ music: m, title: m.name }); setRes(null); return; }
    setBusy(true);
    try {
      const d = await api('GET', `/music/search?q=${encodeURIComponent(t)}${more ? '&more=1' : ''}`);
      if (d.limit) toast?.('Voilà tout ce que j\'ai pour aujourd\'hui', 'La recherche large revient demain');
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
      <BgPlayer />
      <div className="mu-sides" role="tablist" aria-label="Musique">
        <button type="button" role="tab" aria-selected={side === 'all'} onClick={() => setSide('all')}>Tous les titres</button>
        <button type="button" role="tab" aria-selected={side === 'free'} onClick={() => setSide('free')} data-testid="side-free">🔒 Écran éteint</button>
      </div>
      {side === 'free' && <FreeMusic toast={toast} />}
      <div hidden={side !== 'all'}>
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
          {now.music.service === 'youtube' && (
            <div className="mu-go" data-testid="music-continue">
              <small>YouTube s'arrête quand tu sors de Balisou. Pour garder ce titre écran éteint, ouvre-le dans ton appli de musique :</small>
              <div className="pl-row2">
                <button className="btn ghost sm" onClick={() => open(`https://open.spotify.com/search/${encodeURIComponent(plain(now.title))}`)}>{LOGO.spotify}<span data-noi18n>Spotify</span></button>
                <button className="btn ghost sm" onClick={() => open(`https://music.apple.com/search?term=${encodeURIComponent(plain(now.title))}`)}>{LOGO.apple}<span data-noi18n>Apple Music</span></button>
                <button className="btn ghost sm" onClick={() => open(`https://music.youtube.com/watch?v=${now.music.embed.split('/').pop()}`)}>{LOGO.youtube}<span data-noi18n>YouTube Music</span></button>
              </div>
            </div>
          )}
        </div>
      )}
      {res?.available && (
        <ul className="mu-res" aria-label="Résultats" data-testid="music-results">
          {res.results.length ? res.results.map(r => (
            <li key={r.id}><button type="button" onClick={() => { setNow({ music: musicOf(r.url), title: r.title, by: r.channel }); window.scrollBy?.({ top: 0 }); }}>
              <img src={r.thumb} alt="" loading="lazy" width="96" height="54" />
              <span data-noi18n><b>{r.title}</b><small>{r.channel}</small></span>
              <i className="mu-play" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24"><path d="M7 5v14l12-7z" fill="currentColor" /></svg></i>
            </button></li>
          )) : <li className="muted small">Rien trouvé : essaie avec d'autres mots.</li>}
        </ul>
      )}
      {res?.available && res.more && <button type="button" className="btn ghost sm mu-more" disabled={busy} onClick={() => search(res.q, true)} data-testid="music-more">Pas le bon ? Chercher plus large</button>}
      {res?.available && !res.more && <button type="button" className="btn ghost sm mu-more" onClick={() => open(`https://www.youtube.com/results?search_query=${encodeURIComponent(res.q)}`)} data-testid="music-yt">{LOGO.youtube}Pas dans la liste ? Chercher sur YouTube</button>}
      {res && !res.available && (
        <div className="mu-out" data-testid="music-out">
          <p className="muted small">{`YouTube s'est ouvert avec « ${res.q} ». Pour l'écouter ici, appuie sur « Partager » › « Copier le lien » dans YouTube, puis colle-le ci-dessus.`}</p>
          <div className="pl-row2">
            <button className="btn ghost sm" onClick={() => open(`https://www.youtube.com/results?search_query=${encodeURIComponent(res.q)}`)}>{LOGO.youtube}YouTube</button>
            <button className="btn ghost sm" onClick={() => open(`https://music.youtube.com/search?q=${encodeURIComponent(res.q)}`)}>{LOGO.youtube}YouTube Music</button>
          </div>
        </div>
      )}
      </div>
    </section>
  );
}
