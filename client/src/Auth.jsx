import { useEffect, useState } from 'react';
import { api, store } from './lib.js';
import { BirthPick, birthOk, YearPick, ageFrom } from './BirthPick.jsx';
import { Skyline } from './Intro.jsx';
import { isNative, appleSignIn } from './native.js';
import { legalUrl } from './i18n.js';

export default function Auth({ onToken }) {
  const [mode, setMode] = useState('register');
  const [f, setF] = useState({ name: '', birthDate: '', birthYear: '', email: '', password: '' });
  const [part, setPart] = useState(1); // signing up: 1 = who you are, 2 = e-mail and password
  const [see, setSee] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const [inviter, setInviter] = useState('');
  useEffect(() => { const c = store.get('loove_invite'); if (c) api('GET', `/invite/${c}`).then(d => setInviter(d.name)).catch(() => store.set('loove_invite', null)); }, []);

  const [sent, setSent] = useState(false);
  // a link from the "mot de passe oublié" e-mail: /reset?t=…
  const [resetToken] = useState(() => (location.pathname === '/reset' ? new URLSearchParams(location.search).get('t') : null));
  useEffect(() => { if (resetToken) history.replaceState(null, '', '/'); }, [resetToken]);
  const [pw2, setPw2] = useState({ a: '', b: '' });

  if (resetToken) {
    return (
      <main className="gate">
        <form className="card" onSubmit={async e => {
          e.preventDefault(); setErr('');
          if (pw2.a !== pw2.b) { setErr('Les deux mots de passe ne sont pas identiques'); return; }
          setBusy(true);
          try { const { token } = await api('POST', '/auth/reset', { token: resetToken, password: pw2.a }); onToken(token); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
        }}>
          <div className="brand big">BALISOU</div>
          <h1 className="h-reset">Nouveau mot de passe</h1>
          <label className="f" htmlFor="np1">Nouveau mot de passe</label>
          <input className="in" id="np1" type="password" autoComplete="new-password" minLength={8} required value={pw2.a} onChange={e => setPw2({ ...pw2, a: e.target.value })} />
          <label className="f" htmlFor="np2">Encore une fois</label>
          <input className="in" id="np2" type="password" autoComplete="new-password" minLength={8} required value={pw2.b} onChange={e => setPw2({ ...pw2, b: e.target.value })} />
          <small className="muted">8 caractères minimum. Tes autres téléphones seront déconnectés.</small>
          {err && <p className="err" role="alert">{err}</p>}
          <div className="row"><button className="btn" type="submit" disabled={busy}>{busy ? 'Un instant…' : 'Enregistrer et me connecter'}</button></div>
        </form>
      </main>
    );
  }

  async function submit(e) {
    e.preventDefault();
    if (mode === 'register' && !birthOk(f.birthDate)) { setErr('Choisis le jour et le mois de ton anniversaire'); return; }
    if (mode === 'register' && !f.birthYear) { setErr('Choisis ton année de naissance'); return; }
    if (mode === 'register' && ageFrom(f.birthYear, f.birthDate) < 13) { setErr('Balisou est réservé aux personnes de 13 ans et plus'); return; }
    if (mode === 'register' && part === 1) { setErr(''); setPart(2); setTimeout(() => document.getElementById('email')?.focus(), 60); return; }
    setErr(''); setBusy(true);
    if (mode === 'forgot') {
      try { await api('POST', '/auth/forgot', { email: f.email }); setSent(true); } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
      return;
    }
    try {
      const body = mode === 'register' ? f : { email: f.email, password: f.password };
      const { token } = await api('POST', `/auth/${mode === 'register' ? 'register' : 'login'}`, body);
      onToken(token);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  return (
    <main className="gate">
      <div className="horizon" aria-hidden="true"><span className="sun" /><Skyline className="city" /></div>
      <form className="card" onSubmit={submit}>
        <div className="brand big">BALISOU</div>
        {inviter && <p className="invited" role="status">💌 <b>{inviter}</b> t'invite à rejoindre son cercle sur Balisou</p>}
        <p className="lead">Vois où sont tes proches, envoie-leur des missions, n'oublie plus vos dates.</p>
        {isNative() && part === 1 && (<>
          <button type="button" className="btn apple wide" disabled={busy} onClick={async () => {
            setErr(''); setBusy(true);
            try {
              const a = await appleSignIn();
              if (a) { const { token } = await api('POST', '/auth/apple', { identityToken: a.identityToken, name: a.name }); onToken(token); }
            } catch (e) { setErr(e.message || 'Connexion Apple impossible'); } finally { setBusy(false); }
          }}><span aria-hidden="true">{'\uF8FF'}</span> Continuer avec Apple</button>
          <p className="or" aria-hidden="true"><span>ou avec ton e-mail</span></p>
        </>)}
        {mode === 'register' && part === 2 ? (
          <div className="gate-step"><button type="button" className="link" onClick={() => { setPart(1); setErr(''); }}>‹ Retour</button><b>{`Bienvenue ${f.name} ! Plus que ton accès.`}</b></div>
        ) : <div className="seg wide" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setErr(''); }}>Créer un compte</button>
          <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setErr(''); }}>Se connecter</button>
        </div>}
        {mode === 'register' && part === 1 && (<>
          <label className="f" htmlFor="name">Prénom</label>
          <input className="in" id="name" autoComplete="given-name" maxLength={24} required value={f.name} onChange={set('name')} />
          <label className="f" htmlFor="birth">Ta date de naissance</label>
          <div className="birthrow">
            <BirthPick id="birth" required value={f.birthDate} onChange={v => setF(x => ({ ...x, birthDate: v }))} describedBy="birth-help" />
            <YearPick id="birth-year" value={f.birthYear} onChange={v => setF(x => ({ ...x, birthYear: v }))} describedBy="birth-help" />
          </div>
          <small className="muted" id="birth-help">Tes proches voient seulement le jour et le mois, pour fêter ton anniversaire. L'année reste privée : elle sert à vérifier que tu as 13 ans ou plus.</small>
        </>)}
        {!(mode === 'register' && part === 1) && (<>
        <label className="f" htmlFor="email">Email</label>
        <input className="in" id="email" type="email" autoComplete="email" inputMode="email" required value={f.email} onChange={set('email')} />
        {mode !== 'forgot' && (<>
          <label className="f" htmlFor="pw">Mot de passe</label>
          <div className="pwrow"><input className="in" id="pw" type={see ? 'text' : 'password'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={mode === 'register' ? 8 : 1} required value={f.password} onChange={set('password')} /><button type="button" className="link" aria-pressed={see} onClick={() => setSee(v => !v)}>{see ? 'Masquer' : 'Afficher'}</button></div>
        </>)}
        {mode === 'register' && <small className="muted">8 caractères minimum</small>}
        </>)}
        {mode === 'login' && <button type="button" className="link forgot" onClick={() => { setMode('forgot'); setErr(''); setSent(false); }}>Mot de passe oublié ?</button>}
        {mode === 'forgot' && <p className="muted small">{sent ? '📬 Si un compte existe avec cet e-mail, tu vas recevoir un lien pour choisir un nouveau mot de passe (pense à regarder les spams).' : 'Entre ton e-mail : on t\'envoie un lien pour choisir un nouveau mot de passe.'}</p>}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row">
          {mode === 'forgot' && <button type="button" className="btn ghost" onClick={() => { setMode('login'); setErr(''); }}>Retour</button>}
          {!(mode === 'forgot' && sent) && <button className="btn" type="submit" disabled={busy}>{busy ? 'Un instant…' : mode === 'register' ? (part === 1 ? 'Continuer' : 'Créer mon compte') : mode === 'forgot' ? 'Envoyer le lien' : 'Me connecter'}</button>}
        </div>
      </form>
      <p className="gate-legal"><span>En continuant, tu acceptes les règles de Balisou :</span> <a href={legalUrl('terms')} target="_blank" rel="noopener">Conditions d'utilisation</a> · <a href={legalUrl('privacy')} target="_blank" rel="noopener">Confidentialité et aide</a></p>
    </main>
  );
}
