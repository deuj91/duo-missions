import { useEffect, useState } from 'react';
import { signOf, compat } from './zodiac.js';

/* « Vos signes » : two signs slide together and the compatibility fills its ring. Just for fun, a second long. */
export function Compat({ a, b, nameA, nameB }) {
  const sa = signOf(a), sb = signOf(b);
  const c = compat(sa, sb);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!c) return undefined;
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(c.score); return undefined; }
    let raf, t0;
    const step = t => { t0 ??= t; const k = Math.min(1, (t - t0 - 350) / 1100); setN(Math.max(0, Math.round(c.score * (1 - (1 - Math.max(0, k)) ** 3)))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [c?.score]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return null;
  const R = 34, L = 2 * Math.PI * R;
  return (
    <section className="compat" aria-label={`Compatibilité astrale : ${sa.name} et ${sb.name}, ${c.score} %, ${c.word}`} data-testid="compat">
      <div className="cp-signs" aria-hidden="true">
        <span className="cp-s left" title={nameA}><b>{sa.sym}</b><small>{sa.name}</small></span>
        <svg className="cp-ring" width="84" height="84" viewBox="0 0 84 84">
          <defs><linearGradient id="cp-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff3d8b" /><stop offset="1" stopColor="#7c5cff" /></linearGradient></defs>
          <circle cx="42" cy="42" r={R} fill="none" stroke="rgb(255 255 255 / .1)" strokeWidth="7" />
          <circle cx="42" cy="42" r={R} fill="none" stroke="url(#cp-g)" strokeWidth="7" strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - n / 100)} transform="rotate(-90 42 42)" />
          <text x="42" y="49" textAnchor="middle">{n}%</text>
        </svg>
        <span className="cp-s right" title={nameB}><b>{sb.sym}</b><small>{sb.name}</small></span>
      </div>
      <p className="cp-word"><b>{c.word}</b><small>Compatibilité de vos signes, juste pour le plaisir</small></p>
    </section>
  );
}
