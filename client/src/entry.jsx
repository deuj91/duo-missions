import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { initTilt } from './tilt.js';
import App from './App.jsx';
import Intro, { introWanted } from './Intro.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
// fonts are part of the app (no waiting on an outside server when it opens)
import '@fontsource/oswald/latin-500.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/faculty-glyphic/latin-400.css';
import '@fontsource/faculty-glyphic/latin-ext-400.css';
import './styles.css';
import { initTheme } from './theme.js';

initTheme();
import { setToken, reportError } from './lib.js';
import { startI18n } from './i18n.js';
startI18n(); // English on phones that aren't in French
if (new URLSearchParams(location.search).get('recap')) window.__looveRecap = true; // a « Votre semaine » notification
if (new URLSearchParams(location.search).get('agenda')) window.__looveAgenda = true; // a reminder of « Mes dates »
if (new URLSearchParams(location.search).get('home')) window.__looveHome = true; // a « Tu rentres ? » notification

window.addEventListener('error', e => reportError('window', e.error || e.message));
window.addEventListener('unhandledrejection', e => reportError('promise', e.reason));

// demo / magic link: /#login=<session>  → keep the session, then remove it from the address bar and history
if (location.hash.startsWith('#login=')) {
  setToken(decodeURIComponent(location.hash.slice(7)));
  for (const k of Object.keys(localStorage)) if (k.startsWith('dm_') && k !== 'dm_token') localStorage.removeItem(k);
  history.replaceState(null, '', '/');
}

// the opening animation plays over the app while it loads underneath
const showIntro = introWanted();
function Root() {
  const [intro, setIntro] = useState(showIntro);
  return <>{intro && <Intro onDone={() => setIntro(false)} />}<App /></>;
}
initTilt();
createRoot(document.getElementById('root')).render(<StrictMode><ErrorBoundary><Root /></ErrorBoundary></StrictMode>);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    let installing = !navigator.serviceWorker.controller; // first visit: the first take-over is the install, not an update
    navigator.serviceWorker.register('/sw.js').then(reg => {
      // check for a new version when the app comes back to the front
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
    // a new version took over: offer a reload (never forced, so nothing typed is lost)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (installing) { installing = false; return; }
      window.dispatchEvent(new Event('dm-update'));
    });
  });
}
