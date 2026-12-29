import { on as shows } from '../../shared/features.js';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { Sheet } from './ui.jsx';
import { stickerOf } from '../../shared/stickers.js';

const ANGLE = 360 / 8;
// a slice of the wheel as an SVG path (centre 100,100, radius 96)
const slice = i => {
  const a0 = ((i * ANGLE - 90 - ANGLE / 2) * Math.PI) / 180, a1 = (((i + 1) * ANGLE - 90 - ANGLE / 2) * Math.PI) / 180;
  return `M100 100 L${100 + 96 * Math.cos(a0)} ${100 + 96 * Math.sin(a0)} A96 96 0 0 1 ${100 + 96 * Math.cos(a1)} ${100 + 96 * Math.sin(a1)} Z`;
};

/** The wheel of the day: one spin a day, the prize is drawn by the server; the wheel just shows it. */
export function WheelSheet({ onClose, toast }) {
  const [d, setD] = useState(null);
  const [rot, setRot] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [prize, setPrize] = useState(null);
  const done = useRef(null);
  useEffect(() => { api('GET', '/wheel').then(x => { setD(x); if (x.today) setPrize(x.today.prize); }).catch(e => toast?.(e.message, '', 'bad')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function spin() {
    if (spinning || prize) return;
    setSpinning(true);
    try {
      const { prize: p } = await api('POST', '/wheel/spin', {});
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      // land the middle of the drawn slice under the pointer (top), after 5 full turns
      const target = 360 * 5 + (360 - p.index * ANGLE) + (Math.random() * 16 - 8);
      setRot(target);
      done.current = () => { setSpinning(false); setPrize(p); navigator.vibrate?.([20, 40, 20]); window.dispatchEvent(new Event('dm-reload')); };
      if (reduce) done.current();
    } catch (e) { setSpinning(false); toast?.(e.message, '', 'bad'); }
  }
  const slices = d?.slices || [];
  return createPortal(
    <Sheet open title="🎡 La roue du jour" onClose={onClose}>
      <div className="wheel-wrap" data-testid="wheel">
        <p className="muted small">{prize ? 'Reviens demain pour un nouveau tour !' : 'Un tour par jour : points bonus, mission surprise, sticker rare ou thème rare.'}</p>
        <div className="wheel-stage">
          <span className="wheel-pin" aria-hidden="true" />
          <svg viewBox="0 0 200 200" className="wheel-svg" style={{ transform: `rotate(${rot}deg)` }} onTransitionEnd={() => { done.current?.(); done.current = null; }} aria-hidden="true">
            {slices.map((sl, i) => (
              <g key={i}>
                <path d={slice(i)} fill={sl.color} stroke="rgb(0 0 0 / .25)" strokeWidth="1" />
                <text x="100" y="30" transform={`rotate(${i * ANGLE} 100 100)`} textAnchor="middle" fontSize="18">{sl.icon}</text>
              </g>
            ))}
            <circle cx="100" cy="100" r="20" fill="#0b0d24" stroke="#fff" strokeWidth="3" />
          </svg>
          <button className="wheel-go" onClick={spin} disabled={!d || spinning || !!prize} data-testid="wheel-spin" aria-label={prize ? 'Déjà tournée aujourd\'hui' : 'Tourner la roue'}>{spinning ? '…' : prize ? '✓' : 'GO'}</button>
        </div>
        {prize && !spinning && <Prize p={prize} onClose={onClose} />}
      </div>
    </Sheet>, document.body);
}

function Prize({ p, onClose }) {
  return (
    <div className="wheel-prize" role="status" data-testid="wheel-prize">
      {p.kind?.startsWith('p') && <><b className="wp-big">+{p.points} points</b><small>Ils comptent pour ton palier de fidélité</small></>}
      {p.kind === 'sticker' && p.sticker && <><span className={`sticker a-${stickerOf(p.sticker.id)?.a || 'pop'} wp-st`} aria-hidden="true"><i>{p.sticker.e}</i></span><b>Sticker rare : {p.sticker.t}</b><small>Il est dans tes stickers, pour toujours</small></>}
      {p.kind === 'theme' && p.unlock && <><b className="wp-big">🎨 {p.unlock.name}</b><small>Débloqué pour toujours : choisis-le dans Thèmes</small>
        <button className="btn sm" onClick={() => { onClose(); window.dispatchEvent(new Event('dm-themes-open')); }}>Voir mes thèmes</button></>}
      {p.kind === 'mission' && p.mission && <><b>🎯 {p.mission.title}</b><small>{p.mission.description}</small>
        <button className="btn sm" data-testid="wheel-mission" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent('dm-create-draft', { detail: p.mission })); }}>Donner cette mission</button></>}
    </div>
  );
}

/** A line in « Nous » to open the wheel (glows when today's turn is still there). */
export function WheelRow(props) { return shows('roue') ? <WheelRowOn {...props} /> : null; }
function WheelRowOn() {
  const [today, setToday] = useState(undefined);
  const [open, setOpen] = useState(false);
  const load = () => api('GET', '/wheel').then(x => setToday(x.today)).catch(() => setToday(null));
  useEffect(() => { load(); }, []);
  return <>
    <button type="button" className={`souv-row wheel-row${today === null ? ' ready' : ''}`} onClick={() => setOpen(true)} data-testid="wheel-row">
      <span aria-hidden="true">🎡</span><b>La roue du jour</b><small>{today === null ? 'Ton tour t\'attend !' : today ? 'Déjà tournée : reviens demain' : '…'}</small><i aria-hidden="true">›</i>
    </button>
    {open && <WheelSheet onClose={() => { setOpen(false); load(); }} toast={(t, s, tone) => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b: s, k: tone } }))} />}
  </>;
}
