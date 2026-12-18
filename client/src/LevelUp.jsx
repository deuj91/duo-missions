import { useEffect, useMemo, useState } from 'react';
import { fanfare, RANKS } from './lib.js';

/* A new level: a padlock in the middle of the screen shakes harder and harder, cracks, breaks in two,
   and the new level comes out of it. About 3 s; a tap skips it; reduced motion shows the end at once. */
export default function LevelUp({ rank, name, onClose }) {
  const [phase, setPhase] = useState('shake'); // shake → break → reveal
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shards = useMemo(() => Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
    const d = 110 + Math.random() * 120;
    return { dx: Math.cos(a) * d, dy: Math.sin(a) * d - 40, r: Math.round(Math.random() * 360), s: 6 + Math.random() * 9, delay: Math.random() * 0.08 };
  }), []);
  useEffect(() => {
    if (calm) { setPhase('reveal'); return undefined; }
    try { navigator.vibrate?.([30, 60, 30, 60, 40, 50, 60]); } catch { /* none */ }
    const t1 = setTimeout(() => { setPhase('break'); try { navigator.vibrate?.([120]); } catch { /* none */ } fanfare(); }, 1700);
    const t2 = setTimeout(() => setPhase('reveal'), 2300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [calm]);
  const next = RANKS[rank.level] || null; // the level after this one
  const close = () => (phase === 'reveal' ? onClose() : setPhase('reveal'));
  return (
    <div className={`levelup ${phase}`} role="dialog" aria-modal="true" aria-label={`Niveau ${rank.level} franchi : ${rank.title}`} onClick={close} data-testid="levelup">
      <div className="lu-glow" aria-hidden="true" />
      <div className="lu-lock" aria-hidden="true">
        <svg viewBox="-80 -110 160 200" width="190" height="238">
          <defs>
            <linearGradient id="lu-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd86b" /><stop offset="1" stopColor="#e09a1a" /></linearGradient>
            <clipPath id="lu-left"><path d="M-80 -110 H3 L-6 -10 L8 10 L-4 30 L6 90 H-80 Z" /></clipPath>
            <clipPath id="lu-right"><path d="M80 -110 H3 L-6 -10 L8 10 L-4 30 L6 90 H80 Z" /></clipPath>
          </defs>
          <path className="lu-shackle" d="M-36 -20 V-55 a36 36 0 0 1 72 0 V-20" fill="none" stroke="#cfd5ee" strokeWidth="15" strokeLinecap="round" />
          {['left', 'right'].map(side => (
            <g key={side} className={`lu-half ${side}`} clipPath={`url(#lu-${side})`}>
              <rect x="-62" y="-28" width="124" height="104" rx="18" fill="url(#lu-body)" stroke="#a96a06" strokeWidth="4" />
              <circle cx="0" cy="16" r="12" fill="#5a3a06" />
              <path d="M-6 20 h12 l-3 26 h-6 z" fill="#5a3a06" />
            </g>
          ))}
          <path className="lu-crack" d="M3 -28 L-6 -10 L8 10 L-4 30 L6 76" fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
        </svg>
        {shards.map((p, i) => <i key={i} className="lu-shard" style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--r': `${p.r}deg`, '--s': `${p.s}px`, animationDelay: `${p.delay}s` }} />)}
      </div>
      <div className="lu-text">
        <p className="lu-kicker">Niveau {rank.level} franchi !</p>
        <h2>{rank.title}</h2>
        <p className="lu-sub">{name ? `Bravo ${name} : ` : ''}{next ? `prochain niveau, «\u00a0${next[1]}\u00a0», à ${next[0]}\u00a0missions réussies` : 'le niveau le plus haut. Respect.'}</p>
        <button className="btn" onClick={e => { e.stopPropagation(); onClose(); }}>Continuer</button>
      </div>
    </div>
  );
}
