/* The painter's kit of the sagas: one art direction for 440 cards.
   Cinematic silhouettes over painted skies: a key light (sun, moon, magic) that rims the subject, layers of land
   fading into the haze (atmospheric depth), god rays, floating particles, a vignette. Everything is seeded by the
   card's id, so a card always looks the same. 100×100 canvas, ground around y = 80. */

export const f1 = n => Math.round(n * 10) / 10;
export function mix(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
export const F = (u, id) => `url(#${u(id)})`;
export const LG = ({ u, id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1 }) => (
  <linearGradient id={u(id)} x1={x1} y1={y1} x2={x2} y2={y2}>{stops.map(([o, c, a = 1], i) => <stop key={i} offset={o} stopColor={c} stopOpacity={a} />)}</linearGradient>
);
export const RG = ({ u, id, stops, cx = '50%', cy = '50%', r = '50%' }) => (
  <radialGradient id={u(id)} cx={cx} cy={cy} r={r}>{stops.map(([o, c, a = 1], i) => <stop key={i} offset={o} stopColor={c} stopOpacity={a} />)}</radialGradient>
);

/* ---------- light: one palette per moment ---------- */
// sky (top → horizon), the key light (kind, place, colour), haze (far land), dark (silhouettes), rim (edge light)
export const PAL = {
  aube: { sky: ['#1c2a5a', '#7a5a9a', '#ffb38a', '#ffe2b0'], light: ['sun', 72, 66, '#fff2c8'], haze: '#d99aa8', dark: '#2a1a38', rim: '#ffd9a8', rays: true },
  jour: { sky: ['#2a6ad0', '#5aa8f0', '#a8dcff', '#e8f6ff'], light: ['sun', 76, 22, '#ffffff'], haze: '#9cc6ea', dark: '#1c2c4a', rim: '#ffffff', rays: true },
  couchant: { sky: ['#2a1450', '#a8345a', '#ff7a3a', '#ffcf6a'], light: ['sun', 30, 70, '#ffe08a'], haze: '#d06a5a', dark: '#24102a', rim: '#ffb060', rays: true },
  crepuscule: { sky: ['#0c0c30', '#3a2a7a', '#9a5aa8', '#e89ab8'], light: ['moon', 74, 26, '#f4eaff'], haze: '#7a5a9a', dark: '#140c28', rim: '#e0c8ff', stars: 14 },
  nuit: { sky: ['#030616', '#0a1640', '#1c2a6a', '#3a4a8a'], light: ['moon', 72, 22, '#eef2ff'], haze: '#2a3a6a', dark: '#050814', rim: '#b8c8ff', stars: 30 },
  orage: { sky: ['#0a0c14', '#1c2230', '#3a4256', '#5a6278'], light: ['bolt', 64, 10, '#cfe0ff'], haze: '#3a4256', dark: '#080a10', rim: '#a8c0ff' },
  aurore: { sky: ['#020814', '#06243a', '#0c4a52', '#1a6a6a'], light: ['aurora', 50, 20, '#7affc8'], haze: '#1a5a5a', dark: '#020a10', rim: '#8affd8', stars: 26 },
  espace: { sky: ['#01010a', '#06041a', '#0c0828', '#140c30'], light: ['star', 78, 24, '#ffffff'], haze: '#1c1440', dark: '#04030c', rim: '#c8b8ff', stars: 60 },
  abysse: { sky: ['#06306a', '#04204a', '#021230', '#010818'], light: ['beam', 50, -10, '#9ae8ff'], haze: '#0a3a6a', dark: '#010612', rim: '#6ae0ff' },
  neon: { sky: ['#06020f', '#1a0636', '#3a0a4a', '#6a1a5a'], light: ['glow', 50, 60, '#ff3dae'], haze: '#4a1a5a', dark: '#05020c', rim: '#ff5fc8' },
  grotte: { sky: ['#06040a', '#120c18', '#1c1424', '#241a2c'], light: ['glow', 50, 50, '#ffb060'], haze: '#2a1c30', dark: '#050308', rim: '#ffc890' },
  brume: { sky: ['#5a6a80', '#8a9ab0', '#b8c4d0', '#dfe4ea'], light: ['sun', 64, 30, '#ffffff'], haze: '#c4ccd8', dark: '#2a3444', rim: '#ffffff', fog: true },
  feu: { sky: ['#1a0404', '#4a0a06', '#a02a0a', '#ff6a1a'], light: ['glow', 50, 74, '#ffb030'], haze: '#8a2a10', dark: '#120202', rim: '#ff9a3a' },
  givre: { sky: ['#1a3a6a', '#4a7ab0', '#a8d0f0', '#eaf6ff'], light: ['sun', 30, 30, '#ffffff'], haze: '#c8e0f4', dark: '#1a2a44', rim: '#ffffff', rays: true },
  or: { sky: ['#2a1404', '#7a4a0a', '#e0a030', '#fff0b0'], light: ['glow', 50, 44, '#fff4c8'], haze: '#c08a30', dark: '#2a1804', rim: '#ffe8a0', rays: true },
};

/* ---------- the sky ---------- */
export function Sky({ u, P, R, accent }) {
  const [kind, lx, ly, lc] = P.light;
  const stars = P.stars ? Array.from({ length: P.stars }, () => [f1(R() * 100), f1(R() * 62), f1(0.2 + R() * 0.6), R()]) : [];
  return (<>
    <defs>
      <LG u={u} id="sky" stops={P.sky.map((c, i) => [i / (P.sky.length - 1), c])} />
      <RG u={u} id="halo" stops={[[0, lc, 0.95], [0.18, lc, 0.55], [1, lc, 0]]} />
      <RG u={u} id="bloom" stops={[[0, lc, 0.45], [1, lc, 0]]} />
    </defs>
    <rect x="-10" y="-10" width="120" height="120" fill={F(u, 'sky')} />
    {stars.map(([x, y, r, k], i) => <circle key={i} className={k > 0.7 ? 'art-twinkle' : undefined} style={k > 0.7 ? { animationDelay: `${f1(k * 3)}s` } : undefined} cx={x} cy={y} r={r} fill="#fff" opacity={f1(0.4 + k * 0.6)} />)}
    {kind === 'espace' || kind === 'star' ? <>
      <ellipse cx={f1(20 + R() * 60)} cy={f1(20 + R() * 40)} rx="46" ry="16" fill={accent} opacity=".14" transform={`rotate(${f1(-30 + R() * 60)} 50 40)`} />
      <ellipse cx={f1(20 + R() * 60)} cy={f1(30 + R() * 40)} rx="34" ry="12" fill={mix(accent, '#ff5fa8', 0.5)} opacity=".1" transform={`rotate(${f1(-30 + R() * 60)} 50 40)`} />
    </> : null}
    {kind === 'aurora' && <g className="art-cloud slow" opacity=".75">
      <path d={`M-10 ${f1(30 + R() * 6)} C20 ${f1(10 + R() * 10)} 40 ${f1(40 + R() * 6)} 60 ${f1(18 + R() * 10)} S100 ${f1(26 + R() * 8)} 110 14 L110 4 C80 ${f1(14 + R() * 8)} 60 0 40 ${f1(20 + R() * 6)} S0 10 -10 18Z`} fill={lc} opacity=".28" />
      <path d={`M-10 ${f1(40 + R() * 6)} C30 ${f1(20 + R() * 10)} 50 ${f1(46 + R() * 6)} 110 ${f1(24 + R() * 8)} L110 30 C60 50 30 28 -10 50Z`} fill={mix(lc, '#c86aff', 0.55)} opacity=".22" />
    </g>}
    {(kind === 'sun' || kind === 'moon' || kind === 'star') && <>
      <circle className="art-glow" cx={lx} cy={ly} r="26" fill={F(u, 'halo')} />
      <circle cx={lx} cy={ly} r={kind === 'star' ? 2.2 : 5.5} fill={lc} />
      {kind === 'moon' && <circle cx={lx + 2} cy={ly - 1.2} r="5" fill={mix(P.sky[1], '#000', 0.2)} opacity=".25" />}
    </>}
    {kind === 'bolt' && <path className="art-flicker" d={`M${lx} ${ly}l-6 14 5 1-7 16 13-19-5-1 6-11z`} fill={lc} opacity=".9" />}
    {kind === 'glow' && <circle className="art-glow" cx={lx} cy={ly} r="44" fill={F(u, 'bloom')} />}
    {kind === 'beam' && <circle cx={lx} cy={ly} r="60" fill={F(u, 'bloom')} />}
  </>);
}

/* ---------- god rays from the key light ---------- */
export function Rays({ u, P, R }) {
  const [kind, lx, ly, lc] = P.light;
  if (!P.rays && kind !== 'beam' && kind !== 'glow') return null;
  const n = kind === 'beam' ? 5 : 6;
  return (<g className="art-rays" style={{ mixBlendMode: 'screen' }}>
    <defs><LG u={u} id="ray" stops={[[0, lc, kind === 'beam' ? 0.35 : 0.28], [1, lc, 0]]} x1={0} y1={0} x2={0} y2={1} /></defs>
    {Array.from({ length: n }, (_, i) => {
      const a = (-50 + (100 / (n - 1)) * i + (R() - 0.5) * 10) * Math.PI / 180, w = 2 + R() * 5, L = 140;
      const x2 = lx + Math.sin(a) * L, y2 = ly + Math.cos(a) * L;
      return <path key={i} d={`M${lx} ${ly}L${f1(x2 - w)} ${f1(y2)}L${f1(x2 + w)} ${f1(y2)}Z`} fill={F(u, 'ray')} />;
    })}
  </g>);
}

/* ---------- lands: layers fading into the haze ---------- */
// a ridge line from left to right, base y, roughness, peaks
function ridge(R, y, amp, n, jag = 0.5) {
  let d = `M-10 ${f1(y)}`;
  for (let i = 0; i <= n; i++) {
    const x = -10 + (120 / n) * i, yy = y - (R() * amp) * (i % 2 ? 1 : jag);
    d += `L${f1(x)} ${f1(yy)}`;
  }
  return `${d}L110 110L-10 110Z`;
}
function hills(R, y, amp, n) {
  let d = `M-10 ${f1(y)}`;
  for (let i = 0; i < n; i++) { const x = -10 + (120 / n) * (i + 1), cx = x - 60 / n; d += `Q${f1(cx)} ${f1(y - amp * (0.5 + R()))} ${f1(x)} ${f1(y + (R() - 0.5) * 3)}`; }
  return `${d}L110 110L-10 110Z`;
}
function trees(R, y, n, h) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const x = f1(-8 + (116 / n) * i + R() * 4), hh = h * (0.6 + R() * 0.6), w = hh * 0.32;
    d += `M${x} ${f1(y - hh)}L${f1(x + w)} ${f1(y - hh * 0.45)}L${f1(x + w * 0.5)} ${f1(y - hh * 0.45)}L${f1(x + w * 1.3)} ${y}L${f1(x - w * 1.3)} ${y}L${f1(x - w * 0.5)} ${f1(y - hh * 0.45)}L${f1(x - w)} ${f1(y - hh * 0.45)}Z`;
  }
  return `${d}M-10 ${y}H110V110H-10Z`;
}
function towers(R, y, n, h) {
  let d = '', x = -10;
  while (x < 110) { const w = 4 + R() * 9, hh = h * (0.3 + R() * 0.8); d += `M${f1(x)} ${y}V${f1(y - hh)}H${f1(x + w)}V${y}Z`; if (R() > 0.6) d += `M${f1(x + w / 2 - 0.3)} ${f1(y - hh)}v-4h0.6v4z`; x += w + R() * 1.5; }
  return `${d}M-10 ${y}H110V110H-10Z`;
}
const layerColor = (P, t) => mix(P.haze, P.dark, t);

export function Land({ u, P, R, kind, accent }) {
  const L = (d, t, extra = {}) => <path d={d} fill={layerColor(P, t)} {...extra} />;
  switch (kind) {
    case 'montagnes': return (<>
      <g className="art-bg">{L(ridge(R, 66, 30, 6, 0.3), 0.25)}<path d={ridge(R, 62, 26, 5, 0.2)} fill="#fff" opacity={P === PAL.givre || P === PAL.jour ? 0.18 : 0.04} /></g>
      <g className="art-mid">{L(ridge(R, 76, 22, 8, 0.5), 0.55)}</g>
      {L(hills(R, 86, 8, 4), 0.85)}
    </>);
    case 'collines': case 'plaine': return (<>
      <g className="art-bg">{L(hills(R, 72, kind === 'plaine' ? 4 : 12, 3), 0.3)}</g>
      <g className="art-mid">{L(hills(R, 80, kind === 'plaine' ? 3 : 9, 4), 0.6)}</g>
      {L(hills(R, 88, 4, 3), 0.88)}
    </>);
    case 'foret': return (<>
      <g className="art-bg">{L(trees(R, 70, 16, 18), 0.3)}</g>
      <g className="art-mid">{L(trees(R, 80, 11, 26), 0.6)}</g>
      {L(trees(R, 94, 6, 40), 0.92)}
    </>);
    case 'mer': case 'lac': return (<>
      <g className="art-bg">{L(hills(R, 68, 5, 3), 0.35)}</g>
      <defs><LG u={u} id="sea" stops={[[0, mix(P.sky[3], P.dark, 0.35)], [1, mix(P.sky[1], P.dark, 0.75)]]} /></defs>
      <rect x="-10" y="68" width="120" height="42" fill={F(u, 'sea')} />
      {Array.from({ length: 7 }, (_, i) => <path key={i} className="art-wave" style={{ animationDelay: `${i * 0.3}s` }} d={`M${f1(R() * 90)} ${f1(70 + i * 4.5)}h${f1(6 + R() * 18)}`} stroke={P.light[3]} strokeOpacity={f1(0.15 + R() * 0.3)} strokeWidth=".6" strokeLinecap="round" />)}
      <path d={`M${P.light[1] - 3} 69h6M${P.light[1] - 5} 73h10M${P.light[1] - 2} 78h4`} stroke={P.light[3]} strokeOpacity=".5" strokeWidth=".8" />
    </>);
    case 'ville': case 'toits': return (<>
      <g className="art-bg">{L(towers(R, 74, 0, 40), 0.3)}</g>
      <g className="art-mid">
        {L(towers(R, kind === 'toits' ? 88 : 82, 0, kind === 'toits' ? 20 : 30), 0.65)}
        {Array.from({ length: 26 }, (_, i) => <rect key={i} className={i % 4 ? undefined : 'art-twinkle'} style={{ animationDelay: `${(i * 0.37) % 3}s` }} x={f1(R() * 100)} y={f1(56 + R() * 26)} width=".9" height="1.2" fill={i % 3 ? P.light[3] : accent} opacity=".75" />)}
      </g>
      {L(`M-10 ${kind === 'toits' ? 90 : 88}H110V110H-10Z`, 0.95)}
    </>);
    case 'desert': return (<>
      <g className="art-bg">{L(hills(R, 72, 8, 2), 0.25)}</g>
      <g className="art-mid">{L(hills(R, 80, 9, 3), 0.5)}<path d={hills(R, 80, 9, 3)} fill={P.rim} opacity=".08" /></g>
      {L(hills(R, 90, 6, 2), 0.8)}
    </>);
    case 'grotte': return (<>
      {L(`M-10 -10H110V8Q90 20 80 6Q70 24 58 10Q50 26 40 8Q28 22 18 6Q8 18 -10 10Z`, 0.85)}
      {Array.from({ length: 7 }, (_, i) => { const x = f1(R() * 100), h = f1(6 + R() * 16); return <path key={i} d={`M${x - 2} 0L${x} ${h}L${x + 2} 0Z`} fill={layerColor(P, 0.8)} />; })}
      <g className="art-mid">{L(hills(R, 84, 6, 4), 0.7)}</g>
      {L(`M-10 110V40Q0 60 6 88L-10 110ZM110 110V36Q98 60 94 90Z`, 0.95)}
    </>);
    case 'nuages': return (<>
      {[[74, 0.15], [84, 0.35], [94, 0.6]].map(([y, t], k) => (
        <g key={k} className={k === 0 ? 'art-cloud slow' : 'art-cloud'}>
          <path d={hills(R, y, 10, 6)} fill={mix(P.sky[3], '#ffffff', 0.4 - t * 0.3)} opacity={f1(0.55 + t * 0.4)} />
        </g>
      ))}
    </>);
    case 'falaise': return (<>
      <g className="art-bg">{L(ridge(R, 70, 14, 5, 0.4), 0.3)}</g>
      <g className="art-mid">{L(`M-10 110V44L4 40L12 46L22 42L28 58L24 70L30 110Z`, 0.7)}</g>
      {L(hills(R, 92, 3, 3), 0.9)}
    </>);
    case 'cristaux': return (<>
      <g className="art-bg">{Array.from({ length: 9 }, (_, i) => { const x = f1(-6 + i * 13 + R() * 4), h = f1(14 + R() * 22), w = f1(2 + R() * 3); return <path key={i} d={`M${x - w} 84L${x} ${84 - h}L${x + w} 84Z`} fill={mix(accent, P.dark, 0.55)} opacity=".8" />; })}</g>
      <g className="art-mid">{Array.from({ length: 6 }, (_, i) => { const x = f1(-4 + i * 20 + R() * 6), h = f1(10 + R() * 16), w = f1(3 + R() * 3); return <g key={i}><path d={`M${x - w} 92L${x} ${92 - h}L${x} 92Z`} fill={mix(accent, '#ffffff', 0.25)} opacity=".55" /><path d={`M${x} 92L${x} ${92 - h}L${x + w} 92Z`} fill={mix(accent, P.dark, 0.45)} opacity=".75" /></g>; })}</g>
      {L(hills(R, 92, 3, 3), 0.92)}
    </>);
    case 'ruines': case 'temple': return (<>
      <g className="art-bg">{L(hills(R, 76, 6, 3), 0.35)}</g>
      <g className="art-mid">{Array.from({ length: 5 }, (_, i) => { const x = f1(4 + i * 23), h = f1(kind === 'temple' ? 60 : 16 + R() * 30), broken = kind === 'ruines' && R() > 0.4; return <g key={i} fill={layerColor(P, 0.6)}><rect x={x - 3} y={84 - h} width="6" height={h} /><rect x={x - 4.2} y={84 - h - 2} width="8.4" height="2.4" />{!broken && kind === 'temple' && <rect x={x - 4.2} y={84 - h - 2} width="34" height="2.4" />}</g>; })}</g>
      {L(`M-10 84H110V110H-10Z`, 0.9)}
    </>);
    case 'glace': return (<>
      <g className="art-bg">{L(ridge(R, 66, 20, 6, 0.2), 0.2)}<path d={ridge(R, 64, 18, 6, 0.2)} fill="#ffffff" opacity=".16" /></g>
      <g className="art-mid">{L(ridge(R, 80, 10, 7, 0.6), 0.45)}</g>
      <path d={hills(R, 88, 4, 3)} fill={mix('#ffffff', P.dark, 0.35)} />
    </>);
    case 'recif': return (<>
      <g className="art-bg">{L(hills(R, 80, 10, 4), 0.35)}</g>
      <g className="art-mid">{Array.from({ length: 8 }, (_, i) => { const x = f1(R() * 100), h = f1(8 + R() * 14); return <path key={i} d={`M${x} 92C${x - 3} ${92 - h * 0.6} ${x + 4} ${92 - h * 0.7} ${x} ${92 - h}`} stroke={layerColor(P, 0.6)} strokeWidth={f1(1.2 + R() * 1.6)} fill="none" strokeLinecap="round" />; })}</g>
      {L(hills(R, 92, 4, 3), 0.9)}
    </>);
    case 'alien': return (<>
      <g className="art-bg">{L(hills(R, 74, 10, 3), 0.3)}</g>
      <g className="art-mid">{Array.from({ length: 6 }, (_, i) => { const x = f1(R() * 100), h = f1(14 + R() * 18); return <g key={i}><path d={`M${x} 86V${86 - h}`} stroke={layerColor(P, 0.6)} strokeWidth="1.2" /><circle className="art-twinkle" style={{ animationDelay: `${i * 0.4}s` }} cx={x} cy={86 - h} r={f1(2 + R() * 2)} fill={accent} opacity=".7" /></g>; })}</g>
      {L(hills(R, 90, 5, 3), 0.9)}
    </>);
    case 'station': return (<>
      <rect x="-10" y="-10" width="120" height="120" fill={P.dark} opacity=".55" />
      <rect x="12" y="10" width="76" height="56" rx="10" fill="none" stroke={layerColor(P, 0.4)} strokeWidth="4" />
      <path d="M12 38H88M50 10V66" stroke={layerColor(P, 0.4)} strokeWidth="1.6" />
      {L(`M-10 74H110V110H-10Z`, 0.85)}
      <path d="M-10 74H110" stroke={P.rim} strokeOpacity=".35" strokeWidth=".6" />
    </>);
    case 'espace': default: return null;
  }
}

/* ---------- particles ---------- */
export function Particles({ R, kind, P, accent }) {
  const n = { pluie: 28, neige: 26, lucioles: 14, braises: 18, bulles: 16, etoiles: 12, petales: 14, etincelles: 14, cendres: 18, poussiere: 16, brume: 0 }[kind] || 0;
  const pts = Array.from({ length: n }, () => [f1(R() * 100), f1(R() * 100), R()]);
  const cls = { pluie: 'art-rain', neige: 'art-snow', lucioles: 'art-firefly', braises: 'art-ember', bulles: 'art-bubbleUp', etoiles: 'art-twinkle', petales: 'art-petal', etincelles: 'art-spark', cendres: 'art-snow', poussiere: 'art-firefly' }[kind];
  return (<g>
    {pts.map(([x, y, k], i) => {
      const st = { animationDelay: `${f1(k * 3)}s` };
      if (kind === 'pluie') return <path key={i} className={cls} style={st} d={`M${x} ${y}l-1.2 6`} stroke="#d8e6ff" strokeOpacity=".4" strokeWidth=".35" />;
      if (kind === 'petales') return <ellipse key={i} className={cls} style={st} cx={x} cy={y} rx=".7" ry="1.3" fill={mix(accent, '#ffc2d8', 0.5)} opacity=".8" transform={`rotate(${Math.round(k * 180)} ${x} ${y})`} />;
      if (kind === 'etincelles' || kind === 'etoiles') return <path key={i} className={cls} style={st} d={`M${x} ${y - 1.4}L${x + 0.35} ${y - 0.35}L${x + 1.4} ${y}L${x + 0.35} ${y + 0.35}L${x} ${y + 1.4}L${x - 0.35} ${y + 0.35}L${x - 1.4} ${y}L${x - 0.35} ${y - 0.35}Z`} fill={kind === 'etoiles' ? '#ffffff' : mix(accent, '#ffffff', 0.5)} />;
      const r = kind === 'bulles' ? 0.4 + k * 0.8 : kind === 'neige' || kind === 'cendres' ? 0.3 + k * 0.5 : 0.3 + k * 0.4;
      const c = kind === 'braises' ? '#ffb040' : kind === 'lucioles' ? mix(accent, '#fff8a0', 0.5) : kind === 'cendres' ? '#9a8a8a' : kind === 'poussiere' ? P.rim : '#ffffff';
      return <circle key={i} className={cls} style={st} cx={x} cy={y} r={f1(r)} fill={kind === 'bulles' ? 'none' : c} stroke={kind === 'bulles' ? '#ffffff' : undefined} strokeOpacity=".5" strokeWidth=".2" opacity={kind === 'lucioles' || kind === 'braises' ? 0.9 : 0.6} />;
    })}
  </g>);
}

/* ---------- the finishing: fog band, colour grade, vignette ---------- */
export function Finish({ u, P, accent, fog }) {
  return (<>
    <defs>
      <LG u={u} id="fog" stops={[[0, P.haze, 0], [0.5, P.haze, 0.5], [1, P.haze, 0]]} />
      <RG u={u} id="vig" stops={[[0.55, '#000', 0], [1, '#000', 0.55]]} />
    </defs>
    {fog && <rect className="art-cloud slow" x="-10" y="66" width="120" height="18" fill={F(u, 'fog')} />}
    <rect x="-10" y="-10" width="120" height="120" fill={accent} opacity=".06" style={{ mixBlendMode: 'soft-light' }} />
    <rect x="-10" y="-10" width="120" height="120" fill={F(u, 'vig')} />
  </>);
}
