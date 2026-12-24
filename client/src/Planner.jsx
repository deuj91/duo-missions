import { useState } from 'react';
import { useSwipeRef } from './gestures.js';
import { api } from './lib.js';

const MOODS = [['manger', '🍽️', 'Bien manger'], ['boire', '🍹', 'Boire un verre'], ['bouger', '🎳', 'Bouger'], ['culture', '🎭', 'Culture'], ['nature', '🌳', 'Nature'], ['surprise', '🎲', 'Surprise']];
const REACH = [['pied', '🚶', 'À pied'], ['proche', '🚲', 'Pas loin'], ['voiture', '🚗', 'En voiture']];
const BUDGET = [[1, '€', 'Petit budget'], [2, '€€', 'Moyen'], [3, '€€€', 'Plaisir']];
const WHEN = [['maintenant', 'Maintenant'], ['ce soir', 'Ce soir'], ['demain', 'Demain'], ['samedi', 'Samedi']];
const hhmm = t => t.slice(11, 16).replace(':', ' h ');

// a small map of the 3 stops: OpenStreetMap squares around them, numbered pins
function PlanMap({ steps }) {
  const pts = steps.map(s => s.place);
  const lats = pts.map(p => p.lat), lngs = pts.map(p => p.lng);
  const W = 340, H = 150;
  const px = (lat, lng, z) => { const n = 256 * 2 ** z, r = (lat * Math.PI) / 180; return { x: ((lng + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n }; };
  let z = 17;
  for (; z > 3; z--) {
    const a = px(Math.max(...lats), Math.min(...lngs), z), b = px(Math.min(...lats), Math.max(...lngs), z);
    if (b.x - a.x < W - 60 && b.y - a.y < H - 50) break;
  }
  const c = px((Math.max(...lats) + Math.min(...lats)) / 2, (Math.max(...lngs) + Math.min(...lngs)) / 2, z);
  const x0 = c.x - W / 2, y0 = c.y - H / 2;
  const tiles = [];
  for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + W) / 256); tx++) for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + H) / 256); ty++) tiles.push([tx, ty]);
  return (
    <div className="plan-map" aria-hidden="true">
      <div className="pm-in" style={{ width: W, height: H }}>
        {tiles.map(([tx, ty]) => <img key={`${tx}-${ty}`} alt="" loading="lazy" src={`https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`} style={{ left: tx * 256 - x0, top: ty * 256 - y0 }} />)}
        <svg width={W} height={H}><polyline fill="none" stroke="#ff3d8b" strokeWidth="3" strokeDasharray="6 5" strokeLinecap="round" points={pts.map(p => { const q = px(p.lat, p.lng, z); return `${q.x - x0},${q.y - y0}`; }).join(' ')} /></svg>
        {pts.map((p, i) => { const q = px(p.lat, p.lng, z); return <span key={i} className="pm-pin" style={{ left: q.x - x0, top: q.y - y0 }}>{i + 1}</span>; })}
      </div>
      <small className="osm">© OpenStreetMap</small>
    </div>
  );
}

/** The outing assistant: 3 answers (what we feel like, how far, budget) → an activity, somewhere to eat, a last stop,
 *  on a small map; sent as a quest (a mission in steps) or by message. */
export default function Planner({ duo, myPos, onClose, onQuest, onShare, toast }) {
  const sw = useSwipeRef(onClose);
  const [mood, setMood] = useState('manger');
  const [reach, setReach] = useState('proche');
  const [budget, setBudget] = useState(2);
  const [when, setWhen] = useState('ce soir');
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go() {
    if (!myPos) { setErr('Active ta position pour chercher autour de toi'); return; }
    setBusy(true); setErr('');
    try { setPlan(await api('POST', '/plan', { mood: mood === 'surprise' ? undefined : mood, reach, budget, when, lat: myPos.lat, lng: myPos.lng })); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <div ref={sw} className="sheet on planner" role="dialog" aria-modal="true" aria-label="Idée de sortie" data-testid="planner">
      <div className="sheet-h"><h2>✨ Idée de sortie</h2><button className="x" onClick={onClose} aria-label="Fermer">×</button></div>
      {!plan ? (<>
        <p className="f">1. Envie de…</p>
        <div className="pl-moods" role="radiogroup" aria-label="Envie de">{MOODS.filter(([k]) => !(k === 'boire' && window.__looveWho?.minor)).map(([k, e, l]) => <button key={k} role="radio" aria-checked={mood === k} className={mood === k ? 'on' : ''} onClick={() => setMood(k)}><span aria-hidden="true">{e}</span>{l}</button>)}</div>
        <p className="f">2. Jusqu'où ?</p>
        <div className="seg wide" role="radiogroup" aria-label="Jusqu'où">{REACH.map(([k, e, l]) => <button key={k} role="radio" aria-checked={reach === k} className={reach === k ? 'on' : ''} onClick={() => setReach(k)}>{e} {l}</button>)}</div>
        <p className="f">3. Budget</p>
        <div className="seg wide" role="radiogroup" aria-label="Budget">{BUDGET.map(([k, e, l]) => <button key={k} role="radio" aria-checked={budget === k} aria-label={l} className={budget === k ? 'on' : ''} onClick={() => setBudget(k)}><b>{e}</b> <small>{l}</small></button>)}</div>
        <p className="f">Quand ?</p>
        <div className="chips-pick">{WHEN.map(([k, l]) => <button key={k} aria-pressed={when === k} className={when === k ? 'on' : ''} onClick={() => setWhen(k)}>{l}</button>)}</div>
        {err && <p className="err">{err}</p>}
        <button className="btn wide" disabled={busy} onClick={go} data-testid="plan-go">{busy ? 'Je cherche les meilleures adresses…' : 'Trouver notre sortie'}</button>
      </>) : (<>
        <PlanMap steps={plan.steps} />
        <p className="muted small">{plan.note}</p>
        <ol className="plan-steps" data-testid="plan-steps">
          {plan.steps.map((s, i) => (
            <li key={s.kind}>
              <span className="ps-n" aria-hidden="true">{i + 1}</span>
              <span className="ps-time">{hhmm(s.time)}</span>
              <span className="ps-tx"><b>{s.title}</b><small>{s.place.address}{s.place.rating ? ` · ★ ${s.place.rating.toFixed(1)}` : ''}</small></span>
            </li>
          ))}
        </ol>
        <button className="btn wide" disabled={busy} onClick={async () => { setBusy(true); try { await onQuest(plan); } catch (e) { toast?.(e.message, '', 'bad'); } setBusy(false); }} data-testid="plan-quest">Envoyer à {duo.name} comme une quête 🗺️</button>
        <button className="btn ghost wide" onClick={() => onShare(plan)}>Envoyer le programme par message</button>
        <div className="pl-again">
          <button className="btn ghost" disabled={busy} onClick={go}>{busy ? '…' : '🎲 Une autre idée'}</button>
          <button className="btn ghost" onClick={() => setPlan(null)}>Changer les envies</button>
        </div>
      </>)}
    </div>
  );
}
