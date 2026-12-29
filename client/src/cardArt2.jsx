/* The card scenes, series by series (original vector drawings). Layers: art-bg (far), art-mid, art-float (the subject). */
import { F, lg, rg, Spark, Stars, Shadow, Glow, BG } from './cardArtKit.jsx';

const bg = (s, u) => <g className="art-bg">{BG[s](u)}</g>;

export const ART2 = {
  /* ---------------- Premiers pas (dawn meadow) ---------------- */
  plume: u => (<>
    <defs>
      {lg(u, 'v', [[0, '#fff7e0'], [0.5, '#ffb3d1'], [1, '#a46bff']], [0, 0, 1, 1])}
      {lg(u, 'ink', [[0, '#3a2a7a'], [1, '#120a3a']])}
    </defs>
    {bg('debuts', u)}
    <g className="art-mid"><path d="M20 84c10-3 20-3 30 0" stroke="#fff" strokeOpacity=".5" strokeWidth="1" fill="none" /></g>
    <Shadow y={86} rx={16} />
    <g className="art-float">
      <path d="M30 80C42 64 54 40 76 16c-2 20-14 42-30 56-6 5-12 8-16 8z" fill={F(u, 'v')} />
      <path d="M30 80C46 60 60 38 76 16" stroke="#fff" strokeWidth="1.2" fill="none" />
      {[[40, 66, 32, 58], [46, 58, 38, 48], [52, 50, 46, 38], [58, 42, 54, 30], [64, 34, 62, 24], [50, 62, 58, 64], [56, 54, 64, 54], [62, 46, 70, 44]].map(([a, b, c, d], i) => <path key={i} d={`M${a} ${b}L${c} ${d}`} stroke="#fff" strokeOpacity=".55" strokeWidth=".7" />)}
      <path d="M30 80l-6 8" stroke={F(u, 'ink')} strokeWidth="2.6" strokeLinecap="round" />
      <path className="art-run" d="M22 90c6-2 10 2 16 0s10-2 14 0" stroke="#3a2a7a" strokeWidth="1.2" fill="none" strokeDasharray="4 40" />
    </g>
    <Spark pts={[[70, 30, 2.6], [24, 50, 2], [82, 60, 1.8]]} />
  </>),

  lanterne: u => (<>
    <defs>
      {lg(u, 'body', [[0, '#ffdf6a'], [0.5, '#ff6a3a'], [1, '#b01e2a']], [0, 0, 1, 0])}
      {rg(u, 'light', [[0, '#fff6c8'], [0.6, '#ffb84a', 0.6], [1, '#ff6a3a', 0]])}
    </defs>
    {bg('debuts', u)}
    <g className="art-mid"><path d="M50 4v12" stroke="#3a2412" strokeWidth="1.2" /></g>
    <circle className="art-glow" cx="50" cy="52" r="34" fill={F(u, 'light')} />
    <g className="art-float">
      <path d="M40 22h20v5H40z" fill="#3a2412" /><path d="M42 18h16v4H42z" fill="#5a3a1a" />
      <path d="M50 27c-18 0-24 12-24 25s6 25 24 25 24-12 24-25-6-25-24-25z" fill={F(u, 'body')} />
      <path d="M38 30c-4 8-4 36 0 44M50 27v50M62 30c4 8 4 36 0 44" stroke="#7a1218" strokeOpacity=".5" strokeWidth="1" fill="none" />
      <path d="M50 27c-18 0-24 12-24 25s6 25 24 25" fill="#fff" opacity=".12" />
      <ellipse className="art-candle" cx="50" cy="52" rx="8" ry="12" fill="#fff6c8" opacity=".55" />
      <path d="M40 77h20v4H40z" fill="#3a2412" />
      <path d="M46 81l-2 8M50 81v9M54 81l2 8" stroke="#ffcf4a" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M44 48c-2-4 0-8 4-10" stroke="#fff" strokeOpacity=".5" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </g>
    <Spark pts={[[22, 34, 2.2], [80, 40, 2.4], [76, 78, 1.8]]} c="#fff3c4" />
  </>),

  boussole: u => (<>
    <defs>
      {lg(u, 'case', [[0, '#fff0b0'], [0.35, '#e0a020'], [0.6, '#fff4c8'], [1, '#8a5200']], [0, 0, 1, 1])}
      {rg(u, 'face', [[0, '#ffffff'], [0.8, '#f3ead6'], [1, '#d8c8a0']], '40%', '35%', '70%')}
    </defs>
    {bg('debuts', u)}
    <Shadow y={86} rx={24} />
    <g className="art-float">
      <circle cx="50" cy="52" r="30" fill={F(u, 'case')} />
      <circle cx="50" cy="52" r="24" fill={F(u, 'face')} />
      <circle cx="50" cy="20" r="5" fill="none" stroke={F(u, 'case')} strokeWidth="3" />
      {Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, r1 = i % 3 ? 21 : 19; return <path key={i} d={`M${50 + Math.sin(a) * r1} ${52 - Math.cos(a) * r1}L${50 + Math.sin(a) * 23} ${52 - Math.cos(a) * 23}`} stroke="#6a4a20" strokeWidth={i % 3 ? 0.6 : 1.2} />; })}
      <text x="50" y="38" textAnchor="middle" fontSize="6" fontWeight="700" fill="#b01e2a" fontFamily="Oswald, sans-serif">N</text>
      <g className="art-needle"><path d="M50 52l-4-1 4-18 4 18z" fill="#e0283a" /><path d="M50 52l4 1-4 18-4-18z" fill="#2a3a7a" /></g>
      <circle cx="50" cy="52" r="2.4" fill="#e0a020" />
      <path d="M32 40c4-8 10-12 18-12" stroke="#fff" strokeOpacity=".7" strokeWidth="2" strokeLinecap="round" fill="none" />
    </g>
    <Spark pts={[[78, 26, 2.6], [22, 70, 2]]} />
  </>),

  micro: u => (<>
    <defs>
      {lg(u, 'gold', [[0, '#fff3c0'], [0.35, '#e5a823'], [0.6, '#fff0b0'], [1, '#8a5200']], [0, 0, 1, 0])}
      {rg(u, 'mesh', [[0, '#fff8d8'], [0.6, '#d9a73a'], [1, '#7a4a00']], '35%', '30%', '75%')}
      {rg(u, 'spot', [[0, '#fff', 0.55], [1, '#fff', 0]])}
    </defs>
    {bg('debuts', u)}
    <path d="M30 -5L70 -5L62 90L38 90z" fill={F(u, 'spot')} opacity=".7" className="art-glow" />
    <Shadow y={90} rx={14} />
    <g className="art-float">
      <circle cx="50" cy="32" r="15" fill={F(u, 'mesh')} />
      <path d="M36 30h28M38 24h24M38 38h24M44 18v28M50 17v30M56 18v28" stroke="#7a4a00" strokeOpacity=".35" strokeWidth=".6" />
      <path d="M35 34h30v4H35z" fill={F(u, 'gold')} />
      <path d="M44 38h12l-2 22h-8z" fill={F(u, 'gold')} />
      <path d="M38 34c0 14 6 20 12 20s12-6 12-20" stroke={F(u, 'gold')} strokeWidth="2.2" fill="none" />
      <path d="M50 60v18M40 84h20" stroke={F(u, 'gold')} strokeWidth="3" strokeLinecap="round" />
      <path d="M42 24c2-4 5-6 8-6" stroke="#fff" strokeOpacity=".8" strokeWidth="2" strokeLinecap="round" fill="none" />
      {[0, 1, 2].map(i => <path key={i} className="art-wave" style={{ animationDelay: `${i * 0.4}s` }} d={`M${70 + i * 5} ${24 - i * 2}q${4 + i} ${8} 0 ${16 + i * 4}`} stroke="#fff" strokeWidth="1.4" fill="none" strokeLinecap="round" />)}
    </g>
    <Spark pts={[[22, 30, 2.4], [80, 70, 2]]} c="#fff3c4" />
  </>),

  cle: u => (<>
    <defs>
      {lg(u, 'gold', [[0, '#fff6cc'], [0.3, '#e8b030'], [0.55, '#fff2b8'], [1, '#8a5200']], [0, 0, 1, 1])}
      {rg(u, 'gem', [[0, '#e6fbff'], [0.6, '#3ee08f'], [1, '#0d6b3a']], '35%', '35%', '70%')}
    </defs>
    {bg('debuts', u)}
    <Shadow y={86} rx={22} />
    <g className="art-float">
      <g transform="rotate(-35 50 50)">
        <circle cx="50" cy="24" r="13" fill="none" stroke={F(u, 'gold')} strokeWidth="6" />
        <path d="M44 18c2-3 5-4 8-3" stroke="#fff" strokeOpacity=".8" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <circle cx="50" cy="24" r="5" fill={F(u, 'gem')} className="art-gem" />
        <path d="M47 37h6v44h-6z" fill={F(u, 'gold')} />
        <path d="M53 62h8v5h-8zM53 72h11v6h-11z" fill={F(u, 'gold')} />
        <path d="M48 40v38" stroke="#fff" strokeOpacity=".55" strokeWidth="1" />
      </g>
    </g>
    <Spark pts={[[74, 24, 3], [26, 64, 2.2], [80, 74, 1.8]]} />
  </>),

  roue: u => (<>
    <defs>
      {lg(u, 't', [[0, '#ff6aa8'], [0.5, '#ff3d8b'], [1, '#a01458']], [0, 0, 1, 1])}
      {lg(u, 'g', [[0, '#fff3c0'], [1, '#e5a823']])}
    </defs>
    {bg('debuts', u)}
    <Shadow y={86} rx={24} />
    <g className="art-float">
      <g transform="rotate(-12 50 52)">
        <path d="M18 36h64v10a6 6 0 0 0 0 12v10H18V58a6 6 0 0 0 0-12z" fill={F(u, 't')} />
        <path d="M18 36h64v4H18z" fill="#fff" opacity=".25" />
        <path d="M62 38v28" stroke="#fff" strokeOpacity=".7" strokeWidth="1" strokeDasharray="2 2" />
        <text x="40" y="50" textAnchor="middle" fontSize="7" fontWeight="700" fill="#fff" fontFamily="Oswald, sans-serif" letterSpacing=".5">ADMIT</text>
        <text x="40" y="60" textAnchor="middle" fontSize="8" fontWeight="700" fill={F(u, 'g')} fontFamily="Oswald, sans-serif">BALISOU</text>
        <path d="M72 46l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" fill={F(u, 'g')} className="art-gem" />
        <rect className="art-sweep" x="-30" y="30" width="10" height="46" fill="#fff" opacity=".3" transform="skewX(-18)" />
      </g>
    </g>
    <Spark pts={[[22, 26, 2.4], [80, 24, 2.8], [76, 78, 1.8]]} />
  </>),

  epingle: u => (<>
    <defs>
      {rg(u, 'head', [[0, '#ffd0dc'], [0.4, '#ff3d6a'], [1, '#8a0a2a']], '35%', '30%', '75%')}
      {lg(u, 'pin', [[0, '#ffffff'], [0.5, '#a8b0c8'], [1, '#5a627a']], [0, 0, 1, 0])}
      {lg(u, 'paper', [[0, '#fffdf4'], [1, '#efe4c8']])}
    </defs>
    {bg('debuts', u)}
    <g className="art-mid">
      <g transform="rotate(-6 50 64)"><rect x="24" y="44" width="52" height="40" rx="2" fill={F(u, 'paper')} />
        <path d="M30 54h36M30 60h30M30 66h34M30 72h24" stroke="#b8a888" strokeWidth="1" strokeLinecap="round" />
        <path d="M58 70c4-4 10 0 6 4l-3 3-3-3c-4-4 0-8 0-4z" fill="#ff3d8b" opacity=".75" /></g>
    </g>
    <g className="art-float">
      <path d="M52 30L46 58" stroke={F(u, 'pin')} strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="54" cy="28" rx="10" ry="9" fill={F(u, 'head')} />
      <path d="M48 24c2-3 5-4 8-3" stroke="#fff" strokeOpacity=".8" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <ellipse cx="54" cy="36" rx="8" ry="2" fill="#8a0a2a" opacity=".5" />
    </g>
    <Spark pts={[[74, 22, 2.8], [22, 32, 2]]} />
  </>),

  /* ---------------- Explorateur (sky, mountains and sea) ---------------- */
  sac: u => (<>
    <defs>
      {lg(u, 'b', [[0, '#ff9a4a'], [0.6, '#e0582a'], [1, '#8a2a10']], [0, 0, 1, 1])}
      {lg(u, 'p', [[0, '#ffb870'], [1, '#c04a1a']])}
    </defs>
    {bg('explorateur', u)}
    <Shadow y={90} rx={22} />
    <g className="art-float">
      <path d="M38 22c0-8 24-8 24 0" stroke="#5a2a10" strokeWidth="3" fill="none" />
      <path d="M30 32c0-8 6-12 20-12s20 4 20 12v46c0 6-4 8-10 8H40c-6 0-10-2-10-8z" fill={F(u, 'b')} />
      <path d="M30 40c6-4 34-4 40 0v8c-6 3-34 3-40 0z" fill="#8a2a10" opacity=".35" />
      <rect x="36" y="54" width="28" height="22" rx="4" fill={F(u, 'p')} />
      <path d="M36 62h28" stroke="#8a2a10" strokeOpacity=".5" strokeWidth="1" />
      <rect x="47" y="58" width="6" height="7" rx="1.5" fill="#ffd84a" />
      <path d="M68 46c8 0 10 20 2 24" stroke="#ffd84a" strokeWidth="2.4" fill="none" />
      <circle cx="26" cy="50" r="5" fill="#3ee08f" /><path d="M26 45v-6" stroke="#2a6a3a" strokeWidth="1.4" />
      <path d="M34 30c2-4 6-6 10-6" stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round" fill="none" />
    </g>
    <Spark pts={[[78, 26, 2.4], [20, 72, 1.8]]} />
  </>),

  jumelles: u => (<>
    <defs>
      {lg(u, 'body', [[0, '#5a6a9a'], [0.5, '#2a3460'], [1, '#141a36']], [0, 0, 1, 1])}
      {rg(u, 'lens', [[0, '#e6fbff'], [0.4, '#6ad0ff'], [0.8, '#2a5ac0'], [1, '#141a36']], '40%', '35%', '70%')}
      {lg(u, 'brass', [[0, '#fff0b0'], [1, '#c48a1a']])}
    </defs>
    {bg('explorateur', u)}
    <Shadow y={88} rx={26} />
    <g className="art-float">
      <path d="M22 44h22v30a11 11 0 0 1-22 0zM56 44h22v30a11 11 0 0 1-22 0z" fill={F(u, 'body')} />
      <path d="M26 34h14v12H26zM60 34h14v12H60z" fill={F(u, 'body')} />
      <rect x="40" y="46" width="20" height="10" rx="3" fill={F(u, 'brass')} />
      <circle cx="50" cy="51" r="3" fill="#8a5a10" />
      <path d="M22 50h22M56 50h22" stroke={F(u, 'brass')} strokeWidth="2" />
      <circle cx="33" cy="74" r="9" fill={F(u, 'lens')} /><circle cx="67" cy="74" r="9" fill={F(u, 'lens')} />
      <circle cx="30" cy="71" r="2.4" fill="#fff" opacity=".9" /><circle cx="64" cy="71" r="2.4" fill="#fff" opacity=".9" />
      <path className="art-glint" d="M28 78l8-8M62 78l8-8" stroke="#fff" strokeWidth="1" opacity=".6" />
    </g>
    <Spark pts={[[80, 20, 2.6], [18, 26, 2], [86, 64, 1.6]]} />
  </>),

  couronne: u => (<>
    <defs>
      {lg(u, 'gold', [[0, '#fff6c8'], [0.3, '#f0b020'], [0.55, '#fff2b0'], [0.8, '#c47a00'], [1, '#ffe08a']], [0, 0, 1, 1])}
      {rg(u, 'ruby', [[0, '#ffd0dc'], [0.5, '#e0183a'], [1, '#6a0018']], '35%', '35%', '70%')}
      {rg(u, 'sap', [[0, '#d8f0ff'], [0.5, '#2a7ae0'], [1, '#0a2a6a']], '35%', '35%', '70%')}
      {rg(u, 'em', [[0, '#d8ffe8'], [0.5, '#19c37a'], [1, '#0a5a30']], '35%', '35%', '70%')}
    </defs>
    {bg('explorateur', u)}
    <Glow u={u} id="halo" x={50} y={50} r={40} c="#fff3c4" o={0.85} />
    <path d="M14 96l18-40h36l18 40z" fill="#3a2a7a" opacity=".55" />
    <Shadow y={84} rx={28} />
    <g className="art-float">
      <path d="M20 70L16 30l18 16 16-24 16 24 18-16-4 40z" fill={F(u, 'gold')} />
      <path d="M20 70h60v10H20z" fill={F(u, 'gold')} />
      <path d="M20 70h60" stroke="#8a5200" strokeOpacity=".5" strokeWidth="1" />
      {[[16, 30], [50, 22], [84, 30]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill={F(u, 'gold')} />)}
      <circle cx="50" cy="56" r="6" fill={F(u, 'ruby')} className="art-gem" />
      <circle cx="32" cy="60" r="4" fill={F(u, 'sap')} /><circle cx="68" cy="60" r="4" fill={F(u, 'em')} />
      {[28, 40, 50, 60, 72].map((x, i) => <circle key={i} cx={x} cy="75" r="1.8" fill="#fff" opacity=".85" />)}
      <path d="M24 64L22 38" stroke="#fff" strokeOpacity=".6" strokeWidth="1.6" strokeLinecap="round" />
      <rect className="art-sweep" x="-30" y="20" width="10" height="64" fill="#fff" opacity=".35" transform="skewX(-18)" />
    </g>
    <Spark pts={[[50, 12, 4], [84, 50, 3], [14, 54, 2.6], [70, 18, 2]]} c="#fff6c8" />
  </>),

  parchemin: u => (<>
    <defs>
      {lg(u, 'pap', [[0, '#fff6dc'], [0.6, '#f0d9a0'], [1, '#c9a060']], [0, 0, 1, 0])}
      {lg(u, 'roll', [[0, '#e0bc78'], [0.5, '#fff0c8'], [1, '#a87a3a']])}
    </defs>
    {bg('explorateur', u)}
    <Shadow y={88} rx={26} />
    <g className="art-float">
      <path d="M24 26h52v52H24z" fill={F(u, 'pap')} />
      <path d="M32 66c6-10 10 2 16-8s8-14 14-6 6 4 8 0" stroke="#8a5a2a" strokeWidth="1.2" fill="none" strokeDasharray="2 2" className="art-run" />
      <path d="M66 50l4 4m0-4l-4 4" stroke="#e0283a" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M30 34h22M30 40h16" stroke="#8a5a2a" strokeOpacity=".7" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M58 36l4-4 4 4-4 4z" fill="#3a5ac0" opacity=".7" />
      <rect x="20" y="20" width="60" height="8" rx="4" fill={F(u, 'roll')} />
      <rect x="20" y="76" width="60" height="8" rx="4" fill={F(u, 'roll')} />
      <circle cx="20" cy="24" r="4" fill="#a87a3a" /><circle cx="80" cy="24" r="4" fill="#a87a3a" /><circle cx="20" cy="80" r="4" fill="#a87a3a" /><circle cx="80" cy="80" r="4" fill="#a87a3a" />
      <path d="M48 80l-3 12 5-3 5 3-3-12z" fill="#e0283a" />
    </g>
    <Spark pts={[[82, 46, 2.4], [16, 52, 2]]} />
  </>),

  tresor: u => (<>
    <defs>
      {lg(u, 'wood', [[0, '#b46a2a'], [1, '#5a2a0a']])}
      {lg(u, 'band', [[0, '#fff0b0'], [0.5, '#d9a020'], [1, '#8a5200']], [0, 0, 1, 0])}
      {rg(u, 'shine', [[0, '#fff6c8'], [0.5, '#ffcf4a', 0.6], [1, '#ffcf4a', 0]])}
    </defs>
    {bg('explorateur', u)}
    <circle className="art-glow" cx="50" cy="48" r="30" fill={F(u, 'shine')} />
    <Shadow y={88} rx={28} />
    <g className="art-float">
      <path d="M22 54h56v26c0 3-2 5-5 5H27c-3 0-5-2-5-5z" fill={F(u, 'wood')} />
      <path className="art-lid" d="M22 54c0-16 12-24 28-24s28 8 28 24z" fill={F(u, 'wood')} />
      <path d="M22 54h56v5H22z" fill={F(u, 'band')} />
      <path d="M34 34v51M66 34v51" stroke={F(u, 'band')} strokeWidth="4" />
      <rect x="45" y="56" width="10" height="12" rx="2" fill={F(u, 'band')} /><circle cx="50" cy="61" r="1.8" fill="#3a1a00" />
      {[[40, 52, '#ffd84a'], [50, 50, '#3ee08f'], [58, 52, '#ff5f98'], [46, 46, '#ffe9a0']].map(([x, y, c], i) => <circle key={i} cx={x} cy={y} r="3" fill={c} className="art-gem" style={{ animationDelay: `${i * 0.4}s` }} />)}
      <path d="M28 46c2-6 8-10 14-12" stroke="#fff" strokeOpacity=".35" strokeWidth="2" strokeLinecap="round" fill="none" />
    </g>
    <Spark pts={[[50, 26, 3.4], [30, 36, 2.2], [72, 34, 2.6]]} c="#fff6c8" />
  </>),

  arc: u => (<>
    <defs>{rg(u, 'sun', [[0, '#fff8d0'], [0.6, '#ffd84a'], [1, '#ffb02e']])}</defs>
    {bg('explorateur', u)}
    <g className="art-float">
      {['#ff3d6a', '#ff8a3d', '#ffd84a', '#3ee08f', '#2ea8ff', '#7a52ff'].map((c, i) => <path key={i} d={`M${12 + i * 4.5} 82a${38 - i * 4.5} ${38 - i * 4.5} 0 0 1 ${76 - i * 9} 0`} stroke={c} strokeWidth="4.6" fill="none" />)}
      <path d="M12 82a38 38 0 0 1 76 0" stroke="#fff" strokeOpacity=".35" strokeWidth="1" fill="none" />
      <g className="art-cloud"><path d="M2 84c0-6 7-9 11-5 3-7 14-6 15 1 5-1 9 3 8 7H4c-1 0-2-1-2-3z" fill="#fff" /></g>
      <g className="art-cloud slow"><path d="M64 84c0-6 7-9 11-5 3-7 14-6 15 1 5-1 9 3 8 7H66c-1 0-2-1-2-3z" fill="#fff" /></g>
      <circle cx="50" cy="30" r="6" fill={F(u, 'sun')} className="art-pulse" />
    </g>
    <Spark pts={[[50, 14, 3], [24, 30, 2.4], [78, 30, 2.4]]} />
  </>),

  drapeau: u => (<>
    <defs>
      {lg(u, 'f', [[0, '#ff6a8a'], [0.5, '#e0183a'], [1, '#8a0a24']], [0, 0, 1, 0])}
      {lg(u, 'rock', [[0, '#8a9ac8'], [1, '#3a4a7a']])}
    </defs>
    {bg('explorateur', u)}
    <g className="art-mid"><path d="M16 96l22-36 12 10 10-14 26 40z" fill={F(u, 'rock')} /><path d="M38 60l6 6-4 2 2 6z" fill="#fff" opacity=".85" /></g>
    <g className="art-float">
      <path d="M52 58V14" stroke="#e8e8f0" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="52" cy="13" r="2.4" fill="#ffd84a" />
      <path className="art-wavy" d="M53 16c10-4 18 4 30 0v20c-12 4-20-4-30 0z" fill={F(u, 'f')} />
      <path d="M62 22c3-2 7 0 4 3l-3 3-3-3c-2-2 0-5 2-3z" fill="#fff" />
    </g>
    <Spark pts={[[22, 24, 2.6], [86, 50, 2.2]]} />
  </>),
};
