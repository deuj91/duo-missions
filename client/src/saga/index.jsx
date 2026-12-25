/* A saga card's painting: the scene of its chapter (light, land, particles) and its subject. */
import { seeded } from '../../../shared/futur.js';
import { sagaCard } from '../../../shared/sagas.js';
import { PAL, Sky, Rays, Land, Particles, Finish, LG, RG, F, mix } from './kit.jsx';
import { subjectA } from './subjectsA.jsx';
import { subjectB } from './subjectsB.jsx';

const RAR = { commune: 0, rare: 1, epique: 2, legendaire: 3 };

export function sagaArt(id) {
  const p = sagaCard(id);
  if (!p) return null;
  return u => {
    const R = seeded(`saga:${id}`);
    const [time, land, part] = p.scene.split(' ');
    const P = PAL[time] || PAL.nuit;
    const accent = p.saga.color;
    const [fam, v] = p.subject.split('.');
    const glowColor = mix(P.light[3], accent, 0.45);
    const c = { u, P, dark: P.dark, rim: P.rim, accent, glowColor, sil: F(u, 'sil'), silDark: F(u, 'sild') };
    const subject = subjectB(fam, v, c, R) || subjectA(fam, v, c, R);
    const rar = RAR[p.r];
    return (<>
      <defs>
        <LG u={u} id="sil" stops={[[0, mix(P.dark, P.rim, 0.22)], [0.6, P.dark], [1, mix(P.dark, '#000000', 0.4)]]} x1={P.light[1] > 50 ? 1 : 0} y1={0} x2={P.light[1] > 50 ? 0 : 1} y2={1} />
        <LG u={u} id="sild" stops={[[0, '#2a0a3a'], [1, '#05010a']]} />
        <RG u={u} id="leg" stops={[[0.55, '#ffd75e', 0], [0.85, '#ffd75e', 0.35], [1, '#ffd75e', 0]]} />
      </defs>
      <g className="art-bg"><Sky u={u} P={P} R={R} accent={accent} /></g>
      <Rays u={u} P={P} R={R} />
      <Land u={u} P={P} R={R} kind={land} accent={accent} />
      {P.fog || part === 'brume' ? <Finish u={u} P={P} accent={accent} fog /> : null}
      <g className="art-float">{subject}</g>
      {part && part !== 'brume' && <Particles R={R} kind={part} P={P} accent={accent} />}
      {rar >= 3 && <circle className="art-glow" cx="50" cy="46" r="48" fill={F(u, 'leg')} />}
      <Finish u={u} P={P} accent={accent} />
    </>);
  };
}
