import { useState } from 'react';
import { useSwipeRef } from './gestures.js';
import { api } from './lib.js';

const WHEN = [['ce soir', 'Ce soir'], ['demain', 'Demain soir'], ['samedi', 'Samedi soir']];
const FOOD = [['italien', '🍝 Italien'], ['japonais', '🍣 Japonais'], ['burger', '🍔 Burger'], ['pizza', '🍕 Pizza'], ['libanais', '🥙 Libanais'], ['grec', '🫒 Grec'], ['indien', '🍛 Indien'], ['mexicain', '🌮 Mexicain'], ['fruits_de_mer', '🦐 Fruits de mer'], ['vegetarien', '🥗 Végétarien']];
const AFTER = [['dessert', '🍨 Dessert'], ['cocktails', '🍹 Cocktails'], ['vin', '🍷 Bar à vin'], ['cinema', '🎬 Cinéma'], ['karaoke', '🎤 Karaoké']];
const hhmm = t => t.slice(11, 16).replace(':', ' h ');

/** « Organise-nous une soirée »: when, budget, what we like → a programme (walk, dinner, after), sent as a quest. */
export default function Planner({ duo, myPos, onClose, onQuest, onShare, toast }) {
  const sw = useSwipeRef(onClose);
  const [when, setWhen] = useState('ce soir');
  const [budget, setBudget] = useState(60);
  const [food, setFood] = useState('italien');
  const [after, setAfter] = useState('dessert');
  const [walk, setWalk] = useState(true);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go() {
    if (!myPos) { setErr('Active ta position pour chercher autour de toi'); return; }
    setBusy(true); setErr(''); setPlan(null);
    try { setPlan(await api('POST', '/plan', { when, budget, likes: [food, after, ...(walk ? ['balade'] : [])], lat: myPos.lat, lng: myPos.lng })); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <div ref={sw} className="sheet on planner" role="dialog" aria-modal="true" aria-label="Organiser une soirée" data-testid="planner">
      <div className="sheet-h"><h2>✨ Organiser une soirée</h2><button className="x" onClick={onClose} aria-label="Fermer">×</button></div>
      {!plan ? (<>
        <p className="f">Quand ?</p>
        <div className="seg wide" role="radiogroup" aria-label="Quand">{WHEN.map(([k, l]) => <button key={k} role="radio" aria-checked={when === k} className={when === k ? 'on' : ''} onClick={() => setWhen(k)}>{l}</button>)}</div>
        <label className="f" htmlFor="pb">Budget pour deux : <b>{budget} €</b></label>
        <input id="pb" type="range" min={20} max={200} step={10} value={budget} onChange={e => setBudget(Number(e.target.value))} className="range" />
        <p className="f">Envie de manger…</p>
        <div className="chips-pick">{FOOD.map(([k, l]) => <button key={k} aria-pressed={food === k} className={food === k ? 'on' : ''} onClick={() => setFood(k)}>{l}</button>)}</div>
        <p className="f">Et après…</p>
        <div className="chips-pick">{AFTER.map(([k, l]) => <button key={k} aria-pressed={after === k} className={after === k ? 'on' : ''} onClick={() => setAfter(k)}>{l}</button>)}</div>
        <label className="check"><input type="checkbox" checked={walk} onChange={e => setWalk(e.target.checked)} /><span><b>🌳 Une balade avant</b></span></label>
        {err && <p className="err">{err}</p>}
        <button className="btn wide" disabled={busy} onClick={go}>{busy ? 'Je cherche les meilleures adresses…' : 'Trouver notre soirée'}</button>
      </>) : (<>
        <p className="muted small">{plan.note}</p>
        <ol className="plan-steps" data-testid="plan-steps">
          {plan.steps.map(s => (
            <li key={s.kind}>
              <span className="ps-time">{hhmm(s.time)}</span>
              <span className="ps-tx"><b>{s.title}</b><small>{s.place.address}{s.place.rating ? ` · ★ ${s.place.rating.toFixed(1)}` : ''}</small></span>
            </li>
          ))}
        </ol>
        <button className="btn wide" disabled={busy} onClick={async () => { setBusy(true); try { await onQuest(plan); } catch (e) { toast?.(e.message, '', 'bad'); } setBusy(false); }}>Envoyer à {duo.name} comme une quête 🗺️</button>
        <button className="btn ghost wide" onClick={() => onShare(plan)}>Envoyer le programme par message</button>
        <button className="btn ghost wide" onClick={() => setPlan(null)}>Changer les envies</button>
      </>)}
    </div>
  );
}
