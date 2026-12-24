import { useEffect, useMemo, useState } from 'react';

/* The opening of the app (≈ 3.4 s), a night over a city by the sea:
   the sun goes down behind the skyline and lies on the water, the windows light up one by one,
   two rings of light (you two) fly in from each side, meet over the city and lock together as the OO of LOOVE,
   then L and VE come out of the light. Once per opening, a tap skips it, skipped when motion is reduced. */
export const introWanted = () => {
  try {
    if (new URLSearchParams(location.search).has('intro')) return true; // preview
    if (navigator.webdriver) return false; // automated tests
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if (sessionStorage.getItem('loove_intro')) return false;
    sessionStorage.setItem('loove_intro', '1');
    return true;
  } catch { return false; }
};

// a little seeded random: the same city every time
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

// the skyline: a far layer (towers, haze) and a near one (lit windows)
function useCity(k = 1) {
  return useMemo(() => {
    const r = rng(7), far = [], near = [], wins = [];
    for (let x = 80; x < 330;) { const w = 7 + r() * 11, h = (50 + r() * 75 * (1 - Math.abs(x - 200) / 200)) * k; far.push({ x, w, h }); x += w + 0.6; }
    for (let x = 84; x < 320;) {
      const w = 9 + r() * 13, mid = 1 - Math.abs(x + w / 2 - 200) / 140, h = (26 + r() * 40 + Math.max(0, mid) * 62) * k;
      near.push({ x, w, h, cap: r() > 0.7 });
      for (let wy = 160 - h + 5; wy < 156; wy += 4.6) for (let wx = x + 2.4; wx < x + w - 2.6; wx += 3.6) if (r() > 0.6) wins.push({ x: wx, y: wy, d: 0.7 + r() * 1.5, c: r() > 0.84 ? '#7fe3ff' : r() > 0.5 ? '#ffd27a' : '#ff9fd0' });
      x += w + 1.2;
    }
    return { far, near, wins };
  }, [k]);
}

/** The same city, still (no animation): the welcome screen's horizon. */
export function Skyline({ className }) {
  const city = useCity(0.42);
  return (
    <svg className={className} viewBox="84 92 236 68" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {city.far.map((b, i) => <rect key={`f${i}`} x={b.x} y={160 - b.h} width={b.w} height={b.h} fill="#3a1766" />)}
      {city.near.map((b, i) => <rect key={`n${i}`} x={b.x} y={160 - b.h} width={b.w} height={b.h} fill="#140829" />)}
      {city.wins.map((w, i) => <rect key={`w${i}`} x={w.x} y={w.y} width="1.6" height="2.2" fill={w.c} opacity=".85" />)}
    </svg>
  );
}

// a palm tree: a curved trunk with rings, and real leaves (a crescent each, with a midrib)
const FRONDS = [[52, 48, 6, 80], [58, 30, 14, 36], [80, 32, 98, 4], [100, 46, 122, 62], [104, 72, 118, 112], [64, 82, 40, 120], [70, 44, 54, 14]];
const leaf = ([cx, cy, ex, ey]) => {
  const dx = ex - 80, dy = ey - 70, L = Math.hypot(dx, dy) || 1, nx = -dy / L * 11, ny = dx / L * 11;
  return `M80 70 Q${cx + nx} ${cy + ny} ${ex} ${ey} Q${cx - nx * 0.15} ${cy - ny * 0.15} 80 70Z`;
};
function Palm({ className }) {
  return (
    <svg className={className} viewBox="0 0 130 270" aria-hidden="true">
      <path d="M52 270 C56 205 62 140 80 70 L86 72 C70 142 66 206 66 270Z" fill="#0a031c" />
      {[90, 120, 150, 180, 210, 240].map(y => <path key={y} d={`M${56 + (270 - y) * 0.11} ${y} q5 -2 10 0`} stroke="#1d0a3a" strokeWidth="1.6" fill="none" />)}
      <g className="in-fronds" fill="#0a031c">
        {FRONDS.map((f, i) => <path key={i} d={leaf(f)} />)}
        <circle cx="80" cy="70" r="5" />
      </g>
    </svg>
  );
}

export default function Intro({ onDone }) {
  const [out, setOut] = useState(false);
  const city = useCity();
  useEffect(() => {
    // a soft pulse when the two rings meet
    const v = setTimeout(() => { try { navigator.vibrate?.([18, 60, 30]); } catch { /* none */ } }, 1650);
    const a = setTimeout(() => setOut(true), 3400);
    const b = setTimeout(onDone, 4000);
    return () => { clearTimeout(v); clearTimeout(a); clearTimeout(b); };
  }, [onDone]);
  const skip = () => { setOut(true); setTimeout(onDone, 380); };
  return (
    <div className={`intro${out ? ' out' : ''}`} onClick={skip} role="presentation" aria-hidden="true" data-testid="intro">
      <div className="in-stars" />
      <div className="in-sun"><i /></div>

      <svg className="in-city" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs>
          <linearGradient id="in-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4a1d7a" /><stop offset="1" stopColor="#2a0f4f" /></linearGradient>
          <linearGradient id="in-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c0b3d" /><stop offset="1" stopColor="#0c0522" /></linearGradient>
        </defs>
        <g className="in-far">{city.far.map((b, i) => <rect key={i} x={b.x} y={160 - b.h} width={b.w} height={b.h} fill="url(#in-far)" />)}</g>
        <g className="in-near">
          {city.near.map((b, i) => <g key={i}><rect x={b.x} y={160 - b.h} width={b.w} height={b.h} fill="url(#in-near)" />{b.cap && <rect x={b.x + b.w / 2 - 0.6} y={160 - b.h - 7} width="0.8" height="7" fill="#1c0b3d" />}{b.cap && <circle className="in-beacon" cx={b.x + b.w / 2} cy={160 - b.h - 7} r="1" />}</g>)}
          {city.wins.map((w, i) => <rect key={i} className="in-win" x={w.x} y={w.y} width="1.6" height="2.2" fill={w.c} style={{ animationDelay: `${w.d}s` }} />)}
        </g>
      </svg>
      <div className="in-sea"><i className="in-shine" /><i className="in-shine b" /></div>
      <Palm className="in-palm l" />
      <Palm className="in-palm r" />

      <div className="in-mark">
        <svg viewBox="70 0 400 140" aria-hidden="true">
          <defs>
            <linearGradient id="in-ra" gradientUnits="userSpaceOnUse" x1="160" y1="30" x2="240" y2="110"><stop offset="0" stopColor="#ffc2df" /><stop offset=".45" stopColor="#ff4f9a" /><stop offset="1" stopColor="#c040e0" /></linearGradient>
            <linearGradient id="in-rb" gradientUnits="userSpaceOnUse" x1="220" y1="30" x2="300" y2="110"><stop offset="0" stopColor="#c8f7ff" /><stop offset=".45" stopColor="#3dc2ff" /><stop offset="1" stopColor="#7c5cff" /></linearGradient>
            <linearGradient id="in-txt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".55" stopColor="#ffe1f0" /><stop offset="1" stopColor="#ff8fc0" /></linearGradient>
            <radialGradient id="in-burst"><stop offset="0" stopColor="#fff" /><stop offset=".35" stopColor="#ffd6ee" stopOpacity=".9" /><stop offset="1" stopColor="#ff4f9a" stopOpacity="0" /></radialGradient>
          </defs>
          <text className="in-l" x="146" y="116" textAnchor="end" fill="url(#in-txt)">L</text>
          <text className="in-ve" x="312" y="116" textAnchor="start" fill="url(#in-txt)">VE</text>
          {/* ring A comes from the left, ring B from the right; they lock together (A passes over B at the top) */}
          <g className="in-fly a"><g className="in-arc a">
            <ellipse className="in-trail" cx="140" cy="70" rx="70" ry="9" fill="#ff4f9a" />
            <circle cx="200" cy="70" r="38" fill="none" stroke="url(#in-ra)" strokeWidth="18" />
          </g></g>
          <g className="in-fly b"><g className="in-arc b">
            <ellipse className="in-trail" cx="318" cy="70" rx="70" ry="9" fill="#3dc2ff" />
            <circle cx="258" cy="70" r="38" fill="none" stroke="url(#in-rb)" strokeWidth="18" />
          </g></g>
          <g className="in-fly a"><g className="in-arc a">
            <path d="M 219 37.09 A 38 38 0 0 1 236.9 61.1" fill="none" stroke="url(#in-ra)" strokeWidth="18" />
          </g></g>
          <circle className="in-burst" cx="229" cy="70" r="70" fill="url(#in-burst)" />
        </svg>
        <em className="in-flare" />
      </div>
      <p className="in-tag">Ta ville devient votre terrain de jeu</p>
    </div>
  );
}
