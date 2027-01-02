import { on as shows } from '../../shared/features.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveSender } from './ChatExtras.jsx';
import { StoryHost } from './Stories.jsx';
import { later } from './lazy.jsx';
import LockScreen, { clearLock } from './Lock.jsx';
import FeteLayer from './Fete.jsx';
const YearGate = later(() => import('./YearGate.jsx'));
import CallLayer from './Call.jsx';
import { SosAlert } from './Sos.jsx';
import { setAccent } from './theme.js';
import { MOODS } from '../../shared/moods.js';
import { cover } from './filter.js';
import { api, getToken, setToken, money, fanfare, unlockAudio, store, eur, flushOutbox, outbox, setLooks, lookOf } from './lib.js';
const Auth = later(() => import('./Auth.jsx'));
const Pair = later(() => import('./Pair.jsx'));
import { ChatHub, MatchOverlay, InviteAccept } from './Circle.jsx';
const Welcome = later(() => import('./Welcome.jsx'));
import Main from './Main.jsx';
import { ThinkReceived, sendThink } from './Think.jsx';
import { startNative, stopNative, showTripLive } from './native.js';
import { radio } from './radio.js';
import { victoryFx } from './victory.js';
import { useFeedback } from './ui.jsx';
import { EffectLayer } from './Games.jsx';
import { chime } from './ringtones.js';
import { WelcomeGift, TransferClaim, AssistantHost, PaidReturn } from './Extras.jsx';

const MOOD_LABEL = Object.fromEntries(Object.entries(MOODS).map(([k, m]) => [k, `${m.emoji} ${m.label}`]));

// an invitation link (/i/CODE): kept until the person is signed in, then they are asked
if (typeof location !== 'undefined') {
  const m = /^\/i\/([A-Za-z0-9]{6,12})\/?$/.exec(location.pathname);
  if (m) { store.set('loove_invite', m[1].toUpperCase()); history.replaceState(null, '', '/'); }
  // a password reset link: start signed out, the reset screen takes over
  if (location.pathname === '/reset' && /[?&]t=/.test(location.search)) { store.set('dm_token', null); store.set('dm_state', null); }
}

// identifies this app's live connection, so going to the background is told apart from another open tab
const CONN = Math.random().toString(36).slice(2, 12);

// a friend's live position, patched in place
const friendAt = (st, id, location) => (st?.circle?.friends?.some(f => f.id === id) ? { ...st, circle: { ...st.circle, friends: st.circle.friends.map(f => (f.id === id ? { ...f, location } : f)) } } : st);

export default function App() {
  const [token, setTok] = useState(getToken());
  // /t/<code>: a QR code shown by the old phone signs this one in
  const [claim, setClaim] = useState(() => (/^\/t\/[\w-]{20,80}$/.test(location.pathname) ? location.pathname.slice(3) : null));
  // the last state seen on this phone is shown at once; fresh data replaces it as soon as the server answers
  const [state, setState] = useState(() => { const s = getToken() ? store.json('dm_state', null) : null; return s?.me?.id ? s : null; });
  const [fresh, setFresh] = useState(false);
  // no network at all (airplane mode, no signal): say it plainly, the app keeps working with what the phone has
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const on = () => setOffline(false), off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  const [waking, setWaking] = useState(false);
  const [error, setError] = useState('');
  // everyone has the full app (couple, friends, or alone for now); the couple screen opens on demand
  const [thinkEv, setThinkEv] = useState(null); // « X pense à toi »
  const [pairing, setPairing] = useState(() => !!new URLSearchParams(location.search).get('code')); // an invitation link opens the couple screen
  useEffect(() => { const on = () => setPairing(true); window.addEventListener('dm-pair', on); return () => window.removeEventListener('dm-pair', on); }, []);
  useEffect(() => { if (state?.partner) setPairing(false); }, [state?.partner?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const fb = useFeedback();
  const { toast, banner } = fb;
  setLooks(state?.circle?.looks); // frames and titles worn (seasons)
  // iPhone app: notifications through Apple, live trips on the lock screen
  useEffect(() => { if (state?.me?.id) startNative(); }, [state?.me?.id]);
  const liveShown = useRef(new Set());
  useEffect(() => {
    const me = state?.me?.id;
    for (const t of state?.circle?.trips || []) {
      if (t.status !== 'active' || t.by === me || liveShown.current.has(t.id)) continue;
      liveShown.current.add(t.id);
      const who = state.partner?.id === t.by ? state.partner.name : (state.circle?.friends || []).find(f => f.id === t.by)?.name || state.circle?.people?.[t.by]?.name || 'Ton proche';
      showTripLive(t, who);
    }
  }, [state?.circle?.trips]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (state?.me?.id && outbox.list().length) flushOutbox().then(n => n && toast(n > 1 ? `${n} messages envoyés` : 'Message envoyé', 'Écrits hors connexion, partis avec le réseau')); }, [state?.me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const inflight = useRef(null);
  const inflightCtl = useRef(null), inflightAt = useRef(0);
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

  /* a toast asked from anywhere (components without the toast function) */
  useEffect(() => { const h = e => toast(e.detail.t, e.detail.b || '', e.detail.k || ''); window.addEventListener('dm-toast', h); return () => window.removeEventListener('dm-toast', h); }, [toast]);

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
    const h = ev => {
      const e = { data: ev.data || ev.detail }; // the web notification (service worker) or the iPhone app's (APNs)
      if (e.data?.type !== 'open') return;
      if (e.data.kind === 'recap') window.dispatchEvent(new CustomEvent('dm-recap-open'));
      else if (e.data.kind === 'agenda' || e.data.kind === 'agenda_due') window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'agenda' } }));
      else if (e.data.kind === 'think') { /* opening the app is enough */ }
      else if (e.data.kind === 'moment' || e.data.kind === 'moment_shot') window.dispatchEvent(new CustomEvent('dm-go-tab', { detail: 'duo' }));
      else if (e.data.kind === 'ask_home') window.dispatchEvent(new CustomEvent('dm-ask-home', { detail: {} }));
      else if (e.data.kind === 'message') window.dispatchEvent(new CustomEvent('dm-chat', { detail: { conv: e.data.conv } }));
      else window.dispatchEvent(new CustomEvent('dm-open', { detail: { id: e.data.id, kind: e.data.kind, place: e.data.place } }));
    };
    navigator.serviceWorker?.addEventListener('message', h);
    window.addEventListener('dm-notif-open', h);
    return () => { navigator.serviceWorker?.removeEventListener('message', h); window.removeEventListener('dm-notif-open', h); };
  }, []);

  const logout = useCallback(() => { stopNative(); clearLock(); navigator.serviceWorker?.controller?.postMessage({ type: 'forget-api' }); setToken(null); store.set('dm_state', null); setTok(null); setState(null); }, []);
  useEffect(() => {
    window.addEventListener('dm-logout', logout);
    return () => window.removeEventListener('dm-logout', logout);
  }, [logout]);

  /* load the whole state; coalesce bursts of sync events into one extra request */
  // force: a tap on « Réessayer » (or the app coming back to front) drops a request that is still waiting
  // and starts a new one, so a request lost on the network can never block the app.
  const reload = useCallback(async (force) => {
    if (inflight.current && !(force === true && Date.now() - inflightAt.current > 4000)) { again.current = true; return inflight.current; }
    inflightCtl.current?.abort();
    const ctl = new AbortController();
    inflightCtl.current = ctl; inflightAt.current = Date.now();
    const mine = (async () => {
      try {
        do {
          again.current = false;
          let s = await api('GET', '/state', null, { signal: ctl.signal });
          // a cut-off answer must never replace the state: ask again, twice at most
          for (let k = 0; k < 2 && !s?.me?.id; k++) { await new Promise(r => setTimeout(r, 800)); s = await api('GET', '/state', null, { signal: ctl.signal }); }
          if (ctl.signal.aborted) return;
          if (!s?.me?.id) throw new Error('Réponse incomplète du serveur, réessaie dans un instant');
          // a live position received while this request was in flight must not be replaced by an older one
          const live = liveLoc.current;
          if (live?.location && s.partner && live.by === s.partner.id && s.partner.sharing
            && (!s.partner.location || Date.parse(s.partner.location.at) < Date.parse(live.location.at))) {
            s.partner = { ...s.partner, location: live.location };
          }
          setState(s);
          setAccent(s.couple?.accent || store.get('loove_accent') || 'rose');
          setFresh(true);
          setError('');
          try { const j = JSON.stringify(s); if (j.length < 1_500_000) store.set('dm_state', j); } catch { /* storage full */ }
        } while (again.current);
      } catch (e) {
        if (ctl.signal.aborted) return; // replaced by a newer request
        if (e.status !== 401) setError(e.message);
      } finally { if (inflight.current === mine) inflight.current = null; }
    })();
    inflight.current = mine;
    return mine;
  }, []);

  useEffect(() => { if (token) reload(); }, [token, reload]);
  // a sleeping server takes a while: say so instead of leaving people wondering
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!token || fresh) { setWaking(false); setStuck(false); return undefined; }
    const t = setTimeout(() => setWaking(true), 1500);
    // still nothing: ask again every 10 s, and after 45 s say so plainly (never an endless spinner)
    const again = setInterval(() => reload(Date.now() - inflightAt.current > 20_000 ? true : undefined), 10_000);
    const late = setTimeout(() => setStuck(true), 45_000);
    return () => { clearTimeout(t); clearInterval(again); clearTimeout(late); };
  }, [token, fresh, reload]);
  const stuckHelp = (
    <><b>Le serveur ne répond pas.</b> Vérifie ta connexion, puis réessaie.
      {location.host !== 'loove.onrender.com' && location.host.endsWith('onrender.com') ? ' Cette icône pointe vers l\'ancienne adresse : supprime-la et réinstalle Balisou depuis loove.onrender.com.' : ''}</>
  );

  /* live sync: Server-Sent Events, reconnecting, plus refresh when the app comes back to front */
  const stateRef = useRef(null);
  // what other screens need to know about me (stories: am I in a couple, who are my people), and « reload » from anywhere
  useEffect(() => {
    if (!state) return;
    const seen = new Map();
    for (const p of [state.partner, ...(state.circle?.friends || []), ...Object.values(state.circle?.people || {})]) if (p && p.id !== state.me.id && !seen.has(p.id)) seen.set(p.id, { id: p.id, name: p.name, avatarId: p.avatarId || null });
    window.__looveMe = state.me.id;
    window.__looveAdmin = !!state.me.admin;
    window.__looveWho = { couple: !!state.partner, people: [...seen.values()], owned: state.me.owned || [], minor: !!state.me.minor };
  }, [state]);
  useEffect(() => { const r = () => reload(); window.addEventListener('dm-reload', r); return () => window.removeEventListener('dm-reload', r); }, [reload]);
  // opening the app marks the moment for the collection (a night, a holiday, 11:11…): at start and when coming back, every 10 min at most
  const signedIn = !!state?.me?.id;
  useEffect(() => {
    if (!signedIn) return undefined;
    let last = 0;
    const visit = () => { if (document.hidden || Date.now() - last < 10 * 60e3) return; last = Date.now(); api('POST', '/collection/visit', {}).then(d => { if (d.fresh?.length) window.dispatchEvent(new CustomEvent('dm-collect', { detail: { n: d.fresh.length } })); }).catch(() => {}); };
    visit(); document.addEventListener('visibilitychange', visit);
    return () => document.removeEventListener('visibilitychange', visit);
  }, [signedIn]);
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
        if (ev.kind === 'location' && !ev.location) { // pause mode: the position is hidden at once
          if (liveLoc.current?.by === ev.by) liveLoc.current = null;
          setState(st => (st?.partner && ev.by === st.partner.id ? { ...st, partner: { ...st.partner, location: null } } : friendAt(st, ev.by, null)));
          reload();
          return;
        }
        if (ev.kind === 'location') { // live position: patched in place, no full reload
          if (ev.by === stateRef.current?.partner?.id) liveLoc.current = { by: ev.by, location: ev.location };
          setState(st => (st?.partner && ev.by === st.partner.id && ev.location ? { ...st, partner: { ...st.partner, sharing: true, location: ev.location } } : ev.location ? friendAt(st, ev.by, ev.location) : st));
          return;
        }
        if (ev.kind === 'message' && ev.message) { // chat: no full reload
          const st = stateRef.current;
          window.dispatchEvent(new CustomEvent('dm-msg', { detail: ev.message }));
          if (!st || ev.by === st.me.id) return;
          const conv = ev.conv || ev.message.conv;
          if (window.__looveChatOpen !== conv) {
            if (st.partner?.id === ev.by) chime(); // the duo's sound
            const c = st.circle || {};
            const v = (c.convs || []).find(x => x.id === conv);
            const who = (st.partner?.id === ev.by ? st.partner.name : null) || (c.friends || []).find(f => f.id === ev.by)?.name || c.people?.[ev.by]?.name || '';
            setState(s => (s ? { ...s, chat: { unread: (s.chat?.unread || 0) + 1 },
              circle: s.circle ? { ...s.circle, convs: (s.circle.convs || []).map(x => (x.id === conv ? { ...x, unread: (x.unread || 0) + 1, last: { from: ev.by, body: ev.message.body, at: ev.message.at } } : x)) } : s.circle } : s));
            toast(v?.kind === 'circle' ? `${v.emoji || '👥'} ${v.title} · ${who}` : `${who || v?.title || ''} 💬`, cover(ev.message.body, v?.kind || 'couple').length > 90 ? `${cover(ev.message.body, v?.kind || 'couple').slice(0, 88)}…` : cover(ev.message.body, v?.kind || 'couple'), '',
              () => window.dispatchEvent(new CustomEvent('dm-chat', { detail: { conv } })));
          }
          return;
        }
        if (ev.kind === 'message_read') {
          if (ev.by !== stateRef.current?.me.id) window.dispatchEvent(new CustomEvent('dm-msg-read', { detail: { at: ev.at, conv: ev.conv } }));
          return;
        }
        if (ev.kind === 'sos_live' && ev.pos) {
          setState(s => (s?.circle ? { ...s, circle: { ...s.circle, sos: (s.circle.sos || []).map(x => (x.id === ev.id ? { ...x, pos: ev.pos } : x)) } } : s));
          return;
        }
        if (ev.kind === 'battery' && ev.battery) {
          setState(s => {
            if (!s) return s;
            const patch = o => (o && o.by === ev.by && o.status === 'active' ? { ...o, battery: ev.battery } : o);
            return { ...s, partner: s.partner && s.partner.id === ev.by ? { ...s.partner, battery: ev.battery } : s.partner,
              circle: s.circle ? { ...s.circle, trips: (s.circle.trips || []).map(patch), sos: (s.circle.sos || []).map(patch) } : s.circle };
          });
          return;
        }
        if (ev.kind === 'list') { window.dispatchEvent(new CustomEvent('dm-list', { detail: { scope: ev.scope } })); return; }
        if (ev.kind === 'trip_live' && ev.trip) {
          setState(s => (s?.circle ? { ...s, circle: { ...s.circle, trips: (s.circle.trips || []).map(t => (t.id === ev.trip.id ? { ...t, ...ev.trip, watchers: t.watchers } : t)) } } : s));
          return;
        }
        if (ev.kind === 'think' && ev.by !== stateRef.current?.me.id) { setThinkEv({ by: ev.by, name: ev.name, at: Date.now() }); radio('think', { name: ev.name }); }
        if ((ev.kind === 'note' || ev.kind === 'note_found') && ev.id) setTimeout(() => {
          const st = stateRef.current, n = (st?.circle?.notes || []).find(x => x.id === ev.id), mine = st?.me?.id;
          if (!n) return;
          const nm = id => (st.partner?.id === id ? st.partner.name : (st.circle?.friends || []).find(f => f.id === id)?.name || 'Ton proche');
          const open = () => window.dispatchEvent(new CustomEvent('dm-note-open', { detail: n.id }));
          if (ev.kind === 'note' && n.to === mine && !n.openedAt) { toast(`💌 ${nm(n.from)} t'a caché un mot`, n.hint ? `Indice : ${n.hint}` : 'Il ne s\'ouvre que sur place', '', open); radio('note'); }
          if (ev.kind === 'note_found' && n.to === mine) { toast('💌 Tu as trouvé un mot caché !', `De ${nm(n.from)} : touche pour le lire`, '', open); open(); }
          if (ev.kind === 'note_found' && n.from === mine) toast(`${nm(n.to)} a trouvé ton mot caché 💌`, n.hint || n.body.slice(0, 60), '', open);
        }, 900);
        if (ev.kind === 'ask_home') window.dispatchEvent(new CustomEvent('dm-ask-home', { detail: { who: ev.who || [] } }));
        if (ev.kind === 'moment' || ev.kind === 'moment_shot' || ev.kind === 'moment_on') {
          window.dispatchEvent(new Event('dm-moment'));
          if (ev.kind === 'moment') { toast('📸 Montre-moi ! C\'est maintenant', '2 minutes pour montrer ce que tu fais', '', () => window.dispatchEvent(new CustomEvent('dm-go-tab', { detail: 'duo' }))); radio('moment'); }
        }
        if (ev.kind === 'agenda') { window.dispatchEvent(new Event('dm-agenda')); return; }
        if (ev.kind === 'agenda_due') { window.dispatchEvent(new Event('dm-agenda')); toast(ev.title, ev.body, '', () => window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'agenda' } }))); return; }
        if (ev.kind === 'coins') { window.dispatchEvent(new Event('dm-coins')); return; }
        // the live feed: a short banner for what my people just did (great pulls, stamps, companions)
        if (ev.kind === 'activity') { window.dispatchEvent(new CustomEvent('dm-activity', { detail: ev })); if (ev.text) toast(`${ev.icon || '⚡'} ${ev.text}`, '', '', () => window.dispatchEvent(new CustomEvent('dm-go-tab', { detail: 'duo' }))); return; }
        if (ev.kind === 'pet') { window.dispatchEvent(new Event('dm-pets')); return; }
        if (ev.kind === 'trade') { window.dispatchEvent(new Event('dm-trades')); window.dispatchEvent(new Event('dm-collect')); return; }
        if (ev.kind === 'message_game') { window.dispatchEvent(new CustomEvent('dm-msg-game', { detail: ev })); return; }
        if (ev.kind === 'game_turn' || ev.kind === 'attention') return; // the notification is enough
        if (ev.kind === 'transfer') { toast('📱 Ton compte est ouvert sur un nouveau téléphone', 'Si ce n\'est pas toi, change ton mot de passe'); return; }
        if (ev.kind === 'message_poll') { window.dispatchEvent(new CustomEvent('dm-msg-poll', { detail: ev })); return; }
        if (ev.kind === 'typing') { window.dispatchEvent(new CustomEvent('dm-typing', { detail: ev })); return; }
        if (ev.kind === 'playlist') { window.dispatchEvent(new CustomEvent('dm-playlist', { detail: ev })); return; }
        if (ev.kind === 'collect') { window.dispatchEvent(new CustomEvent('dm-collect', { detail: { n: (ev.ids || []).length } })); return; }
        if (ev.kind === 'pin') { window.dispatchEvent(new CustomEvent('dm-msg-pin', { detail: ev })); return; }
        if (ev.kind === 'live_pos') { window.dispatchEvent(new CustomEvent('dm-live-pos', { detail: ev })); return; }
        if (ev.kind === 'couple_since' || ev.kind === 'together') { reload(); if (ev.kind === 'together') toast(`💞 ${ev.days} jours ensemble !`, 'Une belle date à fêter'); return; }
        if (ev.kind === 'souvenir') { toast('📸 Un souvenir de ce jour', 'Il t\'attend dans tes stories', '', () => window.dispatchEvent(new Event('dm-souvenirs-open'))); return; }
        if (ev.kind === 'tier_up') { window.dispatchEvent(new Event('dm-tier')); reload(); return; }
        if (ev.kind === 'story' || ev.kind === 'story_like') { window.dispatchEvent(new CustomEvent('dm-story', { detail: ev })); if (ev.kind === 'story_like') { const st = stateRef.current; const nm = st?.partner?.id === ev.by ? st.partner.name : (st?.circle?.friends || []).find(f => f.id === ev.by)?.name; toast(`❤️ ${nm || 'Quelqu\'un'} a aimé ta story`); } return; }
        if (ev.kind === 'call_ring' || ev.kind === 'call_signal') { window.dispatchEvent(new CustomEvent('dm-call', { detail: ev })); return; }
        if (ev.kind === 'message_ttl') { window.dispatchEvent(new CustomEvent('dm-msg-ttl', { detail: ev })); return; }
        if (ev.kind === 'message_opened') { window.dispatchEvent(new CustomEvent('dm-msg-opened', { detail: ev })); return; }
        if (ev.kind === 'message_shot') { toast('📸 Capture d\'écran', 'de ton message à vue unique'); return; }
        if (ev.kind === 'message_react') {
          window.dispatchEvent(new CustomEvent('dm-msg-react', { detail: ev }));
          return;
        }
        if ((ev.kind === 'mission_nudge' && ev.to === stateRef.current?.me.id) || (ev.kind === 'mission_reveal' && ev.by !== stateRef.current?.me.id)) {
          const st = stateRef.current;
          const who = (st?.partner?.id === ev.by ? st.partner.name : null) || st?.circle?.friends?.find(f => f.id === ev.by)?.name || st?.circle?.people?.[ev.by]?.name || 'Ton duo';
          const m = (st?.missions || []).find(x => x.id === ev.id);
          const open = () => window.dispatchEvent(new CustomEvent('dm-open', { detail: ev.id }));
          if (ev.kind === 'mission_nudge') { toast(`${who} te relance 👀`, m?.title || 'Une mission t\'attend', '', open); radio('nudge', { name: who }); }
          else toast(`${who} a découvert ta mission mystère 🎁`, m?.title || '', '', open);
        }
        if (ev.kind === 'arrived' && ev.by !== stateRef.current?.me.id) {
          const st = stateRef.current;
          const who = (st?.partner?.id === ev.by ? st.partner.name : null) || st?.circle?.friends?.find(f => f.id === ev.by)?.name || st?.circle?.people?.[ev.by]?.name || 'Quelqu\'un';
          toast(`${who} est bien arrivé·e ✅`, `${ev.where ? `À ${ev.where} · ` : ''}📍 position GPS jointe`, '', ev.pos ? () => window.dispatchEvent(new CustomEvent('dm-focus-user', { detail: { id: ev.by, trip: { pos: ev.pos } } })) : undefined);
          return;
        }
        if (ev.kind === 'nickname' && ev.name && ev.by !== stateRef.current?.me.id) {
          const st = stateRef.current;
          const who = (st?.partner?.id === ev.by ? st.partner.name : null) || st?.circle?.friends?.find(f => f.id === ev.by)?.name || st?.circle?.people?.[ev.by]?.name || 'Quelqu\'un';
          toast('Nouveau surnom ✏️', `${who} vous a renommé${st?.me?.gender === 'f' ? 'e' : ''} en ${ev.name}`);
        }
        if (ev.kind === 'wall' && ev.by !== stateRef.current?.me.id && Date.now() - (window.__looveWallToast?.[ev.conv] || 0) > 120_000) {
          window.__looveWallToast = { ...(window.__looveWallToast || {}), [ev.conv]: Date.now() }; // one toast while they try several themes
          const st = stateRef.current;
          const who = (st?.partner?.id === ev.by ? st.partner.name : null) || st?.circle?.friends?.find(f => f.id === ev.by)?.name || 'Ton proche';
          toast(`${who} a changé le fond de votre discussion 🎨`, 'Ouvre la discussion pour le voir');
        }
        if (ev.kind === 'memory') window.dispatchEvent(new CustomEvent('dm-memory', { detail: { conv: ev.conv } }));
        if (ev.kind === 'presence') { // "en ligne" / "vu il y a…": patched in place
          setState(st => {
            if (!st) return st;
            const up = p => (p && p.id === ev.by ? ('driving' in ev && !('online' in ev) ? { ...p, driving: ev.driving } : { ...p, online: !!ev.online, seenAt: ev.seenAt || p.seenAt }) : p);
            const c = st.circle;
            return { ...st, partner: up(st.partner),
              circle: c ? { ...c, friends: (c.friends || []).map(up), people: Object.fromEntries(Object.entries(c.people || {}).map(([k, p]) => [k, up(p)])) } : c };
          });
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
      if (active) reload(true);
    };
    const online = () => reload(true);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', online);
    return () => {
      closed = true; es?.close(); clearTimeout(retry);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', online);
    };
  }, [token, room, reload, toast]);

  /* opened from a notification link (/?m=<mission>) */
  useEffect(() => {
    if (!state) return;
    const q = new URLSearchParams(location.search);
    if (q.get('chat') === '1') { const conv = q.get('conv') || undefined; history.replaceState(null, '', '/'); setTimeout(() => window.dispatchEvent(new CustomEvent('dm-chat', { detail: { conv } })), 80); }
  }, [!!state]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !!state?.partner;
  // the app opens on the copy kept on the phone, which may not have this (new) mission yet:
  // wait for it, or for the fresh data from the server, before opening it
  const linkMission = new URLSearchParams(location.search).get('m');
  const hasLinked = !!(linkMission && state?.missions?.some(x => x.id === linkMission));
  useEffect(() => {
    if (!ready) return;
    const q = new URLSearchParams(location.search);
    const id = q.get('m');
    let place = null;
    try { const p = JSON.parse(q.get('pl') || 'null'); if (p && Number.isFinite(p.lat) && Number.isFinite(p.lng)) place = { name: String(p.name || '').slice(0, 120), kind: String(p.kind || ''), lat: p.lat, lng: p.lng }; } catch { /* bad link */ }
    if (!id && !place) return;
    if (id && !place && !hasLinked && !fresh) return; // not there yet: try again with the next data
    history.replaceState(null, '', '/');
    setTimeout(() => window.dispatchEvent(new CustomEvent('dm-open', { detail: place ? { kind: 'place_alert', place } : { id } })), 50);
  }, [ready, hasLinked, fresh]);

  /* notifications from what the partner did */
  // friends, circles and activities: for everyone, with or without a couple
  const prevC = useRef(null);
  useEffect(() => {
    const before = prevC.current;
    prevC.current = state;
    if (!state?.circle || !before?.circle || before.me.id !== state.me.id) return;
    const me = state.me.id, c = state.circle, o = before.circle;
    const name = id => (state.partner?.id === id ? state.partner.name : null) || c.friends.find(f => f.id === id)?.name || c.people?.[id]?.name || 'Quelqu\'un';
    const openPeople = () => window.dispatchEvent(new CustomEvent('dm-people'));
    const oldF = new Set(o.friends.map(f => f.id));
    const oldR = new Set((o.requests || []).map(r => r.id));
    for (const r of c.requests || []) if (!oldR.has(r.id)) toast(`${r.name} veut t'ajouter 👋`, 'Accepte ou refuse dans Mes proches', '', openPeople);
    for (const f of c.friends) if (!oldF.has(f.id)) toast(`${f.name} a rejoint ton cercle 🎉`, 'Vous êtes amis sur Balisou : écris-lui !', '', openPeople);
    const nowG = new Set(c.circles.map(g => g.id));
    for (const g of o.circles) if (!nowG.has(g.id) && !window.__looveLeaving?.has(g.id)) toast(`Tu n'es plus dans le cercle ${g.emoji || '👥'} ${g.name}`, 'Un·e admin t\'a retiré·e', 'bad');
    const oldG = new Set(o.circles.map(g => g.id));
    for (const g of c.circles) if (!oldG.has(g.id)) toast(`Nouveau cercle ${g.emoji || '👥'} ${g.name}`, `${g.members.length} membres`, '', openPeople);
    const oldP = new Map((o.polls || []).map(p => [p.id, p]));
    for (const p of c.polls || []) {
      const g = c.circles.find(x => x.id === p.circleId);
      const pp = oldP.get(p.id);
      if (!pp && p.by !== me) toast(`${g?.emoji || '👥'} ${g?.name || 'Cercle'} · nouveau sondage 📊`, p.question, '', openPeople);
      else if (pp && pp.status === 'open' && p.status === 'closed') toast(`Sondage terminé 🎉`, `« ${p.options[p.winner]} » l'emporte : activité créée`, '', openPeople);
    }
    const oldT = new Map((o.trips || []).map(t => [t.id, t]));
    for (const t of c.trips || []) {
      if (t.by === me) continue;
      const pt = oldT.get(t.id);
      const home = t.dest.name === 'Maison';
      if (!pt && t.status === 'active') toast(`${name(t.by)} ${home ? 'rentre 🏠' : `part vers ${t.dest.name}`}`, t.etaAt ? `Arrivée vers ${new Date(t.etaAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Suis son trajet en direct');
      else if (pt && pt.status === 'active' && t.status === 'arrived') toast(`${name(t.by)} est bien arrivé·e ${home ? '🏠' : '📍'}`, `${home ? 'À la maison' : `À ${t.dest.name}`} · confirmé par GPS`);
      else if (pt && pt.status === 'active' && t.status === 'cancelled') toast(`${name(t.by)} a arrêté son trajet`, 'Arrivée non confirmée');
      else if (pt && pt.status === 'active' && t.status === 'expired') toast(`Arrivée de ${name(t.by)} non confirmée ⚠️`, 'Aucune position reçue sur place', 'bad');
      else if (pt && !pt.lost && t.lost) toast(`Trajet de ${name(t.by)} : signal perdu 📡`, 'Sa position n\'arrive plus');
    }
    for (const t of c.trips || []) {
      if (t.by !== me) continue;
      const pt = oldT.get(t.id);
      if (pt && pt.status === 'active' && t.status === 'arrived') toast('Bien arrivé·e ✅', 'Confirmé par GPS : tes proches sont prévenus');
      else if (pt && pt.status === 'active' && t.status === 'expired') toast('Ton trajet a expiré', 'Ton arrivée n\'a pas pu être confirmée', 'bad');
      else if (pt && !pt.lost && t.lost) toast('Position non reçue 📡', 'Garde Balisou ouverte jusqu\'à l\'arrivée');
    }
    const oldZ = new Map(((o.zones || {}).others || []).map(z => [z.id, z]));
    for (const z of (c.zones || {}).others || []) {
      const pz = oldZ.get(z.id);
      if (!pz || pz.inside === z.inside || pz.inside == null || z.since == null) continue;
      const at = { maison: 'à la maison', travail: 'au travail', sport: 'à la salle de sport', ecole: 'à l\'école', famille: 'chez sa famille' }[z.kind] || `à ${z.name}`;
      const from = { maison: 'la maison', travail: 'le travail', sport: 'la salle de sport', ecole: 'l\'école', famille: 'chez sa famille' }[z.kind] || z.name;
      toast(z.inside ? `${z.emoji} ${name(z.by)} est arrivé·e ${at}` : `${name(z.by)} a quitté ${from} ${z.emoji}`, 'Position GPS');
    }
    const oldS = new Map((o.sos || []).map(x => [x.id, x]));
    for (const x of c.sos || []) {
      const px = oldS.get(x.id);
      if (x.by === me) { if (px?.status === 'active' && x.status === 'expired') toast('Ton alerte SOS est terminée', 'Elle a duré une heure', 'bad'); continue; }
      if (px?.status === 'active' && x.status === 'ended') toast(x.mistake ? `Fausse alerte : ${name(x.by)} va bien` : `✅ ${name(x.by)} va bien`, x.mistake ? 'Le SOS a été lancé par erreur ✅' : 'L\'alerte SOS est terminée');
      else if (px?.status === 'active' && x.status === 'expired') toast(`Alerte SOS de ${name(x.by)} terminée`, 'Prends des nouvelles si tu n\'en as pas eu');
    }
    const oldA = new Map((o.activities || []).map(a => [a.id, a]));
    for (const a of c.activities || []) {
      const p = oldA.get(a.id);
      const where = a.to.kind === 'circle' ? `${c.circles.find(g => g.id === a.to.id)?.name || 'Cercle'} · ` : '';
      if (!p && a.by !== me) toast(`${where}${name(a.by)} te propose ${a.emoji || '🎉'}`, a.title, '', openPeople);
      else if (p && a.by === me) for (const [id, v] of Object.entries(a.answers)) if (id !== me && p.answers[id] !== v) toast(v === 'yes' ? `${name(id)} est partant·e ✓` : `${name(id)} ne peut pas`, a.title, v === 'yes' ? '' : 'bad');
      if (p && p.status === 'open' && a.status === 'cancelled' && a.by !== me) toast(`${name(a.by)} a annulé`, a.title, 'bad');
    }
  }, [state, toast]);

  const prev = useRef(null);
  useEffect(() => {
    if (!state?.me) { prev.current = null; return; }
    const before = prev.current;
    prev.current = state;
    if (!before || before.me.id !== state.me.id) return;
    const me = state.me.id;
    // missions now go between any two proches (couple or friends): the name of the other one
    const nameOf = id => (state.partner?.id === id ? state.partner.name : (state.circle?.friends || []).find(f => f.id === id)?.name || state.circle?.people?.[id]?.name || 'Ton duo');
    const old = new Map(before.missions.map(m => [m.id, m]));
    for (const m of state.missions) {
      const o = old.get(m.id);
      const pName = nameOf(m.fromUser === me ? m.toUser : m.fromUser);
      // the daily challenge taken up by my partner (I'll validate it); one I took myself is not a "new mission"
      if (!o && m.challengeTaken && m.fromUser === me) toast(`${pName} relève le défi du jour 🎯`, `${m.title} : tu valideras quand c'est fait`);
      else if (!o && m.challengeTaken && m.toUser === me) { /* mine */ }
      else if (!o && m.toUser === me) { toast(m.fromMood ? `Mission du cœur de ${pName} 💗` : m.bet ? `🎲 ${pName} te lance un pari` : `Nouvelle mission de ${pName}`, m.title, '', () => window.dispatchEvent(new CustomEvent('dm-open', { detail: m.id }))); radio(m.masked ? 'mystery' : m.bet ? 'bet' : 'mission', { name: pName, title: m.title }); }
      else if (o && o.status !== 'validated' && m.status === 'validated' && m.toUser === me) { banner('Mission réussie !', shows('scores') ? `${m.autoAt ? 'Arrivé·e sur place · ' : ''}+${money(m.points)}${m.bet ? ' (pari gagné : x2)' : ''} · ${m.title}` : m.title); fanfare(); setTimeout(() => radio('won', { points: money(m.points) }), 900); const lk = lookOf(me); victoryFx(lk.effect, lk.sound); }
      else if (o && o.status === 'open' && m.status === 'cancelled' && m.betLost && m.toUser === me) { toast(`Pari perdu 😬 −${money(m.points)}`, m.title, 'bad'); radio('betLost'); }
      else if (o && o.status === 'open' && m.status === 'cancelled' && m.betLost && m.fromUser === me) toast('Tu as gagné ton pari 😎', `${pName} n'a pas fait « ${m.title} » à temps`);
      else if (o && o.status === 'open' && m.status === 'done' && m.fromUser === me) { toast(`${pName} a terminé une mission`, `À valider : ${m.title}`, '', () => window.dispatchEvent(new CustomEvent('dm-open', { detail: m.id }))); radio('done', { name: pName, title: m.title }); }
      else if (o && o.status === 'done' && m.status === 'open' && m.toUser === me) toast(`${pName} n'a pas validé`, `${m.title} : encore un effort !`);
      else if (o && o.status !== 'cancelled' && m.status === 'cancelled' && m.cancelledBy !== me && !m.betLost) toast(`${pName} a annulé une mission`, m.title, 'bad');
      else if (o && o.status === 'open' && m.status === 'validated' && m.autoAt && m.fromUser === me) toast(`${pName} est arrivé·e sur place ✓`, `Mission réussie : ${m.title}`);
      // a reaction or a little note from my partner
      const ro = (o?.reactions || []).find(r => r.user !== me), rn = (m.reactions || []).find(r => r.user !== me);
      if (o && rn && (!ro || ro.emoji !== rn.emoji || ro.note !== rn.note)) toast(`${pName} a réagi ${rn.emoji || '💬'}`, rn.note ? `« ${rn.note} »` : m.title, '', () => window.dispatchEvent(new CustomEvent('dm-open', { detail: m.id })));
    }
    const pName = state.partner?.name || 'Ton duo'; // purchases and moods: the couple
    const oldP = new Set((before.purchases || []).map(p => p.id));
    for (const p of state.purchases || []) if (shows('recompenses') && !oldP.has(p.id) && p.seller === me) toast(`${pName} a débloqué une récompense`, p.title);
    // partner's mood of the day (when no mission came with it: that one has its own notice)
    const pid = Object.keys(state.moods || {}).find(id => id !== me);
    const om = before.moods?.[pid], nm = state.moods?.[pid];
    if (shows('humeur') && nm && (!om || om.at !== nm.at) && (!nm.missionId || nm.missionId === om?.missionId)) {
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
  }, [state, toast, banner]);

  let screen;
  if (claim) screen = <TransferClaim token={claim} onDone={t => { if (t) location.replace('/'); else setClaim(null); }} />;
  else if (!token) screen = <Auth onToken={t => { store.set('dm_state', null); setToken(t); setTok(t); }} />;
  else if (!state) {
    screen = (
      <main className="gate"><div className="card center">
        <div className="brand big">BALISOU</div>
        {error
          ? <><p className="err">{error}</p><div className="row"><button className="btn" onClick={() => reload(true)}>Réessayer</button><button className="btn ghost" onClick={logout}>Se déconnecter</button></div></>
          : stuck ? <><p className="muted">{stuckHelp}</p><div className="row"><button className="btn" onClick={() => reload(true)}>Réessayer</button></div></>
            : <p className="muted"><span className="dotpulse" /> {waking ? 'Réveil du serveur… (jusqu\'à une minute après une longue pause)' : 'Chargement…'}</p>}
      </div></main>
    );
  } else if (pairing && !state.partner) {
    // forming a couple: opened from the app, and left the same way
    screen = <Pair state={state} reload={reload} logout={logout} onSolo={() => setPairing(false)} />;
  } else screen = <Main state={state} reload={reload} logout={logout} fb={fb} />;

  return (
    <>
      {screen}
      {state && <ChatHub state={state} reload={reload} toast={toast} />}
      {state && <Welcome key={state.me.id} state={state} reload={reload} hold={pairing && !state.partner} />}
      {state && <MatchOverlay state={state} reload={reload} toast={toast} />}
      {state && <InviteAccept state={state} reload={reload} toast={toast} />}
      {state && <SosAlert state={state} />}
      {state && !state.me.birthYear && <YearGate me={state.me} reload={reload} onLogout={logout} />}
      {state && <FeteLayer />}
      {state && <LiveSender />}
      {state && <StoryHost me={state.me} toast={toast} />}
      {state && <CallLayer who={id => (state.partner?.id === id ? state.partner : (state.circle?.friends || []).find(f => f.id === id) || Object.values(state.circle?.people || {}).find(p => p.id === id))} />}
      {state && <LockScreen onForgot={logout} />}
      {state && <EffectLayer />}
      {state && <AssistantHost />}
      {state && <PaidReturn />}
      {state && <WelcomeGift me={state.me} k={(state.partner ? 1 : 0) + (state.circle?.friends?.length || 0)} />}
      {thinkEv && <ThinkReceived key={thinkEv.at} ev={thinkEv} onClose={() => setThinkEv(null)} onBack={() => { const e = thinkEv; setThinkEv(null); sendThink({ id: e.by }).then(() => toast(`💓 Renvoyé à ${e.name}`), err => toast(err.message, '', 'bad')); }} />}
      {state && offline ? (
        <div className="waking offline" role="status">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M5 12.9a10 10 0 0 1 4.6-2.5M15.5 10.6A10 10 0 0 1 19 12.9M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" /></svg>
          <span><b>Hors connexion.</b> La carte et tes dernières données restent là ; tout se met à jour au retour du réseau.</span>
        </div>
      ) : state && waking && !fresh && (stuck || error
        ? <div className="waking stuck" role="alert"><span>{error && !stuck ? error : stuckHelp}</span><button className="btn sm" onClick={() => reload(true)}>Réessayer</button></div>
        : <div className="waking" role="status"><span className="dotpulse" /> Réveil du serveur… tes dernières données s'affichent en attendant</div>)}
      {fb.view}
    </>
  );
}
