import { useEffect, useRef, useState, useCallback } from 'react';
import { useSwipeClose } from './gestures.js';
import { loadImage, initial, COLORS, lookOf } from './lib.js';

export function Sheet({ open, onClose, title, children, label }) {
  const ref = useRef(null);
  useSwipeClose(ref, onClose, { axis: 'y', enabled: !!open });
  useEffect(() => {
    if (!open) return;
    const k = e => { if (e.key === 'Escape' && !document.documentElement.dataset.pointpick) onClose(); };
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
    setToasts(t => [...t.filter(x => x.title !== title).slice(-1), { id, title, sub, tone, onTap }]); // the same message twice shows once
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

/** A profile photo, exactly as posted. */
export const useAvatar = useImage;

/** Round avatar: the person's photo, or their initial on their colour. */
export function Avatar({ user, size = 36, rel }) {
  const url = useAvatar(user?.avatarId);
  // no photo: the initial on a gradient of the person's own colour (from their id), never a bare grey disc
  const seed = String(user?.id || user?.name || '');
  let h = 0; for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  const own = COLORS[user?.slot] || `hsl(${h} 80% 62%)`;
  const face = (
    <span data-tier={user?.tier && user.tier !== 'bronze' ? user.tier : undefined} className={`avatar${url ? '' : ' noimg'}${lookOf(user?.id).frame ? ` fr ${lookOf(user?.id).frame}` : ''}`} style={{ width: size, height: size, borderColor: rel ? 'transparent' : own, fontSize: size * 0.45, '--av': own, '--av2': `hsl(${(h + 50) % 360} 75% 42%)` }}>
      {url ? <img src={url} alt="" /> : initial(user?.name)}
    </span>
  );
  if (!rel) return face;
  // the frame tells the relation: a heart for the couple, a star for friends, dots for people met in a circle
  const label = { couple: 'Couple', friend: 'Ami·e', circle: 'Dans un cercle' }[rel];
  return (
    <span className={`aframe ${rel}`} style={{ '--s': `${size}px` }} title={label}>
      {face}
      <span className="abadge" aria-hidden="true">{rel === 'couple' ? '♥' : rel === 'friend' ? '★' : '●●'}</span>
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

/** Voice dictation (Web Speech API, when the phone offers it). Returns null when not available.
 *  Works around Safari on iPhone: results are read as they come (interim) and the last one is used when
 *  listening ends, since iOS often never marks a result « final »; it stops by itself after a short silence. */
const dictLang = () => { const l = (document.documentElement.lang || 'fr').slice(0, 2); return { fr: 'fr-FR', en: 'en-US', es: 'es-ES', el: 'el-GR', ar: 'ar-SA' }[l] || 'fr-FR'; };
export function useDictation(onText, { onInterim } = {}) {
  const Rec = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const [live, setLive] = useState('');
  const rec = useRef(null);
  const cbRef = useRef(onText);
  const imRef = useRef(onInterim);
  cbRef.current = onText; imRef.current = onInterim;
  useEffect(() => () => { try { rec.current?.abort(); } catch { /* already stopped */ } }, []);
  if (!Rec) return null;
  const fail = m => { setErr(m); window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t: '🎤 Dictée', b: m, k: 'bad' } })); };
  const start = () => {
    if (on) { try { rec.current?.stop(); } catch { /* */ } return; }
    setErr(''); setLive('');
    document.activeElement?.blur?.(); // the keyboard closed: iOS listens better
    let r;
    try { r = new Rec(); } catch { fail('Dictée indisponible ici : utilise le micro du clavier.'); return; }
    r.lang = dictLang(); r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    let text = '', done = false, quiet = 0;
    const finish = () => { if (done) return; done = true; clearTimeout(quiet); clearTimeout(maxT); setOn(false); setLive(''); const t = text.trim(); if (t) cbRef.current(t); };
    const maxT = setTimeout(() => { try { r.stop(); } catch { finish(); } }, 12000);
    r.onresult = e => {
      text = Array.from(e.results).map(x => x[0]?.transcript || '').join(' ').replace(/\s+/g, ' ');
      setLive(text.trim()); imRef.current?.(text.trim());
      clearTimeout(quiet);
      if (Array.from(e.results).every(x => x.isFinal)) quiet = setTimeout(() => { try { r.stop(); } catch { finish(); } }, 300);
      else quiet = setTimeout(() => { try { r.stop(); } catch { finish(); } }, 1600); // a short silence ends it
    };
    r.onerror = e => {
      if (e.error === 'aborted') return;
      fail(e.error === 'not-allowed' ? 'Micro refusé : autorise le micro pour Loove dans les réglages du téléphone.'
        : e.error === 'service-not-allowed' ? 'Dictée bloquée par le téléphone : active « Dictée » (Réglages › Général › Clavier) ou utilise le micro du clavier.'
          : e.error === 'no-speech' ? 'Je n\'ai rien entendu, réessaie en parlant près du téléphone.'
            : e.error === 'network' ? 'Pas de connexion pour la dictée, réessaie.' : 'Dictée indisponible ici : utilise le micro du clavier.');
    };
    r.onend = finish;
    rec.current = r;
    try { r.start(); setOn(true); navigator.vibrate?.(15); } catch { fail('Dictée indisponible ici : utilise le micro du clavier.'); }
  };
  return { on, err, live, start };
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
