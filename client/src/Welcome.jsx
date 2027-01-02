import { useEffect, useState } from 'react';
import { api, store, isIOS, isStandalone, pushStatus, enablePush } from './lib.js';
import { isNative } from './native.js';
import { say } from './i18n.js';
import { NETS } from './nets.js';

/* The first minute: someone to share Balisou with, the position, the notifications. Three screens at most,
   and only the ones still needed on this phone. Each can be put off. Shown once per account and phone;
   `dm-onboard` opens one of them again ({ detail: 'people' | 'geo' | 'push' }); /?bienvenue=1 shows them all. */
const ICONS = {
  people: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />,
  geo: <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />,
  push: <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2.2 2.2 0 0 0 4 0" />,
};
const geoState = async () => { try { return (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { return 'prompt'; } };

export default function Welcome({ state, reload, hold }) {
  const me = state.me, key = `loove_welcome_${me.id}`;
  const preview = new URLSearchParams(location.search).has('bienvenue');
  const [done, setDone] = useState(() => !preview && (!!store.get(key) || store.get('loove_test_nowelcome') === '1'));
  const [steps, setSteps] = useState(null);
  const [i, setI] = useState(0);
  // an invitation being answered comes first
  const [asked, setAsked] = useState(() => !!store.get('loove_invite'));
  useEffect(() => { if (!asked) return undefined; const t = setInterval(() => setAsked(!!store.get('loove_invite')), 400); return () => clearInterval(t); }, [asked]);

  const wait = done || asked || hold;
  useEffect(() => {
    if (wait || steps) return undefined;
    let live = true;
    (async () => {
      const s = [];
      if (preview || (!state.partner && !(state.circle?.friends || []).length)) s.push('people');
      if (preview || (navigator.geolocation && await geoState() === 'prompt')) s.push('geo');
      if (preview || (!isNative() && ['install', 'off'].includes(await pushStatus().catch(() => '')))) s.push('push');
      if (!live) return;
      if (s.length) setSteps(s); else end();
    })();
    return () => { live = false; };
  }, [wait]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = e => { setSteps([e.detail]); setI(0); setDone(false); };
    window.addEventListener('dm-onboard', on);
    return () => window.removeEventListener('dm-onboard', on);
  }, []);

  function end() {
    store.set(key, '1'); setDone(true); setSteps(null); setI(0);
    if (preview) history.replaceState(null, '', '/');
    window.dispatchEvent(new Event('dm-welcomed')); // the map may now follow the position
  }
  if (wait || !steps) return null;
  const s = steps[i], next = () => (i >= steps.length - 1 ? end() : setI(i + 1));
  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="wl-t" data-testid="welcome" data-step={s}>
      <div className="wl-card" key={s}>
        <div className="wl-orb" aria-hidden="true"><svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{ICONS[s]}</svg></div>
        {s === 'people' ? <People state={state} reload={reload} next={next} /> : s === 'geo' ? <Position next={next} /> : <Notifs next={next} email={me.email} />}
      </div>
      {steps.length > 1 && <div className="wl-dots" role="img" aria-label={`Étape ${i + 1} sur ${steps.length}`}>{steps.map((x, k) => <i key={x} className={k === i ? 'on' : ''} />)}</div>}
    </div>
  );
}

/** Who with? A link sent where they already talk. */
function People({ state, reload, next }) {
  const [who, setWho] = useState(null); // 'love' | 'friend'
  const [code, setCode] = useState(null);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);
  const name = state.me.name;
  async function pick(w) {
    setErr(''); setWho(w); setCode(null);
    try {
      if (w === 'friend') setCode((await api('GET', '/invite')).code);
      else {
        let c = state.couple?.code;
        if (!c) { await api('POST', '/couple'); c = (await api('GET', '/state')).couple?.code; reload?.(); }
        if (!c) throw new Error('Réessaie dans un instant');
        setCode(c);
      }
    } catch (e) { setErr(e.message); setWho(null); }
  }
  const url = !code ? '' : who === 'love' ? `${location.origin}/?code=${code}` : `${location.origin}/i/${code}`;
  const text = `${say(`${name} t'invite sur Balisou : on se voit sur la carte, on s'envoie des missions et on n'oublie plus nos dates.`)} ${url}`;
  const nets = NETS(url, text).filter(n => ['wa', 'sms', 'ms', 'tg'].includes(n.id));
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setSent(true); } catch { setErr('Copie impossible : sélectionne le lien'); } };
  return (<>
    <h1 id="wl-t">{who ? 'Envoie-lui le lien' : 'Avec qui ?'}</h1>
    <p>{who ? 'La personne crée son compte en l\'ouvrant, et vous êtes reliés.' : 'Balisou se vit à deux ou plus. Commence par une personne.'}</p>
    {!who ? (
      <div className="wl-who">
        <button type="button" onClick={() => pick('love')} data-testid="wl-love"><i aria-hidden="true">💞</i><b>Mon amour</b></button>
        <button type="button" onClick={() => pick('friend')} data-testid="wl-friend"><i aria-hidden="true">🤝</i><b>Un ami, la famille</b></button>
      </div>
    ) : (<>
      <div className="wl-nets" aria-busy={!code}>
        {nets.map(n => (
          <a key={n.id} href={url ? n.href : undefined} target={n.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" onClick={() => url && setSent(true)} data-net={n.id}>
            <span style={{ background: n.c }} aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={n.g} /></svg></span><small data-noi18n>{n.label}</small>
          </a>
        ))}
      </div>
      <div className="row">
        {navigator.share && <button type="button" className="btn ghost" disabled={!code} onClick={() => navigator.share({ title: 'Balisou', text: text.replace(url, '').trim(), url }).then(() => setSent(true), () => {})}>Autre appli</button>}
        <button type="button" className="btn ghost" disabled={!code} onClick={copy}>{copied ? 'Copié ✓' : 'Copier le lien'}</button>
      </div>
    </>)}
    {err && <p className="err" role="alert">{err}</p>}
    <div className="wl-end">
      {sent ? <button type="button" className="btn wide" onClick={next}>Continuer</button> : <button type="button" className="link" onClick={next}>Plus tard</button>}
      {who && <button type="button" className="link" onClick={() => { setWho(null); setSent(false); setCopied(false); }}>Changer de personne</button>}
    </div>
  </>);
}

/** Why the position, who sees it, then the phone's own question. */
function Position({ next }) {
  const [st, setSt] = useState('');
  return (<>
    <h1 id="wl-t">Ta position</h1>
    <ul className="wl-list">
      <li><i aria-hidden="true">🗺️</i><span>La carte s'ouvre là où tu es, et te guide.</span></li>
      <li><i aria-hidden="true">✅</i><span>Tes missions se valident quand tu arrives.</span></li>
      <li><i aria-hidden="true">🔒</i><span><b>Personne ne te voit</b> tant que tu ne l'as pas choisi, proche par proche.</span></li>
    </ul>
    {st === 'no' && <p className="err" role="alert">Refusée : tu pourras l'autoriser dans les réglages du téléphone.</p>}
    <div className="wl-end">
      <button type="button" className="btn wide" disabled={st === 'wait'} data-testid="wl-geo" onClick={() => {
        if (st === 'no') { next(); return; }
        setSt('wait'); store.set('loove_geo_later', null);
        navigator.geolocation.getCurrentPosition(next, e => (e.code === 1 ? setSt('no') : next()), { timeout: 12000, maximumAge: 60000 });
      }}>{st === 'wait' ? 'Un instant…' : st === 'no' ? 'Continuer' : 'Activer ma position'}</button>
      {st !== 'no' && <button type="button" className="link" onClick={() => { store.set('loove_geo_later', '1'); next(); }}>Plus tard</button>}
    </div>
  </>);
}

/** Notifications. On iPhone they only exist once Balisou is on the home screen: how to put it there. */
function Notifs({ next, email }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const install = isIOS && !isStandalone() && !isNative();
  const inApp = install && /FBAN|FBAV|Instagram|Snapchat|musical_ly|TikTok|Line\//i.test(navigator.userAgent);
  if (install) {
    return (<>
      <h1 id="wl-t">Mets Balisou sur ton écran d'accueil</h1>
      <p>Sur iPhone, c'est la seule façon de recevoir tes messages et tes missions.</p>
      <ol className="wl-list wl-steps">
        {inApp && <li><span>Ouvre d'abord cette page dans <b>Safari</b>.</span></li>}
        <li><span>Touche <b>•••</b> en bas de Safari, puis <b>Partager</b> <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1" /></svg></span></li>
        <li><span>Descends et choisis <b>Sur l'écran d'accueil</b>, puis <b>Ajouter</b>.</span></li>
        <li><span>Ouvre Balisou avec sa nouvelle icône et reconnecte-toi avec <b data-noi18n>{email}</b>.</span></li>
      </ol>
      <div className="wl-end"><button type="button" className="btn wide" onClick={next}>J'ai compris</button></div>
    </>);
  }
  return (<>
    <h1 id="wl-t">Ne rate rien</h1>
    <ul className="wl-list">
      <li><i aria-hidden="true">💬</i><span>Un message ou un appel</span></li>
      <li><i aria-hidden="true">🎯</i><span>Une mission pour toi</span></li>
      <li><i aria-hidden="true">📅</i><span>Une date importante qui approche</span></li>
    </ul>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="wl-end">
      <button type="button" className="btn wide" disabled={busy} data-testid="wl-push" onClick={async () => { if (err) { next(); return; } setBusy(true); try { await enablePush(); next(); } catch (e) { setErr(e.message); } setBusy(false); }}>{busy ? 'Un instant…' : err ? 'Continuer' : 'Activer les notifications'}</button>
      {!err && <button type="button" className="link" onClick={next}>Plus tard</button>}
    </div>
  </>);
}

/** Once the first minute has passed: a quiet reminder, three times at most, a few days apart. */
export function PushNudge({ me }) {
  const key = `loove_nudge_${me.id}`;
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (isNative() || store.get('loove_test_nowelcome') === '1') return undefined;
    const look = async () => {
      if (!store.get(`loove_welcome_${me.id}`)) return;
      const n = store.json(key, null);
      if (!n) { store.set(key, JSON.stringify({ n: 0, at: Date.now() })); return; } // just welcomed: not now
      if (n.n >= 3 || Date.now() - n.at < (n.n ? 4 : 1) * 864e5) return;
      if (['install', 'off'].includes(await pushStatus().catch(() => ''))) setShow(true);
    };
    const t = setTimeout(look, 6000);
    return () => clearTimeout(t);
  }, [me.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!show) return null;
  const close = () => { const n = store.json(key, { n: 0 }); store.set(key, JSON.stringify({ n: n.n + 1, at: Date.now() })); setShow(false); };
  return (
    <div className="nudge" role="status" data-testid="push-nudge">
      <span>🔔 <b>Tu ne reçois pas les notifications</b></span>
      <button type="button" className="btn sm" onClick={() => { close(); window.dispatchEvent(new CustomEvent('dm-onboard', { detail: 'push' })); }}>Activer</button>
      <button type="button" className="nd-x" onClick={close} aria-label="Plus tard">×</button>
    </div>
  );
}
