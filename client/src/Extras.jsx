import { on as shows } from '../../shared/features.js';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, setToken, store } from './lib.js';
import { appLang, say } from './i18n.js';
import { isNative } from './native.js';
import { Sheet } from './ui.jsx';
import QR from './QR.jsx';
import { later } from './lazy.jsx';
const Album = later(() => import('./Album.jsx'));
const BoosterShop = later(() => import('./Cards.jsx'), 'BoosterShop');
import { HELP } from '../../shared/help.js';
import { STATUSES, STATUS_HOURS } from '../../shared/extras.js';
import { TRAILS, AV_DEFAULT } from '../../shared/rewards.js';
import { EmoteThumb } from './Emotes.jsx';
import { Avatar3D } from './Avatar3D.jsx';
import { TrailSwatch, ThemeSwatch } from './Rewards.jsx';
import { playMelody } from './ringtones.js';

const toast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
const reload = () => window.dispatchEvent(new Event('dm-reload'));
const until = iso => { const d = new Date(iso), h = d.getHours(), m = d.getMinutes(); return `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`; };
const isTomorrow = iso => new Date(iso).toDateString() !== new Date().toDateString();

/* ---------- my status, for a while ---------- */
export function StatusSetting() {
  const [st, setSt] = useState(null);
  const [edit, setEdit] = useState(false);
  const [pick, setPick] = useState(null);
  const [custom, setCustom] = useState('');
  const [hours, setHours] = useState(3);
  useEffect(() => { api('GET', '/status').then(d => setSt(d.status)).catch(() => {}); }, []);
  async function save(p) {
    try { const d = await api('PUT', '/status', { e: p.e, t: p.t, hours }); setSt(d.status); setEdit(false); setPick(null); setCustom(''); toast(`${p.e} ${p.t}`, `Tes proches le voient pendant ${hours} h`); reload(); }
    catch (e) { toast(e.message, '', 'bad'); }
  }
  async function clear() { try { await api('DELETE', '/status'); setSt(null); reload(); } catch (e) { toast(e.message, '', 'bad'); } }
  return (
    <div className="setting stat-set" data-testid="status-set">
      <span><b>💬 Mon statut</b><small>{st ? <><span data-noi18n>{`${st.e} ${st.t}`}</span> · {isTomorrow(st.until) ? `jusqu'à ${until(st.until)} demain` : `jusqu'à ${until(st.until)}`}</> : 'Dis à tes proches ce que tu fais (il s\'efface tout seul).'}</small></span>
      {st ? <button className="btn sm ghost" onClick={clear}>Effacer</button> : <button className="btn sm" onClick={() => setEdit(v => !v)} aria-expanded={edit}>Choisir</button>}
      {edit && (
        <div className="stat-edit">
          <div className="stat-grid" role="radiogroup" aria-label="Statut">
            {STATUSES.map(p => <button key={p.t} type="button" role="radio" aria-checked={pick?.t === p.t} onClick={() => { setPick(p); setCustom(''); }}><i aria-hidden="true">{p.e}</i>{p.t}</button>)}
          </div>
          <input className="in" maxLength={30} placeholder="Ou écris le tien…" value={custom} onChange={e => { setCustom(e.target.value); setPick(null); }} aria-label="Mon statut" />
          <div className="seg" role="radiogroup" aria-label="Pendant">
            {STATUS_HOURS.map(h => <button key={h} type="button" role="radio" aria-checked={hours === h} onClick={() => setHours(h)}>{h} h</button>)}
          </div>
          <button className="btn" disabled={!pick && !custom.trim()} onClick={() => save(pick || { e: '💬', t: custom.trim() })}>Afficher mon statut</button>
        </div>
      )}
    </div>
  );
}

/* ---------- pause mode ---------- */
export function PauseSetting({ couple }) {
  const [pu, setPu] = useState(undefined);
  useEffect(() => { api('GET', '/status').then(d => setPu(d.pausedUntil)).catch(() => setPu(null)); }, []);
  async function set(hours) {
    try {
      const d = await api('PUT', '/pause', { hours }); setPu(d.pausedUntil); reload();
      toast(d.pausedUntil ? '👻 Mode pause' : '📍 Te revoilà sur la carte', !d.pausedUntil ? '' : isTomorrow(d.pausedUntil) ? `Ta position est cachée jusqu'à ${until(d.pausedUntil)} demain` : `Ta position est cachée jusqu'à ${until(d.pausedUntil)}`);
    } catch (e) { toast(e.message, '', 'bad'); }
  }
  const on = pu && new Date(pu) > new Date();
  return (
    <div className="setting pause-set" data-testid="pause-set">
      <span><b>👻 Mode pause</b><small>{on ? (isTomorrow(pu) ? `Invisible sur la carte jusqu'à ${until(pu)} demain.` : `Invisible sur la carte jusqu'à ${until(pu)}.`) : couple ? 'Cache ta position un moment, sans rien couper. Ton couple ne voit plus où tu es.' : 'Cache ta position un moment, sans rien couper. Personne ne voit plus où tu es.'}</small></span>
      {on ? <button className="btn sm" onClick={() => set(0)}>Réapparaître</button> : (
        <div className="seg sm" role="group" aria-label="Me cacher pendant">
          <button type="button" onClick={() => set(1)}>1 h</button>
          <button type="button" onClick={() => set(3)}>3 h</button>
          <button type="button" onClick={() => set('morning')}>Jusqu'à demain</button>
        </div>
      )}
    </div>
  );
}

/* ---------- « Viens me rejoindre » ---------- */
export function JoinLinkSetting({ me }) {
  const [link, setLink] = useState(null);
  if (me.minor) return null;
  async function make() {
    try {
      const d = await api('POST', '/join-link', { minutes: 30 });
      const url = `${location.origin}${d.url}`; setLink({ ...d, url });
      const text = `Viens me rejoindre : ma position en direct pendant 30 min 📍 ${url}`;
      if (navigator.share) await navigator.share({ title: 'Viens me rejoindre', text, url }).catch(() => {});
      else { await navigator.clipboard?.writeText(text); toast('Lien copié', 'Envoie-le par SMS ou sur une autre appli'); }
    } catch (e) { toast(e.message, '', 'bad'); }
  }
  async function stop() { await api('DELETE', '/join-link').catch(() => {}); setLink(null); toast('Lien arrêté', 'Plus personne ne voit ta position par ce lien'); }
  return (
    <div className="setting" data-testid="join-set">
      <span><b>📍 Viens me rejoindre</b><small>{link ? `Lien actif jusqu'à ${until(link.until)}` : 'Un lien de 30 min avec ta position, pour quelqu\'un qui n\'a pas Balisou.'}</small></span>
      {link ? <button className="btn sm ghost" onClick={stop}>Arrêter</button> : <button className="btn sm" onClick={make}>Créer le lien</button>}
    </div>
  );
}

/* ---------- moving to a new phone ---------- */
export function TransferSetting() {
  const [t, setT] = useState(null);
  const [, tick] = useState(0);
  useEffect(() => { if (!t) return undefined; const i = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(i); }, [t]);
  const left = t ? Math.max(0, Math.round((new Date(t.until) - Date.now()) / 1000)) : 0;
  return (
    <div className="setting tr-set" data-testid="transfer-set">
      <span><b>📱 Transférer mon compte</b><small>Sur ton nouveau téléphone, scanne ce QR code avec l'appareil photo : tu es connecté·e, tout est là.</small></span>
      {!t ? <button className="btn sm ghost" onClick={async () => { try { setT(await api('POST', '/transfer', {})); } catch (e) { toast(e.message, '', 'bad'); } }}>Afficher le QR</button>
        : <button className="btn sm ghost" onClick={() => setT(null)}>Masquer</button>}
      {t && (left > 0 ? (
        <div className="qrbox tr-qr"><QR value={`${location.origin}${t.url}`} label="QR code de transfert du compte" /><p className="muted small">{`Valable encore ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}, une seule fois. Ne le montre à personne d'autre.`}</p></div>
      ) : <p className="muted small">QR code expiré : affiches-en un nouveau.</p>)}
    </div>
  );
}
/** /t/<token> opened on the new phone: signs in, once. */
export function TransferClaim({ token, onDone }) {
  const [err, setErr] = useState('');
  const went = useRef(false);
  useEffect(() => {
    if (went.current) return; went.current = true;
    api('POST', '/transfer/claim', { token }).then(d => {
      store.set('dm_state', null); setToken(d.token); history.replaceState(null, '', '/');
      toast(`Bienvenue ${d.name} 👋`, 'Ton compte est sur ce téléphone'); onDone(d.token);
    }).catch(e => setErr(e.message));
  }, [token, onDone]);
  return (
    <div className="center-msg" role="status" data-testid="transfer-claim">
      <div className="lock-logo" aria-hidden="true">BALISOU</div>
      {err ? <><p>{err}</p><button className="btn" onClick={() => { history.replaceState(null, '', '/'); onDone(null); }}>Continuer</button></> : <p>Connexion à ton compte…</p>}
    </div>
  );
}

/* ---------- the welcome gift ---------- */
export function WelcomeGift({ me, k }) {
  const [g, setG] = useState(null);
  useEffect(() => { // after the first-time cards, when someone was just joined (k: my number of people)
    if (!k) return undefined;
    let live = true;
    const ready = () => store.get('loove_test_nogift') !== '1' && (store.get('loove_test_nowelcome') === '1' ? store.get('loove_test_gift') === '1' : !!store.get(`loove_welcome_${me.id}`));
    const look = () => { if (!live) return; if (!ready()) { t = setTimeout(look, 2000); return; } api('GET', '/welcome').then(d => live && d.gift && setG(d.gift)).catch(() => {}); };
    let t = setTimeout(look, 1200);
    return () => { live = false; clearTimeout(t); };
  }, [k, me.id]);
  if (!g) return null;
  const close = () => { api('POST', '/welcome/seen', {}).catch(() => {}); setG(null); };
  return createPortal(
    <div className="gift-wrap" role="dialog" aria-modal="true" aria-label="Ton cadeau de bienvenue" data-testid="welcome-gift">
      <div className="gift">
        <div className="gift-box" aria-hidden="true"><span className="gift-glow" /><i>{g.sticker?.e || '🎁'}</i></div>
        <h2>{g.by ? `Bienvenue sur Balisou, de la part de ${g.by} !` : 'Bienvenue sur Balisou !'}</h2>
        {g.sticker && <p>{`Un sticker rare rien que pour toi : ${g.sticker.e} ${g.sticker.t}. Il est déjà dans tes stickers.`}</p>}
        {g.booster > 0 && <p data-testid="gift-booster">🎴 Et un booster de cartes offert : ouvre-le dans ta collection !</p>}
        {g.mission && <div className="gift-m"><small>Ta première mission, si tu veux</small><b>{g.mission.title}</b><span>{g.mission.description}</span></div>}
        <div className="row">
          {g.mission && <button className="btn ghost" onClick={() => { close(); window.dispatchEvent(new CustomEvent('dm-create-draft', { detail: { title: g.mission.title, description: g.mission.description, category: g.mission.category } })); }}>L'envoyer à quelqu'un</button>}
          <button className="btn" onClick={close}>C'est parti</button>
        </div>
      </div>
    </div>, document.body);
}

/* ---------- the Balisou assistant ---------- */
export function AssistantSheet({ onClose }) {
  const [info, setInfo] = useState(null);
  const [msgs, setMsgs] = useState([]); // { role, text, related? }
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef(null);
  useEffect(() => { api('GET', '/assistant').then(setInfo).catch(() => setInfo({ popular: [] })); }, []);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy]);
  async function ask(text) {
    const t = String(text || '').trim();
    if (!t || busy) return;
    setQ(''); setBusy(true);
    const history = msgs.slice(-6).map(m => ({ role: m.role, text: m.text }));
    setMsgs(l => [...l, { role: 'user', text: t }]);
    try {
      const r = await api('POST', '/assistant', { q: t, history });
      setMsgs(l => [...l, { role: 'assistant', text: r.answer, related: r.related || [] }]);
      if (r.left != null) setInfo(i => ({ ...i, left: r.left }));
    } catch (e) { setMsgs(l => [...l, { role: 'assistant', text: e.message, related: [] }]); }
    finally { setBusy(false); }
  }
  return createPortal(
    <Sheet open title="Assistant Balisou" onClose={onClose}>
      <div className="asst" data-testid="assistant">
        <div className="asst-list" ref={list} aria-live="polite">
          <div className="asst-m bot"><span className="asst-av" aria-hidden="true" /><p>{info?.ai ? 'Salut ! Pose-moi une question sur Balisou : missions, stories, carte, collection… Je peux aussi t\'aider à trouver une idée de sortie ou un petit mot.' : 'Salut ! Pose-moi une question sur Balisou : missions, stories, carte, collection…'}</p></div>
          {msgs.map((m, i) => (
            <div key={i} className={`asst-m ${m.role === 'user' ? 'me' : 'bot'}`}>
              {m.role !== 'user' && <span className="asst-av" aria-hidden="true" />}
              <p>{m.text}</p>
              {m.related?.length > 0 && i === msgs.length - 1 && <div className="asst-rel">{m.related.slice(0, 3).map(r => <button key={r} type="button" onClick={() => ask(r)}>{r}</button>)}</div>}
            </div>
          ))}
          {busy && <div className="asst-m bot"><span className="asst-av" aria-hidden="true" /><p className="asst-dots" aria-label="L'assistant écrit"><i /><i /><i /></p></div>}
          {!msgs.length && info?.popular?.length > 0 && <div className="asst-rel start">{info.popular.map(r => <button key={r} type="button" onClick={() => ask(r)}>{r}</button>)}</div>}
        </div>
        <form className="asst-in" onSubmit={e => { e.preventDefault(); ask(q); }}>
          <input className="in" value={q} onChange={e => setQ(e.target.value)} maxLength={500} placeholder="Ta question…" aria-label="Ta question" enterKeyHint="send" />
          <button className="btn" type="submit" disabled={busy || q.trim().length < 2} aria-label="Envoyer la question">Envoyer</button>
        </form>
        <p className="muted small asst-note">{!info?.ai ? 'Réponses tirées du guide de Balisou. Un souci ? Écris au support depuis Réglages.'
          : info.left == null ? 'Réponses générées par une IA, elles peuvent se tromper. Un souci ? Écris au support depuis Réglages.'
            : `Réponses générées par une IA, elles peuvent se tromper. Questions restantes aujourd'hui : ${info.left}.`}</p>
      </div>
    </Sheet>, document.body);
}
export function AssistantRow() {
  if (!shows('assistant')) return null;
  return <button type="button" className="souv-row" onClick={() => window.dispatchEvent(new Event('dm-assistant-open'))} data-testid="assistant-row"><span className="asst-ic" aria-hidden="true" /><b>Assistant Balisou</b><small>Une question ? Il te répond tout de suite</small><i aria-hidden="true">›</i></button>;
}
/** One assistant for the whole app (opened from « Nous » or from Réglages). */
export function AssistantHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => { const o = () => setOpen(true); window.addEventListener('dm-assistant-open', o); return () => window.removeEventListener('dm-assistant-open', o); }, []);
  return !open ? null : shows('assistant') ? <AssistantSheet onClose={() => setOpen(false)} /> : <HelpSheet onClose={() => setOpen(false)} />;
}
/** The written help: every question, one tap for the answer, and a field to find one. */
function HelpSheet({ onClose }) {
  const [q, setQ] = useState('');
  const plain = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const list = HELP.filter(h => plain(q).split(/\s+/).every(w => plain(`${h.q} ${h.k} ${say(h.q)}`).includes(w)));
  return createPortal(
    <Sheet open title="Aide" onClose={onClose}>
      <div className="help" data-testid="help">
        <input className="in" type="search" placeholder="Chercher : position, appel, story…" value={q} onChange={e => setQ(e.target.value)} aria-label="Chercher dans l'aide" />
        {list.map(h => <details key={h.q}><summary>{h.q}</summary><p>{h.a}</p></details>)}
        {!list.length && <p className="muted">Rien trouvé : essaie avec un autre mot.</p>}
      </div>
    </Sheet>, document.body);
}

/* ---------- the calendars (Advent, Valentine) ---------- */
export function CalendarRow() {
  const [cal, setCal] = useState(undefined);
  const [open, setOpen] = useState(false);
  const load = () => api('GET', '/calendar').then(d => setCal(d.cal)).catch(() => setCal(null));
  useEffect(() => { load(); }, []);
  if (!cal) return null;
  const today = cal.boxes[cal.today - 1];
  return <>
    <button type="button" className={`souv-row cal-row ${cal.kind}${today.opened ? '' : ' fresh'}`} onClick={() => setOpen(true)} data-testid="calendar-row">
      <span aria-hidden="true">{cal.kind === 'avent' ? '🎄' : '💝'}</span><b>{cal.name}</b><small>{today.opened ? 'Case du jour ouverte : reviens demain' : `La case n° ${cal.today} t'attend`}</small><i aria-hidden="true">›</i>
    </button>
    {open && <CalendarSheet cal={cal} onClose={() => setOpen(false)} onChange={setCal} />}
  </>;
}
function CalendarSheet({ cal, onClose, onChange }) {
  const [won, setWon] = useState(null);
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    try {
      const d = await api('POST', '/calendar/open', {});
      setWon(d); navigator.vibrate?.([20, 40, 20]);
      onChange({ ...cal, boxes: cal.boxes.map(b => (b.n === d.n ? { ...b, opened: true, prize: d.prize } : b)) });
      reload();
    } catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  return createPortal(
    <Sheet open title={cal.name} onClose={onClose}>
      <div className={`cal ${cal.kind}`} data-testid="calendar">
        <p className="muted small">{cal.kind === 'avent' ? 'Une case par jour, jusqu\'au 24 décembre : des pièces Balisou, des stickers rares et un grand cadeau à la dernière case.' : 'Une case par jour, jusqu\'au 14 février : des pièces Balisou, des stickers rares et un grand cadeau à la dernière case.'}</p>
        <div className="cal-grid">
          {cal.boxes.map(b => {
            const isToday = b.n === cal.today;
            const label = b.opened ? `Case ${b.n}, ouverte : ${b.prize?.coins || 0} pièces` : isToday ? `Case ${b.n} : ouvrir` : b.missed ? `Case ${b.n}, manquée` : `Case ${b.n}, plus tard`;
            return (
              <button key={b.n} type="button" className={`cal-b${b.opened ? ' open' : ''}${isToday && !b.opened ? ' today' : ''}${b.missed ? ' missed' : ''}${b.n === cal.days ? ' big' : ''}`}
                disabled={!isToday || b.opened || busy} onClick={open} aria-label={label}>
                {b.opened ? <><i aria-hidden="true">{b.prize?.sticker?.e || '🪙'}</i><small>+{b.prize?.coins}</small></> : <b>{b.n}</b>}
              </button>
            );
          })}
        </div>
        {won && (
          <div className="cal-won" role="status">
            <b>{`Case n° ${won.n} : +${won.prize.coins} pièces Balisou`}</b>
            {won.prize.sticker && <span>{`et le sticker rare ${won.prize.sticker.e} ${won.prize.sticker.t}`}</span>}
            {won.prize.unlock && <span>{`et le thème ${won.prize.unlock.name} 🎨`}</span>}
            <small>{`Tu as maintenant ${won.coins} pièces.`}</small>
          </div>
        )}
      </div>
    </Sheet>, document.body);
}

/* ---------- the couple's level ---------- */
export function LevelCard() {
  const [d, setD] = useState(null);
  useEffect(() => { api('GET', '/couple/level').then(setD).catch(() => {}); }, []);
  if (!d) return null;
  const l = d.level;
  return (
    <section className={`lvl-card lv${l.n}`} aria-label={`Niveau du couple : ${l.name}`} data-testid="couple-level">
      <div className="lvl-badge" aria-hidden="true"><i>{l.n}</i></div>
      <div className="lvl-tx">
        <small>Niveau du couple</small>
        <b>{l.name}</b>
        <span className="lvl-bar" aria-hidden="true"><i style={{ width: `${l.pct}%` }} /></span>
        <small>{l.next ? `${l.next.xp - l.xp} XP avant ${l.next.name}` : 'Le plus haut niveau. Bravo à vous deux.'}</small>
      </div>
      <ol className="lvl-steps" aria-label="Les niveaux">
        {d.levels.map(x => <li key={x.n} className={x.n <= l.n ? 'on' : ''} title={x.name}>{x.name}</li>)}
      </ol>
    </section>
  );
}

/* ---------- our important dates ---------- */
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const daysTo = md => { const [m, d] = md.split('-').map(Number), t = new Date(); t.setHours(0, 0, 0, 0); let x = new Date(t.getFullYear(), m - 1, d); if (x < t) x = new Date(t.getFullYear() + 1, m - 1, d); return Math.round((x - t) / 864e5); };
const fmtMD = (md, y) => new Date(y || 2000, Number(md.slice(0, 2)) - 1, Number(md.slice(3))).toLocaleDateString(appLang() === 'ar' ? 'ar-u-nu-latn' : appLang(), y ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' });
const DATE_EMOJIS = ['💘', '💍', '🎂', '🏠', '✈️', '🐶', '🎓', '⭐'];
export function OurDatesRow(props) { return shows('nosdates') ? <OurDatesRowOn {...props} /> : null; }
function OurDatesRowOn({ duo }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(null);
  const load = () => duo && api('GET', `/our-dates?with=${duo.id}`).then(d => setList(d.dates)).catch(() => setList([]));
  useEffect(() => { load(); }, [duo?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!duo) return null;
  const next = (list || []).map(d => ({ ...d, n: daysTo(d.md) })).sort((a, b) => a.n - b.n)[0];
  return <>
    <button type="button" className="souv-row" onClick={() => setOpen(true)} data-testid="dates-row"><span aria-hidden="true">📅</span><b>Nos dates</b>
      <small>{next ? <><span data-noi18n>{`${next.emoji ? `${next.emoji} ` : ''}${next.title}`}</span> · {next.n === 0 ? 'aujourd\'hui' : next.n === 1 ? 'demain' : `dans ${next.n} jours`}</> : 'Rencontre, anniversaires… rappelés chaque année'}</small><i aria-hidden="true">›</i></button>
    {open && <OurDatesSheet duo={duo} list={list || []} reload={load} onClose={() => setOpen(false)} />}
  </>;
}
function OurDatesSheet({ duo, list, reload: again, onClose }) {
  const [f, setF] = useState({ title: '', day: '', month: '', year: '', emoji: '💘' });
  const [busy, setBusy] = useState(false);
  async function add(e) {
    e.preventDefault(); setBusy(true);
    try {
      await api('POST', '/our-dates', { with: duo.id, title: f.title.trim(), md: `${String(f.month).padStart(2, '0')}-${String(f.day).padStart(2, '0')}`, year: f.year || null, emoji: f.emoji });
      setF({ title: '', day: '', month: '', year: '', emoji: '💘' }); again(); toast('📅 Date notée', `Vous serez prévenus la veille et le jour même`);
    } catch (e2) { toast(e2.message, '', 'bad'); } finally { setBusy(false); }
  }
  const sorted = list.map(d => ({ ...d, n: daysTo(d.md) })).sort((a, b) => a.n - b.n);
  return createPortal(
    <Sheet open title="Nos dates" onClose={onClose}>
      <div className="odates" data-testid="our-dates">
        <p className="muted small">{`Notez vos dates importantes avec ${duo.name} : Balisou vous les rappelle la veille et le jour même, chaque année.`}</p>
        {sorted.length > 0 && (
          <ul className="od-list">
            {sorted.map(d => (
              <li key={d.id}>
                <span className="od-e" aria-hidden="true">{d.emoji || '📅'}</span>
                <span className="od-t"><b data-noi18n>{d.title}</b><small><span data-noi18n>{fmtMD(d.md, d.year)}</span> · {d.n === 0 ? 'aujourd\'hui 🎉' : d.n === 1 ? 'demain' : `dans ${d.n} jours`}</small></span>
                <button type="button" className="od-x" onClick={async () => { await api('DELETE', `/our-dates/${d.id}`).catch(e => toast(e.message, '', 'bad')); again(); }} aria-label={`Supprimer ${d.title}`}>×</button>
              </li>
            ))}
          </ul>
        )}
        <form className="od-form" onSubmit={add}>
          <div className="od-emo" role="radiogroup" aria-label="Icône">{DATE_EMOJIS.map(e => <button key={e} type="button" role="radio" aria-checked={f.emoji === e} onClick={() => setF({ ...f, emoji: e })}>{e}</button>)}</div>
          <input className="in" required minLength={2} maxLength={40} placeholder="Notre rencontre, son anniversaire…" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} aria-label="Le nom de la date" />
          <div className="od-when">
            <select className="in" required value={f.day} onChange={e => setF({ ...f, day: e.target.value })} aria-label="Jour"><option value="">Jour</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
            <select className="in" required value={f.month} onChange={e => setF({ ...f, month: e.target.value })} aria-label="Mois"><option value="">Mois</option>{MONTHS.map((m, i) => <option key={m} value={i + 1} data-noi18n>{new Date(2000, i, 1).toLocaleDateString(appLang() === 'ar' ? 'ar-u-nu-latn' : appLang(), { month: 'long' })}</option>)}</select>
            <input className="in" type="number" inputMode="numeric" min="1900" max={new Date().getFullYear()} placeholder="Année" value={f.year} onChange={e => setF({ ...f, year: e.target.value })} aria-label="Année (facultatif)" />
          </div>
          <button className="btn" type="submit" disabled={busy || f.title.trim().length < 2 || !f.day || !f.month}>Ajouter la date</button>
        </form>
      </div>
    </Sheet>, document.body);
}

/* ---------- Balisou coins and the shop ---------- */
const KIND_T = { emote: 'Emotes animées', outfit: 'Avatar : tenues et accessoires', trail: 'Traînées sur la carte', maptheme: 'Thèmes de carte', sframe: 'Cadres de story', ring: 'Sonneries', accent: 'Couleurs', frame: 'Cadres de profil', wall: 'Fonds', sticker: 'Stickers rares', effect: 'Effets plein écran' };
// the little picture of each thing sold
function ShopArt({ x, k }) {
  if (k === 'emote') return <span className="th-art emote"><EmoteThumb id={x.key} /></span>;
  if (k === 'outfit') { const part = ['couronne', 'visiere', 'aureole', 'chat'].includes(x.key) ? 'acc' : ['meche', 'tresses'].includes(x.key) ? 'hair' : 'top'; return <span className="th-art outfit"><Avatar3D look={{ ...AV_DEFAULT, [part]: x.key }} size={44} still /></span>; }
  if (k === 'trail') return <span className="th-art wide"><TrailSwatch t={TRAILS.find(t => t.id === x.key)} /></span>;
  if (k === 'maptheme') return <span className="th-art wide"><ThemeSwatch id={x.key} /></span>;
  if (k === 'sframe') return <span className="th-art sframe"><span className={`sty-fr f-${x.key}`}><i /></span></span>;
  if (k === 'ring') return <span className="th-art ring" role="button" tabIndex={-1} aria-hidden="true" onClick={e => { e.stopPropagation(); playMelody(x.key); }}>♪</span>;
  return <span className={`th-art ${k} ${x.key || ''}`} style={k === 'accent' ? { background: x.color } : undefined}>{x.e && <i aria-hidden="true" className="shop-e">{x.e}</i>}</span>;
}
export function ShopRow({ host = false }) {
  const [open, setOpen] = useState(false);
  const [coins, setCoins] = useState(null);
  const load = () => api('GET', '/coins').then(d => setCoins(d.coins)).catch(() => {});
  useEffect(() => {
    load();
    const o = () => setOpen(true);
    window.addEventListener('dm-shop-open', o);
    return () => window.removeEventListener('dm-shop-open', o);
  }, []);
  return <>
    {!host && <button type="button" className="souv-row shop-row" onClick={() => setOpen(true)} data-testid="shop-row"><span className="coin" aria-hidden="true" /><b>Boutique Balisou</b><small>{coins == null ? 'Tes pièces' : coins === 1 ? '1 pièce à dépenser' : `${coins} pièces à dépenser`}</small><i aria-hidden="true">›</i></button>}
    {open && <ShopSheet onClose={() => { setOpen(false); load(); }} />}
  </>;
}
function ShopSheet({ onClose }) {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(null);
  const [ask, setAsk] = useState(null); // the item tapped once: a second tap buys it
  const [bs, setBs] = useState(false);
  const load = () => api('GET', '/coins').then(setD).catch(e => toast(e.message, '', 'bad'));
  useEffect(() => { load(); }, []);
  async function buy(x) {
    if (ask !== x.id) { setAsk(x.id); return; }
    setAsk(null); setBusy(x.id);
    try { const r = await api('POST', '/shop/buy', { id: x.id }); toast(`✨ ${x.name}`, `À toi pour toujours · il te reste ${r.coins} pièces`); load(); reload(); }
    catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(null); }
  }
  return createPortal(
    <Sheet open title="Boutique Balisou" onClose={onClose}>
      <div className="shop" data-testid="shop">
        {!d ? <p className="muted">Chargement…</p> : (<>
          <div className="shop-bal"><span className="coin lg" aria-hidden="true" /><b data-testid="coins">{d.coins}</b><small>pièces Balisou</small></div>
          {!isNative() && <CoinPacks />}
          <button type="button" className="souv-row shop-bs" onClick={() => setBs(true)} data-testid="shop-boosters"><span className="bs-pack pk-neo sm" aria-hidden="true"><b>X</b></span><b>Boosters de cartes</b><small>Des cartes futuristes et des boosters à thème pour compléter ton classeur</small><i aria-hidden="true">›</i></button>
          {bs && <BoosterShop onClose={() => { setBs(false); load(); }} onOpened={() => window.dispatchEvent(new Event('dm-collect'))} />}
          <details className="shop-how"><summary>Comment gagner des pièces ?</summary>
            <ul>{d.rules.map(r => <li key={r.k}><span>{r.t}</span><b>+{r.n}</b></li>)}</ul>
          </details>
          {Object.entries(KIND_T).filter(([k]) => d.shop.some(x => x.kind === k)).map(([k, title]) => (
            <section key={k} className="th-sec">
              <h4>{title}</h4>
              <div className="th-grid">
                {d.shop.filter(x => x.kind === k).map(x => (
                  <button key={x.id} type="button" className={`th-item shop-it${x.have ? ' have' : ''}${ask === x.id ? ' ask' : ''}${!x.have && x.price > d.coins ? ' poor' : ''}`} disabled={x.have || busy === x.id} onClick={() => buy(x)}
                    aria-label={x.have ? `${x.name} : déjà à toi` : ask === x.id ? `Confirmer l'achat de ${x.name} pour ${x.price} pièces` : `${x.name} : ${x.price} pièces`} data-testid={`shop-${x.id}`}>
                    <ShopArt x={x} k={k} />
                    <b>{x.name.replace(/^(Couleur|Cadre|Fond|Sticker|Effet|Emote|Carte|Traînée|Sonnerie|Avatar :) /, '')}</b>
                    <small>{x.have ? 'À toi' : ask === x.id ? 'Toucher pour acheter' : <><span className="coin sm" aria-hidden="true" />{x.price}</>}</small>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>)}
      </div>
    </Sheet>, document.body);
}

/* ---------- the shared vault: photos for the two of us only, behind Face ID or a code ---------- */
export function VaultRow({ scope, me, names, title }) {
  const [open, setOpen] = useState(false);
  if (!scope) return null;
  return <>
    <button type="button" className="souv-row" onClick={() => setOpen(true)} data-testid="vault-row"><span className="vg-ic sm" aria-hidden="true" /><b>Coffre-fort</b><small>Vos photos rien qu'à vous, protégées par Face ID ou un code</small><i aria-hidden="true">›</i></button>
    {open && createPortal(
      <Sheet open title="Coffre-fort" onClose={() => setOpen(false)}>
        <Album scope={scope} title={title} me={me} names={names} toast={toast} vaultOnly onClose={() => setOpen(false)} />
      </Sheet>, document.body)}
  </>;
}

/* ---------- buying coins (web, Stripe) ---------- */
function CoinPacks() {
  const [d, setD] = useState(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(null);
  useEffect(() => { api('GET', '/coins/packs').then(setD).catch(() => {}); }, []);
  if (!d || d.minor) return null;
  async function buy(p) {
    if (!d.available) { toast('🪙 Bientôt disponible', 'L\'achat de pièces arrive très vite'); return; }
    if (!consent) { toast('Coche la case juste en dessous', 'Pour recevoir tes pièces tout de suite', 'bad'); return; }
    setBusy(p.id);
    try { const r = await api('POST', '/coins/checkout', { pack: p.id, consent: true }); location.href = r.url; }
    catch (e) { toast(e.message, '', 'bad'); setBusy(null); }
  }
  return (
    <section className="cp" data-testid="coin-packs">
      <h4>Recharger des pièces</h4>
      {d.firstBonus && <p className="cp-bonus">🎁 Ta première recharge est doublée !</p>}
      <div className="cp-grid">
        {d.packs.map((p, i) => (
          <button key={p.id} type="button" className={`cp-pack${p.tag ? ' tag' : ''}`} disabled={!!busy} onClick={() => buy(p)} data-testid={`pack-${p.id}`}
            aria-label={`${p.coins} pièces pour ${p.label}${d.firstBonus ? `, doublées : ${p.coins * 2}` : ''}`}>
            {p.tag && <i className="cp-tag">{p.tag}</i>}
            <span className={`cp-pile n${i}`} aria-hidden="true">{Array.from({ length: Math.min(6, i + 1) }, (_, k) => <span key={k} className="coin" />)}</span>
            <b>{d.firstBonus ? <><s>{p.coins.toLocaleString('fr-FR')}</s> {(p.coins * 2).toLocaleString('fr-FR')}</> : p.coins.toLocaleString('fr-FR')}</b>
            <small>{p.t}</small>
            <span className="cp-price">{busy === p.id ? '…' : p.label}</span>
          </button>
        ))}
      </div>
      <label className="cp-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} data-testid="coin-consent" />
        <span>Je veux recevoir mes pièces tout de suite et je renonce à mon droit de rétractation de 14 jours pour cet achat.</span></label>
      <p className="muted small">Paiement sécurisé par Stripe (carte, Apple Pay, Google Pay). Les pièces servent uniquement dans Balisou et n'ont pas de valeur en argent.</p>
    </section>
  );
}
/** Back from the payment page (?paid=…): the coins are counted, then the shop opens. */
export function PaidReturn() {
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('paid');
    if (!id) return;
    history.replaceState(null, '', location.pathname);
    if (id === 'cancel') { setTimeout(() => toast('Paiement annulé', 'Aucun montant n\'a été débité'), 900); return; } // once the app is on screen
    let n = 0;
    const look = () => api('GET', `/coins/order/${encodeURIComponent(id)}`).then(o => {
      if (o.status === 'paid') { toast(`🪙 +${o.coins} pièces Balisou`, `Merci ! Tu as maintenant ${o.total} pièces`); window.dispatchEvent(new Event('dm-shop-open')); }
      else if (++n < 6) setTimeout(look, 2000);
      else toast('Paiement en cours de validation', 'Tes pièces arrivent dans quelques instants');
    }).catch(e => toast(e.message, '', 'bad'));
    look();
  }, []);
  return null;
}
