import { on as shows } from '../../shared/features.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MusicPlayer } from './Music.jsx';
import { musicOf } from '../../shared/music.js';
import { GameCard, FunPicker, playEffect } from './Games.jsx';
import { LiveCard, LivePicker, PinnedBar, TypingDots, useTypers, useTypingSignal, herePos, rememberLive, forgetLive, LooveDays, StreakBadge } from './ChatExtras.jsx';
import { useSwipeClose } from './gestures.js';
import { api, seenLabel, compressImage, loadImage, outbox, flushOutbox } from './lib.js';
import { WallPicker, useWallStyle, wallFor } from './Wall.jsx';
import { useDictation, MicButton, Avatar, Lightbox } from './ui.jsx';
import { STICKERS, stickerOf } from '../../shared/stickers.js';
import { TIERS, tierIndex } from '../../shared/loyalty.js';
import { ReportForm } from './Report.jsx';
import { covered, cover } from './filter.js';

const REACTS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];
/** A poll: tap an answer to vote (or change); bars fill live, with who voted what. */
function Poll({ m, me, names, onVote }) {
  const votes = m.poll.votes || {}, n = Object.keys(votes).length, mine = votes[me.id];
  return (
    <div className="poll" data-testid="poll">
      <b className="poll-q">🗳️ {m.poll.q}</b>
      {m.poll.options.map((o, i) => {
        const who = Object.entries(votes).filter(([, c]) => c === i).map(([u]) => u), pct = n ? Math.round((who.length / n) * 100) : 0;
        return (
          <button key={i} className={`poll-o${mine === i ? ' mine' : ''}`} onClick={() => onVote(m, i)} aria-pressed={mine === i} aria-label={`${o} : ${who.length} vote${who.length > 1 ? 's' : ''}`}>
            <i style={{ width: `${pct}%` }} aria-hidden="true" />
            <span>{o}</span><small>{who.length ? who.map(names).join(', ') : ''}{n ? ` · ${pct} %` : ''}</small>
          </button>
        );
      })}
      <small className="poll-n">{n ? `${n} vote${n > 1 ? 's' : ''}` : 'Touche une réponse pour voter'}</small>
    </div>
  );
}

/** « Vue unique »: the sender sees whether it was opened; the other opens it once, then it's gone. */
function OnceBubble({ m, mine, onOpen }) {
  const what = m.media?.kind === 'photo' ? 'Photo' : 'Message';
  if (mine) return <span className="once-b" data-testid="once-mine">👀 {what} à vue unique · {m.openedAt ? `ouvert à ${new Date(m.openedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'pas encore ouvert'}</span>;
  if (m.openedAt) return <span className="once-b gone">👀 {what} vu · disparu</span>;
  return <button className="once-b open" data-testid="once-open" onClick={() => onOpen(m)}>👀 {what} à vue unique · toucher pour voir</button>;
}

// the searched words, highlighted
function hl(text, q) {
  const norm = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const i = norm(text).indexOf(norm(q));
  if (i < 0) return text.length > 90 ? `${text.slice(0, 89)}…` : text;
  const from = Math.max(0, i - 30);
  return <>{from > 0 && '…'}{text.slice(from, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length, i + q.length + 60)}{i + q.length + 60 < text.length && '…'}</>;
}
const fmtSecs = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

// a Balisou sticker: big animated emoji + its line
function Sticker({ id }) {
  const st = stickerOf(id);
  if (!st) return null;
  return <span className={`sticker a-${st.a}`} data-testid="sticker"><i aria-hidden="true">{st.e}</i><b>{st.t}</b></span>;
}
// the quote on top of an answer: tap it to go to the message it answers
/** Slides a scroll box so the message sits in the middle: quick ease-in-out, a long way starts closer to stay fast. */
export function glideTo(el, id) {
  const t = document.getElementById(`m-${id}`);
  if (!el || !t) return;
  const lr = el.getBoundingClientRect(), r = t.getBoundingClientRect();
  const to = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, el.scrollTop + (r.top - lr.top) - (el.clientHeight - r.height) / 2));
  if (el._glide) cancelAnimationFrame(el._glide);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.scrollTop = to; return; }
  const far = el.clientHeight * 3;
  if (Math.abs(to - el.scrollTop) > far) el.scrollTop = to + Math.sign(el.scrollTop - to) * far;
  const from = el.scrollTop, d = to - from;
  if (Math.abs(d) < 2) return;
  const dur = Math.min(620, 260 + Math.abs(d) * 0.16), t0 = performance.now();
  el.dataset.gliding = '1';
  const step = now => {
    const p = Math.min(1, (now - t0) / dur), e = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
    el.scrollTop = from + d * e;
    if (p < 1) el._glide = requestAnimationFrame(step); else { el._glide = null; delete el.dataset.gliding; }
  };
  el._glide = requestAnimationFrame(step);
}

function Quote({ r, name, onGo }) {
  return (
    <button type="button" className={`b-quote${/^(📸|🎬) Story/.test(r.snip || '') ? ' from-story' : ''}`} onClick={e => { e.stopPropagation(); if (!/^(📸|🎬) Story/.test(r.snip || '')) onGo?.(r); }} data-testid="quote">
      <b>{name}</b><span>{r.snip || '…'}</span>
    </button>
  );
}
// stickers, and GIFs when the server has a GIPHY key
function StickerPanel({ onSticker, onGif, onClose, tier = 'bronze' }) {
  const [tab, setTab] = useState('st');
  const [gifs, setGifs] = useState(null);
  const [q, setQ] = useState('');
  const [on, setOn] = useState(false);
  useEffect(() => { api('GET', '/gifs').then(d => { setOn(!!d.on); setGifs(d.gifs); }).catch(() => setOn(false)); }, []);
  useEffect(() => {
    if (tab !== 'gif' || !on) return undefined;
    const t = setTimeout(() => api('GET', `/gifs?q=${encodeURIComponent(q)}`).then(d => setGifs(d.gifs)).catch(() => setGifs([])), 350);
    return () => clearTimeout(t);
  }, [q, tab, on]);
  return (
    <div className="stk-panel" role="dialog" aria-label="Stickers et GIF" data-testid="stickers">
      <div className="stk-tabs">
        <button type="button" className={tab === 'st' ? 'on' : ''} onClick={() => setTab('st')}>Stickers</button>
        {on && <button type="button" className={tab === 'gif' ? 'on' : ''} onClick={() => setTab('gif')}>GIF</button>}
        <button type="button" className="stk-x" onClick={onClose} aria-label="Fermer les stickers">✕</button>
      </div>
      {tab === 'st' ? (
        <div className="stk-grid">{STICKERS.map(st => {
          const owned = window.__looveWho?.owned || [];
          const rareLocked = st.rare && !owned.includes(`sticker-${st.id}`);
          const locked = rareLocked || (shows('fidelite') && st.tier && tierIndex(tier) < tierIndex(st.tier));
          const why = rareLocked ? (shows('roue') ? 'Roue' : 'Boutique') : st.tier ? TIERS[tierIndex(st.tier)].name : '';
          return <button key={st.id} type="button" className={`${locked ? 'locked' : ''}${st.rare ? ' rare' : ''}`} disabled={locked} onClick={() => onSticker(st.id)} aria-label={locked ? (rareLocked ? shows('roue') ? `Sticker rare ${st.t}, à gagner à la roue du jour` : `Sticker rare ${st.t}, dans la boutique` : `Sticker ${st.t}, débloqué au palier ${why}`) : `Sticker ${st.t}`}><Sticker id={st.id} />{locked && <span className="stk-lock">🔒 {why}</span>}</button>;
        })}</div>
      ) : (
        <>
          <input className="in sm" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher un GIF" aria-label="Chercher un GIF" />
          <div className="gif-grid">{(gifs || []).map(g => <button key={g.id} type="button" onClick={() => onGif(g)}><img src={g.url} alt="GIF" loading="lazy" width={g.w} height={g.h} /></button>)}</div>
          <p className="gif-by">GIF par GIPHY</p>
        </>
      )}
    </div>
  );
}
// quick choices for a programmed message: in an hour, tonight 20:00 (or tomorrow if past), tomorrow 9:00
const schedPresets = () => {
  const now = new Date(), h1 = new Date(now.getTime() + 3600e3); h1.setSeconds(0, 0);
  const night = new Date(now); night.setHours(20, 0, 0, 0);
  const morn = new Date(now); morn.setDate(morn.getDate() + 1); morn.setHours(9, 0, 0, 0);
  const l = [{ label: 'Dans 1 h', at: toLocal(h1) }];
  if (night - now > 30 * 60e3) l.push({ label: 'Ce soir 20 h', at: toLocal(night) });
  l.push({ label: 'Demain 9 h', at: toLocal(morn) });
  return l;
};
const toLocal = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 16); };
const hhmm = iso => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function dayLabel(iso, now = new Date()) {
  const d = new Date(iso), a = new Date(d.getFullYear(), d.getMonth(), d.getDate()), b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const n = Math.round((b - a) / 86400_000);
  if (n === 0) return 'Aujourd\'hui';
  if (n === 1) return 'Hier';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

/** One conversation (couple, a friend, a circle). Live: new messages arrive through the app's live connection. */
const TTL_CHOICES = [0, 24, 168, 720];
const ttlLabel = h => (!h ? 'Jamais' : h === 24 ? '24 heures' : h === 168 ? '7 jours' : '30 jours');
const ttlShort = h => (h === 24 ? '24h' : h === 168 ? '7j' : '30j');

export default function Chat({ open, onClose, me, conv, onRead, toast = () => {}, reload, walls, since = null }) {
  // conv: { id, kind, title, emoji, person (for couple / friend), names: { id: name } }
  const partner = conv?.person || { name: conv?.title || '' };
  const [msgs, setMsgs] = useState(null);
  const [more, setMore] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [, tick] = useState(0);
  const list = useRef(null);
  const input = useRef(null);
  const stick = useRef(true); // follow the newest message unless reading older ones
  const keep = useRef(null); // keep the view still when older messages are added above
  const dict = useDictation(t => setText(x => (x ? `${x} ${t}` : t)));
  const [actFor, setActFor] = useState(null); // the message whose reactions are open (tap, or a long press on a photo)
  const lp = useRef(null), pressed = useRef(false);
  const [uncovered, setUncovered] = useState(() => new Set()); // shocking messages shown anyway
  const [report, setReport] = useState(null); // { p, messageId }
  const [view, setView] = useState(null); // a photo, full screen
  const photoIn = useRef(null);
  const [wallOpen, setWallOpen] = useState(false);
  const [preview, setPreview] = useState(null); // the wallpaper being chosen, shown live
  const wallStyle = useWallStyle(preview || wallFor(walls, conv?.id));
  const [tray, setTray] = useState(false);
  const [pinned, setPinned] = useState([]); // messages pinned at the top
  const [livePick, setLivePick] = useState(false);
  const [fun, setFun] = useState(null); // 'game' | 'effect' while choosing
  const [burst, setBurst] = useState(null); // the big ❤️ of a double tap: { id, k }
  const lastTap = useRef({}), tapTimer = useRef(0);
  const typing = useTypingSignal(conv?.id);
  const typers = useTypers(conv?.id, me.id);
  const [ttl, setTtl] = useState(0); // disappearing messages, in hours (0 = kept)
  const [replyTo, setReplyTo] = useState(null); // { id, from, snip }
  const [stk, setStk] = useState(false); // stickers / GIF panel
  const [sched, setSched] = useState([]); // my messages sent later, in this conversation
  const [schedEdit, setSchedEdit] = useState(null); // { at } while choosing the time
  const [schedOpen, setSchedOpen] = useState(false);
  const swipeMsg = useRef(null);
  const [ttlOpen, setTtlOpen] = useState(false);
  const [once, setOnce] = useState(false); // the next message / photo is seen only once
  const [pollEdit, setPollEdit] = useState(null); // { q, options }
  const [onceView, setOnceView] = useState(null); // { id, body, url }
  const [find, setFind] = useState(null); // search: null = closed, else { q, res, busy }
  const [mark, setMark] = useState(null); // the message found, highlighted
  const [jumped, setJumped] = useState(false); // showing an older stretch of the conversation
  const queued = c => outbox.list(c).map(o => ({ id: `q-${o.cid}`, cid: o.cid, from: me.id, body: o.body, at: o.at, queued: true }));
  const rec = useRecorder((media, preview, problem) => (problem ? setErr(problem) : sendMedia(media, preview)));

  const markRead = () => api('POST', '/messages/read', { conv: conv.id }).then(() => onRead?.(conv.id)).catch(() => {});

  // open: load the last messages, everything is read
  useEffect(() => {
    window.__looveChatOpen = open ? conv?.id : null;
    if (!open || !conv) return undefined;
    let live = true;
    stick.current = true;
    setMsgs(null); setErr(''); setText('');
    setFind(null); setMark(null); setJumped(false);
    setTtl(0); setTtlOpen(false); setPinned([]); setLivePick(false); setFun(null); setReplyTo(null); setStk(false); setSchedEdit(null); setSchedOpen(false); setSched([]);
    api('GET', `/messages/scheduled?conv=${encodeURIComponent(conv.id)}`).then(d => live && setSched(d.scheduled)).catch(() => {});
    api('GET', `/messages?conv=${encodeURIComponent(conv.id)}`).then(d => { if (live) { const fx = d.messages.filter(x => x.effect && x.from !== me.id && !x.readAt).pop(); if (fx && shows('effets')) setTimeout(() => playEffect(fx.effect, fx.id), 350); setMsgs([...d.messages, ...queued(conv.id)]); setMore(d.more); setTtl(d.ttl || 0); setPinned(d.pinned || []); flushOutbox(); } })
      .catch(e => { if (!live) return; const q = queued(conv.id); if (e.status === 0 && q.length) setMsgs(q); else if (e.status === 0) setMsgs([]); setErr(e.status === 0 ? 'Hors connexion : tes messages partiront dès que le réseau revient' : e.message); });
    markRead();
    const k = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    const t = setInterval(() => tick(x => x + 1), 30_000);
    return () => { live = false; window.__looveChatOpen = null; window.removeEventListener('keydown', k); clearInterval(t); };
  }, [open, conv?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // live: a new message (mine from another phone, or theirs), and "vu"
  useEffect(() => {
    const add = e => {
      const m = e.detail;
      if (m.conv && m.conv !== conv?.id) return;
      setMsgs(l => (l && !l.some(x => x.id === m.id) ? [...l.filter(x => !(x.pending && x.from === m.from && x.body === m.body)), m] : l));
      if (open && m.from !== me.id) markRead();
      if (open && m.effect && shows('effets') && m.from !== me.id) playEffect(m.effect, m.id);
    };
    const re = e => { if (e.detail?.conv === conv?.id) setMsgs(l => l && l.map(x => (x.id === e.detail.id ? { ...x, reactions: e.detail.reactions } : x))); };
    window.addEventListener('dm-msg-react', re);
    const pv = e => { if (e.detail?.conv === conv?.id) setMsgs(l => l && l.map(x => (x.id === e.detail.id && x.poll ? { ...x, poll: { ...x.poll, votes: e.detail.votes } } : x))); };
    const op = e => { if (e.detail?.conv === conv?.id) setMsgs(l => l && l.map(x => (x.id === e.detail.id ? { ...x, openedAt: e.detail.at } : x))); };
    window.addEventListener('dm-msg-poll', pv); window.addEventListener('dm-msg-opened', op);
    const gm = e => { if (e.detail?.conv === conv?.id && e.detail.message) setMsgs(l => l && l.map(x => (x.id === e.detail.id ? { ...x, game: e.detail.message.game } : x))); };
    window.addEventListener('dm-msg-game', gm);
    const tl = e => { if (e.detail?.conv === conv?.id) setTtl(e.detail.hours || 0); };
    window.addEventListener('dm-msg-ttl', tl);
    const sent = e => {
      const { cid, message, failed } = e.detail || {};
      setMsgs(l => l && (failed ? l.map(x => (x.cid === cid ? { ...x, queued: false, failed: true } : x))
        : l.some(x => x.id === message.id) ? l.filter(x => x.cid !== cid) : l.map(x => (x.cid === cid ? message : x))));
      if (!failed) setErr(x => (x.startsWith('Hors connexion') ? '' : x));
    };
    window.addEventListener('dm-outbox-sent', sent);
    const read = e => (e.detail?.conv && e.detail.conv !== conv?.id ? null : setMsgs(l => l && l.map(x => (x.from === me.id && !x.readAt ? { ...x, readAt: e.detail?.at || new Date().toISOString() } : x))));
    window.addEventListener('dm-msg', add);
    window.addEventListener('dm-msg-read', read);
    return () => { window.removeEventListener('dm-msg', add); window.removeEventListener('dm-msg-read', read); window.removeEventListener('dm-msg-react', re); window.removeEventListener('dm-msg-game', gm); window.removeEventListener('dm-outbox-sent', sent); window.removeEventListener('dm-msg-poll', pv); window.removeEventListener('dm-msg-opened', op); window.removeEventListener('dm-msg-ttl', tl); };
  }, [open, me.id, conv?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // iPhone: keep the box above the keyboard (the screen does not shrink by itself in an installed app)
  const box = useRef(null);
  useSwipeClose(box, onClose, { axis: 'x', enabled: !!open && !!conv });
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !vv) return undefined;
    const fit = () => {
      const el = box.current;
      if (!el) return;
      const kb = window.innerHeight - vv.height > 120; // the keyboard is up
      el.classList.toggle('kb', kb);
      if (kb) { el.style.height = `${vv.height}px`; el.style.top = `${vv.offsetTop}px`; el.style.bottom = 'auto'; }
      else { el.style.height = ''; el.style.top = ''; el.style.bottom = ''; } // full screen, down to the very bottom edge
      if (stick.current && list.current) list.current.scrollTop = list.current.scrollHeight;
    };
    fit();
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, [open]);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !msgs) return;
    if (keep.current != null) { el.scrollTop = el.scrollHeight - keep.current; keep.current = null; } else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs]);

  async function send(body) {
    const b = (body ?? text).trim();
    if (!b) return;
    typing.stop();
    const cid = outbox.newId();
    const tmp = { id: `tmp-${cid}`, cid, from: me.id, body: b, at: new Date().toISOString(), pending: true, ...(replyTo ? { reply: replyTo } : {}) };
    stick.current = true;
    if (jumped) backToLatest();
    setMsgs(l => [...(l || []), tmp]);
    if (body == null) setText('');
    setErr('');
    if (navigator.onLine === false && !once) { outbox.add({ cid, conv: conv.id, body: b, at: tmp.at }); setMsgs(l => l.map(x => (x.id === tmp.id ? { ...x, pending: false, queued: true } : x))); input.current?.focus(); return; }
    try {
      const rt = replyTo; setReplyTo(null);
      const m = await api('POST', '/messages', { conv: conv.id, body: b, cid, ...(once ? { once: true } : {}), ...(rt ? { replyTo: rt.id } : {}) });
      if (once) { setOnce(false); setMsgs(l => l.map(x => (x.id === m.id ? { ...m, once: true } : x))); }
      setMsgs(l => (l.some(x => x.id === m.id) ? l.filter(x => x.id !== tmp.id) : l.map(x => (x.id === tmp.id ? m : x))));
    } catch (e) {
      if (e.status === 0) { // no network: it waits on the phone and leaves by itself
        outbox.add({ cid, conv: conv.id, body: b, at: tmp.at });
        setMsgs(l => l.map(x => (x.id === tmp.id ? { ...x, pending: false, queued: true } : x)));
      } else {
        setMsgs(l => l.map(x => (x.id === tmp.id ? { ...x, pending: false, failed: true } : x)));
        setErr(e.message);
      }
    }
    input.current?.focus();
  }
  async function sendMedia(media, preview) {
    const { transcript, ...mediaOnly } = media; media = mediaOnly;
    const tmp = { id: `tmp-${Date.now()}`, from: me.id, body: '', at: new Date().toISOString(), pending: true, ...(transcript ? { transcript } : {}), media: { kind: media.kind, secs: media.secs || null, local: preview || media.data } };
    stick.current = true;
    setMsgs(l => [...(l || []), tmp]);
    setErr('');
    try {
      const m = await api('POST', '/messages', { conv: conv.id, media, ...(transcript && !once ? { transcript } : {}), ...(once ? { once: true } : {}) });
      if (once) setOnce(false);
      setMsgs(l => (l.some(x => x.id === m.id) ? l.filter(x => x.id !== tmp.id) : l.map(x => (x.id === tmp.id ? m : x))));
    } catch (e) {
      setMsgs(l => l.filter(x => x.id !== tmp.id));
      setErr(e.message);
    }
  }
  async function pickPhoto(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { const data = await compressImage(f, 1600, 1_100_000); sendMedia({ kind: 'photo', data }); } catch { setErr('Photo illisible'); }
  }
  async function react(m, emoji) {
    setActFor(null);
    const next = m.reactions?.[me.id] === emoji ? null : emoji;
    setMsgs(l => l.map(x => (x.id === m.id ? { ...x, reactions: { ...(x.reactions || {}), [me.id]: next || undefined } } : x)));
    try { const r = await api('POST', `/messages/${m.id}/react`, { emoji: next }); setMsgs(l => l.map(x => (x.id === m.id ? { ...x, reactions: r.reactions } : x))); } catch (e) { setErr(e.message); }
  }
  // two quick taps on a message: ❤️ (never takes it away), with a big heart over the bubble
  function tapMsg(m) {
    const now = Date.now(), lt = lastTap.current;
    clearTimeout(tapTimer.current);
    if (lt.id === m.id && now - lt.t < 320) {
      lastTap.current = {}; setActFor(null);
      setBurst({ id: m.id, k: now }); navigator.vibrate?.(10);
      if (m.reactions?.[me.id] !== '❤️') react(m, '❤️');
      return;
    }
    lastTap.current = { id: m.id, t: now };
    tapTimer.current = setTimeout(() => setActFor(a => (a === m.id ? null : m.id)), 240);
  }
  async function pin(m) {
    setActFor(null);
    const on = !m.pinned;
    try {
      const u = await api('POST', `/messages/${m.id}/pin`, { on });
      setMsgs(l => l.map(x => (x.id === m.id ? { ...x, pinned: u.pinned } : x)));
      setPinned(p => (on ? [{ ...m, pinned: u.pinned }, ...p.filter(x => x.id !== m.id)].slice(0, 3) : p.filter(x => x.id !== m.id)));
    } catch (e) { setErr(e.message); }
  }
  async function shareLive(minutes) {
    setLivePick(false); setErr('');
    const pos = await herePos();
    if (!pos) { setErr('Position introuvable : autorise la localisation pour Balisou'); return; }
    try {
      const m = await api('POST', '/messages', { conv: conv.id, live: { minutes, ...pos } });
      rememberLive(m.id, m.live.until);
      stick.current = true;
      setMsgs(l => (l.some(x => x.id === m.id) ? l : [...(l || []), m]));
    } catch (e) { setErr(e.message); }
  }
  async function stopLive(m) {
    forgetLive(m.id);
    setMsgs(l => l.map(x => (x.id === m.id ? { ...x, live: { ...x.live, until: new Date().toISOString() } } : x)));
    api('POST', `/messages/${m.id}/live`, { stop: true }).catch(e => setErr(e.message));
  }
  async function older() {
    if (!msgs?.length) return;
    const el = list.current;
    const d = await api('GET', `/messages?conv=${encodeURIComponent(conv.id)}&before=${encodeURIComponent(msgs.find(m => !m.pending)?.at || msgs[0].at)}`).catch(() => null);
    if (!d) return;
    keep.current = el.scrollHeight - el.scrollTop;
    setMsgs(l => [...d.messages.filter(m => !l.some(x => x.id === m.id)), ...l]);
    setMore(d.more);
  }

  async function vote(m, choice) {
    setMsgs(l => l.map(x => (x.id === m.id ? { ...x, poll: { ...x.poll, votes: { ...x.poll.votes, [me.id]: choice } } } : x)));
    try { const r = await api('POST', `/messages/${m.id}/vote`, { choice }); setMsgs(l => l.map(x => (x.id === m.id ? { ...x, poll: { ...x.poll, votes: r.votes } } : x))); }
    catch (e) { setErr(e.message); }
  }
  async function sendPoll() {
    const p = { q: pollEdit.q.trim(), options: pollEdit.options.map(o => o.trim()).filter(Boolean) };
    setPollEdit(null); stick.current = true;
    try { const m = await api('POST', '/messages', { conv: conv.id, poll: p }); setMsgs(l => (l.some(x => x.id === m.id) ? l : [...(l || []), m])); }
    catch (e) { setErr(e.message); }
  }
  async function openOnce(m) {
    try {
      const r = await api('POST', `/messages/${m.id}/open`);
      const url = r.media?.kind === 'photo' ? await loadImage(r.media.id) : null;
      setOnceView({ id: m.id, body: r.body, url });
      setMsgs(l => l.map(x => (x.id === m.id ? { ...x, openedAt: new Date().toISOString() } : x)));
    } catch (e) { setErr(e.message); setMsgs(l => l.map(x => (x.id === m.id ? { ...x, openedAt: x.openedAt || new Date().toISOString() } : x))); }
  }
  useEffect(() => { // a screenshot while a « vue unique » is open: the sender is told
    if (!onceView) return undefined;
    const shot = () => api('POST', `/messages/${onceView.id}/screenshot`).catch(() => {});
    window.addEventListener('dm-screenshot', shot);
    return () => window.removeEventListener('dm-screenshot', shot);
  }, [onceView]);
  useEffect(() => {
    if (!open || !conv) return undefined;
    const onPin = e => { if (e.detail.conv !== conv.id) return; api('GET', `/messages?conv=${encodeURIComponent(conv.id)}`).then(d => { setPinned(d.pinned || []); setMsgs(l => l && l.map(x => { const f = d.messages.find(y => y.id === x.id); return f ? { ...x, pinned: f.pinned } : x; })); }).catch(() => {}); };
    const onLive = e => { const ev = e.detail; if (ev.conv !== conv.id) return; setMsgs(l => l && l.map(x => (x.id === ev.id && x.live ? { ...x, live: ev.stop ? { ...x.live, until: new Date().toISOString() } : { ...x.live, lat: ev.lat, lng: ev.lng, at: ev.at } } : x))); };
    window.addEventListener('dm-msg-pin', onPin); window.addEventListener('dm-live-pos', onLive);
    return () => { window.removeEventListener('dm-msg-pin', onPin); window.removeEventListener('dm-live-pos', onLive); };
  }, [open, conv?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  async function backToLatest() {
    setJumped(false); setMark(null); stick.current = true;
    const d = await api('GET', `/messages?conv=${encodeURIComponent(conv.id)}`).catch(() => null);
    if (d) { setMsgs(l => [...d.messages, ...(l || []).filter(x => x.pending || x.queued)]); setMore(d.more); }
  }
  async function playGame(m, x) {
    try { const r = await api('POST', `/messages/${m.id}/play`, x); setMsgs(l => l && l.map(y => (y.id === m.id ? { ...y, game: r.game } : y))); navigator.vibrate?.(10); }
    catch (e) { toast(e.message, '', 'bad'); }
  }
  async function sendExtra(extra) {
    setStk(false); setErr('');
    const rt = replyTo; setReplyTo(null);
    stick.current = true; if (jumped) backToLatest();
    try { const m = await api('POST', '/messages', { conv: conv.id, ...extra, ...(rt ? { replyTo: rt.id } : {}) }); setMsgs(l => (l?.some(x => x.id === m.id) ? l : [...(l || []), m])); navigator.vibrate?.(10); }
    catch (e) { setErr(e.message); }
  }
  const replyOf = m => ({ id: m.id, from: m.from, snip: m.once ? '👀 Vue unique' : m.poll ? `🗳️ ${m.body}` : m.media?.kind === 'photo' && !m.body ? '📷 Photo' : m.media?.kind === 'voice' ? '🎤 Message vocal' : (m.body || '').slice(0, 90) });
  // a message's options close when touching anywhere else (another message opens its own)
  useEffect(() => {
    if (!actFor) return undefined;
    const away = e => { if (!e.target.closest?.(`#m-${CSS.escape(actFor)} .msg, #m-${CSS.escape(actFor)} .react-bar`)) setActFor(null); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [actFor]);
  const startReply = m => { setActFor(null); setReplyTo(replyOf(m)); navigator.vibrate?.(12); input.current?.focus(); };
  async function schedule() {
    const b = text.trim(), at = Date.parse(schedEdit?.at);
    if (!b) { setErr('Écris d\'abord le message à programmer'); return; }
    try {
      const s = await api('POST', '/messages/scheduled', { conv: conv.id, body: b, at: new Date(at).toISOString() });
      setSched(l => [...l, s].sort((x, y) => Date.parse(x.at) - Date.parse(y.at)));
      setText(''); setSchedEdit(null); // the « messages programmés » strip right above the box says it
    } catch (e) { setErr(e.message); }
  }
  async function unschedule(id) {
    try { await api('DELETE', `/messages/scheduled/${id}`); setSched(l => l.filter(x => x.id !== id)); } catch (e) { setErr(e.message); }
  }
  // swipe a message to the right to answer it (the edge of the screen stays for closing the chat)
  const msgTouch = m => ({
    onTouchStart: e => { const t = e.touches[0]; if (t.clientX < 30 || m.pending || m.queued) return; swipeMsg.current = { id: m.id, x: t.clientX, y: t.clientY, dx: 0, el: e.currentTarget }; },
    onTouchMove: e => {
      const s = swipeMsg.current; if (!s || s.id !== m.id) return;
      const t = e.touches[0], dx = t.clientX - s.x, dy = Math.abs(t.clientY - s.y);
      if (dy > 18 && s.dx < 8) { swipeMsg.current = null; s.el.style.transform = ''; return; }
      s.dx = Math.max(0, Math.min(80, dx));
      s.el.style.transform = `translateX(${s.dx}px)`; s.el.classList.toggle('reply-ready', s.dx > 55);
    },
    onTouchEnd: () => {
      const s = swipeMsg.current; swipeMsg.current = null; if (!s || s.id !== m.id) return;
      s.el.style.transition = 'transform .2s ease'; s.el.style.transform = ''; s.el.classList.remove('reply-ready');
      setTimeout(() => { s.el.style.transition = ''; }, 220);
      if (s.dx > 55) startReply(m);
    },
  });
  const nameOf = id => (id === me.id ? 'Toi' : conv.names?.[id] || partner.name);
  // go to a message by sliding the conversation up to it (fast), never by teleporting
  async function jumpTo(m) {
    setFind(null);
    const el = list.current;
    const flash = () => { setMark(m.id); setTimeout(() => setMark(x => (x === m.id ? null : x)), 2600); };
    if (el && document.getElementById(`m-${m.id}`)) { stick.current = false; glideTo(el, m.id); flash(); return; }
    const d = await api('GET', `/messages/around?conv=${encodeURIComponent(conv.id)}&id=${encodeURIComponent(m.id)}`).catch(e => { setErr(e.message); return null; });
    if (!d) return;
    stick.current = false; setJumped(true); setMsgs(d.messages); setMore(d.more); flash();
    requestAnimationFrame(() => { const l = list.current; if (!l) return; l.scrollTop = l.scrollHeight; glideTo(l, m.id); });
  }
  async function search(q) {
    setFind({ q, res: null, busy: q.trim().length >= 2 });
    if (q.trim().length < 2) return;
    const d = await api('GET', `/messages/search?conv=${encodeURIComponent(conv.id)}&q=${encodeURIComponent(q.trim())}`).catch(() => null);
    setFind(f => (f && f.q === q ? { q, res: d?.messages || [], busy: false } : f));
  }

  if (!open || !conv) return null;
  const group = conv.kind === 'circle';
  const lastMine = [...(msgs || [])].reverse().find(m => m.from === me.id && !m.pending && !m.queued && !m.failed);
  const pst = !group && partner.status && new Date(partner.status.until) > new Date() ? partner.status : null; // « 🍝 Au resto », for a while
  const status = group ? `${(conv.with || []).length + 1} membres` : pst ? `${pst.e} ${pst.t}` : seenLabel(partner);
  async function setLife(h) {
    const was = ttl;
    setTtl(h); setTtlOpen(false);
    try { await api('PUT', '/messages/ttl', { conv: conv.id, hours: h }); } catch (e) { setTtl(was); setErr(e.message); }
  }
  let day = '';
  return (
    <div ref={box} className={`chat${wallStyle ? ' walled' : ''}`} style={wallStyle || undefined} data-testid="chat" role="dialog" aria-modal="true" aria-label={group ? `Discussion ${conv.title}` : `Messages avec ${conv.title}`}>
      <header className="chat-h">
        <button className="chat-back" onClick={onClose} aria-label="Retour aux discussions">‹</button>
        {group ? <span className="gface" aria-hidden="true">{conv.emoji || '👥'}</span> : <Avatar user={partner} size={34} rel={conv.kind === 'couple' ? 'couple' : 'friend'} />}
        <div className="chat-who"><b>{conv.title}</b>{(status || (conv.kind === 'couple' && since) || (shows('scores') && conv.streak?.n >= 2)) && <span className="who-sub">{conv.kind === 'couple' && since && <LooveDays date={since} />}{conv.kind === 'dm' && <StreakBadge streak={conv.streak} />}{status && <small className={!group && partner.online ? 'on' : ''}>{status}</small>}</span>}</div>
        {!group && <button className="chat-callbtn" onClick={() => window.dispatchEvent(new CustomEvent('dm-call-start', { detail: { conv: conv.id, video: false, otherId: partner.id } }))} aria-label={`Appeler ${conv.title}`} data-testid="call-audio">📞</button>}
        {!group && <button className="chat-callbtn" onClick={() => window.dispatchEvent(new CustomEvent('dm-call-start', { detail: { conv: conv.id, video: true, otherId: partner.id } }))} aria-label={`Appel vidéo avec ${conv.title}`} data-testid="call-video">🎥</button>}
        <button className="chat-findbtn" onClick={() => setFind(f => (f ? null : { q: '', res: null }))} aria-pressed={!!find} aria-label="Rechercher dans la discussion">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m20 20-4.6-4.6" /></svg>
        </button>
        <button className={`chat-ttlbtn${ttl ? ' on' : ''}`} onClick={() => setTtlOpen(v => !v)} aria-expanded={ttlOpen} aria-label={`Messages éphémères : ${ttlLabel(ttl)}`} data-testid="ttl-btn">
          ⏳{ttl ? <small>{ttlShort(ttl)}</small> : null}
        </button>
        <button className="chat-wallbtn" onClick={() => setWallOpen(true)} aria-label="Fond d'écran de la discussion">🎨</button>
      </header>
      {ttlOpen && (
        <div className="chat-ttl" role="group" aria-label="Durée de vie des messages" data-testid="ttl-menu">
          <p>Les nouveaux messages disparaissent pour tout le monde après :</p>
          <div role="radiogroup" aria-label="Durée">{TTL_CHOICES.map(h => (
            <button key={h} role="radio" aria-checked={ttl === h} className={ttl === h ? 'on' : ''} onClick={() => setLife(h)}>{ttlLabel(h)}</button>
          ))}</div>
          <p>Ou bien, pour le prochain message ou la prochaine photo :</p>
          <div><button type="button" role="switch" aria-checked={once} className={once ? 'on' : ''} onClick={() => { setOnce(v => !v); setTtlOpen(false); input.current?.focus(); }} data-testid="once-toggle">👀 {once ? 'Vue unique activée' : 'Vue unique'}</button></div>
        </div>
      )}
      {!!ttl && !ttlOpen && <p className="chat-ttlnote" data-testid="ttl-note">⏳ Messages éphémères : ils disparaissent au bout de {ttlLabel(ttl)}</p>}
      <PinnedBar pinned={pinned} onGo={jumpTo} />
      {find && (
        <div className="chat-find" role="search">
          <input className="in" type="search" autoFocus value={find.q} onChange={e => search(e.target.value)} placeholder="Chercher un mot, un lieu, une date…" aria-label="Chercher dans les messages" />
          {find.q.trim().length >= 2 && (
            <ul className="cf-res" aria-label="Résultats" data-testid="find-results">
              {find.busy ? <li className="muted small">Recherche…</li>
                : !find.res?.length ? <li className="muted small">Aucun message avec « {find.q.trim()} »</li>
                : find.res.map(m => (
                  <li key={m.id}><button onClick={() => jumpTo(m)}>
                    <b>{m.from === me.id ? 'Toi' : conv.names?.[m.from] || partner.name}</b><small>{dayLabel(m.at)} · {hhmm(m.at)}</small>
                    <span>{hl(m.from === me.id ? m.body : cover(m.body, conv.kind), find.q.trim())}</span>
                  </button></li>
                ))}
            </ul>
          )}
        </div>
      )}
      {jumped && <button className="chat-latest" onClick={backToLatest}>Revenir aux derniers messages ↓</button>}
      {wallOpen && <WallPicker conv={conv} current={wallFor(walls, conv.id)} partnerName={partner.name} toast={toast} reload={reload}
        onPreview={setPreview} onClose={() => { setWallOpen(false); setPreview(null); }} />}
      <div className="chat-list" ref={list} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} aria-live="polite">
        {more && <button className="more chat-older" onClick={older}>Messages plus anciens</button>}
        {msgs == null ? <p className="chat-empty">Chargement…</p>
          : !msgs.length ? <p className="chat-empty">Pas encore de message. {group ? `Lance la discussion dans « ${conv.title} »` : `Écris le premier à ${partner.name}`} 💌</p>
          : msgs.filter(m => !m.expiresAt || Date.parse(m.expiresAt) > Date.now()).map(m => {
            const d = dayLabel(m.at);
            const sep = d !== day ? (day = d) : null;
            const mine = m.from === me.id;
            const who = group && !mine && (msgs[msgs.indexOf(m) - 1]?.from !== m.from || sep) ? conv.names?.[m.from] || '' : '';
            return (
              <div key={m.id} id={`m-${m.id}`} className={`chat-row-wrap${mark === m.id ? ' marked' : ''}`}>
                {sep && <p className="chat-day">{sep}</p>}
                {who && <p className="chat-from">{who}</p>}
                <div className={`chat-row ${mine ? 'me' : 'them'}`}>
                  <div className={`msg${m.pending || m.queued ? ' pending' : ''}${m.failed ? ' failed' : ''}${m.media ? ` has-${m.media.kind}` : ''}${m.sticker ? ' has-sticker' : ''}${m.gif ? ' has-gif' : ''}${m.game ? ' has-game' : ''}`} data-testid={mine ? 'msg-me' : 'msg-them'} {...msgTouch(m)}
                    onClick={e => { if (pressed.current) { pressed.current = false; e.preventDefault(); e.stopPropagation(); return; } if (!m.pending && !m.queued && !m.failed && !e.target.closest('button, audio, a')) tapMsg(m); }}
                    onClickCapture={e => { if (pressed.current) { pressed.current = false; e.preventDefault(); e.stopPropagation(); } }}
                    onPointerDown={() => { if (m.pending || m.queued || m.failed) return; clearTimeout(lp.current); lp.current = setTimeout(() => { pressed.current = true; setActFor(m.id); navigator.vibrate?.(15); }, 450); }}
                    onPointerUp={() => clearTimeout(lp.current)} onPointerLeave={() => clearTimeout(lp.current)} onPointerCancel={() => clearTimeout(lp.current)}
                    onContextMenu={e => { if (m.media) e.preventDefault(); }}>
                    {m.reply && <Quote r={m.reply} name={nameOf(m.reply.from)} onGo={jumpTo} />}
                    {!mine && !m.once && !uncovered.has(m.id) && covered(`${m.body || ''} ${m.transcript || ''}`, conv.kind) ? (
                      <button type="button" className="b-cover" onClick={() => setUncovered(u => new Set(u).add(m.id))} data-testid="msg-covered"><span>🙈 Message masqué</span><small>Toucher pour le lire</small></button>
                    ) : m.once ? <OnceBubble m={m} mine={mine} onOpen={openOnce} />
                      : m.sticker ? <Sticker id={m.sticker} />
                      : m.gif ? <img className="b-gif" src={m.gif.url} alt="GIF" width={m.gif.w} height={m.gif.h} loading="lazy" />
                      : m.game ? <GameCard m={m} me={me} nameOf={nameOf} onPlay={playGame} onRematch={g => sendExtra({ game: g })} />
                      : m.effect ? <button type="button" className="b-fx" onClick={() => playEffect(m.effect)} aria-label={`${m.body} : revoir l'effet`}><span className="b-text">{m.body}</span><small>Toucher pour revoir</small></button>
                      : m.poll ? <Poll m={m} me={me} names={id => (id === me.id ? 'Toi' : conv.names?.[id] || partner.name)} onVote={vote} />
                        : (<>
                          {m.media?.kind === 'photo' && <MediaPhoto media={m.media} onOpen={setView} />}
                          {m.media?.kind === 'voice' && <Voice media={m.media} mine={mine} transcript={m.transcript} />}
                          {m.live ? <LiveCard m={m} mine={mine} name={nameOf(m.from)} onStop={() => stopLive(m)} onMap={() => { onClose(); window.dispatchEvent(new CustomEvent('dm-open', { detail: { kind: 'story_place', place: { lat: m.live.lat, lng: m.live.lng, name: mine ? 'Ma position' : `Position de ${nameOf(m.from)}` } } })); }} />
                            : m.body && <span className="b-text">{m.body}</span>}
                          {!m.live && m.body && !m.once && musicOf(m.body) && <MusicPlayer music={musicOf(m.body)} />}
                        </>)}
                    {burst?.id === m.id && <span key={burst.k} className="heart-burst" aria-hidden="true" onAnimationEnd={() => setBurst(null)}>❤️</span>}
                    {m.pinned && <span className="b-pin" aria-label="Épinglé">📌</span>}
                    <span className="b-time">{m.failed ? 'Non envoyé' : m.queued ? <span data-testid="queued">🕓 Partira avec le réseau</span> : hhmm(m.at)}</span>
                  </div>
                </div>
                {Object.values(m.reactions || {}).filter(Boolean).length > 0 && (
                  <div className={`reacts ${mine ? 'me' : 'them'}`} aria-label="Réactions">
                    {Object.entries(Object.values(m.reactions).filter(Boolean).reduce((a, x) => ({ ...a, [x]: (a[x] || 0) + 1 }), {})).map(([e, n]) => (
                      <button key={e} className={m.reactions[me.id] === e ? 'mine' : ''} onClick={() => react(m, e)} aria-label={`${e} ${n}${m.reactions[me.id] === e ? ', retirer ma réaction' : ''}`}>{e}{n > 1 && <small>{n}</small>}</button>
                    ))}
                  </div>
                )}
                {actFor === m.id && (
                  <div className={`react-bar ${mine ? 'me' : 'them'}`} role="toolbar" aria-label="Réagir">
                    {REACTS.map(e => <button key={e} aria-pressed={m.reactions?.[me.id] === e} onClick={() => react(m, e)} aria-label={`Réagir ${e}`}>{e}</button>)}
                    <button className="rb-reply" onClick={() => startReply(m)} aria-label="Répondre à ce message">↩︎</button>
                    {!m.once && <button className="rb-reply" onClick={() => pin(m)} aria-label={m.pinned ? 'Désépingler ce message' : 'Épingler ce message'} data-testid="rb-pin">{m.pinned ? '📍' : '📌'}</button>}
                    {!mine && <button className="rb-report" onClick={() => { setActFor(null); setReport({ p: { id: m.from, name: conv.names?.[m.from] || partner.name }, messageId: m.id }); }}>Signaler</button>}
                  </div>
                )}
                {m.failed && <button className="more chat-retry" onClick={() => { setMsgs(l => l.filter(x => x.id !== m.id)); send(m.body); }}>Réessayer</button>}
                {!group && lastMine && m.id === lastMine.id && m.readAt && <p className="chat-seen" data-testid="seen">Vu {hhmm(m.readAt)}</p>}
              </div>
            );
          })}
        <TypingDots names={typers.map(id => nameOf(id))} />
      </div>
      {err && <p className="chat-err" role="alert">{err}</p>}
      {rec.on && (
        <div className="rec-bar" role="status">
          <span className="rec-dot" aria-hidden="true" /> {fmtSecs(rec.secs)}
          <span className="rec-level" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map(i => <i key={i} style={{ height: `${Math.max(3, Math.min(22, rec.level * 70 * (0.6 + ((i * 37) % 7) / 10)))}px` }} />)}</span>
          <span className="sr-only">Enregistrement en cours</span>
          <button className="btn ghost sm" onClick={rec.cancel}>Annuler</button>
          <button className="btn sm" onClick={rec.stop}>Envoyer</button>
        </div>
      )}
      {tray && (
        <div className="chat-tray" role="group" aria-label="Options du message">
          {group && shows('sondages') && <button type="button" onClick={() => { setTray(false); setPollEdit({ q: '', options: ['', ''] }); }}><span>📊</span>Sondage</button>}
          <button type="button" onClick={() => { setTray(false); photoIn.current?.click(); }}><span>📷</span>Photo</button>
          <button type="button" onClick={() => { setTray(false); setStk(true); }}><span>🎨</span>Stickers</button>
          <button type="button" onClick={() => { setTray(false); setLivePick(true); }} data-testid="tray-live"><span>📍</span>Position</button>
          <button type="button" onClick={() => { setTray(false); const d = new Date(Date.now() + 5400e3); d.setMinutes(0, 0, 0); setSchedEdit({ at: toLocal(d) }); /* the next round hour at least 30 min away (at 18:59, not 19:00) */ }}><span>🕓</span>Programmer</button>
          {!group && shows('jeux') && <button type="button" onClick={() => { setTray(false); setFun('game'); }} data-testid="tray-game"><span>🎮</span>Jeux</button>}
          {shows('effets') && <button type="button" onClick={() => { setTray(false); setFun('effect'); }} data-testid="tray-fx"><span>✨</span>Effets</button>}
        </div>
      )}
      {stk && <StickerPanel tier={me.tier} onClose={() => setStk(false)} onSticker={id => sendExtra({ sticker: id })} onGif={g => sendExtra({ gif: { url: g.url, still: g.still, w: g.w, h: g.h } })} />}
      {sched.length > 0 && (
        <div className="sched-strip">
          <button type="button" onClick={() => setSchedOpen(v => !v)} aria-expanded={schedOpen} data-testid="sched-strip">🕓 {sched.length > 1 ? `${sched.length} messages programmés` : '1 message programmé'}</button>
          {schedOpen && <ul>{sched.map(s => (
            <li key={s.id}><span><b>{dayLabel(s.at)} · {hhmm(s.at)}</b>{s.body}</span><button type="button" className="more" onClick={() => unschedule(s.id)} aria-label={`Annuler le message programmé : ${s.body}`}>Annuler</button></li>
          ))}</ul>}
        </div>
      )}
      {livePick && <LivePicker onPick={shareLive} onClose={() => setLivePick(false)} />}
      {fun && <FunPicker kind={fun} owned={me.owned || []} onClose={() => setFun(null)} onGame={g => { setFun(null); sendExtra({ game: g }); }} onEffect={id => { setFun(null); playEffect(id); sendExtra({ effect: id }); }} />}
      {schedEdit && (
        <div className="sched-edit" role="group" aria-label="Programmer le message">
          <div className="sched-top">
            <b>🕓 Programmer l'envoi</b>
            <button type="button" className="chat-replyx" onClick={() => setSchedEdit(null)} aria-label="Ne pas programmer">✕</button>
          </div>
          <div className="sched-quick">{schedPresets().map(o => (
            <button type="button" key={o.label} className={schedEdit.at === o.at ? 'on' : ''} aria-pressed={schedEdit.at === o.at} onClick={() => setSchedEdit({ at: o.at })}>{o.label}</button>
          ))}</div>
          <label className="sched-when">
            <span>Date et heure</span>
            <input id="sched-at" type="datetime-local" value={schedEdit.at} min={toLocal(new Date(Date.now() + 60_000))} onChange={e => setSchedEdit({ at: e.target.value })} />
          </label>
          <button type="button" className="btn sched-go" onClick={schedule} disabled={!text.trim() || !schedEdit.at} data-testid="sched-go">
            {!text.trim() ? 'Écris d\'abord ton message' : <><span>Programmer</span>{schedEdit.at && <small>{dayLabel(new Date(schedEdit.at).toISOString())} · {hhmm(new Date(schedEdit.at).toISOString())}</small>}</>}
          </button>
        </div>
      )}
      {replyTo && (
        <div className="reply-bar" data-testid="reply-bar">
          <span><b>Réponse à {replyTo.from === me.id ? 'toi' : nameOf(replyTo.from)}</b>{replyTo.snip}</span>
          <button type="button" className="chat-replyx" onClick={() => setReplyTo(null)} aria-label="Ne pas répondre à ce message">✕</button>
        </div>
      )}
      <form className="chat-in" onSubmit={e => { e.preventDefault(); send(); }}>
        <button type="button" className={`chat-plus${tray ? ' on' : ''}${once ? ' once' : ''}`} aria-expanded={tray} onClick={() => setTray(v => !v)} aria-label="Plus d'options">{once ? '👀' : <span className="plus-i" aria-hidden="true">+</span>}</button>
        <textarea ref={input} className="in" rows={1} maxLength={1000} value={text} placeholder={once ? 'Vue unique : disparaît après lecture' : `Message à ${conv.title}`} aria-label={`Message à ${conv.title}`}
          onChange={e => { setText(e.target.value); typing.ping(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 110)}px`; }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send(); } }} />
        <input ref={photoIn} type="file" accept="image/*" hidden onChange={pickPhoto} aria-label="Choisir une photo" />
        <button type="button" className="chat-att" onClick={() => photoIn.current?.click()} aria-label="Envoyer une photo">
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
        </button>
        {!rec.supported && <MicButton dict={dict} label="Dicter un message" />}
        {text.trim() || !rec.supported ? (
          <button className="chat-send" type="submit" disabled={!text.trim()} aria-label="Envoyer">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" /></svg>
          </button>
        ) : (
          <button type="button" className={`chat-send voice${rec.on ? ' on' : ''}`} onClick={() => { setErr(''); if (rec.on) rec.stop(); else rec.start().catch(e => setErr(e.message)); }} aria-label={rec.on ? 'Envoyer le vocal' : 'Enregistrer un vocal'}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
          </button>
        )}
      </form>
      {view && <Lightbox url={view} onClose={() => setView(null)} />}
      {onceView && (
        <div className="once-view" role="dialog" aria-modal="true" aria-label="Vue unique" data-testid="once-view" onClick={() => setOnceView(null)}>
          {onceView.url ? <img src={onceView.url} alt="Photo à vue unique" /> : <p>{onceView.body}</p>}
          <small>👀 Vue unique : disparaît dès que tu fermes</small>
        </div>
      )}
      {pollEdit && (
        <div className="confirm" role="dialog" aria-modal="true" aria-label="Nouveau sondage">
          <div className="confirm-box poll-edit" data-testid="poll-edit">
            <h3>📊 Sondage</h3>
            <input className="in" autoFocus maxLength={120} placeholder="Ce soir on mange quoi ?" value={pollEdit.q} aria-label="La question" onChange={e => setPollEdit(p => ({ ...p, q: e.target.value }))} />
            {pollEdit.options.map((o, i) => (
              <input key={i} className="in" maxLength={40} placeholder={['Sushi 🍣', 'Pizza 🍕', 'Burger 🍔', 'Libanais 🥙'][i]} value={o} aria-label={`Réponse ${i + 1}`}
                onChange={e => setPollEdit(p => ({ ...p, options: p.options.map((x, k) => (k === i ? e.target.value : x)) }))} />
            ))}
            {pollEdit.options.length < 4 && <button className="btn ghost sm" onClick={() => setPollEdit(p => ({ ...p, options: [...p.options, ''] }))}>+ Une réponse</button>}
            <div className="row">
              <button className="btn ghost" onClick={() => setPollEdit(null)}>Annuler</button>
              <button className="btn" disabled={pollEdit.q.trim().length < 2 || pollEdit.options.filter(o => o.trim()).length < 2} onClick={sendPoll}>Envoyer</button>
            </div>
          </div>
        </div>
      )}
      {report && (
        <div className="confirm" role="dialog" aria-modal="true" aria-label={`Signaler ${report.p.name}`}>
          <div className="confirm-box">
            <ReportForm p={report.p} messageId={report.messageId} onDone={() => setReport(null)}
              busyAct={async (fn, msg) => { try { await fn(); toast(...msg); reload?.(); return true; } catch (e) { toast(e.message, '', 'bad'); return false; } }} />
            <div className="row"><button className="btn ghost" onClick={() => setReport(null)}>Annuler</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

/* a photo in a bubble */
function MediaPhoto({ media, onOpen }) {
  const [url, setUrl] = useState(media.local || null);
  useEffect(() => { if (!media.local && media.id) loadImage(media.id).then(setUrl); }, [media.id, media.local]);
  return (
    <button type="button" className="b-photo" onClick={() => url && onOpen(url)} aria-label="Agrandir la photo">
      {url ? <img src={url} alt="Photo envoyée" /> : <span className="photo-ph" />}
    </button>
  );
}

/* a voice message: play / pause, progress, length */
const SPEEDS = [1, 1.5, 2];
function Voice({ media, mine, transcript }) {
  const [url, setUrl] = useState(media.local || null);
  const [play, setPlay] = useState(false);
  const [pos, setPos] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [showTx, setShowTx] = useState(false);
  const a = useRef(null);
  useEffect(() => { if (a.current) a.current.playbackRate = speed; }, [speed, url]);
  useEffect(() => { if (!media.local && media.id) loadImage(media.id).then(setUrl); }, [media.id, media.local]);
  const total = media.secs || 1;
  return (
    <>
    <span className={`b-voice${mine ? ' me' : ''}`}>
      <button type="button" disabled={!url} onClick={() => { const el = a.current; if (!el) return; if (el.paused) el.play().catch(() => {}); else el.pause(); }} aria-label={play ? 'Pause' : 'Écouter le vocal'}>
        {play ? '❚❚' : '▶'}
      </button>
      <span className="v-bar"><i style={{ width: `${Math.min(100, (pos / total) * 100)}%` }} /></span>
      <small>{fmtSecs(play || pos ? pos : total)}</small>
      <button type="button" className="v-speed" onClick={() => setSpeed(x => SPEEDS[(SPEEDS.indexOf(x) + 1) % SPEEDS.length])} aria-label={`Vitesse de lecture : ×${String(speed).replace('.', ',')}`} data-testid="voice-speed">×{String(speed).replace('.', ',')}</button>
      {url && <audio ref={a} src={url} preload="metadata" onPlay={e => { e.currentTarget.playbackRate = speed; setPlay(true); }} onPause={() => setPlay(false)} onEnded={() => { setPlay(false); setPos(0); }} onTimeUpdate={e => setPos(e.currentTarget.currentTime)} />}
    </span>
    {transcript && (
      <span className={`v-tx${showTx ? ' open' : ''}`}>
        <button type="button" onClick={() => setShowTx(v => !v)} aria-expanded={showTx} data-testid="voice-tx">{showTx ? 'Masquer le texte' : 'Lire le texte'}</button>
        {showTx && <span className="v-tx-body">{transcript}</span>}
      </span>
    )}
    </>
  );
}

/* record a voice message (2 minutes at most).
   iPhone: one piece at the end (Safari's timed pieces don't join into a playable file), a level meter that moves
   when you speak, and a clear message when the phone gives no sound. */
function useRecorder(onDone) {
  const supported = typeof window !== 'undefined' && !!window.MediaRecorder && !!navigator.mediaDevices?.getUserMedia;
  const [on, setOn] = useState(false);
  const [secs, setSecs] = useState(0);
  const [level, setLevel] = useState(0);
  const r = useRef(null);
  const stopAll = () => {
    const x = r.current; if (!x) return;
    clearInterval(x.timer); cancelAnimationFrame(x.raf);
    x.stream.getTracks().forEach(t => t.stop());
    x.ctx?.close().catch(() => {});
    r.current = null; setOn(false); setLevel(0);
  };
  async function start() {
    if (!supported) throw new Error('Vocal indisponible sur ce téléphone');
    if (r.current) return;
    let stream;
    window.dispatchEvent(new Event('dm-mic')); // the music stops: the microphone needs the sound
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { throw new Error(e?.name === 'NotAllowedError' ? 'Micro refusé : Réglages → Safari (ou Balisou) → Micro → Autoriser' : 'Micro indisponible pour le moment'); }
    const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
    let mr;
    try { mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); } catch { mr = new MediaRecorder(stream); }
    const chunks = [];
    const t0 = Date.now();
    let peak = 0;
    // live level, to see that the microphone hears you
    let ctx = null, raf = 0;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      const an = ctx.createAnalyser(); an.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const loop = () => {
        an.getByteTimeDomainData(buf);
        let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128));
        const lv = m / 128; peak = Math.max(peak, lv); setLevel(lv);
        if (r.current) r.current.raf = requestAnimationFrame(loop);
      };
      ctx.resume?.().catch(() => {});
      raf = requestAnimationFrame(loop);
    } catch { ctx = null; peak = 1; /* no meter: trust the recording */ }
    // the words, written while you speak (when the phone can); if the mic then heard nothing, it stays off next time
    let sr = null, words = '';
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR && localStorage.getItem('loove_vtx') !== 'off') {
      try {
        sr = new SR();
        sr.lang = ({ en: 'en-US', es: 'es-ES', el: 'el-GR', ar: 'ar' })[document.documentElement.lang?.slice(0, 2)] || 'fr-FR';
        sr.continuous = true; sr.interimResults = false;
        sr.onresult = ev => { for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) words += `${ev.results[i][0].transcript} `; };
        sr.onerror = () => {};
        sr.start();
      } catch { sr = null; }
    }
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onerror = () => { stopAll(); };
    mr.onstop = () => {
      const keep = r.current?.keep;
      const hadMeter = !!r.current?.ctx;
      try { sr?.stop(); } catch { /* done */ }
      const secs2 = Math.max(1, Math.round((Date.now() - t0) / 1000));
      stopAll();
      if (!keep) return;
      const blob = new Blob(chunks, { type: (mr.mimeType || mime || 'audio/mp4').split(';')[0] });
      if (!chunks.length || blob.size < 200) { onDone(null, null, 'Rien n\'a été enregistré : réessaie en parlant après le bip rouge'); return; }
      if (hadMeter && peak < 0.02 && secs2 >= 2) { if (sr) localStorage.setItem('loove_vtx', 'off'); onDone(null, null, 'Aucun son capté : vérifie que le micro n\'est pas coupé ou utilisé par une autre appli'); return; }
      const fr = new FileReader();
      // the words arrive a moment after the end: wait for them a little
      fr.onload = () => setTimeout(() => onDone({ kind: 'voice', data: fr.result, secs: secs2, ...(words.trim() ? { transcript: words.trim().slice(0, 2000) } : {}) }, URL.createObjectURL(blob)), sr ? 700 : 0); // a blob address: allowed by the page's rules
      fr.readAsDataURL(blob);
    };
    r.current = { mr, stream, ctx, raf, keep: true, timer: setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); setSecs(s); if (s >= 120) stop(); }, 250) };
    setSecs(0); setOn(true);
    mr.start(); // one piece, delivered at the end
  }
  function stop() { const x = r.current; if (x && x.mr.state !== 'inactive') x.mr.stop(); }
  function cancel() { const x = r.current; if (!x) return; x.keep = false; if (x.mr.state !== 'inactive') x.mr.stop(); else stopAll(); }
  useEffect(() => () => cancel(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return { supported, on, secs, level, start, stop, cancel };
}
