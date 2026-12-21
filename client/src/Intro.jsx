import { useEffect, useState } from 'react';

/* The opening of the app: night sky, the sun rises over the neon grid, the letters of LOOVE fly in from the
   depth one by one, a flash of light runs across the word, then everything opens onto the app.
   Once per opening (not on every reload), a tap skips it, and it is skipped when motion is reduced. */
const LETTERS = ['L', 'O', 'O', 'V', 'E'];
export const introWanted = () => {
  try {
    if (navigator.webdriver) return false; // automated tests
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if (sessionStorage.getItem('loove_intro')) return false;
    sessionStorage.setItem('loove_intro', '1');
    return true;
  } catch { return false; }
};

export default function Intro({ onDone }) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    try { navigator.vibrate?.([12, 140, 12, 140, 12, 140, 12, 140, 30]); } catch { /* none */ }
    const a = setTimeout(() => setOut(true), 3300);
    const b = setTimeout(onDone, 3900);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [onDone]);
  const skip = () => { setOut(true); setTimeout(onDone, 380); };
  return (
    <div className={`intro${out ? ' out' : ''}`} onClick={skip} role="presentation" aria-hidden="true">
      <div className="in-stars" />
      <div className="in-sun"><i /></div>
      <div className="in-grid" />
      <div className="in-glow" />
      <div className="in-word">
        {LETTERS.map((l, i) => <span key={i} style={{ '--i': i }}>{l}</span>)}
        <em className="in-flare" />
      </div>
      <p className="in-tag">Le jeu de votre duo</p>
    </div>
  );
}
