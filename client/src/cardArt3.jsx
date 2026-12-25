/* Card scenes, part 2: Amitié, Cœur à cœur. */
import { F, lg, rg, Spark, Stars, Shadow, Glow, BG } from './cardArtKit.jsx';

const bg = (s, u) => <g className="art-bg">{BG[s](u)}</g>;

export const ART3 = {
  /* ---------------- Amitié (golden hour over the town) ---------------- */
  bracelet: u => (<>
    <defs>{lg(u, 'cord', [[0, '#ffd0a0'], [1, '#c0602a']])}</defs>
    {bg('amitie', u)}
    <Shadow y={84} rx={26} />
    <g className="art-float">
      <ellipse cx="50" cy="56" rx="30" ry="20" fill="none" stroke={F(u, 'cord')} strokeWidth="2.4" />
      {Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (0.1 + i * 0.08), x = 50 - Math.cos(a) * 30, y = 56 + Math.sin(a) * 20, c = ['#ff5f98', '#ffd84a', '#3ee6ff', '#7a52ff', '#3ee08f'][i % 5]; return <g key={i}><circle cx={x} cy={y} r="5" fill={c} /><circle cx={x - 1.5} cy={y - 1.5} r="1.4" fill="#fff" opacity=".8" /></g>; })}
      <g className="art-gem"><path d="M50 74c-4-6-12-4-10 2 1 4 10 9 10 9s9-5 10-9c2-6-6-8-10-2z" fill="#ff3d6a" /><path d="M45 74c1-2 3-2 4-1" stroke="#fff" strokeWidth="1" strokeLinecap="round" fill="none" /></g>
      <text x="38" y="64" fontSize="5" fontWeight="700" fill="#fff" fontFamily="Oswald, sans-serif">B</text><text x="59" y="64" fontSize="5" fontWeight="700" fill="#fff" fontFamily="Oswald, sans-serif">F</text>
    </g>
    <Spark pts={[[78, 28, 2.6], [20, 34, 2.2]]} c="#fff3c4" />
  </>),

  tribu: u => (<>
    <defs>
      {lg(u, 'w', [[0, '#d98a4a'], [0.5, '#a0522a'], [1, '#5a2a10']], [0, 0, 1, 0])}
      {rg(u, 'fire', [[0, '#fff6c8'], [0.5, '#ffb02e', 0.7], [1, '#ff5a2e', 0]])}
    </defs>
    {bg('amitie', u)}
    <circle className="art-glow" cx="50" cy="60" r="34" fill={F(u, 'fire')} />
    <Shadow y={90} rx={22} />
    <g className="art-float">
      <path d="M36 88V22h28v66z" fill={F(u, 'w')} />
      <path d="M26 30l10-4v10zM74 30l-10-4v10z" fill="#3ee08f" />
      <path d="M36 44h28M36 66h28" stroke="#3a1a08" strokeOpacity=".5" strokeWidth="1.4" />
      <circle cx="44" cy="32" r="3" fill="#fff" /><circle cx="56" cy="32" r="3" fill="#fff" /><circle cx="44" cy="32" r="1.4" fill="#1a0a00" /><circle cx="56" cy="32" r="1.4" fill="#1a0a00" />
      <path d="M44 39q6 4 12 0" stroke="#1a0a00" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <circle cx="44" cy="54" r="3" fill="#ffd84a" /><circle cx="56" cy="54" r="3" fill="#ffd84a" /><path d="M46 60h8" stroke="#1a0a00" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M44 74l6 6 6-6" stroke="#ff5f98" strokeWidth="2" fill="none" />
      <path d="M38 24v60" stroke="#fff" strokeOpacity=".25" strokeWidth="1.4" />
    </g>
    <Spark pts={[[22, 28, 2.4], [80, 40, 2.2]]} c="#fff3c4" />
  </>),

  etincelle: u => (<>
    <defs>{rg(u, 'c', [[0, '#fff'], [0.35, '#fff3a0'], [0.7, '#ffb02e', 0.6], [1, '#ff6a3a', 0]])}</defs>
    {bg('amitie', u)}
    <g className="art-float">
      <circle className="art-glow" cx="50" cy="48" r="26" fill={F(u, 'c')} />
      <path className="art-pulse" d="M50 18Q53 45 80 48 53 51 50 78 47 51 20 48 47 45 50 18z" fill="#fff8d0" />
      <path className="art-spin" d="M50 30Q51.5 46.5 68 48 51.5 49.5 50 66 48.5 49.5 32 48 48.5 46.5 50 30z" fill="#fff" transform="rotate(45 50 48)" opacity=".8" />
    </g>
    <Spark pts={[[24, 24, 3], [78, 22, 2.4], [80, 74, 2.8], [22, 72, 2]]} c="#fff6c8" />
  </>),

  braise: u => (<>
    <defs>
      {lg(u, 'f1', [[0, '#fff6b0'], [0.4, '#ffb02e'], [1, '#e0281e']])}
      {lg(u, 'f2', [[0, '#fff'], [1, '#ffd84a']])}
      {lg(u, 'log', [[0, '#7a4a22'], [1, '#3a1a08']])}
    </defs>
    {bg('amitie', u)}
    <Glow u={u} id="heat" x={50} y={66} r={36} c="#ff8a3d" o={0.7} />
    <Shadow y={90} rx={26} />
    <g className="art-float">
      <path d="M24 84l50-10M26 76l50 10" stroke={F(u, 'log')} strokeWidth="7" strokeLinecap="round" />
      <g className="art-flame"><path d="M50 78c-16 0-20-12-14-24 3 6 6 7 8 6-4-10 2-24 10-30-1 10 4 14 8 20 2-4 2-6 2-10 8 8 10 20 4 30-4 6-10 8-18 8z" fill={F(u, 'f1')} />
        <path d="M50 76c-8 0-10-6-7-12 2 3 4 3 5 2-1-6 2-12 6-14 0 6 3 8 4 12 4 6 1 12-8 12z" fill={F(u, 'f2')} /></g>
      {[[40, 30, 0], [60, 24, 0.6], [52, 16, 1.2]].map(([x, y, d], i) => <circle key={i} className="art-ember" style={{ animationDelay: `${d}s` }} cx={x} cy={y} r="1.4" fill="#ffd84a" />)}
    </g>
    <Spark pts={[[22, 40, 2], [80, 44, 2.4]]} c="#ffe0a0" />
  </>),

  comete: u => (<>
    <defs>
      {lg(u, 't1', [[0, '#ff5fa8', 0], [1, '#ff5fa8']], [1, 0, 0, 1])}
      {lg(u, 't2', [[0, '#3ee6ff', 0], [1, '#3ee6ff']], [0, 0, 1, 1])}
      {rg(u, 'c1', [[0, '#fff'], [0.4, '#ffd0e6'], [1, '#ff3d8b']])}
      {rg(u, 'c2', [[0, '#fff'], [0.4, '#d4fbff'], [1, '#1fb6ff']])}
    </defs>
    <g className="art-bg">{BG.secrets(u)}</g>
    <Glow u={u} id="h" x={50} y={52} r={40} c="#ffd6a0" o={0.45} />
    <g className="art-float">
      <path d="M50 86C30 70 16 58 18 40c2-14 18-18 28-8" stroke={F(u, 't1')} strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M50 86C70 70 84 58 82 40c-2-14-18-18-28-8" stroke={F(u, 't2')} strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M50 86C30 70 16 58 18 40c2-14 18-18 28-8M50 86C70 70 84 58 82 40c-2-14-18-18-28-8" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <circle className="art-pulse" cx="45" cy="31" r="8" fill={F(u, 'c1')} />
      <circle className="art-pulse" style={{ animationDelay: '.6s' }} cx="55" cy="31" r="8" fill={F(u, 'c2')} />
      <circle cx="50" cy="30" r="4.5" fill="#fff" className="art-core" />
    </g>
    <Spark pts={[[50, 52, 4], [26, 22, 2], [74, 20, 2.2]]} />
  </>),

  eternel: u => (<>
    <defs>
      {lg(u, 'inf', [[0, '#ff5f98'], [0.5, '#ffd84a'], [1, '#3ee6ff']], [0, 0, 1, 0])}
      {rg(u, 'aura', [[0, '#fff6d0', 0.8], [1, '#ffb347', 0]])}
    </defs>
    {bg('amitie', u)}
    <circle className="art-glow" cx="50" cy="50" r="40" fill={F(u, 'aura')} />
    <g className="art-float">
      <path d="M50 50c-8-12-30-12-30 0s22 12 30 0 30-12 30 0-22 12-30 0z" stroke={F(u, 'inf')} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M50 50c-8-12-30-12-30 0s22 12 30 0 30-12 30 0-22 12-30 0z" stroke="#fff" strokeOpacity=".6" strokeWidth="1.6" fill="none" strokeDasharray="20 120" className="art-run" />
      <circle cx="28" cy="46" r="2" fill="#fff" opacity=".8" />
      {[[22, 72], [50, 80], [78, 72]].map(([x, y], i) => <path key={i} d={`M${x} ${y}c-2-3-6-2-5 1 0 2 5 4 5 4s5-2 5-4c1-3-3-4-5-1z`} fill="#fff" opacity=".7" className="art-twinkle" style={{ animationDelay: `${i * 0.5}s` }} />)}
    </g>
    <Spark pts={[[50, 22, 4], [16, 40, 2.6], [84, 40, 2.6], [50, 76, 2]]} c="#fff6d0" />
  </>),

  cercle: u => (<>
    <defs>
      {lg(u, 's', [[0, '#e8eefc'], [0.4, '#8a9ac8'], [0.6, '#f4f6ff'], [1, '#4a5a8a']], [0, 0, 1, 1])}
      {lg(u, 'r', [[0, '#7a52ff'], [1, '#3a1a9c']])}
    </defs>
    {bg('amitie', u)}
    <Shadow y={88} rx={22} />
    <g className="art-float">
      <path d="M50 16l28 10v22c0 20-12 32-28 40-16-8-28-20-28-40V26z" fill={F(u, 's')} />
      <path d="M50 22l22 8v18c0 16-10 26-22 32-12-6-22-16-22-32V30z" fill={F(u, 'r')} />
      <circle cx="50" cy="50" r="13" fill="none" stroke="#ffd84a" strokeWidth="2" />
      {Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3; return <circle key={i} cx={50 + Math.sin(a) * 13} cy={50 - Math.cos(a) * 13} r="3" fill="#ffd84a" />; })}
      <path d="M50 44c-2-3-6-2-5 1 0 2 5 5 5 5s5-3 5-5c1-3-3-4-5-1z" fill="#ff5f98" className="art-pulse" />
      <path d="M30 30l4-2" stroke="#fff" strokeOpacity=".8" strokeWidth="2" strokeLinecap="round" />
    </g>
    <Spark pts={[[80, 22, 2.6], [20, 66, 2]]} c="#fff3c4" />
  </>),

  bavard: u => (<>
    <defs>
      {lg(u, 'r', [[0, '#ff6a5a'], [1, '#c01a2a']])}
      {lg(u, 'w', [[0, '#3ea8ff'], [0.5, '#3ee08f'], [1, '#ffd84a']], [0, 0, 0, 1])}
    </defs>
    {bg('amitie', u)}
    <g className="art-mid"><path d="M8 78q40-8 84 0" stroke="#5a2a10" strokeWidth="4" strokeLinecap="round" fill="none" /></g>
    <g className="art-float">
      <path d="M46 70c-4 10-6 18-4 24M52 70c0 10 2 16 6 22" stroke={F(u, 'w')} strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M52 76c-14 0-20-10-20-24s8-24 20-24 18 8 18 20c0 16-6 28-18 28z" fill={F(u, 'r')} />
      <path d="M38 50c-4 10 0 22 10 24-6-6-8-16-4-24z" fill={F(u, 'w')} />
      <circle cx="58" cy="40" r="5" fill="#fff" /><circle cx="59" cy="40" r="2.4" fill="#1a0a00" /><circle cx="60" cy="39" r=".8" fill="#fff" />
      <path d="M64 44c8 0 10 6 6 10-2-4-4-4-6-4z" fill="#2a2a3a" /><path d="M64 44c6 0 8 3 7 6" stroke="#fff" strokeOpacity=".4" strokeWidth=".8" fill="none" />
      <path d="M48 76l-2 3M54 76l1 3" stroke="#3a3a4a" strokeWidth="2" strokeLinecap="round" />
      <g className="art-bubble"><rect x="68" y="14" width="24" height="14" rx="7" fill="#fff" /><path d="M72 28l-3 5 7-5z" fill="#fff" /><circle cx="74" cy="21" r="1.6" fill="#ff3d8b" /><circle cx="80" cy="21" r="1.6" fill="#ff3d8b" /><circle cx="86" cy="21" r="1.6" fill="#ff3d8b" /></g>
    </g>
    <Spark pts={[[20, 24, 2.4], [26, 56, 1.8]]} c="#fff3c4" />
  </>),

  /* ---------------- Cœur à cœur (a soft pink night) ---------------- */
  rose: u => (<>
    <defs>
      {rg(u, 'p', [[0, '#ff9ab8'], [0.5, '#e0184a'], [1, '#6a0020']], '45%', '40%', '70%')}
      {lg(u, 'st', [[0, '#3ee08f'], [1, '#0d6b3a']])}
    </defs>
    {bg('coeur', u)}
    <Glow u={u} id="h" x={50} y={36} r={30} c="#ffc2d8" o={0.6} />
    <g className="art-float">
      <path d="M50 52c0 14-2 26 2 38" stroke={F(u, 'st')} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M51 66c-10-6-18-2-20 4 8 2 14 0 20-4zM52 76c8-6 16-4 18 2-8 2-12 0-18-2z" fill={F(u, 'st')} />
      <path d="M50 54c-14 0-20-8-20-18 0-6 4-12 8-14 2 4 6 6 12 6s10-2 12-6c4 2 8 8 8 14 0 10-6 18-20 18z" fill={F(u, 'p')} />
      <path d="M38 22c4-6 8-8 12-8s8 2 12 8c-4 4-8 6-12 6s-8-2-12-6z" fill="#ff5f8a" />
      <path d="M44 30c2 4 4 6 6 6s5-2 7-6M40 38c4 6 8 8 10 8s7-2 10-8" stroke="#6a0020" strokeOpacity=".5" strokeWidth="1" fill="none" />
      <path d="M36 34c0-6 2-10 6-12" stroke="#fff" strokeOpacity=".5" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <circle cx="60" cy="46" r="1.6" fill="#fff" opacity=".85" className="art-twinkle" />
    </g>
    <Spark pts={[[76, 24, 2.6], [22, 56, 2]]} c="#ffe0ec" />
  </>),

  cadenas: u => (<>
    <defs>
      {lg(u, 'b', [[0, '#ffd0e0'], [0.35, '#ff3d8b'], [0.6, '#ff9ac0'], [1, '#8a0a40']], [0, 0, 1, 1])}
      {lg(u, 'sh', [[0, '#f4f6ff'], [0.5, '#a8b0c8'], [1, '#5a627a']], [0, 0, 1, 0])}
    </defs>
    {bg('coeur', u)}
    <g className="art-mid">{[16, 30, 70, 84].map((x, i) => <path key={i} d={`M${x} 92V60`} stroke="#3a1a3a" strokeWidth="1.4" />)}<path d="M10 62h80" stroke="#3a1a3a" strokeWidth="2" /></g>
    <g className="art-float">
      <path d="M36 44V32c0-9 6-14 14-14s14 5 14 14v12" stroke={F(u, 'sh')} strokeWidth="5" fill="none" />
      <path d="M50 88C30 74 22 64 22 52c0-8 6-12 12-12 7 0 12 4 16 9 4-5 9-9 16-9 6 0 12 4 12 12 0 12-8 22-28 36z" fill={F(u, 'b')} />
      <circle cx="50" cy="58" r="4" fill="#4a0420" /><path d="M48.5 60h3l1 8h-5z" fill="#4a0420" />
      <path d="M28 50c0-4 3-6 6-6" stroke="#fff" strokeOpacity=".7" strokeWidth="2" strokeLinecap="round" fill="none" />
      <text x="50" y="78" textAnchor="middle" fontSize="5" fontWeight="700" fill="#fff" fontFamily="Oswald, sans-serif" opacity=".9">D + L</text>
    </g>
    <Spark pts={[[78, 22, 2.6], [22, 28, 2]]} c="#ffe0ec" />
  </>),

  alliance: u => (<>
    <defs>
      {lg(u, 'gold', [[0, '#fff3c0'], [0.35, '#e5a823'], [0.6, '#fff0b0'], [1, '#9a5d00']], [0, 0, 1, 1])}
      {lg(u, 'gem', [[0, '#e6fbff'], [0.5, '#8fd8ff'], [1, '#6a6bff']], [0, 0, 1, 1])}
      {rg(u, 'cush', [[0, '#c0306a'], [1, '#5a0a30']], '50%', '30%', '70%')}
    </defs>
    {bg('coeur', u)}
    <g className="art-mid"><ellipse cx="50" cy="86" rx="34" ry="10" fill={F(u, 'cush')} /></g>
    <Glow u={u} id="h" x={50} y={40} r={34} c="#ffe0ec" o={0.6} />
    <g className="art-float">
      <ellipse cx="50" cy="64" rx="22" ry="18" fill="none" stroke={F(u, 'gold')} strokeWidth="6.5" />
      <ellipse cx="50" cy="64" rx="22" ry="18" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeDasharray="30 120" className="art-run" />
      <path d="M41 46h18l-4 6H45z" fill={F(u, 'gold')} />
      <g className="art-gem">
        <path d="M50 20l13 10-13 17-13-17z" fill={F(u, 'gem')} />
        <path d="M50 20l13 10H37z" fill="#fff" opacity=".7" />
        <path d="M37 30h26L50 47z" fill="#5a7bff" opacity=".35" />
        <path d="M50 20v27M43 30l7 17 7-17" stroke="#fff" strokeOpacity=".7" strokeWidth=".7" fill="none" />
      </g>
    </g>
    <Spark pts={[[66, 20, 4], [30, 30, 2.4], [80, 58, 2]]} />
  </>),

  phare: u => (<>
    <defs>
      {lg(u, 't', [[0, '#ffffff'], [0.5, '#e8e8f0'], [1, '#a8a8c0']], [0, 0, 1, 0])}
      {lg(u, 'beam', [[0, '#fff6c8', 0.75], [1, '#fff6c8', 0]], [0, 0, 1, 0])}
      {lg(u, 'beamL', [[0, '#fff6c8', 0], [1, '#fff6c8', 0.75]], [0, 0, 1, 0])}
      {lg(u, 'sea', [[0, '#3a1a6a'], [1, '#12082e']])}
    </defs>
    {bg('coeur', u)}
    <g className="art-beam"><path d="M50 30L110 14v34z" fill={F(u, 'beam')} /><path d="M50 30L-10 14v34z" fill={F(u, 'beamL')} /></g>
    <g className="art-mid"><path d="M-5 82h110v30H-5z" fill={F(u, 'sea')} /><path d="M-5 84q10-2 20 0t20 0 20 0 20 0 20 0 20 0" stroke="#ff9ab8" strokeOpacity=".5" strokeWidth=".8" fill="none" className="art-cloud" />
      <path d="M30 86l8-10h24l8 10z" fill="#2a0e2e" /></g>
    <g className="art-float">
      <path d="M42 78l3-40h10l3 40z" fill={F(u, 't')} />
      <path d="M43.5 66h13M44.5 54h11" stroke="#e0183a" strokeWidth="4" />
      <rect x="43" y="28" width="14" height="10" rx="1" fill="#2a1a3a" />
      <rect x="45" y="30" width="10" height="7" fill="#fff6c8" className="art-core" />
      <path d="M41 28l9-8 9 8z" fill="#e0183a" /><circle cx="50" cy="18" r="1.6" fill="#ffd84a" />
      <path d="M40 38h20" stroke="#2a1a3a" strokeWidth="2" />
    </g>
    <Stars pts={[[80, 60, 0.7], [20, 64, 0.7]]} />
    <Spark pts={[[50, 8, 3], [86, 40, 2]]} c="#fff6c8" />
  </>),

  bougie: u => (<>
    <defs>
      {lg(u, 'w', [[0, '#fff4e8'], [0.6, '#f0d8c0'], [1, '#c8a888']], [0, 0, 1, 0])}
      {rg(u, 'fl', [[0, '#fff'], [0.4, '#fff3a0'], [1, '#ffb02e']])}
      {rg(u, 'hal', [[0, '#ffd88a', 0.75], [1, '#ff8a5a', 0]])}
    </defs>
    {bg('coeur', u)}
    <circle className="art-glow" cx="50" cy="34" r="32" fill={F(u, 'hal')} />
    <Shadow y={88} rx={22} />
    <g className="art-float">
      <ellipse cx="50" cy="84" rx="20" ry="4" fill="#c8a03a" /><path d="M30 84v-3h40v3" fill="#e5b84a" />
      <path d="M38 44h24v38H38z" fill={F(u, 'w')} />
      <ellipse cx="50" cy="44" rx="12" ry="3" fill="#fff8f0" />
      <path d="M58 44c2 6 2 10 0 14" stroke="#fff4e8" strokeWidth="3" strokeLinecap="round" />
      <path d="M50 44v-5" stroke="#3a2a1a" strokeWidth="1.2" />
      <path className="art-flame" d="M50 22c-5 6-6 10-4 14 1 2 3 3 4 3s3-1 4-3c2-4 1-8-4-14z" fill={F(u, 'fl')} />
      <path d="M41 48v30" stroke="#fff" strokeOpacity=".6" strokeWidth="1.6" strokeLinecap="round" />
    </g>
    <Spark pts={[[76, 24, 2.4], [22, 30, 2]]} c="#fff3c4" />
  </>),

  violon: u => (<>
    <defs>
      {lg(u, 'w', [[0, '#e8904a'], [0.5, '#b0501a'], [1, '#5a1e08']], [0, 0, 1, 1])}
    </defs>
    {bg('coeur', u)}
    <g className="art-float">
      <g transform="rotate(25 50 52)">
        <path d="M50 30c-10 0-14 6-12 12 1 3 4 4 4 8s-6 6-6 14c0 10 6 16 14 16s14-6 14-16c0-8-6-10-6-14s3-5 4-8c2-6-2-12-12-12z" fill={F(u, 'w')} />
        <path d="M46 50c-1 3-1 6 0 8M54 50c1 3 1 6 0 8" stroke="#1a0800" strokeWidth="1.2" fill="none" />
        <path d="M48 14h4v24h-4z" fill="#2a1408" /><path d="M47 10c0-3 6-3 6 0v5h-6z" fill="#5a2a10" />
        <path d="M49 20v50M51 20v50" stroke="#ffe9c0" strokeWidth=".5" />
        <path d="M45 68h10" stroke="#2a1408" strokeWidth="2.4" />
        <path d="M42 36c2-3 5-4 8-4" stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </g>
      <path d="M22 78L80 26" stroke="#e8d8b8" strokeWidth="1.6" strokeLinecap="round" /><path d="M20 80l4-2" stroke="#5a2a10" strokeWidth="3" strokeLinecap="round" />
      {[[20, 30, 0], [80, 70, 0.8], [74, 40, 1.4]].map(([x, y, d], i) => <text key={i} className="art-note" style={{ animationDelay: `${d}s` }} x={x} y={y} fontSize="9" fill="#ffe0ec">{i % 2 ? '♫' : '♪'}</text>)}
    </g>
    <Spark pts={[[30, 16, 2], [86, 54, 2]]} c="#ffe0ec" />
  </>),

  pensee: u => (<>
    <defs>{lg(u, 'c', [[0, '#ffffff'], [1, '#ffd6e6']])}</defs>
    {bg('coeur', u)}
    <g className="art-float">
      <path d="M26 56c-8 0-12-8-6-14-2-10 10-16 18-10 4-8 18-8 22 0 8-4 18 2 16 12 8 4 4 14-4 14-2 6-12 8-18 4-6 6-18 4-20-2-4 2-8 0-8-4z" fill={F(u, 'c')} />
      <circle cx="30" cy="72" r="4" fill="#fff" /><circle cx="22" cy="82" r="2.6" fill="#fff" />
      <g className="art-pulse"><path d="M50 52c-4-7-14-5-12 2 1 5 12 11 12 11s11-6 12-11c2-7-8-9-12-2z" fill="#ff3d6a" /><path d="M43 50c1-2 3-3 5-2" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" fill="none" /></g>
    </g>
    <Spark pts={[[80, 26, 2.6], [76, 74, 2]]} c="#ffe0ec" />
  </>),

  polaroid: u => (<>
    <defs>
      {lg(u, 'ph', [[0, '#ffb3d1'], [0.5, '#a46bff'], [1, '#3a1a6a']])}
      {lg(u, 'cam', [[0, '#5a5a7a'], [1, '#22223a']])}
    </defs>
    {bg('coeur', u)}
    <g className="art-float">
      <g transform="rotate(-8 40 52)"><rect x="18" y="24" width="40" height="48" rx="1.5" fill="#fff" />
        <rect x="21" y="27" width="34" height="32" fill={F(u, 'ph')} />
        <circle cx="46" cy="36" r="4" fill="#ffe9a0" /><path d="M21 59l10-12 8 8 6-6 10 10z" fill="#2a0e3a" opacity=".8" />
        <path d="M28 66c2-2 4 0 6-1s4-2 6 0" stroke="#7a6a9a" strokeWidth="1" fill="none" /></g>
      <g transform="rotate(10 64 62)"><rect x="48" y="50" width="34" height="26" rx="4" fill={F(u, 'cam')} />
        <circle cx="65" cy="63" r="8" fill="#12122a" /><circle cx="65" cy="63" r="5" fill="#3a5ac0" /><circle cx="63" cy="61" r="1.6" fill="#fff" />
        <rect x="52" y="54" width="6" height="4" rx="1" fill="#ffd84a" className="art-flash" /><rect x="74" y="54" width="4" height="3" fill="#ff3d6a" /></g>
    </g>
    <Spark pts={[[80, 24, 3], [20, 80, 2]]} c="#ffe0ec" />
  </>),
};
