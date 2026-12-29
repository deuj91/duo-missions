import { on as shows } from '../../shared/features.js';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { RARITY } from '../../shared/collection.js';
import { CardArt, hasArt } from './cardArt.jsx';
import { usePhotos } from './cardPhoto.js';
import { MiniCard, masterOf } from './Cards.jsx';
import { futurOf } from '../../shared/futur.js';

/* What brings people back: the golden hour, the duo booster, the saga almost complete and its reward,
   trading for the card that's missing, the countdown to the next event and the next saga's teaser. */
const toast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
const two = n => String(n).padStart(2, '0');
/** A countdown in blocks: 2 j · 04 h · 17 min (or h / min / s on the last hour). */
export function Countdown({ to, now, label }) {
  const ms = Math.max(0, Date.parse(to) - now);
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 3600e3) % 24, m = Math.floor(ms / 60e3) % 60, s = Math.floor(ms / 1000) % 60;
  const parts = d ? [[d, 'j'], [two(h), 'h'], [two(m), 'min']] : h ? [[two(h), 'h'], [two(m), 'min'], [two(s), 's']] : [[two(m), 'min'], [two(s), 's']];
  return (
    <span className="cd" role="timer" aria-label={`${label || 'Temps restant'} : ${parts.map(([v, u]) => `${v} ${u}`).join(' ')}`}>
      {parts.map(([v, u]) => <span key={u} className="cd-b"><b>{v}</b><small>{u}</small></span>)}
    </span>
  );
}
const whenFr = iso => new Date(iso).toLocaleString(document.documentElement.lang || 'fr', { weekday: 'long', hour: '2-digit', minute: '2-digit' });

/** L'heure dorée: live (with its countdown) or announced when it is less than two days away. */
export function GoldenBanner({ g }) {
  const now = useNow(1000);
  if (!g) return null;
  const live = g.live && now < Date.parse(g.end);
  if (!live && Date.parse(g.start) - now > 2 * 864e5) return null;
  return (
    <div className={`gold-banner${live ? ' live' : ''}`} data-testid="golden">
      <span className="gold-sun" aria-hidden="true"><i /></span>
      <span className="gold-tx">
        <small>{live ? 'Heure dorée en cours' : 'Prochaine heure dorée'}</small>
        <b>{live ? '2× plus de légendaires' : whenFr(g.start)}</b>
        <span>{live ? 'Dans tous les boosters, pour tout le monde' : 'Une heure où les légendaires tombent 2 fois plus'}</span>
      </span>
      <Countdown to={live ? g.end : g.start} now={now} label={live ? 'Fin de l\'heure dorée' : 'Début de l\'heure dorée'} />
    </div>
  );
}

/** The duo booster tile, in the strip of the binder. */
export function DuoTile({ duo, onOpen }) {
  if (!duo) return null;
  const ready = duo.ready && !duo.opened;
  return (
    <button type="button" className={`ca-tile duo-tile${ready ? ' ready' : ''}${duo.opened ? ' done' : ''}`} onClick={ready ? onOpen : () => toast(duo.opened ? 'Booster à deux ouvert' : `En attente de ${duo.partner}`, duo.opened ? 'Le prochain : demain, quand vous serez passés tous les deux' : `Il s'ouvre quand ${duo.partner} passe aussi aujourd'hui`)} data-testid="duo-btn">
      <span className="ca-pack duo" aria-hidden="true"><b>♥</b></span>
      <b>À deux</b><small>{duo.opened ? 'Demain' : ready ? 'À ouvrir !' : `Attend ${duo.partner}`}</small>
    </button>
  );
}

/** A saga almost complete (« plus que 2 cartes »), or complete with its reward to pick up. */
export function SagaNudge({ data, onGo, onClaimed }) {
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState(null);
  usePhotos();
  const auto = useRef(new Set());
  const claimed = new Set(data?.rewards || []);
  const sagas = (data?.series || []).map((s, si) => ({ s, si, left: s.items.filter(p => !p.have) })).filter(x => x.s.futur && !claimed.has(x.s.id));
  const done = sagas.find(x => !x.left.length);
  const near = sagas.filter(x => x.left.length && x.left.length <= 5).sort((a, b) => a.left.length - b.left.length)[0];
  const coins = data.rewardCoins || 300;
  async function claim() {
    setBusy(true);
    try { const r = await api('POST', '/saga/claim', { id: done.s.id }); setWon({ ...r, saga: done.s }); navigator.vibrate?.([40, 60, 40, 60, 120]); window.dispatchEvent(new Event('dm-coins')); }
    catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  // a saga just completed: the ceremony starts by itself (once per saga)
  useEffect(() => {
    if (!done || busy || won || auto.current.has(done.s.id)) return;
    auto.current.add(done.s.id); claim();
  }, [done?.s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return null;
  return <>
    {done ? (
      <div className="nudge done" data-testid="saga-done">
        <span className="ng-ic" aria-hidden="true">{done.s.icon}</span>
        <span className="ng-tx"><small>Saga complète</small><b>{done.s.name}</b><span>Ta récompense t'attend</span></span>
        <button className="btn sm" disabled={busy} onClick={claim} data-testid="saga-claim">Récupérer</button>
      </div>
    ) : near ? (
      <button type="button" className="nudge" onClick={() => onGo(near.si)} data-testid="saga-near">
        <span className="ng-ring" style={{ '--p': Math.round(((near.s.items.length - near.left.length) / near.s.items.length) * 100) }} aria-hidden="true"><b>{near.s.icon}</b></span>
        <span className="ng-tx">
          <small>{`Plus que ${near.left.length} carte${near.left.length > 1 ? 's' : ''}`}</small>
          <b>{near.s.name}</b>
          <span className="ng-miss">{near.left.map(p => <i key={p.id}>{`Ch. ${futurOf(p.id)?.chapter}`}</i>)}</span>
        </span>
        <span className="ng-prize" aria-label={`Récompense : un titre, une carte prismatique et ${coins} pièces`}><i>🏅</i><i className="prism-dot" /><i><span className="coin sm" />{coins}</i></span>
      </button>
    ) : null}
    {won && createPortal(
      <div className="reward-wrap" role="dialog" aria-modal="true" aria-label="Récompense de saga" data-testid="saga-reward">
        <div className="rw-rays" aria-hidden="true" />
        <div className="rw-confetti" aria-hidden="true">{Array.from({ length: 40 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, '--d': `${2 + (i % 7) * 0.35}s`, '--w': `${(i % 9) * 0.12}s`, '--c': ['#ffc23d', '#ff5f98', '#3ee6ff', '#9d6bff', '#7dff9a'][i % 5] }} />)}</div>
        <small className="rw-k">Saga complète · Sceau gagné</small>
        <h2>{won.saga.name}</h2>
        <div className="rw-card"><MiniCard c={masterOf(won.saga)} flip /></div>
        <ul className="rw-list">
          <li><i aria-hidden="true">♛</i><span>Carte secrète<b>{masterOf(won.saga).name}</b></span></li>
          {won.title && <li><i aria-hidden="true">🏅</i><span>Nouveau titre (sous ton nom)<b>{won.title}</b></span></li>}
          <li><i className="prism-dot" aria-hidden="true" /><span>Carte prismatique<b>{won.card.name}</b></span></li>
          <li><i aria-hidden="true"><span className="coin" /></i><span>Pièces Balisou<b>{`+${won.coins}`}</b></span></li>
        </ul>
        <button className="btn" autoFocus onClick={() => { setWon(null); onClaimed?.(); }} data-testid="saga-reward-ok">Magnifique !</button>
      </div>, document.body)}
  </>;
}

/** On a card I lack: who among my people has it in double, and a trade proposed in two taps. */
export function WhoHas({ p }) {
  const [d, setD] = useState(null);
  const [to, setTo] = useState(null);
  const [give, setGive] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => { api('GET', `/trades/who/${p.id}`).then(setD).catch(() => setD({ who: [], mine: [] })); }, [p.id]);
  if (!d) return <p className="muted small wh-load">Recherche chez tes proches…</p>;
  if (sent) return <p className="wh-sent" role="status">{`Proposition envoyée à ${to.name}`}</p>;
  if (!d.who.length) return <p className="muted small wh-none" data-testid="who-none">Aucun de tes proches ne l'a en double pour l'instant.</p>;
  async function send() {
    setBusy(true);
    try { await api('POST', '/trades', { to: to.id, give: give.id, want: p.id }); setSent(true); navigator.vibrate?.(20); window.dispatchEvent(new Event('dm-trades')); }
    catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  return (
    <section className="who" data-testid="who-has">
      <h4>Chez tes proches</h4>
      <div className="who-people">
        {d.who.map(w => (
          <button key={w.id} type="button" className={`who-p${to?.id === w.id ? ' on' : ''}`} aria-pressed={to?.id === w.id} onClick={() => setTo(w)} data-testid="who-person">
            <b>{w.name}</b><small>{`l'a en double${w.n > 1 ? ` (×${w.n})` : ''}`}</small>
          </button>
        ))}
      </div>
      {to && (d.mine.length ? <>
        <small className="muted">Ce que tu lui donnes en échange :</small>
        <div className="who-mine">
          {d.mine.map(c => (
            <button key={c.id} type="button" className={`who-c ${c.r}${give?.id === c.id ? ' on' : ''}`} style={{ '--rc': RARITY[c.r].color }} aria-pressed={give?.id === c.id} onClick={() => setGive(c)}>
              <span aria-hidden="true">{hasArt(c.id) ? <CardArt id={c.id} still /> : c.e}</span><b>{c.name}</b>
            </button>
          ))}
        </div>
        <button className="btn" disabled={busy || !give} onClick={send} data-testid="who-send">{give ? `Proposer ${give.name}` : 'Choisis un de tes doublons'}</button>
      </> : <p className="muted small">Tu n'as pas encore de doublon à proposer : ouvre ton booster du jour.</p>)}
    </section>
  );
}

/** The next saga, teased: one chapter more each week, the others hidden, and the countdown to the release. */
export function TeaserBanner(props) { return shows('evenements') ? <TeaserBannerOn {...props} /> : null; }
function TeaserBannerOn() {
  const now = useNow(1000);
  const [t, setT] = useState(null);
  useEffect(() => { api('GET', '/event').then(d => setT(d.teaser)).catch(() => {}); }, []);
  usePhotos();
  if (!t || Date.parse(t.release) <= now) return null;
  return (
    <section className="teaser" style={{ '--tc': t.color }} aria-label={`Prochaine saga : ${t.name}`} data-testid="teaser">
      <div className="tz-head">
        <span className="tz-k">Prochaine saga</span>
        <h3><span aria-hidden="true">{t.icon}</span> {t.name}</h3>
        <p>{t.synopsis}</p>
        <Countdown to={t.release} now={now} label="Sortie de la saga" />
      </div>
      <div className="tz-row">
        {t.cards.map((c, i) => c.shown ? (
          <figure key={c.id} className={`tz-card ${c.r}`} style={{ '--rc': RARITY[c.r].color }} data-testid="tz-shown">
            <span className="tz-art">{hasArt(c.id) ? <CardArt id={c.id} still /> : <i aria-hidden="true">{t.icon}</i>}</span>
            <figcaption><b>{c.name}</b><small>{c.text}</small></figcaption>
          </figure>
        ) : (
          <figure key={i} className="tz-card hidden" data-testid="tz-hidden">
            <span className="tz-art"><i aria-hidden="true">?</i></span>
            <figcaption><b>Chapitre secret</b><small>{`Dévoilé dans ${Math.max(1, Math.ceil((Date.parse(c.reveal) - now) / 864e5))} j`}</small></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** In « Nous »: the event going on or the next one, with a live countdown; a tap goes to the collection. */
export function EventHome(props) { return shows('evenements') ? <EventHomeOn {...props} /> : null; }
function EventHomeOn({ onGo }) {
  const [d, setD] = useState(null);
  const now = useNow(1000);
  useEffect(() => { api('GET', '/event').then(setD).catch(() => {}); }, []);
  const ev = d?.live || (d?.next && Date.parse(d.next.start) - now < 30 * 864e5 ? d.next : null);
  if (!ev) return null;
  const live = !!d.live;
  return (
    <button type="button" className={`ev-home${live ? ' live' : ''}`} style={{ '--ec': ev.color || '#ffd23f' }} onClick={onGo} data-testid="event-home">
      <span className="eh-ic" aria-hidden="true">{ev.icon}</span>
      <span className="eh-tx">
        <small>{live ? 'Événement en cours · 8 cartes introuvables après' : 'Prochain événement · 48 h seulement'}</small>
        <b>{ev.name}</b>
      </span>
      <Countdown to={live ? ev.end : ev.start} now={now} label={live ? 'Fin de l\'événement' : 'Début de l\'événement'} />
    </button>
  );
}


const ago = iso => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60e3)); return m < 1 ? 'à l\'instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
/** « En direct de tes proches »: the great pulls, the stamps, the sagas completed and the companions, live. */
export function ActivityFeed() {
  const [items, setItems] = useState(null);
  const [all, setAll] = useState(false);
  const [fresh, setFresh] = useState(null);
  usePhotos();
  const load = () => api('GET', '/activity').then(d => setItems(d.items)).catch(() => {});
  useEffect(() => {
    load();
    const r = e => { setFresh(Date.now()); load(); setTimeout(() => setFresh(null), 2500); void e; };
    window.addEventListener('dm-activity', r);
    return () => window.removeEventListener('dm-activity', r);
  }, []);
  useNow(60_000);
  if (!items?.length) return null;
  const list = all ? items : items.slice(0, 4);
  return (
    <section className={`feed${fresh ? ' pulse' : ''}`} aria-label="En direct de tes proches" data-testid="feed">
      <div className="fd-h"><span className="fd-live" aria-hidden="true" /><b>En direct de tes proches</b></div>
      <ul>
        {list.map((x, i) => (
          <li key={x.id} className={i === 0 && fresh ? 'new' : ''}>
            <span className="fd-av" aria-hidden="true">{x.who.name.charAt(0).toUpperCase()}</span>
            <span className="fd-tx"><span><b>{x.who.me ? 'Toi' : x.who.name}</b> {x.text}</span><small>{ago(x.at)}</small></span>
            {x.piece && hasArt(x.piece) ? <span className="fd-art"><CardArt id={x.piece} still /></span> : x.icon ? <span className="fd-ic" aria-hidden="true">{x.icon}</span> : null}
          </li>
        ))}
      </ul>
      {items.length > 4 && <button type="button" className="fd-more" onClick={() => setAll(!all)}>{all ? 'Voir moins' : `Voir tout (${items.length})`}</button>}
    </section>
  );
}
