/* The avatars of the couple: little rounded characters with volume (lights and shadows), that breathe,
   blink and greet. Hair, outfit and accessory are chosen in « Mon avatar »; some are bought in the shop. */
import { useId } from 'react';
import { AV_SKIN, AV_HAIR_COLOR, AV_TOP_COLOR, AV_DEFAULT } from '../../shared/rewards.js';

function mix(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

// hair: [behind the head, in front]
const HAIR = {
  court: [null, 'M31 52Q27 20 60 17Q93 20 89 52Q86 36 72 31Q66 38 48 36Q36 38 31 52z'],
  long: ['M27 54Q24 16 60 14Q96 16 93 54L97 104Q78 114 60 110Q42 114 23 104z', 'M31 50Q28 20 60 17Q92 20 89 50Q80 32 60 30Q42 30 31 50z'],
  boucles: [null, null], // drawn with curls
  chignon: [null, 'M32 50Q30 22 60 20Q90 22 88 50Q82 32 60 30Q38 32 32 50z'],
  rase: [null, 'M32 47Q33 23 60 22Q87 23 88 47Q80 31 60 30Q40 31 32 47z'],
  meche: [null, 'M30 54Q24 18 62 15Q98 19 90 50Q76 26 48 40Q38 46 30 54z'],
  tresses: ['M30 60q-6 10-4 22 2 12-2 24M90 60q6 10 4 22-2 12 2 24', 'M31 50Q28 20 60 17Q92 20 89 50Q82 34 64 31L60 36 56 31Q38 34 31 50z'],
};

function Top({ id, c, u }) {
  const dark = mix(c, '#000000', 0.35), light = mix(c, '#ffffff', 0.35);
  const torso = 'M28 148Q27 100 60 92Q93 100 92 148z';
  switch (id) {
    case 'sweat': return (<>
      <path d="M40 94q20 14 40 0l-4 10q-16 10-32 0z" fill={dark} />
      <path d={torso} fill={`url(#${u}top)`} />
      <path d="M44 128h32v12H44z" fill={dark} opacity=".5"/>
      <path d="M54 102v14M66 102v14" stroke={light} strokeWidth="1.6" strokeLinecap="round" />
    </>);
    case 'chemise': return (<>
      <path d={torso} fill={`url(#${u}top)`} />
      <path d="M60 96l-10-4-4 12 14 4zM60 96l10-4 4 12-14 4z" fill={light} />
      {[112, 122, 132].map(y => <circle key={y} cx="60" cy={y} r="1.6" fill={dark} />)}
    </>);
    case 'robe': return (<>
      <path d="M30 148L44 98Q60 90 76 98L90 148z" fill={`url(#${u}top)`} />
      <path d="M44 98l4-8M76 98l-4-8" stroke={dark} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M42 118q18 6 36 0" stroke={light} strokeWidth="2" fill="none" />
    </>);
    case 'cuir': return (<>
      <path d={torso} fill="url(#lv-leather)" />
      <path d="M50 96L60 148 70 96Q60 92 50 96z" fill={c} />
      <path d="M50 96l-6 18 10 8zM70 96l6 18-10 8z" fill="#2a2a34" />
      <path d="M62 104v40" stroke="#c9ccd6" strokeWidth="1.2" strokeDasharray="2 2" />
    </>);
    case 'smoking': return (<>
      <path d={torso} fill="#15151f" />
      <path d="M50 96L60 132 70 96Q60 92 50 96z" fill="#f4f4f8" />
      <path d="M50 96l-5 24 15 12zM70 96l5 24-15 12z" fill="#262636" />
      <path d="M54 100l6 3 6-3v6l-6-3-6 3z" fill={c} />
    </>);
    case 'kimono': return (<>
      <path d={torso} fill={`url(#${u}top)`} />
      <path d="M48 94l22 30M72 94L50 124" stroke={light} strokeWidth="5" strokeLinecap="round" />
      <path d="M32 124h56v10H32z" fill={dark} />
      <path d="M36 110q8 4 6 12M84 110q-8 4-6 12" stroke={light} strokeOpacity=".5" strokeWidth="1.5" fill="none" />
    </>);
    case 'spatial': return (<>
      <path d={torso} fill="url(#lv-suit)" />
      <path d="M40 94q20 10 40 0" stroke="#9aa3b8" strokeWidth="5" fill="none" strokeLinecap="round" />
      <rect x="50" y="112" width="20" height="14" rx="3" fill="#1d2240" />
      <circle className="lv-blink-led" cx="55" cy="119" r="2" fill={c} /><circle cx="61" cy="119" r="2" fill="#19d38a" /><circle cx="67" cy="119" r="2" fill="#ffb020" />
      <path d="M30 130h14M76 130h14" stroke={c} strokeWidth="4" strokeLinecap="round" />
    </>);
    default: return (<>
      <path d={torso} fill={`url(#${u}top)`} />
      <path d="M50 95q10 8 20 0" stroke={dark} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </>);
  }
}

function Acc({ id, hair }) {
  switch (id) {
    case 'lunettes': return <g><circle cx="49" cy="58" r="7" fill="rgb(180 220 255 / .25)" stroke="#1d2240" strokeWidth="2" /><circle cx="71" cy="58" r="7" fill="rgb(180 220 255 / .25)" stroke="#1d2240" strokeWidth="2" /><path d="M56 58h8" stroke="#1d2240" strokeWidth="2" /></g>;
    case 'casquette': return <g><path d="M30 40Q32 16 60 15Q88 16 90 40z" fill="#ff3d8b" /><path d="M58 38q22-4 44 6-20 4-44 0z" fill="#c2185b" /><circle cx="60" cy="16" r="2.5" fill="#c2185b" /></g>;
    case 'bonnet': return <g><path d="M29 42Q29 12 60 12Q91 12 91 42z" fill="#2ee6ff" /><path d="M28 38h64v8H28z" fill="#1aa6c4" /><circle cx="60" cy="10" r="6" fill="#f4f4f8" /></g>;
    case 'couronne': return <g className="lv-shine"><path d="M40 26l4-16 8 10 8-14 8 14 8-10 4 16z" fill="url(#lv-gold)" stroke="#9a5d00" strokeWidth="1" /><circle cx="60" cy="18" r="2.4" fill="#ff3d8b" /><circle cx="47" cy="21" r="1.8" fill="#2ee6ff" /><circle cx="73" cy="21" r="1.8" fill="#2ee6ff" /></g>;
    case 'visiere': return <g><rect x="34" y="51" width="52" height="12" rx="6" fill="#0b0b1a" /><rect className="lv-scan" x="38" y="54" width="18" height="6" rx="3" fill="#2ee6ff" /><rect x="34" y="51" width="52" height="12" rx="6" fill="none" stroke="#2ee6ff" strokeOpacity=".7" /></g>;
    case 'aureole': return <ellipse className="lv-halo" cx="60" cy={hair === 'chignon' ? 2 : 8} rx="18" ry="4.5" fill="none" stroke="#ffd75e" strokeWidth="3" />;
    case 'chat': return <g><path d="M34 30l2-20 14 12z" fill="#2a1a12" /><path d="M86 30l-2-20-14 12z" fill="#2a1a12" /><path d="M37 26l1-10 7 6zM83 26l-1-10-7 6z" fill="#ff9ac0" /></g>;
    default: return null;
  }
}

/** One avatar. look: { skin, hair, hairColor, top, topColor, acc }; wave: greets now and then. */
export function Avatar3D({ look, size = 120, wave = false, still = false, label }) {
  const L = { ...AV_DEFAULT, ...(look || {}) };
  const u = useId().replace(/:/g, '');
  const skin = AV_SKIN[L.skin] || AV_SKIN[1], hc = AV_HAIR_COLOR[L.hairColor] || AV_HAIR_COLOR[1], tc = AV_TOP_COLOR[L.topColor] || AV_TOP_COLOR[0];
  const [back, front] = HAIR[L.hair] || HAIR.court;
  const sleeve = ['robe'].includes(L.top) ? skin : L.top === 'smoking' ? '#15151f' : L.top === 'cuir' ? '#2a2a34' : L.top === 'spatial' ? '#e8edf7' : tc;
  return (
    <svg className={`av3d${still ? ' still' : ''}`} viewBox="0 0 120 156" width={size} height={size * 1.3} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
      <defs>
        <radialGradient id={`${u}skin`} cx="40%" cy="35%" r="70%"><stop offset="0" stopColor={mix(skin, '#ffffff', 0.35)} /><stop offset=".6" stopColor={skin} /><stop offset="1" stopColor={mix(skin, '#3a1a0a', 0.35)} /></radialGradient>
        <linearGradient id={`${u}hair`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={mix(hc, '#ffffff', 0.25)} /><stop offset=".5" stopColor={hc} /><stop offset="1" stopColor={mix(hc, '#000000', 0.4)} /></linearGradient>
        <linearGradient id={`${u}top`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={mix(tc, '#ffffff', 0.3)} /><stop offset=".55" stopColor={tc} /><stop offset="1" stopColor={mix(tc, '#000000', 0.35)} /></linearGradient>
        <linearGradient id="lv-gold" x1="0" x2="1"><stop offset="0" stopColor="#fff1b0" /><stop offset=".5" stopColor="#e5a823" /><stop offset="1" stopColor="#9a5d00" /></linearGradient>
        <linearGradient id="lv-leather" x1="0" x2="1"><stop offset="0" stopColor="#4a4a58" /><stop offset=".5" stopColor="#24242e" /><stop offset="1" stopColor="#101016" /></linearGradient>
        <linearGradient id="lv-suit" x1="0" x2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".6" stopColor="#dfe4ef" /><stop offset="1" stopColor="#a8b0c4" /></linearGradient>
      </defs>
      <ellipse cx="60" cy="150" rx="34" ry="5" fill="#000" opacity=".25" />
      <g className="lv-body">
        <path className="lv-arm-l" d="M32 104q-12 12-10 34" stroke={sleeve} strokeWidth="11" strokeLinecap="round" fill="none" />
        <g className={wave ? 'lv-wave' : ''}><path d="M88 104q12 12 10 34" stroke={sleeve} strokeWidth="11" strokeLinecap="round" fill="none" /><circle cx="98" cy="140" r="6" fill={`url(#${u}skin)`} /></g>
        <circle cx="22" cy="140" r="6" fill={`url(#${u}skin)`} />
        <Top id={L.top} c={tc} u={u} />
        <path d="M52 84h16v12q-8 6-16 0z" fill={mix(skin, '#3a1a0a', 0.15)} />
      </g>
      <g className="lv-head">
        {back && <path d={back} fill={`url(#${u}hair)`} stroke={L.hair === 'tresses' ? `url(#${u}hair)` : undefined} strokeWidth={L.hair === 'tresses' ? 9 : undefined} strokeLinecap="round" />}
        {L.hair === 'chignon' && <circle cx="60" cy="16" r="12" fill={`url(#${u}hair)`} />}
        <ellipse cx="29" cy="60" rx="5" ry="7" fill={skin} /><ellipse cx="91" cy="60" rx="5" ry="7" fill={skin} />
        <circle cx="60" cy="56" r="31" fill={`url(#${u}skin)`} />
        <ellipse cx="48" cy="40" rx="10" ry="6" fill="#fff" opacity=".22" transform="rotate(-20 48 40)" />
        <g className="lv-blink">
          <ellipse cx="49" cy="59" rx="4" ry="5.2" fill="#1d1430" /><ellipse cx="71" cy="59" rx="4" ry="5.2" fill="#1d1430" />
          <circle cx="50.4" cy="57.2" r="1.6" fill="#fff" /><circle cx="72.4" cy="57.2" r="1.6" fill="#fff" />
        </g>
        <path d="M44 49q5-3 10 0M66 49q5-3 10 0" stroke={mix(hc, '#000000', 0.3)} strokeWidth="2" strokeLinecap="round" fill="none" />
        <path d="M54 71q6 5 12 0" stroke="#7a2a3a" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <ellipse cx="42" cy="67" rx="5" ry="3" fill="#ff7a9a" opacity=".4" /><ellipse cx="78" cy="67" rx="5" ry="3" fill="#ff7a9a" opacity=".4" />
        {front && <path d={front} fill={`url(#${u}hair)`} />}
        {L.hair === 'boucles' && Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1.05 + (i / 10) * 0.9); return <circle key={i} cx={60 + Math.cos(a) * 30} cy={52 + Math.sin(a) * 30} r={i % 2 ? 9 : 10} fill={`url(#${u}hair)`} />; })}
        <Acc id={L.acc} hair={L.hair} />
      </g>
    </svg>
  );
}

/** The two of us on a little stage (or me alone), with a heart between when we're two. */
export function DuoStage({ me, partner, onEdit }) {
  return (
    <div className="duo-stage" data-testid="duo-stage">
      <div className="ds-floor" aria-hidden="true" />
      <div className="ds-who">
        <figure><Avatar3D look={me.look} size={104} wave label={`Ton avatar`} /><figcaption>Toi</figcaption></figure>
        {partner && <span className="ds-heart" aria-hidden="true">♥</span>}
        {partner && <figure className="mate"><Avatar3D look={partner.look} size={104} label={`L'avatar de ${partner.name}`} /><figcaption data-noi18n>{partner.name}</figcaption></figure>}
      </div>
      {onEdit && <button type="button" className="btn ghost sm ds-edit" onClick={onEdit} data-testid="avatar-edit">Personnaliser mon avatar</button>}
    </div>
  );
}
