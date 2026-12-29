import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { createPet } from './pet3d.js';
import { CardArt, hasArt } from './cardArt.jsx';
import { usePhotos } from './cardPhoto.js';

/* « Compagnon »: my fantastic creature in 3D. I feed it (fantastic food, bought with Balisou coins), play with it,
   cuddle it, let it nap; it grows when it is well looked after. I can adopt others, and leave one with someone close
   who accepts to look after it. */
const toast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
const RAR = { commune: ['Commune', '#9aa3c7'], rare: ['Rare', '#4fc3ff'], epique: ['Épique', '#c58cff'], legendaire: ['Légendaire', '#ffc23d'] };
const MOOD_E = { radieux: '😍', heureux: '😊', bien: '🙂', triste: '😢', faim: '🥺', fatigue: '😪' };
const mins = ms => (ms >= 60e3 ? `${Math.ceil(ms / 60e3)} min` : `${Math.ceil(ms / 1000)} s`);

/** The 3D creature (three.js), with what it does. */
function Pet3D({ look, stage, smile, asleep, sad, warms, habitat, react, className = '' }) {
  const ref = useRef(null), pet = useRef(null);
  useEffect(() => {
    let p = null;
    try { p = createPet(ref.current, { look, stage, smile, asleep, warms, habitat }); pet.current = p; if (localStorage.getItem('loove_test_pet')) window.__pet = p; } catch { /* no WebGL: the picture stays empty */ }
    return () => { p?.dispose(); pet.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { pet.current?.set({ look, stage, smile, asleep, sad, warms, habitat }); }, [look, stage, smile, asleep, sad, warms, habitat]);
  useEffect(() => { if (react) pet.current?.react(react.kind); }, [react]);
  return <canvas ref={ref} className={`pet-canvas ${className}`} aria-hidden="true" />;
}

/** Little bursts over the creature: hearts, the food going in, sparks, « +14 ». */
function Bursts({ list }) {
  return <div className="pet-bursts" aria-hidden="true">{list.map(b => (
    <span key={b.id} className={`pb pb-${b.kind}`} style={{ '--x': `${b.x}%`, '--d': `${b.d}s` }}>{b.t}</span>
  ))}</div>;
}

function Stat({ icon, label, v, tone }) {
  return (
    <div className={`pet-stat${v < 25 ? ' low' : ''}`} style={{ '--c': tone }} role="meter" aria-label={label} aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <span className="ps-ic" aria-hidden="true">{icon}</span>
      <span className="ps-tx"><small>{label}</small><span className="ps-bar"><i style={{ width: `${v}%` }} /></span></span>
      <b>{v}</b>
    </div>
  );
}

function FoodSheet({ pet, d, onClose, onFeed, onBought }) {
  const [tab, setTab] = useState('pantry'); // the free biscuit is always in the pantry
  const [busy, setBusy] = useState(false);
  const sp = d.species.find(s => s.id === pet.species);
  const pantry = [d.foods.find(f => f.id === 'biscuit'), ...d.foods.filter(f => d.food[f.id] > 0)];
  async function buy(f, n) {
    setBusy(true);
    try { const r = await api('POST', '/food/buy', { food: f.id, n }); onBought(f.id, r.n, r.coins); navigator.vibrate?.(15); toast(`${f.icon} ${f.name} ×${n}`, 'Rangé dans ton garde-manger'); }
    catch (e) { toast(e.message, e.status === 402 ? 'Gagne des pièces en jouant, en tamponnant des lieux ou dans la boutique' : '', 'bad'); } finally { setBusy(false); }
  }
  // a plain function, not a component: a component defined here would be a new type on every render, and the
  // list would be rebuilt under the finger (a tap on « Donner » could be lost while the room re-renders)
  const item = (f, shop = false) => {
    const fav = sp.likes.includes(f.id);
    return (
      <div key={f.id} className={`food${fav ? ' fav' : ''}`} data-testid={shop ? 'food-shop' : 'food-item'}>
        <span className="fd-ic" aria-hidden="true">{f.icon}</span>
        <span className="fd-tx"><b>{f.name}{fav && <i className="fd-fav">Son plat préféré</i>}</b><small>{f.text}</small>
          <span className="fd-fx"><i>🍖 +{f.sat}</i><i>💛 +{f.joy}</i>{f.nrg > 0 && <i>⚡ +{f.nrg}</i>}<i>🌱 +{f.xp}</i></span></span>
        {shop ? (
          <span className="fd-buy"><button className="btn sm" disabled={busy} onClick={() => buy(f, 1)}><span className="coin sm" aria-hidden="true" />{f.price}</button><button className="fd-5" disabled={busy} onClick={() => buy(f, 5)}>×5</button></span>
        ) : (
          <button className="btn sm" disabled={busy || pet.asleep} onClick={() => onFeed(f)} data-testid="food-give">{f.price ? `Donner · ${d.food[f.id]}` : 'Donner'}</button>
        )}
      </div>
    );
  };
  return createPortal(
    <div className="pet-sheet" role="dialog" aria-modal="true" aria-label="Nourriture" onClick={onClose} data-testid="food-sheet">
      <div className="pet-sheet-in" onClick={e => e.stopPropagation()}>
        <span className="pet-grab" aria-hidden="true" />
        <div className="fs-head"><h3>Nourriture fantastique</h3><span className="shop-coins"><span className="coin sm" aria-hidden="true" />{d.coins}</span></div>
        <div className="seg fs-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'pantry'} onClick={() => setTab('pantry')}>Garde-manger</button>
          <button role="tab" aria-selected={tab === 'shop'} onClick={() => setTab('shop')} data-testid="food-shop-tab">Épicerie</button>
        </div>
        <div className="fs-list">
          {tab === 'pantry' ? pantry.map(f => item(f)) : d.foods.filter(f => f.price).sort((a, b) => (sp.likes.includes(b.id) ? 1 : 0) - (sp.likes.includes(a.id) ? 1 : 0)).map(f => item(f, true))}
        </div>
      </div>
    </div>, document.body);
}

function Adopt({ d, onDone, onClose }) {
  const owned = new Set(d.mine.map(p => p.species));
  const [i, setI] = useState(Math.max(0, d.species.findIndex(s => !owned.has(s.id))));
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const sp = d.species[i];
  const touch = useRef(null);
  async function adopt() {
    setBusy(true);
    try { const r = await api('POST', '/pets/adopt', { species: sp.id, name: name.trim() || undefined }); navigator.vibrate?.([20, 40, 20]); onDone(r.pet); }
    catch (e) { toast(e.message, e.status === 402 ? 'Gagne des pièces en jouant, en tamponnant des lieux ou dans la boutique' : '', 'bad'); } finally { setBusy(false); }
  }
  const go = k => { setI((i + k + d.species.length) % d.species.length); setName(''); };
  const [r, rc] = RAR[sp.r];
  return (
    <div className="adopt" data-noswipe style={{ '--h1': sp.habitat[0], '--h2': sp.habitat[1], '--h3': sp.habitat[2] }} data-testid="adopt"
      // swiping changes companion, except on the companion itself: there the finger spins it
      onTouchStart={e => { touch.current = e.target.closest?.('.ad-stage') ? null : e.touches[0].clientX; }}
      onTouchEnd={e => { if (touch.current == null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); }}>
      <div className="ad-main">
      <div className="ad-top">
        <span className="ad-k">{d.mine.length ? 'Adopter un compagnon' : 'Choisis ton premier compagnon'}</span>
        {onClose && <button className="ad-x" onClick={onClose} aria-label="Fermer">✕</button>}
      </div>
      <div className="ad-stage" data-noswipe>
        <button className="ad-arrow l" onClick={() => go(-1)} aria-label="Compagnon précédent">‹</button>
        <Pet3D look={sp.look} habitat={sp.habitat} stage={2} smile={0.8} asleep={false} className="ad-canvas" />
        <button className="ad-arrow r" onClick={() => go(1)} aria-label="Compagnon suivant">›</button>
      </div>
      <div className="ad-dots" aria-hidden="true">{d.species.map((s, k) => <i key={s.id} className={k === i ? 'on' : ''} />)}</div>
      <div className="ad-cta">
        {owned.has(sp.id) ? <p className="ad-owned">Déjà dans ta famille</p> : (<>
          <div className="ad-row">
            <input className="in ad-name" value={name} onChange={e => setName(e.target.value.slice(0, 18))} placeholder={`Son nom (${sp.name.split(' ')[0]}…)`} aria-label="Son nom" />
            <button className="btn ad-go" disabled={busy} onClick={adopt} data-testid="adopt-go">{sp.price ? <>Adopter · <span className="coin sm" aria-hidden="true" />{sp.price}</> : 'Adopter · offert'}</button>
          </div>
          <small className="muted ad-bal">{`Tu as ${d.coins} pièces`}</small>
        </>)}
      </div>
      </div>
      <div className="ad-card">
        <span className="ad-r" style={{ color: rc }}>{r} · {sp.saga}</span>
        <h2>{sp.icon} {sp.name}</h2>
        <p>{sp.text}</p>
        <p className="ad-likes">Adore : {sp.likes.map(id => d.foods.find(f => f.id === id)).filter(Boolean).map(f => `${f.icon} ${f.name}`).join(' · ')}</p>
      </div>
    </div>
  );
}

function EntrustSheet({ pet, onClose, onDone }) {
  const people = window.__looveWho?.people || [];
  const [busy, setBusy] = useState(false);
  async function send(p) {
    setBusy(true);
    try { await api('POST', `/pets/${pet.id}/entrust`, { to: p.id }); toast(`Demande envoyée à ${p.name}`, `${pet.name} part chez ${p.name} dès que c'est accepté`); onDone(); }
    catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  return createPortal(
    <div className="pet-sheet" role="dialog" aria-modal="true" aria-label="Confier mon compagnon" onClick={onClose} data-testid="entrust-sheet">
      <div className="pet-sheet-in" onClick={e => e.stopPropagation()}>
        <span className="pet-grab" aria-hidden="true" />
        <h3>{`Confier ${pet.name}`}</h3>
        <p className="muted small">Pendant ton absence, la personne choisie le nourrit, joue avec lui et le câline (elle gagne quelques pièces pour ça). Tu le récupères quand tu veux.</p>
        {!people.length ? <p className="muted">Ajoute des proches pour pouvoir le confier.</p>
          : <div className="en-list">{people.map(p => <button key={p.id} className="en-p" disabled={busy} onClick={() => send(p)} data-testid="entrust-to"><b>{p.name}</b><small>Lui demander</small></button>)}</div>}
      </div>
    </div>, document.body);
}

export default function Companion() {
  const [d, setD] = useState(null);
  const [cur, setCur] = useState(null);
  const [adopting, setAdopting] = useState(false);
  const [food, setFood] = useState(false);
  const [entrust, setEntrust] = useState(false);
  const [react, setReact] = useState(null);
  const [bursts, setBursts] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = () => api('GET', '/pets').then(x => { setD(x); setCur(c => c || x.mine.find(p => p.active)?.id || x.mine[0]?.id || x.sitting[0]?.id || null); }).catch(e => toast(e.message, '', 'bad'));
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    const r = () => load();
    window.addEventListener('dm-pets', r); window.addEventListener('dm-coins', r);
    return () => { clearInterval(t); window.removeEventListener('dm-pets', r); window.removeEventListener('dm-coins', r); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const all = d ? [...d.mine, ...d.sitting] : [];
  const pet = all.find(p => p.id === cur) || all[0] || null;
  const sp = pet && d.species.find(s => s.id === pet.species);
  const burst = (kind, items) => {
    const id0 = Date.now();
    setBursts(b => [...b, ...items.map((t, k) => ({ id: `${id0}-${k}`, kind, t, x: 30 + Math.random() * 40, d: 0.9 + Math.random() * 0.8 }))]);
    setTimeout(() => setBursts(b => b.filter(x => !x.id.startsWith(`${id0}-`))), 2200);
  };
  const replace = np => setD(x => ({ ...x, mine: x.mine.map(p => (p.id === np.id ? np : p)), sitting: x.sitting.map(p => (p.id === np.id ? np : p)) }));
  async function act(a, f = null) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api('POST', `/pets/${pet.id}/act`, { act: a, ...(f ? { food: f.id } : {}) });
      replace(r.pet);
      if (f && r.left != null) setD(x => ({ ...x, food: { ...x.food, [f.id]: r.left } }));
      if (r.hatched) { setReact({ kind: 'evolve', k: Date.now() }); burst('spark', ['✨', '✨', '🎉', '✨']); toast(`${sp.icon} ${r.pet.name} est né !`, 'Prends-en bien soin : il grandira'); navigator.vibrate?.([40, 60, 40, 60, 120]); }
      else if (a === 'warm') { setReact({ kind: 'hug', k: Date.now() }); burst('heart', ['🔥']); }
      else if (a === 'feed') { setReact({ kind: 'eat', k: Date.now() }); burst('food', r.fav ? [f.icon, '💖', f.icon] : [f.icon]); setFood(false); }
      else if (a === 'play') { setReact({ kind: 'play', k: Date.now() }); burst('spark', ['⭐', '✨', '💫']); }
      else if (a === 'hug') { setReact({ kind: 'hug', k: Date.now() }); burst('heart', ['💗', '💕', '💗']); }
      if (r.xp) burst('xp', [`+${r.xp}`]);
      if (r.coins) toast(`+${r.coins} pièces`, `Merci de garder ${r.pet.name}`);
      if (r.capped) toast(`${r.pet.name} a assez grandi pour aujourd'hui`, 'Il continue d\'apprécier tes soins');
      if (r.evolved) { setReact({ kind: 'evolve', k: Date.now() }); burst('spark', ['🌟', '✨', '🌟', '✨']); toast(`${sp.icon} ${r.pet.name} est devenu ${r.evolved} !`, 'Il a grandi grâce à tes soins'); navigator.vibrate?.([40, 60, 40, 60, 160]); }
      navigator.vibrate?.(12);
    } catch (e) { toast(e.message, '', 'bad'); setReact({ kind: 'sad', k: Date.now() }); } finally { setBusy(false); }
  }
  async function decide(p, a) {
    try { await api('POST', `/pets/${p.id}/sit/${a}`, {}); toast(a === 'accept' ? `Tu gardes ${p.name} 💛` : 'Demande refusée', a === 'accept' ? 'Retrouve-le dans tes compagnons' : ''); load(); if (a === 'accept') setCur(p.id); }
    catch (e) { toast(e.message, '', 'bad'); }
  }
  async function bringBack() {
    try { await api('POST', `/pets/${pet.id}/return`, {}); toast(pet.owner === window.__looveMe ? `${pet.name} est rentré à la maison` : `Tu as rendu ${pet.name}`); setCur(null); load(); }
    catch (e) { toast(e.message, '', 'bad'); }
  }
  async function rename() {
    const n = window.prompt('Son nouveau nom', pet.name);
    if (!n?.trim()) return;
    try { await api('POST', `/pets/${pet.id}/rename`, { name: n.trim() }); load(); } catch (e) { toast(e.message, '', 'bad'); }
  }
  const growth = useMemo(() => (pet?.next ? Math.max(0, Math.min(100, ((pet.xp - pet.next.from) / (pet.next.xp - pet.next.from)) * 100)) : 100), [pet]);

  if (!d) return <div className="companion loading" data-testid="companion"><span className="pet-spin" aria-hidden="true" /></div>;
  if (!pet || adopting) {
    return <div className="companion" data-testid="companion">
      <Adopt d={d} onClose={pet ? () => setAdopting(false) : null} onDone={np => { setAdopting(false); setCur(np.id); load(); }} />
      {d.asked.map(p => <AskBanner key={p.id} p={p} onDecide={decide} />)}
    </div>;
  }
  const mine = pet.owner === window.__looveMe || d.mine.some(p => p.id === pet.id);
  const away = mine && !!pet.sitter; // entrusted to a friend: only the friend looks after it
  const egg = pet.stage === 0;
  return (
    <div className="companion" style={{ '--h1': sp.habitat[0], '--h2': sp.habitat[1], '--h3': sp.habitat[2], '--glow': sp.look.glow }} data-testid="companion">
      <div className="pet-sky" aria-hidden="true"><i /><i /><i /></div>
      <div className="pet-main">
      {d.asked.map(p => <AskBanner key={p.id} p={p} onDecide={decide} />)}
      <nav className="pet-family" aria-label="Mes compagnons">
        {all.map(p => {
          const s = d.species.find(x => x.id === p.species);
          return <button key={p.id} className={`pf${p.id === pet.id ? ' on' : ''}${p.owner !== window.__looveMe && !d.mine.some(m => m.id === p.id) ? ' guest' : ''}`} onClick={() => setCur(p.id)} aria-pressed={p.id === pet.id} aria-label={p.name}><span aria-hidden="true">{s.icon}</span><small>{p.name}</small></button>;
        })}
        <button className="pf add" onClick={() => setAdopting(true)} aria-label="Adopter un compagnon" data-testid="pet-adopt-more"><span aria-hidden="true">＋</span><small>Adopter</small></button>
      </nav>
      <header className="pet-head">
        <button className="pet-name" onClick={mine ? rename : undefined} disabled={!mine}><b>{pet.name}</b>{mine && <i aria-hidden="true">✎</i>}</button>
        <div className="pet-tags">
          <span className="pt stage">{pet.stageName}</span>
          <span className="pt">{sp.name}</span>
          {!egg && <span className={`pt mood m-${pet.mood.id}`}>{pet.asleep ? '💤 Endormi' : `${MOOD_E[pet.mood.id]} ${pet.mood.name}`}</span>}
          {pet.temper && <span className="pt">{pet.temper}</span>}
        </div>
        {!mine && <p className="pet-guest">{`Tu gardes ${pet.name} pour ${pet.ownerName}`}</p>}
        {mine && pet.sitter && <p className="pet-guest">{`En ce moment chez ${pet.sitterName}, qui s'en occupe`}</p>}
      </header>
      <div className="pet-stage" data-noswipe onClick={() => !egg && !busy && !away && act('hug')} role="button" tabIndex={-1} aria-label={`${pet.name} : le câliner`}>
        <Pet3D look={sp.look} habitat={sp.habitat} stage={pet.stage} smile={pet.mood?.smile ?? 0.6} asleep={pet.asleep} sad={['triste', 'faim'].includes(pet.mood?.id)} warms={pet.warms} react={react} />
        {pet.asleep && <div className="pet-zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></div>}
        <Bursts list={bursts} />
      </div>
      {away ? (
        <section className="pet-away" data-testid="pet-away">
          <p>{`${pet.name} est chez ${pet.sitterName} : c'est ${pet.sitterName} qui s'en occupe pour l'instant.`}</p>
          <small className="muted">Fais-le rentrer pour t'en occuper à nouveau.</small>
        </section>
      ) : egg ? (
        <section className="pet-egg">
          <p>{`Un œuf de ${sp.name}. Réchauffe-le pour qu'il éclose (${pet.warms}/${pet.hatch}).`}</p>
          <button className="btn pet-warm" disabled={busy} onClick={() => act('warm')} data-testid="pet-warm">🔥 Réchauffer l'œuf</button>
        </section>
      ) : (
        <section className="pet-acts" aria-label="S'en occuper">
          <button className="pa feed" disabled={busy || pet.asleep} onClick={() => setFood(true)} data-testid="pet-feed"><span aria-hidden="true">🍖</span><b>Nourrir</b>{pet.cool.feed > 0 && <small>{mins(pet.cool.feed)}</small>}</button>
          <button className="pa play" disabled={busy || pet.asleep || pet.cool.play > 0} onClick={() => act('play')} data-testid="pet-play"><span aria-hidden="true">🎾</span><b>Jouer</b>{pet.cool.play > 0 && <small>{mins(pet.cool.play)}</small>}</button>
          <button className="pa hug" disabled={busy || pet.cool.hug > 0} onClick={() => act('hug')} data-testid="pet-hug"><span aria-hidden="true">💗</span><b>Câliner</b>{pet.cool.hug > 0 && <small>{mins(pet.cool.hug)}</small>}</button>
          <button className="pa nap" disabled={busy} onClick={() => act(pet.asleep ? 'wake' : 'nap')} data-testid="pet-nap"><span aria-hidden="true">{pet.asleep ? '☀️' : '🌙'}</span><b>{pet.asleep ? 'Réveiller' : 'Sieste'}</b></button>
        </section>
      )}
      </div>
      {!egg && (<>
        <section className="pet-stats" aria-label="Ses besoins">
          <Stat icon="🍖" label="Satiété" v={pet.sat} tone="#ff9f43" />
          <Stat icon="💛" label="Joie" v={pet.joy} tone="#ffd23f" />
          <Stat icon="⚡" label="Énergie" v={pet.nrg} tone="#3ee6ff" />
        </section>
        <PetCard pet={pet} sp={sp} />
        <section className="pet-grow" aria-label="Croissance">
          <div className="pg-row"><b>{pet.next ? `Vers « ${pet.next.name} »` : 'Forme ancestrale atteinte'}</b><small>{pet.next ? `${pet.xp} / ${pet.next.xp}` : '✨'}</small></div>
          <span className="pg-bar"><i style={{ width: `${growth}%` }} /></span>
          <small className="muted">{pet.next ? 'Il grandit quand il est bien nourri, joyeux et reposé.' : 'Il a atteint sa forme la plus rare.'}</small>
        </section>
      </>)}
      <footer className="pet-foot">
        {mine && !pet.sitter && !pet.sitReq && <button className="btn ghost" onClick={() => setEntrust(true)} data-testid="pet-entrust">🤝 Confier à un proche</button>}
        {mine && pet.sitReq && !pet.sitter && <p className="muted small">{`En attente de la réponse de ${pet.sitReqName}…`}</p>}
        {(pet.sitter || pet.sitReq) && <button className="btn ghost" onClick={bringBack} data-testid="pet-return">{mine ? '🏠 Le faire rentrer' : `🏠 Rendre ${pet.name} à ${pet.ownerName}`}</button>}
      </footer>
      {food && <FoodSheet pet={pet} d={d} onClose={() => setFood(false)} onFeed={f => act('feed', f)} onBought={(id, n, coins) => setD(x => ({ ...x, food: { ...x.food, [id]: n }, coins }))} />}
      {entrust && <EntrustSheet pet={pet} onClose={() => setEntrust(false)} onDone={() => { setEntrust(false); load(); }} />}
    </div>
  );
}

function AskBanner({ p, onDecide }) {
  return (
    <div className="pet-ask" data-testid="pet-ask">
      <span aria-hidden="true">🤝</span>
      <span className="pa-tx"><b>{`${p.ownerName} te confie ${p.name}`}</b><small>Acceptes-tu de t'en occuper pendant son absence ?</small></span>
      <span className="pa-btns"><button className="btn sm" onClick={() => onDecide(p, 'accept')} data-testid="pet-ask-ok">Oui</button><button className="btn ghost sm" onClick={() => onDecide(p, 'decline')}>Non</button></span>
    </div>
  );
}

/** Its card: the companion painted like the cards of the sagas, at its age (appears once painted). */
function PetCard({ pet, sp }) {
  usePhotos();
  const [big, setBig] = useState(false);
  const id = `p-${pet.species}-${pet.stage}`;
  if (!hasArt(id)) return null;
  return <>
    <button type="button" className="pet-card" onClick={() => setBig(true)} data-testid="pet-card" aria-label={`La carte de ${pet.name}`}>
      <span className="pc-art"><CardArt id={id} still /></span>
      <span className="pc-tx"><small>Sa carte</small><b>{pet.name}</b><span>{`${sp.name} · ${pet.stageName}`}</span></span>
      <i aria-hidden="true">›</i>
    </button>
    {big && createPortal(
      <div className="pet-sheet pet-zoomcard" role="dialog" aria-modal="true" aria-label={`La carte de ${pet.name}`} onClick={() => setBig(false)}>
        <div className="pzc" style={{ '--glow': sp.look.glow }}><CardArt id={id} big /><b>{pet.name}</b><small>{`${sp.name} · ${pet.stageName}`}</small></div>
      </div>, document.body)}
  </>;
}
