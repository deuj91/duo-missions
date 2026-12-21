import { useEffect, useRef, useState } from 'react';
import { api, store, sharedAudio } from './lib.js';
import { readBattery, batteryLabel } from './battery.js';

/* SOS: a long press (2 s) sends my live position to my SOS contacts for one hour.
   They get an alarm screen; I can call 112 or say "je vais bien". */

const HOLD_MS = 2000;
const COUNTDOWN = 4; // seconds to cancel an alert started by mistake, before anyone is told

/** stop my alert (« je vais bien » or « fausse alerte »): never blocked, even if it already ended elsewhere */
export async function endMySos(x, { mistake = false, reload, toast } = {}) {
  try {
    await api('POST', `/sos/${x.id}/end`, mistake ? { mistake: true } : undefined);
    toast?.(mistake ? 'Fausse alerte annulée' : 'Alerte terminée', mistake ? 'Tes proches savent que c\'était une erreur ✅' : 'Tes proches savent que tu vas bien ✅');
  } catch (e) { toast?.(e.message, 'Réessaie dans un instant', 'bad'); }
  await reload?.(true);
}
const hhmm = iso => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const ago = iso => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'à l\'instant' : `il y a ${m} min`; };
const nameOf = (state, id) => (state.partner?.id === id ? state.partner.name : null) || state.circle?.friends?.find(f => f.id === id)?.name || state.circle?.people?.[id]?.name || 'Un proche';

const position = () => new Promise(ok => {
  if (!navigator.geolocation) { ok(null); return; }
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0) }), () => ok(null),
    { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 }); // in an emergency, never wait long: the alert leaves anyway
});

export function SosButton({ state, toast, reload, className = '' }) {
  const [p, setP] = useState(0); // 0..1 while held
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0); // countdown before sending: one tap cancels
  const t = useRef(null), start = useRef(0), cd = useRef(null), got = useRef(null), armedAt = useRef(0);
  const mine = (state.circle?.sos || []).find(x => x.by === state.me.id && x.status === 'active');
  const stop = () => { cancelAnimationFrame(t.current); t.current = null; setP(0); };
  const cancel = () => { clearInterval(cd.current); cd.current = null; setLeft(0); toast('Alerte annulée', 'Personne n\'a été prévenu'); };
  // the hold is done: a short countdown (position read meanwhile), then the alert leaves
  const arm = () => {
    stop();
    try { navigator.vibrate?.([60]); } catch { /* no vibration */ }
    got.current = Promise.all([position(), state.me.shareBattery !== false ? readBattery() : null]);
    let n = COUNTDOWN; setLeft(n); armedAt.current = performance.now();
    cd.current = setInterval(() => { n -= 1; if (n <= 0) { clearInterval(cd.current); cd.current = null; setLeft(0); fire(); } else setLeft(n); }, 1000);
  };
  const fire = async () => {
    setBusy(true);
    try { navigator.vibrate?.([80, 60, 80]); } catch { /* no vibration */ }
    try {
      const [pos, bat] = await (got.current || Promise.all([position(), null]));
      const r = await api('POST', '/sos', { ...(pos || {}), ...(bat || {}) });
      toast('🆘 Alerte envoyée', `${r.told} proche${r.told > 1 ? 's' : ''} prévenu${r.told > 1 ? 's' : ''}${pos ? ' · position en direct' : ' · position en attente'}`, 'bad');
      await reload();
    } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  };
  const down = e => {
    if (busy || mine) return;
    e.preventDefault();
    start.current = performance.now();
    const step = now => {
      const k = Math.min(1, (now - start.current) / HOLD_MS);
      setP(k);
      if (k >= 1) arm(); else t.current = requestAnimationFrame(step);
    };
    t.current = requestAnimationFrame(step);
  };
  const up = () => { if (t.current) { if (p < 1) toast('Maintiens le bouton SOS 2 secondes', 'Pour éviter les alertes par erreur'); stop(); } };
  useEffect(() => () => { cancelAnimationFrame(t.current); clearInterval(cd.current); }, []);
  if (mine) return (
    <button className={`btn sos on ${className}`} onClick={() => endMySos(mine, { reload, toast })} aria-label="SOS en cours : arrêter mon alerte">
      <i aria-hidden="true" />Arrêter mon SOS
    </button>
  );
  if (left > 0) return (
    // a new button (its own key): lifting the finger after the hold must not count as a tap on « Annuler »
    <button key="arming" className={`btn sos arming ${className}`} onClick={() => { if (performance.now() - armedAt.current > 500) cancel(); }} aria-label={`Alerte envoyée dans ${left} secondes : annuler`}>
      <i aria-hidden="true" />Envoi dans {left} s · Annuler
    </button>
  );
  return (
    <button key="hold" className={`btn sos ${className}`} style={{ '--p': p }} disabled={busy} aria-label="SOS : maintenir 2 secondes"
      onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()}
      onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) down(e); }} onKeyUp={e => { if (e.key === 'Enter' || e.key === ' ') up(); }}>
      <i aria-hidden="true" />{busy ? 'Envoi…' : p > 0 ? 'Maintiens…' : 'SOS'}
    </button>
  );
}

/* the bars at the top: my SOS in progress, or someone's SOS (live), or "X va bien" */
export function SosBars({ state, reload, toast }) {
  const list = (state.circle?.sos || []);
  const me = state.me.id;
  const [hide, setHide] = useState(() => new Set());
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 30_000); return () => clearInterval(i); }, []);
  const mine = list.find(x => x.by === me && x.status === 'active');
  const shown = list.filter(x => !hide.has(x.id) && (x.status === 'active' || x.by !== me));
  if (!shown.length) return null;
  return (
    <div className="sosbars" aria-live="assertive">
      {shown.slice(0, 3).map(x => {
        if (x.by === me) {
          return (
            <div key={x.id} className="sosbar mine" data-testid="sos-mine" role="alert">
              <span className="sb-tx"><b>🆘 Alerte SOS en cours</b><small>{(x.recipients || []).length} proche{(x.recipients || []).length > 1 ? 's' : ''} te suivent · jusqu'à {hhmm(x.endsAt)}</small></span>
              <a className="btn sm danger" href="tel:112">📞 112</a>
              <button className="btn sm" onClick={() => { setHide(h => new Set(h).add(x.id)); endMySos(x, { reload, toast }); }}>Je vais bien</button>
              <button className="btn sm ghost" onClick={() => { setHide(h => new Set(h).add(x.id)); endMySos(x, { mistake: true, reload, toast }); }}>Fausse alerte</button>
            </div>
          );
        }
        const who = nameOf(state, x.by);
        if (x.status !== 'active') {
          return (
            <div key={x.id} className="sosbar done" data-testid="sos">
              <span>{x.status === 'ended' ? (x.mistake ? <>Fausse alerte : <b>{who}</b> va bien</> : <>✅ <b>{who}</b> va bien</>) : <>Alerte SOS de <b>{who}</b> terminée (1 h)</>}</span>
              <button className="xbtn sm" onClick={() => setHide(h => new Set(h).add(x.id))} aria-label="Masquer">×</button>
            </div>
          );
        }
        return (
          <div key={x.id} className="sosbar" data-testid="sos" role="alert">
            <span className="sb-tx"><b>🆘 {who} a besoin d'aide</b>
              <small>{x.pos ? `Position ${ago(x.pos.at)}${x.pos.acc ? ` (±${Math.round(x.pos.acc)} m)` : ''}` : 'Position en attente'}{x.battery ? ` · ${batteryLabel(x.battery)}` : ''}</small></span>
            {x.pos && <button className="btn sm" onClick={() => window.dispatchEvent(new CustomEvent('dm-focus-user', { detail: { id: x.by, trip: { pos: x.pos } } }))}>Voir</button>}
          </div>
        );
      })}
    </div>
  );
}

/* full screen, with an alarm, the first time someone's SOS reaches me */
export function SosAlert({ state }) {
  const me = state?.me?.id;
  const [seen, setSeen] = useState(() => new Set(JSON.parse(store.get('loove_sos_seen') || '[]')));
  const x = (state?.circle?.sos || []).find(s => s.by !== me && s.status === 'active' && !seen.has(s.id));
  useEffect(() => {
    if (!x) return undefined;
    try { navigator.vibrate?.([600, 200, 600, 200, 600]); } catch { /* none */ }
    // a siren made in the browser (sounds only once the app was touched: phones block sound before that)
    let o, g, lfo, lg;
    try {
      const ctx = sharedAudio() || new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume?.().catch(() => {});
      o = ctx.createOscillator(); g = ctx.createGain(); lfo = ctx.createOscillator(); lg = ctx.createGain();
      o.type = 'square'; o.frequency.value = 760; lfo.frequency.value = 1.6; lg.gain.value = 260;
      lfo.connect(lg).connect(o.frequency); g.gain.value = 0.09; o.connect(g).connect(ctx.destination);
      o.start(); lfo.start();
    } catch { /* no sound */ }
    return () => { try { o?.stop(); lfo?.stop(); g?.disconnect(); } catch { /* stopped */ } };
  }, [x?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!x) return null;
  const ack = () => { const n = new Set(seen).add(x.id); setSeen(n); store.set('loove_sos_seen', JSON.stringify([...n].slice(-30))); };
  const who = nameOf(state, x.by);
  return (
    <div className="sosalert" role="alertdialog" aria-modal="true" aria-label={`SOS de ${who}`}>
      <div className="sa-in">
        <div className="sa-ic" aria-hidden="true">🆘</div>
        <h2>{who} a besoin d'aide</h2>
        <p>{x.pos ? `Position en direct · reçue ${ago(x.pos.at)}` : 'Sa position n\'est pas encore arrivée'}{x.battery ? ` · ${batteryLabel(x.battery)}` : ''}</p>
        <p className="sa-small">Alerte envoyée à {hhmm(x.startedAt)}, active jusqu'à {hhmm(x.endsAt)}</p>
        {x.pos && <button className="btn wide" onClick={() => { ack(); window.dispatchEvent(new CustomEvent('dm-focus-user', { detail: { id: x.by, trip: { pos: x.pos } } })); }}>📍 Voir sa position</button>}
        <a className="btn wide danger" href="tel:112" onClick={ack}>📞 Appeler le 112</a>
        <button className="btn wide ghost" onClick={ack}>J'ai vu, je m'en occupe</button>
      </div>
    </div>
  );
}

/* Settings: who gets my SOS, and sharing my battery */
export function SosSettings({ state, toast, onMe }) {
  const me = state.me;
  const all = [...(state.partner ? [{ ...state.partner, couple: true }] : []), ...(state.circle?.friends || [])];
  const chosen = me.sosContacts == null ? (state.partner ? [state.partner.id] : all.map(p => p.id)) : me.sosContacts;
  const [sel, setSel] = useState(chosen);
  const [bat, setBat] = useState(me.shareBattery !== false);
  const save = async next => {
    setSel(next);
    try { await api('PUT', '/me/sos-contacts', { people: next }); onMe?.(); } catch (e) { toast(e.message, '', 'bad'); setSel(chosen); }
  };
  return (
    <section className="sosset" aria-label="SOS et batterie">
      <p className="f">Contacts SOS <small className="muted">(un appui de 2 s sur SOS les prévient, avec ta position en direct pendant 1 h)</small></p>
      {!all.length ? <p className="muted small">Ajoute ton couple ou des amis pour pouvoir les prévenir.</p> : (
        <ul className="pick">
          {all.map(p => (
            <li key={p.id}><label><input type="checkbox" checked={sel.includes(p.id)} onChange={() => save(sel.includes(p.id) ? sel.filter(x => x !== p.id) : [...sel, p.id])} /> {p.name}{p.couple ? ' 💞' : ''}</label></li>
          ))}
        </ul>
      )}
      {all.length > 0 && !sel.length && <p className="err small" role="alert">Personne n'est choisi : le bouton SOS ne pourra prévenir personne.</p>}
      <label className="wp-opt"><input type="checkbox" checked={bat} onChange={e => {
        const v = e.target.checked; setBat(v);
        api('PATCH', '/me', { shareBattery: v }).then(() => onMe?.()).catch(err => { setBat(!v); toast(err.message, '', 'bad'); });
      }} />
        🔋 Partager le niveau de ma batterie <small className="muted">(avec mon couple, et pendant un trajet ou un SOS)</small></label>
    </section>
  );
}
