/* Saga subjects, part 1: dragons, characters, the enchanted forest, the abyss.
   Each drawing is a silhouette rimmed by the key light, with glowing details (eyes, fire, magic). */
import { f1, mix } from './kit.jsx';

// a silhouette path: dark fill (the card's « sil » gradient) and a fine rim of light
export const Sil = ({ c, d, k = 1, o }) => <path d={d} fill={c.sil} stroke={c.rim} strokeWidth={f1(0.6 / k)} strokeOpacity=".75" strokeLinejoin="round" opacity={o} />;
export const Glow = ({ x, y, r, color, o = 0.9, cls = 'art-pulse' }) => (<g className={cls}><circle cx={x} cy={y} r={r * 3} fill={color} opacity={o * 0.18} /><circle cx={x} cy={y} r={r * 1.6} fill={color} opacity={o * 0.35} /><circle cx={x} cy={y} r={r} fill={mix(color, '#ffffff', 0.5)} opacity={o} /></g>);
// place a drawing: x, y (its anchor), scale, mirrored
export const At = ({ x = 50, y = 80, s = 1, flip = false, children, cls }) => <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}><g className={cls}>{children}</g></g>;

/* ================= dragons (drawn facing right, anchor = centre of the body) ================= */
const DRAGON = {
  body: 'M54-22Q50-27 46-27.5L40-34L41.5-27Q36-24 30-18Q24-13 18-12Q6-11-4-10Q-12-8-18-6Q-30-3-40 1Q-50 5-58 3L-64-1L-61 4L-66 8L-59 7.5Q-50 10-40 7Q-28 4-14 3Q-2 3 8 1Q16-2 24-6Q32-11 38-16Q42-19 46-19.5Q51-20 54-22Z',
  horn2: 'M43-27.5L38-30.5L44-28.5Z',
  spines: 'M-36 0.5l1.5-4 2 3.2zM-28-2.4l1.6-4.2 2 3.4zM-20-5l1.6-4.4 2 3.6zM-11-8l1.5-4.4 2 3.8zM-2-9.6l1.4-4.2 2 3.8zM28-17.5l2-3.6 1.2 3.8zM34-21.5l2-3.4 1 3.8z',
  legs: 'M16-3Q18 3 16 8L19.5 9.2L15 10L11.5 9Q13 3 11-2ZM-4-2Q2 4-2 8Q-1 10 2.5 11.2L-3 11.8L-6.5 10.6Q-6 4-10-1Z',
  wingNear: 'M10-12C8-22 4-30 0-34L-10-53Q-13-43-22-47Q-22-38-31-37Q-28-29-35-25Q-24-18-14-8Z',
  wingRibs: 'M0-34L-10-53M0-34L-22-47M0-34L-31-37M0-34L-35-25M10-12L0-34',
  wingFar: 'M16-13C18-23 21-30 24-36L31-51Q33-42 39-44Q38-36 44-34Q41-27 46-24Q36-19 24-12Z',
};
function Dragon({ c, pose = 'fly', dark = false, scale = 1, x = 50, y = 50, flip = false, crown = false }) {
  const eye = dark ? '#c03dff' : c.glowColor;
  const scales = (pts, k = 0.4) => pts.map(([a, b], i) => <path key={i} d={`M${a} ${b}q1.4 1.2 2.8 0`} stroke={c.rim} strokeOpacity=".22" strokeWidth={k} fill="none" />);
  if (pose === 'perch') return (
    <At x={x} y={y} s={scale} flip={flip}>
      <Sil c={c} d="M-4-14Q-10-30-6-46L-14-58Q-16-48-24-52Q-24-42-32-42Q-30-32-36-28Q-22-22-10-8Z" o={0.92} />
      <path d="M-6-46L-14-58M-6-46L-24-52M-6-46L-32-42M-6-46L-36-28M-4-14L-6-46" stroke={c.rim} strokeOpacity=".35" strokeWidth=".45" fill="none" />
      <Sil c={c} d="M-18 20Q-34 24-40 16Q-44 10-38 6Q-40 12-34 14Q-26 16-20 12Z" />
      <Sil c={c} d="M-18 20Q-22 8-16-2Q-10-12-2-16Q4-22 6-32Q8-42 16-46L24-47L29-45L23-43L27-41L19-40.5Q14-38 14-32Q14-24 10-16Q16-8 18 2Q20 12 16 20Z" />
      <Sil c={c} d="M20-46L15-55L22-47ZM17-45L10-50L16-44ZM6-34l-4-1 4-2zM4-26l-4-1 4-2zM0-18l-4-1 4-2z" />
      <Sil c={c} d="M8-4Q10 8 8 18L13 19.5L6 20.5L3.5 19Q5 8 3-2Z" />
      {scales([[6, -10], [8, -4], [10, 2], [12, 8], [4, 4]])}
      <Glow x={21.5} y={-43.5} r={0.9} color={eye} />
      {crown && <path className="art-gem" d="M15-49l2-6 2.4 3.6 2.6-5 2.6 5 2.4-3.6 2 6z" fill="#ffd75e" stroke="#9a5d00" strokeWidth=".3" />}
    </At>
  );
  if (pose === 'head') return (
    <At x={x} y={y} s={scale} flip={flip}>
      <Sil c={c} d="M-46 6L-38 2Q-30-4-20-6Q-12-14-2-18Q6-22 12-22L20-42L23-24L34-38L31-20Q40-14 44-2L48 20L52 50H4Q2 34-8 24Q-18 18-30 16Q-40 14-46 10Z" />
      <Sil c={c} d="M44 0L55-2L46 7ZM47 15L58 14L48 21ZM49 30L60 30L50 36ZM40-12L50-16L43-6Z" />
      <path d="M-46 8Q-30 11-12 13" stroke={c.rim} strokeOpacity=".5" strokeWidth=".6" fill="none" />
      {[-40, -34, -28, -22, -16].map(k => <path key={k} d={`M${k} ${9 + (k + 46) * 0.1}l1 2.4 1-2.2`} fill={mix('#ffffff', c.rim, 0.4)} opacity=".7" />)}
      <path d="M-16-10Q-8-12-1-12" stroke={c.rim} strokeOpacity=".55" strokeWidth=".9" fill="none" />
      {scales([[0, 4], [6, 10], [12, 18], [18, 26], [24, 34], [30, 42], [8, -2], [16, 4], [22, 12], [28, 20], [34, 28], [38, 38]], 0.5)}
      <Glow x={-6} y={-7.5} r={1.7} color={eye} />
      <ellipse cx="-6" cy="-7.5" rx=".45" ry="1.5" fill="#05020a" />
      <circle cx="-41" cy="5" r=".8" fill={mix(eye, '#000', 0.4)} />
      <path className="art-ember" d="M-44 2q-3-3-2-6M-41 1q-2-4 0-7" stroke={mix(eye, '#ffffff', 0.4)} strokeOpacity=".5" strokeWidth=".5" fill="none" />
    </At>
  );
  if (pose === 'baby') return (
    <At x={x} y={y} s={scale} flip={flip}>
      <Sil c={c} d="M-8-6Q-18-16-26-12Q-22-10-22-6Q-18-6-16-2Q-12-4-8-2Z" o={0.9} />
      <Sil c={c} d="M-12 10Q-24 14-28 8Q-26 6-24 8Q-20 10-14 6Z" />
      <Sil c={c} d="M-6-10Q-14-6-14 4Q-14 12-6 14L8 14Q14 10 12 2Q10-6 4-8Z" />
      <path d="M-4-4Q2-2 4 6Q2 12-4 12Q-8 8-6 2Z" fill={c.rim} opacity=".12" />
      <Sil c={c} d="M-6-26Q4-32 12-26Q18-22 18-16Q22-14 22-11Q20-8 14-9Q10-6 4-7Q-6-8-8-16Q-10-22-6-26Z" />
      <Sil c={c} d="M0-29L-2-36L3-30ZM6-30L8-37L9-29Z" />
      <path d="M-2 12l1 2.6M2 12l1 2.6M7 12l1 2.4" stroke={c.rim} strokeOpacity=".6" strokeWidth=".6" />
      <circle cx="8" cy="-18" r="3" fill={c.glowColor} /><circle cx="8.4" cy="-18" r="1.4" fill="#05020a" /><circle cx="9.2" cy="-19.2" r=".7" fill="#ffffff" />
      <circle cx="19.5" cy="-12.5" r=".5" fill="#05020a" />
      <path d="M12-10q3 1.6 6 .6" stroke="#05020a" strokeWidth=".5" fill="none" />
    </At>
  );
  if (pose === 'egg') return (
    <At x={x} y={y} s={scale}>
      <circle className="art-glow" cx="0" cy="-12" r="24" fill={c.glowColor} opacity=".2" />
      <Sil c={c} d="M-26 6C-20 0-10-2 0-2S20 0 26 6L22 10H-22ZM-20 2l-4-6 6 4zM16 1l5-6-1 7z" />
      <path d="M0-31C10-31 15-17 15-8C15 2 8 6.5 0 6.5S-15 2-15-8C-15-17-10-31 0-31Z" fill={mix(c.accent, c.dark, 0.3)} stroke={c.rim} strokeWidth=".7" />
      {[[-6, -20], [3, -24], [8, -14], [-9, -8], [0, -12], [-3, -2], [7, -4]].map(([a, b], i) => <path key={i} d={`M${a - 2.4} ${b}q2.4-2.6 4.8 0q-2.4 1.6-4.8 0z`} fill={mix(c.accent, '#ffffff', 0.25)} opacity=".55" />)}
      <path className="art-pulse" d="M-5-21l4 5-3 3 5 5M7-25l-2 6 3 3" stroke={mix(c.glowColor, '#ffffff', 0.5)} strokeWidth=".9" fill="none" strokeLinecap="round" />
      <path d="M-10-20Q-11-28-4-30" stroke="#ffffff" strokeOpacity=".5" strokeWidth="1.2" fill="none" strokeLinecap="round" />
    </At>
  );
  // fly (and breath)
  return (
    <At x={x} y={y} s={scale} flip={flip}>
      <g className="art-wing"><Sil c={c} d={DRAGON.wingFar} o={0.75} /></g>
      <Sil c={c} d={DRAGON.legs} />
      <Sil c={c} d={DRAGON.body} />
      <Sil c={c} d={DRAGON.horn2} />
      <path d={DRAGON.spines} fill={c.sil} stroke={c.rim} strokeWidth=".4" strokeOpacity=".7" />
      {scales([[-30, 2], [-20, 0], [-10, -2], [0, -3], [10, -5], [20, -9], [28, -14]])}
      <path d="M54-22L46-21.4" stroke={c.rim} strokeOpacity=".5" strokeWidth=".5" />
      <g className="art-wing"><Sil c={c} d={DRAGON.wingNear} o={0.95} /><path d={DRAGON.wingRibs} stroke={c.rim} strokeOpacity=".45" strokeWidth=".5" fill="none" /></g>
      <Glow x={47.5} y={-24} r={0.8} color={eye} />
      {pose === 'breath' && <g className="art-flame">
        <path d="M54-22C66-25 80-18 98-24C88-10 72-12 56-16Z" fill="#ff6a1a" opacity=".8" />
        <path d="M54-21C64-23 74-19 86-21C78-15 68-15 56-17Z" fill="#ffb030" />
        <path d="M54-21C60-22 66-20 72-20C66-18 60-18 56-18Z" fill="#fff1b0" />
      </g>}
    </At>
  );
}
const dragonSubj = (v, c) => {
  switch (v) {
    case 'egg': return <Dragon c={c} pose="egg" x={50} y={78} scale={0.95} />;
    case 'baby': return <Dragon c={c} pose="baby" x={50} y={68} scale={1.25} />;
    case 'perch': return <Dragon c={c} pose="perch" x={52} y={62} scale={0.82} />;
    case 'head': return <Dragon c={c} pose="head" x={58} y={46} scale={0.92} />;
    case 'breath': return <Dragon c={c} pose="breath" x={36} y={60} scale={0.52} />;
    case 'dark': return <Dragon c={{ ...c, sil: c.silDark }} pose="fly" dark x={52} y={58} scale={0.62} flip />;
    case 'king': return <Dragon c={c} pose="perch" crown x={52} y={62} scale={0.86} />;
    case 'duel': return (<><Dragon c={c} pose="breath" x={26} y={66} scale={0.36} /><Dragon c={{ ...c, sil: c.silDark }} dark x={72} y={40} scale={0.38} flip /></>);
    case 'flock': return (<>{[[30, 30, 0.22], [64, 22, 0.18], [74, 48, 0.26], [42, 56, 0.32], [20, 64, 0.16]].map(([x, y, s], i) => <Dragon key={i} c={c} x={x} y={y} scale={s} flip={i % 2 === 1} />)}</>);
    default: return <Dragon c={c} pose="fly" x={50} y={58} scale={0.62} />;
  }
};
/* ================= characters (anchor: feet at 0,0, about 30 high) ================= */
const BODY = 'M-1.2-24.2L1.2-24.2L1.4-23Q4.6-22.6 5-20L5.6-12Q5.6-11 4.6-11L4.2-17L3.6-10L3.4 0L1.4 0L.4-9L-.4-9L-1.4 0L-3.4 0L-3.6-10L-4.2-17L-4.6-11Q-5.6-11-5.6-12L-5-20Q-4.6-22.6-1.4-23Z';
function Figure({ c, kind = 'stand', x = 50, y = 80, s = 1, flip = false, light }) {
  const L = light || c.glowColor;
  const head = <ellipse cx="0" cy="-26.8" rx="2.4" ry="2.8" fill={c.sil} stroke={c.rim} strokeWidth=".55" strokeOpacity=".75" />;
  const parts = {
    stand: <>{head}<Sil c={c} d={BODY} /></>,
    cape: <><path className="art-flag" d="M-3.5-22L-14-2Q-6-4 0 0L3.5-22Z" fill={mix(c.accent, c.dark, 0.5)} stroke={c.rim} strokeWidth=".5" strokeOpacity=".6" />{head}<Sil c={c} d={BODY} /></>,
    hood: <><Sil c={c} d="M-3.6-25Q-3.6-31.4 0-32Q4-31.4 4.2-24.6Q5.4-22.4 5.6-19L8 0H-8L-5.6-19Q-5.2-22.6-3.6-25Z" /><path d="M-1.6-27.4Q0-24.6 2.4-27.4" stroke="#05020a" strokeWidth="1.6" /><path d="M-4-14Q0-12 4-14" stroke={c.rim} strokeOpacity=".3" strokeWidth=".4" fill="none" /><path d="M8.6-36Q8-18 9 0" stroke={c.rim} strokeOpacity=".8" strokeWidth=".9" fill="none" /><Glow x={8.6} y={-37} r={1.4} color={L} /></>,
    knight: <><path className="art-flag" d="M-2-22L-11 0Q-4-2 2-1Z" fill={mix(c.accent, c.dark, 0.55)} stroke={c.rim} strokeWidth=".4" strokeOpacity=".6" /><Sil c={c} d="M-2.8-30Q0-33.4 2.8-30L2.9-25.2Q0-24.4-2.9-25.2ZM0-32.6Q4-37 8-34Q4.4-34 1.2-31.4Z" /><path d="M-2.2-28.2H2.2" stroke={c.glowColor} strokeWidth=".5" /><Sil c={c} d={BODY} /><Sil c={c} d="M-7-21Q-5-24-1.6-23L-2.4-19ZM7-21Q5-24 1.6-23L2.4-19Z" /><path d="M6.4-12L8.6-34" stroke={mix('#e8edf7', c.rim, 0.3)} strokeWidth=".9" /><path d="M5-14.4L8.2-13.6" stroke={c.rim} strokeWidth=".8" /><ellipse cx="-6" cy="-14" rx="2.6" ry="3.8" fill={c.sil} stroke={c.rim} strokeWidth=".5" /></>,
    diver: <><circle cx="0" cy="-25" r="5" fill={c.sil} stroke={c.rim} strokeWidth=".6" /><circle cx="1.5" cy="-25" r="2.6" fill={L} opacity=".6" /><Sil c={c} d={BODY} /><path d="M-4-20h-3v12h3z" fill={c.sil} /></>,
    astronaut: <><circle cx="0" cy="-25" r="5.5" fill={mix('#e8edf7', c.dark, 0.45)} stroke={c.rim} strokeWidth=".6" /><path d="M-3-26a4 3 0 0 1 7 0v1.6h-7z" fill={L} opacity=".85" /><path d="M-5.5-21Q0-23 5.5-21L6.5-9H3.5L3 0H.8L0-8L-.8 0H-3L-3.5-9H-6.5Z" fill={mix('#e8edf7', c.dark, 0.5)} stroke={c.rim} strokeWidth=".5" /><rect x="-9" y="-21" width="3" height="9" rx="1" fill={mix('#e8edf7', c.dark, 0.6)} /></>,
    detective: <><Sil c={c} d="M-6-27.5H6L4-28.5V-31Q0-32.5-4-31V-28.5Z" />{head}<Sil c={c} d="M-4.5-22Q0-24 4.5-22L6-4L3-4L2.5 0H.8L0-5L-.8 0H-2.5L-3-4L-6-4Z" /></>,
    android: <>{head}<Sil c={c} d={BODY} /><path d="M-1-25.5h3.6" stroke={L} strokeWidth=".8" strokeLinecap="round" className="art-flicker" /><path d="M0-21V-10" stroke={L} strokeWidth=".4" opacity=".8" /><Glow x={0} y={-17} r={0.9} color={L} /></>,
    girl: <><circle cx="0" cy="-20.5" r="2.8" fill={c.sil} stroke={c.rim} strokeWidth=".6" /><path d="M2-21q4 0 4 4" stroke={c.sil} strokeWidth="1.6" strokeLinecap="round" fill="none" /><Sil c={c} d="M-3-17.5Q0-19 3-17.5L4.5-7H2.5L2 0H.6L0-6L-.6 0H-2L-2.5-7H-4.5Z" /></>,
    child: <><circle cx="0" cy="-17" r="2.8" fill={c.sil} stroke={c.rim} strokeWidth=".6" /><Sil c={c} d="M-3.5-14Q0-15.5 3.5-14L4.5-4H2L1.8 0H.5L0-3L-.5 0H-1.8L-2-4H-4.5Z" /><Glow x={5} y={-9} r={0.8} color={L} /></>,
    elder: <><circle cx="1.5" cy="-23" r="3" fill={c.sil} stroke={c.rim} strokeWidth=".6" /><Sil c={c} d="M-2-20Q2-21 4-19L5 0H-5L-4-12Z" /><path d="M6-14L8 0" stroke={c.rim} strokeWidth=".8" /></>,
    old: <><circle cx="1.5" cy="-23" r="3" fill={c.sil} stroke={c.rim} strokeWidth=".6" /><Sil c={c} d="M-2-20Q2-21 4-19L5 0H-5L-4-12Z" /><path d="M6-14L8 0" stroke={c.rim} strokeWidth=".8" /><Glow x={-6} y={-10} r={1} color={L} /></>,
    miner: <>{head}<path d="M-3.5-27.5a3.6 3 0 0 1 7 0z" fill={c.sil} /><Glow x={2.5} y={-28} r={0.8} color="#fff4c8" /><path d="M3-28L30-20L30-36Z" fill="#fff4c8" opacity=".12" /><Sil c={c} d={BODY} /></>,
    witch: <><Sil c={c} d="M-6-27H6L2-28L1-37L-3-28Z" />{head}<Sil c={c} d="M-4-22Q0-24 4-22L7 0H-7Z" /><Glow x={-8} y={-14} r={1.2} color={L} /></>,
    prince: <><path d="M-3-29l1-2 1 1.4 1-2 1 2 1-1.4 1 2z" fill="#ffd75e" />{head}<path className="art-flag" d="M-3.5-22L-10 0H3.5Z" fill={mix(c.accent, c.dark, 0.4)} /><Sil c={c} d={BODY} /></>,
    princess: <><path d="M-2.5-29l1-1.6 1 1 .5-1.6.5 1.6 1-1 1 1.6z" fill="#ffd75e" />{head}<Sil c={c} d="M-3-22Q0-24 3-22L4-14L9 0H-9L-4-14Z" /></>,
    vizier: <><Sil c={c} d="M-3-28H3L2-36H-2Z" />{head}<Sil c={c} d="M-4-22Q0-24 4-22L7 0H-7Z" /><path d="M-8-34V0" stroke={c.rim} strokeWidth=".9" /><path d="M-11-36a3 3 0 1 0 6 0a3.6 3.6 0 1 1-6 0z" fill="#cfe0ff" className="art-glow" /></>,
    boss: <>{head}<Sil c={c} d="M-5-22Q0-24 5-22L5.5-10L3-10L3 0H1L0-9L-1 0H-3L-3-10L-5.5-10Z" /><path d="M0-22v8" stroke="#d81b3a" strokeWidth="1" /></>,
    singer: <>{head}<path d="M-4-27q4-6 9 1l-2 6q-1-4-5-3z" fill={c.sil} /><Sil c={c} d="M-3-22Q0-24 3-22L4-12L8 0H-8L-4-12Z" /><Glow x={4} y={-22} r={0.8} color={L} /></>,
    run: <g transform="rotate(14)">{head}<Sil c={c} d="M-3.5-22Q0-24 3.5-22L5-12L9-4L7-3L3-9L0-5L-4 0L-6-1L-2-8L-5-12Z" /></g>,
    fall: <g transform="rotate(150 0 -12)">{head}<Sil c={c} d="M-3.5-22Q0-24 3.5-22L7-14L5-13L2-17L3 0H1L0-9L-1 0H-3L-2-17L-5-13L-7-14Z" /></g>,
    climb: <g transform="rotate(-25)">{head}<Sil c={c} d="M-3.5-22Q0-24 3.5-22L6-30L8-29L5-19L3-10L5 0H3L0-8L-2 0H-4L-3-10L-5-20L-8-26L-6-27Z" /></g>,
  };
  return <At x={x} y={y} s={s} flip={flip}>{parts[kind] || parts.stand}</At>;
}
const figureSubj = (v, c, R) => {
  const group = (kinds, n, base = 0.9) => Array.from({ length: n }, (_, i) => <Figure key={i} c={c} kind={kinds[i % kinds.length]} x={f1(14 + (72 / (n - 1)) * i + (R() - 0.5) * 4)} y={f1(80 + (i % 2) * 3)} s={f1(base * (0.8 + R() * 0.3))} flip={i % 2 === 0} />);
  if (v === 'priestess') v = 'elder';
  switch (v) {
    case 'army': return <>{group(['knight', 'stand', 'knight', 'cape'], 7, 0.8)}</>;
    case 'crowd': return <>{group(['stand', 'girl', 'detective', 'old', 'android'], 6, 0.9)}</>;
    case 'kids': return <>{group(['child', 'girl', 'child'], 3, 1.2)}</>;
    case 'council': return <>{group(['hood', 'elder', 'hood', 'hood'], 5, 0.9)}</>;
    case 'royals': return (<><Figure c={c} kind="prince" x={42} s={1.5} /><Figure c={c} kind="princess" x={58} s={1.5} flip /></>);
    case 'astronaut': return <Figure c={c} kind="astronaut" x={50} y={76} s={1.6} />;
    case 'diver': return <g className="art-float"><Figure c={c} kind="diver" x={50} y={66} s={1.4} /></g>;
    case 'fall': return <Figure c={c} kind="fall" x={50} y={50} s={1.4} />;
    default: return <Figure c={c} kind={v} x={50} y={80} s={1.55} />;
  }
};

/* ================= the enchanted forest ================= */
function Tree({ c, kind = 'giant', x = 50, y = 84, s = 1 }) {
  const leaf = kind === 'autumn' ? '#ff7a3a' : kind === 'dead' ? null : c.accent;
  if (kind === 'willow') return <At x={x} y={y} s={s}><Sil c={c} d="M-3 0L-2-30Q0-34 2-30L3 0Z" />{Array.from({ length: 9 }, (_, i) => <path key={i} className="art-sway" d={`M0-30Q${-24 + i * 6} -36 ${-26 + i * 6.5} ${-6 - (i % 3) * 3}`} stroke={c.sil} strokeWidth="1.2" fill="none" />)}</At>;
  if (kind === 'house') return <At x={x} y={y} s={s}><Sil c={c} d="M-4 0L-3-34Q0-38 3-34L4 0Z" /><Sil c={c} d="M-26-30Q-30-50-10-52Q0-64 14-54Q32-52 26-32Q14-24 0-28Q-14-24-26-30Z" /><Sil c={c} d="M-8-30H8V-20H-8ZM-10-30L0-38L10-30Z" /><rect x="-2" y="-28" width="4" height="4" fill="#ffc870" className="art-flicker" /><Glow x={0} y={-26} r={1.2} color="#ffc870" o={0.6} /></At>;
  const canopy = kind === 'dead'
    ? <path d="M0-30L-14-46M-8-38L-12-52M0-34L10-50M6-42L16-46M0-30L-4-58" stroke={c.sil} strokeWidth="2.2" strokeLinecap="round" fill="none" />
    : <Sil c={c} d="M-36-34Q-44-56-22-62Q-16-80 4-76Q22-84 32-66Q48-60 40-40Q36-28 18-30Q4-24-10-30Q-26-26-36-34Z" />;
  return (
    <At x={x} y={y} s={s}>
      <Sil c={c} d="M-8 0Q-4-14-5-30L-2-34L2-34L5-30Q4-14 8 0Q14 2 20 4H-20Q-14 2-8 0Z" />
      {canopy}
      {leaf && kind !== 'clocks' && Array.from({ length: 16 }, (_, i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${(i * 0.31) % 3}s` }} cx={f1(-30 + ((i * 37) % 60))} cy={f1(-66 + ((i * 23) % 34))} r={kind === 'autumn' ? 1.4 : 0.9} fill={leaf} opacity=".85" />)}
      {kind === 'clocks' && [[-18, -40], [12, -50], [26, -38], [-4, -60]].map(([a, b], i) => <g key={i} transform={`translate(${a} ${b})`}><path d={`M0-4V${-b - 30}`} transform={`translate(0 ${4})`} stroke={c.rim} strokeOpacity=".3" strokeWidth=".3" /><circle r="3.4" fill="#fff4d8" stroke={c.sil} strokeWidth=".6" /><g className="art-spin"><path d="M0 0V-2.6M0 0H1.8" stroke={c.sil} strokeWidth=".5" /></g></g>)}
      {kind === 'giant' && <Glow x={0} y={-18} r={1.6} color={c.glowColor} />}
    </At>
  );
}
function Fairy({ c, x, y, s = 1, color }) {
  const g = color || c.glowColor;
  return (<At x={x} y={y} s={s} cls="art-float">
    <g className="art-wing" opacity=".55"><ellipse cx="-3" cy="-2" rx="4" ry="2" fill={mix(g, '#ffffff', 0.5)} transform="rotate(-30 -3 -2)" /><ellipse cx="3" cy="-2" rx="4" ry="2" fill={mix(g, '#ffffff', 0.5)} transform="rotate(30 3 -2)" /></g>
    <Glow x={0} y={0} r={1.2} color={g} />
  </At>);
}
function Constellation({ c, pts, lines, x = 50, y = 50, s = 1 }) {
  return (<At x={x} y={y} s={s}>
    <path d={lines.map(([a, b]) => `M${pts[a][0]} ${pts[a][1]}L${pts[b][0]} ${pts[b][1]}`).join('')} stroke={c.glowColor} strokeWidth={f1(0.5 / s)} strokeOpacity=".55" />
    <path d={lines.map(([a, b]) => `M${pts[a][0]} ${pts[a][1]}L${pts[b][0]} ${pts[b][1]}`).join('')} stroke={c.glowColor} strokeWidth={f1(2.4 / s)} strokeOpacity=".12" />
    {pts.map(([px, py], i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${(i * 0.29) % 2.5}s` }} cx={px} cy={py} r={f1((i % 3 ? 0.7 : 1.1) / s)} fill="#ffffff" />)}
  </At>);
}
// constellation animals (in a ±30 box)
export const ANIMALS = {
  wolf: { p: [[-26, 10], [-16, 4], [-4, 2], [8, 0], [16, -6], [22, -16], [20, -24], [26, -20], [28, -10], [12, 12], [14, 22], [-14, 12], [-16, 22], [-30, 0]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [4, 8], [3, 9], [9, 10], [1, 11], [11, 12], [0, 13]] },
  bear: { p: [[-24, 8], [-20, -6], [-6, -12], [10, -10], [20, -4], [28, -2], [30, 4], [22, 6], [14, 8], [12, 18], [-4, 10], [-6, 18], [-20, 18]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [8, 10], [10, 0], [10, 11], [0, 12]] },
  eagle: { p: [[0, -4], [-10, -10], [-22, -14], [-32, -8], [10, -10], [22, -14], [32, -8], [0, 6], [-4, 14], [4, 14], [0, -12], [3, -16]], l: [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 6], [0, 7], [7, 8], [7, 9], [0, 10], [10, 11]] },
  fox: { p: [[-28, 12], [-18, 4], [-6, 2], [6, 0], [14, -8], [16, -18], [22, -12], [26, -6], [18, 0], [8, 12], [-8, 12], [-34, 4], [-30, -4]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 3], [3, 9], [2, 10], [0, 11], [11, 12]] },
  owl: { p: [[0, -20], [-8, -14], [8, -14], [-10, 0], [10, 0], [0, 14], [-4, -10], [4, -10], [-14, -24], [14, -24]], l: [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 5], [1, 8], [2, 9]] },
  whale: { p: [[-30, 0], [-18, -8], [0, -10], [16, -6], [26, 2], [16, 8], [0, 10], [-16, 6], [-34, -8], [-36, 6], [8, -16], [10, -22]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [0, 8], [0, 9], [2, 10], [10, 11]] },
  deer: { p: [[-20, 6], [-8, 2], [8, 2], [16, -6], [18, -16], [14, -26], [22, -24], [24, -30], [10, -30], [12, 14], [-16, 16], [24, -14]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [6, 7], [5, 8], [2, 9], [0, 10], [4, 11]] },
  fish: { p: [[-20, 0], [-8, -6], [8, -4], [18, 0], [8, 4], [-8, 6], [-28, -6], [-28, 6]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [0, 7]] },
};
const forestSubj = (fam, v, c, R) => {
  if (fam === 'tree') return v === 'inside'
    ? <>{Array.from({ length: 6 }, (_, i) => <Sil key={i} c={c} d={`M${-10 + i * 22} 110C${-4 + i * 22} 60 ${-16 + i * 22} 30 ${-6 + i * 22} -10L${2 + i * 22} -10C${-6 + i * 22} 30 ${6 + i * 22} 60 ${2 + i * 22} 110Z`} />)}{Array.from({ length: 10 }, (_, i) => <Fairy key={i} c={c} x={f1(10 + R() * 80)} y={f1(10 + R() * 70)} s={0.6} />)}</>
    : <Tree c={c} kind={v} x={50} y={84} s={v === 'giant' ? 1.05 : 0.9} />;
  if (fam === 'fairy') {
    if (v === 'swarm') return <>{Array.from({ length: 22 }, (_, i) => <Fairy key={i} c={c} x={f1(8 + R() * 84)} y={f1(10 + R() * 62)} s={f1(0.5 + R() * 0.7)} />)}</>;
    if (v === 'trio') return <>{[['#ffe9a8', 36, 44], ['#7ad8ff', 52, 36], ['#ff8a4a', 66, 46]].map(([col, x, y], i) => <Fairy key={i} c={c} x={x} y={y} s={1.6} color={col} />)}</>;
    if (v === 'queen') return (<><Figure c={c} kind="princess" x={50} y={80} s={1.6} /><g opacity=".7"><ellipse cx="42" cy="58" rx="9" ry="4" fill={mix(c.glowColor, '#ffffff', 0.5)} transform="rotate(-30 42 58)" /><ellipse cx="58" cy="58" rx="9" ry="4" fill={mix(c.glowColor, '#ffffff', 0.5)} transform="rotate(30 58 58)" /></g><Glow x={50} y={32} r={1.4} color="#ffd75e" /></>);
    if (v === 'flower') return (<><Sil c={c} d="M50 86C50 72 48 62 50 50" /><path d="M50 50c-6-2-8-8-4-10 2 2 4 6 4 10zm0 0c6-2 8-8 4-10-2 2-4 6-4 10zm0 0c-2-6 0-10 0-12 0 2 2 6 0 12z" fill={mix(c.accent, '#ffffff', 0.4)} /><Fairy c={c} x={60} y={46} s={1.6} /></>);
    return <Fairy c={c} x={50} y={50} s={3} />;
  }
  if (fam === 'stag' || fam === 'fox' || fam === 'boar') return (<>
    <Constellation c={c} pts={ANIMALS[fam === 'stag' ? 'deer' : fam === 'boar' ? 'bear' : 'fox'].p} lines={ANIMALS[fam === 'stag' ? 'deer' : fam === 'boar' ? 'bear' : 'fox'].l} x={50} y={60} s={1} />
  </>);
  if (fam === 'owl') return (<><Sil c={c} d="M20 66H80" /><At x={50} y={64} s={1.1}><Sil c={c} d="M-10 0C-12-10-10-22 0-24C10-22 12-10 10 0ZM-9-22L-12-28L-5-23ZM9-22L12-28L5-23Z" /><Glow x={-4} y={-16} r={1.4} color={c.glowColor} /><Glow x={4} y={-16} r={1.4} color={c.glowColor} /></At></>);
  if (fam === 'mushroom') return (<>{Array.from({ length: v === 'giant' ? 4 : 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2, gx = v === 'giant' ? 20 + i * 20 : 50 + Math.cos(a) * 26, gy = v === 'giant' ? 86 : 82 + Math.sin(a) * 6, s = v === 'giant' ? 2.4 : 0.8; return <At key={i} x={f1(gx)} y={f1(gy)} s={s}><Sil c={c} d="M-1 0V-8H1V0Z" /><path d="M-6-8Q0-16 6-8Z" fill={mix(c.accent, c.dark, 0.3)} stroke={c.rim} strokeWidth=".4" /><circle className="art-twinkle" style={{ animationDelay: `${i * 0.3}s` }} cx="0" cy="-10" r="1" fill={c.glowColor} /></At>; })}</>);
  if (fam === 'flower') return (<>{Array.from({ length: v === 'field' ? 18 : 5 }, (_, i) => { const x = v === 'field' ? f1(R() * 100) : 26 + i * 12, y = v === 'field' ? f1(78 + R() * 14) : 84; const col = v === 'rose' ? '#ff3d6a' : v === 'moon' ? '#e8f0ff' : [c.accent, '#ffd75e', '#ff8ac0'][i % 3]; return <At key={i} x={x} y={y} s={v === 'field' ? 0.7 : 1.3}><path d="M0 0V-14" stroke={c.sil} strokeWidth="1" />{Array.from({ length: 5 }, (_, k) => <ellipse key={k} cx="0" cy="-17" rx="1.6" ry="3" fill={col} transform={`rotate(${k * 72} 0 -14)`} />)}<circle cx="0" cy="-14" r="1.2" fill="#ffe96a" className={v === 'moon' ? 'art-pulse' : undefined} /></At>; })}</>);
  if (fam === 'thorns' || fam === 'spirit') return (<>{Array.from({ length: 7 }, (_, i) => <Sil key={i} c={c} d={`M${f1(-6 + i * 17)} 100C${f1(-2 + i * 17)} 70 ${f1(14 + i * 17)} 60 ${f1(6 + i * 17)} ${f1(30 + R() * 20)}L${f1(9 + i * 17)} ${f1(32 + R() * 20)}C${f1(18 + i * 17)} 60 ${f1(4 + i * 17)} 74 ${f1(4 + i * 17)} 100Z`} />)}{fam === 'spirit' && <><Glow x={44} y={44} r={1.6} color="#ff3d6a" /><Glow x={56} y={44} r={1.6} color="#ff3d6a" /></>}</>);
  if (fam === 'salamander') return (<At x={50} y={78} s={1.2}><Sil c={c} d="M-24 0C-16-4-8-6 0-6S14-8 20-12L26-12L24-8C18-2 10 2 0 2S-16 4-24 0Z" /><path d="M-12-4l-3 6M0-4l-2 6M8-6l2 6" stroke={c.sil} strokeWidth="1.4" /><Glow x={23} y={-10} r={0.8} color="#ffe96a" /><path className="art-flame" d="M-8-6Q-6-16-2-8Q0-18 4-8Q6-14 8-6Z" fill="#ff8a1a" opacity=".8" /></At>);
  if (fam === 'giant' || fam === 'hill') return (<><Sil c={c} d="M-10 92Q20 44 50 50Q80 44 110 92Z" />{fam === 'giant' && <><Glow x={40} y={62} r={1.2} color={c.glowColor} /><Glow x={52} y={62} r={1.2} color={c.glowColor} /></>}</>);
  if (fam === 'volcano') return (<><Sil c={c} d="M8 92L40 44H60L92 92Z" /><path className="art-flame" d="M42 44Q50 30 58 44Z" fill="#ff8a1a" opacity=".7" />{Array.from({ length: 10 }, (_, i) => <circle key={i} cx={f1(20 + R() * 60)} cy={f1(60 + R() * 30)} r="1" fill={['#ff8ac0', '#ffd75e', c.accent][i % 3]} />)}</>);
  return null;
};
const waterSubj = (fam, v, c, R) => {
  if (fam === 'lake' || fam === 'river' || fam === 'path') return (<>
    <path d={fam === 'river' ? 'M40 110C44 96 30 88 44 80S58 70 50 66' : fam === 'path' ? 'M30 110C40 96 60 92 52 82S44 72 50 66' : 'M10 84Q50 74 90 84Q50 96 10 84Z'} stroke={fam === 'lake' ? 'none' : mix(c.glowColor, c.dark, 0.3)} strokeWidth={fam === 'lake' ? 0 : 8} fill={fam === 'lake' ? mix(c.glowColor, c.dark, 0.4) : 'none'} opacity=".75" strokeLinecap="round" />
    {fam === 'path' && Array.from({ length: 8 }, (_, i) => <circle key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.3}s` }} cx={f1(40 + R() * 20)} cy={f1(70 + i * 5)} r="1" fill={c.glowColor} />)}
    {fam === 'lake' && <Glow x={50} y={84} r={2} color={c.glowColor} o={0.6} />}
    {v === 'spring' && Array.from({ length: 5 }, (_, i) => <path key={i} className="art-cloud" d={`M${36 + i * 7} 80q-3-8 0-14`} stroke="#ffffff" strokeOpacity=".4" strokeWidth="1.2" fill="none" />)}
  </>);
  if (fam === 'bridge') return v === 'light'
    ? <path className="art-pulse" d="M4 70Q50 40 96 70" stroke={c.glowColor} strokeWidth="2" fill="none" />
    : <Sil c={c} d="M-4 76C20 56 80 56 104 76L104 82C80 64 20 64-4 82Z" />;
  if (fam === 'lantern') return (<>{Array.from({ length: v === 'miner' ? 1 : 9 }, (_, i) => { const x = v === 'miner' ? 50 : f1(10 + R() * 80), y = v === 'miner' ? 60 : f1(14 + R() * 56), s = v === 'miner' ? 2.4 : 0.6 + R() * 0.6; return <At key={i} x={x} y={y} s={s} cls="art-float"><path d="M-2-3H2L2.6 3H-2.6Z" fill="#ffb84a" stroke={c.dark} strokeWidth=".3" /><Glow x={0} y={0} r={1.4} color="#ffc870" o={0.7} /></At>; })}</>);
  return null;
};
const seaSubj = (fam, v, c, R) => {
  switch (fam) {
    case 'mermaid': return v === 'portrait'
      ? <At x={50} y={92} s={1.45}><Sil c={c} d="M-9 0Q-10-8-7-13Q-11-15-11-19Q-10-23-6-23L-4.2-25Q-6.6-28-6-32Q-5-37 0-37.6Q5-37 6-32Q6.6-28 4.2-25L6-23Q10-23 11-19Q11-15 7-13Q10-8 9 0Z" /><path className="art-sway" d="M-5-33Q-15-30-14-18Q-13-8-18 0M4-35Q14-33 15-20Q16-8 20 0M0-37.6Q-12-40-13-26" stroke={mix(c.glowColor, '#ffffff', 0.45)} strokeWidth="1.3" fill="none" strokeLinecap="round" /><path d="M-3-31Q0-29.4 3-31" stroke={c.rim} strokeOpacity=".4" strokeWidth=".4" fill="none" /><Glow x={-2} y={-32} r={0.45} color={c.glowColor} /><Glow x={2} y={-32} r={0.45} color={c.glowColor} /><path d="M-6-14Q0-11 6-14" stroke={mix(c.glowColor, '#ffffff', 0.3)} strokeWidth=".6" fill="none" opacity=".7" /></At>
      : <At x={48} y={52} s={1.25} cls="art-float"><Sil c={c} d="M-2-16Q0-18.4 2.4-16.4L3-11Q3.4-6 2.6-2Q3.6 4 7 9Q11 12 15 11L20 7L19 13L22 18L16 16Q9 16 4 11Q-1 6-2-1Q-3-6-3-11Z" /><path d="M2-2Q5 4 9 8M1 1Q3 6 6 10" stroke={mix(c.glowColor, '#ffffff', 0.3)} strokeWidth=".4" fill="none" opacity=".6" /><ellipse cx="0" cy="-19.5" rx="2.2" ry="2.6" fill={c.sil} stroke={c.rim} strokeWidth=".5" /><path className="art-sway" d="M-1-21.6Q-10-22-14-14Q-16-8-20-6M1-21.8Q-6-24-10-18" stroke={mix(c.glowColor, '#ffffff', 0.45)} strokeWidth="1.1" fill="none" strokeLinecap="round" /><path d="M-2-14L-8-9M2.6-14L7-17" stroke={c.sil} strokeWidth="1.2" strokeLinecap="round" /></At>;
    case 'serpent': return v === 'eye'
      ? <><Sil c={c} d="M-10 30Q30 10 60 30Q90 50 110 40V110H-10Z" /><ellipse cx="50" cy="44" rx="14" ry="7" fill={mix(c.glowColor, '#000', 0.2)} /><ellipse className="art-blink" cx="50" cy="44" rx="2.4" ry="6.4" fill="#020408" /><Glow x={54} y={41} r={1} color="#ffffff" o={0.8} cls="" /></>
      : (v === 'rise' ? <><Sil c={c} d="M12 110C12 84 26 66 36 50C42 38 50 28 60 24Q66 18 74 18L86 20L78 24L84 27L74 28Q68 30 64 36C56 48 46 66 44 84C43 94 44 102 46 110Z" /><Sil c={c} d="M38 46L28 40L36 52ZM44 36L36 26L46 40ZM52 28L48 16L56 30ZM62 21L60 12L66 21Z" />{[[36, 60], [32, 72], [30, 84], [40, 52], [44, 44]].map(([a, b2], i) => <path key={i} d={`M${a} ${b2}q2 1.6 4 0`} stroke={c.rim} strokeOpacity=".3" strokeWidth=".6" fill="none" />)}<Glow x={74} y={22} r={1.1} color={c.glowColor} /></> : <><Sil c={c} d="M-10 88C6 72 22 94 40 82C56 72 70 74 84 82C94 88 104 84 110 80V110H-10Z" /><Sil c={c} d="M20 80L16 72L24 78ZM48 76L46 68L52 75ZM76 76L76 68L80 77Z" /></>);
    case 'jelly': return (<>{Array.from({ length: 6 }, (_, i) => { const x = f1(14 + R() * 72), y = f1(16 + R() * 54), s = 0.7 + R() * 0.9; return <At key={i} x={x} y={y} s={s} cls="art-float"><path d="M-6 0Q-6-8 0-8Q6-8 6 0Q3-1 0 0Q-3-1-6 0Z" fill={mix(c.glowColor, '#ffffff', 0.3)} opacity=".75" />{[-4, -1.5, 1.5, 4].map(k => <path key={k} className="art-sway" d={`M${k} 0q1 5-1 10`} stroke={c.glowColor} strokeWidth=".4" fill="none" opacity=".7" />)}<circle r="9" fill={c.glowColor} opacity=".12" /></At>; })}</>);
    case 'ray': return <At x={50} y={40} s={1.3} cls="art-float"><Sil c={c} d="M0-6C10-8 26-4 34 6C22 4 10 6 2 12L0 30L-2 12C-10 6-22 4-34 6C-26-4-10-8 0-6Z" /></At>;
    case 'whale': return <At x={48} y={54} s={1.2} cls="art-float"><Sil c={c} d="M-34 0C-28-10-10-14 6-12C20-10 30-4 36 2C30 8 16 10 0 10C-14 10-26 8-34 0ZM-34 0L-44-8L-42 4L-46 12Z" /><path d="M-6 6q10 3 24-2" stroke={c.rim} strokeOpacity=".4" strokeWidth=".6" fill="none" /><circle cx="22" cy="0" r=".9" fill={c.glowColor} /></At>;
    case 'turtle': return <At x={50} y={56} s={1.4} cls="art-float"><Sil c={c} d="M-14 0C-14-10-6-14 0-14S14-10 14 0C14 4 8 6 0 6S-14 4-14 0ZM14-2L22-4L20 2ZM-8 4L-14 10ZM8 4L14 10ZM-10-6L-18-12M10-6L18-12" /></At>;
    case 'seahorse': return (<>{[[36, 50, 1.2], [56, 40, 1], [70, 58, 0.8]].map(([x, y, s], i) => <At key={i} x={x} y={y} s={s} cls="art-float"><Sil c={c} d="M0-12C4-12 6-8 4-4C2 0 4 4 2 8C0 12-4 12-4 8C-2 6 0 4-2 0C-4-4-4-10 0-12ZM2-12L8-12L4-9Z" /></At>)}</>);
    case 'kelp': return (<>{Array.from({ length: 9 }, (_, i) => <path key={i} className="art-sway" d={`M${f1(6 + i * 11)} 110C${f1(i * 11)} 80 ${f1(14 + i * 11)} 50 ${f1(4 + i * 11)} ${f1(10 + R() * 20)}`} stroke={mix(c.accent, c.dark, 0.5)} strokeWidth="2.4" fill="none" />)}</>);
    case 'coral': return (<>{Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${f1(8 + i * 9)} 90v-${f1(8 + R() * 14)}m0 6l-4-6m4 3l4-5`} stroke={['#ff6a8a', '#ffb04a', c.accent, '#c86aff'][i % 4]} strokeWidth="2" strokeLinecap="round" fill="none" opacity=".9" />)}</>);
    case 'shell': return v === 'conch'
      ? <At x={50} y={70} s={1.6}><path d="M-12 0C-14-10-4-16 6-14C14-12 16-4 12 2C6 6-6 6-12 0Z" fill={mix('#ffe0d0', c.dark, 0.3)} stroke={c.rim} strokeWidth=".5" /><path d="M-6-2q8-10 16-4M-2 2q6-8 12-4" stroke={c.dark} strokeOpacity=".4" strokeWidth=".6" fill="none" /><Glow x={2} y={-6} r={1.4} color={c.glowColor} /></At>
      : <At x={50} y={72} s={1.6}><path d="M-14 0Q0-20 14 0Z" fill={mix('#ffe0d0', c.dark, 0.4)} stroke={c.rim} strokeWidth=".5" /><Glow x={0} y={-4} r={2.4} color={v === 'pearl' ? '#ffffff' : c.glowColor} /></At>;
    case 'palace': case 'statue': return (<>
      {fam === 'palace' ? [[30, 34], [50, 20], [70, 30], [40, 48], [62, 46]].map(([x, h], i) => <g key={i}><Sil c={c} d={`M${x - 4} 86V${h + 6}L${x} ${h}L${x + 4} ${h + 6}V86Z`} /><circle className="art-twinkle" style={{ animationDelay: `${i * 0.4}s` }} cx={x} cy={h + 12} r=".9" fill={c.glowColor} /></g>)
        : <At x={50} y={86} s={1.4}><Sil c={c} d="M-8 0V-4H8V0ZM-4-4Q-6-14-2-20Q-6-26-2-32Q4-36 6-30Q8-24 4-20Q8-14 4-4Z" /></At>}
    </>);
    case 'rift': return <Sil c={c} d="M-10 40L30 50L40 110H-10ZM110 40L70 50L60 110H110Z" />;
    case 'lighthouse': return (<><Sil c={c} d="M44 86L46 40H54L56 86ZM43 40H57L55 34H45ZM47 34V30H53V34Z" /><path className="art-spin slow" d="M50 32L110 20L110 44Z" fill={c.glowColor} opacity=".18" /><Glow x={50} y={32} r={1.4} color="#fff4c8" /></>);
    case 'ship': return v === 'wreck'
      ? <g transform="rotate(-14 50 80)"><Sil c={c} d="M20 80L80 80L74 90H28ZM48 80V44L40 60ZM52 80V50L62 64Z" /></g>
      : <At x={50} y={78} s={1.1} cls="art-float"><Sil c={c} d="M-26 0H26L20 10H-20ZM-2 0V-40M2 0V-34" /><path d="M-2-38Q-16-24-2-10ZM2-32Q14-22 2-12Z" fill={c.sil} stroke={c.rim} strokeWidth=".4" opacity={v === 'ghost' ? 0.6 : 1} />{v === 'ghost' && <Glow x={-10} y={2} r={1} color={c.glowColor} />}</At>;
    default: return null;
  }
};

/** Part 1 subjects; null if the family isn't here. */
export function subjectA(fam, v, c, R) {
  if (fam === 'dragon') return dragonSubj(v, c, R);
  if (fam === 'figure') return figureSubj(v, c, R);
  if (fam === 'cat') return <At x={50} y={80} s={1.4}><Sil c={c} d="M-8 0C-10-6-8-12-4-14L-6-20L-1-16H1L6-20L4-14C8-12 10-6 8 0ZM8-2C14-2 16-8 14-12" /><Glow x={-2} y={-12} r={0.6} color={c.glowColor} /><Glow x={2} y={-12} r={0.6} color={c.glowColor} /></At>;
  const f = forestSubj(fam, v, c, R); if (f) return f;
  const w = waterSubj(fam, v, c, R); if (w) return w;
  return seaSubj(fam, v, c, R);
}
export { Dragon, Figure, Constellation, Tree, Fairy };
