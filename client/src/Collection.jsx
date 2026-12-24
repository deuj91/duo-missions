import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { RARITY } from '../../shared/collection.js';

const fmt = iso => new Date(iso).toLocaleDateString(document.documentElement.lang || 'fr', { day: 'numeric', month: 'long', year: 'numeric' });

/** One piece: found (glowing in its rarity colour), still to find (a dark silhouette, with progress) or secret (« ? »). */
function Piece({ p, onOpen, big = false }) {
  const col = RARITY[p.r]?.color || '#9aa3c7';
  return (
    <button type="button" className={`pc ${p.r}${p.have ? ' have' : ' locked'}${p.secret ? ' secret' : ''}${p.isNew ? ' new' : ''}${big ? ' big' : ''}`} style={{ '--rc': col }}
      onClick={() => onOpen?.(p)} aria-label={p.secret ? 'Pièce secrète, encore cachée' : `${p.name}, ${RARITY[p.r].name}${p.have ? ', trouvée' : `, à trouver : ${p.how}`}`} data-testid="piece">
      <span className="pc-art" aria-hidden="true">{p.secret ? '?' : p.e}</span>
      {!big && <span className="pc-name">{p.secret ? '???' : p.name}</span>}
      {!big && !p.have && p.progress && <span className="pc-bar" aria-hidden="true"><i style={{ width: `${(p.progress.cur / p.progress.goal) * 100}%` }} /></span>}
      {p.isNew && <b className="pc-new">Nouveau</b>}
    </button>
  );
}

function PieceSheet({ p, onClose }) {
  return createPortal(
    <div className="pc-sheet" role="dialog" aria-modal="true" aria-label={p.secret ? 'Pièce secrète' : p.name} onClick={onClose} data-testid="piece-sheet">
      <div className="pc-sheet-in" onClick={e => e.stopPropagation()}>
        <Piece p={p} big />
        <h3>{p.secret ? 'Pièce secrète' : p.name}</h3>
        <span className="pc-rar" style={{ color: RARITY[p.r].color }}>{RARITY[p.r].name}</span>
        <p>{p.secret ? 'Elle se dévoile quand tu la trouves. Explore Loove à des moments inattendus…' : p.have ? `Trouvée le ${fmt(p.at)}` : p.how}</p>
        {!p.have && p.progress && <div className="pc-prog"><span className="pc-bar big"><i style={{ width: `${(p.progress.cur / p.progress.goal) * 100}%` }} /></span><small>{p.progress.cur} / {p.progress.goal}</small></div>}
        {p.have && !p.secret && <p className="muted small">Comment : {p.how}</p>}
        <button className="btn" onClick={onClose}>Fermer</button>
      </div>
    </div>, document.body);
}

/** « Nouvelle pièce ! »: each new piece flips in, one after the other. */
function Reveal({ list, onDone }) {
  const [i, setI] = useState(0);
  const p = list[i];
  if (!p) return null;
  return createPortal(
    <div className="pc-reveal" role="dialog" aria-modal="true" aria-label="Nouvelle pièce" data-testid="reveal">
      <div className="pc-rays" aria-hidden="true" style={{ '--rc': RARITY[p.r].color }} />
      <div className="pc-rev-in" key={p.id}>
        <small>Nouvelle pièce !</small>
        <Piece p={p} big />
        <h3>{p.name}</h3>
        <span className="pc-rar" style={{ color: RARITY[p.r].color }}>{RARITY[p.r].name}</span>
        <p>{p.how}</p>
        <button className="btn" autoFocus onClick={() => (i + 1 < list.length ? setI(i + 1) : onDone())} data-testid="reveal-next">{i + 1 < list.length ? `Suivante (${i + 2}/${list.length})` : 'Super !'}</button>
      </div>
    </div>, document.body);
}

/** The Collection tab. */
export default function Collection() {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const [reveal, setReveal] = useState(null);
  const load = fresh => api('GET', `/collection${fresh ? '?fresh=1' : ''}`).then(x => {
    setD(x);
    const news = x.series.flatMap(s => s.items).filter(p => p.isNew);
    if (news.length) setReveal(news);
  }).catch(() => setD({ series: [], found: 0, total: 0 }));
  useEffect(() => { load(true); const r = () => load(true); window.addEventListener('dm-collect', r); return () => window.removeEventListener('dm-collect', r); }, []);
  const seen = () => { setReveal(null); api('POST', '/collection/seen', {}).then(() => { window.dispatchEvent(new Event('dm-collect-seen')); load(false); }).catch(() => {}); };
  if (!d) return <div className="collection loading" data-testid="collection"><p className="muted">Chargement…</p></div>;
  const pct = d.total ? Math.round((d.found / d.total) * 100) : 0;
  return (
    <div className="collection" data-testid="collection">
      <header className="col-h">
        <div className="col-ring" style={{ '--p': pct }} aria-hidden="true"><b>{pct}%</b></div>
        <div>
          <h2>Ma collection</h2>
          <p className="col-count">{`${d.found} pièce${d.found > 1 ? 's' : ''} sur ${d.total}`}</p>
          <small className="muted">Joue, sors, parle à tes proches, ouvre Loove aux bons moments… et trouve-les toutes.</small>
        </div>
      </header>
      {d.series.map(s => {
        const n = s.items.filter(p => p.have).length;
        return (
          <section key={s.id} className={`col-sec${n === s.items.length ? ' full' : ''}`} aria-label={`${s.name}, ${n} sur ${s.items.length}`}>
            <h3><span aria-hidden="true">{s.icon}</span>{s.name}<small>{n}/{s.items.length}</small></h3>
            <div className="col-grid">{s.items.map(p => <Piece key={p.id} p={p} onOpen={setOpen} />)}</div>
          </section>
        );
      })}
      <div className="col-rar" aria-label="Raretés">{Object.entries(RARITY).map(([k, r]) => <span key={k} style={{ '--rc': r.color }}><i aria-hidden="true" />{r.name}</span>)}</div>
      {open && <PieceSheet p={open} onClose={() => setOpen(null)} />}
      {reveal && <Reveal list={reveal} onDone={seen} />}
    </div>
  );
}
