import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { later } from './lazy.jsx';
import { useSwipeClose } from './gestures.js';
const QR = later(() => import('./QR.jsx'));
import { Safe } from './ErrorBoundary.jsx';
import { api, store, seenLabel, fanfare } from './lib.js';
import { Avatar, Sheet } from './ui.jsx';
import { LooveDays, StreakBadge } from './ChatExtras.jsx';
import { MOODS } from '../../shared/moods.js';
const Chat = later(() => import('./Chat.jsx'));
const Album = later(() => import('./Album.jsx'));
const Danger = later(() => import('./Settings.jsx'), 'Danger');
import { ReportForm } from './Report.jsx';
import { TripForm, ArrivedForm, TripBar, useTripSender } from './Trip.jsx';
const ShopList = later(() => import('./ShopList.jsx'));
import { SosButton, SosBars, SosSettings } from './Sos.jsx';
import { ZonesPane, zoneLine } from './Zones.jsx';
import { batteryLabel } from './battery.js';
import StoriesBar from './Stories.jsx';
const Polls = later(() => import('./Polls.jsx'));

/* ---------- who is around me: partner, friends, people met in circles ---------- */
export function useCircle(state) {
  return useMemo(() => {
    const c = state?.circle || { friends: [], people: {}, circles: [], convs: [], matches: [], activities: [], mine: {} };
    const partner = state?.partner ? { ...state.partner, relation: 'couple', mood: c.partnerMood || null } : null;
    const byId = { ...(c.people || {}) };
    for (const f of c.friends || []) byId[f.id] = f;
    if (partner) byId[partner.id] = partner;
    const names = { [state?.me?.id]: state?.me?.name, ...Object.fromEntries(Object.values(byId).map(p => [p.id, p.name])) };
    const convs = (c.convs || []).map(v => ({ ...v, person: v.kind !== 'circle' ? byId[v.with[0]] : null, names }));
    return { ...c, partner, byId, names, convs };
  }, [state]);
}

const moodLabel = m => (m ? (m.mood === 'other' ? `✏️ ${m.note}` : `${MOODS[m.mood]?.emoji || ''} ${MOODS[m.mood]?.label || ''}`) : '');
const when = iso => new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const ago = iso => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'à l\'instant';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

/* ---------- discussions: the list, then one conversation ---------- */
export function ChatHub({ state, reload, toast }) {
  const c = useCircle(state);
  const [open, setOpen] = useState(false);
  const [convId, setConvId] = useState(null);
  const [pinFor, setPinFor] = useState(null); // long press on a conversation: pin it
  const pressT = useRef(0);
  useEffect(() => {
    const h = e => { setOpen(true); setConvId(e.detail?.conv || null); };
    window.addEventListener('dm-chat', h);
    return () => window.removeEventListener('dm-chat', h);
  }, []);
  useEffect(() => {
    if (!open || convId) return undefined;
    const k = e => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, convId]);
  const hubRef = useRef(null);
  const closeHub = useCallback(() => setOpen(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  useSwipeClose(hubRef, closeHub, { axis: 'x', enabled: open && !convId });
  if (!open) return null;
  const conv = convId && c.convs.find(v => v.id === convId);
  if (conv) return <Safe name="discussion" onClose={() => setConvId(null)}><Chat open conv={conv} me={state.me} onClose={() => setConvId(null)} onRead={() => reload()} reload={reload} toast={toast} walls={state.circle?.walls} since={state.couple?.togetherSince || null} /></Safe>;
  // pinned first (latest pinned on top), then the couple, then the most recent
  const list = [...c.convs].sort((a, b) => (!!b.pinned - !!a.pinned) || (a.pinned && b.pinned ? b.pinned.localeCompare(a.pinned) : 0)
    || (a.kind === 'couple' ? -1 : b.kind === 'couple' ? 1 : (b.last?.at || '').localeCompare(a.last?.at || '')));
  return (
    <div ref={hubRef} className="chat hub" role="dialog" aria-modal="true" aria-label="Discussions">
      <header className="chat-h">
        <div className="chat-who" style={{ paddingLeft: 12 }}><b>Discussions</b><small>{list.length ? `${list.length} conversation${list.length > 1 ? 's' : ''}` : 'Invite tes proches pour discuter'}</small></div>
        <button className="xbtn" onClick={() => setOpen(false)} aria-label="Fermer les discussions">×</button>
      </header>
      <StoriesBar me={state.me} toast={toast} />
      <ul className="convs">
        {list.map(v => (
          <li key={v.id} className={v.pinned ? 'pinned' : ''}>
            <button onClick={() => { if (pressT.current === 'done') { pressT.current = 0; return; } setConvId(v.id); }} data-testid="conv"
              onPointerDown={() => { clearTimeout(pressT.current); pressT.current = setTimeout(() => { pressT.current = 'done'; navigator.vibrate?.(12); setPinFor(v); }, 500); }}
              onPointerUp={() => { if (pressT.current !== 'done') clearTimeout(pressT.current); }} onPointerLeave={() => { if (pressT.current !== 'done') clearTimeout(pressT.current); }}
              onContextMenu={e => { e.preventDefault(); setPinFor(v); }}>
              {v.kind === 'circle' ? <span className="gface" aria-hidden="true">{v.emoji || '👥'}</span> : <Avatar user={v.person} size={42} rel={v.kind === 'couple' ? 'couple' : 'friend'} />}
              <span className="cv-tx">
                <b>{v.pinned && <span className="cv-pin" aria-label="Épinglée">📌</span>}{v.title}{v.kind === 'couple' && (state.couple?.togetherSince ? <LooveDays date={state.couple.togetherSince} /> : ' 💞')}{v.kind === 'dm' && <StreakBadge streak={v.streak} />}</b>
                <small>{v.last ? `${v.last.from === state.me.id ? 'Toi : ' : v.kind === 'circle' ? `${c.names[v.last.from] || ''} : ` : ''}${v.last.body}` : v.kind === 'circle' ? `${v.with.length + 1} membres` : seenLabel(v.person) || 'Écris-lui !'}</small>
              </span>
              <span className="cv-side">
                {v.last && <small>{ago(v.last.at)}</small>}
                {v.unread > 0 && <span className="badge" aria-label={`${v.unread} non lu${v.unread > 1 ? 's' : ''}`}>{v.unread > 9 ? '9+' : v.unread}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {pinFor && (
        <Sheet open title={pinFor.title} onClose={() => setPinFor(null)}>
          <button className="btn" data-testid="conv-pin" onClick={async () => { const v = pinFor; setPinFor(null); try { await api('POST', '/convs/pin', { conv: v.id, on: !v.pinned }); reload(); toast(v.pinned ? 'Discussion désépinglée' : '📌 Discussion épinglée en haut'); } catch (e) { toast(e.message, '', 'bad'); } }}>
            {pinFor.pinned ? 'Retirer l\'épingle' : '📌 Épingler en haut'}
          </button>
        </Sheet>
      )}
      <div className="hub-foot">
        <button className="btn ghost" onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'circle' } })); }}>Nouveau cercle 👥</button>
        <button className="btn" onClick={() => { setOpen(false); window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'invite' } })); }}>Inviter quelqu'un</button>
      </div>
    </div>
  );
}

/* ---------- the people menu: opened by the button at the bottom (tap, or swipe up) ---------- */
export function PeopleDrawer({ state, reload, toast, onCouple }) {
  const c = useCircle(state);
  const [open, setOpen] = useState(false);
  const [pane, setPane] = useState(null); // { kind: 'mood' | 'activity' | 'circle' | 'invite', target }
  const [drag, setDrag] = useState(0);
  const start = useRef(null);
  const btn = useRef(null);
  const panel = useRef(null);
  useEffect(() => {
    const h = e => { setOpen(true); setPane(e.detail?.pane ? { kind: e.detail.pane, target: e.detail.target } : null); };
    const shut = () => { setOpen(false); setPane(null); setDrag(0); }; // a discussion opens: the menu gets out of the way
    window.addEventListener('dm-people', h);
    window.addEventListener('dm-chat', shut);
    return () => { window.removeEventListener('dm-people', h); window.removeEventListener('dm-chat', shut); };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const k = e => { if (e.key === 'Escape' && !document.documentElement.dataset.pointpick) close(); };
    // a tap outside the menu (and outside its button) closes it
    // (not while a point is being chosen on the map for this menu: it is only set aside)
    const out = e => { if (document.documentElement.dataset.pointpick) return; if (!panel.current?.contains(e.target) && !btn.current?.contains(e.target) && !e.target.closest?.('.toast, .confirm, .chat, .matchfx')) close(); };
    window.addEventListener('keydown', k);
    document.addEventListener('pointerdown', out, true);
    return () => { window.removeEventListener('keydown', k); document.removeEventListener('pointerdown', out, true); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { setOpen(false); setPane(null); setDrag(0); };
  const unread = state.chat?.unread || 0;
  const pending = (c.activities || []).filter(a => a.status === 'open' && a.by !== state.me.id && !a.answers[state.me.id]).length;
  const count = (c.partner ? 1 : 0) + c.friends.length;

  const act = async (fn, msg) => { try { const r = await fn(); await reload(); if (msg) toast(...msg); return r || true; } catch (e) { toast(e.message, '', 'bad'); return false; } };

  return (<>
    <button ref={btn} className={`peoplebtn${open ? ' on' : ''}`} aria-expanded={open} aria-controls="people-menu" data-testid="people-btn" aria-label={open ? 'Fermer mes proches' : `Mes proches${pending + unread > 0 ? `, ${pending + unread} nouveauté${pending + unread > 1 ? 's' : ''}` : ''}`}
      onClick={() => (open ? close() : setOpen(true))}
      onTouchStart={e => { start.current = e.touches[0].clientY; }}
      onTouchMove={e => { if (!open && start.current != null && start.current - e.touches[0].clientY > 28) { start.current = null; setOpen(true); } }}>
      <span className="pb-faces" aria-hidden="true">{c.partner ? '💞' : '👥'}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.2" /><path d="M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5" /><circle cx="17" cy="9" r="2.4" /><path d="M16.5 14.2c2.3.2 4 1.7 4.5 4.3" /></svg></span>
      <span>{open ? 'Fermer' : 'Mes proches'}</span>
      {!open && count > 0 && <small>{count}</small>}
      {!open && pending + unread > 0 && <span className="badge">{pending + unread > 9 ? '9+' : pending + unread}</span>}
    </button>
    <div className={`backdrop people-bd${open ? ' on' : ''}`} aria-hidden="true" />
    <section id="people-menu" ref={panel} className={`people${open ? ' on' : ''}`} role="dialog" aria-modal="false" aria-label="Mes proches" aria-hidden={!open}
      style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
      <div className="pp-grab"
        onTouchStart={e => { start.current = e.touches[0].clientY; }}
        onTouchMove={e => { if (start.current != null) setDrag(Math.max(0, e.touches[0].clientY - start.current)); }}
        onTouchEnd={() => { if (drag > 70) close(); else setDrag(0); start.current = null; }}>
        <span aria-hidden="true" />
      </div>
      <header className="pp-h">
        <h2>{pane ? { mood: 'Mon humeur', activity: 'Proposer une activité', circle: 'Nouveau cercle', invite: 'Inviter des proches', person: pane.target?.name, board: 'Classement', album: 'Souvenirs', cset: 'Réglages du cercle', trip: 'Je rentre', zones: 'Mes lieux', arrived: 'Bien arrivé·e', polls: 'Sondages', list: 'Liste partagée' }[pane.kind] : 'Mes proches'}</h2>
        {pane && <button className="link" onClick={() => setPane(null)}>‹ Retour</button>}
        <button className="xbtn" onClick={close} aria-label="Fermer le menu">×</button>
      </header>
      {open && (
        <div className="pp-body">
          {pane?.kind === 'mood' && <MoodFor c={c} target={pane.target} busyAct={act} onDone={() => setPane(null)} />}
          {pane?.kind === 'activity' && <ActivityForm c={c} target={pane.target} preset={pane.preset} busyAct={act} onDone={() => setPane(null)} />}
          {pane?.kind === 'circle' && <NewCircle c={c} busyAct={act} onDone={() => setPane(null)} />}
          {pane?.kind === 'invite' && <Invite me={state.me} busyAct={act} />}
          {pane?.kind === 'person' && <PersonActions p={pane.target} busyAct={act} onDone={() => setPane(null)} />}
          {pane?.kind === 'trip' && <TripForm c={c} busyAct={act} onDone={close} toast={toast} />}
          {pane?.kind === 'zones' && <ZonesPane c={c} busyAct={act} />}
          {pane?.kind === 'arrived' && <ArrivedForm c={c} busyAct={act} onDone={close} />}
          {pane?.kind === 'polls' && <Polls g={c.circles.find(x => x.id === pane.target.id) || pane.target} c={c} me={state.me} busyAct={act} />}
          {pane?.kind === 'list' && <ShopList scope={pane.target.scope} title={pane.target.title} me={state.me} names={c.names} toast={toast} />}
          {pane?.kind === 'board' && <Board g={pane.target} c={c} me={state.me} />}
          {pane?.kind === 'cset' && <CircleSettings g={c.circles.find(x => x.id === pane.target.id) || pane.target} c={c} me={state.me} busyAct={act} onDone={() => setPane(null)} />}
          {pane?.kind === 'album' && <Album scope={pane.target.scope} title={pane.target.title} me={state.me} names={c.names} toast={toast} />}
          {!pane && <PeopleList state={state} c={c} setPane={setPane} act={act} onCouple={onCouple} reload={reload} toast={toast} onChat={conv => { close(); window.dispatchEvent(new CustomEvent('dm-chat', { detail: { conv } })); }} />}
        </div>
      )}
    </section>
  </>);
}

function Row({ p, rel, conv, onChat, setPane, myMood, where }) {
  return (
    <li className="pp-row" data-testid={`person-${rel}`}>
      <Avatar user={p} size={44} rel={rel} />
      <span className="pp-tx">
        <b>{p.name}{p.realName && <span className="realname"> ({p.realName})</span>}</b>
        <small className={p.online ? 'on' : ''}>{seenLabel(p) || (rel === 'couple' ? 'Ton couple' : 'Ami·e')}{p.battery && <span className={`batt${p.battery.level <= 15 && !p.battery.charging ? ' low' : ''}`}> · {batteryLabel(p.battery)}</span>}</small>
        {where && <small className="pp-zone">{where}</small>}
        {p.title && <small className="pp-title" data-noi18n>{`« ${p.title} »`}</small>}
        {p.status && new Date(p.status.until) > new Date() && <small className="pp-status">{p.status.e} {p.status.t}</small>}
        {p.mood && <small className="pp-mood">{moodLabel(p.mood)}</small>}
      </span>
      <span className="pp-acts">
        <button className="ic" onClick={() => setPane({ kind: 'mood', target: p })} aria-label={`Mon humeur pour ${p.name}`} title="Mon humeur pour lui ou elle">{myMood ? MOODS[myMood.mood]?.emoji || '✏️' : '🙂'}</button>
        <button className="ic" onClick={() => setPane({ kind: 'activity', target: { kind: 'user', id: p.id, name: p.name } })} aria-label={`Proposer une activité à ${p.name}`}>🎉</button>
        {conv && <button className="ic" onClick={() => onChat(conv.id)} aria-label={`Écrire à ${p.name}`}>💬{conv.unread > 0 && <i className="dot" />}</button>}
        <button className="ic" onClick={() => setPane({ kind: 'person', target: { ...p, relation: rel } })} aria-label={`Plus d'options pour ${p.name}`}>⋯</button>
      </span>
    </li>
  );
}

function PeopleList({ state, c, setPane, act, onChat, onCouple, reload, toast }) {
  const openPolls = id => (c.polls || []).filter(p => p.circleId === id && p.status === 'open' && !(state.me.id in p.votes)).length;
  const conv = id => c.convs.find(v => v.kind !== 'circle' && v.with[0] === id);
  const acts = (c.activities || []).filter(a => a.status === 'open');
  return (<>
    <div className="pp-quick">
      <button className="btn" onClick={() => setPane({ kind: 'trip' })}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>Je rentre</button>
      <button className="btn ghost" onClick={() => setPane({ kind: 'arrived' })}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>Bien arrivé·e</button>
      <SosButton state={state} reload={reload} toast={toast} />
    </div>
    <button className="pp-places" onClick={() => setPane({ kind: 'zones' })}>Mes lieux <small>{(c.zones?.mine || []).length ? `${c.zones.mine.length} lieu${c.zones.mine.length > 1 ? 'x' : ''} · arrivées automatiques` : 'Maison, travail… : tes proches prévenus tout seuls'}</small></button>
    <div className="pp-me">
      <span>Mon humeur du jour : <b>{c.mine?.['*'] ? moodLabel(c.mine['*']) : 'pas encore dite'}</b></span>
      <button className="btn sm ghost" onClick={() => setPane({ kind: 'mood', target: null })}>Changer</button>
    </div>
    {(c.requests || []).length > 0 && (
      <section className="pp-sec">
        <h3>Demandes d'ami <span className="count">{c.requests.length}</span></h3>
        <ul>{c.requests.map(r => (
          <li key={r.id} className="pp-row" data-testid="request">
            <Avatar user={r} size={40} />
            <span className="pp-tx"><b>{r.name}</b><small>veut t'ajouter</small></span>
            <span className="pa-btns row-btns">
              <button className="btn sm" onClick={() => act(() => api('POST', `/friend-requests/${r.id}/accept`), [`${r.name} et toi êtes amis 🎉`, ''])}>Accepter</button>
              <button className="btn sm ghost" onClick={() => act(() => api('POST', `/friend-requests/${r.id}/decline`), ['Demande refusée', r.name])}>Refuser</button>
            </span>
          </li>
        ))}</ul>
      </section>
    )}
    {acts.length > 0 && (
      <section className="pp-sec">
        <h3>Activités 🎉</h3>
        <ul className="pp-acts-list">{acts.map(a => <Activity key={a.id} a={a} me={state.me} c={c} act={act} />)}</ul>
      </section>
    )}
    {c.partner ? (
      <section className="pp-sec">
        <h3>Mon couple</h3>
        <ul><Row p={c.partner} rel="couple" conv={conv(c.partner.id)} onChat={onChat} setPane={setPane} myMood={c.mine?.[c.partner.id] || c.mine?.['*']} where={zoneLine(c.zones, c.partner.id)} /></ul>
      </section>
    ) : onCouple && (
      <section className="pp-sec"><button className="btn ghost wide" onClick={onCouple}>💞 Former mon couple</button></section>
    )}
    <section className="pp-sec">
      <h3>Mes amis <span className="count">{c.friends.length}</span></h3>
      {c.friends.length ? <ul>{c.friends.map(f => <Row key={f.id} p={f} rel="friend" conv={conv(f.id)} onChat={onChat} setPane={setPane} myMood={c.mine?.[f.id] || c.mine?.['*']} where={zoneLine(c.zones, f.id)} />)}</ul>
        : <p className="muted small">Personne pour l'instant : envoie ton lien d'invitation 👇</p>}
    </section>
    <section className="pp-sec">
      <h3>Mes cercles <span className="count">{c.circles.length}</span></h3>
      <ul>
        {c.circles.map(g => {
          const v = c.convs.find(x => x.id === `circle:${g.id}`);
          return (
            <li key={g.id} className="pp-row" data-testid="circle">
              <span className="gface" aria-hidden="true">{g.emoji || '👥'}</span>
              <span className="pp-tx"><b>{g.name}</b>
                <span className="stack">{g.members.filter(id => id !== state.me.id).slice(0, 5).map(id => <Avatar key={id} user={c.byId[id] || { name: c.names[id] }} size={20} />)}<small>{g.members.length} membres</small></span>
              </span>
              <span className="pp-acts">
                <button className="ic" onClick={() => setPane({ kind: 'activity', target: { kind: 'circle', id: g.id, name: g.name } })} aria-label={`Proposer une activité au cercle ${g.name}`}>🎉</button>
                {v && <button className="ic" onClick={() => onChat(v.id)} aria-label={`Discussion du cercle ${g.name}`}>💬{v.unread > 0 && <i className="dot" />}</button>}
              </span>
              <span className="g-tools">
                <button onClick={() => setPane({ kind: 'polls', target: g })} aria-label={`Sondages du cercle ${g.name}`}>📊 Sondages{openPolls(g.id) > 0 && <i className="cnt">{openPolls(g.id)}</i>}</button>
                <button onClick={() => setPane({ kind: 'list', target: { scope: `circle:${g.id}`, title: g.name } })} aria-label={`Liste partagée du cercle ${g.name}`}>🛒 Liste</button>
                <button onClick={() => setPane({ kind: 'board', target: g })} aria-label={`Classement du cercle ${g.name}`}>🏆 Classement</button>
                <button onClick={() => setPane({ kind: 'cset', target: g })} aria-label={`Réglages du cercle ${g.name}`}>⚙️ Réglages</button>
              </span>
            </li>
          );
        })}
      </ul>
      <button className="btn ghost sm" disabled={!c.friends.length && !c.partner} onClick={() => setPane({ kind: 'circle' })}>+ Nouveau cercle</button>
    </section>
    {(c.suggestions || []).length > 0 && (
      <section className="pp-sec">
        <h3>Tu les connais peut-être</h3>
        <ul className="sugg">{c.suggestions.map(p => {
          const sent = (c.asked || []).includes(p.id);
          return (
            <li key={p.id} data-testid="suggestion">
              <Avatar user={p} size={48} />
              <b>{p.name}</b>
              <small>{p.mate ? 'Dans un de tes cercles' : `${p.mutual} ami${p.mutual > 1 ? 's' : ''} en commun`}</small>
              <button className={`btn sm${sent ? ' ghost' : ''}`} disabled={sent} onClick={() => act(() => api('POST', '/friend-requests', { userId: p.id }), ['Demande envoyée 👋', p.name])}>{sent ? 'Demandé ✓' : 'Ajouter'}</button>
            </li>
          );
        })}</ul>
      </section>
    )}
    <section className="pp-sec invite-cta">
      <button className="btn wide" onClick={() => setPane({ kind: 'invite' })}>Inviter des proches sur Loove 💌</button>
    </section>
    <span hidden>{String(!!act)}</span>
  </>);
}

function Activity({ a, me, c, act }) {
  const mine = a.by === me.id;
  const to = a.to.kind === 'circle' ? c.circles.find(g => g.id === a.to.id)?.name : null;
  const yes = Object.entries(a.answers).filter(([, v]) => v === 'yes').map(([id]) => (id === me.id ? 'toi' : c.names[id] || '?'));
  const myAns = a.answers[me.id];
  return (
    <li className="pp-activity" data-testid="activity">
      <span className="pa-emoji" aria-hidden="true">{a.emoji || '🎉'}</span>
      <span className="pp-tx">
        <b>{a.title}</b>
        <small>{mine ? 'Proposée par toi' : `Proposée par ${c.names[a.by] || '?'}`}{to ? ` · ${to}` : ''}{a.at ? ` · ${when(a.at)}` : ''}{a.place ? ` · ${a.place.name}` : ''}</small>
        <small className="pa-yes">✓ {yes.join(', ')}</small>
      </span>
      <span className="pa-btns">
        {mine ? <button className="btn ghost sm" onClick={() => act(() => api('POST', `/activities/${a.id}/cancel`), ['Activité annulée', a.title])}>Annuler</button> : (<>
          <button className={`btn sm${myAns === 'yes' ? '' : ' ghost'}`} aria-pressed={myAns === 'yes'} onClick={() => act(() => api('POST', `/activities/${a.id}/rsvp`, { answer: 'yes' }), ['Partant·e ✓', a.title])}>J'en suis</button>
          <button className={`btn sm${myAns === 'no' ? ' bad' : ' ghost'}`} aria-pressed={myAns === 'no'} onClick={() => act(() => api('POST', `/activities/${a.id}/rsvp`, { answer: 'no' }), ['Réponse envoyée', a.title])}>Pas dispo</button>
        </>)}
      </span>
    </li>
  );
}

/* my mood, for everyone or for one person ("content avec Lynoush, triste avec Oujdi") */
function MoodFor({ c, target, busyAct, onDone }) {
  const cur = target ? c.mine?.[target.id] : c.mine?.['*'];
  const [mood, setMood] = useState(cur?.mood || null);
  const [note, setNote] = useState(cur?.note || '');
  const [busy, setBusy] = useState(false);
  return (
    <form className="pp-form" onSubmit={async e => {
      e.preventDefault(); setBusy(true);
      const r = await busyAct(() => api('POST', '/mood', { mood, note: note.trim(), ...(target ? { target: target.id } : {}) }), ['Humeur partagée', target ? `Pour ${target.name}` : 'Pour tout le monde']);
      setBusy(false); if (r) onDone();
    }}>
      <p className="state">{target ? `Comment tu te sens avec ${target.name} aujourd'hui ?` : 'Comment tu te sens aujourd\'hui ? (pour tout le monde)'}</p>
      <div className="moods" role="radiogroup" aria-label="Humeur">
        {Object.entries(MOODS).map(([k, m]) => (
          <button type="button" key={k} role="radio" aria-checked={mood === k} className={`mood${mood === k ? ' on' : ''}`} onClick={() => setMood(k)}><span aria-hidden="true">{m.emoji}</span>{m.label}</button>
        ))}
      </div>
      {mood === 'other' && <input className="in" maxLength={80} autoFocus placeholder="Dis ce que tu ressens…" value={note} onChange={e => setNote(e.target.value)} aria-label="Mon humeur, en mots" />}
      <p className="muted small">Si {target ? target.name : 'l\'un de tes proches'} ressent la même chose, c'est un MATCH ✨</p>
      <div className="row"><button className="btn" type="submit" disabled={busy || !mood || (mood === 'other' && !note.trim())}>Partager</button></div>
    </form>
  );
}

const ACT_IDEAS = [['Café', '☕'], ['Resto', '🍽️'], ['Ciné', '🎬'], ['Balade', '🚶'], ['Sport', '🏃'], ['Soirée', '🎉'], ['Plage', '🏖️'], ['Jeux', '🎮']];
const toLocal = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/* an activity for one person or for a whole circle */
function ActivityForm({ c, target, preset, busyAct, onDone }) {
  const options = [
    ...(c.partner ? [{ kind: 'user', id: c.partner.id, name: `${c.partner.name} 💞` }] : []),
    ...c.friends.map(f => ({ kind: 'user', id: f.id, name: f.name })),
    ...c.circles.map(g => ({ kind: 'circle', id: g.id, name: `${g.emoji || '👥'} ${g.name} (cercle)` })),
  ];
  const [to, setTo] = useState(target ? `${target.kind}:${target.id}` : options[0] ? `${options[0].kind}:${options[0].id}` : '');
  const [title, setTitle] = useState(preset?.title || '');
  const [emoji, setEmoji] = useState(preset?.emoji || '🎉');
  const [at, setAt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!options.length) return <p className="muted">Ajoute d'abord des proches pour leur proposer une activité.</p>;
  return (
    <form className="pp-form" onSubmit={async e => {
      e.preventDefault(); setBusy(true);
      const [kind, id] = to.split(/:(.+)/);
      const r = await busyAct(() => api('POST', '/activities', { to: { kind, id }, title: title.trim(), emoji, note: note.trim(), ...(at ? { at: new Date(at).toISOString() } : {}), ...(preset?.matchId ? { matchId: preset.matchId } : {}) }),
        ['Activité proposée 🎉', title.trim()]);
      setBusy(false); if (r) onDone();
    }}>
      <label className="f" htmlFor="act-to">À qui ?</label>
      <select id="act-to" className="in" value={to} onChange={e => setTo(e.target.value)}>
        {options.map(o => <option key={`${o.kind}:${o.id}`} value={`${o.kind}:${o.id}`}>{o.name}</option>)}
      </select>
      <div className="opicks" aria-label="Idées">
        {ACT_IDEAS.map(([t, e]) => <button type="button" key={t} className={`chip${title === t ? ' on' : ''}`} onClick={() => { setTitle(t); setEmoji(e); }}>{e} {t}</button>)}
      </div>
      <input className="in" maxLength={80} required placeholder="Quoi ? (ex. : Pizza chez moi)" value={title} onChange={e => setTitle(e.target.value)} aria-label="Activité" />
      <label className="f" htmlFor="act-at">Quand ? (facultatif)</label>
      <input id="act-at" className="in" type="datetime-local" min={toLocal(new Date())} value={at} onChange={e => setAt(e.target.value)} />
      <input className="in" maxLength={140} placeholder="Un petit mot (facultatif)" value={note} onChange={e => setNote(e.target.value)} aria-label="Petit mot" style={{ marginTop: 8 }} />
      <div className="row"><button className="btn" type="submit" disabled={busy || !title.trim() || !to}>Proposer</button></div>
    </form>
  );
}

function NewCircle({ c, busyAct, onDone }) {
  const people = [...(c.partner ? [c.partner] : []), ...c.friends];
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🌴');
  const [pick, setPick] = useState([]);
  const [busy, setBusy] = useState(false);
  return (
    <form className="pp-form" onSubmit={async e => {
      e.preventDefault(); setBusy(true);
      const r = await busyAct(() => api('POST', '/circles', { name: name.trim(), emoji, members: pick }), ['Cercle créé 👥', name.trim()]);
      setBusy(false); if (r) { onDone(); window.dispatchEvent(new CustomEvent('dm-chat', { detail: { conv: r.conv } })); }
    }}>
      <div className="inline">
        <select className="in narrow" value={emoji} onChange={e => setEmoji(e.target.value)} aria-label="Emoji du cercle">
          {['🌴', '🎉', '⚽', '🍻', '🏖️', '🎮', '👨‍👩‍👧', '💼', '🎓', '❤️'].map(x => <option key={x}>{x}</option>)}
        </select>
        <input className="in" maxLength={40} required placeholder="Nom du cercle (ex. : Les potes)" value={name} onChange={e => setName(e.target.value)} aria-label="Nom du cercle" />
      </div>
      <p className="state">Qui en fait partie ?</p>
      <ul className="pick">
        {people.map(p => (
          <li key={p.id}><label>
            <input type="checkbox" checked={pick.includes(p.id)} onChange={e => setPick(l => (e.target.checked ? [...l, p.id] : l.filter(x => x !== p.id)))} />
            <Avatar user={p} size={32} rel={p.relation === 'couple' ? 'couple' : 'friend'} /> {p.name}
          </label></li>
        ))}
      </ul>
      <div className="row"><button className="btn" type="submit" disabled={busy || !name.trim() || !pick.length}>Créer le cercle</button></div>
    </form>
  );
}

/* my invitation link: share it, copy it; or add someone with their code */
function Invite({ me, busyAct }) {
  const [qr, setQr] = useState(false);
  const [code, setCode] = useState(null);
  const [copied, setCopied] = useState(false);
  const [other, setOther] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { api('GET', '/invite').then(d => setCode(d.code)).catch(e => setErr(e.message)); }, []);
  const url = code ? `${location.origin}/i/${code}` : '';
  const text = `${me.name} t'invite sur Loove 💌 Rejoins mon cercle : ${url}`;
  return (
    <div className="pp-form invite">
      <p className="state">Envoie ce lien : en l'ouvrant, la personne crée son compte et rejoint ton cercle d'amis.</p>
      <div className="linkbox" data-testid="invite-link">{url || '…'}</div>
      {qr && url && (
        <div className="qrbox" data-testid="invite-qr">
          <QR value={url} label={`QR code d'invitation de ${me.name}`} />
          <p className="muted small">Ton proche le scanne avec l'appareil photo de son téléphone : il arrive directement sur ton invitation.</p>
        </div>
      )}
      <div className="row">
        <button className="btn" disabled={!code} onClick={async () => {
          try { if (navigator.share) await navigator.share({ title: 'Loove', text, url }); else { await navigator.clipboard.writeText(text); setCopied(true); } } catch { /* cancelled */ }
        }}>Partager le lien</button>
        <button className="btn ghost" disabled={!code} onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setErr('Copie impossible : sélectionne le lien'); } }}>{copied ? 'Copié ✓' : 'Copier'}</button>
        <button className="btn ghost" disabled={!code} aria-pressed={qr} onClick={() => setQr(v => !v)}>{qr ? 'Masquer le QR' : 'QR code'}</button>
      </div>
      <h3 className="f">Envoyer sur…</h3>
      <div className="nets">
        {NETS(url, text).map(n => (
          <a key={n.id} className={`net ${n.id}`} href={n.href || '#'} target={n.href?.startsWith('http') ? '_blank' : undefined} rel="noreferrer"
            onClick={async e => { if (!url) { e.preventDefault(); return; } if (n.copy) { try { await navigator.clipboard.writeText(text); } catch { /* shown anyway */ } setCopied(true); if (!n.href) e.preventDefault(); } }}
            aria-label={`Inviter par ${n.label}${n.copy ? ' (le lien est copié)' : ''}`}>
            <span className="net-ic" style={{ background: n.c }} aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={n.g} /></svg>
            </span><small>{n.label}</small>
          </a>
        ))}
      </div>
      <p className="muted small">Instagram, Snapchat et TikTok ne laissent pas les applis remplir un message : le lien est copié, colle-le dans ta conversation.</p>
      <Contacts busyAct={busyAct} />
      <p className="muted small">Ton code : <b className="mono">{code || '…'}</b> · <button className="link" onClick={() => busyAct(() => api('POST', '/invite/reset'), ['Nouveau lien créé', 'L\'ancien ne marche plus']).then(() => api('GET', '/invite').then(d => setCode(d.code)))}>Changer de lien</button></p>
      <form onSubmit={async e => { e.preventDefault(); setErr(''); const r = await busyAct(() => api('POST', '/friends', { code: other.trim() }), ['Vous êtes amis 🎉', 'Retrouve-le ou la dans Mes proches']); if (r) setOther(''); }}>
        <label className="f" htmlFor="addcode">On t'a donné un code ?</label>
        <div className="inline">
          <input id="addcode" className="in mono" autoCapitalize="characters" autoComplete="off" maxLength={12} placeholder="CODE" value={other} onChange={e => setOther(e.target.value.toUpperCase())} />
          <button className="btn" type="submit" disabled={other.trim().length < 6}>Ajouter</button>
        </div>
      </form>
      {err && <p className="err small" role="alert">{err}</p>}
    </div>
  );
}

/* ---------- MATCH: same mood today → full-screen animation (hearts for the couple, high five for friends) ---------- */
export function MatchOverlay({ state, reload, toast }) {
  const c = useCircle(state);
  const [seen, setSeen] = useState(() => new Set(store.json('loove_matches_seen', [])));
  const [busy, setBusy] = useState(false);
  const m = (c.matches || []).find(x => !seen.has(x.id));
  useEffect(() => { if (m) fanfare(); }, [m?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m || store.get('loove_test_nomatch') === '1') return null;
  const other = c.byId[m.with] || { name: c.names[m.with] || '?' };
  const done = () => { const s = new Set(seen).add(m.id); store.set('loove_matches_seen', JSON.stringify([...s].slice(-100))); setSeen(s); };
  const couple = m.relation === 'couple';
  const conv = c.convs.find(v => v.kind !== 'circle' && v.with[0] === m.with);
  return (
    <div className={`matchfx ${couple ? 'couple' : 'friend'}`} role="dialog" aria-modal="true" aria-labelledby="match-t" data-testid="match">
      <div className="mf-particles" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ '--i': i }}>{couple ? ['💗', '💖', '❤️'][i % 3] : ['🎉', '✨', '🎊'][i % 3]}</i>)}</div>
      <div className="mf-faces">
        <span className="mf-l"><Avatar user={state.me} size={96} /></span>
        <span className="mf-mid" aria-hidden="true">{couple ? '💘' : '🙌'}</span>
        <span className="mf-r"><Avatar user={other} size={96} /></span>
      </div>
      <h2 id="match-t" className="mf-title">{m.title}</h2>
      <p className="mf-body">{m.body}</p>
      <p className="mf-sub">{couple ? 'Une idée rien que pour vous deux :' : 'Une idée à faire ensemble :'}</p>
      <ul className="mf-ideas">
        {m.ideas.slice(0, 2).map(i => (
          <li key={i.title}>
            <span aria-hidden="true">{i.emoji}</span>
            <span className="pp-tx"><b>{i.title}</b><small>{i.description}</small></span>
            <button className="btn sm" disabled={busy} onClick={async () => {
              setBusy(true);
              try { await api('POST', '/activities', { to: { kind: 'user', id: m.with }, title: i.title, emoji: i.emoji, matchId: m.id }); await reload(); toast('Activité proposée 🎉', `${other.name} va répondre`); done(); } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
            }}>Proposer</button>
          </li>
        ))}
      </ul>
      <div className="row">
        {conv && <button className="btn ghost" onClick={() => { done(); window.dispatchEvent(new CustomEvent('dm-chat', { detail: { conv: conv.id } })); }}>Lui écrire 💬</button>}
        <button className="btn ghost" onClick={done}>Plus tard</button>
      </div>
    </div>
  );
}

/* ---------- someone opened an invitation link: become friends after a yes ---------- */
export function InviteAccept({ state, reload, toast }) {
  const [inv, setInv] = useState(null);
  useEffect(() => {
    const code = store.get('loove_invite');
    if (!code) return;
    api('GET', `/invite/${code}`).then(d => {
      if (d.name === state.me.name && (state.circle?.friends || []).every(f => f.name !== d.name)) { /* could be me: the server says so on accept */ }
      setInv({ code, name: d.name });
    }).catch(() => store.set('loove_invite', null));
  }, [state.me.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!inv) return null;
  const clear = () => { store.set('loove_invite', null); setInv(null); };
  return (
    <div className="confirm" role="alertdialog" aria-modal="true" aria-labelledby="inv-t">
      <div className="confirm-box invite-box">
        <h2 id="inv-t">{inv.name} t'invite 💌</h2>
        <p>Ajouter {inv.name} à tes proches sur Loove ? Vous pourrez discuter, partager vos humeurs et vous proposer des activités.</p>
        <div className="row">
          <button className="btn ghost" onClick={clear}>Non merci</button>
          <button className="btn" onClick={async () => {
            try { const r = await api('POST', '/friends', { code: inv.code }); await reload(); toast(r.already ? `${r.name} est déjà dans tes proches` : `${r.name} et toi êtes amis 🎉`, 'Retrouve-le ou la dans Mes proches'); } catch (e) { toast(e.message, '', 'bad'); }
            clear();
          }}>Ajouter {inv.name}</button>
        </div>
      </div>
    </div>
  );
}

/* ---------- without a couple: the circle is the home ---------- */
export function SoloHome({ state, reload, logout, toast, onCouple }) {
  const c = useCircle(state);
  const [set, setSet] = useState(false);
  useTripSender(state);
  return (
    <main className="solo">
      <header className="solo-h">
        <span className="brand">LOOVE</span>
        <button className="gear chatbtn" aria-label={`Messages${state.chat?.unread ? `, ${state.chat.unread} non lu${state.chat.unread > 1 ? 's' : ''}` : ''}`} onClick={() => window.dispatchEvent(new CustomEvent('dm-chat'))}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
          {state.chat?.unread > 0 && <span className="badge" data-testid="chat-unread">{state.chat.unread > 9 ? '9+' : state.chat.unread}</span>}
        </button>
        <button className="link" onClick={() => setSet(v => !v)} aria-expanded={set}>Réglages</button>
      </header>
      {set && (
        <section className="solo-set">
          <SosSettings state={state} toast={toast} onMe={reload} />
          <button className="btn ghost" onClick={logout}>Se déconnecter</button>
          <Danger blocked={c.blocked || []} onUnblock={b => api('DELETE', `/blocks/${b.id}`).then(reload).then(() => toast(`${b.name} débloqué·e`, ''))} onDeleted={logout} toast={toast} />
        </section>
      )}
      <SosBars state={state} reload={reload} toast={toast} />
      <TripBar state={state} reload={reload} toast={toast} />
      <section className="solo-hero">
        <h1>Salut {state.me.name} 👋</h1>
        <p>Ton cercle : {c.friends.length} ami{c.friends.length > 1 ? 's' : ''}, {c.circles.length} cercle{c.circles.length > 1 ? 's' : ''}.</p>
        <div className="row">
          <button className="btn" onClick={() => window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'invite' } }))}>Inviter des proches 💌</button>
          <button className="btn ghost" onClick={() => window.dispatchEvent(new CustomEvent('dm-people'))}>Mes proches</button>
        </div>
        <button className="link" onClick={onCouple}>💞 Former mon couple</button>
        <div className="solo-sos"><SosButton state={state} reload={reload} toast={toast} /></div>
      </section>
      <PeopleDrawer state={state} reload={reload} toast={toast} onCouple={onCouple} />
    </main>
  );
}

/* a friend: remove, block, report */
function PersonActions({ p, busyAct, onDone }) {
  const [step, setStep] = useState(null);
  const [nick, setNick] = useState(p.realName ? p.name : '');
  if (step === 'report') return <ReportForm p={p} busyAct={busyAct} onDone={onDone} />;
  if (step === 'rename') {
    return (
      <form className="pp-form" onSubmit={async e => {
        e.preventDefault();
        const r = await busyAct(() => api('PUT', `/nicknames/${p.id}`, { name: nick.trim() }),
          nick.trim() ? [`${p.realName || p.name} s'appelle « ${nick.trim()} » pour toi`, 'Il ou elle reçoit une notification'] : ['Prénom d\'origine remis', p.realName || p.name]);
        if (r) onDone();
      }}>
        <p className="state">Le nom que <b>toi</b> tu vois pour {p.realName || p.name} (son vrai prénom reste {p.realName || p.name} pour les autres).</p>
        <label className="f" htmlFor="nick">Surnom</label>
        <input id="nick" className="in" maxLength={24} autoFocus placeholder={p.realName || p.name} value={nick} onChange={e => setNick(e.target.value)} />
        <div className="row">
          {p.realName && <button type="button" className="btn ghost" onClick={() => setNick('')}>Remettre « {p.realName} »</button>}
          <button className="btn" type="submit">Enregistrer</button>
        </div>
      </form>
    );
  }
  return (
    <div className="pp-form person-acts">
      <div className="pa-head"><Avatar user={p} size={56} rel={p.relation === 'circle' ? 'circle' : 'friend'} /><b>{p.name}</b></div>
      {step === 'block' ? (<>
        <p className="state">Bloquer {p.name} ? Vous ne serez plus amis, ses messages dans vos cercles seront masqués pour toi et il ou elle ne pourra plus t'ajouter.</p>
        <div className="row">
          <button className="btn ghost" onClick={() => setStep(null)}>Annuler</button>
          <button className="btn bad" onClick={async () => { if (await busyAct(() => api('POST', '/blocks', { userId: p.id }), [`${p.name} est bloqué·e`, 'Tu peux le ou la débloquer dans les réglages'])) onDone(); }}>Bloquer</button>
        </div>
      </>) : (
        <ul className="menu-list">
          <li><button onClick={() => setStep('rename')}>✏️ Renommer{p.realName ? ` (vrai prénom : ${p.realName})` : ''}</button></li>
          {p.relation === 'couple' ? null : <>
          {p.relation === 'friend' && <li><button onClick={async () => { if (await busyAct(() => api('DELETE', `/friends/${p.id}`), [`${p.name} retiré·e de tes amis`, ''])) onDone(); }}>👋 Retirer de mes amis</button></li>}
          <li><button onClick={() => setStep('block')}>🚫 Bloquer</button></li>
          <li><button onClick={() => setStep('report')}>⚠️ Signaler</button></li>
          </>}
        </ul>
      )}
    </div>
  );
}

/* the circle's weekly ranking */
function Board({ g, c, me }) {
  const rows = c.board?.[g.id] || [];
  const medal = i => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
  return (
    <div className="pp-form board">
      <p className="state">{g.emoji || '👥'} <b>{g.name}</b> · 7 derniers jours</p>
      <ol className="board-list">
        {rows.map((r, i) => (
          <li key={r.id} className={r.id === me.id ? 'me' : ''}>
            <span className="bd-rank">{medal(i)}</span>
            <Avatar user={r.id === me.id ? me : c.byId[r.id] || { name: c.names[r.id] }} size={34} />
            <span className="pp-tx"><b>{r.id === me.id ? 'Toi' : c.names[r.id] || '?'}</b></span>
            <span className="bd-pts">{r.pts} pt{r.pts > 1 ? 's' : ''}</span>
          </li>
        ))}
      </ol>
      <p className="muted small">+2 quand ton activité réunit du monde, +1 par « J'en suis ».</p>
    </div>
  );
}

/* a circle: its name, its members (the admin can ban), add friends, leave */
const CIRCLE_EMOJI = ['🌴', '🎉', '⚽', '🍻', '🏖️', '🎮', '👨‍👩‍👧', '💼', '🎓', '❤️', '👥'];
function CircleSettings({ g, c, me, busyAct, onDone }) {
  const [name, setName] = useState(g.name);
  const [emoji, setEmoji] = useState(g.emoji || '👥');
  const [ban, setBan] = useState(null);
  const [add, setAdd] = useState([]);
  const admin = g.admin === me.id;
  const others = g.members.filter(id => id !== me.id);
  const addable = [...(c.partner ? [c.partner] : []), ...c.friends].filter(p => !g.members.includes(p.id) && !(g.banned || []).some(b => b.id === p.id));
  return (
    <div className="pp-form csets">
      <form onSubmit={async e => { e.preventDefault(); await busyAct(() => api('PATCH', `/circles/${g.id}`, { name: name.trim(), emoji }), ['Cercle mis à jour', name.trim()]); }}>
        <label className="f" htmlFor="cname">Nom du cercle</label>
        <div className="inline">
          <select className="in narrow" value={emoji} onChange={e => setEmoji(e.target.value)} aria-label="Emoji du cercle">{CIRCLE_EMOJI.map(x => <option key={x}>{x}</option>)}</select>
          <input id="cname" className="in" maxLength={40} required value={name} onChange={e => setName(e.target.value)} />
          <button className="btn" type="submit" disabled={!name.trim() || (name.trim() === g.name && emoji === (g.emoji || '👥'))}>OK</button>
        </div>
      </form>
      <h3 className="f">Membres ({g.members.length}){admin && <span className="admin-tag">tu es admin</span>}</h3>
      <ul className="members">
        {[me.id, ...others].map(id => {
          const p = id === me.id ? me : c.byId[id] || { id, name: c.names[id] };
          return (
            <li key={id}>
              <Avatar user={p} size={30} />
              <span className="pp-tx"><b>{id === me.id ? 'Toi' : p.name}</b>{g.admin === id && <small>Admin</small>}</span>
              {admin && id !== me.id && (ban === id
                ? <span className="inline"><button className="btn sm ghost" onClick={() => setBan(null)}>Non</button><button className="btn sm bad" onClick={async () => { if (await busyAct(() => api('POST', `/circles/${g.id}/ban`, { userId: id }), [`${p.name} est banni·e`, g.name])) setBan(null); }}>Bannir</button></span>
                : <button className="btn sm ghost" onClick={() => setBan(id)} aria-label={`Bannir ${p.name}`}>Bannir</button>)}
            </li>
          );
        })}
      </ul>
      {admin && g.banned?.length > 0 && (<>
        <h3 className="f">Bannis</h3>
        <ul className="members">{g.banned.map(b => (
          <li key={b.id}><span className="pp-tx"><b>{b.name}</b></span><button className="btn sm ghost" onClick={() => busyAct(() => api('DELETE', `/circles/${g.id}/ban/${b.id}`), [`${b.name} peut revenir`, g.name])}>Lever le ban</button></li>
        ))}</ul>
      </>)}
      {addable.length > 0 && (<>
        <h3 className="f">Ajouter</h3>
        <ul className="pick">{addable.map(p => (
          <li key={p.id}><label><input type="checkbox" checked={add.includes(p.id)} onChange={e => setAdd(l => (e.target.checked ? [...l, p.id] : l.filter(x => x !== p.id)))} /> <Avatar user={p} size={28} /> {p.name}</label></li>
        ))}</ul>
        <button className="btn ghost sm" disabled={!add.length} onClick={async () => { if (await busyAct(() => api('POST', `/circles/${g.id}/members`, { members: add }), ['Ajouté·s au cercle', g.name])) setAdd([]); }}>Ajouter au cercle</button>
      </>)}
      <div className="row"><button className="link bad" onClick={async () => { (window.__looveLeaving ||= new Set()).add(g.id); if (await busyAct(() => api('POST', `/circles/${g.id}/leave`), ['Tu as quitté le cercle', g.name])) onDone(); }}>Quitter le cercle</button></div>
    </div>
  );
}

/* sharing the invitation on each network (deep links where the network allows a ready message) */
const G = {
  bubble: 'M4 5h16v11H9l-5 4z',
  dots: 'M4 5h16v11H9l-5 4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
  note: 'M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  send: 'M4 12 20 4l-6 16-3-7z',
  sms: 'M5 4h14v12H8l-3 3zM8 9h8M8 12h5',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
};
// one simple line icon each, in Loove's colours (the networks' own logos are their trademarks)
const NETS = (url, text) => [
  { id: 'wa', label: 'WhatsApp', g: G.bubble, c: '#1fa463', href: `https://wa.me/?text=${encodeURIComponent(text)}` },
  { id: 'ms', label: 'Messenger', g: G.dots, c: '#4e6cff', href: `fb-messenger://share/?link=${encodeURIComponent(url)}` },
  { id: 'ig', label: 'Instagram', g: G.camera, c: '#d9468c', href: 'instagram://direct-inbox', copy: true },
  { id: 'sc', label: 'Snapchat', g: G.spark, c: '#d4b400', href: 'snapchat://', copy: true },
  { id: 'tt', label: 'TikTok', g: G.note, c: '#2a2f45', href: 'snssdk1233://', copy: true },
  { id: 'tg', label: 'Telegram', g: G.send, c: '#2a8fd1', href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text.replace(url, '').trim())}` },
  { id: 'sms', label: 'SMS', g: G.sms, c: '#7a5cff', href: `sms:&body=${encodeURIComponent(text)}` },
  { id: 'mail', label: 'E-mail', g: G.mail, c: '#e2694a', href: `mailto:?subject=${encodeURIComponent('Rejoins-moi sur Loove 💌')}&body=${encodeURIComponent(text)}` },
];

/* the phone's contacts: who already uses Loove (only where the phone lets a web app ask: Android with Chrome) */
function Contacts({ busyAct }) {
  const can = typeof navigator !== 'undefined' && 'contacts' in navigator && 'ContactsManager' in window;
  const [found, setFound] = useState(null);
  const [sent, setSent] = useState([]);
  if (!can) return <p className="muted small">📇 Retrouver tes contacts du téléphone : disponible sur Android, et sur iPhone avec l'appli Loove native.</p>;
  return (
    <div className="contacts">
      <button className="btn ghost wide" onClick={async () => {
        try {
          const picked = await navigator.contacts.select(['name', 'email'], { multiple: true });
          const emails = picked.flatMap(p => p.email || []);
          const r = await api('POST', '/contacts/match', { emails });
          setFound(r.found);
        } catch { /* closed */ }
      }}>📇 Retrouver mes contacts sur Loove</button>
      {found && (found.length ? (
        <ul className="members">{found.map(u => (
          <li key={u.id}><Avatar user={u} size={30} /><span className="pp-tx"><b>{u.name}</b><small>{u.email}</small></span>
            {u.friend ? <small>Déjà ami·e</small> : <button className="btn sm" disabled={sent.includes(u.id)} onClick={async () => { if (await busyAct(() => api('POST', '/friend-requests', { userId: u.id, email: u.email }), ['Demande envoyée 👋', u.name])) setSent(l => [...l, u.id]); }}>{sent.includes(u.id) ? 'Demandé ✓' : 'Ajouter'}</button>}
          </li>
        ))}</ul>
      ) : <p className="muted small">Aucun de ces contacts n'est encore sur Loove : invite-les ci-dessus 👆</p>)}
    </div>
  );
}
