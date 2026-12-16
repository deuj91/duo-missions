import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>);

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
