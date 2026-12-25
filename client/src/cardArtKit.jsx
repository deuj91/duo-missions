/* Drawing kit for the card scenes: gradients, skies by series, small helpers. All ids go through u() (unique per card). */
export const F = (u, id) => `url(#${u(id)})`;
export const lg = (u, id, stops, [x1, y1, x2, y2] = [0, 0, 0, 1]) => (
  <linearGradient id={u(id)} x1={x1} y1={y1} x2={x2} y2={y2}>{stops.map(([o, c, a = 1], i) => <stop key={i} offset={o} stopColor={c} stopOpacity={a} />)}</linearGradient>
);
export const rg = (u, id, stops, cx = '50%', cy = '50%', r = '50%') => (
  <radialGradient id={u(id)} cx={cx} cy={cy} r={r}>{stops.map(([o, c, a = 1], i) => <stop key={i} offset={o} stopColor={c} stopOpacity={a} />)}</radialGradient>
);
export const Spark = ({ pts, c = '#fff' }) => pts.map(([x, y, s], i) => (
  <path key={i} className="art-spark" style={{ animationDelay: `${(i * 0.37) % 2}s` }} fill={c}
    d={`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`} />
));
export const Stars = ({ pts, c = '#fff' }) => pts.map(([x, y, r = 0.8], i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${(i * 0.41) % 2.6}s` }} cx={x} cy={y} r={r} fill={c} />);
export const Shadow = ({ x = 50, y = 88, rx = 22, ry = 3.5, o = 0.35 }) => <ellipse className="art-shadow" cx={x} cy={y} rx={rx} ry={ry} fill="#000" opacity={o} />;
export const Glow = ({ u, id = 'glow', x = 50, y = 50, r = 34, c = '#fff', o = 0.7 }) => (<>
  <defs>{rg(u, id, [[0, c, o], [1, c, 0]])}</defs>
  <circle className="art-glow" cx={x} cy={y} r={r} fill={F(u, id)} />
</>);
const sky = (u, stops) => (<><defs>{lg(u, 'sky', stops.map((c, i) => [i / (stops.length - 1), c]))}</defs><rect x="-10" y="-10" width="120" height="120" fill={F(u, 'sky')} /></>);
const bokeh = (pts, c) => pts.map(([x, y, r], i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.5}s` }} cx={x} cy={y} r={r} fill={c} opacity=".18" />);

/** The backgrounds: one mood per series (the drawings sit in front). */
export const BG = {
  // dawn over a meadow
  debuts: u => (<>
    {sky(u, ['#1d5a7a', '#5fc4b8', '#c8f0c8', '#ffe2a8'])}
    <Glow u={u} id="bgsun" x={78} y={70} r={30} c="#fff3c4" o={0.85} />
    <path d="M-5 80c20-10 40-12 60-6s35 2 50-4v40H-5z" fill="#3a9a6a" opacity=".75" />
    <path d="M-5 88c25-8 45-6 65 0s30 2 45-2v24H-5z" fill="#1f6b48" />
    {bokeh([[14, 20, 5], [86, 30, 4]], '#fff')}
  </>),
  // high sky over mountains and sea
  explorateur: u => (<>
    {sky(u, ['#0c2a66', '#2f74d0', '#8fd0ff', '#d8f2ff'])}
    <Stars pts={[[10, 8], [24, 14, 0.6], [80, 6], [92, 18, 0.6]]} />
    <path d="M-5 78l16-16 10 8 18-20 14 14 10-8 22 22v30H-5z" fill="#3d63b8" opacity=".8" />
    <path d="M38 52l9-10 9 10-5-1-4 3-3-2z" fill="#fff" opacity=".85" />
    <path d="M-5 86h110v24H-5z" fill="#1b3f8a" />
    <path d="M-5 86q12-2 24 0t24 0 24 0 24 0 24 0" stroke="#8fd0ff" strokeOpacity=".5" strokeWidth=".8" fill="none" />
  </>),
  // golden hour over the town
  amitie: u => (<>
    {sky(u, ['#3a1240', '#a8344a', '#f2783a', '#ffc76a'])}
    <Glow u={u} id="bgsun" x={50} y={76} r={34} c="#ffe0a0" o={0.8} />
    <path d="M-5 82h12v-12h6v-6h8v10h7v-16h9v14h6v-8h10v12h8v-18h8v14h7v-6h9v14h14v30H-5z" fill="#2a0e2e" opacity=".85" />
    {[[14, 74], [27, 68], [46, 70], [70, 72], [84, 76]].map(([x, y], i) => <rect key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.3}s` }} x={x} y={y} width="1.6" height="1.6" fill="#ffd27a" />)}
  </>),
  // a soft pink night
  coeur: u => (<>
    {sky(u, ['#1e0624', '#5a1250', '#b32f74', '#ff8fae'])}
    <Stars pts={[[12, 10], [30, 18, 0.6], [70, 8], [88, 20], [56, 14, 0.6]]} />
    {bokeh([[18, 70, 7], [84, 62, 6], [64, 84, 5], [10, 40, 4]], '#ffc2d8')}
  </>),
  // the night of the party (default for the season cards)
  saisons: u => (<>
    {sky(u, ['#0c1a36', '#1d3a6a', '#3a5a9a', '#7a8fd0'])}
    <Stars pts={[[10, 10], [24, 22, 0.6], [44, 8], [76, 12], [90, 26, 0.6], [62, 24, 0.5]]} />
  </>),
  // the mystic night
  secrets: u => (<>
    {sky(u, ['#07041e', '#1c0e52', '#3a1f8f', '#6a3fd0'])}
    <Stars pts={[[8, 8], [20, 24, 0.6], [36, 10], [64, 6], [80, 18], [92, 34, 0.6], [12, 46, 0.5], [88, 52, 0.5]]} />
    {bokeh([[20, 76, 6], [80, 80, 7]], '#b79cff')}
  </>),
};
