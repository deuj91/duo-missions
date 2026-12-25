/* Saga subjects, part 2: castles and treasures, space, the neon city, machines, arcane magic, crystal,
   the spirits of the North, the sun empire. Same rules as part 1: silhouettes, rim light, glowing details. */
import { f1, mix } from './kit.jsx';
import { Sil, Glow, At, Figure, Constellation, ANIMALS, Dragon } from './subjectsA.jsx';

const Planet = ({ c, x = 50, y = 46, r = 20, col, ring = false, tilt = -18, glow = false }) => {
  const id = `pl${Math.round(x)}${Math.round(r)}`;
  return (<g>
    <defs><radialGradient id={c.u(id)} cx="35%" cy="30%" r="75%"><stop offset="0" stopColor={mix(col, '#ffffff', 0.45)} /><stop offset=".55" stopColor={col} /><stop offset="1" stopColor={mix(col, '#000000', 0.8)} /></radialGradient></defs>
    {glow && <circle cx={x} cy={y} r={r * 1.6} fill={col} opacity=".14" />}
    {ring && <ellipse cx={x} cy={y} rx={r * 1.9} ry={r * 0.42} fill="none" stroke={mix(col, '#ffffff', 0.4)} strokeWidth={r * 0.12} opacity=".7" transform={`rotate(${tilt} ${x} ${y})`} strokeDasharray={`${f1(r * 3)} ${f1(r * 3.1)}`} strokeDashoffset={f1(-r * 0.2)} />}
    <circle cx={x} cy={y} r={r} fill={`url(#${c.u(id)})`} />
    <circle cx={x} cy={y} r={r} fill="none" stroke={mix(col, '#ffffff', 0.6)} strokeOpacity=".35" strokeWidth=".5" />
    {ring && <ellipse cx={x} cy={y} rx={r * 1.9} ry={r * 0.42} fill="none" stroke={mix(col, '#ffffff', 0.4)} strokeWidth={r * 0.12} opacity=".8" transform={`rotate(${tilt} ${x} ${y})`} strokeDasharray={`${f1(r * 3)} ${f1(r * 3.1)}`} strokeDashoffset={f1(r * 2.9)} />}
  </g>);
};
const Spaceship = ({ c, x = 50, y = 50, s = 1, warp = false }) => (
  <At x={x} y={y} s={s} cls="art-float">
    {warp && Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${-60 - i * 4} ${-8 + i * 2.2}H-30`} stroke="#ffffff" strokeOpacity={f1(0.15 + (i % 3) * 0.15)} strokeWidth=".5" />)}
    <path className="art-flame" d="M-30-2Q-44 0-30 2Z" fill={c.glowColor} />
    <Sil c={c} d="M-30-4H10L30-1Q34 0 30 1L10 4H-30ZM-18-4L-8-14H2L-4-4ZM-18 4L-8 14H2L-4 4Z" />
    {[-14, -6, 2].map(k => <circle key={k} cx={k} cy="0" r=".8" fill={c.glowColor} />)}
  </At>
);
const Robot = ({ c, x = 50, y = 80, s = 1, eye }) => (
  <At x={x} y={y} s={s}>
    <Sil c={c} d="M-6 0V-6H-3V-4H3V-6H6V0ZM-7-6V-18H7V-6ZM-5-19H5L6-28H-6Z" />
    <path d="M0-28V-32" stroke={c.rim} strokeWidth=".6" /><Glow x={0} y={-33} r={0.8} color={eye || c.glowColor} />
    <rect x="-4" y="-25" width="8" height="3" rx="1.5" fill="#020408" /><circle cx="-2" cy="-23.5" r=".9" fill={eye || c.glowColor} className="art-blink" /><circle cx="2" cy="-23.5" r=".9" fill={eye || c.glowColor} className="art-blink" />
    <Glow x={0} y={-12} r={0.9} color={eye || c.glowColor} />
  </At>
);
const Mech = ({ c, x = 50, y = 86, s = 1, broken = false }) => (
  <At x={x} y={y} s={s}>
    <g transform={broken ? 'rotate(-18 0 0)' : undefined}>
      <Sil c={c} d="M-10 0L-8-22H-3L-2 0ZM2 0L3-22H8L10 0ZM-14-22L-12-46H12L14-22ZM-20-44L-26-24L-22-22L-14-40ZM20-44L26-24L22-22L14-40ZM-7-46L-6-56H6L7-46Z" />
      <rect x="-4" y="-53" width="8" height="2.4" fill="#020408" /><Glow x={0} y={-52} r={0.9} color={broken ? '#ff3d3d' : c.glowColor} />
      <Glow x={0} y={-34} r={1.8} color={c.glowColor} />
    </g>
  </At>
);
const Castle = ({ c, x = 50, y = 84, s = 1, lit = true }) => (
  <At x={x} y={y} s={s}>
    <Sil c={c} d="M-30 0V-20H-26V-24H-22V-20H-18V-34L-14-40L-10-34V-20H-4V-42L0-52L4-42V-20H10V-34L14-40L18-34V-20H22V-24H26V-20H30V0Z" />
    {lit && [[-14, -28], [0, -36], [14, -28], [-22, -12], [22, -12], [0, -14]].map(([a, b], i) => <rect key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.4}s` }} x={a - 0.6} y={b} width="1.2" height="2" fill="#ffc870" />)}
    <path className="art-flag" d="M0-52V-58L5-56Z" fill={c.accent} />
  </At>
);

const castleSubj = (fam, v, c, R) => {
  switch (fam) {
    case 'castle':
      if (v === 'village') return (<>{[[22, 1], [40, 1.2], [58, 0.9], [76, 1.1]].map(([x, s], i) => <At key={i} x={x} y={84} s={s}><Sil c={c} d="M-7 0V-8L0-14L7-8V0Z" /><rect className="art-flicker" x="-1" y="-6" width="2" height="2.4" fill="#ffc870" /></At>)}</>);
      if (v === 'cliff') return (<><Sil c={c} d="M60 110V60L68 54L80 58L92 52L110 56V110Z" /><Castle c={c} x={80} y={56} s={0.7} /></>);
      if (v === 'burning') return (<><Castle c={c} x={50} y={84} s={1.2} />{Array.from({ length: 5 }, (_, i) => <path key={i} className="art-flame" style={{ animationDelay: `${i * 0.2}s` }} d={`M${24 + i * 13} 62q4-12 8 0z`} fill="#ff7a1a" opacity=".85" />)}</>);
      return <Castle c={c} />;
    case 'ruins': return v === 'alien'
      ? (<>{Array.from({ length: 5 }, (_, i) => <Sil key={i} c={c} d={`M${12 + i * 18} 86L${16 + i * 18} ${f1(40 + R() * 20)}L${22 + i * 18} ${f1(44 + R() * 20)}L${24 + i * 18} 86Z`} />)}<Glow x={50} y={60} r={1.4} color={c.glowColor} /></>)
      : (<><Sil c={c} d="M14 90H86V86H82V82H18V86H14Z" /><Sil c={c} d="M20 50H80L50 34Z" /><Sil c={c} d="M18 52H82V55H18Z" />{[24, 36, 48, 60, 72].map((x, i) => <g key={i}><Sil c={c} d={`M${x} 82V${i === 3 ? 66 : 56}H${x + 4}V82Z`} /><path d={`M${x + 1.4} 80V58M${x + 2.6} 80V58`} stroke={c.rim} strokeOpacity=".2" strokeWidth=".3" /></g>)}<Sil c={c} d="M62 70L66 72L64 82H60Z" /><Glow x={50} y={44} r={1.2} color={c.glowColor} /></>);
    case 'sword': return v === 'raised'
      ? (<><Figure c={c} kind="cape" x={50} y={86} s={1.5} /><path d="M54 48V12" stroke="#ffffff" strokeWidth="1.6" /><path d="M51 48H57" stroke={c.rim} strokeWidth="1.2" /><Glow x={54} y={14} r={2.2} color="#ffffff" /><path className="art-flicker" d="M54 10l-4-10M54 10l5-12M54 10l9-4" stroke="#cfe0ff" strokeWidth=".6" /></>)
      : (<><Sil c={c} d="M30 86Q32 70 50 68Q68 70 70 86Z" /><path d="M50 70V30" stroke={mix('#e8edf7', c.dark, 0.2)} strokeWidth="2" /><path d="M44 40H56M50 40V34" stroke="#ffd75e" strokeWidth="1.6" /><Glow x={50} y={32} r={1.6} color={c.glowColor} /></>);
    case 'hoard': return (<>{Array.from({ length: 40 }, (_, i) => <circle key={i} cx={f1(14 + R() * 72)} cy={f1(70 + R() * 18 - Math.max(0, 14 - Math.abs(50 - (14 + R() * 72)) / 2))} r={f1(1 + R() * 1.6)} fill={['#ffd75e', '#e5a823', '#fff1b0'][i % 3]} stroke="#9a5d00" strokeWidth=".2" />)}<path d="M42 62l3-6 3 4 3-5 3 5 3-4 3 6z" fill="#ffd75e" stroke="#9a5d00" strokeWidth=".3" /><Glow x={50} y={66} r={2} color="#ffe8a0" /></>);
    case 'mountain': return <><Sil c={c} d="M0 92L36 30L44 38L56 18L100 92Z" /><path d="M36 30L40 42L44 38L48 46L56 18L52 34Z" fill="#ffffff" opacity=".5" /></>;
    case 'cliff': return <><Sil c={c} d="M-10 110V30L40 26L60 34L110 28V110Z" />{Array.from({ length: 6 }, (_, i) => <rect key={i} x={10 + i * 15} y="50" width="5" height="9" rx="2.5" fill="#020204" stroke={c.rim} strokeWidth=".3" />)}</>;
    case 'wall': return (<><rect x="-10" y="-10" width="120" height="120" fill={c.dark} opacity=".6" />{Array.from({ length: 24 }, (_, i) => <path key={i} d={['M0 0h4v4h-4z', 'M2 0v6M0 3h4', 'M0 0q2 4 4 0', 'M2 0a2 2 0 1 0 .1 0M2 4v3'][i % 4]} transform={`translate(${10 + (i % 6) * 14} ${16 + Math.floor(i / 6) * 16})`} stroke={c.rim} strokeOpacity=".6" strokeWidth=".6" fill="none" />)}<Glow x={50} y={50} r={2} color={c.glowColor} /></>);
    default: return null;
  }
};

const spaceSubj = (fam, v, c, R) => {
  switch (fam) {
    case 'planet': {
      const P = { ice: ['#a8e0ff', false], ringed: ['#e8c890', true], green: ['#3dbf6a', false], desert: ['#e09a4a', false], gold: ['#ffd75e', true], earth: ['#3a8aff', false] }[v] || ['#8a6cff', true];
      return (<><Planet c={c} col={P[0]} ring={P[1]} r={v === 'earth' ? 14 : 22} glow />{v === 'earth' && <path d="M44 42q4-4 8 0t6 6q-4 2-8 0zM40 52q4 2 6 6" stroke="#2fbf5b" strokeWidth="2.4" fill="none" opacity=".8" />}{v === 'green' && <Planet c={c} col="#cfd6e6" x={78} y={22} r={4} />}</>);
    }
    case 'ship': if (v !== 'warp' && v !== 'big') return null; return v === 'warp' ? <Spaceship c={c} x={56} y={46} s={1.3} warp /> : <><Spaceship c={c} x={52} y={44} s={1.3} /><Planet c={c} col="#3a6aff" x={20} y={94} r={30} /></>;
    case 'station': return v === 'holo'
      ? (<><rect x="20" y="70" width="60" height="6" rx="2" fill={c.sil} stroke={c.rim} strokeWidth=".4" /><path d="M24 70L36 30H64L76 70Z" fill={c.glowColor} opacity=".12" /><g className="art-holo"><circle cx="50" cy="46" r="13" fill="none" stroke={c.glowColor} strokeWidth=".6" /><ellipse cx="50" cy="46" rx="13" ry="4" fill="none" stroke={c.glowColor} strokeWidth=".5" /><ellipse cx="50" cy="46" rx="4" ry="13" fill="none" stroke={c.glowColor} strokeWidth=".5" /></g>{Array.from({ length: 8 }, (_, i) => <circle key={i} className="art-twinkle" cx={f1(40 + R() * 20)} cy={f1(36 + R() * 20)} r=".6" fill={c.glowColor} />)}</>)
      : (<g transform="translate(50 46)"><g className="art-spin slow"><circle r="22" fill="none" stroke={c.sil} strokeWidth="5" /><circle r="22" fill="none" stroke={c.rim} strokeOpacity=".5" strokeWidth=".4" />{[0, 90, 180, 270].map(a => <path key={a} d="M0 0L0-20" stroke={c.sil} strokeWidth="2" transform={`rotate(${a})`} />)}<circle r="5" fill={c.sil} stroke={c.rim} strokeWidth=".4" />{Array.from({ length: 12 }, (_, i) => <circle key={i} cx="0" cy="-22" r=".7" fill={c.glowColor} transform={`rotate(${i * 30})`} />)}</g></g>);
    case 'blackhole': return (<g transform="translate(50 46)"><ellipse rx="36" ry="9" fill="none" stroke="#ffb040" strokeWidth="3" opacity=".7" transform="rotate(-14)" /><ellipse rx="30" ry="6" fill="none" stroke="#fff1b0" strokeWidth="1.2" opacity=".8" transform="rotate(-14)" /><circle r="12" fill="#000000" /><circle r="13" fill="none" stroke="#ffe0a0" strokeWidth=".8" opacity=".9" /><path d="M-30-2Q0-24 30-6" stroke="#ffb040" strokeWidth="2" fill="none" opacity=".45" transform="rotate(-14)" /></g>);
    case 'comet': return <><path d="M76 24L14 70" stroke={c.glowColor} strokeWidth="6" strokeLinecap="round" opacity=".18" /><path d="M76 24L24 62" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity=".5" /><Glow x={76} y={24} r={2.4} color={c.glowColor} /></>;
    case 'nebula': return (<>{Array.from({ length: 6 }, (_, i) => <ellipse key={i} className="art-cloud" cx={f1(20 + R() * 60)} cy={f1(20 + R() * 50)} rx={f1(18 + R() * 20)} ry={f1(8 + R() * 10)} fill={['#ff5fa8', c.accent, '#3dd5ff'][i % 3]} opacity=".18" transform={`rotate(${f1(R() * 180)} 50 50)`} />)}</>);
    case 'galaxy': return (<g transform="translate(50 46)"><g className="art-spin slow">{Array.from({ length: 80 }, (_, i) => { const a = i * 0.5, r = 2 + i * 0.4; return <circle key={i} cx={f1(Math.cos(a) * r)} cy={f1(Math.sin(a) * r * 0.5)} r={f1(0.3 + (i % 4) * 0.15)} fill={i % 5 ? '#ffffff' : c.glowColor} opacity=".8" />; })}</g><circle r="6" fill="#fff4d8" opacity=".6" /></g>);
    case 'asteroid': return (<>{Array.from({ length: 9 }, (_, i) => { const x = f1(R() * 100), y = f1(10 + R() * 70), r = f1(2 + R() * 7); return <g key={i} className="art-float" style={{ animationDelay: `${i * 0.4}s` }}><path d={`M${x - r} ${y}Q${x - r} ${y - r} ${x} ${y - r}Q${x + r * 1.2} ${y - r * 0.8} ${x + r} ${y}Q${x + r * 0.6} ${y + r} ${x} ${y + r}Q${x - r} ${y + r * 0.8} ${x - r} ${y}Z`} fill={c.sil} stroke={c.rim} strokeWidth=".4" /></g>; })}<Spaceship c={c} x={60} y={50} s={0.6} /></>);
    case 'sun': return v === 'twin'
      ? <><Glow x={36} y={56} r={6} color="#ffd75e" cls="art-glow" /><Glow x={64} y={48} r={4} color="#ff8a5a" cls="art-glow" /></>
      : v === 'burst' ? <><g transform="translate(50 40)"><g className="art-spin slow">{Array.from({ length: 16 }, (_, i) => <path key={i} d="M0-12L2-40L-2-40Z" fill="#fff1b0" opacity=".5" transform={`rotate(${i * 22.5})`} />)}</g></g><Glow x={50} y={40} r={9} color="#fff4c8" cls="art-glow" /></>
        : <><Glow x={50} y={50} r={12} color="#ffb040" cls="art-glow" /><path className="art-flame" d="M60 40Q80 20 76 6Q70 24 58 34Z" fill="#ff8a1a" opacity=".8" /></>;
    case 'star': return <Glow x={50} y={48} r={4} color={c.glowColor} cls="art-glow" />;
    case 'alien':
      if (v === 'trees') return (<>{Array.from({ length: 5 }, (_, i) => { const x = 14 + i * 18; return <g key={i}><path d={`M${x} 90C${x - 2} 70 ${x + 4} 60 ${x} 44`} stroke={c.sil} strokeWidth="2.2" fill="none" /><circle className="art-pulse" cx={x} cy="42" r={f1(5 + R() * 4)} fill={c.glowColor} opacity=".45" /></g>; })}</>);
      if (v === 'light') return (<>{[[36, 44], [50, 34], [64, 46]].map(([x, y], i) => <g key={i} className="art-float" style={{ animationDelay: `${i * 0.5}s` }}><ellipse cx={x} cy={y} rx="4" ry="10" fill={c.glowColor} opacity=".25" /><Glow x={x} y={y - 5} r={1.6} color="#ffffff" /></g>)}</>);
      return (<At x={50} y={82} s={1.4}><Sil c={c} d="M-8 0Q-10-12-6-18Q0-24 6-18Q10-12 8 0ZM-6-18Q-10-26-8-30M6-18Q10-26 8-30" /><ellipse cx="-3" cy="-14" rx="2" ry="2.6" fill={c.glowColor} /><ellipse cx="3" cy="-14" rx="2" ry="2.6" fill={c.glowColor} /><Glow x={-8} y={-30} r={0.7} color={c.glowColor} /><Glow x={8} y={-30} r={0.7} color={c.glowColor} /></At>);
    case 'geyser': return (<>{[30, 52, 72].map((x, i) => <path key={i} className="art-cloud" d={`M${x} 86Q${x - 4} 50 ${x} ${20 + i * 6}Q${x + 4} 50 ${x} 86Z`} fill="#ffffff" opacity=".45" />)}</>);
    case 'cat': return null;
    default: return null;
  }
};

const citySubj = (fam, v, c, R) => {
  switch (fam) {
    case 'city': {
      if (v === 'mages' || v === 'machines') return (<>{Array.from({ length: 7 }, (_, i) => { const x = 10 + i * 13, h = 20 + R() * 34; return <g key={i}><Sil c={c} d={v === 'mages' ? `M${x - 3} 86V${f1(86 - h)}L${x} ${f1(80 - h)}L${x + 3} ${f1(86 - h)}V86Z` : `M${x - 4} 86V${f1(86 - h)}H${x + 4}V86ZM${x - 1} ${f1(86 - h)}V${f1(80 - h)}`} /><circle className="art-twinkle" style={{ animationDelay: `${i * 0.3}s` }} cx={x} cy={f1(90 - h)} r=".9" fill={c.glowColor} /></g>; })}</>);
      return (<>{Array.from({ length: 9 }, (_, i) => { const x = 4 + i * 11.5, h = 26 + R() * 44; return <g key={i}><Sil c={c} d={`M${x} 92V${f1(92 - h)}H${x + 9}V92Z`} />{Array.from({ length: 6 }, (_, k) => <rect key={k} className={k % 3 ? undefined : 'art-twinkle'} style={{ animationDelay: `${(i + k) * 0.3}s` }} x={f1(x + 1.5 + (k % 2) * 4)} y={f1(92 - h + 4 + Math.floor(k / 2) * 6)} width="1.4" height="2" fill={k % 2 ? c.glowColor : '#ffe8a8'} opacity=".8" />)}</g>; })}</>);
    }
    case 'sign': return (<g className="art-flicker"><path d="M28 30H72V58H28Z" fill="none" stroke={c.glowColor} strokeWidth="6" opacity=".2" /><path d="M28 30H72V58H28Z" fill="none" stroke={c.glowColor} strokeWidth="1.4" /><path d="M36 50L44 38L50 46L56 36L64 50" fill="none" stroke="#ffffff" strokeWidth="1.2" strokeLinejoin="round" /><path d="M50 58V86" stroke={c.sil} strokeWidth="2" /></g>);
    case 'car': return <At x={50} y={50} s={1.3} cls="art-float"><Sil c={c} d="M-18 0Q-16-6-8-8L-2-14H8L14-8Q20-6 20 0Q20 3 16 3H-16Q-18 3-18 0Z" /><path d="M-16 4H16" stroke={c.glowColor} strokeWidth="1.2" className="art-flicker" /><Glow x={19} y={-1} r={0.8} color="#ffffff" /><path d="M20-1L60-8V6Z" fill="#ffffff" opacity=".08" /></At>;
    case 'drone': return (<>{Array.from({ length: 6 }, (_, i) => <At key={i} x={f1(16 + R() * 68)} y={f1(16 + R() * 44)} s={f1(0.6 + R() * 0.6)} cls="art-float"><Sil c={c} d="M-6 0H6V2H-6ZM-8-1H-4M4-1H8" /><Glow x={0} y={2} r={0.7} color="#ff3d3d" /></At>)}</>);
    case 'train': return (<><path d="M-10 70H110" stroke={c.sil} strokeWidth="1.4" /><At x={40} y={70} s={1}><Sil c={c} d="M-30 0V-8Q-30-12-26-12H40Q48-12 50-6L52 0Z" />{Array.from({ length: 9 }, (_, i) => <rect key={i} x={-26 + i * 7.5} y="-9" width="4" height="3" fill="#ffe8a8" opacity=".8" />)}</At><path d="M92 64L110 60V68Z" fill="#ffffff" opacity=".2" /></>);
    case 'market': return (<>{[[22, '#ff3d8b'], [46, '#2ee6ff'], [70, '#ffb020']].map(([x, col], i) => <g key={i}><Sil c={c} d={`M${x - 10} 86V70H${x + 10}V86Z`} /><path d={`M${x - 12} 70L${x - 9} 64H${x + 9}L${x + 12} 70Z`} fill={col} opacity=".8" />{[-6, 0, 6].map(k => <Glow key={k} x={x + k} y={62} r={0.6} color={col} o={0.7} />)}</g>)}<Figure c={c} kind="detective" x={50} y={92} s={1} /></>);
    case 'room': return (<><rect x="-10" y="-10" width="120" height="120" fill={c.dark} opacity=".5" /><rect x="56" y="16" width="34" height="40" fill={c.glowColor} opacity=".18" />{Array.from({ length: 10 }, (_, i) => <path key={i} className="art-rain" d={`M${60 + i * 3} 18l-1 6`} stroke="#ffffff" strokeOpacity=".4" strokeWidth=".3" />)}<path d="M56 36H90M73 16V56" stroke={c.sil} strokeWidth="1.2" /><Sil c={c} d="M10 70H60V74H10ZM14 74V92M56 74V92" /><Figure c={c} kind="detective" x={36} y={70} s={0.9} /><Glow x={22} y={64} r={1} color="#ffc870" /></>);
    case 'tower': {
      if (v === 'mage') return (<><Sil c={c} d="M42 90V40L38 40L50 14L62 40H58V90Z" /><rect className="art-flicker" x="48" y="46" width="4" height="6" rx="2" fill={c.glowColor} /><Glow x={50} y={14} r={1.4} color={c.glowColor} /></>);
      if (v === 'gears') return (<><Sil c={c} d="M40 90L44 20H56L60 90Z" />{[[40, 70, 6], [60, 50, 8], [42, 34, 5]].map(([x, y, r], i) => <g key={i} transform={`translate(${x} ${y})`}><g className="art-spin"><circle r={r} fill="none" stroke={c.rim} strokeOpacity=".6" strokeWidth="1.4" strokeDasharray="1.4 1.4" /><circle r={r * 0.4} fill={c.sil} stroke={c.rim} strokeWidth=".4" /></g></g>)}</>);
      return (<><Sil c={c} d="M30 110V30H70V110ZM46 30V12H54V30ZM50 12V2" /><Glow x={50} y={2} r={1} color="#ff3d3d" />{Array.from({ length: 10 }, (_, i) => <rect key={i} x={34 + (i % 4) * 9} y={36 + Math.floor(i / 4) * 12} width="4" height="6" fill={c.glowColor} opacity=".55" />)}</>);
    }
    case 'tunnel': return <><Sil c={c} d="M-10 110V-10H110V110H86V50Q50 10 14 50V110Z" /><Glow x={50} y={60} r={2} color="#ffc870" o={0.6} /></>;
    case 'plant': return <><Sil c={c} d="M20 90V40H40V90ZM60 90V30L70 24L80 30V90ZM40 60H60" /><Glow x={50} y={58} r={2} color={c.glowColor} /></>;
    case 'crystal': if (v === 'core') return <><path className="art-pulse" d="M50 22L60 46L50 74L40 46Z" fill={mix(c.glowColor, '#ffffff', 0.3)} opacity=".85" /><circle className="art-glow" cx="50" cy="48" r="22" fill={c.glowColor} opacity=".2" /></>; return null;
    default: return null;
  }
};

const mechSubj = (fam, v, c, R) => {
  switch (fam) {
    case 'robot':
      if (v === 'head') return <At x={50} y={86} s={2.2}><Sil c={c} d="M-6 0L-5-8H5L6 0Z" /><rect x="-4" y="-6.5" width="8" height="3" rx="1.5" fill="#020408" /><circle cx="-2" cy="-5" r=".8" fill={c.glowColor} className="art-blink" /><circle cx="2" cy="-5" r=".8" fill={c.glowColor} className="art-blink" /></At>;
      if (v === 'crowd') return (<>{Array.from({ length: 6 }, (_, i) => <Robot key={i} c={c} x={f1(12 + i * 15)} y={f1(82 + (i % 2) * 4)} s={f1(0.8 + R() * 0.5)} eye={['#2ee6ff', '#ffb020', '#19d38a', '#ff5fa8'][i % 4]} />)}</>);
      if (v === 'garden') return (<><Robot c={c} x={44} s={1.6} eye="#19d38a" />{Array.from({ length: 5 }, (_, i) => <g key={i} transform={`translate(${58 + i * 7} 84)`}><path d="M0 0V-8" stroke={c.sil} strokeWidth=".8" /><circle cy="-9" r="1.6" fill={['#ff5fa8', '#ffd75e', '#ff8a5a'][i % 3]} /></g>)}</>);
      return <Robot c={c} x={50} s={2} />;
    case 'mech':
      if (v === 'battle') return (<><Mech c={c} x={34} s={1} /><Mech c={{ ...c, glowColor: '#ff3d3d' }} x={74} y={80} s={0.7} /><path className="art-flicker" d="M44 52L66 46" stroke={c.glowColor} strokeWidth="1.2" /></>);
      if (v === 'guard') return <><Mech c={{ ...c, glowColor: '#ff3d3d' }} x={34} s={0.8} /><Mech c={{ ...c, glowColor: '#ff3d3d' }} x={66} s={0.8} /></>;
      return <Mech c={c} x={50} s={v === 'giant' ? 1.5 : 1.2} broken={v === 'ruin'} />;
    case 'ai': return (<g transform="translate(50 46)"><g className="art-spin slow">{[24, 18, 12].map((r, i) => <circle key={i} r={r} fill="none" stroke={c.glowColor} strokeWidth=".6" strokeDasharray={`${2 + i} ${3 + i}`} opacity=".7" />)}</g><circle r="8" fill={mix(c.glowColor, '#000', 0.5)} /><Glow x={0} y={0} r={3} color={c.glowColor} /></g>);
    case 'heart': return (<g transform="translate(50 48)"><path className="art-pulse" d="M0 12C-14 2-18-6-18-12c0-6 5-10 10-10 4 0 7 2 8 5 1-3 4-5 8-5 5 0 10 4 10 10 0 6-4 14-18 24z" fill={mix(c.glowColor, '#ff5fa8', 0.4)} /><circle r="26" fill={c.glowColor} opacity=".14" className="art-glow" /></g>);
    case 'workshop': case 'factory': return (<>{[[30, 40, 10], [62, 34, 14], [48, 62, 7]].map(([x, y, r], i) => <g key={i} transform={`translate(${x} ${y})`}><g className={i % 2 ? 'art-spin rev' : 'art-spin'}><circle r={r} fill="none" stroke={c.sil} strokeWidth={r * 0.35} strokeDasharray={`${f1(r * 0.4)} ${f1(r * 0.3)}`} /><circle r={r * 0.7} fill={c.sil} stroke={c.rim} strokeWidth=".4" /></g></g>)}{fam === 'factory' && <Sil c={c} d="M-10 86H110V92H-10Z" />}</>);
    case 'scrap': return (<><Sil c={c} d="M-10 92L10 60L22 70L36 48L50 66L64 44L80 64L94 52L110 70V110H-10Z" />{Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${f1(R() * 100)} ${f1(60 + R() * 30)}l${f1(-4 + R() * 8)} ${f1(-4 + R() * 8)}`} stroke={c.rim} strokeOpacity=".4" strokeWidth=".8" />)}</>);
    case 'vehicle': return <At x={50} y={84} s={1.4}><Sil c={c} d="M-20 0Q-20-6-14-8H4L10-14H14L12-8Q20-8 22 0ZM-22 0a4 4 0 1 0 8 0zM14 0a4 4 0 1 0 8 0z" /><Robot c={c} x={-6} y={-8} s={0.4} /></At>;
    case 'glider': return <At x={50} y={40} s={1.2} cls="art-float"><path d="M-26 0Q0-14 26 0Q0-6-26 0Z" fill={c.accent} stroke={c.rim} strokeWidth=".4" /><path d="M-10-2L0 12M10-2L0 12" stroke={c.rim} strokeWidth=".3" /><Figure c={c} kind="girl" x={0} y={20} s={0.45} /></At>;
    default: return null;
  }
};

const arcaneSubj = (fam, v, c, R) => {
  switch (fam) {
    case 'circle': {
      const big = v === 'big';
      return (<g transform={`translate(50 ${big ? 50 : 56})`}>
        <g className="art-spin slow"><circle r={big ? 36 : 26} fill="none" stroke={c.glowColor} strokeWidth=".8" /><circle r={big ? 32 : 22} fill="none" stroke={c.glowColor} strokeWidth=".4" strokeDasharray="2 2" />{Array.from({ length: 7 }, (_, i) => <circle key={i} cy={-(big ? 34 : 24)} r="1.6" fill={c.glowColor} transform={`rotate(${i * 51.4})`} />)}</g>
        <g className="art-spin rev"><path d={`M0 ${-(big ? 28 : 18)}L${f1((big ? 28 : 18) * 0.95)} ${f1((big ? 28 : 18) * 0.31)}L${f1((big ? 28 : 18) * 0.59)} ${f1((big ? 28 : 18) * 0.81)}L${f1(-(big ? 28 : 18) * 0.59)} ${f1((big ? 28 : 18) * 0.81)}L${f1(-(big ? 28 : 18) * 0.95)} ${f1((big ? 28 : 18) * 0.31)}Z`} fill="none" stroke={mix(c.glowColor, '#ffffff', 0.4)} strokeWidth=".6" /></g>
        <Glow x={0} y={0} r={2} color={c.glowColor} />
        {!big && <Figure c={c} kind="hood" x={0} y={26} s={0.9} />}
      </g>);
    }
    case 'book': return (<At x={50} y={70} s={1.6}><path d="M-16 0L0 4L16 0V-14L0-10L-16-14Z" fill={mix('#f4e8d0', c.dark, 0.35)} stroke={c.rim} strokeWidth=".4" /><path d="M0 4V-10" stroke={c.dark} strokeWidth=".5" />{[-10, -6, 6, 10].map(k => <path key={k} d={`M${k - 3} ${-9 + Math.abs(k) * 0.1}h6`} stroke={c.dark} strokeOpacity=".4" strokeWidth=".4" />)}{v === 'chained' ? <path d="M-18-6L18-4M-18-2L18 0" stroke="#9aa3b8" strokeWidth="1" strokeDasharray="1.6 .6" /> : <><Glow x={0} y={-14} r={1.6} color={c.glowColor} /><path className="art-ember" d="M0-14l-4-8M0-14l3-10M0-14l7-6" stroke={c.glowColor} strokeWidth=".4" /></>}</At>);
    case 'portal': return (<><Sil c={c} d="M28 90V40Q28 18 50 18Q72 18 72 40V90H64V40Q64 26 50 26Q36 26 36 40V90Z" /><ellipse className="art-pulse" cx="50" cy="56" rx="13" ry="28" fill={c.glowColor} opacity=".55" /><g transform="translate(50 56)"><g className="art-spin">{Array.from({ length: 10 }, (_, i) => <circle key={i} cx="0" cy="-10" r=".6" fill="#ffffff" transform={`rotate(${i * 36})`} />)}</g></g></>);
    case 'rune': return (<g className="art-float"><path d="M50 30L62 50L50 70L38 50Z" fill="none" stroke={c.glowColor} strokeWidth="1.2" /><path d="M50 38V62M44 46L56 54" stroke="#ffffff" strokeWidth="1" /><circle className="art-glow" cx="50" cy="50" r="22" fill={c.glowColor} opacity=".18" /></g>);
    case 'hourglass': return (<At x={50} y={86} s={1.4}><Sil c={c} d="M-12 0H12V-3H-12ZM-12-41H12V-44H-12Z" /><path d="M-9-41Q-9-26 0-22Q-9-18-9-3H9Q9-18 0-22Q9-26 9-41Z" fill="#cfe8ff" opacity=".25" stroke={c.rim} strokeWidth=".4" /><path d="M-6-3Q0-10 6-3Z" fill="#ffd75e" /><path className="art-flicker" d="M0-22V-4" stroke="#ffd75e" strokeWidth=".5" /></At>);
    case 'island': return (<>{[[30, 40, 1], [68, 28, 0.7], [70, 62, 0.5]].map(([x, y, s], i) => <At key={i} x={x} y={y} s={s} cls="art-float"><Sil c={c} d="M-18 0H18L8 10L2 20L-4 12L-10 8Z" /><path d="M-6 0V-10M6 0V-8" stroke={c.sil} strokeWidth="2" /><circle cx="-6" cy="-12" r="4" fill={c.sil} /><circle cx="6" cy="-10" r="3" fill={c.sil} /></At>)}</>);
    case 'shadow': return v === 'king'
      ? (<><Sil c={c} d="M30 92Q34 40 50 34Q66 40 70 92Z" /><path d="M42 34l3-8 5 5 5-5 3 8z" fill="#ffffff" opacity=".9" /><Glow x={50} y={29} r={1.4} color="#ffffff" /><Glow x={46} y={46} r={0.8} color="#ff3d6a" /><Glow x={54} y={46} r={0.8} color="#ff3d6a" /></>)
      : v === 'crawler' ? (<>{Array.from({ length: 4 }, (_, i) => <At key={i} x={20 + i * 20} y={86} s={1}><Sil c={c} d="M-8 0Q-8-10 0-12Q8-10 8 0L6-2L4 0L2-2L0 0L-2-2L-4 0L-6-2Z" /><Glow x={-2} y={-8} r={0.5} color="#ff3d6a" /><Glow x={2} y={-8} r={0.5} color="#ff3d6a" /></At>)}</>)
        : (<><path className="art-cloud" d="M20 92Q16 40 40 26Q50 16 60 26Q84 40 80 92Z" fill="#04020a" opacity=".85" /><Glow x={44} y={40} r={1.2} color="#c03dff" /><Glow x={56} y={40} r={1.2} color="#c03dff" /></>);
    case 'duel': return (<><Figure c={c} kind="hood" x={26} y={86} s={1.2} /><Figure c={c} kind="witch" x={74} y={86} s={1.2} flip /><path className="art-flicker" d="M36 52L46 46L50 54L60 48" stroke={c.glowColor} strokeWidth="1.4" fill="none" /><Glow x={50} y={50} r={2} color={c.glowColor} /></>);
    case 'cage': return (<><path d="M36 30H64M36 30V80H64V30" stroke="#cfe0ff" strokeWidth=".8" fill="none" />{[40, 45, 50, 55, 60].map(x => <path key={x} d={`M${x} 30V80`} stroke="#cfe0ff" strokeWidth=".6" />)}<path d="M44 22a6 6 0 1 0 12 0a7 7 0 1 1-12 0z" fill="#cfe0ff" /><g transform="translate(50 66) scale(.45)"><Dragon c={c} pose="baby" x={0} y={0} /></g></>);
    default: return null;
  }
};

const crystalSubj = (fam, v, c, R) => {
  const shard = (x, y, h, w, a = 0, k = 0) => <g key={k} transform={`rotate(${a} ${x} ${y})`}><path d={`M${x - w} ${y}V${y - h + w}L${x} ${y - h}V${y}Z`} fill={mix(c.glowColor, '#ffffff', 0.35)} opacity=".9" /><path d={`M${x + w} ${y}V${y - h + w}L${x} ${y - h}V${y}Z`} fill={mix(c.glowColor, c.dark, 0.45)} opacity=".95" /></g>;
  switch (fam) {
    case 'crystal':
      if (v === 'sun') return <><Glow x={50} y={46} r={10} color={c.glowColor} cls="art-glow" />{Array.from({ length: 12 }, (_, i) => <g key={i} transform={`rotate(${i * 30} 50 46)`}>{shard(50, 30, 14, 2.4)}</g>)}</>;
      if (v === 'vein') return <><path className="art-pulse" d="M-10 60L20 52L34 58L56 44L74 50L110 36" stroke={c.glowColor} strokeWidth="3" fill="none" opacity=".7" /><Figure c={c} kind="miner" x={30} y={86} s={1.2} /></>;
      return <>{[[50, 86, 50, 6, 0], [36, 86, 30, 4, -18], [64, 86, 34, 4.4, 16], [26, 86, 18, 3, -30], [74, 86, 20, 3, 28], [44, 86, 22, 3, -6], [58, 86, 26, 3.4, 8]].map(([x, y, h, w, a], i) => shard(x, y, h, w, a, i))}<rect className="art-sweep" x="30" y="30" width="5" height="60" fill="#ffffff" opacity=".2" /></>;
    case 'golem': {
      const G = ({ x, s, k }) => (<At key={k} x={x} y={88} s={s}><Sil c={c} d="M-8 0L-7-14H-2L-1 0ZM1 0L2-14H7L8 0ZM-12-14L-10-36L0-40L10-36L12-14ZM-16-34L-22-16L-18-14L-12-30ZM16-34L22-16L18-14L12-30ZM-6-40L-4-50H4L6-40Z" />{[[-6, -30], [4, -24], [0, -34]].map(([a, b], i) => <path key={i} d={`M${a} ${b}l2-4 2 4-2 3z`} fill={c.glowColor} opacity=".8" />)}<Glow x={-2} y={-46} r={0.7} color={c.glowColor} /><Glow x={2} y={-46} r={0.7} color={c.glowColor} /></At>);
      if (v === 'crowd') return <>{[20, 44, 68, 86].map((x, i) => <G key={i} k={i} x={x} s={0.6 + (i % 2) * 0.2} />)}</>;
      if (v === 'portrait') return <At x={50} y={150} s={3}><Sil c={c} d="M-12-14L-10-36L0-40L10-36L12-14ZM-6-40L-4-50H4L6-40Z" /><Glow x={-2} y={-46} r={0.6} color={c.glowColor} /><Glow x={2} y={-46} r={0.6} color={c.glowColor} /><path d="M-4-30l2-4 2 4-2 3z" fill={c.glowColor} /></At>;
      return <><G x={50} s={1.4} k={0} /><Figure c={c} kind="miner" x={22} y={88} s={0.8} /></>;
    }
    case 'gem': return v === 'map'
      ? <At x={50} y={56} s={1.6}><path d="M-14-4L-6-12H6L14-4L0 14Z" fill={mix(c.glowColor, c.dark, 0.3)} stroke={c.rim} strokeWidth=".4" /><path d="M-8-2l4 4 4-6 4 4" stroke="#ffffff" strokeWidth=".4" fill="none" strokeDasharray="1 .6" /></At>
      : <At x={50} y={52} s={1.8} cls="art-float"><path className="art-gem" d="M-10-4L-4-10H4L10-4L0 12Z" fill={mix('#ffffff', c.glowColor, 0.4)} stroke="#ffffff" strokeWidth=".4" /><path d="M-10-4H10M-4-10L0 12L4-10" stroke="#ffffff" strokeOpacity=".5" strokeWidth=".3" fill="none" /><circle r="16" fill={c.glowColor} opacity=".14" className="art-glow" /></At>;
    case 'palace': if (v === 'sunken') return null;
      return (<>{[[50, 70, 7], [34, 44, 5], [66, 48, 5], [22, 30, 4], [78, 32, 4]].map(([x, h, w], i) => <g key={i}>{v === 'crystal' ? shard(x, 86, h, w, 0, i) : v === 'dark' ? <Sil key={i} c={c} d={`M${x - w} 86V${86 - h + w}L${x} ${86 - h}L${x + w} ${86 - h + w}V86Z`} /> : <Sil key={i} c={c} d={`M${x - w} 86V${86 - h * 0.6}H${x + w}V86ZM${x - w - 1} ${86 - h * 0.6}H${x + w + 1}`} />}</g>)}{v === 'sun' && <Glow x={50} y={20} r={4} color="#fff1b0" cls="art-glow" />}</>);
    case 'statue': if (v !== 'queen') return null; return <At x={50} y={88} s={1.6}><Sil c={c} d="M-8 0V-4H8V0ZM-6-4L-4-24H4L6-4ZM-3-24a3 3 0 1 1 6 0M-4-30l1-3 1 2 1-3 1 3 1-2 1 3z" /><Glow x={0} y={-16} r={1.2} color={c.glowColor} /></At>;
    case 'cave': return <><Sil c={c} d="M-10 110L10 40L24 56L40 30L60 50L76 34L110 60V110Z" />{Array.from({ length: 12 }, (_, i) => <circle key={i} className="art-firefly" cx={f1(20 + R() * 60)} cy={f1(30 + R() * 40)} r=".6" fill={c.rim} />)}</>;
    case 'stalactite': return <>{Array.from({ length: 9 }, (_, i) => { const x = f1(4 + i * 11 + R() * 4), h = f1(20 + R() * 40); return <Sil key={i} c={c} d={`M${x - 3} -10L${x} ${h}L${x + 3} -10Z`} />; })}</>;
    case 'lava': return <><path d="M-10 80Q30 70 50 84T110 76V110H-10Z" fill="#ff6a1a" opacity=".9" /><path className="art-pulse" d="M-10 84Q30 74 50 88T110 80" stroke="#ffe96a" strokeWidth="1" fill="none" /><Sil c={c} d="M10 66Q50 48 90 66L90 70Q50 54 10 70Z" /></>;
    case 'well': return <><ellipse cx="50" cy="70" rx="26" ry="8" fill="#000000" /><ellipse cx="50" cy="70" rx="26" ry="8" fill="none" stroke={c.rim} strokeWidth=".6" /><Glow x={50} y={72} r={2} color={c.glowColor} o={0.5} /></>;
    case 'mole': return <>{[30, 50, 70].map((x, i) => <At key={i} x={x} y={86} s={1}><Sil c={c} d="M-6 0Q-8-10 0-12Q8-10 6 0Z" /><path d="M-4-11a4 3 0 0 1 8 0z" fill="#ffd75e" /><Glow x={0} y={-12} r={0.5} color="#fff4c8" /></At>)}</>;
    case 'seed': return (<g transform="translate(50 50)"><path className="art-pulse" d="M0-14Q10-6 8 6Q4 14 0 14Q-4 14-8 6Q-10-6 0-14Z" fill="#ffd75e" /><circle r="22" fill={c.glowColor} opacity=".18" className="art-glow" /></g>);
    default: return null;
  }
};

const northSubj = (fam, v, c, R) => {
  switch (fam) {
    case 'spirit': {
      if (v === 'thorn') return null;
      if (v === 'circle') return <>{['wolf', 'bear', 'eagle', 'fox', 'owl', 'whale', 'deer'].map((k, i) => { const a = (i / 7) * Math.PI * 2 - Math.PI / 2; return <Constellation key={k} c={c} pts={ANIMALS[k].p} lines={ANIMALS[k].l} x={f1(50 + Math.cos(a) * 30)} y={f1(44 + Math.sin(a) * 26)} s={0.3} />; })}</>;
      const A = ANIMALS[v] || ANIMALS.wolf;
      return <Constellation c={c} pts={A.p} lines={A.l} x={50} y={v === 'fish' ? 70 : 46} s={1.15} />;
    }
    case 'totem': return (<At x={50} y={88} s={1}><Sil c={c} d="M-6 0V-50H6V0Z" />{[-12, -26, -40].map((y, i) => <g key={i}><path d={`M-8 ${y}H8`} stroke={c.rim} strokeOpacity=".4" strokeWidth=".6" /><circle cx="-2.4" cy={y - 5} r="1" fill={c.glowColor} className="art-twinkle" /><circle cx="2.4" cy={y - 5} r="1" fill={c.glowColor} className="art-twinkle" /></g>)}<Sil c={c} d="M-16-50L-6-46V-52ZM16-50L6-46V-52Z" /></At>);
    case 'sky': {
      if (v === 'constellations') return <>{['wolf', 'eagle', 'deer'].map((k, i) => <Constellation key={k} c={c} pts={ANIMALS[k].p} lines={ANIMALS[k].l} x={[26, 70, 48][i]} y={[30, 26, 52][i]} s={0.55} />)}</>;
      if (v === 'aurora') return (<>{Array.from({ length: 4 }, (_, i) => <path key={i} className="art-cloud" d={`M-10 ${30 + i * 8}C20 ${10 + i * 6} 60 ${50 - i * 4} 110 ${20 + i * 8}L110 ${30 + i * 8}C60 ${60 - i * 4} 20 ${20 + i * 6} -10 ${40 + i * 8}Z`} fill={['#7affc8', '#3de6ff', '#c86aff', '#7affc8'][i]} opacity=".3" />)}</>);
      if (v === 'grey') return <>{Array.from({ length: 5 }, (_, i) => <ellipse key={i} className="art-cloud" cx={f1(R() * 100)} cy={f1(10 + i * 8)} rx="40" ry="6" fill="#8a8a90" opacity=".4" />)}</>;
      return <>{Array.from({ length: 6 }, (_, i) => <circle key={i} cx={f1(R() * 100)} cy={f1(R() * 50)} r=".5" fill="#ffffff" opacity=".3" />)}</>;
    }
    case 'blizzard': return <>{Array.from({ length: 30 }, (_, i) => <path key={i} className="art-rain" style={{ animationDelay: `${(i * 0.1) % 1.2}s` }} d={`M${f1(R() * 110)} ${f1(R() * 100)}l-8 3`} stroke="#ffffff" strokeOpacity=".55" strokeWidth=".6" />)}</>;
    case 'forest': return null;
    default: return null;
  }
};

const sunSubj = (fam, v, c, R) => {
  switch (fam) {
    case 'phoenix': {
      const bird = (x, y, s, k) => (<At key={k} x={x} y={y} s={s} cls="art-float">
        <path className="art-flame" d="M0 0C-10-10-30-14-44-30C-30-26-20-22-10-16C-20-26-24-36-22-46C-14-32-6-22 0-10C6-22 14-32 22-46C24-36 20-26 10-16C20-22 30-26 44-30C30-14 10-10 0 0Z" fill="#ff7a1a" opacity=".9" />
        <path d="M0 2C-6-6-18-10-28-20C-18-16-10-12 0-6C10-12 18-16 28-20C18-10 6-6 0 2Z" fill="#ffd75e" />
        <path d="M0 0C-2 6-6 16-4 26C0 18 0 18 4 26C6 16 2 6 0 0Z" fill="#ff5a1a" className="art-flame" />
        <circle cx="0" cy="-6" r="2.4" fill="#fff1b0" /><Glow x={0} y={-6} r={1} color="#ffffff" />
      </At>);
      if (v === 'ash') return <><path d="M24 86Q50 70 76 86Z" fill="#3a3030" />{Array.from({ length: 14 }, (_, i) => <circle key={i} className="art-ember" style={{ animationDelay: `${i * 0.2}s` }} cx={f1(36 + R() * 28)} cy={f1(70 + R() * 14)} r=".7" fill="#ffb040" />)}<Glow x={50} y={80} r={1.6} color="#ff8a1a" o={0.7} /></>;
      if (v === 'chick') return <>{bird(50, 60, 0.45, 0)}<path d="M30 86Q50 76 70 86Z" fill="#3a3030" /></>;
      if (v === 'perch') return <><Sil c={c} d="M20 92L50 50L80 92Z" />{bird(50, 44, 0.45, 0)}</>;
      if (v === 'rebirth') return <><Glow x={50} y={50} r={10} color="#ffb040" cls="art-glow" />{bird(50, 50, 1.05, 0)}</>;
      return bird(50, 46, 0.85, 0);
    }
    case 'pyramid': return (<>{[[30, 36, 22], [62, 46, 30], [84, 26, 16]].map(([x, h, w], i) => <Sil key={i} c={c} d={`M${x - w} 86L${x} ${86 - h * 1.3}L${x + w} 86Z`} />)}<path d="M62 26L66 86" stroke={c.rim} strokeOpacity=".3" strokeWidth=".5" /></>);
    case 'sphinx': return <At x={50} y={86} s={1.3}><Sil c={c} d="M-30 0V-6H6V-16L4-26Q10-32 16-26L18-16V0ZM6-22Q2-28 4-34H16Q18-28 14-22" /><Glow x={12} y={-24} r={0.6} color={c.glowColor} /></At>;
    case 'scarab': return <At x={50} y={50} s={1.8} cls="art-float"><path className="art-gem" d="M0-10Q8-10 8 0Q8 10 0 12Q-8 10-8 0Q-8-10 0-10ZM0-10V12" fill="#ffd75e" stroke="#9a5d00" strokeWidth=".4" /><path d="M-8-2Q-20-10-24 0Q-16 2-8 2ZM8-2Q20-10 24 0Q16 2 8 2Z" fill="#3dd5ff" opacity=".6" /><circle r="16" fill="#ffd75e" opacity=".14" className="art-glow" /></At>;
    case 'obelisk': return <><Sil c={c} d="M44 90L46 24L50 16L54 24L56 90Z" />{v === 'dark' && <path className="art-flicker" d="M50 20L48 40L52 56L49 76" stroke="#fff1b0" strokeWidth=".7" fill="none" opacity=".8" />}</>;
    case 'dune': return <>{Array.from({ length: 4 }, (_, i) => <path key={i} d={`M-10 ${f1(70 + i * 7)}Q30 ${f1(56 + i * 7)} 60 ${f1(68 + i * 7)}T110 ${f1(64 + i * 7)}V110H-10Z`} fill={mix('#e0a040', c.dark, 0.2 + i * 0.2)} />)}</>;
    case 'oasis': return (<><path d="M20 84Q50 76 80 84Q50 90 20 84Z" fill={mix('#3dd5ff', c.dark, 0.3)} />{[[30, 1], [64, 1.2], [74, 0.8]].map(([x, s], i) => <At key={i} x={x} y={84} s={s}><path d="M0 0Q2-14 -2-26" stroke={c.sil} strokeWidth="1.6" fill="none" />{[-60, -20, 20, 60, 100].map(a => <path key={a} d={`M-2-26q${f1(Math.cos(a * Math.PI / 180) * 8)} -4 ${f1(Math.cos(a * Math.PI / 180) * 12)} ${f1(4 + Math.sin(a * Math.PI / 180) * 6)}`} stroke={c.sil} strokeWidth="1.4" fill="none" />)}</At>)}</>);
    case 'caravan': return (<>{[20, 38, 56, 74].map((x, i) => <At key={i} x={x} y={84} s={0.9}><Sil c={c} d="M-8 0L-7-8Q-6-12-2-12Q0-16 3-12Q6-12 7-9L10-14L12-14L10-8L8 0H6L5-6L-4-6L-5 0Z" /></At>)}</>);
    case 'storm': return <>{Array.from({ length: 8 }, (_, i) => <path key={i} className="art-cloud" d={`M-10 ${f1(30 + i * 8)}Q50 ${f1(20 + i * 8)} 110 ${f1(34 + i * 8)}`} stroke="#d8a868" strokeOpacity=".4" strokeWidth={f1(2 + R() * 4)} fill="none" />)}</>;
    default: return null;
  }
};

/** Part 2 subjects; null if the family isn't here. */
export function subjectB(fam, v, c, R) {
  return castleSubj(fam, v, c, R) || spaceSubj(fam, v, c, R) || citySubj(fam, v, c, R) || mechSubj(fam, v, c, R)
    || arcaneSubj(fam, v, c, R) || crystalSubj(fam, v, c, R) || northSubj(fam, v, c, R) || sunSubj(fam, v, c, R);
}
