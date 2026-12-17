import { useState } from 'react';
import { offerPicks, offerEmoji } from '../../shared/offers.js';
import { SERVES, menuPicks } from '../../shared/menu.js';
import { browserApps, store } from './lib.js';
import { PLACE_TYPES } from './places.js';
import { distanceKm, fmtKm } from './lib.js';

/** "Je passe au café, je t'en prends un ?": what to offer (quick picks for the kind of place) and a word. */
export function OfferForm({ place, partner, busy, onSend, onCancel }) {
  const fromMenu = menuPicks(place?.menu);
  const picks = fromMenu.length ? fromMenu.slice(0, 5) : offerPicks(place?.type);
  const [what, setWhat] = useState(picks[0]);
  const [other, setOther] = useState('');
  const [note, setNote] = useState('');
  const final = (other.trim() || what || '').trim();
  return (
    <form className="offerform" onSubmit={async e => { e.preventDefault(); if (final && await onSend({ what: final, note: note.trim(), ...(place ? { place: { name: place.name, type: place.type || null, lat: place.lat, lng: place.lng, menu: place.menu || null } } : {}) })) onCancel?.(); }}>
      <p className="state">{place ? `Tu passes ${place.name ? `à « ${place.name} »` : 'par là'} ? Propose à ${partner.name} de lui prendre :` : `Tu sors ? Propose à ${partner.name} de lui ramener :`}</p>
      {place?.menu && <MenuInfo menu={place.menu} />}
      <div className="opicks" role="radiogroup" aria-label="Ce que tu proposes">
        {picks.map(p => (
          <button key={p} type="button" role="radio" aria-checked={!other.trim() && what === p} className={`chip${!other.trim() && what === p ? ' on' : ''}`} onClick={() => { setWhat(p); setOther(''); }}>{p}</button>
        ))}
      </div>
      <input className="in" maxLength={60} placeholder="Ou autre chose…" value={other} onChange={e => setOther(e.target.value)} aria-label="Autre chose à proposer" />
      <input className="in" maxLength={120} placeholder="Un petit mot (ex. : j'y suis dans 10 min)" value={note} onChange={e => setNote(e.target.value)} aria-label="Petit mot" style={{ marginTop: 8 }} />
      <div className="row">
        <button type="button" className="btn ghost" onClick={onCancel}>Annuler</button>
        <button className="btn" type="submit" disabled={busy || !final}>Proposer à {partner.name}</button>
      </div>
    </form>
  );
}

const fresh = (o, now, min) => now - Date.parse(o.decidedAt || o.boughtAt || o.createdAt) < min * 60_000;

/** Offers worth showing: waiting, accepted, just bought, just declined. */
export const liveOffers = (offers = [], now = Date.now()) => offers.filter(o =>
  o.status === 'pending' || o.status === 'accepted'
  || (o.status === 'bought' && now - Date.parse(o.boughtAt) < 3 * 3600_000)
  || (o.status === 'declined' && fresh(o, now, 60)));

/** Someone offers me something: answer at once, with what I would like. */
export function OfferPrompt({ offers, me, partner, busy, onAct }) {
  const [later, setLater] = useState(() => new Set());
  const [reply, setReply] = useState('');
  const o = (offers || []).find(x => x.status === 'pending' && x.to === me.id && !later.has(x.id));
  if (!o) return null;
  const e = offerEmoji(o.what, o.place?.type);
  return (
    <section className="moodbar offerbar" role="alertdialog" aria-labelledby={`of-${o.id}`} data-testid="offer-prompt">
      <div className="mood-top">
        <h3 id={`of-${o.id}`}>{o.place ? `${partner.name} passe à « ${o.place.name} » ${e}` : `${partner.name} te rend un service ${e}`}</h3>
        <button className="x" aria-label="Répondre plus tard" onClick={() => setLater(s => new Set(s).add(o.id))}>×</button>
      </div>
      <p className="offer-q">Tu veux <b>{o.what}</b> ?</p>
      {o.note && <p className="d-note">« {o.note} »</p>}
      {o.place?.menu && <MenuInfo menu={o.place.menu} />}
      <input className="in" maxLength={100} placeholder="Ta commande, précise (facultatif)" value={reply} onChange={ev => setReply(ev.target.value)} aria-label="Ta commande" />
      <div className="row tight">
        <button className="btn ghost sm" disabled={busy} onClick={async () => { if (await onAct(o, 'decline')) setReply(''); }}>Non merci</button>
        <button className="btn sm" disabled={busy} onClick={async () => { if (await onAct(o, 'accept', { reply: reply.trim() })) setReply(''); }}>Oui stp 🥰</button>
      </div>
    </section>
  );
}

/** Brief: the services of the day. */
export function OffersSection({ offers, me, partner, now, myPos, busy, onAct, onNew }) {
  const [form, setForm] = useState(false);
  const live = liveOffers(offers, now);
  return (
    <section className="bsec offers" aria-label="Services">
      <h3>Services ☕{live.length > 0 && <span className="count">{live.length}</span>}</h3>
      {form ? <OfferForm partner={partner} busy={busy} onSend={onNew} onCancel={() => setForm(false)} />
        : <button className="btn ghost sm newoffer" onClick={() => setForm(true)}>Je sors : je ramène quelque chose à {partner.name} ?</button>}
      <div className="list">
        {live.map(o => {
          const mine = o.from === me.id;
          const t = PLACE_TYPES[o.place?.type];
          const km = o.place ? distanceKm(myPos, o.place) : null;
          const state = {
            pending: mine ? `En attente de la réponse de ${partner.name}…` : `${partner.name} te propose ça`,
            accepted: mine ? `${partner.name} a dit oui 🥰` : `Tu as dit oui, ${partner.name} s'en occupe`,
            bought: mine ? 'Acheté ✓ Plus qu\'à lui apporter !' : `${partner.name} a ta commande, ça arrive 🎁`,
            declined: mine ? `${partner.name} passe son tour` : 'Tu as dit non merci',
          }[o.status];
          return (
            <article key={o.id} className={`date offer ${o.status}`} data-testid="offer">
              <div className="d-top">
                <span className="placeico sm" style={{ background: t?.color || 'var(--pink)' }} aria-hidden="true">{offerEmoji(o.what, o.place?.type)}</span>
                <span className="d-tx"><b>{o.what}</b><small>{mine ? `Pour ${partner.name}` : `De ${partner.name}`}{o.place ? ` · ${o.place.name}` : ''}{km != null ? ` · ${fmtKm(km)}` : ''}</small></span>
              </div>
              {o.reply && <p className="d-note">Commande : « {o.reply} »</p>}
              {!mine && o.status === 'pending' && o.place?.menu && <MenuInfo menu={o.place.menu} />}
              <p className="d-state">{state}</p>
              <div className="row tight">
                {!mine && o.status === 'pending' && <button className="btn ghost sm" disabled={busy} onClick={() => onAct(o, 'decline')}>Non merci</button>}
                {!mine && o.status === 'pending' && <button className="btn sm" disabled={busy} onClick={() => onAct(o, 'accept', { reply: '' })}>Oui stp 🥰</button>}
                {mine && o.status === 'accepted' && <button className="btn sm" disabled={busy} onClick={() => onAct(o, 'bought')}>C'est acheté ✓</button>}
                {(o.status === 'pending' && mine) || o.status === 'accepted' ? <button className="btn ghost sm" disabled={busy} onClick={() => onAct(o, 'cancel')}>Annuler</button> : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** What a restaurant, bar or café serves (Google), its price range and its menu online. */
export function MenuInfo({ menu }) {
  const [pick, setPick] = useState(false);
  if (!menu) return null;
  const items = SERVES.filter(x => menu.serves?.includes(x[0]));
  return (
    <div className="menuinfo" data-testid="menu">
      <p className="mi-h">Au menu{menu.price ? <span className="mi-p"> · {menu.price}</span> : null}</p>
      {items.length > 0 && <ul className="mi-list">{items.map(([k, l, e]) => <li key={k}><span aria-hidden="true">{e}</span> {l}</li>)}</ul>}
      {menu.url && (pick ? (
        <div className="navapps webapps">
          {browserApps(menu.url).map((a, i) => <a key={a.id} className={`btn sm${i ? ' ghost' : ''}`} href={a.url} target="_blank" rel="noreferrer" onClick={() => { store.set('dm_browser', a.id); setPick(false); }}>{a.label}</a>)}
        </div>
      ) : <button type="button" className="more mi-url" onClick={() => setPick(true)}>Voir la carte du lieu ↗</button>)}
    </div>
  );
}
