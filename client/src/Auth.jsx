import { useEffect, useState } from 'react';
import { api, store } from './lib.js';

export default function Auth({ onToken }) {
  const [mode, setMode] = useState('register');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const [inviter, setInviter] = useState('');
  useEffect(() => { const c = store.get('loove_invite'); if (c) api('GET', `/invite/${c}`).then(d => setInviter(d.name)).catch(() => store.set('loove_invite', null)); }, []);

  async function submit(e) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const body = mode === 'register' ? f : { email: f.email, password: f.password };
      const { token } = await api('POST', `/auth/${mode === 'register' ? 'register' : 'login'}`, body);
      onToken(token);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  return (
    <main className="gate">
      <form className="card" onSubmit={submit}>
        <div className="brand big">LOOVE</div>
        {inviter && <p className="invited" role="status">💌 <b>{inviter}</b> t'invite à rejoindre son cercle sur Loove</p>}
        <p className="lead">Donnez-vous des missions du quotidien sur la vraie carte de votre ville. Chaque mission validée rapporte des points à échanger contre des récompenses.</p>
        <div className="seg wide" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setErr(''); }}>Créer un compte</button>
          <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setErr(''); }}>Se connecter</button>
        </div>
        {mode === 'register' && (<>
          <label className="f" htmlFor="name">Prénom</label>
          <input className="in" id="name" autoComplete="given-name" maxLength={24} required value={f.name} onChange={set('name')} />
        </>)}
        <label className="f" htmlFor="email">Email</label>
        <input className="in" id="email" type="email" autoComplete="email" inputMode="email" required value={f.email} onChange={set('email')} />
        <label className="f" htmlFor="pw">Mot de passe</label>
        <input className="in" id="pw" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={mode === 'register' ? 8 : 1} required value={f.password} onChange={set('password')} />
        {mode === 'register' && <small className="muted">8 caractères minimum</small>}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row"><button className="btn" type="submit" disabled={busy}>{busy ? 'Un instant…' : mode === 'register' ? 'Créer mon compte' : 'Me connecter'}</button></div>
      </form>
    </main>
  );
}
