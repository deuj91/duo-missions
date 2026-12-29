import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { RARITY } from '../../shared/collection.js';
import { CardArt, hasArt, isScene } from './cardArt.jsx';
import { CardActions, LootBanner, MiniCard, masterOf } from './Cards.jsx';
import { futurOf } from '../../shared/futur.js';
import { ShareBtn } from './ShareBtn.jsx';
import { EventBanner } from './Events.jsx';
import SagaFilm from './SagaFilm.jsx';
import { SagaNudge, WhoHas, TeaserBanner } from './Engage.jsx';
import { TravelSection } from './Travel.jsx';
import { ProfileSheet } from './Themes.jsx';
import { cacheOwnedArt } from './cardPhoto.js';
import { preloadPhotos, usePhotos } from './cardPhoto.js';

const fmt = iso => new Date(iso).toLocaleDateString(document.documentElement.lang || 'fr', { day: 'numeric', month: 'long', year: 'numeric' });
const GEMS = { commune: 1, rare: 2, epique: 3, legendaire: 4 };
const pad = (n, total = 99) => String(n).padStart(String(total).length, '0');

/** A collectible card: a frame in its rarity, the art over the series' colours, the number, the rarity gems.
 *  Found: full colour (holographic shine on rare and up). To find: the back of the card, in its sleeve, with the silhouette. */
function Card({ p, n, total, series, big = false, bare = false, onOpen }) {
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
      className={`pc tcard ${p.r} s-${series}${p.have ? ' have' : ' locked'}${p.secret ? ' secret' : ''}${p.isNew ? ' new' : ''}${big ? ' big' : ''}${p.shiny ? ' shiny' : ''}${p.prism ? ' prism' : ''}${p.limited ? ' limited' : ''}${p.futur ? ' fx' : ''}${bare ? ' bare' : ''}`}
      style={{ '--rc': RARITY[p.r].color }} onPointerMove={tilt} onPointerLeave={rest} onPointerUp={rest}>
      {hidden ? (
        <span className="tc-back" aria-hidden="true">
          <span className={`tc-sil${!p.secret && hasArt(p.id) ? ' art' : ''}`}>{p.secret ? '?' : hasArt(p.id) ? <CardArt id={p.id} sil /> : p.e}</span>
          {!big && <span className="tc-bname">{p.secret ? '???' : p.name}</span>}
          {!p.secret && p.progress && <span className="pc-bar"><i style={{ width: `${(p.progress.cur / p.progress.goal) * 100}%` }} /></span>}
          {p.limited && <span className="tc-when">{p.limited.active ? 'Disponible !' : `Revient le ${new Date(p.limited.opens).toLocaleDateString(document.documentElement.lang || 'fr', { day: 'numeric', month: 'short' })}`}</span>}
          <span className="tc-no">{pad(n, total)}/{total}</span>
        </span>
      ) : (
        <span className="tc-face" aria-hidden="true">
          {p.futur && <span className="tc-ch">{`Chapitre ${futurOf(p.id)?.chapter || ''}`}</span>}
          <span className="tc-top"><b>{p.name}</b><i className="tc-gems">{'◆'.repeat(GEMS[p.r])}</i></span>
          <span className="tc-art"><span className="tc-pat" />{hasArt(p.id) ? <span className={`tc-ill${isScene(p.id) ? ' scene' : ''}`}><CardArt id={p.id} big={!!big} /></span> : <span className="tc-e">{p.e}</span>}</span>
          {p.no && <span className={`tc-ed${p.no <= 10 ? ' first' : ''}`} data-testid="tc-ed">{p.no <= 10 && big ? 'Première édition · ' : ''}{`N° ${p.no}`}</span>}
          {big && !bare && <span className="tc-txt"><small>{RARITY[p.r].name}</small>{p.futur ? futurOf(p.id)?.text : p.how}</span>}
          <span className="tc-foot"><span>{pad(n, total)}/{total}</span><span>{p.limited ? `ÉDITION ${p.edition || ''}`.trim() : p.shiny ? '✦ SHINY' : 'BALISOU'}</span></span>
          {(p.r !== 'commune' || p.prism) && <span className="tc-holo" />}
          {p.prism > 0 && <span className="tc-prism" />}
          {big && (p.r === 'legendaire' || p.prism > 0) && <span className="tc-live" aria-hidden="true"><i /><i /><i /></span>}
          <span className="tc-glare" />
        </span>
      )}
      {p.isNew && <b className="pc-new">Nouveau</b>}
      {!big && p.have && (p.extra > 0 || p.shiny > 0 || p.prism > 0) && <b className={`pc-dup${p.prism ? ' prism' : p.shiny ? ' shiny' : ''}`} aria-hidden="true">{p.prism ? '◈' : p.shiny ? '✦' : ''}{p.extra > 0 ? `×${p.extra + 1}` : ''}</b>}
      {p.limited && !big && <b className="pc-lim" aria-hidden="true">⏳</b>}
    </Tag>
  );
}

const askMotion = () => { try { const D = window.DeviceOrientationEvent; if (D && typeof D.requestPermission === 'function') D.requestPermission().catch(() => {}); } catch { /* not offered here */ } };
function PieceSheet({ c, onClose, showcase = [], onShowcase }) {
  const { p } = c;
  // a found card can be looked at up close: one tap on it shows the painting big (name only), another tap brings it back
  const [zoom, setZoom] = useState(false);
  const canZoom = p.have && !p.secret;
  // the zoomed card leans with the phone (iPhone asks once): the painting and its relief move apart
  useEffect(() => {
    if (!zoom) return undefined;
    const on = e => {
      const el = document.querySelector('.pc-zoom .tcard');
      if (!el || e.gamma == null) return;
      const x = Math.max(-1, Math.min(1, e.gamma / 25)), y = Math.max(-1, Math.min(1, (e.beta - 50) / 25));
      el.style.setProperty('--rx', `${(-y * 8).toFixed(1)}deg`); el.style.setProperty('--ry', `${(x * 9).toFixed(1)}deg`);
      el.style.setProperty('--px', `${(x * 6).toFixed(1)}px`); el.style.setProperty('--py', `${(y * 6).toFixed(1)}px`);
      el.style.setProperty('--mx', `${Math.round(50 + x * 40)}%`); el.style.setProperty('--my', `${Math.round(50 + y * 40)}%`);
    };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  }, [zoom]);
  return createPortal(
    <div className="pc-sheet" role="dialog" aria-modal="true" aria-label={p.secret ? 'Carte secrète' : p.name} onClick={onClose} data-testid="piece-sheet">
      {zoom && (
        <button type="button" className="pc-zoom" onClick={e => { e.stopPropagation(); setZoom(false); }} aria-label="Revenir à la taille normale" data-testid="card-zoom">
          <Card {...c} big bare />
        </button>
      )}
      <div className={`pc-sheet-in${zoom ? ' behind' : ''}`} onClick={e => e.stopPropagation()}>
        {canZoom
          ? <button type="button" className="pc-zoomable" onClick={() => { askMotion(); setZoom(true); }} aria-label={`Agrandir l'image : ${p.name}`} data-testid="card-zoom-open"><Card {...c} big /></button>
          : <Card {...c} big />}
        <h3>{p.secret ? 'Carte secrète' : p.name}</h3>
        <span className="pc-rar" style={{ color: RARITY[p.r].color }}>{RARITY[p.r].name}</span>
        <p>{p.secret ? 'Elle se dévoile quand tu la trouves. Explore Balisou à des moments inattendus…' : p.have ? `Trouvée le ${fmt(p.at)}` : p.how}</p>
        {p.have && p.no && <p className="pc-ed-line" data-testid="pc-ed-line">{`Exemplaire n° ${p.no} sur ${p.owners} dans le monde`}</p>}
        {p.have && (p.extra > 0 || p.shiny > 0 || p.prism > 0) && <p className="muted small">{[p.extra > 0 ? `${p.extra} doublon${p.extra > 1 ? 's' : ''} à échanger` : '', p.shiny > 0 ? `${p.shiny} brillante${p.shiny > 1 ? 's' : ''}` : '', p.prism > 0 ? `${p.prism} prismatique${p.prism > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</p>}
        {!p.have && p.futur && !p.secret && <WhoHas p={p} />}
        {!p.have && p.progress && <div className="pc-prog"><span className="pc-bar big"><i style={{ width: `${(p.progress.cur / p.progress.goal) * 100}%` }} /></span><small>{p.progress.cur} / {p.progress.goal}</small></div>}
        {canZoom && <ShareBtn p={p} />}
        {canZoom && onShowcase && (
          <button type="button" className={`btn ghost show-btn${showcase.includes(p.id) ? ' on' : ''}`} onClick={() => onShowcase(p.id)} data-testid="showcase-toggle">
            {showcase.includes(p.id) ? '★ Dans ma vitrine · retirer' : `☆ Mettre en vitrine (${showcase.length}/3)`}
          </button>
        )}
        <button className="btn" onClick={onClose}>Fermer</button>
      </div>
    </div>, document.body);
}

/** « Ma vitrine »: the 3 cards I'm proudest of (they show on my public profile). */
function Showcase({ ids, all, onOpen }) {
  usePhotos();
  const cards = ids.map(id => all.find(c => c.p.id === id)).filter(Boolean);
  return (
    <section className="showcase" aria-label="Ma vitrine" data-testid="showcase">
      <div className="sc-head"><b>Ma vitrine</b><small>{cards.length ? 'Visible sur ton profil public' : 'Touche une carte puis « Mettre en vitrine »'}</small></div>
      {cards.length > 0 && <div className="sc-row">
        {[0, 1, 2].map(k => {
          const c = cards[k];
          return c ? (
            <button key={c.p.id} type="button" className={`sc-slot ${c.p.r}`} style={{ '--rc': RARITY[c.p.r].color }} onClick={() => onOpen(c)} aria-label={c.p.name}>
              <span className="sc-art">{hasArt(c.p.id) ? <CardArt id={c.p.id} still /> : <i aria-hidden="true">{c.p.e}</i>}</span>
              <b>{c.p.name}</b>
            </button>
          ) : <span key={k} className="sc-slot empty" aria-hidden="true">☆</span>;
        })}
      </div>}
    </section>
  );
}

/** The collectors' board: who among my people has found the most saga cards; a friend brought in = a booster for both. */
function CollectorsBoard({ found }) {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { api('GET', '/collectors').then(setD).catch(() => {}); }, [found]);
  if (!d?.list?.length) return null;
  const me = d.list.find(x => x.me);
  const top = d.list.slice(0, 3);
  const invite = () => { setOpen(false); window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'invite' } })); };
  return (
    <>
      <button type="button" className="coll-board" onClick={() => setOpen(true)} data-testid="collectors">
        <span className="cb-ic" aria-hidden="true">🏆</span>
        <span className="cb-txt">
          <b>{d.list.length > 1 ? `Tu es ${me.rank === 1 ? '1er' : `${me.rank}e`} sur ${d.list.length} collectionneurs` : 'Défie tes proches'}</b>
          <small>{d.list.length > 1 ? top.map(x => `${x.me ? 'Toi' : x.name} ${x.found}`).join(' · ') : 'Invite un ami : un booster offert à chacun'}</small>
        </span>
        <span className="go" aria-hidden="true">›</span>
      </button>
      {open && createPortal(
        <div className="pc-sheet" role="dialog" aria-modal="true" aria-label="Classement des collectionneurs" onClick={() => setOpen(false)}>
          <div className="pc-sheet-in cb-sheet" onClick={e => e.stopPropagation()} data-testid="collectors-sheet">
            <h3>Classement des collectionneurs</h3>
            <ol className="cb-list">
              {d.list.map(x => (
                <li key={x.id} className={x.me ? 'me' : ''}>
                  <span className="cb-rank">{x.rank <= 3 ? ['🥇', '🥈', '🥉'][x.rank - 1] : x.rank}</span>
                  <span className="cb-name">{x.me ? 'Toi' : x.name}</span>
                  <span className="cb-n">{`${x.found}/${d.total}`}{x.legend > 0 && <i>{` · ${x.legend} ★`}</i>}</span>
                </li>
              ))}
            </ol>
            <button className="btn" onClick={invite} data-testid="collectors-invite">🎁 Inviter un ami : un booster chacun</button>
            <button className="btn ghost" onClick={() => setOpen(false)}>Fermer</button>
          </div>
        </div>, document.body)}
    </>
  );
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

/** « L'histoire »: a saga told by the chapters found; the others wait as « ??? ». */
function StorySheet({ s, onClose, onCard }) {
  const got = s.items.filter(p => p.have).length;
  const [film, setFilm] = useState(false);
  return createPortal(
    <div className="pc-sheet story-sheet" role="dialog" aria-modal="true" aria-label={s.name} onClick={onClose} data-testid="story-sheet">
      <div className={`pc-sheet-in st-in s-${s.id}`} onClick={e => e.stopPropagation()}>
        <span className="st-ic" aria-hidden="true">{s.icon}</span>
        <h3>{s.name}</h3>
        {s.synopsis && <p className="st-syn">{s.synopsis}</p>}
        <div className="st-prog"><span className="cv-bar" aria-hidden="true"><i style={{ width: `${(got / s.items.length) * 100}%` }} /></span><small>{`${got} chapitre${got > 1 ? 's' : ''} sur ${s.items.length}`}</small></div>
        <ol className="st-list">
          {s.items.map(p => {
            const f = futurOf(p.id);
            return p.have ? (
              <li key={p.id} className={`st-ch ${p.r}`}><button type="button" onClick={() => onCard(p.id)}><small>{`Chapitre ${f?.chapter}`}</small><b>{p.name}</b><span>{f?.text}</span></button></li>
            ) : <li key={p.id} className="st-ch miss"><small>{`Chapitre ${f?.chapter}`}</small><b>???</b><span>Trouve cette carte pour lire la suite.</span></li>;
          })}
        </ol>
        {got === s.items.length && <p className="st-end">Fin. Tu as reconstitué toute l'histoire.</p>}
        {got === s.items.length
          ? <button className="btn st-film" onClick={() => setFilm(true)} data-testid="film-open">▶ Regarder le film de la saga</button>
          : <p className="muted small st-film-lock">{`🎬 Trouve les ${s.items.length} chapitres pour débloquer le film (${got}/${s.items.length})`}</p>}
        <button className="btn ghost" onClick={onClose}>Fermer</button>
      </div>
      {film && <SagaFilm s={s} onClose={() => setFilm(false)} />}
    </div>, document.body);
}

const PER_PAGE = 9; // 3 × 3 pockets
/** The binder's pages: each series opens with its cover, then its cards, 9 pockets a page. */
function pagesOf(d) {
  const pages = [];
  d.series.forEach((s, si) => {
    const slots = [{ cover: true }, ...s.items];
    const parts = Math.ceil(slots.length / PER_PAGE);
    for (let k = 0; k < parts; k++) pages.push({ s, si, part: k, parts, slots: slots.slice(k * PER_PAGE, (k + 1) * PER_PAGE) });
  });
  return pages;
}

/** The Collection tab: a binder (a series chooser on top), pages turned with a swipe (right to left). */
export default function Collection() {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  const [reveal, setReveal] = useState(null);
  const [page, setPage] = useState(0);
  const [story, setStory] = useState(null);
  const [prof, setProf] = useState(false);
  const [master, setMaster] = useState(null);
  const book = useRef(null);
  const chips = useRef(null);
  const load = fresh => api('GET', `/collection${fresh ? '?fresh=1' : ''}`).then(x0 => {
    // the binder holds only the sagas (the first collections are retired)
    const sagas = x0.series.filter(sr => sr.futur);
    const x = { ...x0, series: sagas, total: sagas.reduce((n, sr) => n + sr.items.length, 0), found: sagas.reduce((n, sr) => n + sr.items.filter(p => p.have).length, 0) };
    setD(x);
    // for the binder without internet: the small paintings of the cards I own, kept on the phone (once per painting)
    cacheOwnedArt(x.series.flatMap(sr => sr.items.filter(p => p.have).map(p => p.id)));
    const news = cardsOf(x).filter(c => c.p.isNew);
    if (news.length) setReveal(news.slice(0, 12));
  }).catch(() => setD({ series: [], found: 0, total: 0 }));
  useEffect(() => { load(true); const r = () => load(true); window.addEventListener('dm-collect', r); return () => window.removeEventListener('dm-collect', r); }, []);
  // the pages bend as they turn
  const onScroll = () => {
    const el = book.current;
    if (!el) return;
    const w = el.clientWidth, pos = Math.abs(el.scrollLeft / w);
    const rtl = getComputedStyle(el).direction === 'rtl';
    const near = Math.floor(pos);
    [near, near + 1].forEach(i => {
      const pg = el.children[i];
      if (!pg) return;
      const raw = i - pos, off = Math.abs(raw) >= 1 ? 0 : raw, a = Math.abs(off), side = (rtl ? -1 : 1) * Math.sign(off);
      pg.style.setProperty('--rot', `${(-side * a * 38).toFixed(1)}deg`); // turning around the binder's spine
      pg.style.setProperty('--ox', side > 0 ? '0%' : '100%');
      pg.style.setProperty('--sc', (1 - a * 0.06).toFixed(3));
      pg.style.setProperty('--sh', (a * 0.55).toFixed(2));
    });
    [near - 1, near + 2].forEach(i => { const pg = el.children[i]; if (pg) { pg.style.setProperty('--rot', '0deg'); pg.style.setProperty('--sc', '1'); pg.style.setProperty('--sh', '0'); } });
    const cur = Math.round(pos);
    if (cur !== page) setPage(cur);
  };
  useEffect(() => { onScroll(); }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const pages = d ? pagesOf(d) : [];
  const curSeries = pages[page]?.si ?? 0;
  const photos = usePhotos();
  // the paintings of the nearby pages first, then the whole open series, then the next one: turning a page shows them at once
  useEffect(() => {
    if (!pages.length || !photos.size) return undefined;
    const idsOf = list => list.flatMap(pg => pg.slots.filter(x => !x.cover && !x.secret).map(x => x.id));
    preloadPhotos(idsOf(pages.slice(Math.max(0, page - 2), page + 3)));
    const t = setTimeout(() => preloadPhotos(idsOf(pages.filter(pg => pg.si === curSeries || pg.si === curSeries + 1))), 400);
    return () => clearTimeout(t);
  }, [page, curSeries, photos.size, d]); // eslint-disable-line react-hooks/exhaustive-deps
  // the chip of the open series stays in view
  useEffect(() => {
    const c = chips.current?.querySelector('[aria-current="true"]');
    if (c && chips.current) { const box = chips.current; box.scrollTo({ left: c.offsetLeft - box.clientWidth / 2 + c.clientWidth / 2, behavior: 'smooth' }); }
  }, [curSeries, d]);
  const go = (i, smooth = true) => { const el = book.current; if (!el) return; const rtl = getComputedStyle(el).direction === 'rtl'; el.scrollTo({ left: (rtl ? -1 : 1) * i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' }); };
  const goSeries = si => { const i = pages.findIndex(p => p.si === si); if (i >= 0) go(i, Math.abs(i - page) <= 2); };
  const seen = () => { setReveal(null); api('POST', '/collection/seen', {}).then(() => { window.dispatchEvent(new Event('dm-collect-seen')); load(false); }).catch(() => {}); };
  // my showcase: up to 3 cards, on my public profile (the oldest one makes room for a new one)
  const toggleShow = async id => {
    const cur = d.showcase || [];
    const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id].slice(-3);
    setD(x => ({ ...x, showcase: next }));
    try { await api('PUT', '/showcase', { ids: next }); } catch { load(false); }
  };
  if (!d) return <div className="collection loading" data-testid="collection"><p className="muted">Chargement…</p></div>;
  const pct = d.total ? Math.round((d.found / d.total) * 100) : 0;
  const all = cardsOf(d);
  const byId = new Map(all.map(c => [c.p.id, c]));
  const cur = pages[page];
  return (
    <div className="collection" data-testid="collection">
      <div className="binder">
        <span className="bd-rings" aria-hidden="true"><i /><i /><i /></span>
        <div className="bd-book" ref={book} onScroll={onScroll} data-noswipe role="region" aria-roledescription="classeur" aria-label="Classeur, glisse pour tourner les pages" data-testid="binder">
          {pages.map((pg, i) => {
            const { s } = pg, got = s.items.filter(p => p.have).length, full = got === s.items.length, live = Math.abs(i - page) <= 2;
            return (
              <section key={`${s.id}-${pg.part}`} className={`bd-page col-sec s-${s.id}${full ? ' full' : ''}${i === page ? ' cur' : ''}${s.futur ? ' fx' : ''}`} aria-label={`${s.name}, page ${pg.part + 1} sur ${pg.parts}`} aria-hidden={i === page ? undefined : 'true'} data-testid="binder-page">
                <div className="bd-grid">
                  {pg.slots.map((x, k) => !live ? <span key={k} className="tcard ghost" aria-hidden="true" />
                    : x.cover && s.futur && (d.rewards || []).includes(s.id) ? (
                      <button key="cover" type="button" className="bd-master" onClick={() => setMaster(s)} aria-label={`Ta carte de Maître : ${masterOf(s).name}`} data-testid="master-pocket"><MiniCard c={masterOf(s)} small /></button>
                    ) : x.cover ? (
                      <div key="cover" className={`tcard cover s-${s.id}${s.futur ? ' fx' : ''}`} {...(s.futur ? { role: 'button', tabIndex: 0, onClick: () => setStory(s), onKeyDown: e => e.key === 'Enter' && setStory(s), 'aria-label': `${s.name} : lire l'histoire`, 'data-testid': 'story-open' } : {})}>
                        <span className="cv-ic" aria-hidden="true">{s.icon}</span>
                        <b>{s.name}</b>
                        <span className="cv-n">{got}<small>/{s.items.length}</small></span>
                        <span className="cv-bar" aria-hidden="true"><i style={{ width: `${(got / s.items.length) * 100}%` }} /></span>
                        {full && <span className="cv-done">Complète</span>}
                        {s.futur && !full && s.items.length - got <= 5 && <span className="cv-near">{`Plus que ${s.items.length - got}`}</span>}
                        {s.futur && <span className="cv-read">Lire l'histoire</span>}
                      </div>
                    ) : <Card key={x.id} {...byId.get(x.id)} onOpen={() => setOpen(byId.get(x.id))} />)}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <nav className="bd-nav" aria-label="Pages du classeur">
        <button type="button" className="bd-arrow" onClick={() => go(page - 1)} disabled={page === 0} aria-label="Page précédente">‹</button>
        <p className="bd-title" aria-live="polite" data-testid="bd-title">{cur ? (cur.parts > 1 ? `${cur.s.name} · ${cur.part + 1}/${cur.parts}` : cur.s.name) : ''}</p>
        <button type="button" className="bd-arrow" onClick={() => go(page + 1)} disabled={page >= pages.length - 1} aria-label="Page suivante">›</button>
      </nav>
      <nav className="bd-series" ref={chips} aria-label="Séries du classeur" data-testid="bd-series">
        {d.series.map((s, si) => {
          const got = s.items.filter(p => p.have).length, full = got === s.items.length;
          return (
            <button key={s.id} type="button" className={`bd-chip s-${s.id}${si === curSeries ? ' on' : ''}${full ? ' full' : ''}${s.futur ? ' fx' : ''}`} onClick={() => goSeries(si)} aria-current={si === curSeries ? 'true' : undefined} data-testid="bd-chip">
              <span aria-hidden="true">{s.icon}</span><b>{s.name}</b><small>{got}/{s.items.length}</small>
            </button>
          );
        })}
      </nav>
      <header className="col-h">
        <div className="col-ring" style={{ '--p': pct }} aria-hidden="true"><b>{pct}%</b></div>
        <div>
          <h2>Mon classeur</h2>
          <p className="col-count">{`${d.found} carte${d.found > 1 ? 's' : ''} sur ${d.total}`}</p>
          <div className="col-seals" aria-label={`${(d.rewards || []).length} saga${(d.rewards || []).length > 1 ? 's' : ''} complétée${(d.rewards || []).length > 1 ? 's' : ''} sur ${d.series.length}`} data-testid="col-seals">
            {d.series.map((sr, si) => <button key={sr.id} type="button" className={`seal${(d.rewards || []).includes(sr.id) ? ' on' : ''}`} onClick={() => ((d.rewards || []).includes(sr.id) ? setMaster(sr) : goSeries(si))} title={sr.name} aria-label={`${sr.name}${(d.rewards || []).includes(sr.id) ? ' : complétée' : ''}`}><span aria-hidden="true">{sr.icon}</span></button>)}
          </div>
          <small className="muted">Joue, sors, ouvre des boosters, échange tes doubles… et complète chaque série.</small>
          <button type="button" className="col-share" onClick={() => setProf(true)} data-testid="collector-share">Partager mon profil collectionneur</button>
        </div>
      </header>
      {window.__looveAdmin && d.found < d.total && (
        <button type="button" className="btn ghost sm col-admin" data-testid="admin-unlock"
          onClick={() => api('POST', '/admin/unlock-cards', {}).then(() => load(false)).catch(e => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t: e.message, k: 'bad' } })))}>
          Admin : débloquer toutes les cartes
        </button>
      )}
      <EventBanner />
      <SagaNudge data={d} onGo={goSeries} onClaimed={() => load(false)} />
      <CardActions onChange={() => load(false)} />
      <LootBanner onClaimed={() => load(false)} />
      <Showcase ids={d.showcase || []} all={all} onOpen={setOpen} />
      <TravelSection onClaimed={() => load(false)} />
      <TeaserBanner />
      <CollectorsBoard found={d?.series?.filter(x => x.futur).reduce((n, x) => n + x.items.filter(p => p.have).length, 0)} />
      {master && createPortal(
        <div className="pc-zoom ms-zoom" role="dialog" aria-modal="true" aria-label="Carte de Maître" onClick={() => setMaster(null)} data-testid="master-zoom">
          <MiniCard c={masterOf(master)} />
          <p className="ms-cap">{`Saga complétée : ${master.name}`}<small>Touche pour fermer</small></p>
        </div>, document.body)}
      {open && <PieceSheet c={open} onClose={() => setOpen(null)} showcase={d.showcase || []} onShowcase={toggleShow} />}
      {story && <StorySheet s={d.series.find(x => x.id === story.id) || story} onClose={() => setStory(null)} onCard={id => { const c = byId.get(id); if (c) setOpen(c); }} />}
      {reveal && <Reveal list={reveal} onDone={seen} />}
      {prof && <ProfileSheet me={{ name: d.me || '' }} onClose={() => setProf(false)} />}
    </div>
  );
}
// every card with its number in the whole collection and its series
function cardsOf(d) {
  let n = 0;
  const total = d.series.reduce((a, s) => a + s.items.length, 0);
  return d.series.flatMap(s => s.items.map(p => ({ p, n: ++n, total, series: s.id })));
}
