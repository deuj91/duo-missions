import { on as shows } from '../../shared/features.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, navApps, store } from './lib.js';
import { TaxiRow } from './Taxi.jsx';
import { NAV_ICONS, navIconSvg } from './navIcons.js';

/* In-app guidance, turn by turn, like a GPS: the road drawn on the map, the next turn in big, a voice that says it,
   distance and arrival time, a new route as soon as you leave it. No need to go out to Waze or Maps. */

// line icons (no emoji): car, walker, bike
const IC = {
  driving: 'M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11M4 11h16v5H4zM6.5 16v2M17.5 16v2M7 13.5h.01M17 13.5h.01',
  walking: 'M13 4.5a1.5 1.5 0 1 0 0-.01M10 21l2-6 2.5 2V21M9 12l1.5-4.5 3 1 2 3.5 2.5 1M10.5 7.5 8 9.5 7 13',
  cycling: 'M5.5 17.5a3 3 0 1 0 0-.01M18.5 17.5a3 3 0 1 0 0-.01M5.5 17.5 9 10h6l3.5 7.5M12 17.5 9 10M14 6.5h2l-1 3.5',
};
const Ico = ({ d }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const MODES = [['driving', <Ico key="d" d={IC.driving} />, 'En voiture'], ['walking', <Ico key="w" d={IC.walking} />, 'À pied'], ['cycling', <Ico key="c" d={IC.cycling} />, 'À vélo']];
const R = 6371000, rad = Math.PI / 180;
const dist = (a, b) => { const x = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad), y = (b[1] - a[1]) * rad; return Math.hypot(x, y) * R; };
// closest point of the route to me: segment index, the point on it, how far I am from the road
function snap(route, p) {
  let best = { i: 0, d: Infinity, q: route[0] };
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i], b = route[i + 1], kx = Math.cos(p[1] * rad);
    const dx = (b[0] - a[0]) * kx, dy = b[1] - a[1], L = dx * dx + dy * dy;
    let t = L ? (((p[0] - a[0]) * kx) * dx + (p[1] - a[1]) * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = dist(p, q);
    if (d < best.d) best = { i, d, q };
  }
  return best;
}
const along = (route, from, q, to) => { let s = dist(q, route[Math.min(from + 1, route.length - 1)]); for (let i = from + 1; i < Math.min(to, route.length - 1); i++) s += dist(route[i], route[i + 1]); return s; };
export const fmtDist = m => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0).replace('.', ',')} km`);
const fmtDur = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const hhmm = d => d.toLocaleTimeString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR', { hour: '2-digit', minute: '2-digit' });

function say(text) {
  try {
    if (!('speechSynthesis' in window) || store.get('dm_nav_mute') === '1') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR'; u.rate = 1.02;
    speechSynthesis.speak(u);
  } catch { /* no voice on this phone */ }
}

// the arrow of a turn
function Arrow({ type, modifier }) {
  if (type === 'arrive') return <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Z" fill="currentColor" /><circle cx="12" cy="9" r="2.6" fill="var(--nav-bg, #111)" /></svg>;
  if (type === 'roundabout' || type === 'rotary') return <svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="13" r="4.5" /><path d="M12 22v-4.5M16 9.5 20 5m0 0h-4m4 0v4" /></svg>;
  const rot = { left: -90, 'slight left': -45, 'sharp left': -135, right: 90, 'slight right': 45, 'sharp right': 135, uturn: 180 }[modifier] || 0;
  return <svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: `rotate(${rot}deg)` }}><path d="M12 21V5M5.5 11.5 12 5l6.5 6.5" /></svg>;
}

export default function Navigate({ target, pos, accuracy = 0, onRoute, onClose, onRecenter, following }) {
  const [mode, setMode] = useState(() => store.get('dm_navmode') || (pos && dist([pos.lng, pos.lat], [target.lng, target.lat]) < 1300 ? 'walking' : 'driving'));
  const [route, setRoute] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(true);
  const [others, setOthers] = useState(false);
  const [mute, setMute] = useState(store.get('dm_nav_mute') === '1');
  const [arrived, setArrived] = useState(false);
  const [icon, setIcon] = useState(() => store.get('dm_nav_icon') || 'photo');
  const [iconPick, setIconPick] = useState(false);
  const chooseIcon = k => { store.set('dm_nav_icon', k); setIcon(k); setIconPick(false); window.dispatchEvent(new CustomEvent('dm-navicon', { detail: k })); };
  const off = useRef(0), lastFetch = useRef(0), spoken = useRef({}), from = useRef(null);

  async function load(p, why) {
    if (!p) return;
    lastFetch.current = Date.now();
    setBusy(true);
    try {
      const r = await api('GET', `/route?from=${p.lat.toFixed(6)},${p.lng.toFixed(6)}&to=${target.lat.toFixed(6)},${target.lng.toFixed(6)}&mode=${mode}`);
      // where each turn sits on the line
      r.steps.forEach(s => { let bi = 0, bd = Infinity; r.coords.forEach((c, j) => { const d = dist(c, s.at); if (d < bd) { bd = d; bi = j; } }); s.idx = bi; });
      setRoute(r); setErr(''); spoken.current = {}; off.current = 0;
      onRoute?.(r.coords);
      if (why === 'start') say(`C'est parti : ${fmtDist(r.distance)}, environ ${fmtDur(r.duration)}. ${r.steps[0]?.text || ''}`);
      if (why === 'reroute') say('Nouvel itinéraire');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  useEffect(() => { from.current = pos; load(pos, route ? 'mode' : 'start'); }, [mode, target.lat, target.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!route && pos && !busy && !err) load(pos, 'start'); }, [!!pos]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { onRoute?.(null); try { speechSynthesis.cancel(); } catch { /* none */ } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the screen stays on while guiding
  useEffect(() => {
    let lock = null, gone = false;
    const get = () => navigator.wakeLock?.request('screen').then(l => { if (gone) l.release(); else lock = l; }).catch(() => {});
    get();
    const vis = () => { if (document.visibilityState === 'visible') get(); };
    document.addEventListener('visibilitychange', vis);
    document.documentElement.classList.add('navigating');
    return () => { gone = true; lock?.release?.().catch?.(() => {}); document.removeEventListener('visibilitychange', vis); document.documentElement.classList.remove('navigating'); };
  }, []);

  // where I am on the route
  const now = useMemo(() => {
    if (!route || !pos) return null;
    const p = [pos.lng, pos.lat], s = snap(route.coords, p);
    const left = along(route.coords, s.i, s.q, route.coords.length);
    const next = route.steps.find(x => x.idx > s.i && x.type !== 'depart') || route.steps[route.steps.length - 1];
    const toNext = next ? along(route.coords, s.i, s.q, next.idx) + dist(route.coords[next.idx] || s.q, next.at) : 0;
    const after = next && route.steps[route.steps.indexOf(next) + 1];
    return { s, left, next, toNext, after, toEnd: dist(p, [target.lng, target.lat]) };
  }, [route, pos, target.lat, target.lng]);

  // voice, leaving the road, arriving
  useEffect(() => {
    if (!now || arrived) return;
    const near = mode === 'driving' ? [600, 120] : [80, 20];
    if (now.toEnd < (mode === 'driving' ? 35 : 20) || (now.left < 25 && now.toEnd < 60)) {
      setArrived(true); say(`Tu es arrivé·e${target.name ? ` : ${target.name}` : ''}`);
      navigator.vibrate?.([60, 40, 60]);
      return;
    }
    const k = now.next?.idx;
    if (now.next && now.next.type !== 'arrive') {
      if (now.toNext < near[1] && spoken.current[k] !== 2) { spoken.current[k] = 2; say(now.next.text); navigator.vibrate?.(40); }
      else if (now.toNext < near[0] && now.toNext > near[1] * 1.6 && !spoken.current[k]) { spoken.current[k] = 1; say(`Dans ${fmtDist(now.toNext)}, ${now.next.text.charAt(0).toLowerCase()}${now.next.text.slice(1)}`); }
    }
    // off the road for two fixes in a row: a new route (not more than every 12 s)
    const limit = mode === 'driving' ? 55 : 35;
    off.current = now.s.d > limit + (accuracy > 30 ? accuracy / 2 : 0) ? off.current + 1 : 0;
    if (off.current >= 2 && Date.now() - lastFetch.current > 12_000 && !busy) load(pos, 'reroute');
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!arrived) return; const t = setTimeout(onClose, 9000); return () => clearTimeout(t); }, [arrived]); // eslint-disable-line react-hooks/exhaustive-deps

  const eta = now && route ? new Date(Date.now() + route.duration * 1000 * Math.min(1, now.left / Math.max(route.distance, 1))) : null;
  const leftS = now && route ? route.duration * Math.min(1, now.left / Math.max(route.distance, 1)) : null;
  const n = now?.next;

  return (
    <div className="navi" data-testid="navi" role="region" aria-label="Guidage">
      <div className="navi-top" aria-live="polite">
        {arrived ? (
          <div className="navi-turn arrived"><Arrow type="arrive" /><div><b>Tu es arrivé·e</b><span>{target.name || ''}</span></div></div>
        ) : err ? (
          <div className="navi-turn"><div><b>{err}</b><button className="btn sm" onClick={() => load(pos || from.current, 'start')}>Réessayer</button></div></div>
        ) : !route || !n ? (
          <div className="navi-turn"><span className="navi-spin" aria-hidden="true" /><div><b>{pos ? 'Calcul de l\'itinéraire…' : 'Recherche de ta position…'}</b><span>{target.name || ''}</span></div></div>
        ) : (
          <div className="navi-turn" data-testid="navi-turn">
            <Arrow type={n.type} modifier={n.modifier} />
            <div><em data-testid="navi-dist">{fmtDist(now.toNext)}</em><b>{n.text}</b></div>
          </div>
        )}
        {!arrived && now?.after && now.after.type !== 'arrive' && now.toNext < 400 && <p className="navi-then">Puis : {now.after.text.charAt(0).toLowerCase()}{now.after.text.slice(1)}</p>}
        {busy && route && <p className="navi-then">Nouvel itinéraire…</p>}
      </div>

      {!following && route && !arrived && <button className="navi-recenter" onClick={onRecenter}>◎ Recentrer</button>}

      <div className="navi-bottom">
        <div className="navi-eta">
          {eta ? <><b data-testid="navi-eta">{hhmm(eta)}</b><span>{fmtDur(leftS)} · {fmtDist(now.left)}</span></> : <span>{target.name || 'Destination'}</span>}
        </div>
        <div className="navi-modes" role="radiogroup" aria-label="Moyen de transport">
          {MODES.map(([k, ic, label]) => (
            <button key={k} role="radio" aria-checked={mode === k} aria-label={label} className={mode === k ? 'on' : ''}
              onClick={() => { store.set('dm_navmode', k); setMode(k); }}>{ic}</button>
          ))}
        </div>
        <button className="navi-icon" aria-label={mute ? 'Remettre la voix' : 'Couper la voix'} aria-pressed={mute}
          onClick={() => { const m = !mute; store.set('dm_nav_mute', m ? '1' : '0'); setMute(m); if (m) try { speechSynthesis.cancel(); } catch { /* none */ } }}>{mute
            ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6" /></svg>
            : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>}</button>
        <button className="navi-icon navi-me" aria-label="Ce qui te représente sur la carte" aria-expanded={iconPick} onClick={() => setIconPick(v => !v)} data-testid="navi-me">
          {icon === 'photo' ? <span aria-hidden="true">🙂</span> : <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: navIconSvg(icon, '#2f8bff') }} />}
        </button>
        <button className="navi-stop" onClick={onClose} data-testid="navi-stop">Arrêter</button>
      </div>
      {iconPick && (
        <div className="navi-icons" role="radiogroup" aria-label="Ce qui te représente sur la carte" data-testid="navi-icons">
          {NAV_ICONS.map(([k, label]) => (
            <button key={k} role="radio" aria-checked={icon === k} className={icon === k ? 'on' : ''} onClick={() => chooseIcon(k)} data-testid={`navi-icon-${k}`}>
              {k === 'photo' ? <span className="ni-photo" aria-hidden="true">🙂</span> : <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: navIconSvg(k, '#2f8bff') }} />}
              <small>{label}</small>
            </button>
          ))}
        </div>
      )}
      <button className="navi-others" onClick={() => setOthers(v => !v)} aria-expanded={others}>{shows('taxi') ? 'Taxi, autres applis' : 'Autres applis'}</button>
      {others && (
        <div className="navi-apps" data-testid="navi-apps">
          <div className="navapps">{navApps().map(a => <a key={a.id} className="btn ghost sm" href={a.url(target)} target="_blank" rel="noreferrer" onClick={() => setOthers(false)}>{a.label}</a>)}</div>
          <TaxiRow place={{ lat: target.lat, lng: target.lng, name: target.name || '' }} toast={() => {}} />
        </div>
      )}
    </div>
  );
}
