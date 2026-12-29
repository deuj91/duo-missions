import { on as shows } from '../../shared/features.js';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { RARITY } from '../../shared/collection.js';
import { CardArt, hasArt } from './cardArt.jsx';
import { usePhotos } from './cardPhoto.js';
import { PackOpen } from './Cards.jsx';
import { ShareBtn } from './ShareBtn.jsx';

/* 48-hour events: a mini-saga of 8 cards that can only be found while it lasts. A banner with the time left
   (or the next one to come), a sheet with the 8 cards, a free booster a day and more for coins. */
const toast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
const GEMS = { commune: 1, rare: 2, epique: 3, legendaire: 4 };
function leftOf(iso, now) {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return 'quelques secondes';
  const h = Math.floor(ms / 3600e3), m = Math.floor(ms / 60e3) % 60;
  return h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}
function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

function EventCard({ c, ev, onOpen }) {
  usePhotos();
  const art = hasArt(c.id);
  return (
    <button type="button" className={`ev-card ${c.r}${c.have ? ' have' : ' locked'}`} style={{ '--rc': RARITY[c.r].color, '--ec': ev.color }} onClick={() => c.have && onOpen(c)} aria-label={c.have ? `${c.name}, ${RARITY[c.r].name}` : `Carte ${c.n}, ${RARITY[c.r].name}, à trouver`} data-testid="ev-card">
      <span className="ev-art">{c.have ? (art ? <CardArt id={c.id} still /> : <i aria-hidden="true">{ev.icon}</i>) : <i aria-hidden="true">?</i>}</span>
      <span className="ev-n">{c.n}</span>
      <span className="ev-gems" aria-hidden="true">{'◆'.repeat(GEMS[c.r])}</span>
      {c.have && <b className="ev-name">{c.name}</b>}
    </button>
  );
}

function EventSheet({ d, onClose, onChanged }) {
  const now = useNow(1000);
  const ev = d.live;
  const [pack, setPack] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [card, setCard] = useState(null);
  async function open(pay) {
    setBusy(true);
    try {
      const r = await api('POST', '/event/open', pay ? { pay: true } : {});
      setPack({ cards: r.cards.map(c => ({ ...c, e: ev.icon })), back: r.back });
      setSure(false);
    } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  return <>
    {createPortal(
    <div className="pc-sheet" role="dialog" aria-modal="true" aria-label={ev.name} onClick={onClose} data-testid="event-sheet">
      <div className="pc-sheet-in ev-sheet" style={{ '--ec': ev.color }} onClick={e => e.stopPropagation()}>
        <span className="ev-badge">Événement 48 h · {ev.found}/8</span>
        <h3><span aria-hidden="true">{ev.icon}</span> {ev.name}</h3>
        <p className="ev-syn">{ev.synopsis}</p>
        <p className="ev-left" data-testid="event-left">{`Plus que ${leftOf(ev.end, now)} : ensuite, ces cartes ne reviendront jamais`}</p>
        <div className="ev-grid">{ev.cards.map(c => <EventCard key={c.id} c={c} ev={ev} onOpen={setCard} />)}</div>
        {ev.free
          ? <button className="btn ev-open" disabled={busy} onClick={() => open(false)} data-testid="event-open">🎁 Ouvrir mon booster gratuit</button>
          : <button className={`btn ev-open${sure ? ' sure' : ''}`} disabled={busy} onClick={() => (sure ? open(true) : setSure(true))} data-testid="event-buy">{sure ? `Confirmer : ${ev.price} pièces` : `Un autre booster · ${ev.price} pièces`}</button>}
        <small className="muted">3 cartes, rare au minimum. Un booster gratuit chaque jour de l'événement. Un doublon rapporte 10 pièces.</small>
        <button className="btn ghost" onClick={onClose}>Fermer</button>
      </div>
      {card && (
        <div className="pc-sheet ev-zoom" onClick={e => { e.stopPropagation(); setCard(null); }}>
          <div className="pc-sheet-in" onClick={e => e.stopPropagation()}>
            <div className={`ev-big ${card.r}`} style={{ '--rc': RARITY[card.r].color }}><EventCard c={card} ev={ev} onOpen={() => {}} /></div>
            <h3>{card.name}</h3>
            <span className="pc-rar" style={{ color: RARITY[card.r].color }}>{RARITY[card.r].name}</span>
            <p className="ev-syn">{card.text}</p>
            {card.no && <p className="pc-ed-line">{`Exemplaire n° ${card.no} sur ${card.owners} dans le monde`}</p>}
            <ShareBtn p={{ ...card, e: ev.icon }} />
            <button className="btn ghost" onClick={() => setCard(null)}>Fermer</button>
          </div>
        </div>
      )}
    </div>, document.body)}
    {/* outside the sheet: a tap in the booster must not close it */}
    {pack && <PackOpen cards={pack.cards} label={`${ev.icon} ${ev.name}`} look="gold" onDone={() => { if (pack.back) toast(`+${pack.back} pièces`, 'Tes doublons transformés'); setPack(null); onChanged(); }} />}
  </>;
}

/** The banner at the top of the collection: the event going on (with its countdown), or the next one. */
export function EventBanner(props) { return shows('evenements') ? <EventBannerOn {...props} /> : null; }
function EventBannerOn() {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(false);
  const now = useNow();
  const load = () => api('GET', '/event').then(setD).catch(() => {});
  useEffect(() => { load(); }, []);
  if (!d) return null;
  if (d.live) {
    const ev = d.live;
    return (
      <>
        <button type="button" className="ev-banner live" style={{ '--ec': ev.color }} onClick={() => setOpen(true)} data-testid="event-banner">
          <span className="ev-ic" aria-hidden="true">{ev.icon}</span>
          <span className="ev-tx">
            <small>{`Événement · encore ${leftOf(ev.end, now)}`}</small>
            <b>{ev.name}</b>
            <span>{ev.free ? 'Ton booster gratuit t\'attend · 8 cartes introuvables après' : `${ev.found}/8 cartes · introuvables après l'événement`}</span>
          </span>
          {ev.free && <span className="ev-dot" aria-hidden="true" />}
        </button>
        {open && <EventSheet d={d} onClose={() => setOpen(false)} onChanged={load} />}
      </>
    );
  }
  if (d.next && Date.parse(d.next.start) - now < 14 * 864e5) {
    return (
      <div className="ev-banner soon" data-testid="event-soon">
        <span className="ev-ic" aria-hidden="true">{d.next.icon}</span>
        <span className="ev-tx"><small>Prochain événement</small><b>{d.next.name}</b><span>{`Dans ${leftOf(d.next.start, now)} · 48 h seulement`}</span></span>
      </div>
    );
  }
  return null;
}
