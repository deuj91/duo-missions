import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, seenLabel, compressImage, loadImage } from './lib.js';
import { WallPicker, useWallStyle, wallFor } from './Wall.jsx';
import { useDictation, MicButton, Avatar, Lightbox } from './ui.jsx';
import { ReportForm } from './Report.jsx';

const REACTS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];
const fmtSecs = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const QUICK = ['❤️', '😘', 'J\'arrive !', 'Ok 👍', 'Tu fais quoi ?'];
const hhmm = iso => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function dayLabel(iso, now = new Date()) {
  const d = new Date(iso), a = new Date(d.getFullYear(), d.getMonth(), d.getDate()), b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const n = Math.round((b - a) / 86400_000);
  if (n === 0) return 'Aujourd\'hui';
  if (n === 1) return 'Hier';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

/** One conversation (couple, a friend, a circle). Live: new messages arrive through the app's live connection. */
export default function Chat({ open, onClose, me, conv, onRead, toast = () => {}, reload, walls }) {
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
  const [report, setReport] = useState(null); // { p, messageId }
  const [view, setView] = useState(null); // a photo, full screen
  const photoIn = useRef(null);
  const [wallOpen, setWallOpen] = useState(false);
  const [preview, setPreview] = useState(null); // the wallpaper being chosen, shown live
  const wallStyle = useWallStyle(preview || wallFor(walls, conv?.id));
  const rec = useRecorder((media, preview, problem) => (problem ? setErr(problem) : sendMedia(media, preview)));

  const markRead = () => api('POST', '/messages/read', { conv: conv.id }).then(() => onRead?.(conv.id)).catch(() => {});

  // open: load the last messages, everything is read
  useEffect(() => {
    window.__looveChatOpen = open ? conv?.id : null;
    if (!open || !conv) return undefined;
    let live = true;
    stick.current = true;
    setMsgs(null); setErr(''); setText('');
    api('GET', `/messages?conv=${encodeURIComponent(conv.id)}`).then(d => { if (live) { setMsgs(d.messages); setMore(d.more); } }).catch(e => live && setErr(e.message));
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
    };
    const re = e => { if (e.detail?.conv === conv?.id) setMsgs(l => l && l.map(x => (x.id === e.detail.id ? { ...x, reactions: e.detail.reactions } : x))); };
    window.addEventListener('dm-msg-react', re);
    const read = e => (e.detail?.conv && e.detail.conv !== conv?.id ? null : setMsgs(l => l && l.map(x => (x.from === me.id && !x.readAt ? { ...x, readAt: e.detail?.at || new Date().toISOString() } : x))));
    window.addEventListener('dm-msg', add);
    window.addEventListener('dm-msg-read', read);
    return () => { window.removeEventListener('dm-msg', add); window.removeEventListener('dm-msg-read', read); window.removeEventListener('dm-msg-react', re); };
  }, [open, me.id, conv?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // iPhone: keep the box above the keyboard (the screen does not shrink by itself in an installed app)
  const box = useRef(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !vv) return undefined;
    const fit = () => {
      const el = box.current;
      if (!el) return;
      el.style.height = `${vv.height}px`; el.style.top = `${vv.offsetTop}px`; el.style.bottom = 'auto';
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
    const tmp = { id: `tmp-${Date.now()}`, from: me.id, body: b, at: new Date().toISOString(), pending: true };
    stick.current = true;
    setMsgs(l => [...(l || []), tmp]);
    if (body == null) setText('');
    setErr('');
    try {
      const m = await api('POST', '/messages', { conv: conv.id, body: b });
      setMsgs(l => (l.some(x => x.id === m.id) ? l.filter(x => x.id !== tmp.id) : l.map(x => (x.id === tmp.id ? m : x))));
    } catch (e) {
      setMsgs(l => l.map(x => (x.id === tmp.id ? { ...x, pending: false, failed: true } : x)));
      setErr(e.message);
    }
    input.current?.focus();
  }
  async function sendMedia(media, preview) {
    const tmp = { id: `tmp-${Date.now()}`, from: me.id, body: '', at: new Date().toISOString(), pending: true, media: { kind: media.kind, secs: media.secs || null, local: preview || media.data } };
    stick.current = true;
    setMsgs(l => [...(l || []), tmp]);
    setErr('');
    try {
      const m = await api('POST', '/messages', { conv: conv.id, media });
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
  async function older() {
    if (!msgs?.length) return;
    const el = list.current;
    const d = await api('GET', `/messages?conv=${encodeURIComponent(conv.id)}&before=${encodeURIComponent(msgs.find(m => !m.pending)?.at || msgs[0].at)}`).catch(() => null);
    if (!d) return;
    keep.current = el.scrollHeight - el.scrollTop;
    setMsgs(l => [...d.messages.filter(m => !l.some(x => x.id === m.id)), ...l]);
    setMore(d.more);
  }

  if (!open || !conv) return null;
  const group = conv.kind === 'circle';
  const lastMine = [...(msgs || [])].reverse().find(m => m.from === me.id && !m.pending && !m.failed);
  const status = group ? `${(conv.with || []).length + 1} membres` : seenLabel(partner);
  let day = '';
  return (
    <div ref={box} className={`chat${wallStyle ? ' walled' : ''}`} style={wallStyle || undefined} data-testid="chat" role="dialog" aria-modal="true" aria-label={group ? `Discussion ${conv.title}` : `Messages avec ${conv.title}`}>
      <header className="chat-h">
        <button className="chat-back" onClick={onClose} aria-label="Retour aux discussions">‹</button>
        {group ? <span className="gface" aria-hidden="true">{conv.emoji || '👥'}</span> : <Avatar user={partner} size={34} rel={conv.kind === 'couple' ? 'couple' : 'friend'} />}
        <div className="chat-who"><b>{conv.title}</b>{status && <small className={!group && partner.online ? 'on' : ''}>{status}</small>}</div>
        <button className="chat-wallbtn" onClick={() => setWallOpen(true)} aria-label="Fond d'écran de la discussion">🎨</button>
      </header>
      {wallOpen && <WallPicker conv={conv} current={wallFor(walls, conv.id)} partnerName={partner.name} toast={toast} reload={reload}
        onPreview={setPreview} onClose={() => { setWallOpen(false); setPreview(null); }} />}
      <div className="chat-list" ref={list} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} aria-live="polite">
        {more && <button className="more chat-older" onClick={older}>Messages plus anciens</button>}
        {msgs == null ? <p className="chat-empty">Chargement…</p>
          : !msgs.length ? <p className="chat-empty">Pas encore de message. {group ? `Lance la discussion dans « ${conv.title} »` : `Écris le premier à ${partner.name}`} 💌</p>
          : msgs.map(m => {
            const d = dayLabel(m.at);
            const sep = d !== day ? (day = d) : null;
            const mine = m.from === me.id;
            const who = group && !mine && (msgs[msgs.indexOf(m) - 1]?.from !== m.from || sep) ? conv.names?.[m.from] || '' : '';
            return (
              <div key={m.id} className="chat-row-wrap">
                {sep && <p className="chat-day">{sep}</p>}
                {who && <p className="chat-from">{who}</p>}
                <div className={`chat-row ${mine ? 'me' : 'them'}`}>
                  <div className={`msg${m.pending ? ' pending' : ''}${m.failed ? ' failed' : ''}${m.media ? ` has-${m.media.kind}` : ''}`} data-testid={mine ? 'msg-me' : 'msg-them'}
                    onClick={e => { if (pressed.current) { pressed.current = false; e.preventDefault(); e.stopPropagation(); return; } if (!m.pending && !m.failed && !e.target.closest('button, audio')) setActFor(a => (a === m.id ? null : m.id)); }}
                    onClickCapture={e => { if (pressed.current) { pressed.current = false; e.preventDefault(); e.stopPropagation(); } }}
                    onPointerDown={() => { if (m.pending || m.failed) return; clearTimeout(lp.current); lp.current = setTimeout(() => { pressed.current = true; setActFor(m.id); navigator.vibrate?.(15); }, 450); }}
                    onPointerUp={() => clearTimeout(lp.current)} onPointerLeave={() => clearTimeout(lp.current)} onPointerCancel={() => clearTimeout(lp.current)}
                    onContextMenu={e => { if (m.media) e.preventDefault(); }}>
                    {m.media?.kind === 'photo' && <MediaPhoto media={m.media} onOpen={setView} />}
                    {m.media?.kind === 'voice' && <Voice media={m.media} mine={mine} />}
                    {m.body && <span className="b-text">{m.body}</span>}
                    <span className="b-time">{m.failed ? 'Non envoyé' : hhmm(m.at)}</span>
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
                    {!mine && <button className="rb-report" onClick={() => { setActFor(null); setReport({ p: { id: m.from, name: conv.names?.[m.from] || partner.name }, messageId: m.id }); }}>Signaler</button>}
                  </div>
                )}
                {m.failed && <button className="more chat-retry" onClick={() => { setMsgs(l => l.filter(x => x.id !== m.id)); send(m.body); }}>Réessayer</button>}
                {!group && lastMine && m.id === lastMine.id && m.readAt && <p className="chat-seen" data-testid="seen">Vu {hhmm(m.readAt)}</p>}
              </div>
            );
          })}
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
      {!text.trim() && !rec.on && (
        <div className="chat-quick" aria-label="Réponses rapides">
          {QUICK.map(q => <button key={q} type="button" className="chip" onClick={() => send(q)}>{q}</button>)}
        </div>
      )}
      <form className="chat-in" onSubmit={e => { e.preventDefault(); send(); }}>
        <textarea ref={input} className="in" rows={1} maxLength={1000} value={text} placeholder={`Message à ${conv.title}`} aria-label={`Message à ${conv.title}`}
          onChange={e => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 110)}px`; }}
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
function Voice({ media, mine }) {
  const [url, setUrl] = useState(media.local || null);
  const [play, setPlay] = useState(false);
  const [pos, setPos] = useState(0);
  const a = useRef(null);
  useEffect(() => { if (!media.local && media.id) loadImage(media.id).then(setUrl); }, [media.id, media.local]);
  const total = media.secs || 1;
  return (
    <span className={`b-voice${mine ? ' me' : ''}`}>
      <button type="button" disabled={!url} onClick={() => { const el = a.current; if (!el) return; if (el.paused) el.play().catch(() => {}); else el.pause(); }} aria-label={play ? 'Pause' : 'Écouter le vocal'}>
        {play ? '❚❚' : '▶'}
      </button>
      <span className="v-bar"><i style={{ width: `${Math.min(100, (pos / total) * 100)}%` }} /></span>
      <small>{fmtSecs(play || pos ? pos : total)}</small>
      {url && <audio ref={a} src={url} preload="metadata" onPlay={() => setPlay(true)} onPause={() => setPlay(false)} onEnded={() => { setPlay(false); setPos(0); }} onTimeUpdate={e => setPos(e.currentTarget.currentTime)} />}
    </span>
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
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { throw new Error(e?.name === 'NotAllowedError' ? 'Micro refusé : Réglages → Safari (ou Loove) → Micro → Autoriser' : 'Micro indisponible pour le moment'); }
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
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onerror = () => { stopAll(); };
    mr.onstop = () => {
      const keep = r.current?.keep;
      const hadMeter = !!r.current?.ctx;
      const secs2 = Math.max(1, Math.round((Date.now() - t0) / 1000));
      stopAll();
      if (!keep) return;
      const blob = new Blob(chunks, { type: (mr.mimeType || mime || 'audio/mp4').split(';')[0] });
      if (!chunks.length || blob.size < 200) { onDone(null, null, 'Rien n\'a été enregistré : réessaie en parlant après le bip rouge'); return; }
      if (hadMeter && peak < 0.02 && secs2 >= 2) { onDone(null, null, 'Aucun son capté : vérifie que le micro n\'est pas coupé ou utilisé par une autre appli'); return; }
      const fr = new FileReader();
      fr.onload = () => onDone({ kind: 'voice', data: fr.result, secs: secs2 }, URL.createObjectURL(blob)); // a blob address: allowed by the page's rules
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
