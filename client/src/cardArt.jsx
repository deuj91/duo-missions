import { useId } from 'react';
import { BG } from './cardArtKit.jsx';
import { ART2 } from './cardArt2.jsx';
import { ART3 } from './cardArt3.jsx';
import { ART4 } from './cardArt4.jsx';
import { sagaArt } from './saga/index.jsx';
import { usePhotos, photoUrl, hasPhoto } from './cardPhoto.js';

// the cards whose hero was cut out of the painting (client/public/cuts/<id>.webp)
const CUTS = new Set(['f-vaisseaux-44', 'f-glitch-15', 'f-bio-30', 'f-holo-15', 'e-givre-03', 'e-coeurs-03']);

/* Balisou's own card illustrations (original vector art). Every drawing is made of layers that move:
   a halo that breathes, the subject that floats above its shadow, a light that sweeps, sparkles.
   Gradient ids are made unique per card (useId), since many cards share the page. */

const Sparks = ({ pts, c = '#fff' }) => pts.map(([x, y, s], i) => (
  <path key={i} className="art-spark" style={{ animationDelay: `${(i * 0.37) % 2}s` }} fill={c}
    d={`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`} />
));

const ART1 = {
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
      <linearGradient id={u('sky')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b2f7a" /><stop offset=".45" stopColor="#5a6fe0" /><stop offset=".75" stopColor="#ff9ab8" /><stop offset="1" stopColor="#ffd38a" /></linearGradient>
      <radialGradient id={u('sun')}><stop offset="0" stopColor="#fff6d0" /><stop offset=".35" stopColor="#ffd38a" stopOpacity=".9" /><stop offset="1" stopColor="#ff9ab8" stopOpacity="0" /></radialGradient>
      <linearGradient id={u('mt1')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6b4fb8" /><stop offset="1" stopColor="#3b2a7a" /></linearGradient>
      <linearGradient id={u('mt2')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a2470" /><stop offset="1" stopColor="#1c1240" /></linearGradient>
      <linearGradient id={u('s1')} x1="0" x2="1"><stop offset="0" stopColor="#b0123f" /><stop offset=".45" stopColor="#ff4f8b" /><stop offset=".7" stopColor="#ff86b0" /><stop offset="1" stopColor="#8a0c33" /></linearGradient>
      <linearGradient id={u('s2')} x1="0" x2="1"><stop offset="0" stopColor="#c98a00" /><stop offset=".45" stopColor="#ffd84a" /><stop offset=".7" stopColor="#fff1a8" /><stop offset="1" stopColor="#a86a00" /></linearGradient>
      <linearGradient id={u('s3')} x1="0" x2="1"><stop offset="0" stopColor="#3a1a9c" /><stop offset=".45" stopColor="#7a52ff" /><stop offset=".7" stopColor="#a98cff" /><stop offset="1" stopColor="#2a1270" /></linearGradient>
      <radialGradient id={u('env')} cx="34%" cy="28%" r="75%"><stop offset="0" stopColor="#fff" stopOpacity=".38" /><stop offset=".35" stopColor="#fff" stopOpacity=".04" /><stop offset=".75" stopColor="#000" stopOpacity=".05" /><stop offset="1" stopColor="#000" stopOpacity=".45" /></radialGradient>
      <linearGradient id={u('rim')} x1="1" y1="0" x2="0" y2="0"><stop offset="0" stopColor="#ffd38a" stopOpacity=".9" /><stop offset=".25" stopColor="#ffd38a" stopOpacity="0" /></linearGradient>
      <linearGradient id={u('bk')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d9964f" /><stop offset="1" stopColor="#7a4518" /></linearGradient>
      <clipPath id={u('cl')}><path d="M50 8C27 8 16 25 18 42c2 14 15 23 23 33h18c8-10 21-19 23-33C84 25 73 8 50 8z" /></clipPath>
    </defs>
    <g className="art-bg">
      <rect x="-10" y="-10" width="120" height="120" fill={`url(#${u('sky')})`} />
      <circle className="art-glow" cx="74" cy="70" r="22" fill={`url(#${u('sun')})`} />
      {[[12, 12], [30, 6], [88, 10], [62, 18], [8, 34]].map(([x, y], i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.45}s` }} cx={x} cy={y} r=".8" fill="#fff" />)}
      <path d="M-5 84l18-14 12 8 16-16 14 12 12-8 22 18v30H-5z" fill={`url(#${u('mt1')})`} opacity=".85" />
      <path d="M-5 92l14-8 14 6 18-10 16 9 14-6 34 10v20H-5z" fill={`url(#${u('mt2')})`} />
    </g>
    <g className="art-mid">
      <g className="art-cloud"><path d="M2 60c0-5 6-8 10-4 2-6 12-6 13 1 5-1 8 3 7 6H4c-1 0-2-1-2-3z" fill="#ffe1ee" opacity=".9" /><path d="M8 62h22" stroke="#fff" strokeOpacity=".8" strokeWidth="1.2" strokeLinecap="round" /></g>
      <g className="art-cloud slow"><path d="M70 30c0-4 5-6 8-3 2-4 9-4 10 1 3-1 6 2 5 4H71c-1 0-1-1-1-2z" fill="#fff" opacity=".75" /></g>
      <path className="art-bird" d="M22 22q3-3 6 0q3-3 6 0" stroke="#2a1a5a" strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </g>
    <g className="art-float">
      <g clipPath={`url(#${u('cl')})`}>
        <rect x="16" y="6" width="70" height="72" fill={`url(#${u('s3')})`} />
        <path d="M50 6C36 28 36 58 44 78h12c8-20 8-50-6-72z" fill={`url(#${u('s1')})`} />
        <path d="M50 6c-6 24-6 52-2 72h4c4-20 4-48-2-72z" fill={`url(#${u('s2')})`} />
        <path d="M28 8C20 30 26 58 40 78h-4C20 60 12 30 28 8zM72 8c8 22 2 50-12 70h4c16-18 24-48 8-70z" fill={`url(#${u('s2')})`} opacity=".9" />
        <path d="M14 30h72M14 50h72" stroke="#000" strokeOpacity=".12" strokeWidth=".8" />
        <rect x="0" y="0" width="100" height="100" fill={`url(#${u('env')})`} />
        <rect x="0" y="0" width="100" height="100" fill={`url(#${u('rim')})`} />
        <rect className="art-sweep" x="-30" y="0" width="14" height="90" fill="#fff" opacity=".3" transform="skewX(-18)" />
      </g>
      <path d="M50 8C27 8 16 25 18 42c2 14 15 23 23 33h18c8-10 21-19 23-33C84 25 73 8 50 8z" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth=".8" />
      <g className="art-heart"><path d="M50 32c-3-5-12-3-11 4 1 6 11 11 11 11s10-5 11-11c1-7-8-9-11-4z" fill="#fff" /><path d="M43 34c1-2 3-3 5-2" stroke="#ff4f8b" strokeWidth="1.2" strokeLinecap="round" fill="none" /></g>
      <path d="M41 75l3 9M59 75l-3 9M47 75l1 9M53 75l-1 9" stroke="#3a2412" strokeWidth=".8" />
      <path d="M46 75c2 3 6 3 8 0" stroke="#ffb02e" strokeWidth="3.2" strokeLinecap="round" className="art-flame" />
      <circle cx="50" cy="77" r="3" fill="#ffd38a" opacity=".5" className="art-flame" />
      <path d="M42 84h16l-2 9H44z" fill={`url(#${u('bk')})`} />
      <path d="M42 84h16v2.2H42z" fill="#f0b878" />
      <path d="M44 88h12M45 91h10" stroke="#5a3110" strokeOpacity=".5" strokeWidth=".6" />
      <path d="M58 86l6-3v4z" fill="#ff4f8b" className="art-flag" />
    </g>
    <Sparks pts={[[20, 44, 2.2], [84, 46, 2.6], [30, 86, 1.6]]} c="#fff6d0" />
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
      <linearGradient id={u('sky')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d0830" /><stop offset=".6" stopColor="#2b1670" /><stop offset="1" stopColor="#4a2a9c" /></linearGradient>
      <radialGradient id={u('halo')} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#fff4c8" stopOpacity=".55" /><stop offset="1" stopColor="#9d72ff" stopOpacity="0" /></radialGradient>
      <radialGradient id={u('moon')} cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="#fffbe8" /><stop offset=".7" stopColor="#ffe9a0" /><stop offset="1" stopColor="#e0b850" /></radialGradient>
      <linearGradient id={u('b')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a68cff" /><stop offset=".5" stopColor="#6a48e0" /><stop offset="1" stopColor="#2a1478" /></linearGradient>
      <linearGradient id={u('w')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5a3cc8" /><stop offset="1" stopColor="#24105e" /></linearGradient>
      <radialGradient id={u('belly')} cx="50%" cy="25%" r="80%"><stop offset="0" stopColor="#fff4ff" /><stop offset=".6" stopColor="#d7c6ff" /><stop offset="1" stopColor="#9a80f0" /></radialGradient>
      <radialGradient id={u('eye')} cx="45%" cy="40%"><stop offset="0" stopColor="#fffbd8" /><stop offset=".45" stopColor="#ffd23f" /><stop offset=".85" stopColor="#e08a00" /><stop offset="1" stopColor="#7a3f00" /></radialGradient>
      <radialGradient id={u('fly')}><stop offset="0" stopColor="#fbffb0" /><stop offset=".4" stopColor="#d8ff5a" stopOpacity=".8" /><stop offset="1" stopColor="#d8ff5a" stopOpacity="0" /></radialGradient>
      <linearGradient id={u('br')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a5236" /><stop offset="1" stopColor="#3a2212" /></linearGradient>
    </defs>
    <g className="art-bg">
      <rect x="-10" y="-10" width="120" height="120" fill={`url(#${u('sky')})`} />
      {[[10, 10], [24, 26], [40, 8], [86, 40], [92, 14], [8, 50], [60, 30]].map(([x, y], i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.37}s` }} cx={x} cy={y} r={i % 3 ? .7 : 1.1} fill="#fff" />)}
      <circle className="art-glow" cx="70" cy="24" r="24" fill={`url(#${u('halo')})`} />
      <circle cx="70" cy="24" r="12" fill={`url(#${u('moon')})`} className="art-moon" />
      <circle cx="66" cy="21" r="2.2" fill="#e0b850" opacity=".45" /><circle cx="73" cy="28" r="1.6" fill="#e0b850" opacity=".4" /><circle cx="74" cy="19" r="1" fill="#e0b850" opacity=".4" />
      <path d="M-5 78l8-12 6 8 7-16 8 14 6-8 8 14H-5zM70 80l8-14 6 6 7-14 9 18v8H70z" fill="#160a40" />
    </g>
    <g className="art-mid">
      <path d="M-2 84q30-8 70-2 20 3 34 0" stroke={`url(#${u('br')})`} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M70 82q8-8 16-8" stroke="#5a3a22" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M84 74c3-3 7-2 8 1-3 2-6 2-8-1z" fill="#3ee08f" /><path d="M80 77c1-4 5-6 8-4-2 3-5 4-8 4z" fill="#2bb873" />
      {[[16, 64, 0], [88, 58, .7], [26, 40, 1.3]].map(([x, y, d], i) => <circle key={i} className="art-firefly" style={{ animationDelay: `${d}s` }} cx={x} cy={y} r="3" fill={`url(#${u('fly')})`} />)}
    </g>
    <ellipse className="art-shadow" cx="50" cy="83" rx="15" ry="2" fill="#000" opacity=".35" />
    <g className="art-float">
      <path d="M33 38l-2-9 9 6zM67 38l2-9-9 6z" fill="#3a1f8f" />
      <path d="M50 32c-19 0-25 15-25 29s9 24 25 24 25-10 25-24-6-29-25-29z" fill={`url(#${u('b')})`} />
      <path d="M27 54c-4 8-3 20 6 26 2-10 1-20-6-26zM73 54c4 8 3 20-6 26-2-10-1-20 6-26z" fill={`url(#${u('w')})`} />
      <path d="M29 62c2 3 3 7 3 11M71 62c-2 3-3 7-3 11" stroke="#a68cff" strokeOpacity=".5" strokeWidth=".8" fill="none" />
      <path d="M50 54c-10 0-14 8-14 15s6 14 14 14 14-6 14-14-4-15-14-15z" fill={`url(#${u('belly')})`} />
      {[[44, 62], [50, 60], [56, 62], [41, 68], [47, 67], [53, 67], [59, 68], [44, 74], [50, 73], [56, 74]].map(([x, y], i) => <path key={i} d={`M${x - 2} ${y}q2 2 4 0`} stroke="#8a6ae8" strokeWidth=".9" fill="none" />)}
      <path d="M30 44c3-8 10-12 20-12s17 4 20 12c-6-3-13-4-20 2-7-6-14-5-20-2z" fill="#4a2cb0" opacity=".6" />
      <circle cx="40.5" cy="47" r="10" fill="#f4eeff" /><circle cx="59.5" cy="47" r="10" fill="#f4eeff" />
      <circle cx="40.5" cy="47" r="10" fill="none" stroke="#6a48e0" strokeWidth="1.4" /><circle cx="59.5" cy="47" r="10" fill="none" stroke="#6a48e0" strokeWidth="1.4" />
      <g className="art-blink">
        <circle cx="40.5" cy="47" r="7.2" fill={`url(#${u('eye')})`} /><circle cx="59.5" cy="47" r="7.2" fill={`url(#${u('eye')})`} />
        <g className="art-look"><circle cx="41" cy="47" r="3.4" fill="#120a30" /><circle cx="60" cy="47" r="3.4" fill="#120a30" />
          <circle cx="42.4" cy="45.4" r="1.4" fill="#fff" /><circle cx="61.4" cy="45.4" r="1.4" fill="#fff" /><circle cx="39.6" cy="48.6" r=".6" fill="#fff" opacity=".8" /><circle cx="58.6" cy="48.6" r=".6" fill="#fff" opacity=".8" /></g>
      </g>
      <path d="M47 54l3 5.5 3-5.5c-2 1-4 1-6 0z" fill="#ffb23d" /><path d="M48 54.6l2 3" stroke="#fff" strokeOpacity=".6" strokeWidth=".6" />
      <path d="M43 84l-2 3M46 84.5l-.5 3M54 84.5l.5 3M57 84l2 3" stroke="#ffb23d" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M36 36c4-3 9-4 14-4" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </g>
    <Sparks pts={[[24, 20, 2.2], [90, 66, 1.8]]} c="#fff4c8" />
  </>),
};

// the first drawing, put in its meadow; then all the scenes (the later files replace the first sketches)
const graine = ART1.graine;
const ART = { ...ART1, graine: u => (<><g className="art-bg">{BG.debuts(u)}</g>{graine(u)}</>), ...ART2, ...ART3, ...ART4 };
// every drawing is painted edge to edge (a whole scene): it fills the card's window
const SCENES = new Set(Object.keys(ART));
const isFutur = id => id.startsWith('f-');
export const hasArt = id => !!ART[id] || (isFutur(id) && !!sagaArt(id)) || hasPhoto(id);
export const isScene = id => SCENES.has(id) || isFutur(id) || id.startsWith('e-') || id.startsWith('t-') || id.startsWith('v-') || id.startsWith('p-');

/** The illustration of a card (or null when it has none yet: the card then shows its emoji). */
export function CardArt({ id, still = false, sil = false, big = false }) {
  const raw = useId().replace(/:/g, '');
  const photos = usePhotos();
  // the painted illustration, when the server has it: it lives (slow camera, light) and stays veiled until found
  if (photos.has(id)) {
    // a few legendaries have their hero cut out: on the big card it floats above its painting (relief, follows the tilt)
    const relief = big && !sil && CUTS.has(id);
    return (
      <span className={`card-photo${sil ? ' sil' : ''}${still ? ' still' : ''}${relief ? ' relief' : ''}`} aria-hidden="true">
        <img src={photoUrl(id, big)} alt="" decoding="async" draggable="false" />
        {relief && <img className="cp-cut" src={`/cuts/${id}.webp`} alt="" decoding="async" draggable="false" />}
        <i className="cp-light" />
      </span>
    );
  }
  const fx = isFutur(id);
  const draw = fx ? sagaArt(id) : ART[id];
  if (!draw) return null;
  const u = k => `${raw}${k}`;
  const scene = isScene(id) && !sil;
  return <svg className={`card-art${still || sil ? ' still' : ''}${scene ? ' scene' : ''}${sil ? ' sil' : ''}${fx ? ' fx' : ''}`} viewBox={scene ? '4 0 92 100' : '0 0 100 100'} preserveAspectRatio={scene ? 'xMidYMid slice' : 'xMidYMid meet'} aria-hidden="true" focusable="false">{draw(u)}</svg>;
}
