/* Animated emotes: original little scenes played full screen (two Balisou mascots, hands, flowers…).
   Each one lasts about 3.5 s; they only use SVG and CSS animations. */

// a Balisou mascot: a round little character (pink or cyan), its face changes with the emote
function Mascot({ c = '#ff5fa8', c2 = '#c2185b', face = 'smile', id }) {
  return (
    <g>
      <defs>
        <radialGradient id={`${id}b`} cx="38%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset=".25" stopColor={c} /><stop offset="1" stopColor={c2} /></radialGradient>
      </defs>
      <ellipse cx="0" cy="44" rx="26" ry="5" fill="#000" opacity=".25" />
      <path d="M-30 10C-30-18-16-34 0-34S30-18 30 10C30 32 16 42 0 42S-30 32-30 10z" fill={`url(#${id}b)`} />
      <ellipse cx="-12" cy="-18" rx="8" ry="5" fill="#fff" opacity=".35" transform="rotate(-25 -12 -18)" />
      {face === 'laugh' ? <>
        <path d="M-15 -4q5-6 10 0M5 -4q5-6 10 0" stroke="#2a0a1e" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M-12 8q12 16 24 0z" fill="#2a0a1e" /><path d="M-7 13q7 5 14 0" fill="#ff7aa8" />
      </> : face === 'kiss' ? <>
        <path d="M-15 -2q5-4 10 0M5 -2q5-4 10 0" stroke="#2a0a1e" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path d="M0 6c-4-3-8 0-4 4 2 2 4 3 4 3s2-1 4-3c4-4 0-7-4-4z" fill="#d81b3a" />
      </> : face === 'cool' ? <>
        <path d="M-22 -8h18l-2 8h-14zM4 -8h18l-2 8H6zM-4 -6h8" fill="#0b0b1a" stroke="#0b0b1a" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M-18 -6l6 0" stroke="#5ff" strokeWidth="1.2" /><path d="M8 -6l6 0" stroke="#5ff" strokeWidth="1.2" />
        <path d="M-8 12q8 6 16 0" stroke="#2a0a1e" strokeWidth="3" strokeLinecap="round" fill="none" />
      </> : <>
        <g className="em-blink"><ellipse cx="-10" cy="-4" rx="4" ry="5.5" fill="#2a0a1e" /><ellipse cx="10" cy="-4" rx="4" ry="5.5" fill="#2a0a1e" />
          <circle cx="-8.6" cy="-6" r="1.6" fill="#fff" /><circle cx="11.4" cy="-6" r="1.6" fill="#fff" /></g>
        <path d="M-8 9q8 8 16 0" stroke="#2a0a1e" strokeWidth="3" strokeLinecap="round" fill="none" />
      </>}
      <ellipse cx="-19" cy="6" rx="5" ry="3" fill="#ff7aa8" opacity=".55" /><ellipse cx="19" cy="6" rx="5" ry="3" fill="#ff7aa8" opacity=".55" />
    </g>
  );
}
const Heart = ({ x = 0, y = 0, s = 1, c = '#ff3d8b', cls = '', d = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><path className={cls} style={{ animationDelay: `${d}s` }} d="M0 8C-10 1-14-4-14-9c0-5 4-8 8-8 3 0 5 2 6 4 1-2 3-4 6-4 4 0 8 3 8 8 0 5-4 10-14 17z" fill={c} /></g>
);
const Star = ({ x, y, s = 1, c = '#ffd75e', d = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><path className="em-pop" style={{ animationDelay: `${d}s` }} d="M0-10L2.6-3.2 10-3 4.2 1.6 6.2 9 0 4.8-6.2 9-4.2 1.6-10-3-2.6-3.2z" fill={c} /></g>
);

const SCENES = {
  // two mascots run into each other's arms; hearts rise
  calin: () => (<>
    <g className="em-in-l"><g transform="translate(118 160)"><Mascot id="em-a" /></g></g>
    <g className="em-in-r"><g transform="translate(182 160) scale(-1 1)"><Mascot id="em-b" c="#4fd8ff" c2="#1565c0" /></g></g>
    <g className="em-squeeze-arms"><path d="M126 166q24 14 48 0" stroke="#ff8ac0" strokeWidth="9" strokeLinecap="round" fill="none" /></g>
    {[0, 1, 2, 3, 4].map(i => <Heart key={i} x={110 + i * 20} y={96} s={0.7 + (i % 2) * 0.3} cls="em-rise" d={1 + i * 0.18} c={i % 2 ? '#ff7aa8' : '#ff3d8b'} />)}
  </>),
  // two hands meet in the middle: clap, burst
  highfive: () => (<>
    {[['l', 'translate(128 160) rotate(16)', '#ffcba4', '#ff3d8b'], ['r', 'translate(172 160) scale(-1 1) rotate(16)', '#c68456', '#2ee6ff']].map(([s, tr, skin, cuff]) => (
      <g key={s} className={`em-hand-${s}`}><g transform={tr}>
        {[[-17, 30], [-7.5, 36], [2, 34], [11.5, 26]].map(([x, h], i) => <rect key={i} x={x} y={-6 - h} width="8.5" height={h + 8} rx="4.2" fill={skin} stroke="#5a3418" strokeOpacity=".25" strokeWidth="1.2" />)}
        <rect x="-19" y="-10" width="40" height="40" rx="15" fill={skin} stroke="#5a3418" strokeOpacity=".25" strokeWidth="1.2" />
        <rect x="-34" y="0" width="22" height="10" rx="5" fill={skin} stroke="#5a3418" strokeOpacity=".25" strokeWidth="1.2" transform="rotate(-38 -18 6)" />
        <path d="M-10 6q8 6 18 0" stroke="#5a3418" strokeOpacity=".25" strokeWidth="1.4" fill="none" />
        <rect x="-17" y="28" width="36" height="12" rx="5" fill={cuff} />
      </g></g>
    ))}
    <g className="em-burst" transform="translate(150 100)">
      {Array.from({ length: 12 }, (_, i) => <path key={i} d="M0-26v-16" stroke={['#ffd75e', '#ff3d8b', '#2ee6ff'][i % 3]} strokeWidth="5" strokeLinecap="round" transform={`rotate(${i * 30})`} />)}
    </g>
    <Star x={92} y={84} s={1.4} d={1.15} /><Star x={212} y={78} s={1.1} d={1.25} c="#2ee6ff" /><Star x={226} y={150} s={0.9} d={1.35} c="#ff3d8b" />
  </>),
  // a mascot dances under a disco ball; notes fly
  danse: () => (<>
    <g transform="translate(150 42)"><g className="em-spin"><circle r="20" fill="#cfd6e6" />{Array.from({ length: 16 }, (_, i) => <rect key={i} x={-20 + (i % 4) * 10} y={-20 + Math.floor(i / 4) * 10} width="9" height="9" fill={i % 3 ? '#e8edf7' : '#8fa0c8'} />)}</g>
      <path d="M0-20v-26" stroke="#8fa0c8" strokeWidth="2" /></g>
    {Array.from({ length: 6 }, (_, i) => <path key={i} className="em-ray" style={{ animationDelay: `${i * 0.2}s` }} d={`M150 42L${40 + i * 44} 280`} stroke={['#ff3d8b', '#2ee6ff', '#ffd75e', '#7c5cff', '#19d38a', '#ff8a3d'][i]} strokeWidth="10" strokeOpacity=".22" />)}
    <g className="em-dance"><g transform="translate(150 196)"><Mascot id="em-d" face="cool" c="#b28cff" c2="#5a2bd6" />
      <path className="em-arm-l" d="M-26 4q-20-10-24-30" stroke="#8a62f0" strokeWidth="8" strokeLinecap="round" fill="none" />
      <path className="em-arm-r" d="M26 4q20-10 24-30" stroke="#8a62f0" strokeWidth="8" strokeLinecap="round" fill="none" /></g></g>
    {[0, 1, 2].map(i => <g key={i} transform={`translate(${70 + i * 80} 150)`}><path className="em-note" style={{ animationDelay: `${0.3 + i * 0.4}s` }} d="M0 0v-22l14-4v20M0 0a5 4 0 1 1-.1 0M14-6a5 4 0 1 1-.1 0" stroke="#fff" strokeWidth="3" fill="#fff" /></g>)}
  </>),
  // lips blow a kiss: a heart flies across and lands big
  bisou: () => (<>
    <g transform="translate(70 150)"><Mascot id="em-k" face="kiss" /></g>
    <g className="em-fly"><Heart x={0} y={0} s={2} c="#ff3d8b" /></g>
    {[0, 1, 2, 3].map(i => <Heart key={i} x={110 + i * 30} y={140 - i * 14} s={0.5} cls="em-trail" d={0.3 + i * 0.15} c="#ff9ac0" />)}
    <g className="em-land"><Heart x={225} y={92} s={3.2} c="#ff3d8b" /></g>
  </>),
  // a mascot rolls with laughter, tears fly, HA HA bounces
  mdr: () => (<>
    <g className="em-shake"><g transform="translate(150 170)"><Mascot id="em-m" face="laugh" c="#ffd23f" c2="#e08a00" />
      <path className="em-tear" d="M-28-8q-10 2-14 10" stroke="#5fd3ff" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path className="em-tear r" d="M28-8q10 2 14 10" stroke="#5fd3ff" strokeWidth="5" strokeLinecap="round" fill="none" /></g></g>
    {['H', 'A', 'H', 'A', '!'].map((ch, i) => <text key={i} className="em-bounce" style={{ animationDelay: `${i * 0.12}s` }} x={84 + i * 32} y="92" fontSize="38" fontWeight="900" fill={i % 2 ? '#ffd23f' : '#fff'} fontFamily="Oswald, system-ui, sans-serif" textAnchor="middle">{ch}</text>)}
  </>),
  // flames rise; a cool mascot in the middle
  feu: () => (<>
    {Array.from({ length: 9 }, (_, i) => (
      <g key={i} transform={`translate(${20 + i * 33} 300)`}><path className="em-flame" style={{ animationDelay: `${(i * 0.17) % 0.9}s` }}
        d="M0 0c-22 0-28-22-14-44 4 10 10 12 10 12-4-22 8-40 22-52-2 18 18 30 18 54 0 20-14 30-36 30z" fill={['#ff3d1f', '#ff7a1f', '#ffb020'][i % 3]} opacity=".9" /></g>
    ))}
    <g className="em-pop-in"><g transform="translate(150 150)"><Mascot id="em-f" face="cool" c="#ff8a3d" c2="#c2410c" /></g></g>
    <text className="em-pop-in" x="150" y="76" textAnchor="middle" fontSize="34" fontWeight="900" fill="#ffe96a" stroke="#c2410c" strokeWidth="2" fontFamily="Oswald, system-ui, sans-serif">EN FEU</text>
  </>),
  // a bouquet grows and blooms, petals fall
  bouquet: () => (<>
    {[[-40, -150], [-14, -176], [14, -170], [40, -146], [0, -128]].map(([x, y], i) => (
      <g key={i} transform="translate(150 280)">
        <path className="em-grow" style={{ animationDelay: `${i * 0.12}s` }} d={`M0 0Q${x * 0.4} ${y * 0.5} ${x} ${y}`} stroke="#2fbf5b" strokeWidth="5" fill="none" strokeLinecap="round" pathLength="1" />
        <g transform={`translate(${x} ${y})`}><g className="em-bloom" style={{ animationDelay: `${0.7 + i * 0.12}s` }}>
          {Array.from({ length: 6 }, (_, k) => <ellipse key={k} cx="0" cy="-12" rx="8" ry="13" fill={['#ff3d8b', '#ff8ac0', '#ffd23f', '#b28cff', '#ff6a3d'][i]} transform={`rotate(${k * 60})`} />)}
          <circle r="7" fill="#ffe96a" /></g></g>
      </g>
    ))}
    <path d="M120 230l30 60 30-60z" fill="#ffc2d8" stroke="#ff3d8b" strokeWidth="2" />
    <path d="M136 262h28" stroke="#ff3d8b" strokeWidth="6" strokeLinecap="round" />
    {Array.from({ length: 10 }, (_, i) => <ellipse key={i} className="em-petal" style={{ animationDelay: `${1.2 + i * 0.15}s` }} cx={40 + i * 24} cy="-10" rx="4" ry="7" fill="#ff8ac0" />)}
  </>),
  // a golden cup drops, bounces and shines
  trophee: () => (<>
    <g className="em-drop"><g transform="translate(150 160)">
      <defs><linearGradient id="em-gold" x1="0" x2="1"><stop offset="0" stopColor="#fff1b0" /><stop offset=".45" stopColor="#e5a823" /><stop offset="1" stopColor="#9a5d00" /></linearGradient></defs>
      <path d="M-40-60h80v20c0 30-18 50-40 52-22-2-40-22-40-52z" fill="url(#em-gold)" />
      <path d="M-40-50c-22 0-26 30 0 36M40-50c22 0 26 30 0 36" stroke="#e5a823" strokeWidth="8" fill="none" />
      <path d="M-8 12h16v24h-16z" fill="#c98a00" /><path d="M-32 36h64v14h-64z" fill="url(#em-gold)" /><path d="M-24 50h48v10h-48z" fill="#5a3a10" />
      <path d="M-26-50c0 26 8 40 14 46" stroke="#fff" strokeOpacity=".6" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M0-40l5 11 12 1-9 8 3 12-11-7-11 7 3-12-9-8 12-1z" fill="#fff8d8" />
    </g></g>
    <g className="em-shine" transform="translate(150 140)">{Array.from({ length: 16 }, (_, i) => <path key={i} d="M0-80v-40" stroke="#ffd75e" strokeWidth="4" strokeOpacity=".5" strokeLinecap="round" transform={`rotate(${i * 22.5})`} />)}</g>
    <Star x={70} y={90} s={1.4} d={1.1} /><Star x={234} y={100} s={1.2} d={1.3} /><Star x={60} y={210} s={1} d={1.5} c="#2ee6ff" /><Star x={246} y={220} s={1} d={1.6} c="#ff3d8b" />
  </>),
};

export const hasEmote = id => !!SCENES[id];

/** The emote, full screen (pointer-events go through to close it). */
export function EmoteScene({ id }) {
  const S = SCENES[id];
  if (!S) return null;
  return (
    <div className={`emote em-${id}`} data-testid="emote">
      <svg viewBox="0 0 300 300" aria-hidden="true">{S()}</svg>
    </div>
  );
}

/** A small still preview (picker, shop). */
export function EmoteThumb({ id }) {
  const S = SCENES[id];
  if (!S) return null;
  return <svg className={`emote-thumb em-${id}`} viewBox="30 30 240 240" aria-hidden="true">{S()}</svg>;
}
