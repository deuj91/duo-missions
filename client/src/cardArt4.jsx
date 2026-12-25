/* Card scenes, part 3: Fêtes et saisons, Secrets. */
import { F, lg, rg, Spark, Stars, Shadow, Glow, BG } from './cardArtKit.jsx';

const bg = (s, u) => <g className="art-bg">{BG[s](u)}</g>;
const sky = (u, stops) => (<><defs>{lg(u, 'sk', stops.map((c, i) => [i / (stops.length - 1), c]))}</defs><rect x="-10" y="-10" width="120" height="120" fill={F(u, 'sk')} /></>);

export const ART4 = {
  /* ---------------- Fêtes et saisons ---------------- */
  sapin: u => (<>
    <defs>
      {lg(u, 't', [[0, '#3ee08f'], [1, '#0a5a32']], [0, 0, 1, 1])}
      {rg(u, 'star', [[0, '#fff'], [0.5, '#ffd84a'], [1, '#e09a00']])}
    </defs>
    {bg('saisons', u)}
    <g className="art-mid"><path d="M-5 84q30-6 55-2t55 0v30H-5z" fill="#e8f0ff" /><path d="M-5 84q30-6 55-2t55 0" stroke="#fff" strokeWidth="1" fill="none" /></g>
    {Array.from({ length: 14 }, (_, i) => <circle key={i} className="art-snow" style={{ animationDelay: `${(i * 0.43) % 4}s`, ['--x']: `${(i * 7) % 4 - 2}px` }} cx={(i * 13) % 100} cy={(i * 17) % 40} r={i % 3 ? 0.8 : 1.2} fill="#fff" />)}
    <Shadow y={86} rx={20} />
    <g className="art-float">
      <path d="M50 18L30 46h8L24 64h10L20 82h60L66 64h10L62 46h8z" fill={F(u, 't')} />
      <path d="M50 18L38 46M50 18l-6 46" stroke="#fff" strokeOpacity=".15" strokeWidth="3" />
      <path d="M34 50q16 8 32-2M28 68q22 10 44-2" stroke="#ffd84a" strokeWidth="1.2" fill="none" />
      {[[40, 40, '#ff3d6a'], [58, 54, '#3ee6ff'], [42, 60, '#ffd84a'], [62, 72, '#ff3d6a'], [34, 76, '#7a52ff'], [52, 46, '#ff9a3d']].map(([x, y, c], i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.35}s` }} cx={x} cy={y} r="2.6" fill={c} />)}
      <rect x="45" y="82" width="10" height="6" fill="#6a3a1a" />
      <path className="art-pulse" d="M50 8l2.4 5 5.4.6-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.6z" fill={F(u, 'star')} />
    </g>
    <Spark pts={[[22, 30, 2.4], [80, 34, 2.2]]} />
  </>),

  champagne: u => (<>
    <defs>
      {lg(u, 'gl', [[0, '#1a5a3a'], [0.5, '#0a3a22'], [1, '#04140a']], [0, 0, 1, 0])}
      {lg(u, 'foil', [[0, '#fff3c0'], [1, '#c48a1a']])}
    </defs>
    {sky(u, ['#0a0a2a', '#2a1a5a', '#5a2a7a'])}
    {Array.from({ length: 5 }, (_, i) => <g key={i} transform={`translate(${[20, 78, 34, 66, 50][i]} ${[22, 18, 40, 38, 12][i]})`}><g className="art-firework" style={{ animationDelay: `${i * 0.7}s` }}>
      {Array.from({ length: 8 }, (_, k) => <path key={k} d={`M0 0L${Math.cos(k * Math.PI / 4) * 7} ${Math.sin(k * Math.PI / 4) * 7}`} stroke={['#ffd84a', '#ff5f98', '#3ee6ff', '#3ee08f', '#fff'][i]} strokeWidth="1.2" strokeLinecap="round" />)}
    </g></g>)}
    <g className="art-float">
      <g transform="rotate(-24 50 60)">
        <path d="M44 88V56c0-6 2-10 3-14v-8h6v8c1 4 3 8 3 14v32c0 2-1 3-3 3h-6c-2 0-3-1-3-3z" fill={F(u, 'gl')} />
        <path d="M46 30h8v14h-8z" fill={F(u, 'foil')} />
        <rect x="44" y="62" width="12" height="12" fill="#fff6dc" /><text x="50" y="70" textAnchor="middle" fontSize="3.2" fontWeight="700" fill="#8a5a1a" fontFamily="Oswald, sans-serif">2027</text>
        <path d="M46 58v28" stroke="#fff" strokeOpacity=".35" strokeWidth="1.2" />
      </g>
      <path className="art-cork" d="M62 22l5-2 2 5-5 2z" fill="#d9a060" />
      {Array.from({ length: 9 }, (_, i) => <circle key={i} className="art-bubbleUp" style={{ animationDelay: `${i * 0.25}s` }} cx={58 + (i % 3) * 3} cy={32 - (i % 4) * 3} r={0.8 + (i % 3) * 0.4} fill="#fff6c8" />)}
    </g>
    <Spark pts={[[84, 50, 2.6], [16, 60, 2]]} c="#fff6c8" />
  </>),

  cupidon: u => (<>
    <defs>
      {lg(u, 'h', [[0, '#ff9ab8'], [0.5, '#ff3d6a'], [1, '#a0103a']], [0, 0, 1, 1])}
      {lg(u, 'gold', [[0, '#fff3c0'], [1, '#c48a1a']], [0, 0, 1, 0])}
    </defs>
    {bg('coeur', u)}
    <Glow u={u} id="hh" x={50} y={50} r={36} c="#ffc2d8" o={0.6} />
    <g className="art-float">
      <path className="art-pulse" d="M50 80C28 64 18 54 18 40c0-10 8-16 16-16 7 0 12 4 16 10 4-6 9-10 16-10 8 0 16 6 16 16 0 14-10 24-32 40z" fill={F(u, 'h')} />
      <path d="M26 36c0-5 4-8 8-8" stroke="#fff" strokeOpacity=".7" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d="M8 72L92 22" stroke={F(u, 'gold')} strokeWidth="2.2" />
      <path d="M92 22l-8 1 3 3 2 4z" fill={F(u, 'gold')} />
      <path d="M8 72l4-7 2 3 4 1z" fill="#fff" /><path d="M11 74l3-6M14 76l3-6" stroke="#ffd0e0" strokeWidth="1.2" />
    </g>
    <Spark pts={[[22, 20, 2.4], [80, 70, 2.6]]} c="#ffe0ec" />
  </>),

  citrouille: u => (<>
    <defs>
      {rg(u, 'p', [[0, '#ffc06a'], [0.55, '#f2711c'], [1, '#8c2e06']], '40%', '35%', '70%')}
      {rg(u, 'in', [[0, '#fff6b0'], [0.6, '#ffcc33'], [1, '#ff8a00']])}
    </defs>
    {sky(u, ['#120a2a', '#3a1450', '#7a2a4a', '#d8642a'])}
    <circle cx="76" cy="20" r="9" fill="#fff0c0" className="art-moon" />
    <g className="art-mid"><path d="M-5 84q30-8 60-2t50 0v30H-5z" fill="#1a0a20" />
      <path className="art-bat" d="M18 24q3-3 5 0 2-2 4 0-2 0-4 2-2-2-5-2z" fill="#1a0a20" /><path className="art-bat" style={{ animationDelay: '1s' }} d="M30 14q2-2 4 0 2-2 4 0-2 0-4 2-2-2-4-2z" fill="#1a0a20" /></g>
    <Glow u={u} id="h" x={50} y={62} r={36} c="#ffb36b" o={0.6} />
    <Shadow y={88} rx={28} o={0.45} />
    <g className="art-float">
      <path d="M50 34c-2-8 0-14 6-17" stroke="#3f6b22" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M56 20c8-4 16 0 18 6-8 2-14 0-18-6z" fill="#5fae38" />
      <path d="M50 34C30 30 16 44 18 62s16 26 32 26 30-8 32-26-12-32-32-28z" fill={F(u, 'p')} />
      <path d="M50 34c-8 6-10 40 0 54M50 34c8 6 10 40 0 54M32 38c-8 10-8 36 4 48M68 38c8 10 8 36-4 48" stroke="#8c2e06" strokeOpacity=".45" strokeWidth="1.4" fill="none" />
      <g className="art-candle">
        <path d="M38 52c-2-3-7-2-6 2 0 3 6 6 6 6s6-3 6-6c1-4-4-5-6-2zM62 52c-2-3-7-2-6 2 0 3 6 6 6 6s6-3 6-6c1-4-4-5-6-2z" fill={F(u, 'in')} />
        <path d="M34 68q16 12 32 0l-4 4-4-3-4 4-4-4-4 4-4-4-4 3z" fill={F(u, 'in')} />
      </g>
      <path d="M28 46c2-6 8-9 12-9" stroke="#fff" strokeOpacity=".45" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </g>
    <Spark pts={[[18, 40, 2.4], [84, 44, 2]]} c="#ffe9a8" />
  </>),

  soleil: u => (<>
    <defs>
      {rg(u, 's', [[0, '#fffbe0'], [0.5, '#ffd84a'], [1, '#ff9a2e']], '40%', '40%', '65%')}
      {lg(u, 'sea', [[0, '#2ea8ff'], [1, '#0a4a9c']])}
    </defs>
    {sky(u, ['#3ab0ff', '#8fd8ff', '#ffe9b0'])}
    <g className="art-mid"><path d="M-5 70h110v40H-5z" fill={F(u, 'sea')} /><path d="M-5 72q10-2 20 0t20 0 20 0 20 0 20 0 20 0M-5 80q10-2 20 0t20 0 20 0 20 0 20 0 20 0" stroke="#fff" strokeOpacity=".5" strokeWidth=".8" fill="none" className="art-cloud" />
      <path d="M-5 92q30-10 60-4t50 2v30H-5z" fill="#ffd89a" /></g>
    <g className="art-float">
      <g className="art-spin">{Array.from({ length: 12 }, (_, i) => <path key={i} d="M50 8l3 10h-6z" fill="#ffd84a" transform={`rotate(${i * 30} 50 40)`} />)}</g>
      <circle cx="50" cy="40" r="18" fill={F(u, 's')} />
      <rect x="37" y="34" width="11" height="7" rx="3" fill="#1a1a3a" /><rect x="52" y="34" width="11" height="7" rx="3" fill="#1a1a3a" /><path d="M48 37h4" stroke="#1a1a3a" strokeWidth="1.4" />
      <path d="M39 35l4 0M54 35l4 0" stroke="#fff" strokeOpacity=".7" strokeWidth="1" strokeLinecap="round" />
      <path d="M43 47q7 6 14 0" stroke="#a0400a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="39" cy="46" r="2.4" fill="#ff7a5a" opacity=".6" /><circle cx="61" cy="46" r="2.4" fill="#ff7a5a" opacity=".6" />
    </g>
    <Spark pts={[[18, 20, 2.4], [84, 22, 2.6]]} />
  </>),

  flocon: u => (<>
    <defs>{lg(u, 'i', [[0, '#ffffff'], [0.5, '#bfeaff'], [1, '#5ab8ff']], [0, 0, 1, 1])}</defs>
    {sky(u, ['#0a1a4a', '#2a5ab0', '#8fd0ff', '#e8f6ff'])}
    {Array.from({ length: 16 }, (_, i) => <circle key={i} className="art-snow" style={{ animationDelay: `${(i * 0.37) % 4}s`, ['--x']: `${(i * 5) % 6 - 3}px` }} cx={(i * 11 + 4) % 100} cy={(i * 19) % 50} r={i % 3 ? 0.8 : 1.3} fill="#fff" />)}
    <g className="art-mid"><path d="M-5 86q25-8 55-4t55 0v30H-5z" fill="#f2f8ff" /></g>
    <g className="art-float">
      <g className="art-spin slow">
        {Array.from({ length: 6 }, (_, i) => <g key={i} transform={`rotate(${i * 60} 50 48)`}>
          <path d="M50 48V18" stroke={F(u, 'i')} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M50 26l-6-6M50 26l6-6M50 36l-8-6M50 36l8-6" stroke={F(u, 'i')} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="50" cy="18" r="1.8" fill="#fff" />
        </g>)}
        <circle cx="50" cy="48" r="5" fill="#fff" /><path d="M46 48l4-4 4 4-4 4z" fill="#8fd0ff" />
      </g>
    </g>
    <Spark pts={[[22, 24, 2.6], [80, 70, 2.2], [80, 24, 2]]} />
  </>),

  gateau: u => (<>
    <defs>
      {lg(u, 'c1', [[0, '#ffc2d8'], [1, '#ff7aa8']])}
      {lg(u, 'c2', [[0, '#fff4e8'], [1, '#f0d0b0']])}
      {rg(u, 'fl', [[0, '#fff'], [0.4, '#fff3a0'], [1, '#ffb02e']])}
    </defs>
    {bg('saisons', u)}
    {Array.from({ length: 12 }, (_, i) => <rect key={i} className="art-confetti" style={{ animationDelay: `${(i * 0.31) % 3}s` }} x={(i * 9 + 3) % 100} y={(i * 13) % 30} width="2" height="3" fill={['#ff5f98', '#ffd84a', '#3ee6ff', '#3ee08f'][i % 4]} />)}
    <Glow u={u} id="h" x={50} y={36} r={30} c="#ffe0a0" o={0.55} />
    <Shadow y={88} rx={30} />
    <g className="art-float">
      <ellipse cx="50" cy="86" rx="32" ry="4" fill="#e8e8f0" />
      <path d="M22 62h56v22H22z" fill={F(u, 'c1')} />
      <path d="M22 62h56v4c-4 4-8 0-10 4s-6 0-8 3-6-1-9 2-6-2-9 1-5-2-8 1-6-2-8 1-4-2-4-2z" fill="#fff" />
      <path d="M30 48h40v14H30z" fill={F(u, 'c2')} />
      <path d="M30 48h40v3c-3 3-6 0-8 3s-5 0-7 2-5-1-7 1-5-1-7 1-5-2-7 0-4-2-4-2z" fill="#ff5f98" />
      {[[38, '#3ee6ff'], [50, '#ffd84a'], [62, '#7a52ff']].map(([x, c], i) => <g key={i}><rect x={x - 1.6} y="34" width="3.2" height="14" fill={c} /><path className="art-flame" style={{ animationDelay: `${i * 0.2}s` }} d={`M${x} 26c-3 3-3 6-2 8 .6 1 1.4 1.4 2 1.4s1.4-.4 2-1.4c1-2 1-5-2-8z`} fill={F(u, 'fl')} /></g>)}
      {[[28, 72], [40, 76], [54, 72], [68, 76]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.6" fill="#fff" />)}
    </g>
    <Spark pts={[[20, 40, 2.4], [82, 44, 2.4]]} c="#fff3c4" />
  </>),

  lune: u => (<>
    <defs>
      {rg(u, 'm', [[0, '#fffdf0'], [0.7, '#ffeab0'], [1, '#d8b050']], '38%', '35%', '70%')}
      {rg(u, 'h', [[0, '#fff4c8', 0.7], [0.5, '#c8a0ff', 0.25], [1, '#7a52ff', 0]])}
    </defs>
    {bg('secrets', u)}
    <circle className="art-glow" cx="50" cy="44" r="42" fill={F(u, 'h')} />
    <g className="art-mid"><path d="M-5 84l10-10 8 6 10-14 10 12 8-6 12 10 10-12 10 10 10-6 12 10v20H-5z" fill="#0a0620" /><path d="M-5 88q20 4 40 0t40 0 30 0v20H-5z" fill="#1a1250" /><path d="M24 90q10 2 20 0" stroke="#fff4c8" strokeOpacity=".5" strokeWidth="1" /></g>
    <g className="art-float">
      <circle cx="50" cy="42" r="24" fill={F(u, 'm')} />
      {[[42, 34, 4], [58, 48, 5], [46, 54, 2.6], [60, 32, 2], [36, 46, 2.4]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#d8b050" opacity=".35" />)}
      <path d="M32 36c2-8 8-14 16-16" stroke="#fff" strokeOpacity=".6" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path className="art-wolf" d="M80 74l2-6 2 3 3-1-1 4 2 4h-8z" fill="#0a0620" />
    </g>
    <Spark pts={[[16, 20, 2.4], [86, 30, 2]]} c="#fff4c8" />
  </>),

  /* ---------------- Secrets (the mystic night) ---------------- */
  coq: u => (<>
    <defs>
      {lg(u, 'b', [[0, '#ffb34a'], [0.6, '#e0582a'], [1, '#8a2a10']], [0, 0, 1, 1])}
      {lg(u, 't', [[0, '#3ea8ff'], [0.5, '#3ee08f'], [1, '#1a5a3a']], [0, 0, 1, 1])}
      {rg(u, 'sun', [[0, '#fff3c4'], [0.6, '#ffb34a', 0.6], [1, '#ff7a5a', 0]])}
    </defs>
    {sky(u, ['#2a1a6a', '#a0408a', '#ff8a5a', '#ffd38a'])}
    <circle className="art-glow" cx="50" cy="80" r="40" fill={F(u, 'sun')} />
    <g className="art-mid"><path d="M-5 84q30-6 55-2t55 0v30H-5z" fill="#3a1a3a" /><path d="M20 84v-12h30v12" stroke="#5a2a1a" strokeWidth="2.4" fill="none" /></g>
    <g className="art-float">
      <path d="M62 50c10-10 22-6 22 8-6-4-12-2-14 4" fill={F(u, 't')} />
      <path d="M68 46c12-14 24-6 20 8-4-6-10-6-14-2" fill={F(u, 't')} opacity=".85" />
      <path d="M36 70c-6-8-4-20 4-26 2-8 6-14 12-14s8 6 6 12c6 4 12 12 6 24-6 10-22 12-28 4z" fill={F(u, 'b')} />
      <path d="M48 30c0-6 4-8 6-6 0-4 6-4 6 0 3-1 4 3 1 5z" fill="#e0183a" />
      <path d="M44 36l-8 2 8 3z" fill="#ffd84a" /><path d="M46 40c-2 4-2 6 0 8 2-2 2-4 0-8z" fill="#e0183a" />
      <circle cx="49" cy="35" r="2" fill="#fff" /><circle cx="48.6" cy="35" r="1" fill="#1a0a00" />
      <path d="M48 76v8M54 76v8" stroke="#ffb02e" strokeWidth="2" strokeLinecap="round" />
      <path d="M42 54c4 6 10 8 16 6" stroke="#8a2a10" strokeOpacity=".5" strokeWidth="1.2" fill="none" />
      <g className="art-bubble"><text x="16" y="26" fontSize="7" fontWeight="700" fill="#fff" fontFamily="Oswald, sans-serif">COCORICO!</text></g>
    </g>
    <Spark pts={[[84, 30, 2.6]]} c="#fff3c4" />
  </>),

  voeu: u => (<>
    <defs>
      {lg(u, 'tail', [[0, '#fff', 0], [1, '#fff6c8']], [1, 0, 0, 1])}
      {rg(u, 'st', [[0, '#fff'], [0.4, '#fff3a0'], [1, '#ffb02e', 0]])}
    </defs>
    {bg('secrets', u)}
    <g className="art-mid"><path d="M-5 86q30-10 60-4t50 0v30H-5z" fill="#0a0620" /></g>
    <g className="art-float">
      <g className="art-shoot">
        <path d="M86 12L40 52" stroke={F(u, 'tail')} strokeWidth="5" strokeLinecap="round" />
        <circle cx="40" cy="52" r="10" fill={F(u, 'st')} className="art-pulse" />
        <path d="M40 44l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#fff" />
      </g>
      <text x="50" y="80" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff6c8" fontFamily="Oswald, sans-serif" letterSpacing="1" className="art-core">11:11</text>
    </g>
    <Spark pts={[[20, 24, 2.4], [70, 66, 2], [26, 60, 1.8]]} c="#fff6c8" />
  </>),

  fidele: u => (<>
    <defs>
      {lg(u, 'f', [[0, '#e8b070'], [0.6, '#c07a3a'], [1, '#7a4a1a']], [0, 0, 1, 1])}
      {lg(u, 'l', [[0, '#8a5a2a'], [1, '#4a2a10']])}
    </defs>
    {bg('secrets', u)}
    <g className="art-mid"><path d="M-5 84q30-6 55-2t55 0v30H-5z" fill="#1a1250" /><circle cx="80" cy="24" r="6" fill="#fff4c8" opacity=".9" /></g>
    <Shadow y={86} rx={22} />
    <g className="art-float">
      <path className="art-tail" d="M70 66c8-2 12-8 10-16" stroke={F(u, 'f')} strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M30 84c-2-14 4-24 20-24s24 8 22 24z" fill={F(u, 'f')} />
      <path d="M38 84v-8M62 84v-8" stroke="#7a4a1a" strokeWidth="1.4" />
      <path d="M50 64c-12 0-18-8-18-18s6-18 18-18 18 8 18 18-6 18-18 18z" fill={F(u, 'f')} />
      <path d="M32 36c-6 4-8 16-2 22 4-6 4-14 2-22zM68 36c6 4 8 16 2 22-4-6-4-14-2-22z" fill={F(u, 'l')} />
      <ellipse cx="50" cy="52" rx="9" ry="7" fill="#f4d8b0" />
      <circle cx="43" cy="42" r="2.4" fill="#1a0a00" /><circle cx="57" cy="42" r="2.4" fill="#1a0a00" /><circle cx="43.8" cy="41.2" r=".8" fill="#fff" /><circle cx="57.8" cy="41.2" r=".8" fill="#fff" />
      <path d="M47 48h6l-3 3z" fill="#1a0a00" /><path d="M50 51v3M47 55q3 2 6 0" stroke="#1a0a00" strokeWidth="1" fill="none" />
      <path d="M50 56c-1 2 0 5 2 5s2-3 1-5" fill="#ff7a8a" />
      <path d="M38 62q12 6 24 0" stroke="#e0183a" strokeWidth="2.6" fill="none" /><circle cx="50" cy="66" r="2.4" fill="#ffd84a" />
    </g>
    <Spark pts={[[20, 30, 2.4], [84, 56, 2]]} c="#fff4c8" />
  </>),

  pilier: u => (<>
    <defs>
      {lg(u, 'm', [[0, '#ffffff'], [0.5, '#e0dcef'], [1, '#9a90c0']], [0, 0, 1, 0])}
      {lg(u, 'gold', [[0, '#fff3c0'], [0.5, '#e5a823'], [1, '#9a5d00']], [0, 0, 1, 0])}
      {rg(u, 'h', [[0, '#fff4c8', 0.85], [1, '#9d72ff', 0]])}
    </defs>
    {bg('secrets', u)}
    <circle className="art-glow" cx="50" cy="40" r="42" fill={F(u, 'h')} />
    <g className="art-mid"><path d="M-5 88h110v20H-5z" fill="#1a1250" />{[14, 86].map((x, i) => <path key={i} d={`M${x - 5} 88V54h10v34`} fill="#2a1f6a" opacity=".8" />)}</g>
    <Shadow y={88} rx={26} />
    <g className="art-float">
      <path d="M26 86h48v-6H26zM30 80h40v-4H30z" fill={F(u, 'm')} />
      <path d="M34 76V30h32v46z" fill={F(u, 'm')} />
      {[38, 44, 50, 56, 62].map((x, i) => <path key={i} d={`M${x} 32v42`} stroke="#9a90c0" strokeOpacity=".5" strokeWidth="1.2" />)}
      <path d="M28 30h44v-5H28zM24 25h52l-4-7H28z" fill={F(u, 'm')} />
      <path d="M24 25h52" stroke={F(u, 'gold')} strokeWidth="1.6" />
      <path className="art-pulse" d="M50 4l2.4 5 5.4.8-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.8z" fill={F(u, 'gold')} />
      <rect className="art-sweep" x="-30" y="18" width="10" height="70" fill="#fff" opacity=".35" transform="skewX(-18)" />
    </g>
    <Spark pts={[[18, 30, 2.6], [84, 34, 2.6], [50, 52, 2]]} c="#fff4c8" />
  </>),

  chanceux: u => (<>
    <defs>
      {rg(u, 'l', [[0, '#c8ffb0'], [0.5, '#3ee08f'], [1, '#0a6a3a']], '40%', '35%', '75%')}
      {rg(u, 'h', [[0, '#d8ffc8', 0.8], [1, '#3ee08f', 0]])}
    </defs>
    {bg('secrets', u)}
    <circle className="art-glow" cx="50" cy="44" r="38" fill={F(u, 'h')} />
    <g className="art-float">
      <path d="M50 50c2 14 6 24 14 34" stroke="#1f8a4a" strokeWidth="3" strokeLinecap="round" fill="none" />
      <g className="art-spin slow">
        {[0, 90, 180, 270].map(r => <path key={r} transform={`rotate(${r} 50 48)`} d="M50 48c-4-6-14-10-16-2-2 6 6 10 16 2zM50 48c-6-4-10-14-2-16 6-2 10 6 2 16z" fill={F(u, 'l')} />)}
        <circle cx="50" cy="48" r="3" fill="#1f8a4a" />
      </g>
      <path d="M38 38c2-3 4-4 6-4" stroke="#fff" strokeOpacity=".6" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      <circle cx="58" cy="40" r="1.8" fill="#fff" className="art-twinkle" />
    </g>
    <Spark pts={[[22, 22, 3], [80, 26, 2.4], [80, 74, 2.4], [20, 72, 2]]} c="#e8ffd8" />
  </>),

  artiste: u => (<>
    <defs>
      {lg(u, 'w', [[0, '#f8d8a8'], [0.6, '#d9a060'], [1, '#8a5a2a']], [0, 0, 1, 1])}
      {lg(u, 'br', [[0, '#e0b070'], [1, '#7a4a1a']])}
    </defs>
    {bg('secrets', u)}
    <Shadow y={86} rx={28} />
    <g className="art-float">
      <path d="M50 22c-20 0-34 12-34 28 0 14 12 24 26 24 6 0 6-6 4-10-2-6 2-10 8-8 6 2 12 2 16-4 6-8 2-30-20-30z" fill={F(u, 'w')} />
      <ellipse cx="36" cy="62" rx="5" ry="4" fill="#3a1a08" opacity=".35" />
      {[[30, 42, '#ff3d6a'], [42, 32, '#ffd84a'], [56, 30, '#3ee08f'], [68, 38, '#2ea8ff'], [28, 54, '#7a52ff']].map(([x, y, c], i) => <g key={i} className="art-gem" style={{ animationDelay: `${i * 0.3}s` }}><circle cx={x} cy={y} r="5" fill={c} /><circle cx={x - 1.6} cy={y - 1.6} r="1.4" fill="#fff" opacity=".7" /></g>)}
      <path d="M62 82L86 46" stroke={F(u, 'br')} strokeWidth="3" strokeLinecap="round" />
      <path d="M84 49l4-6c2-2 4 0 3 2l-3 6z" fill="#ff3d6a" />
      <path className="art-run" d="M14 86c10-6 20 2 30-2" stroke="#ff3d6a" strokeWidth="2" strokeLinecap="round" fill="none" strokeDasharray="6 30" />
    </g>
    <Spark pts={[[22, 22, 2.6], [80, 24, 2.4]]} />
  </>),

  star: u => (<>
    <defs>
      {lg(u, 's', [[0, '#fff8d0'], [0.4, '#ffd84a'], [1, '#e08a00']], [0, 0, 1, 1])}
      {lg(u, 'carpet', [[0, '#e0183a'], [1, '#6a0018']])}
    </defs>
    {bg('secrets', u)}
    <g className="art-mid">
      <path d="M36 112L46 60h8l10 52z" fill={F(u, 'carpet')} />
      {[[-5, 30, 30, 90], [105, 30, 70, 90]].map(([x1, y1, x2, y2], i) => <path key={i} d={`M${x1} ${y1}L${x2 - 6} ${y2}L${x2 + 6} ${y2}z`} fill="#fff6c8" opacity=".12" className="art-glow" />)}
    </g>
    <Glow u={u} id="h" x={50} y={40} r={34} c="#fff3a0" o={0.6} />
    <g className="art-float">
      <path className="art-pulse" d="M50 14l9 19 21 3-15 14 4 21-19-10-19 10 4-21-15-14 21-3z" fill={F(u, 's')} />
      <path d="M50 14l9 19 21 3-15 14" stroke="#fff" strokeOpacity=".6" strokeWidth="1.4" fill="none" strokeLinejoin="round" />
      <circle cx="44" cy="40" r="2" fill="#5a3000" /><circle cx="56" cy="40" r="2" fill="#5a3000" /><path d="M45 47q5 4 10 0" stroke="#5a3000" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="40" cy="45" r="2" fill="#ff7a5a" opacity=".55" /><circle cx="60" cy="45" r="2" fill="#ff7a5a" opacity=".55" />
      {[[22, 66], [78, 66], [30, 80], [70, 80]].map(([x, y], i) => <circle key={i} className="art-flash" style={{ animationDelay: `${i * 0.45}s` }} cx={x} cy={y} r="2.4" fill="#fff" />)}
    </g>
    <Spark pts={[[20, 20, 2.6], [82, 22, 2.6]]} />
  </>),
};
