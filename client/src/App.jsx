import { useCallback, useEffect, useRef, useState } from 'react';
import { MOODS } from '../../shared/moods.js';
import { api, getToken, setToken, money, fanfare, unlockAudio, store, eur } from './lib.js';
import Auth from './Auth.jsx';
import Pair from './Pair.jsx';
import Main from './Main.jsx';
import { useFeedback } from './ui.jsx';

const MOOD_LABEL = Object.fromEntries(Object.entries(MOODS).map(([k, m]) => [k, `${m.emoji} ${m.label}`]));

// identifies this app's live connection, so going to the background is told apart from another open tab
const CONN = Math.random().toString(36).slice(2, 12);

export default function App() {
  const [token, setTok] = useState(getToken());
  // the last state seen on this phone is shown at once; fresh data replaces it as soon as the server answers
  const [state, setState] = useState(() => (getToken() ? store.json('dm_state', null) : null));
  const [fresh, setFresh] = useState(false);
  const [waking, setWaking] = useState(false);
  const [error, setError] = useState('');
  const fb = useFeedback();
  const { toast, banner } = fb;
  const inflight = useRef(null);
  const liveLoc = useRef(null);
  const again = useRef(false);

  /* public settings (map tiles) */
  const [, setConfig] = useState(null);
  useEffect(() => {
    // also checks, each time the app comes back to the front, whether a newer version is online
    let told = false;
    const check = () => fetch('/api/config', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(c => {
      if (!c) return;
      setConfig(c);
      if (!told && c.build && typeof __BUILD_ID__ !== 'undefined' && c.build !== __BUILD_ID__) { told = true; window.dispatchEvent(new Event('dm-update')); }
    }).catch(() => {});
    check();
    const vis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', vis);
    const t = setInterval(check, 10 * 60_000);
    return () => { document.removeEventListener('visibilitychange', vis); clearInterval(t); };
  }, []);

  /* audio can only start after a tap: unlock it on the first one */
  // iPhone Safari only counts the END of a touch (touchend / pointerup / click) as permission to play sound
  useEffect(() => {
    const evs = ['touchend', 'pointerup', 'click', 'keydown'];
    const u = () => { if (unlockAudio()) evs.forEach(e => window.removeEventListener(e, u, true)); };
    evs.forEach(e => window.addEventListener(e, u, true));
    return () => evs.forEach(e => window.removeEventListener(e, u, true));
  }, []);

  /* a new version of the app was deployed */
  useEffect(() => {
    const h = () => toast('Nouvelle version disponible', 'Toucher pour recharger', '', async () => {
      try { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); } catch { /* ignore */ }
      location.reload();
    });
    window.addEventListener('dm-update', h);
    return () => window.removeEventListener('dm-update', h);
  }, [toast]);

  /* a tapped lock-screen notification asks the app to open a mission */
  useEffect(() => {
    const h = e => {
      if (e.data?.type !== 'open') return;
      if (e.data.kind === 'message') window.dispatchEvent(new Event('dm-chat'));
      else window.dispatchEvent(new CustomEvent('dm-open', { detail: { id: e.data.id, kind: e.data.kind, place: e.data.place } }));
    };
    navigator.serviceWorker?.addEventListener('message', h);
    return () => navigator.serviceWorker?.removeEventListener('message', h);
  }, []);

  const logout = useCallback(() => { setToken(null); store.set('dm_state', null); setTok(null); setState(null); }, []);
  useEffect(() => {
    window.addEventListener('dm-logout', logout);
    return () => window.removeEventListener('dm-logout', logout);
  }, [logout]);

  /* load the whole state; coalesce bursts of sync events into one extra request */
  const reload = useCallback(async () => {
    if (inflight.current) { again.current = true; return inflight.current; }
    inflight.current = (async () => {
      try {
        do {
          again.current = false;
          const s = await api('GET', '/state');
          // a live position received while this request was in flight must not be replaced by an older one
          const live = liveLoc.current;
          if (live && s.partner && live.by === s.partner.id && s.partner.sharing
            && (!s.partner.location || Date.parse(s.partner.location.at) < Date.parse(live.location.at))) {
            s.partner = { ...s.partner, location: live.location };
          }
          setState(s);
          setFresh(true);
          setError('');
          try { const j = JSON.stringify(s); if (j.length < 1_500_000) store.set('dm_state', j); } catch { /* storage full */ }
        } while (again.current);
      } catch (e) {
        if (e.status !== 401) setError(e.message);
      } finally { inflight.current = null; }
    })();
    return inflight.current;
  }, []);

  useEffect(() => { if (token) reload(); }, [token, reload]);
  // a sleeping server takes a while: say so instead of leaving people wondering
  useEffect(() => {
    if (!token || fresh) { setWaking(false); return; }
    const t = setTimeout(() => setWaking(true), 1500);
    return () => clearTimeout(t);
  }, [token, fresh]);

  /* live sync: Server-Sent Events, reconnecting, plus refresh when the app comes back to front */
  const stateRef = useRef(null);
  stateRef.current = state;
  const room = state ? (state.couple?.id || 'solo') : null;
  useEffect(() => {
    if (!token || !room) return;
    let es, retry, closed = false;
    const open = () => {
      es = new EventSource(`/api/stream?token=${encodeURIComponent(token)}&c=${CONN}&hidden=${document.visibilityState === 'visible' ? 0 : 1}`);
      es.addEventListener('open', () => reload());
      es.addEventListener('sync', e => {
        let ev = {};
        try { ev = JSON.parse(e.data); } catch { /* ignore */ }
        if (ev.kind === 'location') { // live position: patched in place, no full reload
          liveLoc.current = { by: ev.by, location: ev.location };
          setState(st => (st?.partner && ev.by === st.partner.id && ev.location ? { ...st, partner: { ...st.partner, sharing: true, location: ev.location } } : st));
          return;
        }
        if (ev.kind === 'message' && ev.message) { // chat: no full reload
          const st = stateRef.current;
          window.dispatchEvent(new CustomEvent('dm-msg', { detail: ev.message }));
          if (!st?.partner || ev.by === st.me.id) return;
          if (!window.__looveChatOpen) {
            setState(s => (s ? { ...s, chat: { unread: (s.chat?.unread || 0) + 1 } } : s));
            toast(`${st.partner.name} 💬`, ev.message.body.length > 90 ? `${ev.message.body.slice(0, 88)}…` : ev.message.body, '', () => window.dispatchEvent(new Event('dm-chat')));
          }
          return;
        }
        if (ev.kind === 'message_read') {
          if (ev.by !== stateRef.current?.me.id) window.dispatchEvent(new CustomEvent('dm-msg-read', { detail: { at: ev.at } }));
          return;
        }
        if (ev.kind === 'presence') { // "en ligne" / "vu il y a…": patched in place
          setState(st => (st?.partner && ev.by === st.partner.id ? { ...st, partner: { ...st.partner, online: !!ev.online, seenAt: ev.seenAt || st.partner.seenAt } } : st));
          return;
        }
        if (ev.kind === 'place_alert') { // someone stayed 5 min somewhere: tell the partner, reassure the one who is there
          const st = stateRef.current;
          if (!st?.partner || !ev.place) return;
          if (ev.by === st.me.id) toast(`${st.partner.name} sait que tu es là 😉`, `${ev.place.name} · depuis 5 min`);
          else toast(ev.title || `${st.partner.name} est au ${ev.place.name}`, ev.body || '', '', () => window.dispatchEvent(new CustomEvent('dm-open', { detail: { kind: 'place_alert', place: ev.place } })));
          return;
        }
        if (ev.kind === 'reminder') {
          const m = stateRef.current?.missions.find(x => x.id === ev.id);
          if (m && m.toUser === stateRef.current.me.id) toast('Plus qu\'une heure !', m.title, '', () => window.dispatchEvent(new CustomEvent('dm-open', { detail: m.id })));
          return;
        }
        reload();
      });
      es.onerror = () => {
        if (es.readyState === EventSource.CLOSED && !closed) { clearTimeout(retry); retry = setTimeout(open, 4000); }
      };
    };
    open();
    const vis = () => {
      const active = document.visibilityState === 'visible';
      // tell the partner at once that the app went to the background or came back
      fetch('/api/presence', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ c: CONN, active }) }).catch(() => {});
      if (active) reload();
    };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', reload);
    return () => {
      closed = true; es?.close(); clearTimeout(retry);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', reload);
    };
  }, [token, room, reload, toast]);

  /* opened from a notification link (/?m=<mission>) */
  const ready = !!state?.partner;
  useEffect(() => {
    if (!ready) return;
    const q = new URLSearchParams(location.search);
    const id = q.get('m');
    let place = null;
    try { const p = JSON.parse(q.get('pl') || 'null'); if (p && Number.isFinite(p.lat) && Number.isFinite(p.lng)) place = { name: String(p.name || '').slice(0, 120), kind: String(p.kind || ''), lat: p.lat, lng: p.lng }; } catch { /* bad link */ }
    if (q.get('chat') === '1') { history.replaceState(null, '', '/'); setTimeout(() => window.dispatchEvent(new Event('dm-chat')), 50); return; }
    if (!id && !place) return;
    history.replaceState(null, '', '/');
    setTimeout(() => window.dispatchEvent(new CustomEvent('dm-open', { detail: place ? { kind: 'place_alert', place } : { id } })), 50);
  }, [ready]);

  /* notifications from what the partner did */
  const prev = useRef(null);
  useEffect(() => {
    if (!state?.partner) { prev.current = null; return; }
    const before = prev.current;
    prev.current = state;
    if (!before || before.me.id !== state.me.id) return;
    const me = state.me.id, pName = state.partner.name;
    const old = new Map(before.missions.map(m => [m.id, m]));
    for (const m of state.missions) {
      const o = old.get(m.id);
      if (!o && m.toUser === me) toast(m.fromMood ? `Mission du cœur de ${pName} 💗` : `Nouvelle mission de ${pName}`, m.title, '', () => window.dispatchEvent(new CustomEvent('dm-open', { detail: m.id })));
      else if (o && o.status !== 'validated' && m.status === 'validated' && m.toUser === me) { banner('Mission réussie !', `${m.autoAt ? 'Arrivé·e sur place · ' : ''}+${money(m.points)} · ${m.title}`); fanfare(); }
      else if (o && o.status === 'open' && m.status === 'done' && m.fromUser === me) toast(`${pName} a terminé une mission`, `À valider : ${m.title}`, '', () => window.dispatchEvent(new CustomEvent('dm-open', { detail: m.id })));
      else if (o && o.status === 'done' && m.status === 'open' && m.toUser === me) toast(`${pName} n'a pas validé`, `${m.title} : encore un effort !`);
      else if (o && o.status !== 'cancelled' && m.status === 'cancelled' && m.cancelledBy !== me) toast(`${pName} a annulé une mission`, m.title, 'bad');
      else if (o && o.status === 'open' && m.status === 'validated' && m.autoAt && m.fromUser === me) toast(`${pName} est arrivé·e sur place ✓`, `Mission réussie : ${m.title}`);
      // a reaction or a little note from my partner
      const ro = (o?.reactions || []).find(r => r.user !== me), rn = (m.reactions || []).find(r => r.user !== me);
      if (o && rn && (!ro || ro.emoji !== rn.emoji || ro.note !== rn.note)) toast(`${pName} a réagi ${rn.emoji || '💬'}`, rn.note ? `« ${rn.note} »` : m.title, '', () => window.dispatchEvent(new CustomEvent('dm-open', { detail: m.id })));
    }
    const oldP = new Set(before.purchases.map(p => p.id));
    for (const p of state.purchases) if (!oldP.has(p.id) && p.seller === me) toast(`${pName} a débloqué une récompense`, p.title);
    // partner's mood of the day (when no mission came with it: that one has its own notice)
    const pid = Object.keys(state.moods || {}).find(id => id !== me);
    const om = before.moods?.[pid], nm = state.moods?.[pid];
    if (nm && (!om || om.at !== nm.at) && (!nm.missionId || nm.missionId === om?.missionId)) {
      toast(`Humeur de ${pName} aujourd'hui`, nm.mood === 'other' ? `✏️ « ${nm.note} »` : `${MOOD_LABEL[nm.mood] || ''}`);
    }
    // dates
    const oldD = new Map((before.dates || []).map(d => [d.id, d]));
    const openBrief = () => window.dispatchEvent(new Event('dm-brief'));
    for (const d of state.dates || []) {
      const o = oldD.get(d.id);
      if (!o && d.to === me && d.status === 'pending') toast(`${pName} te propose un rendez-vous 💘`, d.place, '', openBrief);
      else if (o && o.status === 'pending' && d.status === 'accepted' && d.from === me) { toast(`${pName} a accepté ✓`, `Rendez-vous : ${d.place}`); fanfare(); }
      else if (o && o.status === 'pending' && d.status === 'declined' && d.from === me) toast(`${pName} ne peut pas`, d.place, 'bad');
      else if (o && o.status !== 'cancelled' && d.status === 'cancelled') toast('Rendez-vous annulé', d.place, 'bad');
    }
    // services
    const oldO = new Map((before.offers || []).map(o => [o.id, o]));
    for (const o of state.offers || []) {
      const p = oldO.get(o.id);
      if (!p && o.to === me && o.status === 'pending') { toast(o.place ? `${pName} passe à « ${o.place.name} »` : `${pName} te rend un service`, `Tu veux ${o.what} ?`, '', openBrief); continue; }
      if (!p || p.status === o.status) continue;
      if (o.from === me && o.status === 'accepted') { toast(`${pName} dit oui 🥰`, o.reply ? `Sa commande : ${o.reply}` : o.what, '', openBrief); fanfare(); }
      else if (o.from === me && o.status === 'declined') toast(`${pName} passe son tour`, `Merci quand même pour ${o.what} 💕`);
      else if (o.to === me && o.status === 'bought') toast(`${pName} a ta commande 🎁`, o.reply || o.what);
      else if (o.status === 'cancelled' && p.status !== 'cancelled') toast(`${pName} a annulé`, o.what, 'bad');
    }
    // money: a transfer for me, a transfer sent, confirmed or refused by my partner
    const oldT = new Map((before.wallet?.tx || []).map(t => [t.id, t]));
    const openWallet = () => window.dispatchEvent(new Event('dm-wallet'));
    for (const t of state.wallet?.tx || []) {
      const o = oldT.get(t.id);
      const iReceive = t.kind === 'credit' ? t.owner === me : (t.kind === 'withdraw' && t.by !== me);
      const amt = eur(t.amount), what = t.note ? ` · ${t.note}` : '';
      if (t.by === me) { // something I started: my partner answered
        if (o && o.status === 'pending' && t.status === 'approved') toast(`${pName} a bien reçu ${amt} ✓`, t.kind === 'credit' ? `C'est dans sa cagnotte${what}` : 'Retour confirmé');
        else if (o && o.status === 'pending' && t.status === 'refused') toast(`${pName} n'a pas reçu ${amt}`, 'Vérifie ton paiement', 'bad', openWallet);
        continue;
      }
      if (iReceive && t.status === 'pending') {
        if (!o && !t.missionId) toast(t.kind === 'credit' ? `${pName} t'envoie ${amt}` : `${pName} te rend ${amt}`, 'Confirme quand l\'argent est arrivé', '', openWallet);
        else if (o && !o.sentAt && t.sentAt) toast(`${pName} t'a envoyé ${amt}`, 'Vérifie ton compte et confirme', '', openWallet);
      }
      if (!o && t.kind === 'spend' && !t.missionId) toast(`${pName} a utilisé sa cagnotte`, `${amt}${what}`);
    }
  }, [state, toast, banner]);

  let screen;
  if (!token) screen = <Auth onToken={t => { store.set('dm_state', null); setToken(t); setTok(t); }} />;
  else if (!state) {
    screen = (
      <main className="gate"><div className="card center">
        <div className="brand big">LOOVE</div>
        {error
          ? <><p className="err">{error}</p><div className="row"><button className="btn" onClick={reload}>Réessayer</button><button className="btn ghost" onClick={logout}>Se déconnecter</button></div></>
          : <p className="muted"><span className="dotpulse" /> {waking ? 'Réveil du serveur… (jusqu\'à une minute après une longue pause)' : 'Chargement…'}</p>}
      </div></main>
    );
  } else if (!state.couple || !state.partner) screen = <Pair state={state} reload={reload} logout={logout} />;
  else screen = <Main state={state} reload={reload} logout={logout} fb={fb} />;

  return (
    <>
      {screen}
      {state && waking && !fresh && <div className="waking" role="status"><span className="dotpulse" /> Réveil du serveur… tes dernières données s'affichent en attendant</div>}
      {fb.view}
    </>
  );
}
