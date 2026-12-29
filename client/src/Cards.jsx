import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, sharedAudio, store } from './lib.js';
import { startTilt } from './tilt.js';
import { Sheet } from './ui.jsx';
import { RARITY } from '../../shared/collection.js';
import { TITLES } from '../../shared/cards.js';
import { CardArt, hasArt } from './cardArt.jsx';
import { ShareBtn } from './ShareBtn.jsx';
import { futurOf } from '../../shared/futur.js';
import { GoldenBanner, DuoTile } from './Engage.jsx';

const toast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
const GEMS = { commune: 1, rare: 2, epique: 3, legendaire: 4 };
const left = iso => { const ms = new Date(iso) - Date.now(); if (ms <= 0) return 'bientôt'; const h = Math.floor(ms / 3600e3), m = Math.floor(ms / 60e3) % 60; return h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : h ? `${h} h ${m} min` : `${m} min`; };

/** A card shown big in the booster or the chest (same look as the binder's). */
export function MiniCard({ c, flip = false, small = false }) {
  if (c.master) return <MasterFace c={c} small={small} flip={flip} />;
  const fx = c.id?.startsWith('f-');
  const series = c.series || futurOf(c.id)?.series || 'debuts';
  return (
    <div className={`tcard ${small ? 'mini' : 'big'} have ${c.r} s-${series}${c.shiny ? ' shiny' : ''}${c.prism ? ' prism' : ''}${flip ? ' flipin' : ''}${fx ? ' fx' : ''}`} style={{ '--rc': RARITY[c.r].color }} role="img" aria-label={`${c.name}, ${RARITY[c.r].name}${c.prism ? ', prismatique' : c.shiny ? ', brillante' : ''}`}>
      <span className="tc-face" aria-hidden="true">
        {fx && <span className="tc-ch">{`Chapitre ${futurOf(c.id)?.chapter || ''}`}</span>}
        <span className="tc-top"><b>{c.name}</b><i className="tc-gems">{'◆'.repeat(GEMS[c.r])}</i></span>
        <span className="tc-art"><span className="tc-pat" />{hasArt(c.id) ? <span className="tc-ill scene"><CardArt id={c.id} big={!small} /></span> : <span className="tc-e">{c.e}</span>}</span>
        {c.no && !small && <span className={`tc-ed${c.no <= 10 ? ' first' : ''}`}>{c.no === 1 ? '1ʳᵉ au monde' : `N° ${c.no}`}</span>}
        {!small && <span className="tc-txt"><small>{RARITY[c.r].name}{c.prism ? ' · prismatique' : c.shiny ? ' · brillante' : ''}</small>{fx ? futurOf(c.id)?.text : c.isNew ? 'Nouvelle dans ton classeur' : 'Doublon : à échanger avec tes proches'}</span>}
        <span className="tc-foot"><span>{c.prism ? '◈ PRISME' : c.shiny ? '✦ SHINY' : ''}</span><span>{c.isNew ? 'NOUVELLE' : 'BALISOU'}</span></span>
        {(c.r !== 'commune' || c.prism) && <span className="tc-holo" />}{c.prism && <span className="tc-prism" />}{!small && (c.r === 'legendaire' || c.prism) && <span className="tc-live" aria-hidden="true"><i /><i /><i /></span>}<span className="tc-glare" />
      </span>
    </div>
  );
}

/** The Master's card of a saga: secret, only for who completes it — its legendary painting in a golden prismatic frame. */
export function masterOf(s) {
  const leg = [...s.items].reverse().find(p => p.r === 'legendaire') || s.items[s.items.length - 1];
  const t = TITLES.find(x => x.saga === s.id);
  return { id: leg.id, master: true, saga: s.id, sagaName: s.name, icon: s.icon, name: t?.name || `Maître · ${s.name}`, r: 'legendaire', prism: true, e: s.icon };
}
function MasterFace({ c, small, flip }) {
  return (
    <div className={`tcard ${small ? 'mini' : 'big'} have legendaire prism master fx s-${c.saga}${flip ? ' flipin' : ''}`} style={{ '--rc': '#ffc23d' }} role="img" aria-label={`Carte de Maître : ${c.name}, ${c.sagaName}`} data-testid="master-card">
      <span className="tc-face" aria-hidden="true">
        <span className="tc-ch">Carte de Maître</span>
        <span className="tc-top"><b>{c.name}</b><i className="tc-gems">{'♛'}</i></span>
        <span className="tc-art"><span className="tc-pat" />{hasArt(c.id) ? <span className="tc-ill scene"><CardArt id={c.id} big={!small} /></span> : <span className="tc-e">{c.icon}</span>}<span className="ms-seal"><i>{c.icon}</i></span></span>
        {!small && <span className="tc-txt"><small>Carte secrète · unique</small>{`Remise à ceux qui ont réuni les 44 chapitres de ${c.sagaName}.`}</span>}
        <span className="tc-foot"><span>♛ MAÎTRE</span><span>BALISOU</span></span>
        <span className="tc-holo" /><span className="tc-prism" />{!small && <span className="tc-live" aria-hidden="true"><i /><i /><i /></span>}<span className="tc-glare" />
      </span>
    </div>
  );
}

/** Opening a pack: tear it, then the cards turn over one after the other, then all of them at a glance. */
const RANK = { commune: 0, rare: 1, epique: 2, legendaire: 3 };
/* a chime per rarity when a card turns over (made in the browser; silent if sound is off) */
const CHIME = { commune: [523.25], rare: [523.25, 659.25], epique: [523.25, 659.25, 783.99], legendaire: [392, 523.25, 659.25, 783.99, 1046.5], prism: [523.25, 783.99, 1046.5, 1318.5, 1568] };
function chime(kind, at = 0) {
  const a = sharedAudio();
  if (!a || store.get('dm_sound') === 'off') return;
  const t0 = a.currentTime + at, notes = CHIME[kind] || CHIME.commune, step = kind === 'legendaire' || kind === 'prism' ? 0.11 : 0.08;
  notes.forEach((f, i) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = i === notes.length - 1 && notes.length > 2 ? 'sine' : 'triangle'; o.frequency.value = f;
    const t = t0 + i * step, len = i === notes.length - 1 ? 0.9 : 0.25;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'commune' ? 0.05 : 0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.05);
  });
}
/* golden (or rainbow) coins raining down for a legendary pull */
function Rain({ prism }) {
  const drops = useState(() => Array.from({ length: 34 }, (_, i) => ({ l: Math.random() * 100, d: 1.8 + Math.random() * 1.6, w: 1.05 + Math.random() * 0.9, x: (Math.random() - 0.5) * 120, s: 6 + Math.random() * 7, c: ['#9d6bff', '#3ee6ff', '#ff5f98', '#ffe066'][i % 4] })))[0];
  return <div className={`pk-rain${prism ? ' prism' : ''}`} aria-hidden="true">{drops.map((x, i) => <i key={i} style={{ left: `${x.l}%`, width: x.s, height: x.s, '--d': `${x.d}s`, '--w': `${x.w}s`, '--x': `${x.x}px`, '--c': x.c }} />)}</div>;
}
export function PackOpen({ cards, onDone, chest = false, label = null, look = null }) {
  // the pull worth showing off: the rarest card of the pack, from rare up
  const best = [...cards].filter(x => RANK[x.r] >= 1 || x.prism).sort((a, b) => (b.prism ? 9 : 0) - (a.prism ? 9 : 0) || RANK[b.r] - RANK[a.r] || (b.shiny ? 1 : 0) - (a.shiny ? 1 : 0))[0] || null;
  const [stage, setStage] = useState(-1); // -1: the closed pack · cards.length: the summary
  const [tearing, setTearing] = useState(false);
  const tear = () => {
    if (tearing) return;
    startTilt();
    setTearing(true); navigator.vibrate?.([8, 40, 8, 40, 30]);
    setTimeout(() => setStage(0), matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 620);
  };
  const c = cards[stage];
  // a great pull keeps its secret a moment: the back of the card trembles in the colour of its rarity, a tap reveals it
  const big = x => x && (x.prism || RANK[x.r] >= 2);
  // decided at render (never a frame of the card before its veil)
  const [shown, setShown] = useState(-1);
  const veil = big(c) && shown !== stage;
  useEffect(() => { if (c) navigator.vibrate?.(big(c) ? [12, 80, 12, 80, 12] : 15); }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps
  // the card turns over: its chime, and a strong buzz for a legendary when it lands
  const kind = c ? (c.prism ? 'prism' : c.r) : null;
  const slow = c && (c.prism || c.r === 'legendaire');
  useEffect(() => {
    if (!c || veil) return undefined;
    chime(kind, slow ? 1.0 : 0.5);
    const t = slow ? setTimeout(() => navigator.vibrate?.([70, 40, 120]), 1050) : null;
    return () => clearTimeout(t);
  }, [stage, veil]); // eslint-disable-line react-hooks/exhaustive-deps
  const unveil = () => { setShown(stage); navigator.vibrate?.(c.prism ? [60, 40, 60, 40, 160] : c.r === 'legendaire' ? [40, 50, 40, 50, 120] : [30, 50, 30]); };
  const tagOf = x => x.prism ? '◈ Carte prismatique !' : x.shiny ? '✦ Carte brillante !' : x.no === 1 ? 'Première au monde !' : x.isNew ? 'Nouvelle carte !' : 'Doublon';
  const news = cards.filter(x => x.isNew).length;
  return createPortal(
    <div className={`pack-wrap${c && !veil && slow ? ' quake' : ''}`} role="dialog" aria-modal="true" aria-label={chest ? 'Le coffre' : label || 'Booster'} data-testid="pack">
      {stage < 0 ? (
        <button type="button" className={`pack${chest ? ' chest' : ''}${look ? ` pk-${look}` : ''}${tearing ? ' tearing' : ''}`} onClick={tear} data-testid="pack-tear" aria-label={chest ? 'Ouvrir le coffre' : 'Ouvrir le booster'}>
          <span className="pack-foil" aria-hidden="true"><span className="pack-strip" /><span className="pack-tear" /><b>BALISOU</b><small>{chest ? 'Coffre du 7e jour' : label || `Booster · ${cards.length} cartes`}</small>{label && <small className="pack-n">{`${cards.length} cartes`}</small>}<span className="pack-rings"><i /><i /></span></span>
          <span className="pack-hint">Touche pour ouvrir</span>
        </button>
      ) : stage >= cards.length ? (
        <div className="pack-cards pack-sum" data-testid="pack-sum">
          <span className="pack-tag new">{news ? (news > 1 ? `${news} nouvelles cartes` : '1 nouvelle carte') : 'Que des doublons : échange-les !'}</span>
          <div className="pack-grid">{cards.map((x, i) => <MiniCard key={i} c={x} small />)}</div>
          {best && <ShareBtn p={best} />}
          <button className="btn" autoFocus onClick={onDone} data-testid="pack-done">Dans le classeur !</button>
        </div>
      ) : (
        <div className={`pack-cards${big(c) ? ` epic-pull r-${c.prism ? 'prism' : c.r}` : ''}`} key={stage} style={{ '--rc': RARITY[c.r].color }}>
          {veil ? (
            <button type="button" className={`pk-veil${c.prism ? ' prism' : ''}`} onClick={unveil} data-testid="pack-veil" aria-label="Révéler la carte">
              <span className="pk-aura" aria-hidden="true" />
              <span className="pk-back" aria-hidden="true"><b>B</b></span>
              <span className="pk-hint">{c.prism ? 'Quelque chose d\'unique…' : c.r === 'legendaire' ? 'Une lueur dorée…' : 'Ça brille…'}<small>Touche pour révéler</small></span>
            </button>
          ) : (<>
          <div className="pc-rays" aria-hidden="true" />
          {big(c) && <div className="pk-burst" aria-hidden="true" />}
          <span className={`pack-tag${c.prism ? ' prism' : c.shiny ? ' shiny' : c.isNew ? ' new' : ''}`}>{tagOf(c)}</span>
          <div className={`flip3d${slow ? ' slow' : ''}`}>
            <div className="fl-in">
              <span className="fl-front"><MiniCard c={c} /></span>
              <span className="fl-back" aria-hidden="true">B</span>
            </div>
          </div>
          <div className={`rar-flash ${c.r}${slow ? ' big' : ''}`} aria-hidden="true" />
          {slow && <Rain prism={!!c.prism} />}
          {(slow || c.r === 'epique') && <span className={`pk-stamp ${c.prism ? 'prism' : c.r}`} aria-hidden="true">{c.prism ? 'PRISMATIQUE' : c.r === 'legendaire' ? 'LÉGENDAIRE' : 'ÉPIQUE'}</span>}
          <span className="pc-rar" style={{ color: RARITY[c.r].color }}>{RARITY[c.r].name}{c.isNew && c.no ? <small className="pc-no">{c.no === 1 ? 'Tu es le premier au monde à l\'avoir' : `Exemplaire n° ${c.no} au monde`}</small> : null}</span>
          <button className="btn" autoFocus onClick={() => (stage + 1 < cards.length ? setStage(stage + 1) : cards.length > 1 ? setStage(cards.length) : onDone())} data-testid="pack-next">{stage + 1 < cards.length ? `Carte suivante (${stage + 2}/${cards.length})` : cards.length > 1 ? 'Voir mes cartes' : 'Dans le classeur !'}</button>
          {cards.length > 2 && stage + 1 < cards.length && <button type="button" className="pack-skip" onClick={() => setStage(cards.length)} data-testid="pack-skip">Tout voir</button>}
          </>)}
        </div>
      )}
    </div>, document.body);
}

const PACK_LOOK = { neo: 'neo', prestige: 'gold', romance: 'coeur', aventure: 'explorateur' };
/** The booster shop: boosters bought with coins (themed ones fill one series faster). */
export function BoosterShop({ onClose, onOpened }) {
  const [d, setD] = useState(null);
  const [coins, setCoins] = useState(null);
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pack, setPack] = useState(null);
  const load = () => { api('GET', '/booster').then(setD).catch(e => toast(e.message, '', 'bad')); api('GET', '/coins').then(x => setCoins(x.coins)).catch(() => {}); };
  useEffect(() => { load(); }, []);
  async function buy(pk) {
    if (ask !== pk.id) { setAsk(pk.id); return; }
    setAsk(null); setBusy(true);
    try { const r = await api('POST', '/booster/buy', { id: pk.id }); setCoins(r.coins); setPack({ cards: r.cards, label: pk.name, look: PACK_LOOK[pk.id] || pk.pool }); window.dispatchEvent(new Event('dm-coins')); }
    catch (e) { toast(e.message, e.status === 402 ? 'Gagne des pièces en jouant ou recharge dans la boutique' : '', 'bad'); } finally { setBusy(false); }
  }
  const packs = d?.packs || [];
  // plain functions, not components defined in render (those remount on every render and can swallow taps)
  const item = pk => (
    <button key={pk.id} type="button" className={`bs-it${ask === pk.id ? ' ask' : ''}${coins != null && pk.price > coins ? ' poor' : ''}`} disabled={busy} onClick={() => buy(pk)} data-testid={`bs-${pk.id}`}
      aria-label={ask === pk.id ? `Confirmer : ${pk.name} pour ${pk.price} pièces` : `${pk.name}, ${pk.t}, ${pk.price} pièces`}>
      <span className={`bs-pack pk-${PACK_LOOK[pk.id] || pk.pool}`} aria-hidden="true"><b>B</b><i>{pk.n}</i></span>
      <span className="bs-tx"><b>{pk.name}</b><small>{pk.t}</small></span>
      <span className="bs-price">{ask === pk.id ? 'Acheter ?' : <><span className="coin sm" aria-hidden="true" />{pk.price}</>}</span>
    </button>
  );
  return createPortal(<>
    <Sheet open title="Boosters" onClose={onClose}>
      <div className="bshop" data-testid="booster-shop">
        <div className="shop-bal"><span className="coin lg" aria-hidden="true" /><b data-testid="bs-coins">{coins ?? '…'}</b><small>pièces Balisou</small></div>
        {!d ? <p className="muted">Chargement…</p> : (<>
          <h4>Les incontournables</h4>
          <div className="bs-list">{packs.filter(p => ['neo', 'prestige'].includes(p.id)).map(pk => item(pk))}</div>
          <h4>Boosters à thème</h4>
          <p className="muted small">Toutes les cartes viennent de la même série : idéal pour la compléter.</p>
          <div className="bs-list">{packs.filter(p => !['neo', 'prestige'].includes(p.id)).map(pk => item(pk))}</div>
          <p className="muted small bs-odds">{`Chances par carte : commune ${d.odds[0][1]} %, rare ${d.odds[1][1]} %, épique ${d.odds[2][1]} %, légendaire ${d.odds[3][1]} %. La dernière carte est garantie au niveau indiqué. Une carte sur ${Math.round(100 / d.shiny)} environ est brillante, une sur ${Math.round(100 / (d.prism || 1))} prismatique.`}</p>
        </>)}
      </div>
    </Sheet>
    {pack && <PackOpen cards={pack.cards} label={pack.label} look={pack.look} onDone={() => { setPack(null); onOpened?.(); }} />}
  </>, document.body);
}

/** The strip at the top of the binder: daily booster, 7-day reward, trades. */
export function CardActions({ onChange }) {
  const [b, setB] = useState(null);
  const [d, setD] = useState(null);
  const [t, setT] = useState(null);
  const [pack, setPack] = useState(null);
  const [open, setOpen] = useState(null); // 'daily' | 'trades' | 'shop'
  const load = () => {
    api('GET', '/booster').then(setB).catch(() => {});
    api('GET', '/daily').then(setD).catch(() => {});
    api('GET', '/trades').then(setT).catch(() => {});
  };
  useEffect(() => {
    load();
    const r = () => load();
    const shop = () => setOpen('shop');
    window.addEventListener('dm-trades', r);
    window.addEventListener('dm-boosters-open', shop);
    return () => { window.removeEventListener('dm-trades', r); window.removeEventListener('dm-boosters-open', shop); };
  }, []);
  async function openBooster() {
    try { const r = await api('POST', '/booster/open', {}); setPack({ cards: r.cards, label: b?.golden?.live ? 'Booster · heure dorée' : null, look: b?.golden?.live ? 'gold' : null }); load(); }
    catch (e) { toast(e.message, '', 'bad'); }
  }
  async function openDuo() {
    try { const r = await api('POST', '/booster/duo', {}); setPack({ cards: r.cards, label: `Booster à deux · avec ${b.duo.partner}`, look: 'coeur' }); load(); }
    catch (e) { toast(e.message, '', 'bad'); }
  }
  const boosters = b ? (b.daily ? 1 : 0) + b.extra : 0;
  const incoming = (t?.trades || []).filter(x => x.status === 'pending' && x.to.id === window.__looveMe).length;
  return (<>
    <GoldenBanner g={b?.golden} />
    <div className={`ca-strip${b?.duo ? ' five' : ''}`} data-testid="card-actions">
      <button type="button" className={`ca-tile pack-tile${boosters ? ' ready' : ''}`} onClick={boosters ? openBooster : () => toast('Booster ouvert', 'Le prochain arrive demain')} data-testid="booster-btn">
        <span className="ca-pack" aria-hidden="true"><b>B</b></span>
        <b>Booster</b><small>{boosters ? (boosters > 1 ? `${boosters} à ouvrir` : 'À ouvrir !') : 'Demain'}</small>
      </button>
      <DuoTile duo={b?.duo} onOpen={openDuo} />
      <button type="button" className={`ca-tile${d && !d.claimed ? ' ready' : ''}`} onClick={() => setOpen('daily')} data-testid="daily-btn">
        <span className="ca-ic" aria-hidden="true">🎁</span>
        <b>Jour {d?.day || 1}/7</b><small>{d && !d.claimed ? 'À récupérer' : 'Récupéré'}</small>
      </button>
      <button type="button" className={`ca-tile${incoming ? ' ready' : ''}`} onClick={() => setOpen('trades')} data-testid="trades-btn">
        <span className="ca-ic" aria-hidden="true">🔁</span>
        <b>Échanges</b><small>{incoming ? (incoming > 1 ? `${incoming} propositions` : '1 proposition') : `${(t?.mine || []).reduce((a, x) => a + x.n, 0)} doublons`}</small>
        {incoming > 0 && <i className="ca-badge">{incoming}</i>}
      </button>
      <button type="button" className="ca-tile shop" onClick={() => setOpen('shop')} data-testid="bshop-btn">
        <span className="ca-pack fx" aria-hidden="true"><b>X</b></span>
        <b>Boosters</b><small>Boutique</small>
      </button>
      {pack && <PackOpen cards={pack.cards} chest={pack.chest} label={pack.label} look={pack.look} onDone={() => { setPack(null); onChange?.(); }} />}
      {open === 'shop' && <BoosterShop onClose={() => setOpen(null)} onOpened={() => { load(); onChange?.(); }} />}
      {open === 'daily' && d && <DailySheet d={d} onClose={() => setOpen(null)} onWon={(nd, cards) => { setD(nd); load(); onChange?.(); if (cards?.length) setPack({ cards, chest: true }); }} />}
      {open === 'trades' && <TradeSheet data={t} onClose={() => setOpen(null)} onChange={() => { load(); onChange?.(); }} />}
    </div>
  </>);
}

function DailySheet({ d, onClose, onWon }) {
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState(null);
  async function claim() {
    setBusy(true);
    try {
      const r = await api('POST', '/daily/claim', {});
      setWon(r.won); navigator.vibrate?.([20, 40, 20]);
      onWon({ ...d, ...r, track: d.track }, r.won.cards);
    } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  const day = won ? won.day : d.day, claimed = won || d.claimed;
  return createPortal(
    <Sheet open title="Récompense du jour" onClose={onClose}>
      <div className="daily" data-testid="daily">
        <p className="muted small">Reviens chaque jour : la récompense grandit jusqu'au coffre du 7e jour. Si tu rates un jour, tout recommence au jour 1.</p>
        <ol className="dl-track">
          {d.track.map(x => (
            <li key={x.day} className={`${x.day < day || (x.day === day && claimed) ? 'got' : ''}${x.day === day && !claimed ? ' now' : ''}${x.day === 7 ? ' chest' : ''}`} aria-label={`Jour ${x.day} : ${x.t}`}>
              <small>Jour {x.day}</small>
              <span aria-hidden="true">{x.day === 7 ? '🧰' : x.booster ? '🎴' : x.sticker ? '✨' : <i className="coin" />}</span>
              <b>{x.coins && !x.card ? `+${x.coins}` : x.booster ? '+1 booster' : x.sticker ? 'Sticker' : 'Coffre'}</b>
            </li>
          ))}
        </ol>
        {won ? (
          <div className="cal-won" role="status">
            <b>{`Jour ${won.day} récupéré !`}</b>
            {won.coins && <span>{`+${won.coins} pièces Balisou`}</span>}
            {won.sticker && <span>{`Sticker rare ${won.sticker.e} ${won.sticker.t}`}</span>}
            {won.booster && <span>Un booster en plus, à ouvrir dans ton classeur</span>}
          </div>
        ) : d.claimed ? <p className="dl-done">Déjà récupérée aujourd'hui : reviens demain pour le jour {(d.day % 7) + 1}.</p>
          : <button className="btn" disabled={busy} onClick={claim} data-testid="daily-claim">{`Récupérer le jour ${d.day}`}</button>}
      </div>
    </Sheet>, document.body);
}

function TradeSheet({ data, onClose, onChange }) {
  const people = window.__looveWho?.people || [];
  const me = window.__looveMe;
  const [who, setWho] = useState(null);
  const [opts, setOpts] = useState(null);
  const [give, setGive] = useState(null);
  const [want, setWant] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!who) return; setOpts(null); setGive(null); setWant(null); api('GET', `/trades/with/${who.id}`).then(setOpts).catch(e => toast(e.message, '', 'bad')); }, [who]);
  async function act(id, a) { setBusy(true); try { await api('POST', `/trades/${id}/${a}`, {}); toast(a === 'accept' ? '🔁 Échange fait !' : a === 'decline' ? 'Échange refusé' : 'Proposition annulée', a === 'accept' ? 'La carte est dans ton classeur' : ''); onChange(); } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); } }
  async function propose() {
    setBusy(true);
    try { await api('POST', '/trades', { to: who.id, give: give.id, want: want.id }); toast('🔁 Proposition envoyée', `${who.name} va la recevoir`); setWho(null); onChange(); }
    catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  const pend = (data?.trades || []).filter(x => x.status === 'pending');
  const chip = ({ c, on, onClick, tag }) => (
    <button key={c.id} type="button" className={`tr-card ${c.r}${on ? ' on' : ''}`} onClick={onClick} aria-pressed={on} style={{ '--rc': RARITY[c.r].color }}>
      <span className="tr-art" aria-hidden="true">{hasArt(c.id) ? <CardArt id={c.id} still /> : c.e}</span>
      <b>{c.name}</b><small>{tag}</small>
    </button>
  );
  return createPortal(
    <Sheet open title="Échanges de cartes" onClose={onClose}>
      <div className="trades" data-testid="trades">
        {pend.length > 0 && <section><h4>En cours</h4>
          {pend.map(x => (
            <div key={x.id} className="tr-row" data-testid="trade">
              <span className="tr-txt">{x.from.id === me ? `Tu proposes à ${x.to.name} : ${x.give.e} ${x.give.name} contre ${x.want.e} ${x.want.name}` : `${x.from.name} te donne ${x.give.e} ${x.give.name} contre ton ${x.want.e} ${x.want.name}`}</span>
              {x.from.id === me ? <button className="btn ghost sm" disabled={busy} onClick={() => act(x.id, 'cancel')}>Annuler</button>
                : <span className="tr-acts"><button className="btn sm" disabled={busy} onClick={() => act(x.id, 'accept')} data-testid="trade-accept">Accepter</button><button className="btn ghost sm" disabled={busy} onClick={() => act(x.id, 'decline')}>Refuser</button></span>}
            </div>
          ))}</section>}
        <section><h4>Proposer un échange</h4>
          <p className="muted small">On échange un doublon contre un doublon : chacun garde au moins un exemplaire de ses cartes.</p>
          {!people.length ? <p className="muted small">Ajoute des proches pour échanger tes cartes.</p> : (
            <div className="tr-people">{people.map(p => <button key={p.id} type="button" className={`chip${who?.id === p.id ? ' on' : ''}`} aria-pressed={who?.id === p.id} onClick={() => setWho(p)}>{p.name}</button>)}</div>
          )}
          {who && !opts && <p className="muted small">Chargement…</p>}
          {who && opts && (<>
            <h5>{`Les doublons de ${who.name}`}</h5>
            {opts.theirs.length ? <div className="tr-grid">{opts.theirs.map(c => chip({ c, on: want?.id === c.id, onClick: () => setWant(c), tag: c.missing ? 'Il te manque !' : `×${c.n}` }))}</div>
              : <p className="muted small">{`${who.name} n'a pas encore de doublon.`}</p>}
            <h5>Tes doublons</h5>
            {opts.mine.length ? <div className="tr-grid">{opts.mine.map(c => chip({ c, on: give?.id === c.id, onClick: () => setGive(c), tag: `×${c.n}` }))}</div>
              : <p className="muted small">Tu n'as pas encore de doublon : ouvre ton booster du jour.</p>}
            <button className="btn" disabled={busy || !give || !want} onClick={propose} data-testid="trade-send">{give && want ? `Proposer ${give.name} contre ${want.name}` : 'Choisis une carte de chaque côté'}</button>
          </>)}
        </section>
      </div>
    </Sheet>, document.body);
}

/** The limited card of the moment: a banner above the binder while it can be claimed. */
export function LimitedBanner({ data, onClaimed }) {
  const [busy, setBusy] = useState(false);
  const [pack, setPack] = useState(null);
  const ev = data?.series.find(s => s.id === 'ephemeres')?.items.find(p => p.limited?.active && !p.have);
  if (!ev && !pack) return null;
  async function claim() {
    setBusy(true);
    try { const r = await api('POST', '/collection/claim', { id: ev.id }); setPack([{ ...r.card, isNew: true, series: 'ephemeres' }]); }
    catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  return <>
    {ev && <div className="lim-banner" data-testid="limited">
      <span className="lim-art" aria-hidden="true">{hasArt(ev.id) ? <CardArt id={ev.id} still /> : ev.e}</span>
      <span className="lim-tx"><small>⏳ Édition limitée</small><b>{ev.name}</b><span>{`Plus que ${left(ev.limited.ends)} pour l'avoir`}</span></span>
      <button className="btn sm" disabled={busy} onClick={claim} data-testid="limited-claim">Récupérer</button>
    </div>}
    {pack && <PackOpen cards={pack} chest onDone={() => { setPack(null); onClaimed?.(); }} />}
  </>;
}

/** Treasures of prestigious places: near a great hotel or a top restaurant, a rare card (or better) to pick up. */
const herePos = () => new Promise(ok => {
  const h = window.__looveHere;
  if (h && Date.now() - h.at < 120_000) return ok(h);
  if (!navigator.geolocation) return ok(null);
  navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 });
});
export function LootBanner({ onClaimed }) {
  const [d, setD] = useState(null);
  const [pos, setPos] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pack, setPack] = useState(null);
  const load = async () => {
    const p = await herePos();
    if (!p) return;
    setPos(p);
    api('GET', `/loot/nearby?lat=${p.lat}&lng=${p.lng}`).then(setD).catch(() => {});
  };
  useEffect(() => { load(); const t = setInterval(load, 120_000); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d?.available) return pack ? <PackOpen cards={pack.cards} label={pack.label} look="gold" onDone={() => { setPack(null); onClaimed?.(); }} /> : null;
  const here = d.places.find(x => x.here && !x.done), near = d.places.find(x => !x.here && !x.done);
  async function claim() {
    setBusy(true);
    try {
      const r = await api('POST', '/loot/claim', { gid: here.gid, lat: pos.lat, lng: pos.lng });
      setPack({ cards: r.cards, label: r.place.tier === 'prestige' ? `Trésor de prestige · ${r.place.name}` : `Trésor · ${r.place.name}` });
      load();
    } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  return <>
    {here ? (
      <div className={`loot-banner ${here.tier}`} data-testid="loot">
        <span className="loot-ic" aria-hidden="true">{here.kind === 'hotel' ? '🏨' : '🍽️'}</span>
        <span className="loot-tx"><small>{here.tier === 'prestige' ? '✦ Lieu de prestige' : '✦ Lieu chic'}</small><b data-noi18n>{here.name}</b><span>{here.tier === 'prestige' ? 'Une carte épique ou légendaire t\'attend ici' : 'Une carte rare ou mieux t\'attend ici'}</span></span>
        <button className="btn sm" disabled={busy || !d.left} onClick={claim} data-testid="loot-claim">{d.left ? 'Récupérer' : 'Demain'}</button>
      </div>
    ) : near && near.dist < 400 ? (
      <div className="loot-banner far" data-testid="loot-near">
        <span className="loot-ic" aria-hidden="true">📍</span>
        <span className="loot-tx"><small>Trésor à proximité</small><b data-noi18n>{near.name}</b><span>{`À ${near.dist} m : approche-toi pour récupérer une carte rare`}</span></span>
      </div>
    ) : null}
    {pack && <PackOpen cards={pack.cards} label={pack.label} look="gold" onDone={() => { setPack(null); onClaimed?.(); }} />}
  </>;
}

/** « Mes titres » in « Nous ». */
export function TitlesRow() {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(null);
  const load = () => api('GET', '/titles').then(setD).catch(() => {});
  useEffect(() => { load(); }, []);
  const cur = d?.titles.find(t => t.id === d.current);
  return <>
    <button type="button" className="souv-row" onClick={() => setOpen(true)} data-testid="titles-row"><span aria-hidden="true">🏅</span><b>Mes titres</b><small>{cur ? `« ${cur.name} »` : d ? `${d.titles.filter(t => t.earned).length} sur ${d.titles.length} gagnés` : 'Affiche un titre sous ton nom'}</small><i aria-hidden="true">›</i></button>
    {open && d && createPortal(
      <Sheet open title="Mes titres" onClose={() => setOpen(false)}>
        <div className="titles" data-testid="titles">
          <p className="muted small">Choisis le titre affiché sous ton nom, pour tes proches et sur ton profil public.</p>
          <div className="ti-grid">
            {d.titles.map(t => (
              <button key={t.id} type="button" className={`ti${t.earned ? '' : ' locked'}${d.current === t.id ? ' on' : ''}`} disabled={!t.earned} aria-pressed={d.current === t.id}
                onClick={async () => { try { const r = await api('PUT', '/title', { id: d.current === t.id ? null : t.id }); setD({ ...d, current: r.current }); window.dispatchEvent(new Event('dm-reload')); } catch (e) { toast(e.message, '', 'bad'); } }}>
                <span aria-hidden="true">{t.earned ? '🏅' : '🔒'}</span><b>{t.name}</b><small>{t.how}</small>
              </button>
            ))}
          </div>
        </div>
      </Sheet>, document.body)}
  </>;
}
