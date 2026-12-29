import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { createApp } from './app.js';
import { setupApns } from './apns.js';
import { setupPush } from './push.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 3000;

// the old address once Balisou has moved: everything points to the new one, and the old installed app cleans itself up
const moved = (process.env.REDIRECT_TO || '').replace(/\/+$/, '');
if (moved) {
  const http = await import('node:http');
  const swGone = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(${JSON.stringify(moved)} + '/');
})()));`;
  http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/sw.js') { res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }); return res.end(swGone); }
    if (url.pathname === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"ok":true,"moved":true}'); }
    if (url.pathname.startsWith('/api/')) { res.writeHead(410, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: `Balisou a déménagé : ouvre ${moved}`, moved })); }
    res.writeHead(301, { location: moved + url.pathname + url.search, 'cache-control': 'no-store' });
    res.end();
  }).listen(port, () => console.log(`Balisou a déménagé vers ${moved} (port ${port})`));
} else {
  await start();
}

async function start() {
let secret = process.env.JWT_SECRET;
if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL && !process.env.PGLITE_DIR) {
  console.error('DATABASE_URL manquant : relie la base PostgreSQL avant de démarrer.');
  process.exit(1);
}
if (!secret) {
  if (process.env.NODE_ENV === 'production') {
    console.error('JWT_SECRET manquant : définis-le dans les variables d\'environnement.');
    process.exit(1);
  }
  secret = crypto.randomBytes(32).toString('hex');
  console.warn('JWT_SECRET absent : clé temporaire (les sessions sautent à chaque redémarrage).');
}

const db = await openDb();
const apns = setupApns(); // the iPhone app's notifications and live trips, once the Apple key is set
if (apns) console.log('APNs activé (appli iPhone)');
const push = await setupPush(db, { apns });
// DWELL_MS / OVERPASS_URL only exist for the browser tests (fake place lookup, short stay)
const app = createApp({ db, secret, push, staticDir: path.join(root, 'dist'),
  dwellMs: Number(process.env.DWELL_MS) || undefined, overpassUrl: process.env.OVERPASS_URL || undefined, placesBase: process.env.PLACES_BASE || undefined });
const server = app.listen(port, () => console.log(`Balisou sur http://localhost:${port} (base : ${db.kind})`));

const stop = async () => {
  app.locals.stop?.();
  server.close();
  server.closeAllConnections?.();
  await db.close().catch(() => {});
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
// a promise nobody waited for: noted (Santé de l'app + alert), the server keeps running
process.on('unhandledRejection', e => { console.error('Promesse non gérée :', e); app.locals.recordError?.({ kind: 'server', place: 'promesse', message: e?.message || String(e), stack: String(e?.stack || '') }); });
}

