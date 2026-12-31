/* The music that goes on when you leave the app or lock the phone.
   One real <audio> for the whole app (YouTube's player cannot do this, and forbids it), with the phone's own
   lock-screen controls: title, cover, previous, pause, next. */
import { useSyncExternalStore } from 'react';

let st = { list: [], i: -1, playing: false, loading: false, at: 0, len: 0 };
const subs = new Set();
const set = p => { st = { ...st, ...p }; subs.forEach(f => f()); };
export const useBg = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => st);

/** the song being heard, or null (does not change every second, unlike useBg) */
export const useBgNow = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => (st.playing ? st.list[st.i] || null : null));

let el = null, bad = 0, wanted = false;
const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : null;
// iPhone: « this is music » (plays with the silent switch on, and in the background); back to normal when it stops, for the microphone
const session = type => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* older iPhone */ } };
const position = () => { try { if (ms?.setPositionState && el.duration > 0 && Number.isFinite(el.duration)) ms.setPositionState({ duration: el.duration, position: Math.min(el.currentTime, el.duration), playbackRate: 1 }); } catch { /* not known yet */ } };

function audio() {
  if (el) return el;
  el = new Audio();
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  let last = -1;
  el.addEventListener('playing', () => { bad = 0; set({ playing: true, loading: false }); if (ms) ms.playbackState = 'playing'; position(); });
  el.addEventListener('pause', () => { if (el.ended) return; set({ playing: false, loading: false }); if (ms) ms.playbackState = 'paused'; });
  el.addEventListener('waiting', () => set({ loading: true }));
  el.addEventListener('durationchange', () => { set({ len: Number.isFinite(el.duration) ? el.duration : 0 }); position(); });
  el.addEventListener('timeupdate', () => { const s = Math.floor(el.currentTime); if (s !== last) { last = s; set({ at: el.currentTime }); } });
  el.addEventListener('ended', () => next());
  // a song that does not come: the next one, but not for ever (no internet)
  el.addEventListener('error', () => {
    if (!wanted || !el.getAttribute('src')) return;
    if (++bad < 4 && st.list.length > 1) next();
    else { bad = 0; wanted = false; session('auto'); set({ playing: false, loading: false }); window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t: 'La musique ne se charge pas', b: 'Vérifie ta connexion et réessaie', k: 'bad' } })); }
  });
  if (ms) {
    const on = (k, f) => { try { ms.setActionHandler(k, f); } catch { /* not on this phone */ } };
    on('play', () => resume()); on('pause', () => pause());
    on('previoustrack', () => prev()); on('nexttrack', () => next());
    on('seekto', d => { if (d.seekTime != null) seek(d.seekTime); });
  }
  return el;
}

function start(i) {
  const t = st.list[i];
  if (!t) return;
  const a = audio();
  wanted = true;
  session('playback');
  // the next song starts in the same breath: with the phone locked, the system would cut a pause
  a.src = t.stream;
  set({ i, at: 0, len: t.seconds || 0, loading: true });
  a.play().catch(e => { if (e?.name === 'NotAllowedError') { wanted = false; set({ playing: false, loading: false }); } });
  if (ms && window.MediaMetadata) ms.metadata = new window.MediaMetadata({ title: t.title, artist: t.artist, album: 'Balisou', artwork: t.cover ? [{ src: t.cover, sizes: '480x480', type: 'image/jpeg' }] : [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }] });
}
export function play(list, i = 0) { bad = 0; st = { ...st, list }; start(i); }
export function next() { if (st.list.length) start((st.i + 1) % st.list.length); }
export function prev() { if (!st.list.length) return; if (el?.currentTime > 4) { seek(0); return; } start((st.i - 1 + st.list.length) % st.list.length); }
export function resume() { if (!el || st.i < 0) return; wanted = true; session('playback'); el.play().catch(() => start(st.i)); }
export function pause() { wanted = false; if (el && !el.paused) el.pause(); session('auto'); }
export function toggle() { if (st.playing || st.loading) pause(); else resume(); }
export function seek(s) { if (!el) return; try { el.currentTime = s; } catch { /* not loaded yet */ } set({ at: s }); position(); }
export function stop() {
  pause();
  if (el) { el.removeAttribute('src'); el.load(); }
  if (ms) { ms.metadata = null; ms.playbackState = 'none'; }
  set({ list: [], i: -1, playing: false, loading: false, at: 0, len: 0 });
}

if (typeof window !== 'undefined') {
  // a call, a voice message being recorded, the dictation: the music leaves the place
  window.addEventListener('dm-mic', pause);
  window.addEventListener('dm-call-start', pause);
  window.addEventListener('dm-call', e => { if (e.detail?.kind === 'call_ring') pause(); });
  // a voice message or a video with sound starts in the app
  document.addEventListener('play', e => { if (e.target !== el && !e.target.muted) pause(); }, true);
}
