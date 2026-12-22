import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, CATEGORIES } from './lib.js';
import { Avatar } from './ui.jsx';

const DAY = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const range = from => {
  const a = new Date(from), b = new Date(a.getTime() + 6 * 86400_000);
  const f = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return `du ${f(a)} au ${f(b)}`;
};
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

/** "Votre semaine": a card in « Nous », and a short story of the last 7 days of the duo. */
export default function WeekRecap({ me, duo, onCreate }) {
  const [r, setR] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    setR(null);
    api('GET', `/recap?with=${encodeURIComponent(duo.id)}`).then(d => live && setR(d)).catch(() => live && setR(false));
    return () => { live = false; };
  }, [duo.id]);
  useEffect(() => { // a notification « Votre semaine » opens the story
    const on = () => setOpen(true);
    window.addEventListener('dm-recap', on);
    if (window.__looveRecap) { window.__looveRecap = false; setOpen(true); }
    return () => window.removeEventListener('dm-recap', on);
  }, []);
  if (!r) return null;
  const total = r.done.me + r.done.them;
  const max = Math.max(1, ...r.days.map(d => d.n));
  return (
    <>
      <button className="week-card glass" data-testid="week-recap" onClick={() => (total ? setOpen(true) : onCreate?.())}
        aria-label={total ? `Votre semaine : ${plural(total, 'mission réussie', 'missions réussies')}. Voir le récap` : 'Votre semaine : aucune mission encore. Envoyer une mission'}>
        <div className="wk-top">
          <div>
            <b>Votre semaine</b>
            <small>{total ? `${plural(total, 'mission réussie', 'missions réussies')} · ${plural(r.messages.total, 'message', 'messages')}` : 'Rien encore : envoie la première mission'}</small>
          </div>
          <span className="wk-go" aria-hidden="true">{total ? '▶' : '+'}</span>
        </div>
        <div className="wk-bars" aria-hidden="true">
          {r.days.map(d => (
            <span key={d.at} className={d.n ? 'on' : ''}>
              <i style={{ height: `${10 + (d.n / max) * 34}px` }} />
              <small>{DAY[new Date(d.at).getDay()]}</small>
            </span>
          ))}
        </div>
      </button>
      {open && createPortal(<Story r={r} me={me} duo={duo} onClose={() => setOpen(false)} onCreate={() => { setOpen(false); onCreate?.(); }} />, document.body)}
    </>
  );
}

const SLIDE_MS = 5000;
function Story({ r, me, duo, onClose, onCreate }) {
  const total = r.done.me + r.done.them;
  const slides = [
    { k: 'count', show: true },
    { k: 'duel', show: total > 0 },
    { k: 'best', show: !!r.best },
    { k: 'talk', show: r.messages.total > 0 },
    { k: 'next', show: true },
  ].filter(s => s.show);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (paused || i >= slides.length - 1 || reduce.current) return undefined;
    const t = setTimeout(() => setI(x => x + 1), SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, paused, slides.length]);
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') setI(x => Math.min(slides.length - 1, x + 1)); if (e.key === 'ArrowLeft') setI(x => Math.max(0, x - 1)); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, slides.length]);
  const s = slides[i].k;
  const lead = r.points.me === r.points.them ? null : r.points.me > r.points.them ? me : duo;
  const diff = total - r.prev;
  const tap = e => {
    if (e.target.closest('button')) return;
    const x = e.clientX / window.innerWidth;
    setI(v => (x < 0.3 ? Math.max(0, v - 1) : Math.min(slides.length - 1, v + 1)));
  };
  return (
    <div className="story" role="dialog" aria-modal="true" aria-label="Votre semaine" data-testid="recap-story"
      onClick={tap} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerCancel={() => setPaused(false)}>
      <div className="st-bg" aria-hidden="true"><span className="st-sun" /><span className="st-grid" /></div>
      <div className="st-bars" aria-hidden="true">
        {slides.map((x, n) => <span key={x.k}><i className={n < i ? 'full' : n === i ? `run${paused || reduce.current ? ' hold' : ''}` : ''} style={n === i ? { animationDuration: `${SLIDE_MS}ms` } : undefined} /></span>)}
      </div>
      <button className="st-close" onClick={onClose} aria-label="Fermer le récap">×</button>
      <div className="st-body" key={s} aria-live="polite">
        {s === 'count' && (<>
          <p className="st-kicker">{me.name} & {duo.name} · {range(r.from)}</p>
          <div className="st-big">{total}</div>
          <h2>{total ? (total > 1 ? 'missions réussies ensemble' : 'mission réussie ensemble') : 'Une semaine calme'}</h2>
          <p className="st-sub">{total === 0 ? 'La semaine prochaine sera la vôtre.' : diff > 0 ? `${diff} de plus que la semaine d'avant 🚀` : diff < 0 ? `${-diff} de moins que la semaine d'avant` : 'Autant que la semaine d\'avant'}</p>
        </>)}
        {s === 'duel' && (<>
          <p className="st-kicker">Qui a fait le plus ?</p>
          <div className="st-duel">
            {[[me, r.done.me, r.points.me], [duo, r.done.them, r.points.them]].map(([p, n, pts]) => (
              <div key={p.id} className={lead?.id === p.id ? 'lead' : ''}>
                <Avatar user={p} size={74} />
                <b>{p.id === me.id ? 'Toi' : p.name}</b>
                <span className="st-bar"><i style={{ height: `${12 + (pts / Math.max(1, r.points.me, r.points.them)) * 120}px` }} /></span>
                <strong>{pts} pt{pts > 1 ? 's' : ''}</strong>
                <small>{plural(n, 'mission', 'missions')}</small>
              </div>
            ))}
          </div>
          <h2>{lead ? `${lead.id === me.id ? 'Tu mènes' : `${lead.name} mène`} la semaine 👑` : 'Égalité parfaite 🤝'}</h2>
        </>)}
        {s === 'best' && (<>
          <p className="st-kicker">La mission de la semaine</p>
          <div className="st-badge" aria-hidden="true">
            <svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={(CATEGORIES[r.best.category] || CATEGORIES.surprise).d} /></svg>
          </div>
          <h2 className="st-title">« {r.best.title} »</h2>
          <p className="st-sub">Réussie par {r.best.by === me.id ? 'toi' : duo.name} · {r.best.points} pt{r.best.points > 1 ? 's' : ''}{r.topCategory ? ` · catégorie phare : ${(CATEGORIES[r.topCategory] || {}).label || r.topCategory}` : ''}</p>
        </>)}
        {s === 'talk' && (<>
          <p className="st-kicker">Vos messages</p>
          <div className="st-big">{r.messages.total}</div>
          <h2>{r.messages.total > 1 ? 'messages échangés' : 'message échangé'}</h2>
          <p className="st-sub">
            {[r.messages.photos && plural(r.messages.photos, 'photo', 'photos'), r.messages.voices && plural(r.messages.voices, 'vocal', 'vocaux')].filter(Boolean).join(' · ') || 'Que du texte, à l\'ancienne ✍️'}
            {r.messages.total > 3 && ` · ${Math.round((r.messages.mine / r.messages.total) * 100)} % écrits par toi`}
          </p>
        </>)}
        {s === 'next' && (<>
          <p className="st-kicker">Et maintenant ?</p>
          <h2>On remet ça la semaine prochaine ?</h2>
          <p className="st-sub">Envoie une mission à {duo.name} pour lancer la nouvelle semaine.</p>
          <button className="btn wide" onClick={onCreate}>Envoyer une mission à {duo.name}</button>
          <button className="btn ghost wide" onClick={onClose}>Fermer</button>
        </>)}
      </div>
    </div>
  );
}
