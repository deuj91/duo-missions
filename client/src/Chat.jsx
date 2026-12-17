import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, seenLabel } from './lib.js';
import { useDictation, MicButton, Avatar } from './ui.jsx';

const QUICK = ['❤️', '😘', 'J\'arrive !', 'Ok 👍', 'Tu fais quoi ?'];
const hhmm = iso => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function dayLabel(iso, now = new Date()) {
  const d = new Date(iso), a = new Date(d.getFullYear(), d.getMonth(), d.getDate()), b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const n = Math.round((b - a) / 86400_000);
  if (n === 0) return 'Aujourd\'hui';
  if (n === 1) return 'Hier';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

/** The two of you, in messages. Live: new messages arrive through the app's live connection. */
export default function Chat({ open, onClose, me, partner, onRead }) {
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

  const markRead = () => api('POST', '/messages/read').then(() => onRead?.()).catch(() => {});

  // open: load the last messages, everything is read
  useEffect(() => {
    window.__looveChatOpen = open;
    if (!open) return undefined;
    let live = true;
    stick.current = true;
    api('GET', '/messages').then(d => { if (live) { setMsgs(d.messages); setMore(d.more); } }).catch(e => live && setErr(e.message));
    markRead();
    const k = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    const t = setInterval(() => tick(x => x + 1), 30_000);
    return () => { live = false; window.__looveChatOpen = false; window.removeEventListener('keydown', k); clearInterval(t); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // live: a new message (mine from another phone, or theirs), and "vu"
  useEffect(() => {
    const add = e => {
      const m = e.detail;
      setMsgs(l => (l && !l.some(x => x.id === m.id) ? [...l.filter(x => !(x.pending && x.from === m.from && x.body === m.body)), m] : l));
      if (open && m.from !== me.id) markRead();
    };
    const read = e => setMsgs(l => l && l.map(x => (x.from === me.id && !x.readAt ? { ...x, readAt: e.detail?.at || new Date().toISOString() } : x)));
    window.addEventListener('dm-msg', add);
    window.addEventListener('dm-msg-read', read);
    return () => { window.removeEventListener('dm-msg', add); window.removeEventListener('dm-msg-read', read); };
  }, [open, me.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
      const m = await api('POST', '/messages', { body: b });
      setMsgs(l => (l.some(x => x.id === m.id) ? l.filter(x => x.id !== tmp.id) : l.map(x => (x.id === tmp.id ? m : x))));
    } catch (e) {
      setMsgs(l => l.map(x => (x.id === tmp.id ? { ...x, pending: false, failed: true } : x)));
      setErr(e.message);
    }
    input.current?.focus();
  }
  async function older() {
    if (!msgs?.length) return;
    const el = list.current;
    const d = await api('GET', `/messages?before=${encodeURIComponent(msgs.find(m => !m.pending)?.at || msgs[0].at)}`).catch(() => null);
    if (!d) return;
    keep.current = el.scrollHeight - el.scrollTop;
    setMsgs(l => [...d.messages.filter(m => !l.some(x => x.id === m.id)), ...l]);
    setMore(d.more);
  }

  if (!open) return null;
  const lastMine = [...(msgs || [])].reverse().find(m => m.from === me.id && !m.pending && !m.failed);
  const status = seenLabel(partner);
  let day = '';
  return (
    <div ref={box} className="chat" role="dialog" aria-modal="true" aria-label={`Messages avec ${partner.name}`}>
      <header className="chat-h">
        <button className="chat-back" onClick={onClose} aria-label="Fermer les messages">‹</button>
        <Avatar user={partner} size={36} />
        <div className="chat-who"><b>{partner.name}</b>{status && <small className={partner.online ? 'on' : ''}>{status}</small>}</div>
      </header>
      <div className="chat-list" ref={list} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} aria-live="polite">
        {more && <button className="more chat-older" onClick={older}>Messages plus anciens</button>}
        {msgs == null ? <p className="chat-empty">Chargement…</p>
          : !msgs.length ? <p className="chat-empty">Pas encore de message. Écris le premier à {partner.name} 💌</p>
          : msgs.map(m => {
            const d = dayLabel(m.at);
            const sep = d !== day ? (day = d) : null;
            const mine = m.from === me.id;
            return (
              <div key={m.id} className="chat-row-wrap">
                {sep && <p className="chat-day">{sep}</p>}
                <div className={`chat-row ${mine ? 'me' : 'them'}`}>
                  <div className={`msg${m.pending ? ' pending' : ''}${m.failed ? ' failed' : ''}`} data-testid={mine ? 'msg-me' : 'msg-them'}>
                    <span className="b-text">{m.body}</span>
                    <span className="b-time">{m.failed ? 'Non envoyé' : hhmm(m.at)}</span>
                  </div>
                </div>
                {m.failed && <button className="more chat-retry" onClick={() => { setMsgs(l => l.filter(x => x.id !== m.id)); send(m.body); }}>Réessayer</button>}
                {lastMine && m.id === lastMine.id && m.readAt && <p className="chat-seen" data-testid="seen">Vu {hhmm(m.readAt)}</p>}
              </div>
            );
          })}
      </div>
      {err && <p className="chat-err" role="alert">{err}</p>}
      {!text.trim() && (
        <div className="chat-quick" aria-label="Réponses rapides">
          {QUICK.map(q => <button key={q} type="button" className="chip" onClick={() => send(q)}>{q}</button>)}
        </div>
      )}
      <form className="chat-in" onSubmit={e => { e.preventDefault(); send(); }}>
        <textarea ref={input} className="in" rows={1} maxLength={1000} value={text} placeholder={`Message à ${partner.name}`} aria-label={`Message à ${partner.name}`}
          onChange={e => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 110)}px`; }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send(); } }} />
        <MicButton dict={dict} label="Dicter un message" />
        <button className="chat-send" type="submit" disabled={!text.trim()} aria-label="Envoyer">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" /></svg>
        </button>
      </form>
    </div>
  );
}
