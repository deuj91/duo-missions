/* The futuristic series: each drawing is built from the card's id (always the same drawing for the same card),
   in the light of its word (Azur, Néon…). The rarer the card, the richer the scene (halos, rings, gold).
   Layers as in the other scenes: art-bg (far), art-mid, art-float (the subject), sparks. */
import { F, lg, rg, Spark, Stars } from './cardArtKit.jsx';
import { seeded, futurOf, ADJ_COLOR } from '../../shared/futur.js';

const RAR = { commune: 0, rare: 1, epique: 2, legendaire: 3 };
const f1 = n => Math.round(n * 10) / 10;
// mix two #rrggbb colours (t from 0 to 1)
function mix(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
const sky = (u, stops, id = 'sky') => (<><defs>{lg(u, id, stops.map((c, i) => [i / (stops.length - 1), c]))}</defs><rect x="-10" y="-10" width="120" height="120" fill={F(u, id)} /></>);
const starsOf = (R, n, ymax = 60) => Array.from({ length: n }, () => [f1(R() * 100), f1(R() * ymax), f1(0.3 + R() * 0.7)]);
const sparksOf = (R, n) => Array.from({ length: n }, () => [f1(10 + R() * 80), f1(8 + R() * 70), f1(1.4 + R() * 1.6)]);
// a regular polygon (or a star when inner is given)
const poly = (cx, cy, r, n, rot = -90, inner = 0) => {
  const pts = [], k = inner ? n * 2 : n;
  for (let i = 0; i < k; i++) { const rr = inner && i % 2 ? inner : r, a = (rot + (360 / k) * i) * Math.PI / 180; pts.push(`${f1(cx + Math.cos(a) * rr)},${f1(cy + Math.sin(a) * rr)}`); }
  return pts.join(' ');
};
// the legendary touch: a slow golden ring of light behind the subject
const Crown = ({ u, x = 50, y = 50, r = 34, c = '#ffd75e' }) => (<>
  <defs>{rg(u, 'crown', [[0.6, c, 0], [0.86, c, 0.55], [1, c, 0]])}</defs>
  <circle className="art-glow" cx={x} cy={y} r={r} fill={F(u, 'crown')} />
  <g transform={`translate(${x} ${y})`}><g className="art-spin slow"><circle r={r - 3} fill="none" stroke={c} strokeOpacity=".7" strokeWidth=".5" strokeDasharray="1 3" /></g></g>
</>);

/* ---------------- Néo-Ville: a city of neons in the rain ---------------- */
function neon(u, c, R, rar, noun) {
  const towers = [];
  let x = -6;
  while (x < 104) { const w = 7 + R() * 9, h = 24 + R() * 40; towers.push([x, w, h, R()]); x += w + R() * 2; }
  const front = [];
  x = -6;
  while (x < 104) { const w = 10 + R() * 12, h = 14 + R() * 26; front.push([x, w, h, R()]); x += w + 1 + R() * 3; }
  const sign = ['heart', 'ring', 'tri', 'bars', 'diamond', 'eye'][noun % 6];
  const S = {
    heart: 'M50 62c-12-8-18-15-18-23 0-6 5-10 10-10 4 0 7 2 8 5 1-3 4-5 8-5 5 0 10 4 10 10 0 8-6 15-18 23z',
    ring: 'M50 30a15 15 0 1 1 0 30a15 15 0 1 1 0-30z M50 37a8 8 0 1 0 0 16a8 8 0 1 0 0-16z',
    tri: 'M50 28l17 30H33z M50 38l-8 14h16z',
    bars: 'M36 30h28M36 40h28M42 50h16M46 60h8',
    diamond: 'M50 26l16 18-16 18-16-18z M50 34l-9 10 9 10 9-10z',
    eye: 'M32 45q18-18 36 0q-18 18-36 0z M50 39a6 6 0 1 1 0 12a6 6 0 1 1 0-12z',
  }[sign];
  const dark = mix(c, '#05010f', 0.88);
  return (<>
    <g className="art-bg">
      {sky(u, [mix(c, '#000', 0.92), mix(c, '#1a0636', 0.7), mix(c, '#3a0a4a', 0.45)])}
      <Stars pts={starsOf(R, 6, 30)} />
      {towers.map(([tx, w, h, k], i) => <rect key={i} x={f1(tx)} y={f1(86 - h)} width={f1(w)} height={f1(h)} fill={mix(dark, c, 0.08 + k * 0.08)} />)}
    </g>
    <g className="art-mid">
      {front.map(([tx, w, h, k], i) => (<g key={i}>
        <rect x={f1(tx)} y={f1(88 - h)} width={f1(w)} height={f1(h + 2)} fill={mix(dark, '#000', 0.3)} />
        {Array.from({ length: Math.floor(h / 5) * 2 }, (_, j) => (k + j * 0.37) % 1 > 0.55 && <rect key={j} className={j % 5 === 0 ? 'art-twinkle' : undefined} style={{ animationDelay: `${(j * 0.3) % 3}s` }} x={f1(tx + 2 + (j % 2) * (w / 2 - 1))} y={f1(90 - h + Math.floor(j / 2) * 5)} width="1.6" height="2" fill={j % 3 ? c : '#ffe7a8'} opacity=".8" />)}
        {k > 0.7 && <rect x={f1(tx + 1)} y={f1(88 - h - 2)} width={f1(w - 2)} height="1" fill={c} />}
      </g>))}
      <rect x="-5" y="88" width="110" height="14" fill={mix(dark, '#000', 0.5)} />
      <path d="M-5 92h110M-5 96h110" stroke={c} strokeOpacity=".25" strokeWidth=".4" />
    </g>
    {Array.from({ length: 16 }, (_, i) => <path key={i} className="art-rain" style={{ animationDelay: `${(i * 0.13) % 1.2}s` }} d={`M${f1(R() * 100)} ${f1(R() * 50)}l-1.5 7`} stroke="#cfe6ff" strokeOpacity=".35" strokeWidth=".4" />)}
    {rar >= 3 && <Crown u={u} y={46} r={30} c={c} />}
    <g className="art-float">
      <path d={S} fill={sign === 'bars' ? 'none' : mix(c, '#000', 0.7)} fillRule="evenodd" stroke={c} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity=".25" />
      <path className="art-flicker" d={S} fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d={S} fill="none" stroke="#fff" strokeWidth=".6" strokeLinecap="round" strokeLinejoin="round" opacity=".9" />
      <path d="M50 18v8" stroke={mix(c, '#fff', 0.3)} strokeWidth=".6" opacity=".6" />
      <path d={S} fill="none" stroke={c} strokeWidth="1.2" opacity=".18" transform="translate(0 64) scale(1 -.35) translate(0 -70)" />
    </g>
    {rar >= 1 && <Spark pts={sparksOf(R, 1 + rar)} c={mix(c, '#fff', 0.6)} />}
  </>);
}

/* ---------------- Mécas: robot companions ---------------- */
function mecas(u, c, R, rar, noun) {
  const head = noun % 4, eyes = Math.floor(R() * 3), ant = R() > 0.4, ears = R() > 0.5, metal = ['#dfe6f5', '#c9b07a', '#8a93a8', '#f2f4f8'][Math.floor(R() * 4)];
  const H = [
    'M30 34q0-12 20-12t20 12v22q0 10-20 10t-20-10z',
    'M50 20l20 10v26l-20 12-20-12V30z',
    'M28 44q0-24 22-24t22 24v10q0 12-22 12T28 54z',
    'M32 22h36l6 10v26l-8 8H34l-8-8V32z',
  ][head];
  return (<>
    <defs>
      {lg(u, 'met', [[0, '#fff'], [0.3, metal], [1, mix(metal, '#141828', 0.7)]], [0, 0, 1, 1])}
      {rg(u, 'eye', [[0, '#fff'], [0.4, c], [1, c, 0]])}
    </defs>
    <g className="art-bg">
      {sky(u, [mix(c, '#04060e', 0.9), mix(c, '#0a1424', 0.75), mix(c, '#000', 0.85)])}
      <g stroke={c} strokeOpacity=".18" strokeWidth=".4" fill="none">
        {Array.from({ length: 9 }, (_, i) => { const y = 8 + i * 11, x = R() * 40; return <path key={i} d={`M-5 ${y}h${f1(10 + x)}l5 5h${f1(30 + R() * 30)}`} />; })}
      </g>
      {Array.from({ length: 6 }, (_, i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.4}s` }} cx={f1(R() * 100)} cy={f1(R() * 90)} r=".8" fill={c} />)}
    </g>
    <g className="art-mid">
      <ellipse cx="50" cy="92" rx="34" ry="5" fill={c} opacity=".12" />
      <path d="M20 100v-16q0-10 14-12h32q14 2 14 12v16z" fill={F(u, 'met')} />
      <path d="M38 72h24v8H38z" fill="#1a2030" />
      <path d="M30 86h40" stroke={c} strokeWidth="1" opacity=".8" />
      <circle className="art-pulse" cx="50" cy="90" r="3" fill={c} />
    </g>
    {rar >= 3 && <Crown u={u} y={44} r={32} c={c} />}
    <g className="art-float">
      {ant && <><path d="M50 22V10" stroke={metal} strokeWidth="1.2" /><circle className="art-pulse" cx="50" cy="9" r="2.2" fill={c} /></>}
      {ears && <><rect x="22" y="38" width="6" height="14" rx="2" fill={F(u, 'met')} /><rect x="72" y="38" width="6" height="14" rx="2" fill={F(u, 'met')} /></>}
      <path d={H} fill={F(u, 'met')} stroke="#0c1020" strokeOpacity=".4" strokeWidth=".6" />
      <path d="M34 28q8-5 16-5" stroke="#fff" strokeOpacity=".6" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      {eyes === 0 && <><rect x="33" y="38" width="34" height="9" rx="4.5" fill="#0a0e1a" /><rect className="art-scanx" x="35" y="40" width="12" height="5" rx="2.5" fill={c} /></>}
      {eyes === 1 && <><rect x="32" y="36" width="36" height="13" rx="3" fill="#0a0e1a" /><g className="art-blink"><circle cx="41" cy="42.5" r="5" fill={F(u, 'eye')} /><circle cx="59" cy="42.5" r="5" fill={F(u, 'eye')} /><circle cx="41" cy="42.5" r="1.6" fill="#fff" /><circle cx="59" cy="42.5" r="1.6" fill="#fff" /></g></>}
      {eyes === 2 && <><circle cx="50" cy="42" r="9" fill="#0a0e1a" /><circle className="art-pulse" cx="50" cy="42" r="6.5" fill={F(u, 'eye')} /><circle cx="50" cy="42" r="2" fill="#fff" /></>}
      <path d="M42 56h16" stroke="#0a0e1a" strokeWidth="2" strokeLinecap="round" />
      {[0, 1, 2].map(i => <rect key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.3}s` }} x={44 + i * 4.4} y="55" width="2.6" height="2" fill={c} />)}
      {rar >= 2 && <path d="M30 60l-4 4M70 60l4 4" stroke={c} strokeWidth="1" />}
    </g>
    {rar >= 1 && <Spark pts={sparksOf(R, rar + 1)} c={mix(c, '#fff', 0.5)} />}
  </>);
}

/* ---------------- Cosmos: planets, moons and nebulae ---------------- */
function cosmos(u, c, R, rar) {
  const r = 18 + R() * 8, ringed = R() > 0.45, tilt = f1(-30 + R() * 60), c2 = mix(c, ['#ff6a3d', '#3dd5ff', '#ffe14a', '#c03dff'][Math.floor(R() * 4)], 0.5);
  const moons = Array.from({ length: Math.floor(R() * 3) }, () => [f1(15 + R() * 70), f1(12 + R() * 30), f1(2 + R() * 3)]);
  return (<>
    <defs>
      {rg(u, 'pl', [[0, mix(c, '#fff', 0.5)], [0.55, c], [1, mix(c, '#000', 0.75)]], '35%', '30%', '75%')}
      {rg(u, 'neb', [[0, c2, 0.55], [1, c2, 0]])}
      {rg(u, 'neb2', [[0, c, 0.4], [1, c, 0]])}
      {lg(u, 'ring', [[0, c2, 0], [0.5, mix(c2, '#fff', 0.4)], [1, c2, 0]], [0, 0, 1, 0])}
      <clipPath id={u('clip')}><circle cx="50" cy="52" r={f1(r)} /></clipPath>
    </defs>
    <g className="art-bg">
      {sky(u, ['#02020c', mix(c, '#050418', 0.85), '#03020a'])}
      <ellipse cx={f1(20 + R() * 60)} cy={f1(20 + R() * 60)} rx="44" ry="26" fill={F(u, 'neb')} transform={`rotate(${tilt} 50 50)`} />
      <ellipse cx={f1(20 + R() * 60)} cy={f1(20 + R() * 60)} rx="30" ry="20" fill={F(u, 'neb2')} />
      <Stars pts={starsOf(R, 22, 100)} />
    </g>
    <g className="art-mid">{moons.map(([x, y, mr], i) => <g key={i}><circle cx={x} cy={y} r={mr} fill={mix(c2, '#ccc', 0.5)} /><circle cx={x + mr * 0.3} cy={y + mr * 0.2} r={mr} fill="#000" opacity=".35" /></g>)}</g>
    {rar >= 3 && <Crown u={u} y={52} r={r + 14} c={c2} />}
    <g className="art-float">
      <g transform={`rotate(${tilt} 50 52)`}>
        {ringed && <path d={`M${50 - r * 1.8} 52a${r * 1.8} ${r * 0.42} 0 0 1 ${r * 3.6} 0`} fill="none" stroke={F(u, 'ring')} strokeWidth="2.6" />}
      </g>
      <circle cx="50" cy="52" r={f1(r)} fill={F(u, 'pl')} />
      <g clipPath={`url(#${u('clip')})`} opacity=".35">
        {Array.from({ length: 5 }, (_, i) => <path key={i} d={`M20 ${f1(40 + i * 6 + R() * 3)}q30 ${f1(-3 + R() * 6)} 60 0`} stroke={i % 2 ? '#fff' : mix(c, '#000', 0.5)} strokeWidth={f1(1 + R() * 2.5)} fill="none" />)}
      </g>
      <circle cx="50" cy="52" r={f1(r)} fill="none" stroke={mix(c, '#fff', 0.6)} strokeOpacity=".5" strokeWidth=".6" />
      <g transform={`rotate(${tilt} 50 52)`}>
        {ringed && <path d={`M${50 + r * 1.8} 52a${r * 1.8} ${r * 0.42} 0 0 1 ${-r * 3.6} 0`} fill="none" stroke={F(u, 'ring')} strokeWidth="2.6" />}
      </g>
    </g>
    {rar >= 1 && <Spark pts={sparksOf(R, rar + 1)} />}
  </>);
}

/* ---------------- Cristaux: a cluster of gems ---------------- */
function cristaux(u, c, R, rar) {
  const n = 3 + Math.floor(R() * 3) + rar;
  const shards = Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : i / (n - 1), main = i === Math.floor(n / 2);
    return { x: f1(30 + t * 40 + (R() - 0.5) * 6), w: f1(main ? 9 : 4 + R() * 4), h: f1(main ? 54 : 22 + R() * 26), a: f1((t - 0.5) * 50 + (R() - 0.5) * 10) };
  }).sort((a, b) => a.h - b.h);
  return (<>
    <defs>
      {lg(u, 'cr', [[0, '#fff'], [0.35, mix(c, '#fff', 0.3)], [1, mix(c, '#000', 0.55)]], [0, 0, 1, 1])}
      {lg(u, 'cr2', [[0, mix(c, '#000', 0.2)], [1, mix(c, '#000', 0.7)]], [0, 0, 1, 1])}
      {rg(u, 'cg', [[0, c, 0.7], [1, c, 0]])}
    </defs>
    <g className="art-bg">
      {sky(u, ['#05030f', mix(c, '#0b0620', 0.8), '#020107'])}
      {Array.from({ length: 7 }, (_, i) => <polygon key={i} points={poly(f1(R() * 100), f1(R() * 80), f1(2 + R() * 4), 6, R() * 60)} fill="none" stroke={c} strokeOpacity=".2" strokeWidth=".4" />)}
      <Stars pts={starsOf(R, 10, 70)} c={mix(c, '#fff', 0.6)} />
    </g>
    <g className="art-mid">
      <circle className="art-glow" cx="50" cy="64" r="34" fill={F(u, 'cg')} />
      <path d="M14 90q36-12 72 0v14H14z" fill="#0c0818" />
      <path d="M22 88q28-8 56 0" stroke={c} strokeOpacity=".4" strokeWidth=".6" fill="none" />
    </g>
    {rar >= 3 && <Crown u={u} y={52} r={34} c={c} />}
    <g className="art-float">
      {shards.map((s, i) => (
        <g key={i} transform={`rotate(${s.a} 50 86)`}>
          <path d={`M${s.x - s.w / 2} 86V${86 - s.h + s.w}L${s.x} ${86 - s.h}V86z`} fill={F(u, 'cr')} />
          <path d={`M${s.x + s.w / 2} 86V${86 - s.h + s.w}L${s.x} ${86 - s.h}V86z`} fill={F(u, 'cr2')} />
          <path d={`M${s.x - s.w / 2 + 1} 84V${86 - s.h + s.w + 2}`} stroke="#fff" strokeOpacity=".6" strokeWidth=".6" />
        </g>
      ))}
      <g transform="skewX(-20)"><rect className="art-sweep" x="20" y="20" width="6" height="80" fill="#fff" opacity=".22" /></g>
    </g>
    <Spark pts={sparksOf(R, 2 + rar)} />
  </>);
}

/* ---------------- Synthwave: the retro sunset ---------------- */
function synth(u, c, R, rar) {
  const sunY = f1(40 + R() * 10), palms = R() > 0.4, mount = R() > 0.3;
  const c2 = mix(c, '#ff2ea6', 0.5);
  return (<>
    <defs>
      {lg(u, 'sun', [[0, '#ffe96a'], [0.5, mix('#ff8a3d', c, 0.3)], [1, c2]])}
      {lg(u, 'gr', [[0, mix(c2, '#000', 0.6)], [1, '#05010c']])}
      <clipPath id={u('sc')}><circle cx="50" cy={sunY} r="22" /></clipPath>
    </defs>
    <g className="art-bg">
      {sky(u, ['#0a0420', mix(c2, '#160630', 0.6), mix(c, '#ff6a9a', 0.35)])}
      <Stars pts={starsOf(R, 12, 34)} />
    </g>
    {rar >= 3 && <Crown u={u} y={sunY} r={30} c="#ffe96a" />}
    <g className="art-float">
      <g clipPath={`url(#${u('sc')})`}>
        <rect x="26" y={sunY - 22} width="48" height="44" fill={F(u, 'sun')} />
        {Array.from({ length: 6 }, (_, i) => <rect key={i} x="26" y={f1(sunY + 2 + i * 3.4)} width="48" height={f1(0.6 + i * 0.4)} fill="#14062a" />)}
      </g>
    </g>
    <g className="art-mid">
      {mount && <path d={`M-5 62l${f1(14 + R() * 8)}-${f1(10 + R() * 8)} 12 8 16-${f1(14 + R() * 6)} 14 12 10-6 18 10 30 ${f1(R() * 2)}v10H-5z`} fill="#12062a" stroke={c} strokeWidth=".7" strokeOpacity=".9" />}
      <rect x="-5" y="62" width="110" height="45" fill={F(u, 'gr')} />
      <path d="M-5 62h110" stroke={mix(c, '#fff', 0.3)} strokeWidth=".8" />
      <g stroke={c} strokeWidth=".5" opacity=".85">
        {Array.from({ length: 13 }, (_, i) => <path key={i} d={`M50 62L${f1(-70 + i * 20)} 104`} />)}
      </g>
      <g className="art-gridmove" stroke={c} strokeWidth=".5" opacity=".85">
        {[0, 1, 2, 3, 4, 5, 6].map(i => <path key={i} d={`M-5 ${f1(62 + Math.pow(i / 6, 1.8) * 42)}h110`} />)}
      </g>
      {palms && [[14, 1], [86, -1]].map(([x, s], i) => (
        <g key={i} fill="#0a0216">
          <path d={`M${x} 66q${2 * s} -14 ${-1 * s} -26`} stroke="#0a0216" strokeWidth="1.8" fill="none" />
          {[-60, -20, 20, 60, 100].map((a, k) => <path key={k} d={`M${x - s} 40q${f1(Math.cos(a * Math.PI / 180) * 8)} ${f1(-4 + Math.sin(a * Math.PI / 180) * 4)} ${f1(Math.cos(a * Math.PI / 180) * 12)} ${f1(4 + Math.sin(a * Math.PI / 180) * 6)}`} stroke="#0a0216" strokeWidth="1.6" fill="none" />)}
        </g>
      ))}
    </g>
    {rar >= 1 && <Spark pts={sparksOf(R, rar + 1).map(([x, y, s]) => [x, Math.min(y, 40), s])} />}
  </>);
}

/* ---------------- Totems holo: animal spirits in hologram ---------------- */
// low-poly heads, one per animal (outline + inner lines)
const HEADS = [
  /* renard */ ['M28 30l8 14 14 6 14-6 8-14-4 22-10 12-8 10-8-10-10-12z', 'M40 52l10 6 10-6M50 58v12'],
  /* loup */ ['M30 26l10 16 10-2 10 2 10-16 0 24-8 12-12 14-12-14-8-12z', 'M42 52h16M50 52v20M44 46l-4-4M56 46l4-4'],
  /* hibou */ ['M30 32l6-10 14 8 14-8 6 10 2 20-10 18H38L28 52z', 'M42 44a5 5 0 1 0 .1 0M58 44a5 5 0 1 0 .1 0M50 50l-3 6h6z'],
  /* cerf */ ['M38 38q-12-6-14-20M30 26l-6 2M34 32l-10-2M62 38q12-6 14-20M70 26l6 2M66 32l10-2M38 38l12-4 12 4-2 16-10 18-10-18z', 'M44 50l6 4 6-4M50 54v14'],
  /* tigre */ ['M30 34l4-10 8 6h16l8-6 4 10 2 16-8 14-14 8-14-8-8-14z', 'M36 44l6 2M64 44l-6 2M50 36v10M44 58h12M38 52l-6 2M62 52l6 2'],
  /* corbeau */ ['M32 40q4-16 20-16 12 0 16 12l12 8-12 4q-2 14-16 18-14-4-20-26z', 'M58 38a3 3 0 1 0 .1 0M64 44l16 0'],
  /* lynx */ ['M30 32l2-14 6 12h24l6-12 2 14 2 18-8 14-14 8-14-8-8-14z', 'M32 18v-4M68 18v-4M42 50l8 4 8-4M50 54v10'],
  /* taureau */ ['M30 34q-10-2-12-12 8 4 14 6M70 34q10-2 12-12-8 4-14 6M32 32h36l2 18-8 18H38l-8-18z', 'M42 58h16M44 62a2 2 0 1 0 .1 0M56 62a2 2 0 1 0 .1 0'],
  /* panthère */ ['M32 30l4-6 6 6h16l6-6 4 6 2 20-8 14-12 8-12-8-8-14z', 'M42 46l4 2M58 46l-4 2M46 58h8l-4 4z'],
  /* chouette */ ['M28 30h44l-2 24-10 16H40L30 54z', 'M41 42a6 6 0 1 0 .1 0M59 42a6 6 0 1 0 .1 0M50 50l-3 6h6z'],
  /* louve */ ['M32 26l8 16h20l8-16 2 26-8 12-12 12-12-12-8-12z', 'M42 50l8 4 8-4M50 54v16'],
  /* dragon */ ['M26 22l12 14M74 22L62 36M34 36h32l6 14-6 10-16 12-16-12-6-10z', 'M40 46l6 2M60 46l-6 2M44 62h12M30 54l-8 4M70 54l8 4'],
];
function holo(u, c, R, rar, noun) {
  const [out, inner] = HEADS[noun % HEADS.length];
  return (<>
    <defs>
      {lg(u, 'beam', [[0, c, 0.55], [1, c, 0]], [0, 1, 0, 0])}
      {rg(u, 'pad', [[0, mix(c, '#fff', 0.4)], [1, c, 0]])}
    </defs>
    <g className="art-bg">
      {sky(u, ['#020812', mix(c, '#04101e', 0.82), '#01040a'])}
      <g stroke={c} strokeOpacity=".12" strokeWidth=".3">{Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${i * 10} 0v100M0 ${i * 10}h100`} />)}</g>
      <Stars pts={starsOf(R, 8, 60)} c={c} />
    </g>
    <g className="art-mid">
      <path d="M26 92L38 80h24l12 12z" fill="#0b1626" stroke={c} strokeOpacity=".6" strokeWidth=".5" />
      <ellipse cx="50" cy="80" rx="12" ry="2.6" fill={F(u, 'pad')} />
      <path d="M38 80L18 16h64L62 80z" fill={F(u, 'beam')} opacity=".55" />
    </g>
    {rar >= 3 && <Crown u={u} y={46} r={32} c={c} />}
    <g className="art-float">
      <g className="art-holo">
        <path d={out} fill={c} fillOpacity=".14" stroke={c} strokeWidth="1.1" strokeLinejoin="round" />
        <path d={inner} fill="none" stroke={mix(c, '#fff', 0.5)} strokeWidth=".8" strokeLinecap="round" />
        <path d={out} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".3" />
      </g>
      <rect className="art-scany" x="18" y="16" width="64" height="2" fill={mix(c, '#fff', 0.5)} opacity=".45" />
      {Array.from({ length: 4 + rar * 2 }, (_, i) => <circle key={i} className="art-bubbleUp" style={{ animationDelay: `${(i * 0.37) % 2}s` }} cx={f1(36 + R() * 28)} cy={f1(60 + R() * 16)} r=".6" fill={c} />)}
    </g>
    {rar >= 1 && <Spark pts={sparksOf(R, rar + 1)} c={mix(c, '#fff', 0.6)} />}
  </>);
}

/* ---------------- Vaisseaux: the fleet ---------------- */
function vaisseaux(u, c, R, rar, noun) {
  const wing = noun % 4, len = 18 + R() * 8, metal = ['#e8edf7', '#cfd6e6', '#2a3044', '#f0e6d0'][Math.floor(R() * 4)];
  const W = [
    `M50 ${50 - len}L72 62H28z`, // delta
    `M50 ${50 - len}l6 18 22 12-4 4-18-4-6 10-6-10-18 4-4-4 22-12z`, // swept
    `M50 ${50 - len}l5 14h18l-2 8-16 4-5 10-5-10-16-4-2-8h18z`, // straight
    `M50 ${50 - len}l4 12 14 4 8 14-8-2-14 8-4 6-4-6-14-8-8 2 8-14 14-4z`, // star
  ][wing];
  return (<>
    <defs>
      {lg(u, 'hull', [[0, '#fff'], [0.4, metal], [1, mix(metal, '#000', 0.6)]], [0, 0, 1, 0])}
      {lg(u, 'fl', [[0, '#fff'], [0.3, c], [1, c, 0]])}
      {rg(u, 'plt', [[0, mix(c, '#fff', 0.2)], [1, mix(c, '#000', 0.8)]], '50%', '0%', '100%')}
    </defs>
    <g className="art-bg">
      {sky(u, ['#01020a', mix(c, '#030614', 0.88), '#02030c'])}
      <Stars pts={starsOf(R, 18, 100)} />
      <g className="art-warp" stroke="#fff" strokeOpacity=".35" strokeWidth=".4">
        {Array.from({ length: 10 }, (_, i) => { const x = f1(R() * 100), y = f1(R() * 100); return <path key={i} d={`M${x} ${y}v${f1(6 + R() * 10)}`} />; })}
      </g>
    </g>
    <g className="art-mid"><circle cx={f1(R() > 0.5 ? 92 : 8)} cy="104" r="34" fill={F(u, 'plt')} /></g>
    {rar >= 3 && <Crown u={u} y={46} r={32} c={c} />}
    <g className="art-float">
      <g transform="rotate(-8 50 50)">
        <path className="art-flame" d={`M44 66q6 ${f1(16 + rar * 4)} 12 0z`} fill={F(u, 'fl')} />
        {wing !== 0 && <><path className="art-flame" d="M36 64q3 9 6 0z" fill={F(u, 'fl')} /><path className="art-flame" d="M58 64q3 9 6 0z" fill={F(u, 'fl')} /></>}
        <path d={W} fill={F(u, 'hull')} stroke="#0a0e18" strokeOpacity=".35" strokeWidth=".5" strokeLinejoin="round" />
        <path d={`M50 ${f1(50 - len + 6)}l3 10h-6z`} fill={c} />
        <path d={`M50 ${f1(50 - len)}V66`} stroke="#fff" strokeOpacity=".45" strokeWidth=".6" />
        <path d="M34 60h8M58 60h8" stroke={c} strokeWidth="1.2" />
      </g>
    </g>
    {rar >= 1 && <Spark pts={sparksOf(R, rar + 1)} />}
  </>);
}

/* ---------------- Glitch: the most beautiful bugs of the network ---------------- */
const PIX = [
  ['..XX.XX..', '.XXXXXXX.', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....'], // heart
  ['..XXXXX..', '.X.....X.', 'X..X.X..X', 'X.......X', 'X..XXX..X', '.X.....X.', '..XXXXX..'], // smile
  ['...X.X...', '..XXXXX..', '.XX.X.XX.', 'XXXXXXXXX', 'X.XXXXX.X', 'X.X...X.X', '...X.X...'], // invader
  ['....X....', '...XXX...', '..XXXXX..', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....'], // diamond
  ['XXX...XXX', 'X.X...X.X', 'XXXXXXXXX', '..XXXXX..', '..X.X.X..', '..XXXXX..'], // cat
  ['.XXXXXXX.', 'X.......X', 'X.XX.XX.X', 'X.......X', '.X.XXX.X.', '..X...X..', '...XXX...'], // skull-ish
];
function glitch(u, c, R, rar, noun) {
  const art = PIX[(noun + Math.floor(R() * 2)) % PIX.length], px = 5, w = art[0].length * px, h = art.length * px;
  const ox = f1(50 - w / 2), oy = f1(48 - h / 2);
  const cells = [];
  art.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'X') cells.push([x, y]); }));
  const shape = (fill, dx = 0) => cells.map(([x, y], i) => <rect key={i} x={f1(ox + x * px + dx)} y={f1(oy + y * px)} width={px - 0.4} height={px - 0.4} fill={fill} />);
  return (<>
    <g className="art-bg">
      {sky(u, ['#030306', mix(c, '#06060e', 0.88), '#020204'])}
      {Array.from({ length: 22 }, (_, i) => <rect key={i} x={f1(R() * 100)} y={f1(R() * 100)} width={f1(1 + R() * 3)} height={f1(1 + R() * 3)} fill={[c, '#00ffd5', '#ff2e8a', '#fff'][i % 4]} opacity={f1(0.15 + R() * 0.35)} />)}
      <g opacity=".12">{Array.from({ length: 34 }, (_, i) => <rect key={i} x="-5" y={i * 3} width="110" height="1" fill="#fff" />)}</g>
    </g>
    <g className="art-mid">
      {Array.from({ length: 5 }, (_, i) => <rect key={i} className="art-glitchbar" style={{ animationDelay: `${(i * 0.53) % 2.4}s` }} x={f1(-5 + R() * 20)} y={f1(R() * 96)} width={f1(30 + R() * 70)} height={f1(1 + R() * 3)} fill={[c, '#00ffd5', '#ff2e8a'][i % 3]} opacity=".5" />)}
    </g>
    {rar >= 3 && <Crown u={u} y={48} r={32} c={c} />}
    <g className="art-float">
      <g className="art-rgb1" opacity=".75">{shape('#00ffd5', -1.6)}</g>
      <g className="art-rgb2" opacity=".75">{shape('#ff2e8a', 1.6)}</g>
      <g>{shape(c)}</g>
      <g opacity=".35">{cells.filter((_, i) => i % 3 === 0).map(([x, y], i) => <rect key={i} x={f1(ox + x * px)} y={f1(oy + y * px)} width={px / 2} height={px / 2} fill="#fff" />)}</g>
      <rect className="art-glitchcut" x={ox - 4} y={f1(oy + h * 0.45)} width={w + 8} height="3" fill={c} opacity=".9" />
    </g>
    <text x="50" y="90" textAnchor="middle" fontSize="4.2" fontFamily="ui-monospace, monospace" fill={c} opacity=".7" letterSpacing=".6">{`0x${Math.floor(R() * 0xffff).toString(16).toUpperCase().padStart(4, '0')}`}</text>
  </>);
}

/* ---------------- Bio-lumière: the creatures that glow in the deep ---------------- */
function bio(u, c, R, rar, noun) {
  const kind = [0, 1, 2, 2, 0, 1, 3, 1, 1, 0, 0, 3][noun % 12]; // 0 jellyfish · 1 coral · 2 mushrooms · 3 bubbles
  const c2 = mix(c, '#3dffc8', 0.4);
  return (<>
    <defs>
      {rg(u, 'bell', [[0, mix(c, '#fff', 0.7)], [0.6, c, 0.7], [1, c, 0.1]], '50%', '30%', '70%')}
      {rg(u, 'gl', [[0, c, 0.55], [1, c, 0]])}
    </defs>
    <g className="art-bg">
      {sky(u, [mix(c2, '#000', 0.85), '#020a14', '#01040a'])}
      <path d="M10 -5L26 40M44 -5l4 50M80 -5L66 46" stroke={mix(c2, '#fff', 0.4)} strokeOpacity=".08" strokeWidth="6" />
      {Array.from({ length: 14 }, (_, i) => <circle key={i} className="art-bubbleUp" style={{ animationDelay: `${(i * 0.41) % 3}s` }} cx={f1(R() * 100)} cy={f1(40 + R() * 60)} r={f1(0.4 + R() * 1)} fill={mix(c2, '#fff', 0.5)} opacity=".6" />)}
    </g>
    <g className="art-mid">
      <path d="M-5 92q20-8 40-2t40-4 30 2v20H-5z" fill="#030d16" />
      {Array.from({ length: 6 }, (_, i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.5}s` }} cx={f1(5 + R() * 90)} cy={f1(88 + R() * 8)} r=".9" fill={c2} />)}
    </g>
    <circle className="art-glow" cx="50" cy="50" r="36" fill={F(u, 'gl')} />
    {rar >= 3 && <Crown u={u} y={46} r={32} c={c} />}
    <g className="art-float">
      {kind === 0 && <>
        {Array.from({ length: 7 }, (_, i) => <path key={i} className="art-sway" style={{ animationDelay: `${i * 0.2}s` }} d={`M${36 + i * 4.6} 48q${f1(-3 + R() * 6)} 12 0 20t${f1(-3 + R() * 6)} 18`} stroke={i % 2 ? c : c2} strokeOpacity=".75" strokeWidth=".8" fill="none" />)}
        <path d="M30 48q0-24 20-24t20 24q-5-3-10 0-5-3-10 0-5-3-10 0-5-3-10 0z" fill={F(u, 'bell')} />
        <path d="M36 40q4-10 14-11" stroke="#fff" strokeOpacity=".7" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      </>}
      {kind === 1 && <g stroke={c} strokeWidth="2.6" strokeLinecap="round" fill="none">
        {Array.from({ length: 6 }, (_, i) => { const x = 30 + i * 8, h = 30 + R() * 30; return <path key={i} d={`M${x} 92q${f1(-4 + R() * 8)} ${f1(-h / 2)} ${f1(-6 + R() * 12)} ${f1(-h)}`} stroke={i % 2 ? c : c2} />; })}
        {Array.from({ length: 10 }, (_, i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.3}s` }} cx={f1(28 + R() * 46)} cy={f1(34 + R() * 40)} r="1.6" fill="#fff" stroke="none" />)}
      </g>}
      {kind === 2 && [[38, 18, 30], [58, 24, 22], [48, 12, 40]].map(([x, r, h], i) => (
        <g key={i}><path d={`M${x - 2} 92V${92 - h}h4V92z`} fill={mix(c2, '#fff', 0.6)} opacity=".8" />
          <path d={`M${x - r} ${92 - h}q${r} ${-r * 1.1} ${r * 2} 0z`} fill={F(u, 'bell')} />
          {[0, 1, 2].map(k => <circle key={k} cx={f1(x - r / 2 + k * r / 2)} cy={f1(92 - h - r * 0.3)} r=".9" fill="#fff" opacity=".8" />)}</g>
      ))}
      {kind === 3 && Array.from({ length: 9 }, (_, i) => { const r = 4 + R() * 8; return <g key={i}><circle cx={f1(24 + R() * 52)} cy={f1(22 + R() * 56)} r={f1(r)} fill={F(u, 'bell')} opacity=".7" /></g>; })}
    </g>
    {rar >= 1 && <Spark pts={sparksOf(R, rar + 1)} c={c2} />}
  </>);
}

/* ---------------- Runes quantiques: the circles that link the dimensions ---------------- */
const GLYPHS = ['M0-3v6M-2-1h4', 'M-2-3l4 6M2-3l-4 6', 'M-2 3V-3h4v3h-4', 'M0-3l3 6h-6z', 'M-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M0-3v6', 'M-3-3h6l-6 6h6', 'M-2-3v6M2-3v6M-2 0h4', 'M0-3a3 3 0 0 1 0 6'];
function runes(u, c, R, rar, noun) {
  const n = 5 + (noun % 4), k = 2 + Math.floor(R() * 2), rings = 2 + Math.min(rar, 2);
  const c2 = mix(c, '#ffffff', 0.5);
  return (<>
    <defs>{rg(u, 'core', [[0, '#fff'], [0.3, c], [1, c, 0]])}</defs>
    <g className="art-bg">
      {sky(u, ['#04020c', mix(c, '#080418', 0.85), '#030108'])}
      <Stars pts={starsOf(R, 18, 100)} c={c2} />
    </g>
    {rar >= 3 && <Crown u={u} y={50} r={40} c={c} />}
    <g className="art-float">
      <g transform="translate(50 50)">
        <g className="art-spin">
          <circle r="34" fill="none" stroke={c} strokeOpacity=".7" strokeWidth=".6" />
          <circle r="30" fill="none" stroke={c} strokeOpacity=".4" strokeWidth=".4" strokeDasharray="2 2" />
          {Array.from({ length: 12 }, (_, i) => <path key={i} d={GLYPHS[(i + noun) % GLYPHS.length]} transform={`rotate(${i * 30}) translate(0 -32) scale(.55)`} stroke={c2} strokeWidth="1" fill="none" />)}
        </g>
        <g className="art-spin rev">
          <polygon points={poly(0, 0, 24, n, -90, 0)} fill="none" stroke={c} strokeWidth=".8" />
          <polygon points={poly(0, 0, 24, n * 2, -90, 24 * Math.cos(Math.PI * k / n) / Math.cos(Math.PI * (k - 1) / n) * 0.7)} fill="none" stroke={c2} strokeWidth=".6" />
          {rings > 2 && <circle r="18" fill="none" stroke={c} strokeOpacity=".6" strokeWidth=".5" strokeDasharray="6 3" />}
        </g>
        {rings > 3 && <g className="art-spin slow"><polygon points={poly(0, 0, 40, 4, 45)} fill="none" stroke="#ffd75e" strokeOpacity=".5" strokeWidth=".5" /></g>}
        <circle className="art-pulse" r="11" fill={F(u, 'core')} />
        <path d={GLYPHS[noun % GLYPHS.length]} transform="scale(1.4)" stroke="#fff" strokeWidth="1" fill="none" strokeLinecap="round" />
      </g>
    </g>
    <Spark pts={sparksOf(R, 1 + rar)} c={c2} />
  </>);
}

const DRAW = { neon, mecas, cosmos, cristaux, synth, holo, vaisseaux, glitch, bio, runes };

/** The drawing of a futuristic card (a full scene), or null when the id isn't one. */
export function futurArt(id) {
  const p = futurOf(id);
  if (!p || !DRAW[p.series]) return null;
  return u => DRAW[p.series](u, ADJ_COLOR[p.adj] || '#2ec5ff', seeded(`art:${id}`), RAR[p.r], p.noun);
}
