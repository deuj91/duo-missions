import { useId } from 'react';

/* Loove's own card illustrations (original vector art). Every drawing is made of layers that move:
   a halo that breathes, the subject that floats above its shadow, a light that sweeps, sparkles.
   Gradient ids are made unique per card (useId), since many cards share the page. */

const Sparks = ({ pts, c = '#fff' }) => pts.map(([x, y, s], i) => (
  <path key={i} className="art-spark" style={{ animationDelay: `${(i * 0.37) % 2}s` }} fill={c}
    d={`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`} />
));

const ART = {
  graine: u => (<>
    <defs>
      <radialGradient id={u('h')} cx="50%" cy="55%" r="50%"><stop offset="0" stopColor="#b9ffcf" stopOpacity=".9" /><stop offset="1" stopColor="#3ee08f" stopOpacity="0" /></radialGradient>
      <linearGradient id={u('seed')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffd98a" /><stop offset=".55" stopColor="#c27a2c" /><stop offset="1" stopColor="#6e3b12" /></linearGradient>
      <linearGradient id={u('leaf')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c8ff8a" /><stop offset=".6" stopColor="#2fbf5b" /><stop offset="1" stopColor="#0d6b3a" /></linearGradient>
      <linearGradient id={u('soil')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a4a2a" /><stop offset="1" stopColor="#3a2013" /></linearGradient>
    </defs>
    <circle className="art-glow" cx="50" cy="56" r="40" fill={`url(#${u('h')})`} />
    <ellipse className="art-shadow" cx="50" cy="86" rx="26" ry="5" fill="#000" opacity=".35" />
    <path d="M22 86q28-14 56 0z" fill={`url(#${u('soil')})`} />
    <g className="art-float">
      <path d="M50 70C50 56 49 46 50 34" stroke="#2fbf5b" strokeWidth="3.4" strokeLinecap="round" fill="none" />
      <path d="M50 44C36 44 26 34 27 22c13-1 23 8 23 22z" fill={`url(#${u('leaf')})`} />
      <path d="M50 40C62 40 74 30 74 17 60 16 50 26 50 40z" fill={`url(#${u('leaf')})`} />
      <path d="M50 44C42 40 34 32 30 25" stroke="#e9ffd0" strokeOpacity=".7" strokeWidth="1" fill="none" />
      <path d="M50 40C58 36 66 28 71 20" stroke="#e9ffd0" strokeOpacity=".7" strokeWidth="1" fill="none" />
      <circle cx="66" cy="26" r="2.6" fill="#e8fbff" opacity=".9" /><circle cx="65.2" cy="25.2" r=".9" fill="#fff" />
      <path d="M50 83c-12 0-17-7-15-15 2-9 9-13 15-13s13 4 15 13c2 8-3 15-15 15z" fill={`url(#${u('seed')})`} />
      <path d="M41 66c3-5 6-7 9-7" stroke="#fff" strokeOpacity=".55" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M44 60l4 4 3-3 3 4 3-3" stroke="#6e3b12" strokeWidth="1.4" fill="none" strokeLinejoin="round" />
    </g>
    <Sparks pts={[[24, 40, 3], [78, 48, 2.4], [70, 70, 2], [30, 62, 1.8]]} />
  </>),

  montgolfiere: u => (<>
    <defs>
      <radialGradient id={u('h')} cx="50%" cy="40%" r="55%"><stop offset="0" stopColor="#bfe6ff" stopOpacity=".85" /><stop offset="1" stopColor="#46b4ff" stopOpacity="0" /></radialGradient>
      <linearGradient id={u('a')} x1="0" x2="1"><stop offset="0" stopColor="#7a2fd6" /><stop offset=".5" stopColor="#ff4f9a" /><stop offset="1" stopColor="#7a2fd6" /></linearGradient>
      <linearGradient id={u('b')} x1="0" x2="1"><stop offset="0" stopColor="#ffcf4a" /><stop offset=".5" stopColor="#fff1b0" /><stop offset="1" stopColor="#e09a10" /></linearGradient>
      <radialGradient id={u('sh')} cx="35%" cy="30%" r="70%"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".35" /></radialGradient>
      <clipPath id={u('env')}><path d="M50 10C28 10 18 26 20 42c2 13 14 22 22 32h16c8-10 20-19 22-32C82 26 72 10 50 10z" /></clipPath>
    </defs>
    <circle className="art-glow" cx="50" cy="44" r="42" fill={`url(#${u('h')})`} />
    <g className="art-cloud"><path d="M8 72c0-5 6-7 9-4 2-5 10-5 11 1 4-1 7 2 6 5H9c-1 0-1-1-1-2z" fill="#fff" opacity=".85" /></g>
    <g className="art-cloud slow"><path d="M66 24c0-4 5-6 8-3 2-4 8-4 9 1 3-1 6 2 5 4H67z" fill="#fff" opacity=".7" /></g>
    <ellipse className="art-shadow" cx="50" cy="94" rx="14" ry="2.6" fill="#000" opacity=".25" />
    <g className="art-float">
      <g clipPath={`url(#${u('env')})`}>
        <rect x="18" y="8" width="66" height="70" fill={`url(#${u('a')})`} />
        <path d="M50 8C40 30 40 56 46 78h8c6-22 6-48-4-70z" fill={`url(#${u('b')})`} />
        <path d="M30 10C24 32 30 58 42 78h-6C22 60 14 30 30 10zM70 10c6 22 0 48-12 68h6c14-18 22-48 6-68z" fill="#ffcf4a" opacity=".75" />
        <path d="M50 10C28 10 18 26 20 42c2 13 14 22 22 32h16c8-10 20-19 22-32C82 26 72 10 50 10z" fill={`url(#${u('sh')})`} />
        <rect className="art-sweep" x="-30" y="0" width="16" height="90" fill="#fff" opacity=".35" transform="skewX(-18)" />
      </g>
      <path d="M50 34c-3-5-11-3-10 3 1 5 10 10 10 10s9-5 10-10c1-6-7-8-10-3z" fill="#fff" />
      <path d="M43 74l2 10M57 74l-2 10" stroke="#5a3a22" strokeWidth="1.2" />
      <path d="M43 84h14l-2 8H45z" fill="#a8672e" /><path d="M43 84h14v2H43z" fill="#d79a5a" />
      <path d="M46 75c2 2 6 2 8 0" stroke="#ff9a2e" strokeWidth="3" strokeLinecap="round" className="art-flame" />
    </g>
    <Sparks pts={[[16, 30, 2.2], [86, 52, 2.6], [80, 80, 1.8]]} />
  </>),

  comete: u => (<>
    <defs>
      <radialGradient id={u('h')} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#ffd6a0" stopOpacity=".7" /><stop offset="1" stopColor="#ffae4a" stopOpacity="0" /></radialGradient>
      <linearGradient id={u('t1')} x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff5fa8" stopOpacity="0" /><stop offset="1" stopColor="#ff5fa8" /></linearGradient>
      <linearGradient id={u('t2')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3ee6ff" stopOpacity="0" /><stop offset="1" stopColor="#3ee6ff" /></linearGradient>
      <radialGradient id={u('c1')}><stop offset="0" stopColor="#fff" /><stop offset=".4" stopColor="#ffd0e6" /><stop offset="1" stopColor="#ff3d8b" /></radialGradient>
      <radialGradient id={u('c2')}><stop offset="0" stopColor="#fff" /><stop offset=".4" stopColor="#d4fbff" /><stop offset="1" stopColor="#1fb6ff" /></radialGradient>
    </defs>
    <circle className="art-glow" cx="50" cy="52" r="42" fill={`url(#${u('h')})`} />
    {[[14, 18], [84, 16], [88, 74], [12, 80], [60, 12], [32, 90]].map(([x, y], i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.4}s` }} cx={x} cy={y} r="1" fill="#fff" />)}
    <g className="art-float">
      <path d="M50 86C30 70 16 58 18 40c2-14 18-18 28-8" stroke={`url(#${u('t1')})`} strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M50 86C70 70 84 58 82 40c-2-14-18-18-28-8" stroke={`url(#${u('t2')})`} strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M50 86C30 70 16 58 18 40c2-14 18-18 28-8" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d="M50 86C70 70 84 58 82 40c-2-14-18-18-28-8" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <circle className="art-pulse" cx="45" cy="31" r="8" fill={`url(#${u('c1')})`} />
      <circle className="art-pulse" style={{ animationDelay: '.6s' }} cx="55" cy="31" r="8" fill={`url(#${u('c2')})`} />
      <circle cx="50" cy="30" r="4.5" fill="#fff" className="art-core" />
    </g>
    <Sparks pts={[[50, 50, 4], [30, 26, 2], [72, 24, 2.2]]} />
  </>),

  alliance: u => (<>
    <defs>
      <radialGradient id={u('h')} cx="50%" cy="45%" r="50%"><stop offset="0" stopColor="#ffd1ea" stopOpacity=".85" /><stop offset="1" stopColor="#ff5f98" stopOpacity="0" /></radialGradient>
      <linearGradient id={u('gold')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff3c0" /><stop offset=".35" stopColor="#e5a823" /><stop offset=".6" stopColor="#fff0b0" /><stop offset="1" stopColor="#9a5d00" /></linearGradient>
      <linearGradient id={u('gem')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e6fbff" /><stop offset=".5" stopColor="#8fd8ff" /><stop offset="1" stopColor="#6a6bff" /></linearGradient>
    </defs>
    <circle className="art-glow" cx="50" cy="48" r="42" fill={`url(#${u('h')})`} />
    <ellipse className="art-shadow" cx="50" cy="90" rx="22" ry="4" fill="#000" opacity=".35" />
    <g className="art-float">
      <ellipse cx="50" cy="64" rx="24" ry="20" fill="none" stroke={`url(#${u('gold')})`} strokeWidth="7" />
      <ellipse cx="50" cy="64" rx="24" ry="20" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeDasharray="30 120" className="art-run" />
      <path d="M40 44h20l-4 6H44z" fill={`url(#${u('gold')})`} />
      <g className="art-gem">
        <path d="M50 18l14 10-14 18-14-18z" fill={`url(#${u('gem')})`} />
        <path d="M50 18l14 10H36z" fill="#fff" opacity=".7" />
        <path d="M36 28h28L50 46z" fill="#5a7bff" opacity=".35" />
        <path d="M50 18v28M43 28l7 18 7-18" stroke="#fff" strokeOpacity=".7" strokeWidth=".7" fill="none" />
        <path d="M42 24l3-3" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </g>
    <Sparks pts={[[66, 20, 4], [30, 30, 2.4], [78, 60, 2], [22, 66, 1.8]]} />
  </>),

  citrouille: u => (<>
    <defs>
      <radialGradient id={u('h')} cx="50%" cy="60%" r="50%"><stop offset="0" stopColor="#ffb36b" stopOpacity=".8" /><stop offset="1" stopColor="#ff6b2b" stopOpacity="0" /></radialGradient>
      <radialGradient id={u('p')} cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="#ffc06a" /><stop offset=".55" stopColor="#f2711c" /><stop offset="1" stopColor="#8c2e06" /></radialGradient>
      <radialGradient id={u('in')}><stop offset="0" stopColor="#fff6b0" /><stop offset=".6" stopColor="#ffcc33" /><stop offset="1" stopColor="#ff8a00" /></radialGradient>
    </defs>
    <circle className="art-glow" cx="50" cy="62" r="42" fill={`url(#${u('h')})`} />
    <ellipse className="art-shadow" cx="50" cy="90" rx="28" ry="4.5" fill="#000" opacity=".4" />
    <g className="art-float">
      <path d="M50 34c-2-8 0-14 6-17" stroke="#3f6b22" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M56 20c8-4 16 0 18 6-8 2-14 0-18-6z" fill="#5fae38" />
      <path d="M50 34C30 30 16 44 18 62s16 26 32 26 30-8 32-26-12-32-32-28z" fill={`url(#${u('p')})`} />
      <path d="M50 34c-8 6-10 40 0 54M50 34c8 6 10 40 0 54M32 38c-8 10-8 36 4 48M68 38c8 10 8 36-4 48" stroke="#8c2e06" strokeOpacity=".45" strokeWidth="1.4" fill="none" />
      <g className="art-candle">
        <path d="M38 52c-2-3-7-2-6 2 0 3 6 6 6 6s6-3 6-6c1-4-4-5-6-2z" fill={`url(#${u('in')})`} />
        <path d="M62 52c-2-3-7-2-6 2 0 3 6 6 6 6s6-3 6-6c1-4-4-5-6-2z" fill={`url(#${u('in')})`} />
        <path d="M34 68q16 12 32 0l-4 4-4-3-4 4-4-4-4 4-4-4-4 3z" fill={`url(#${u('in')})`} />
      </g>
      <path d="M28 46c2-6 8-9 12-9" stroke="#fff" strokeOpacity=".45" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </g>
    <Sparks pts={[[18, 30, 2.6], [84, 36, 2.2], [80, 74, 1.8]]} c="#ffe9a8" />
  </>),

  hibou: u => (<>
    <defs>
      <radialGradient id={u('h')} cx="62%" cy="30%" r="45%"><stop offset="0" stopColor="#fff2c2" stopOpacity=".9" /><stop offset="1" stopColor="#9d72ff" stopOpacity="0" /></radialGradient>
      <linearGradient id={u('b')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a6bff" /><stop offset="1" stopColor="#3a1f8f" /></linearGradient>
      <radialGradient id={u('belly')} cx="50%" cy="30%" r="70%"><stop offset="0" stopColor="#e9dcff" /><stop offset="1" stopColor="#a58cff" /></radialGradient>
      <radialGradient id={u('eye')}><stop offset="0" stopColor="#fff6c0" /><stop offset=".6" stopColor="#ffc23d" /><stop offset="1" stopColor="#c47a00" /></radialGradient>
    </defs>
    <circle className="art-glow" cx="66" cy="26" r="34" fill={`url(#${u('h')})`} />
    <path d="M74 14a12 12 0 1 0 8 20 10 10 0 1 1-8-20z" fill="#fff4c8" className="art-moon" />
    {[[16, 14], [34, 8], [88, 50], [12, 44]].map(([x, y], i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.5}s` }} cx={x} cy={y} r="1" fill="#fff" />)}
    <path d="M8 84q42-6 84 2" stroke="#5a3a22" strokeWidth="5" strokeLinecap="round" fill="none" />
    <path d="M70 84q8-6 14-4" stroke="#5a3a22" strokeWidth="3" strokeLinecap="round" fill="none" />
    <circle cx="82" cy="79" r="3" fill="#3ee08f" />
    <g className="art-float">
      <path d="M30 34l6 8M70 34l-6 8" stroke="#3a1f8f" strokeWidth="5" strokeLinecap="round" />
      <path d="M50 30c-18 0-24 14-24 28s8 26 24 26 24-12 24-26-6-28-24-28z" fill={`url(#${u('b')})`} />
      <path d="M50 52c-10 0-14 8-14 16s6 14 14 14 14-6 14-14-4-16-14-16z" fill={`url(#${u('belly')})`} />
      <path d="M44 62l3 2 3-2 3 2 3-2M44 70l3 2 3-2 3 2 3-2" stroke="#7a5ae0" strokeWidth="1" fill="none" />
      <circle cx="41" cy="46" r="9" fill="#efe6ff" /><circle cx="59" cy="46" r="9" fill="#efe6ff" />
      <g className="art-blink">
        <circle cx="41" cy="46" r="6.5" fill={`url(#${u('eye')})`} /><circle cx="59" cy="46" r="6.5" fill={`url(#${u('eye')})`} />
        <circle cx="41" cy="46" r="3" fill="#1a0f3d" /><circle cx="59" cy="46" r="3" fill="#1a0f3d" />
        <circle cx="42.4" cy="44.6" r="1.2" fill="#fff" /><circle cx="60.4" cy="44.6" r="1.2" fill="#fff" />
      </g>
      <path d="M47 52l3 5 3-5z" fill="#ffb23d" />
      <path d="M44 83l-2 3M50 84v3M56 83l2 3" stroke="#ffb23d" strokeWidth="2" strokeLinecap="round" />
    </g>
    <Sparks pts={[[22, 24, 2.4], [88, 66, 2]]} c="#fff4c8" />
  </>),
};

export const hasArt = id => !!ART[id];

/** The illustration of a card (or null when it has none yet: the card then shows its emoji). */
export function CardArt({ id, still = false }) {
  const raw = useId().replace(/:/g, '');
  if (!ART[id]) return null;
  const u = k => `${raw}${k}`;
  return <svg className={`card-art${still ? ' still' : ''}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false">{ART[id](u)}</svg>;
}
