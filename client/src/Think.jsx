import { useEffect, useRef, useState } from 'react';
import { api } from './lib.js';
import { heartbeat } from './native.js';

const buzz = p => { if (Array.isArray(p) && heartbeat()) return; try { navigator.vibrate?.(p); } catch { /* not on iPhone Safari */ } };
const HEART = 'M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.1 4.4 2.5.8-1.4 2.3-2.5 4.4-2.5 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z';

/** Floating hearts from a point of the screen (or the middle). */
export function hearts(x = innerWidth / 2, y = innerHeight / 2, n = 14) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) n = 3;
  const box = document.createElement('div');
  box.className = 'hearts-fx'; box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < n; i++) {
    const h = document.createElement('span');
    const dx = (Math.random() - 0.5) * 220, dy = -(160 + Math.random() * 260), s = 0.6 + Math.random() * 0.9, d = Math.random() * 0.35;
    h.style.cssText = `left:${x}px;top:${y}px;--dx:${dx}px;--dy:${dy}px;--s:${s};animation-delay:${d}s;color:${['#ff3d8b', '#ff7ab0', '#b98cff', '#ffd36e'][i % 4]}`;
    h.innerHTML = `<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="${HEART}"/></svg>`;
    box.appendChild(h);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2400);
}

/** Sends a « Pense à toi »; returns a promise of the result for the button. */
export async function sendThink(user, at) {
  buzz(30);
  const r = at?.getBoundingClientRect?.();
  hearts(r ? r.left + r.width / 2 : undefined, r ? r.top + r.height / 2 : undefined, 10);
  return api('POST', '/think', { to: user.id });
}

/** A press-and-hold (550 ms) on a photo sends the heart; a short tap does nothing special. */
export function useThinkPress(user, onSent, onError) {
  const t = useRef(null), el = useRef(null);
  const start = e => {
    if (!user?.id) return;
    el.current = e.currentTarget;
    t.current = setTimeout(() => { t.current = 'fired'; sendThink(user, el.current).then(onSent, onError); }, 550);
  };
  const stop = e => { if (t.current === 'fired') { e?.preventDefault?.(); } else clearTimeout(t.current); t.current = null; };
  return { onPointerDown: start, onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: e => e.preventDefault() };
}

/** The button: « Pense à toi 💓 ». */
export function ThinkButton({ user, toast, className = 'think-btn' }) {
  const [sent, setSent] = useState(0);
  useEffect(() => { if (!sent) return undefined; const x = setTimeout(() => setSent(0), 2500); return () => clearTimeout(x); }, [sent]);
  return (
    <button className={`${className}${sent ? ' sent' : ''}`} data-testid="think" aria-label={`Envoyer un « Pense à toi » à ${user.name}`}
      onClick={e => sendThink(user, e.currentTarget).then(() => setSent(Date.now()), err => toast?.(err.message, '', 'bad'))}>
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={HEART} fill="currentColor" /></svg>
      <span>{sent ? 'Envoyé 💓' : 'Pense à toi'}</span>
    </button>
  );
}

/** What the other phone shows: a heartbeat, hearts rising, and « Renvoyer 💓 ». */
export function ThinkReceived({ ev, onClose, onBack }) {
  useEffect(() => {
    buzz([90, 120, 90, 380, 90, 120, 90]);
    hearts(innerWidth / 2, innerHeight * 0.62, 18);
    const x = setTimeout(onClose, 6000);
    return () => clearTimeout(x);
  }, [ev.at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="think-in" role="status" data-testid="think-in" onClick={onClose}>
      <div className="ti-heart" aria-hidden="true"><svg viewBox="0 0 24 24" width="92" height="92"><path d={HEART} fill="url(#tig)" /><defs><linearGradient id="tig" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff7ab0" /><stop offset="1" stopColor="#ff3d8b" /></linearGradient></defs></svg></div>
      <b>{ev.name} pense à toi</b>
      <button className="btn sm" onClick={e => { e.stopPropagation(); onBack(); }}>Renvoyer 💓</button>
    </div>
  );
}
