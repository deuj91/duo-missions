import { useEffect, useState } from 'react';
import { faceIdAvailable, faceIdCheck } from './native.js';

/* App lock: a 4-digit code kept on this phone (only its salted SHA-256), asked at opening and after
   a minute away; Face ID in the iPhone app. « Code oublié » signs out (the code goes with the session). */
const KEY = 'loove_lock';
const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
export const lockOn = () => !!get();
async function hash(code, salt) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${code}`));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export async function setLock(code, faceId = false) {
  const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
  localStorage.setItem(KEY, JSON.stringify({ salt, h: await hash(code, salt), faceId }));
  sessionStorage.setItem('loove_unlocked', '1');
}
export const clearLock = () => { localStorage.removeItem(KEY); sessionStorage.removeItem('loove_unlocked'); };
const AWAY = 60_000;

/** The lock screen, over everything, while locked. */
export default function LockScreen({ onForgot }) {
  const [locked, setLocked] = useState(() => lockOn() && sessionStorage.getItem('loove_unlocked') !== '1');
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);
  useEffect(() => { // a minute in the background: locked again
    let hiddenAt = 0;
    const v = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (lockOn() && hiddenAt && Date.now() - hiddenAt > AWAY) { sessionStorage.removeItem('loove_unlocked'); setLocked(true); setCode(''); }
    };
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, []);
  useEffect(() => { // Face ID first, when chosen
    if (!locked || !get()?.faceId) return;
    faceIdAvailable().then(ok => ok && faceIdCheck().then(pass => { if (pass) { sessionStorage.setItem('loove_unlocked', '1'); setLocked(false); } }));
  }, [locked]);
  if (!locked) return null;
  async function press(k) {
    if (k === 'del') { setCode(c => c.slice(0, -1)); return; }
    const c = (code + k).slice(0, 4);
    setCode(c); setBad(false);
    if (c.length === 4) {
      const l = get();
      if (l && (await hash(c, l.salt)) === l.h) { sessionStorage.setItem('loove_unlocked', '1'); setTimeout(() => setLocked(false), 150); }
      else { setBad(true); try { navigator.vibrate?.([60, 40, 60]); } catch { /* iPhone */ } setTimeout(() => setCode(''), 450); }
    }
  }
  return (
    <div className="lock" role="dialog" aria-modal="true" aria-label="Balisou est verrouillée" data-testid="lock">
      <div className="lock-logo" aria-hidden="true">BALISOU</div>
      <p>Entre ton code</p>
      <div className={`lock-dots${bad ? ' bad' : ''}`} aria-live="polite" aria-label={`${code.length} chiffre${code.length > 1 ? 's' : ''} sur 4`}>
        {[0, 1, 2, 3].map(i => <i key={i} className={i < code.length ? 'on' : ''} />)}
      </div>
      <div className="lock-pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'face', '0', 'del'].map(k => (
          k === 'face' ? (get()?.faceId ? <button key={k} onClick={() => faceIdCheck().then(p => { if (p) { sessionStorage.setItem('loove_unlocked', '1'); setLocked(false); } })} aria-label="Face ID">🙂</button> : <span key={k} />)
            : <button key={k} onClick={() => press(k)} aria-label={k === 'del' ? 'Effacer' : k}>{k === 'del' ? '⌫' : k}</button>
        ))}
      </div>
      <button className="lock-forgot" onClick={() => { if (confirm('Code oublié : tu vas être déconnecté·e, puis tu pourras te reconnecter avec ton e-mail.')) { clearLock(); onForgot(); } }}>Code oublié ?</button>
    </div>
  );
}

/** Réglages: set, change or remove the code. */
export function LockSetting({ toast }) {
  const [on, setOn] = useState(lockOn());
  const [step, setStep] = useState(null); // null | { first?: string, code: string }
  const [face, setFace] = useState(false);
  useEffect(() => { faceIdAvailable().then(setFace); }, []);
  const type = async k => {
    const c = k === 'del' ? step.code.slice(0, -1) : (step.code + k).slice(0, 4);
    if (c.length < 4) { setStep(s => ({ ...s, code: c })); return; }
    if (!step.first) { setStep({ first: c, code: '' }); return; }
    if (step.first !== c) { toast?.('Les deux codes ne correspondent pas', 'Recommence', 'bad'); setStep({ code: '' }); return; }
    await setLock(c, face); setStep(null); setOn(true); toast?.('Balisou est verrouillée 🔐', face ? 'Avec Face ID ou ton code' : 'Ton code sera demandé à l\'ouverture');
  };
  return (
    <div className="setting lock-set">
      <span><b>🔐 Verrouiller Balisou</b><small>{on ? 'Un code est demandé à l\'ouverture et après une minute hors de l\'app.' : `Protège tes messages et ta position avec un code à 4 chiffres${face ? ' ou Face ID' : ''}.`}</small></span>
      {on ? <button className="btn sm ghost" onClick={() => { clearLock(); setOn(false); toast?.('Verrouillage retiré', ''); }}>Retirer</button>
        : <button className="btn sm" onClick={() => setStep({ code: '' })}>Choisir un code</button>}
      {step && (
        <div className="lock-new" data-testid="lock-new">
          <p>{step.first ? 'Encore une fois pour confirmer' : 'Choisis un code à 4 chiffres'}</p>
          <div className="lock-dots">{[0, 1, 2, 3].map(i => <i key={i} className={i < step.code.length ? 'on' : ''} />)}</div>
          <div className="lock-pad sm">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) => (k ? <button key={k} onClick={() => type(k)} aria-label={k === 'del' ? 'Effacer' : k}>{k === 'del' ? '⌫' : k}</button> : <span key={i} />))}
          </div>
          <button className="btn ghost sm" onClick={() => setStep(null)}>Annuler</button>
        </div>
      )}
    </div>
  );
}

/* The shared vault's gate: Face ID on the iPhone app, else a 4-digit code kept on this phone (salted SHA-256). */
const VKEY = 'loove_vault';
const vget = () => { try { return JSON.parse(localStorage.getItem(VKEY) || 'null'); } catch { return null; } };
export const vaultOpen = () => sessionStorage.getItem('loove_vault_open') === '1';
export function VaultGate({ onOpen, onCancel }) {
  const [code, setCode] = useState('');
  const [first, setFirst] = useState(null); // choosing a new code: the first entry
  const [bad, setBad] = useState(false);
  const has = !!vget();
  const pass = () => { sessionStorage.setItem('loove_vault_open', '1'); onOpen(); };
  useEffect(() => { if (has) faceIdAvailable().then(ok => ok && faceIdCheck().then(p => p && pass())); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function press(k) {
    if (k === 'del') { setCode(c => c.slice(0, -1)); return; }
    const c = (code + k).slice(0, 4);
    setCode(c); setBad(false);
    if (c.length < 4) return;
    if (!has) {
      if (!first) { setFirst(c); setTimeout(() => setCode(''), 150); return; }
      if (first !== c) { setBad(true); setFirst(null); setTimeout(() => setCode(''), 450); return; }
      const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
      localStorage.setItem(VKEY, JSON.stringify({ salt, h: await hash(c, salt) }));
      pass(); return;
    }
    const v = vget();
    if ((await hash(c, v.salt)) === v.h) setTimeout(pass, 120);
    else { setBad(true); try { navigator.vibrate?.([60, 40, 60]); } catch { /* iPhone */ } setTimeout(() => setCode(''), 450); }
  }
  return (
    <div className="vault-gate" role="dialog" aria-label="Coffre-fort" data-testid="vault-gate">
      <div className="vg-ic" aria-hidden="true" />
      <p><b>Coffre-fort</b>{!has ? (first ? 'Encore une fois pour confirmer' : 'Choisis un code à 4 chiffres pour ce téléphone') : 'Entre ton code'}</p>
      <div className={`lock-dots${bad ? ' bad' : ''}`} aria-live="polite" aria-label={`${code.length} chiffre${code.length > 1 ? 's' : ''} sur 4`}>{[0, 1, 2, 3].map(i => <i key={i} className={i < code.length ? 'on' : ''} />)}</div>
      <div className="lock-pad sm">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'face', '0', 'del'].map((k, i) => (
          k === 'face' ? (has ? <button key={k} type="button" onClick={() => faceIdCheck().then(p => p && pass())} aria-label="Face ID">🙂</button> : <span key={i} />)
            : <button key={k} type="button" onClick={() => press(k)} aria-label={k === 'del' ? 'Effacer' : k}>{k === 'del' ? '⌫' : k}</button>
        ))}
      </div>
      <button type="button" className="btn ghost sm" onClick={onCancel}>Retour à l'album</button>
    </div>
  );
}
