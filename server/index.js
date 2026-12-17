import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { createApp } from './app.js';
import { setupPush } from './push.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 3000;

let secret = process.env.JWT_SECRET;
if (!secret) {
  if (process.env.NODE_ENV === 'production') {
    console.error('JWT_SECRET manquant : définis-le dans les variables d\'environnement.');
    process.exit(1);
  }
  secret = crypto.randomBytes(32).toString('hex');
  console.warn('JWT_SECRET absent : clé temporaire (les sessions sautent à chaque redémarrage).');
}

const db = await openDb();
const push = await setupPush(db);
// DWELL_MS / OVERPASS_URL only exist for the browser tests (fake place lookup, short stay)
const app = createApp({ db, secret, push, staticDir: path.join(root, 'dist'),
  dwellMs: Number(process.env.DWELL_MS) || undefined, overpassUrl: process.env.OVERPASS_URL || undefined, placesBase: process.env.PLACES_BASE || undefined });
const server = app.listen(port, () => console.log(`Loove sur http://localhost:${port} (base : ${db.kind})`));

const stop = async () => {
  app.locals.stop?.();
  server.close();
  server.closeAllConnections?.();
  await db.close().catch(() => {});
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
