import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { Sheet } from './ui.jsx';
import { RARITY } from '../../shared/collection.js';
import { CardArt, hasArt } from './cardArt.jsx';

const toast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
const GEMS = { commune: 1, rare: 2, epique: 3, legendaire: 4 };
const left = iso => { const ms = new Date(iso) - Date.now(); if (ms <= 0) return 'bientôt'; const h = Math.floor(ms / 3600e3), m = Math.floor(ms / 60e3) % 60; return h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : h ? `${h} h ${m} min` : `${m} min`; };

/** A card shown big in the booster or the chest (same look as the binder's). */
export function MiniCard({ c, flip = false }) {
  return (
    <div className={`tcard big have ${c.r} s-${c.series || 'debuts'}${c.shiny ? ' shiny' : ''}${flip ? ' flipin' : ''}`} style={{ '--rc': RARITY[c.r].color }} role="img" aria-label={`${c.name}, ${RARITY[c.r].name}${c.shiny ? ', brillante' : ''}`}>
      <span className="tc-face" aria-hidden="true">
        <span className="tc-top"><b>{c.name}</b><i className="tc-gems">{'◆'.repeat(GEMS[c.r])}</i></span>
        <span className="tc-art"><span className="tc-pat" />{hasArt(c.id) ? <span className="tc-ill scene"><CardArt id={c.id} /></span> : <span className="tc-e">{c.e}</span>}</span>
        <span className="tc-txt"><small>{RARITY[c.r].name}{c.shiny ? ' · brillante' : ''}</small>{c.isNew ? 'Nouvelle dans ton classeur' : 'Doublon : à échanger avec tes proches'}</span>
        <span className="tc-foot"><span>{c.shiny ? '✦ SHINY' : ''}</span><span>LOOVE</span></span>
        {c.r !== 'commune' && <span className="tc-holo" />}<span className="tc-glare" />
      </span>
    </div>
  );
}

/** Opening a pack: tear it, then the cards turn over one after the other. */
export function PackOpen({ cards, onDone, chest = false }) {
  const [stage, setStage] = useState(-1); // -1: the closed pack
  const c = cards[stage];
  useEffect(() => { if (c) navigator.vibrate?.(c.shiny || c.r === 'legendaire' ? [30, 50, 30] : 15); }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="pack-wrap" role="dialog" aria-modal="true" aria-label={chest ? 'Le coffre' : 'Booster'} data-testid="pack">
      {stage < 0 ? (
        <button type="button" className={`pack${chest ? ' chest' : ''}`} onClick={() => setStage(0)} data-testid="pack-tear" aria-label={chest ? 'Ouvrir le coffre' : 'Ouvrir le booster'}>
          <span className="pack-foil" aria-hidden="true"><span className="pack-tear" /><b>LOOVE</b><small>{chest ? 'Coffre du 7e jour' : `Booster · ${cards.length} cartes`}</small><span className="pack-rings"><i /><i /></span></span>
          <span className="pack-hint">Touche pour ouvrir</span>
        </button>
      ) : (
        <div className="pack-cards" key={stage}>
          <div className="pc-rays" aria-hidden="true" style={{ '--rc': RARITY[c.r].color }} />
          <span className={`pack-tag${c.shiny ? ' shiny' : c.isNew ? ' new' : ''}`}>{c.shiny ? '✦ Carte brillante !' : c.isNew ? 'Nouvelle carte !' : 'Doublon'}</span>
          <MiniCard c={c} flip />
          <span className="pc-rar" style={{ color: RARITY[c.r].color }}>{RARITY[c.r].name}</span>
          <button className="btn" autoFocus onClick={() => (stage + 1 < cards.length ? setStage(stage + 1) : onDone())} data-testid="pack-next">{stage + 1 < cards.length ? `Carte suivante (${stage + 2}/${cards.length})` : 'Dans le classeur !'}</button>
        </div>
      )}
    </div>, document.body);
}

/** The strip at the top of the binder: daily booster, 7-day reward, trades. */
export function CardActions({ onChange }) {
  const [b, setB] = useState(null);
  const [d, setD] = useState(null);
  const [t, setT] = useState(null);
  const [pack, setPack] = useState(null);
  const [open, setOpen] = useState(null); // 'daily' | 'trades'
  const load = () => {
    api('GET', '/booster').then(setB).catch(() => {});
    api('GET', '/daily').then(setD).catch(() => {});
    api('GET', '/trades').then(setT).catch(() => {});
  };
  useEffect(() => {
    load();
    const r = () => load();
    window.addEventListener('dm-trades', r);
    return () => window.removeEventListener('dm-trades', r);
  }, []);
  async function openBooster() {
    try { const r = await api('POST', '/booster/open', {}); setPack({ cards: r.cards }); load(); }
    catch (e) { toast(e.message, '', 'bad'); }
  }
  const boosters = b ? (b.daily ? 1 : 0) + b.extra : 0;
  const incoming = (t?.trades || []).filter(x => x.status === 'pending' && x.to.id === window.__looveMe).length;
  return (
    <div className="ca-strip" data-testid="card-actions">
      <button type="button" className={`ca-tile pack-tile${boosters ? ' ready' : ''}`} onClick={boosters ? openBooster : () => toast('Booster ouvert', 'Le prochain arrive demain')} data-testid="booster-btn">
        <span className="ca-pack" aria-hidden="true"><b>L</b></span>
        <b>Booster</b><small>{boosters ? (boosters > 1 ? `${boosters} à ouvrir` : 'À ouvrir !') : 'Demain'}</small>
      </button>
      <button type="button" className={`ca-tile${d && !d.claimed ? ' ready' : ''}`} onClick={() => setOpen('daily')} data-testid="daily-btn">
        <span className="ca-ic" aria-hidden="true">🎁</span>
        <b>Jour {d?.day || 1}/7</b><small>{d && !d.claimed ? 'À récupérer' : 'Récupéré'}</small>
      </button>
      <button type="button" className={`ca-tile${incoming ? ' ready' : ''}`} onClick={() => setOpen('trades')} data-testid="trades-btn">
        <span className="ca-ic" aria-hidden="true">🔁</span>
        <b>Échanges</b><small>{incoming ? (incoming > 1 ? `${incoming} propositions` : '1 proposition') : `${(t?.mine || []).reduce((a, x) => a + x.n, 0)} doublons`}</small>
        {incoming > 0 && <i className="ca-badge">{incoming}</i>}
      </button>
      {pack && <PackOpen cards={pack.cards} chest={pack.chest} onDone={() => { setPack(null); onChange?.(); }} />}
      {open === 'daily' && d && <DailySheet d={d} onClose={() => setOpen(null)} onWon={(nd, cards) => { setD(nd); load(); onChange?.(); if (cards?.length) setPack({ cards, chest: true }); }} />}
      {open === 'trades' && <TradeSheet data={t} onClose={() => setOpen(null)} onChange={() => { load(); onChange?.(); }} />}
    </div>
  );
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
            {won.coins && <span>{`+${won.coins} pièces Loove`}</span>}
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
  const Chip = ({ c, on, onClick, tag }) => (
    <button type="button" className={`tr-card ${c.r}${on ? ' on' : ''}`} onClick={onClick} aria-pressed={on} style={{ '--rc': RARITY[c.r].color }}>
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
            {opts.theirs.length ? <div className="tr-grid">{opts.theirs.map(c => <Chip key={c.id} c={c} on={want?.id === c.id} onClick={() => setWant(c)} tag={c.missing ? 'Il te manque !' : `×${c.n}`} />)}</div>
              : <p className="muted small">{`${who.name} n'a pas encore de doublon.`}</p>}
            <h5>Tes doublons</h5>
            {opts.mine.length ? <div className="tr-grid">{opts.mine.map(c => <Chip key={c.id} c={c} on={give?.id === c.id} onClick={() => setGive(c)} tag={`×${c.n}`} />)}</div>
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
