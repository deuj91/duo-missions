import { useEffect, useRef, useState, useCallback } from 'react';
import { loadImage, initial, COLORS, store } from './lib.js';
import { gtaPortrait } from './gtaStyle.js';

export function Sheet({ open, onClose, title, children, label }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const k = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    ref.current?.scrollTo(0, 0);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  return (
    <>
      <div className={`backdrop${open ? ' on' : ''}`} onClick={onClose} />
      <section ref={ref} className={`sheet${open ? ' on' : ''}`} role="dialog" aria-modal="true" aria-label={label || title} aria-hidden={!open}>
        <div className="grab" />
        <button className="x" onClick={onClose} aria-label="Fermer">×</button>
        {title && <h2 className="title">{title}</h2>}
        {open && children}
      </section>
    </>
  );
}

/* toasts + "mission réussie" banner */
export function useFeedback() {
  const [toasts, setToasts] = useState([]);
  const [pass, setPass] = useState(null);
  const passT = useRef(0);
  const toast = useCallback((title, sub, tone, onTap) => {
    const id = Math.random().toString(36).slice(2);
    setToasts(t => [...t.slice(-1), { id, title, sub, tone, onTap }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), onTap ? 6000 : 3600); // actionable ones stay longer
  }, []);
  const banner = useCallback((title, sub) => {
    setPass({ title, sub, k: Date.now() });
    clearTimeout(passT.current);
    passT.current = setTimeout(() => setPass(null), 3200);
    try { navigator.vibrate?.([60, 40, 120]); } catch { /* not supported */ }
  }, []);
  const view = (
    <>
      <div className="toasts" aria-live="polite">
        {toasts.map(t => (t.onTap
          ? <button key={t.id} className={`toast tap ${t.tone || ''}`} onClick={() => { t.onTap(); setToasts(x => x.filter(y => y.id !== t.id)); }}>{t.title}{t.sub && <small>{t.sub} · Voir</small>}</button>
          : <div key={t.id} className={`toast ${t.tone || ''}`}>{t.title}{t.sub && <small>{t.sub}</small>}</div>
        ))}
      </div>
      <div className={`pass${pass ? ' on' : ''}`} aria-live="assertive">
        {pass && <><div className="pass-t">{pass.title}</div><p>{pass.sub}</p></>}
      </div>
    </>
  );
  return { toast, banner, view };
}

export function Confirm({ ask, onClose }) {
  if (!ask) return null;
  return (
    <div className="confirm" role="alertdialog" aria-modal="true">
      <div className="confirm-box">
        <p>{ask.text}</p>
        <div className="row">
          <button className="btn ghost" onClick={onClose}>{ask.no || 'Annuler'}</button>
          <button className="btn danger" onClick={() => { onClose(); ask.onYes(); }}>{ask.yes}</button>
        </div>
      </div>
    </div>
  );
}

export function Icon({ d, size = 22, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function useImage(id) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let live = true;
    setUrl(null);
    loadImage(id).then(u => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [id]);
  return url;
}

/** A profile photo, in "game art" style unless that is switched off in the settings (original shown while it's drawn). */
export const gtaOn = () => store.get('dm_gta') === 'on'; // off by default: the photo filter isn't up to real game art
export function useAvatar(id) {
  const raw = useImage(id);
  const [art, setArt] = useState(null);
  const [on, setOn] = useState(gtaOn);
  useEffect(() => { const f = () => setOn(gtaOn()); window.addEventListener('dm-gta', f); return () => window.removeEventListener('dm-gta', f); }, []);
  useEffect(() => {
    setArt(null);
    if (!raw || !on) return;
    let live = true;
    gtaPortrait(raw).then(u => { if (live) setArt(u); }, () => {});
    return () => { live = false; };
  }, [raw, on]);
  return on && art ? art : raw;
}

/** Round avatar: the person's photo, or their initial on their colour. */
export function Avatar({ user, size = 36 }) {
  const url = useAvatar(user?.avatarId);
  return (
    <span className="avatar" style={{ width: size, height: size, borderColor: COLORS[user?.slot] || '#fff', fontSize: size * 0.45 }}>
      {url ? <img src={url} alt="" /> : initial(user?.name)}
    </span>
  );
}

export function Photo({ id, alt, className, onOpen }) {
  const url = useImage(id);
  if (!url) return <div className={`photo-ph ${className || ''}`} aria-label="Chargement de la photo" />;
  return <button type="button" className={`photo ${className || ''}`} onClick={() => onOpen?.(url)} aria-label={`Agrandir : ${alt}`}><img src={url} alt={alt} /></button>;
}

export function Lightbox({ url, onClose }) {
  useEffect(() => {
    if (!url) return;
    const k = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [url, onClose]);
  if (!url) return null;
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Photo" onClick={onClose}>
      <img src={url} alt="Preuve de mission" />
      <button className="x" aria-label="Fermer">×</button>
    </div>
  );
}

/** Voice dictation (Web Speech API, when the phone offers it). Returns null when not available. */
export function useDictation(onText) {
  const Rec = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const rec = useRef(null);
  const cbRef = useRef(onText);
  cbRef.current = onText;
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* already stopped */ } }, []);
  if (!Rec) return null;
  const start = () => {
    if (on) { try { rec.current?.stop(); } catch { /* */ } return; }
    setErr('');
    const r = new Rec();
    r.lang = 'fr-FR'; r.interimResults = false; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = e => { const t = Array.from(e.results).map(x => x[0]?.transcript || '').join(' ').trim(); if (t) cbRef.current(t); };
    r.onerror = e => setErr(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Micro refusé : autorise-le dans les réglages du téléphone.' : e.error === 'no-speech' ? 'Je n\'ai rien entendu, réessaie.' : 'Dictée indisponible pour le moment.');
    r.onend = () => setOn(false);
    rec.current = r;
    try { r.start(); setOn(true); } catch { setErr('Dictée indisponible pour le moment.'); }
  };
  return { on, err, start };
}

export function MicButton({ dict, label = 'Dicter' }) {
  if (!dict) return null;
  return (
    <button type="button" className={`mic${dict.on ? ' on' : ''}`} onClick={dict.start} aria-pressed={dict.on} aria-label={dict.on ? 'Arrêter la dictée' : label}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </svg>
    </button>
  );
}
