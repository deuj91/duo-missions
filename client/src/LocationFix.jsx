import { useEffect, useState } from 'react';
import { isIOS, isStandalone } from './lib.js';
import { isNative, openAppSettings } from './native.js';

const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

/** The phone refuses the location: one tap to fix it (Settings in the iPhone app, the shortest path elsewhere),
    and the banner goes away by itself as soon as it is allowed. */
export default function LocationFix({ onRetry }) {
  const [open, setOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const native = isNative();
  // when the permission changes (allowed in the settings), pick it up without asking
  useEffect(() => {
    let st;
    navigator.permissions?.query?.({ name: 'geolocation' }).then(s => { st = s; s.onchange = () => { if (s.state !== 'denied') onRetry(); }; }).catch(() => {});
    const back = () => { if (document.visibilityState === 'visible') onRetry(); }; // back from the settings
    document.addEventListener('visibilitychange', back);
    return () => { document.removeEventListener('visibilitychange', back); if (st) st.onchange = null; };
  }, [onRetry]);

  const steps = native ? null
    : isIOS && isStandalone() ? [
      <>Ouvre <b>Réglages</b> → <b>Confidentialité et sécurité</b> → <b>Service de localisation</b> (activé).</>,
      <>Descends jusqu'à <b>Sites web Safari</b> → <b>Lorsque l'app est active</b>, et active <b>Position exacte</b>.</>,
      <>Reviens dans Balisou : la carte se met à jour toute seule.</>,
    ] : isIOS ? [
      <>Dans Safari, touche l'icône <b>à gauche de l'adresse</b> (ou <b>aA</b>) → <b>Réglages du site web</b>.</>,
      <><b>Position</b> → <b>Autoriser</b>. C'est tout ✓</>,
      <>Si « Position » n'apparaît pas : <b>Réglages</b> → <b>Apps</b> → <b>Safari</b> → <b>Position</b> → <b>Autoriser</b>, et vérifie <b>Confidentialité et sécurité</b> → <b>Service de localisation</b> activé.</>,
    ] : isAndroid ? [
      <>Touche le <b>cadenas</b> (ou ⓘ) à gauche de l'adresse → <b>Autorisations</b>.</>,
      <><b>Position</b> → <b>Autoriser</b>, puis reviens ici.</>,
    ] : [
      <>Clique sur le <b>cadenas</b> à gauche de l'adresse → <b>Position</b> → <b>Autoriser</b>.</>,
    ];

  return (
    <div className="locwarn" role="alert">
      <div className="lw-row">
        <span><b>📍 Localisation désactivée</b><small>Balisou en a besoin pour la carte et les missions</small></span>
        <button className="btn sm" onClick={async () => {
          if (native && await openAppSettings()) return; // the iPhone app opens its own page in Settings
          setTried(true); onRetry(); setOpen(true);
        }}>{native ? 'Ouvrir les réglages' : 'Activer'}</button>
      </div>
      {open && steps && (
        <div className="lw-help">
          <p className="small">{tried ? 'Le téléphone bloque encore la position. ' : ''}Un site ne peut pas ouvrir les Réglages lui-même, voici le chemin le plus court :</p>
          <ol>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <div className="lw-acts">
            <button className="btn sm ghost" onClick={() => setOpen(false)}>Fermer</button>
            <button className="btn sm" onClick={onRetry}>C'est fait, réessayer</button>
          </div>
        </div>
      )}
    </div>
  );
}
