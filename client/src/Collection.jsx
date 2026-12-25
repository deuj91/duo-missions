import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { RARITY } from '../../shared/collection.js';
import { CardArt, hasArt, isScene } from './cardArt.jsx';
import { CardActions, LimitedBanner } from './Cards.jsx';

const fmt = iso => new Date(iso).toLocaleDateString(document.documentElement.lang || 'fr', { day: 'numeric', month: 'long', year: 'numeric' });
const GEMS = { commune: 1, rare: 2, epique: 3, legendaire: 4 };
const pad = n => String(n).padStart(2, '0');

/** A collectible card: a frame in its rarity, the art over the series' colours, the number, the rarity gems.
 *  Found: full colour (holographic shine on rare and up). To find: the back of the card, in its sleeve, with the silhouette. */
function Card({ p, n, total, series, big = false, onOpen }) {
  const ref = useRef(null);
  const hidden = !p.have;
  // a big card leans towards the finger and its foil follows
  const tilt = e => {
    if (!big || !ref.current) return;
    const r = ref.current.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    ref.current.style.setProperty('--mx', `${Math.round(x * 100)}%`); ref.current.style.setProperty('--my', `${Math.round(y * 100)}%`);
    ref.current.style.setProperty('--rx', `${((0.5 - y) * 16).toFixed(1)}deg`); ref.current.style.setProperty('--ry', `${((x - 0.5) * 18).toFixed(1)}deg`);
    ref.current.style.setProperty('--px', `${((x - 0.5) * 10).toFixed(1)}px`); ref.current.style.setProperty('--py', `${((y - 0.5) * 10).toFixed(1)}px`);
  };
  const rest = () => { if (ref.current) { ['--rx', '--ry'].forEach(k => ref.current.style.setProperty(k, '0deg')); ['--px', '--py'].forEach(k => ref.current.style.setProperty(k, '0px')); } };
  const label = p.secret ? 'Carte secrète, encore cachée' : `${p.name}, ${RARITY[p.r].name}${p.have ? ', trouvée' : `, à trouver : ${p.how}`}`;
  const Tag = big ? 'div' : 'button';
  return (
    <Tag ref={ref} {...(big ? { role: 'img' } : { type: 'button', onClick: () => onOpen?.(p) })} aria-label={label} data-testid="piece"
      className={`pc tcard ${p.r} s-${series}${p.have ? ' have' : ' locked'}${p.secret ? ' secret' : ''}${p.isNew ? ' new' : ''}${big ? ' big' : ''}${p.shiny ? ' shiny' : ''}${p.limited ? ' limited' : ''}`}
      style={{ '--rc': RARITY[p.r].color }} onPointerMove={tilt} onPointerLeave={rest} onPointerUp={rest}>
      {hidden ? (
        <span className="tc-back" aria-hidden="true">
          <span className={`tc-sil${!p.secret && hasArt(p.id) ? ' art' : ''}`}>{p.secret ? '?' : hasArt(p.id) ? <CardArt id={p.id} sil /> : p.e}</span>
          {!big && <span className="tc-bname">{p.secret ? '???' : p.name}</span>}
          {!p.secret && p.progress && <span className="pc-bar"><i style={{ width: `${(p.progress.cur / p.progress.goal) * 100}%` }} /></span>}
          {p.limited && <span className="tc-when">{p.limited.active ? 'Disponible !' : `Revient le ${new Date(p.limited.opens).toLocaleDateString(document.documentElement.lang || 'fr', { day: 'numeric', month: 'short' })}`}</span>}
          <span className="tc-no">{pad(n)}/{total}</span>
        </span>
      ) : (
        <span className="tc-face" aria-hidden="true">
          <span className="tc-top"><b>{p.name}</b><i className="tc-gems">{'◆'.repeat(GEMS[p.r])}</i></span>
          <span className="tc-art"><span className="tc-pat" />{hasArt(p.id) ? <span className={`tc-ill${isScene(p.id) ? ' scene' : ''}`}><CardArt id={p.id} /></span> : <span className="tc-e">{p.e}</span>}</span>
          {big && <span className="tc-txt"><small>{RARITY[p.r].name}</small>{p.how}</span>}
          <span className="tc-foot"><span>{pad(n)}/{total}</span><span>{p.limited ? `ÉDITION ${p.edition || ''}`.trim() : p.shiny ? '✦ SHINY' : 'LOOVE'}</span></span>
          {p.r !== 'commune' && <span className="tc-holo" />}
          <span className="tc-glare" />
        </span>
      )}
      {p.isNew && <b className="pc-new">Nouveau</b>}
      {!big && p.have && (p.extra > 0 || p.shiny > 0) && <b className={`pc-dup${p.shiny ? ' shiny' : ''}`} aria-hidden="true">{p.shiny ? '✦' : ''}{p.extra > 0 ? `×${p.extra + 1}` : ''}</b>}
      {p.limited && !big && <b className="pc-lim" aria-hidden="true">⏳</b>}
    </Tag>
  );
}

function PieceSheet({ c, onClose }) {
  const { p } = c;
  return createPortal(
    <div className="pc-sheet" role="dialog" aria-modal="true" aria-label={p.secret ? 'Carte secrète' : p.name} onClick={onClose} data-testid="piece-sheet">
      <div className="pc-sheet-in" onClick={e => e.stopPropagation()}>
        <Card {...c} big />
        <h3>{p.secret ? 'Carte secrète' : p.name}</h3>
        <span className="pc-rar" style={{ color: RARITY[p.r].color }}>{RARITY[p.r].name}</span>
        <p>{p.secret ? 'Elle se dévoile quand tu la trouves. Explore Loove à des moments inattendus…' : p.have ? `Trouvée le ${fmt(p.at)}` : p.how}</p>
        {p.have && (p.extra > 0 || p.shiny > 0) && <p className="muted small">{[p.extra > 0 ? `${p.extra} doublon${p.extra > 1 ? 's' : ''} à échanger` : '', p.shiny > 0 ? `${p.shiny} brillante${p.shiny > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</p>}
        {!p.have && p.progress && <div className="pc-prog"><span className="pc-bar big"><i style={{ width: `${(p.progress.cur / p.progress.goal) * 100}%` }} /></span><small>{p.progress.cur} / {p.progress.goal}</small></div>}
        <button className="btn" onClick={onClose}>Fermer</button>
      </div>
    </div>, document.body);
}

/** « Nouvelle carte ! »: each new card flips in, one after the other. */
function Reveal({ list, onDone }) {
  const [i, setI] = useState(0);
  const c = list[i];
  if (!c) return null;
  const { p } = c;
  return createPortal(
    <div className="pc-reveal" role="dialog" aria-modal="true" aria-label="Nouvelle carte" data-testid="reveal">
      <div className="pc-rays" aria-hidden="true" style={{ '--rc': RARITY[p.r].color }} />
      <div className="pc-rev-in" key={p.id}>
        <small>Nouvelle carte !</small>
        <Card {...c} big />
        <span className="pc-rar" style={{ color: RARITY[p.r].color }}>{RARITY[p.r].name}</span>
        <button className="btn" autoFocus onClick={() => (i + 1 < list.length ? setI(i + 1) : onDone())} data-testid="reveal-next">{i + 1 < list.length ? `Suivante (${i + 2}/${list.length})` : 'Dans le classeur !'}</button>
      </div>
    </div>, document.body);
}

/** The Collection tab: a binder, one page per series, turned with a swipe (right to left). */
export default function Collection() {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const [reveal, setReveal] = useState(null);
  const [page, setPage] = useState(0);
  const book = useRef(null);
  const load = fresh => api('GET', `/collection${fresh ? '?fresh=1' : ''}`).then(x => {
    setD(x);
    const news = cardsOf(x).filter(c => c.p.isNew);
    if (news.length) setReveal(news);
  }).catch(() => setD({ series: [], found: 0, total: 0 }));
  useEffect(() => { load(true); const r = () => load(true); window.addEventListener('dm-collect', r); return () => window.removeEventListener('dm-collect', r); }, []);
  // the pages bend as they turn
  const onScroll = () => {
    const el = book.current;
    if (!el) return;
    const w = el.clientWidth, pos = el.scrollLeft / w;
    const rtl = getComputedStyle(el).direction === 'rtl';
    el.querySelectorAll('.bd-page').forEach((pg, i) => { // only the two pages being turned bend
      const raw = i - Math.abs(pos), off = Math.abs(raw) >= 1 ? 0 : raw, a = Math.abs(off), side = (rtl ? -1 : 1) * Math.sign(off);
      pg.style.setProperty('--rot', `${(-side * a * 38).toFixed(1)}deg`); // turning around the binder's spine
      pg.style.setProperty('--ox', side > 0 ? '0%' : '100%');
      pg.style.setProperty('--sc', (1 - a * 0.06).toFixed(3));
      pg.style.setProperty('--sh', (a * 0.55).toFixed(2));
    });
    const cur = Math.round(Math.abs(pos));
    if (cur !== page) setPage(cur);
  };
  useEffect(() => { onScroll(); }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = i => { const el = book.current; if (!el) return; const rtl = getComputedStyle(el).direction === 'rtl'; el.scrollTo({ left: (rtl ? -1 : 1) * i * el.clientWidth, behavior: 'smooth' }); };
  const seen = () => { setReveal(null); api('POST', '/collection/seen', {}).then(() => { window.dispatchEvent(new Event('dm-collect-seen')); load(false); }).catch(() => {}); };
  if (!d) return <div className="collection loading" data-testid="collection"><p className="muted">Chargement…</p></div>;
  const pct = d.total ? Math.round((d.found / d.total) * 100) : 0;
  const all = cardsOf(d);
  return (
    <div className="collection" data-testid="collection">
      <header className="col-h">
        <div className="col-ring" style={{ '--p': pct }} aria-hidden="true"><b>{pct}%</b></div>
        <div>
          <h2>Mon classeur</h2>
          <p className="col-count">{`${d.found} carte${d.found > 1 ? 's' : ''} sur ${d.total}`}</p>
          <small className="muted">Joue, sors, parle à tes proches, ouvre Loove aux bons moments… et complète chaque page.</small>
        </div>
      </header>
      <CardActions onChange={() => load(false)} />
      <LimitedBanner data={d} onClaimed={() => load(false)} />
      <div className="binder">
        <span className="bd-rings" aria-hidden="true"><i /><i /><i /></span>
        <div className="bd-book" ref={book} onScroll={onScroll} data-noswipe role="region" aria-roledescription="classeur" aria-label="Classeur, glisse pour tourner les pages" data-testid="binder">
          {d.series.map((s, si) => {
            const got = s.items.filter(p => p.have).length, full = got === s.items.length;
            return (
              <section key={s.id} className={`bd-page col-sec s-${s.id}${full ? ' full' : ''}${si === page ? ' cur' : ''}`} aria-label={`Page ${si + 1} : ${s.name}, ${got} sur ${s.items.length}`} data-testid="binder-page">
                <div className="bd-grid">
                  <div className={`tcard cover s-${s.id}`}>
                    <span className="cv-ic" aria-hidden="true">{s.icon}</span>
                    <b>{s.name}</b>
                    <span className="cv-n">{got}<small>/{s.items.length}</small></span>
                    <span className="cv-bar" aria-hidden="true"><i style={{ width: `${(got / s.items.length) * 100}%` }} /></span>
                    {full && <span className="cv-done">Complète</span>}
                  </div>
                  {s.items.map(p => { const c = all.find(x => x.p.id === p.id); return <Card key={p.id} {...c} onOpen={() => setOpen(c)} />; })}
                </div>
                <span className="bd-folio" aria-hidden="true">{si + 1}/{d.series.length}</span>
              </section>
            );
          })}
        </div>
      </div>
      <nav className="bd-nav" aria-label="Pages du classeur">
        <button type="button" className="bd-arrow" onClick={() => go(page - 1)} disabled={page === 0} aria-label="Page précédente">‹</button>
        <div className="bd-tabs">
          {d.series.map((s, i) => {
            const got = s.items.filter(p => p.have).length;
            return <button key={s.id} type="button" className={`bd-tab${i === page ? ' on' : ''}${got === s.items.length ? ' full' : ''}`} onClick={() => go(i)} aria-label={`${s.name}, ${got} sur ${s.items.length}`} aria-current={i === page ? 'page' : undefined}>{s.icon}</button>;
          })}
        </div>
        <button type="button" className="bd-arrow" onClick={() => go(page + 1)} disabled={page >= d.series.length - 1} aria-label="Page suivante">›</button>
      </nav>
      <p className="bd-title" aria-live="polite">{d.series[page]?.name}</p>
      <div className="col-rar" aria-label="Raretés">{Object.entries(RARITY).map(([k, r]) => <span key={k} style={{ '--rc': r.color }}><i aria-hidden="true">{'◆'.repeat(GEMS[k])}</i>{r.name}</span>)}</div>
      {open && <PieceSheet c={open} onClose={() => setOpen(null)} />}
      {reveal && <Reveal list={reveal} onDone={seen} />}
    </div>
  );
}
// every card with its number in the whole collection and its series
function cardsOf(d) {
  let n = 0;
  const total = d.series.reduce((a, s) => a + s.items.length, 0);
  return d.series.flatMap(s => s.items.map(p => ({ p, n: ++n, total, series: s.id })));
}
