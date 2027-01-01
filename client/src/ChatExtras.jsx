import { on as shows } from '../../shared/features.js';
import { useEffect, useRef, useState } from 'react';
import { api } from './lib.js';

/* ---------- days together: the Balisou rings with the number of days on them ---------- */
export function daysSince(date) {
  if (!date) return null;
  const [y, m, d] = String(date).split('-').map(Number);
  const now = new Date();
  const n = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 864e5);
  return n >= 0 ? n : null;
}
// years, months, days in the app's language (the translator can't rebuild these sentences)
const UNITS = {
  fr: { y: ['an', 'ans'], m: ['mois', 'mois'], d: ['jour', 'jours'], and: 'et' },
  en: { y: ['year', 'years'], m: ['month', 'months'], d: ['day', 'days'], and: 'and' },
  es: { y: ['año', 'años'], m: ['mes', 'meses'], d: ['día', 'días'], and: 'y' },
  el: { y: ['χρόνος', 'χρόνια'], m: ['μήνας', 'μήνες'], d: ['μέρα', 'μέρες'], and: 'και' },
  ar: { y: ['سنة', 'سنوات'], m: ['شهر', 'أشهر'], d: ['يوم', 'أيام'], and: 'و' },
};
const U = () => UNITS[document.documentElement.lang?.slice(0, 2)] || UNITS.fr;
const unit = (n, k) => `${n} ${U()[k][n > 1 ? 1 : 0]}`;
/** « 1 an, 3 mois et 12 jours » */
export function togetherLabel(date) {
  if (!date) return '';
  const [y, m, d] = String(date).split('-').map(Number);
  const now = new Date();
  let yy = now.getFullYear() - y, mm = now.getMonth() + 1 - m, dd = now.getDate() - d;
  if (dd < 0) { mm--; dd += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
  if (mm < 0) { yy--; mm += 12; }
  const p = [];
  if (yy) p.push(unit(yy, 'y'));
  if (mm) p.push(unit(mm, 'm'));
  if (dd || !p.length) p.push(unit(dd, 'd'));
  return p.length > 1 ? `${p.slice(0, -1).join(', ')} ${U().and} ${p[p.length - 1]}` : p[0];
}
/** The next round date: 100, 200… days, 1, 2… years */
export function nextRound(date) {
  const n = daysSince(date);
  if (n == null) return null;
  const [y, m, d] = String(date).split('-').map(Number);
  const cands = [];
  for (let k = 1; k <= 60; k++) cands.push({ n: k * 100, label: unit(k * 100, 'd') });
  for (let k = 1; k <= 60; k++) { const t = Date.UTC(y + k, m - 1, d), nn = Math.round((t - Date.UTC(y, m - 1, d)) / 864e5); cands.push({ n: nn, label: unit(k, 'y') }); }
  const next = cands.filter(c => c.n > n).sort((a, b) => a.n - b.n)[0];
  return next ? { ...next, in: next.n - n } : null;
}

/** the same rings for a friend streak (gold), with ⏳ when it ends tonight */
export function StreakBadge({ streak, size = 'sm' }) {
  if (!shows('scores')) return null;
  if (!streak || streak.n < 2) return null;
  return <LooveDays n={streak.n} size={size} kind="streak" risk={streak.risk} label={`Série de ${streak.n} jours${streak.risk ? ', elle s\'arrête à minuit' : ''}`} />;
}
export function LooveDays({ date, n: given = null, size = 'sm', label = true, kind = 'couple', risk = false }) {
  const n = given ?? daysSince(date);
  if (n == null) return null;
  const big = n >= 1000;
  return (
    <span className={`loove-days ${size} ${kind}${kind === 'couple' && n > 0 && (n % 100 === 0 || n % 365 === 0) ? ' party' : ''}${risk ? ' risk' : ''}`} title={typeof label === 'string' ? label : `${n} jours ensemble`} aria-label={label ? (typeof label === 'string' ? label : `${n} jours ensemble`) : undefined} data-testid={kind === 'streak' ? 'streak' : 'loove-days'}>
      <svg viewBox="0 0 44 28" aria-hidden="true">
        <defs>
          <linearGradient id={`ldp-${kind}`} x1="0" x2="1">{kind === 'streak' ? <><stop offset="0" stopColor="#ffb347" /><stop offset="1" stopColor="#ff7a2d" /></> : <><stop offset="0" stopColor="#ff3d8b" /><stop offset="1" stopColor="#ff7ab3" /></>}</linearGradient>
          <linearGradient id={`ldc-${kind}`} x1="0" x2="1">{kind === 'streak' ? <><stop offset="0" stopColor="#ffe066" /><stop offset="1" stopColor="#ffb347" /></> : <><stop offset="0" stopColor="#2ee6ff" /><stop offset="1" stopColor="#7c5cff" /></>}</linearGradient>
        </defs>
        <circle cx="15" cy="14" r="10.5" fill="none" stroke={`url(#ldp-${kind})`} strokeWidth="3.4" />
        <circle cx="29" cy="14" r="10.5" fill="none" stroke={`url(#ldc-${kind})`} strokeWidth="3.4" />
        <path d="M22 5.6a10.5 10.5 0 0 1 0 16.8" fill="none" stroke={`url(#ldp-${kind})`} strokeWidth="3.4" />
      </svg>
      <b className={big ? 'big' : ''}>{n}</b>
      {risk && <i className="ld-risk" aria-hidden="true">⏳</i>}
    </span>
  );
}

/* ---------- « … écrit » ---------- */
// mine: a light signal while I type (every 2.5 s at most), « stopped » when the box empties or the message leaves
export function useTypingSignal(convId) {
  const last = useRef(0), on = useRef(false);
  const ping = text => {
    const now = Date.now();
    if (!text.trim()) { if (on.current) { on.current = false; api('POST', '/typing', { conv: convId, on: false }).catch(() => {}); } return; }
    if (now - last.current < 2500) return;
    last.current = now; on.current = true;
    api('POST', '/typing', { conv: convId }).catch(() => {});
  };
  const stop = () => { if (on.current) { on.current = false; last.current = 0; api('POST', '/typing', { conv: convId, on: false }).catch(() => {}); } };
  return { ping, stop };
}
// theirs: who is typing in this conversation right now (gone after 6 s without news, or when their message arrives)
export function useTypers(convId, meId) {
  const [who, setWho] = useState({});
  useEffect(() => {
    const on = e => {
      const ev = e.detail;
      if (ev.conv !== convId || ev.by === meId) return;
      setWho(w => { const n = { ...w }; if (ev.on === false) delete n[ev.by]; else n[ev.by] = Date.now() + 6000; return n; });
    };
    const msg = e => { const m = e.detail; if (m?.conv === convId) setWho(w => { if (!w[m.from]) return w; const n = { ...w }; delete n[m.from]; return n; }); };
    const t = setInterval(() => setWho(w => { const now = Date.now(); const k = Object.keys(w).filter(x => w[x] < now); if (!k.length) return w; const n = { ...w }; k.forEach(x => delete n[x]); return n; }), 1000);
    window.addEventListener('dm-typing', on); window.addEventListener('dm-msg', msg);
    return () => { clearInterval(t); window.removeEventListener('dm-typing', on); window.removeEventListener('dm-msg', msg); };
  }, [convId, meId]);
  return Object.keys(who);
}
export function TypingDots({ names }) {
  if (!names.length) return null;
  const txt = names.length === 1 ? `${names[0]} écrit` : `${names.length} personnes écrivent`;
  return (
    <div className="chat-row them typing-row" role="status" aria-label={txt} data-testid="typing">
      <div className="msg typing"><span className="dots" aria-hidden="true"><i /><i /><i /></span><small>{txt}</small></div>
    </div>
  );
}

/* ---------- pinned messages: a bar under the header; a tap goes to the message, the next tap to the next one ---------- */
export function PinnedBar({ pinned, onGo }) {
  const [i, setI] = useState(0);
  if (!pinned?.length) return null;
  const k = i % pinned.length, m = pinned[k];
  const txt = m.live ? '📍 Position en direct' : m.media?.kind === 'photo' && !m.body ? '📷 Photo' : m.media?.kind === 'voice' ? '🎤 Message vocal' : m.body;
  return (
    <button type="button" className="pin-bar" onClick={() => { onGo(m); setI(x => x + 1); }} data-testid="pin-bar" aria-label={`Message épinglé${pinned.length > 1 ? ` ${k + 1} sur ${pinned.length}` : ''} : ${txt}. Toucher pour y aller`}>
      <span className="pin-ticks" aria-hidden="true">{pinned.map((p, j) => <i key={p.id} className={j === k ? 'on' : ''} />)}</span>
      <span className="pin-ico" aria-hidden="true">📌</span>
      <span className="pin-tx"><small>Épinglé{pinned.length > 1 ? ` · ${k + 1}/${pinned.length}` : ''}</small><b>{txt}</b></span>
    </button>
  );
}

/* ---------- live location ---------- */
export const herePos = () => {
  const h = window.__looveHere;
  if (h && Date.now() - h.at < 2 * 60e3) return Promise.resolve({ lat: h.lat, lng: h.lng });
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise(ok => navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }));
};
const LIVE_KEY = 'loove_live';
const liveList = () => { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || '[]').filter(x => Date.parse(x.until) > Date.now()); } catch { return []; } };
export function rememberLive(id, until) {
  try { localStorage.setItem(LIVE_KEY, JSON.stringify([...liveList().filter(x => x.id !== id), { id, until }])); } catch { /* private mode */ }
  window.dispatchEvent(new Event('dm-live-mine'));
}
export function forgetLive(id) {
  try { localStorage.setItem(LIVE_KEY, JSON.stringify(liveList().filter(x => x.id !== id))); } catch { /* private mode */ }
  window.dispatchEvent(new Event('dm-live-mine'));
}
const metres = (a, b) => { const R = 6371000, r = x => (x * Math.PI) / 180, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
/** Mounted once in the app: while one of my live shares runs, my position goes to it (every 20 s, or after 25 m). */
export function LiveSender() {
  const [list, setList] = useState(liveList);
  useEffect(() => { const r = () => setList(liveList()); window.addEventListener('dm-live-mine', r); const t = setInterval(r, 30000); return () => { window.removeEventListener('dm-live-mine', r); clearInterval(t); }; }, []);
  const on = list.length > 0;
  useEffect(() => {
    if (!on || !navigator.geolocation) return undefined;
    let last = null, lastAt = 0;
    const send = pos => {
      const now = Date.now();
      if (last && now - lastAt < 20000 && metres(last, pos) < 25) return;
      last = pos; lastAt = now;
      for (const x of liveList()) api('POST', `/messages/${x.id}/live`, pos).catch(e => { if (/terminé|introuvable/i.test(e.message)) forgetLive(x.id); });
    };
    const w = navigator.geolocation.watchPosition(p => send({ lat: p.coords.latitude, lng: p.coords.longitude }), () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
    return () => navigator.geolocation.clearWatch(w);
  }, [on]);
  return null;
}
// a small map made of 4 OpenStreetMap squares, the point in the middle
function tilesFor(lat, lng, z = 15) {
  const n = 2 ** z, x = ((lng + 180) / 360) * n, rl = (lat * Math.PI) / 180, y = ((1 - Math.log(Math.tan(rl) + 1 / Math.cos(rl)) / Math.PI) / 2) * n;
  const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5);
  return { z, x0, y0, fx: x - x0, fy: y - y0 };
}
export function LiveCard({ m, mine, name, onStop, onMap }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 15000); return () => clearInterval(t); }, []);
  const lv = m.live;
  const left = Date.parse(lv.until) - Date.now(), active = left > 0;
  const mins = Math.max(1, Math.round(left / 60000));
  const here = window.__looveHere;
  const dist = here && lv.lat != null ? metres(here, lv) : null;
  const t = lv.lat != null ? tilesFor(lv.lat, lv.lng) : null;
  return (
    <div className={`live-card${active ? ' on' : ''}`} data-testid="live-card">
      {t && (
        <div className="live-map" aria-hidden="true">
          <div className="live-tiles" style={{ left: `calc(50% - ${t.fx * 128}px)`, top: `calc(50% - ${t.fy * 128}px)` }}>
            {[0, 1].map(dy => [0, 1].map(dx => <img key={`${dx}${dy}`} alt="" loading="lazy" src={`https://tile.openstreetmap.org/${t.z}/${t.x0 + dx}/${t.y0 + dy}.png`} style={{ left: dx * 128, top: dy * 128 }} />))}
          </div>
          <span className="live-dot"><i /></span>
          <small className="osm">© OpenStreetMap</small>
        </div>
      )}
      <div className="live-info">
        <b>{active ? <><span className="live-pulse" aria-hidden="true" />Position en direct</> : 'Partage terminé'}</b>
        <small>
          {active ? <><span>{mine ? 'Tu partages ta position' : name}</span> <span>{mins >= 60 ? `· encore ${String(Math.round(mins / 6) / 10).replace('.', ',')} h` : `· encore ${mins} min`}</span></>
            : <span>{lv.at ? `Dernière position à ${new Date(lv.at).toLocaleTimeString(document.documentElement.lang || 'fr', { hour: '2-digit', minute: '2-digit' })}` : 'Dernière position'}</span>}
          {dist != null && !mine && <> <span>{`· à ${dist < 1000 ? `${Math.round(dist / 10) * 10} m` : `${(dist / 1000).toFixed(1).replace('.', ',')} km`}`}</span></>}
        </small>
        <span className="live-btns">
          {lv.lat != null && <button type="button" className="btn ghost sm" onClick={onMap}>Voir sur la carte</button>}
          {mine && active && <button type="button" className="btn sm danger" onClick={onStop} data-testid="live-stop">Arrêter</button>}
        </span>
      </div>
    </div>
  );
}
export function LivePicker({ onPick, onClose }) {
  return (
    <div className="live-pick" role="group" aria-label="Partager ma position en direct" data-testid="live-pick">
      <div className="sched-top"><b>📍 Ma position en direct</b><button type="button" className="chat-replyx" onClick={onClose} aria-label="Annuler">✕</button></div>
      <p>La carte dans le message suit ta position tant que Balisou est ouverte.</p>
      <div className="sched-quick">{[[15, '15 min'], [60, '1 heure'], [480, '8 heures']].map(([n, l]) => <button type="button" key={n} onClick={() => onPick(n)}>{l}</button>)}</div>
    </div>
  );
}
