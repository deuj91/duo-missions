import { useState } from 'react';
import QR from './QR.jsx';
import { api } from './lib.js';

export default function Pair({ state, reload, logout, onSolo }) {
  const [code, setCode] = useState(() => (new URLSearchParams(location.search).get('code') || '').toUpperCase().slice(0, 8));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const waiting = !!state.couple;

  const run = fn => async e => {
    e?.preventDefault();
    setErr(''); setBusy(true);
    try { await fn(); await reload(); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  async function copy() {
    const text = `Rejoins-moi sur Balisou avec le code ${state.couple.code} : ${location.origin}/?code=${state.couple.code}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Balisou', text });
      else { await navigator.clipboard.writeText(text); setCopied(true); }
    } catch { /* user cancelled */ }
  }

  return (
    <main className="gate">
      <div className="card">
        <div className="brand big">SALUT {state.me.name.toUpperCase()}</div>
        {waiting ? (<>
          <p className="lead">Envoie ce code à ton ou ta partenaire. Dès qu'il ou elle le saisit, vos deux comptes sont reliés.</p>
          <div className="code" aria-label="Code du couple">{state.couple.code}</div>
          <div className="qrbox"><QR size={160} value={`${location.origin}/?code=${state.couple.code}`} label="QR code du couple" /><p className="muted small">Ou fais-lui scanner ce QR code avec son appareil photo.</p></div>
          <div className="row"><button className="btn" onClick={copy}>{copied ? 'Copié !' : 'Partager le code'}</button></div>
          <p className="muted center wait"><span className="dotpulse" /> En attente de ton ou ta partenaire…</p>
          <div className="row"><button className="btn ghost" disabled={busy} onClick={run(() => api('POST', '/couple/leave'))}>J'ai plutôt un code à saisir</button></div>
        </>) : (<>
          <p className="lead">Reliez vos deux comptes. L'un crée le couple et partage le code, l'autre le saisit.</p>
          <div className="row"><button className="btn" disabled={busy} onClick={run(() => api('POST', '/couple'))}>Créer notre couple</button></div>
          <div className="or"><span>ou</span></div>
          <form onSubmit={run(() => api('POST', '/couple/join', { code }))}>
            <label className="f" htmlFor="code">J'ai reçu un code</label>
            <div className="inline">
              <input className="in mono" id="code" autoCapitalize="characters" autoComplete="off" maxLength={8} placeholder="ABC123" value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
              <button className="btn" type="submit" disabled={busy || code.trim().length < 6}>Rejoindre</button>
            </div>
          </form>
        </>)}
        {err && <p className="err" role="alert">{err}</p>}
        {onSolo && <div className="row"><button className="btn ghost" onClick={onSolo}>Plus tard : aller dans l'app</button></div>}
        <div className="row"><button className="link" onClick={logout}>Se déconnecter</button></div>
      </div>
    </main>
  );
}
