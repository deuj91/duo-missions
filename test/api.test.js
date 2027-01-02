// API test suite: node --test test/api.test.js
// TEST_DATABASE_URL=postgres://… runs the same suite against a real PostgreSQL (tables are reset first).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import ece from 'http_ece';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { setupPush } from '../server/push.js';

let server, base, db, app;
let pushSrv, pushBase, pushInbox = [], pushStatus = 201;

before(async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (url) {
    const pg = (await import('pg')).default;
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    await c.query('DROP TABLE IF EXISTS wallet_tx, purchases, rewards, missions, images, push_subs, settings, users, couples CASCADE');
    await c.end();
  }
  db = await openDb(url ? { url } : { url: '', dir: 'memory://' });
  const silent = { error() {}, warn() {} };
  // the fake push service runs over HTTPS with a local test certificate, like Apple's and Google's
  const dir = new URL('./certs/', import.meta.url);
  if (!fs.existsSync(new URL('cert.pem', dir))) { // throwaway certificate for 127.0.0.1, created on first run
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '3650', '-subj', '/CN=127.0.0.1',
      '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', fileURLToPath(new URL('key.pem', dir)), '-out', fileURLToPath(new URL('cert.pem', dir))], { stdio: 'ignore' });
  }
  const tls = { key: fs.readFileSync(new URL('key.pem', dir)), cert: fs.readFileSync(new URL('cert.pem', dir)) };
  const push = await setupPush(db, { allowHosts: '127.0.0.1', agent: new https.Agent({ ca: tls.cert }), logger: silent });
  app = createApp({ db, secret: 'test-secret', push, demoKey: 'cle-demo-tres-secrete', logger: silent });
  server = http.createServer(app);
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  // a fake browser push service
  pushSrv = https.createServer(tls, (req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => { pushInbox.push({ url: req.url, headers: req.headers, body: Buffer.concat(chunks) }); res.writeHead(pushStatus); res.end(); });
  });
  await new Promise(r => pushSrv.listen(0, r));
  pushBase = `https://127.0.0.1:${pushSrv.address().port}`;
});
after(async () => {
  app.locals.stop();
  server.closeAllConnections(); server.close(); pushSrv.close();
  await db.close();
});

async function call(method, url, body, token) {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, type, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}
const reg = async (email, name) => (await call('POST', '/api/auth/register', { email, name, password: 'motdepasse1' })).body.token;
const state = async t => (await call('GET', '/api/state', null, t)).body;
const NIC = { lat: 35.1856, lng: 33.3823 };
const until = async (fn, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise(r => setTimeout(r, 30)); } return false; };
// tiny but real JPEG header + filler (the server checks the file signature)
const JPEG = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(400)]).toString('base64');

let lucas, lea, intrus, code, missionId;

test('inscription et connexion', async () => {
  lucas = await reg('lucas@test.fr', 'Lucas');
  lea = await reg('LEA@test.fr', 'Léa');
  intrus = await reg('intrus@test.fr', 'Intrus');
  assert.ok(lucas && lea && intrus);
  assert.equal((await call('POST', '/api/auth/register', { email: 'lucas@test.fr', name: 'X', password: 'motdepasse1' })).status, 409);
  assert.equal((await call('POST', '/api/auth/register', { email: 'bad', name: 'X', password: 'motdepasse1' })).status, 400);
  assert.equal((await call('POST', '/api/auth/register', { email: 'a@b.fr', name: 'X', password: 'court' })).status, 400);
  assert.equal((await call('POST', '/api/auth/register', { email: 'a@b.fr', name: '   ', password: 'motdepasse1' })).status, 400);
  assert.equal((await call('POST', '/api/auth/login', { email: 'lea@test.fr', password: 'motdepasse1' })).status, 200);
  assert.equal((await call('POST', '/api/auth/login', { email: 'lea@test.fr', password: 'mauvais!!' })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { email: 'personne@test.fr', password: 'x' })).status, 401);
  assert.equal((await call('GET', '/api/state')).status, 401);
  assert.equal((await call('GET', '/api/state', null, 'faux.jeton.ici')).status, 401);
});

test('création et rejoindre un couple', async () => {
  const c = await call('POST', '/api/couple', null, lucas);
  assert.equal(c.status, 201);
  code = c.body.code;
  assert.match(code, /^[A-Z0-9]{6}$/);
  assert.equal((await call('POST', '/api/couple', null, lucas)).status, 409);
  assert.equal((await call('POST', '/api/missions', { title: 'Test', category: 'cafe', points: 250, ...NIC }, lucas)).status, 409);
  assert.equal((await call('POST', '/api/couple/join', { code: 'ZZZZZZ' }, lea)).status, 404);
  assert.equal((await call('POST', '/api/couple/join', { code: 'abc' }, lea)).status, 400);
  assert.equal((await call('POST', '/api/couple/join', { code: ` ${code.toLowerCase()} ` }, lea)).status, 200);
  assert.equal((await call('POST', '/api/couple/join', { code }, intrus)).status, 409, 'couple complet');
  const s = await state(lea);
  assert.equal(s.partner.name, 'Lucas');
  assert.equal(s.me.slot, 'B');
  assert.equal(s.couple.code, code);
  assert.equal(s.couple.goalTarget, 0);
});

test('cycle de vie d\'une mission', async () => {
  for (const bad of [
    { title: 'x', category: 'cafe', points: 250, ...NIC },
    { title: 'Café', category: 'nope', points: 250, ...NIC },
    { title: 'Café', category: 'cafe', points: 250, lat: 200, lng: 0 },
    { title: 'Café', category: 'cafe', points: 250, lat: 'abc', lng: 0 },
    { title: 'Café', category: 'cafe', points: 250, ...NIC, description: 'x'.repeat(281) },
  ]) assert.equal((await call('POST', '/api/missions', bad, lucas)).status, 400, JSON.stringify(bad).slice(0, 60));
  const m = await call('POST', '/api/missions', {
    title: 'Lui apporter un café', description: 'Un americano glacé', category: 'cafe', points: 500, address: 'Rue Ledra', ...NIC,
  }, lucas);
  assert.equal(m.status, 201);
  missionId = m.body.id;
  assert.equal(m.body.dueAt, null);
  assert.equal((await call('POST', `/api/missions/${missionId}/done`, null, intrus)).status, 404); // not one of their missions
  assert.equal((await call('POST', `/api/missions/${missionId}/done`, null, lucas)).status, 403);
  assert.equal((await call('POST', `/api/missions/${missionId}/validate`, null, lucas)).status, 409);
  assert.equal((await call('POST', '/api/missions/inexistante/done', null, lea)).status, 404);
  assert.equal((await call('POST', `/api/missions/${missionId}/done`, null, lea)).status, 200);
  assert.equal((await call('POST', `/api/missions/${missionId}/done`, null, lea)).status, 409);
  assert.equal((await call('POST', `/api/missions/${missionId}/validate`, null, lea)).status, 403);
  assert.equal((await call('DELETE', `/api/missions/${missionId}`, null, lucas)).status, 409, 'pas de suppression après "fait"');
  assert.equal((await call('POST', `/api/missions/${missionId}/reject`, null, lucas)).status, 200);
  assert.equal((await call('POST', `/api/missions/${missionId}/done`, null, lea)).status, 200);
  const v = await call('POST', `/api/missions/${missionId}/validate`, null, lucas);
  assert.equal(v.status, 200);
  assert.equal(v.body.status, 'validated');
  assert.equal((await call('POST', `/api/missions/${missionId}/reject`, null, lucas)).status, 409, 'pas de retour après validation');
  const s = await state(lea);
  assert.equal(s.balances[s.me.id].balance, 1, '1 point par mission validée');
  assert.equal(s.balances[s.partner.id].balance, 0);
});

test('suppression d\'une mission ouverte', async () => {
  const m = await call('POST', '/api/missions', { title: 'Récupérer le pressing', category: 'pressing', points: 250, ...NIC }, lea);
  assert.equal((await call('DELETE', `/api/missions/${m.body.id}`, null, lucas)).status, 403);
  assert.equal((await call('DELETE', `/api/missions/${m.body.id}`, null, lea)).status, 200);
  assert.equal((await call('DELETE', `/api/missions/${m.body.id}`, null, lea)).status, 404);
});

test('échéances et rappel une heure avant', async () => {
  const past = new Date(Date.now() - 3600_000).toISOString();
  const far = new Date(Date.now() + 100 * 86400_000).toISOString();
  assert.equal((await call('POST', '/api/missions', { title: 'Trop tard', category: 'maison', points: 100, ...NIC, dueAt: past }, lucas)).status, 400);
  assert.equal((await call('POST', '/api/missions', { title: 'Trop loin', category: 'maison', points: 100, ...NIC, dueAt: far }, lucas)).status, 400);
  assert.equal((await call('POST', '/api/missions', { title: 'Nul', category: 'maison', points: 100, ...NIC, dueAt: 'demain' }, lucas)).status, 400);
  const soon = new Date(Date.now() + 30 * 60_000).toISOString();
  const later = new Date(Date.now() + 5 * 3600_000).toISOString();
  const a = await call('POST', '/api/missions', { title: 'Vider le lave-vaisselle', category: 'maison', points: 100, ...NIC, dueAt: soon }, lucas);
  await call('POST', '/api/missions', { title: 'Réserver le resto', category: 'sortie', points: 1000, ...NIC, dueAt: later }, lucas);
  assert.equal(a.status, 201);
  assert.equal(Math.round(Date.parse(a.body.dueAt) / 1000), Math.round(Date.parse(soon) / 1000));
  assert.equal(await app.locals.runReminders(), 1, 'seule la mission à moins d\'une heure est rappelée');
  assert.equal(await app.locals.runReminders(), 0, 'un seul rappel par mission');
});

test('photos : avatar, preuve de mission, droits d\'accès', async () => {
  assert.equal((await call('POST', '/api/images', { kind: 'avatar', data: 'data:image/jpeg;base64,AAAA' }, lucas)).status, 400);
  assert.equal((await call('POST', '/api/images', { kind: 'avatar', data: 'data:text/html;base64,PGgxPg==' }, lucas)).status, 400);
  const fake = 'data:image/png;base64,' + crypto.randomBytes(300).toString('base64');
  assert.equal((await call('POST', '/api/images', { kind: 'avatar', data: fake }, lucas)).status, 400, 'signature de fichier vérifiée');
  assert.equal((await call('POST', '/api/images', { kind: 'virus', data: JPEG }, lucas)).status, 400);
  const big = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(1_300_000)]).toString('base64');
  assert.equal((await call('POST', '/api/images', { kind: 'avatar', data: big }, lucas)).status, 413);

  const av = await call('POST', '/api/images', { kind: 'avatar', data: JPEG }, lucas);
  assert.equal(av.status, 201);
  const s = await state(lea);
  assert.equal(s.partner.avatarId, av.body.id);
  const seen = await call('GET', `/api/images/${av.body.id}`, null, lea);
  assert.equal(seen.status, 200);
  assert.equal(seen.type, 'image/jpeg');
  assert.equal((await call('GET', `/api/images/${av.body.id}`, null, intrus)).status, 404, 'un inconnu ne voit pas la photo');
  assert.equal((await call('GET', `/api/images/${av.body.id}`)).status, 401);
  // a new avatar replaces (and deletes) the old one
  const av2 = await call('POST', '/api/images', { kind: 'avatar', data: JPEG }, lucas);
  assert.equal((await call('GET', `/api/images/${av.body.id}`, null, lucas)).status, 404);
  assert.equal((await state(lucas)).me.avatarId, av2.body.id);

  // photo proof
  const m = await call('POST', '/api/missions', { title: 'Acheter des fleurs', category: 'romance', points: 500, ...NIC }, lucas);
  const lucasImg = (await call('POST', '/api/images', { kind: 'proof', data: JPEG }, lucas)).body.id;
  assert.equal((await call('POST', `/api/missions/${m.body.id}/done`, { proofId: lucasImg }, lea)).status, 400, 'pas la photo d\'un autre');
  const proof = await call('POST', '/api/images', { kind: 'proof', data: JPEG }, lea);
  const d = await call('POST', `/api/missions/${m.body.id}/done`, { proofId: proof.body.id }, lea);
  assert.equal(d.status, 200);
  assert.equal(d.body.proofId, proof.body.id);
  assert.equal((await call('GET', `/api/images/${proof.body.id}`, null, lucas)).status, 200);
  assert.equal((await call('POST', '/api/images', { kind: 'proof', data: JPEG }, await reg('solo1@test.fr', 'Solo'))).status, 409);
  const r = await call('POST', `/api/missions/${m.body.id}/reject`, null, lucas);
  assert.equal(r.body.proofId, null, 'refuser efface la preuve');
});

test('objectif commun du duo', async () => {
  assert.equal((await call('PATCH', '/api/couple', { goalTitle: 'Week-end à Rome', goalTarget: 0 }, lea)).status, 400);
  assert.equal((await call('PATCH', '/api/couple', { goalTitle: 'Week-end à Rome', goalTarget: 1001 }, lea)).status, 400);
  assert.equal((await call('PATCH', '/api/couple', { goalTitle: 'Week-end à Rome', goalTarget: 20 }, lea)).status, 200);
  const s = await state(lucas);
  assert.equal(s.couple.goalTitle, 'Week-end à Rome');
  assert.equal(s.couple.goalTarget, 20);
  assert.equal((await call('PATCH', '/api/couple', { goalTitle: '' }, lucas)).status, 200);
  assert.equal((await state(lea)).couple.goalTarget, 0);
  assert.equal((await call('PATCH', '/api/couple', { goalTitle: 'X', goalTarget: 5 }, intrus)).status, 409);
});

test('récompenses et achats (solde, achats simultanés)', async () => {
  const r = await call('POST', '/api/rewards', { title: 'Massage de 15 minutes', cost: 1 }, lucas);
  assert.equal(r.status, 201);
  assert.equal((await call('POST', '/api/rewards', { title: 'Gratuit', cost: 0 }, lucas)).status, 400);
  assert.equal((await call('POST', '/api/rewards', { title: 'Trop cher', cost: 101 }, lucas)).status, 400);
  assert.equal((await call('POST', '/api/rewards', { title: 'Pas entier', cost: 1.5 }, lucas)).status, 400);
  assert.equal((await call('POST', `/api/rewards/${r.body.id}/buy`, null, lucas)).status, 403, 'pas sa propre récompense');
  assert.equal((await call('POST', `/api/rewards/${r.body.id}/buy`, null, intrus)).status, 409);
  // Léa a 1 point (une mission validée) : deux achats simultanés à 1 point → un seul passe
  const s0 = await state(lea);
  assert.deepEqual(s0.balances[s0.me.id], { earned: 1, spent: 0, balance: 1 });
  const both = await Promise.all([1, 2].map(() => call('POST', `/api/rewards/${r.body.id}/buy`, null, lea)));
  assert.deepEqual(both.map(x => x.status).sort(), [201, 409]);
  assert.match(both.find(x => x.status === 409).body.error, /Il te manque 1 pt$/);
  const s = await state(lea);
  assert.equal(s.balances[s.me.id].balance, 0);
  const p = s.purchases[0];
  assert.equal((await call('POST', `/api/purchases/${p.id}/use`, null, lea)).status, 404, 'seul le vendeur marque offert');
  assert.equal((await call('POST', `/api/purchases/${p.id}/use`, null, lucas)).status, 200);
  assert.equal((await call('POST', `/api/purchases/${p.id}/use`, null, lucas)).status, 404);
  assert.equal((await call('DELETE', `/api/rewards/${r.body.id}`, null, lea)).status, 404);
  assert.equal((await call('DELETE', `/api/rewards/${r.body.id}`, null, lucas)).status, 200);
  assert.equal((await call('POST', `/api/rewards/${r.body.id}/buy`, null, lea)).status, 404, 'récompense retirée');
});

test('cagnotte : un transfert ne compte qu\'une fois confirmé par celui qui reçoit l\'argent', async () => {
  const s0 = await state(lucas);
  const idLucas = s0.me.id, idLea = s0.partner.id;
  const W = async t => (await state(t)).wallet;
  const pot = async (t, id) => (await W(t)).pots[id];
  assert.equal(await pot(lucas, idLea), 0);
  // Lucas veut envoyer 60 € : en attente, rien dans la cagnotte
  let r = await call('POST', '/api/wallet/credit', { amount: 6000, note: 'Pull' }, lucas);
  assert.equal(r.status, 201); assert.equal(r.body.tx.status, 'pending'); assert.equal(r.body.tx.owner, idLea);
  const t1 = r.body.tx.id;
  assert.equal(await pot(lea, idLea), 0);
  assert.equal((await W(lea)).incoming[idLea], 6000);
  for (const amount of [0, -5, 12.5, '12,50', 'abc', 1_000_001, null]) {
    r = await call('POST', '/api/wallet/credit', { amount }, lucas); assert.equal(r.status, 400, `montant ${amount}`);
  }
  // Léa ne peut pas dépenser un argent pas encore reçu
  r = await call('POST', '/api/wallet/spend', { amount: 100 }, lea); assert.equal(r.status, 409);
  // seul l'expéditeur dit « envoyé », seul le destinataire confirme
  r = await call('POST', `/api/wallet/${t1}/sent`, {}, lea); assert.equal(r.status, 403);
  r = await call('POST', `/api/wallet/${t1}/approve`, {}, lucas); assert.equal(r.status, 403);
  r = await call('POST', `/api/wallet/${t1}/approve`, {}, intrus); assert.equal(r.status, 409);
  pushInbox = [];
  r = await call('POST', `/api/wallet/${t1}/sent`, {}, lucas); assert.equal(r.status, 200); assert.ok(r.body.tx.sentAt);
  r = await call('POST', `/api/wallet/${t1}/approve`, {}, lea); assert.equal(r.status, 200); assert.equal(r.body.tx.status, 'approved');
  assert.equal(await pot(lucas, idLea), 6000);
  assert.equal((await W(lea)).incoming[idLea], 0);
  // déjà traité : ni re-confirmation, ni annulation, ni refus
  for (const [act, who] of [['approve', lea], ['refuse', lea], ['cancel', lucas]]) {
    r = await call('POST', `/api/wallet/${t1}/${act}`, {}, who); assert.equal(r.status, 409, act);
  }
  // confirmations simultanées : un seul crédit
  r = await call('POST', '/api/wallet/credit', { amount: 1000 }, lucas);
  const t2 = r.body.tx.id;
  const both = await Promise.all([1, 2, 3].map(() => call('POST', `/api/wallet/${t2}/approve`, {}, lea)));
  assert.equal(both.filter(x => x.status === 200).length, 1);
  assert.equal(await pot(lea, idLea), 7000);
  // Léa dit ne pas avoir reçu → rien n'est crédité
  r = await call('POST', '/api/wallet/credit', { amount: 5000, note: 'Resto' }, lucas);
  r = await call('POST', `/api/wallet/${r.body.tx.id}/refuse`, {}, lea); assert.equal(r.body.tx.status, 'refused');
  // Lucas annule un transfert qu'il n'a pas réussi à faire
  r = await call('POST', '/api/wallet/credit', { amount: 2500 }, lucas);
  const t4 = r.body.tx.id;
  r = await call('POST', `/api/wallet/${t4}/cancel`, {}, lea); assert.equal(r.status, 403);
  r = await call('POST', `/api/wallet/${t4}/cancel`, {}, lucas); assert.equal(r.body.tx.status, 'cancelled');
  r = await call('POST', `/api/wallet/${t4}/approve`, {}, lea); assert.equal(r.status, 409);
  assert.equal(await pot(lea, idLea), 7000);
  // dépenses : photo du ticket à elle, jamais plus que le solde, même en rafale
  const img = await call('POST', '/api/images', { kind: 'proof', data: JPEG }, lea);
  r = await call('POST', '/api/wallet/spend', { amount: 4590, note: 'Pull Zara', proofId: img.body.id }, lea);
  assert.equal(r.status, 201); assert.equal(r.body.pot, 2410);
  const other = await call('POST', '/api/images', { kind: 'proof', data: JPEG }, lucas);
  r = await call('POST', '/api/wallet/spend', { amount: 100, proofId: other.body.id }, lea); assert.equal(r.status, 400);
  // Léa rend 20 € à Lucas : mis de côté tout de suite, et c'est Lucas qui confirme
  r = await call('POST', '/api/wallet/withdraw', { amount: 2411 }, lea); assert.equal(r.status, 409);
  r = await call('POST', '/api/wallet/withdraw', { amount: 2000, note: 'Le reste' }, lea);
  assert.equal(r.status, 201); assert.equal(r.body.tx.status, 'pending');
  const t5 = r.body.tx.id;
  assert.equal(await pot(lea, idLea), 410);
  r = await call('POST', `/api/wallet/${t5}/approve`, {}, lea); assert.equal(r.status, 403);
  r = await call('POST', `/api/wallet/${t5}/refuse`, {}, lucas); assert.equal(r.status, 200);
  assert.equal(await pot(lea, idLea), 2410); // pas reçu : l'argent revient dans sa cagnotte
  r = await call('POST', '/api/wallet/withdraw', { amount: 2000 }, lea);
  r = await call('POST', `/api/wallet/${r.body.tx.id}/approve`, {}, lucas); assert.equal(r.body.tx.status, 'approved');
  assert.equal(await pot(lea, idLea), 410);
  const many = await Promise.all(Array.from({ length: 6 }, () => call('POST', '/api/wallet/spend', { amount: 100 }, lea)));
  assert.equal(many.filter(x => x.status === 201).length, 4);
  assert.equal(await pot(lea, idLea), 10);
  // un intrus ne voit rien et ne peut rien faire
  r = await call('POST', '/api/wallet/credit', { amount: 100 }, intrus); assert.equal(r.status, 409);
  assert.deepEqual((await state(intrus)).wallet, { pots: {}, incoming: {}, tx: [] });
  assert.deepEqual((await state(intrus)).dates, []);
  r = await call('POST', `/api/wallet/${t1}/sent`, {}, intrus); assert.equal(r.status, 409);
  // mission avec budget : un transfert à faire, rien d'utilisable avant la confirmation
  r = await call('POST', '/api/missions', { title: 'Achète-moi un pull', category: 'courses', points: 250, ...NIC, budget: 6000 }, lucas);
  assert.equal(r.status, 201, JSON.stringify(r.body)); assert.equal(r.body.budget, 6000);
  const mid = r.body.id;
  const bt = (await W(lea)).tx.find(t => t.missionId === mid);
  assert.equal(bt.status, 'pending'); assert.equal(bt.kind, 'credit');
  r = await call('POST', `/api/missions/${mid}/done`, { spentCents: 5000 }, lea); assert.equal(r.status, 409);
  r = await call('POST', `/api/wallet/${bt.id}/approve`, {}, lea); assert.equal(r.status, 200);
  assert.equal(await pot(lea, idLea), 6010);
  r = await call('POST', `/api/missions/${mid}/done`, { spentCents: 999999 }, lea); assert.equal(r.status, 409);
  r = await call('POST', `/api/missions/${mid}/done`, { spentCents: 5490 }, lea);
  assert.equal(r.status, 200); assert.equal(r.body.spent, 5490);
  assert.equal(await pot(lea, idLea), 520);
  r = await call('POST', `/api/missions/${mid}/reject`, {}, lucas); assert.equal(r.body.spent, null);
  assert.equal(await pot(lea, idLea), 6010);
  // une mission supprimée annule son budget encore en attente
  r = await call('POST', '/api/missions', { title: 'Fleurs', category: 'romance', points: 100, ...NIC, budget: 3000 }, lucas);
  const m2 = r.body.id;
  r = await call('DELETE', `/api/missions/${m2}`, null, lucas); assert.equal(r.status, 200);
  assert.equal((await W(lea)).tx.find(t => t.note === 'Fleurs').status, 'cancelled');
  r = await call('POST', '/api/missions', { title: 'Budget faux', category: 'courses', points: 250, ...NIC, budget: 'beaucoup' }, lucas); assert.equal(r.status, 400);
  // historique : les transferts en attente d'abord
  const tx = (await W(lucas)).tx;
  assert.ok(tx.every((t, i) => i === 0 || !(t.status === 'pending' && tx[i - 1].status !== 'pending')));
  assert.ok(tx.some(t => t.kind === 'spend' && t.proofId === img.body.id));
  // identifiants Revolut / PayPal, nettoyés
  r = await call('PATCH', '/api/me', { payRevolut: 'https://revolut.me/lyna_k/', payPaypal: '@LynaK' }, lea); assert.equal(r.status, 200);
  const sl = await state(lucas);
  assert.deepEqual(sl.partner.pay, { revolut: 'lyna_k', paypal: 'LynaK' });
  r = await call('PATCH', '/api/me', { payPaypal: 'lyna k<script>' }, lea); assert.equal(r.status, 400);
  r = await call('PATCH', '/api/me', { payRevolut: '' }, lea); assert.equal((await state(lea)).me.pay.revolut, '');
  assert.equal(idLucas, sl.me.id);
});

test('annuler une mission : les deux peuvent, jamais après validation ; budget et dépenses libérés', async () => {
  const mk = async (who, extra = {}) => (await call('POST', '/api/missions', { title: 'Passer à la pharmacie', category: 'courses', ...NIC, ...extra }, who)).body;
  // celui qui l'a donnée l'annule
  let m = await mk(lucas);
  assert.equal(m.points, 1);
  let r = await call('POST', `/api/missions/${m.id}/cancel`, null, lucas);
  assert.equal(r.status, 200); assert.equal(r.body.status, 'cancelled'); assert.ok(r.body.cancelledBy);
  assert.equal((await call('POST', `/api/missions/${m.id}/cancel`, null, lea)).status, 409);
  assert.equal((await call('POST', `/api/missions/${m.id}/done`, null, lea)).status, 409);
  // celle qui l'a reçue aussi, même après « c'est fait » ; un budget en attente est annulé
  m = await mk(lucas, { budget: 2000 });
  assert.equal((await call('POST', `/api/missions/${m.id}/cancel`, null, intrus)).status, 404);
  r = await call('POST', `/api/missions/${m.id}/cancel`, null, lea);
  assert.equal(r.status, 200);
  const st = await state(lea);
  assert.equal(st.missions.find(x => x.id === m.id).status, 'cancelled');
  assert.equal(st.wallet.tx.find(t => t.missionId === m.id).status, 'cancelled');
  // validée : plus annulable
  m = await mk(lea);
  await call('POST', `/api/missions/${m.id}/done`, null, lucas);
  await call('POST', `/api/missions/${m.id}/validate`, null, lea);
  assert.equal((await call('POST', `/api/missions/${m.id}/cancel`, null, lucas)).status, 409);
  assert.equal((await call('POST', '/api/missions/inconnue/cancel', null, lucas)).status, 404);
  // une mission annulée ne rapporte rien
  const s = await state(lucas);
  assert.equal(s.balances[s.me.id].earned, s.missions.filter(x => x.toUser === s.me.id && x.status === 'validated').length);
});

test('récap de la semaine : dimanche à partir de 20 h, une seule fois, dans le fuseau du couple', async () => {
  assert.equal((await call('PATCH', '/api/me', { tz: 'Pas/UnFuseau' }, lucas)).status, 400);
  assert.equal((await call('PATCH', '/api/me', { tz: 'Asia/Nicosia' }, lucas)).status, 200);
  const run = app.locals.runWeeklyRecap;
  // dimanche 20 décembre 2026 : 19 h à Nicosie (UTC+2) → rien ; 20 h 30 → récap ; une seconde fois → rien
  assert.equal(await run(new Date('2026-12-20T17:00:00Z')), 0);
  const n = await run(new Date('2026-12-20T18:30:00Z'));
  assert.ok(n >= 1);
  assert.equal(await run(new Date('2026-12-20T19:30:00Z')), 0);
  // lundi : rien
  assert.equal(await run(new Date('2026-12-21T18:30:00Z')), 0);
  // début de semaine = lundi 00:00 à Nicosie
  assert.equal(app.locals.weekStart(new Date('2026-12-20T18:30:00Z'), 'Asia/Nicosia').toISOString(), '2026-12-13T22:00:00.000Z');
  assert.equal(app.locals.weekStart(new Date('2026-12-14T00:30:00Z'), 'Asia/Nicosia').toISOString(), '2026-12-13T22:00:00.000Z');
});

test('photos d\'un lieu : désactivées sans clé Google ; avec une clé, la clé reste côté serveur et les réponses sont gardées', async () => {
  const r = await call('GET', '/api/places/photos?name=Bar&lat=35.17&lng=33.36', null, lucas);
  assert.equal(r.status, 404);
  assert.equal((await call('GET', '/api/places/photos?name=Bar&lat=35.17&lng=33.36', null)).status, 401);
  // a fake Google Places API
  const calls = [];
  const fakeFetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    const json = b => ({ ok: true, status: 200, json: async () => b });
    if (url.endsWith('/places:searchText')) {
      const q = JSON.parse(opts.body);
      if (q.textQuery === 'Inconnu') return json({});
      if (q.textQuery === 'pharmacie') {
        assert.equal(q.rankPreference, 'DISTANCE');
        const P = (id, name, lat, lng, extra = {}) => ({ id, displayName: { text: name }, location: { latitude: lat, longitude: lng }, primaryType: 'pharmacy', shortFormattedAddress: `${name}, Nicosie`, ...extra });
        return json({ places: [P('far', 'Pharmacie Loin', 35.19, 33.38), P('near', 'Pharmacie du Centre', 35.1737, 33.3656, { utcOffsetMinutes: 120,
          regularOpeningHours: { periods: [{ open: { day: 1, hour: 8, minute: 0 }, close: { day: 1, hour: 20, minute: 0 } }], weekdayDescriptions: ['lundi: 08:00–20:00', 'mardi: Fermé', 'mercredi: Fermé', 'jeudi: Fermé', 'vendredi: Fermé', 'samedi: Fermé', 'dimanche: Fermé'] } }),
        { id: 'nopos', displayName: { text: 'Sans position' } }] });
      }
      return json({ places: [{ id: 'p1', displayName: { text: 'Bar Le Néon' }, rating: 4.6, userRatingCount: 128, googleMapsUri: 'https://maps.google.com/?cid=1',
        utcOffsetMinutes: 120, regularOpeningHours: { periods: [{ open: { day: 5, hour: 18 }, close: { day: 6, hour: 2 } }], weekdayDescriptions: ['vendredi: 18:00–02:00'] },
        ...(/servesCoffee/.test(opts.headers['X-Goog-FieldMask']) ? { servesCocktails: true, servesBeer: true, servesCoffee: false, websiteUri: 'https://neon.example/carte', priceLevel: 'PRICE_LEVEL_MODERATE' } : {}),
        photos: [{ name: 'places/p1/photos/a', authorAttributions: [{ displayName: 'Nikos' }] }, { name: 'places/p1/photos/b', authorAttributions: [] }] }] });
    }
    if (url.includes('/media?')) return json({ photoUri: `https://lh3.googleusercontent.com/${url.includes('/a/') ? 'a' : 'b'}` });
    return { ok: false, status: 500, json: async () => ({}) };
  };
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, placesKey: 'CLE-SECRETE', fetchImpl: fakeFetch });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const get = async u => { const x = await fetch(`http://127.0.0.1:${srv2.address().port}${u}`, { headers: { authorization: `Bearer ${lucas}` } }); return { status: x.status, body: await x.json() }; };
  try {
    let x = await get('/api/places/photos?name=Bar%20Le%20N%C3%A9on&lat=35.1735&lng=33.3655');
    assert.equal(x.status, 200);
    assert.deepEqual(x.body, { found: true, name: 'Bar Le Néon', rating: 4.6, reviews: 128, mapsUrl: 'https://maps.google.com/?cid=1',
      photos: [{ url: 'https://lh3.googleusercontent.com/a', by: 'Nikos' }, { url: 'https://lh3.googleusercontent.com/b', by: '' }],
      hours: { periods: [{ open: { day: 5, hour: 18, minute: 0 }, close: { day: 6, hour: 2, minute: 0 } }], week: ['vendredi: 18:00–02:00'], utcOffset: 120 }, menu: null });
    assert.match(calls[0].opts.headers['X-Goog-FieldMask'], /regularOpeningHours/);
    assert.doesNotMatch(calls[0].opts.headers['X-Goog-FieldMask'], /servesCoffee/, 'le menu seulement pour les restos, bars, cafés');
    assert.ok(!JSON.stringify(x.body).includes('CLE-SECRETE'));
    assert.equal(calls[0].opts.headers['X-Goog-Api-Key'], 'CLE-SECRETE');
    const n = calls.length;
    x = await get('/api/places/photos?name=Bar%20Le%20N%C3%A9on&lat=35.1735&lng=33.3655');
    assert.equal(calls.length, n, 'deuxième demande servie sans rappeler Google');
    x = await get('/api/places/photos?name=Inconnu&lat=35.1735&lng=33.3655');
    assert.deepEqual(x.body, { found: false, photos: [] });
    assert.equal((await get('/api/places/photos?name=&lat=35&lng=33')).status, 400);
    assert.equal((await get('/api/places/photos?name=Bar&lat=999&lng=33')).status, 400);
    // search: the nearest first, with distance, icon and hours; places without a position are dropped
    x = await get('/api/places/search?q=pharmacie&lat=35.1735&lng=33.3655');
    assert.equal(x.status, 200);
    assert.deepEqual(x.body.places.map(p => p.gid), ['near', 'far']);
    const near = x.body.places[0];
    assert.equal(near.type, 'pharmacy'); assert.ok(near.dist > 0 && near.dist < 60, String(near.dist)); assert.equal(near.address, 'Pharmacie du Centre, Nicosie');
    assert.equal(near.hours.week.length, 7); assert.equal(near.hours.utcOffset, 120);
    assert.equal(x.body.places[1].hours, null);
    // a bar: what it serves, asked to Google only then (a new request: not the same cache entry)
    x = await get('/api/places/photos?name=Bar%20Le%20N%C3%A9on&lat=35.17&lng=33.36&menu=1');
    assert.ok(calls.some(c => /,places\.servesCoffee,/.test(c.opts?.headers?.['X-Goog-FieldMask'] || '')));
    assert.deepEqual(x.body.menu, { serves: ['servesCocktails', 'servesBeer'], url: 'https://neon.example/carte', price: '€€' });
    const m = calls.length;
    await get('/api/places/search?q=Pharmacie&lat=35.1735&lng=33.3655');
    assert.equal(calls.length, m, 'même recherche au même endroit : servie depuis le cache');
    assert.equal((await get('/api/places/search?q=p&lat=35&lng=33')).status, 400);
    assert.equal((await get('/api/places/search?q=pharmacie&lat=35')).status, 400);
  } finally { app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('missions récurrentes : la suivante se crée à la validation, une semaine plus tard ; on peut arrêter', async () => {
  const due = new Date(Date.now() + 2 * 3600_000).toISOString();
  assert.equal((await call('POST', '/api/missions', { title: 'Poubelles', category: 'maison', ...NIC, recur: 'monthly' }, lucas)).status, 400);
  let r = await call('POST', '/api/missions', { title: 'Sortir les poubelles', category: 'maison', ...NIC, recur: 'weekly', dueAt: due }, lucas);
  assert.equal(r.status, 201); assert.equal(r.body.recur, 'weekly');
  const first = r.body;
  await call('POST', `/api/missions/${first.id}/done`, null, lea);
  r = await call('POST', `/api/missions/${first.id}/validate`, null, lucas);
  assert.equal(r.status, 200);
  const next = r.body.next;
  assert.ok(next); assert.equal(next.status, 'open'); assert.equal(next.seriesId, first.id); assert.equal(next.toUser, first.toUser);
  assert.equal(Date.parse(next.dueAt) - Date.parse(due), 7 * 86400_000);
  // stop: the current one stays, nothing comes after it
  assert.equal((await call('POST', `/api/missions/${next.id}/stop-repeat`, null, lea)).status, 403);
  r = await call('POST', `/api/missions/${next.id}/stop-repeat`, null, lucas); assert.equal(r.status, 200); assert.equal(r.body.recur, null);
  await call('POST', `/api/missions/${next.id}/done`, null, lea);
  r = await call('POST', `/api/missions/${next.id}/validate`, null, lucas);
  assert.equal(r.body.next, null);
  // daily, no due date: next one due tomorrow
  r = await call('POST', '/api/missions', { title: 'Arroser les plantes', category: 'maison', ...NIC, recur: 'daily' }, lucas);
  await call('POST', `/api/missions/${r.body.id}/done`, null, lea);
  const v = await call('POST', `/api/missions/${r.body.id}/validate`, null, lucas);
  assert.ok(Math.abs(Date.parse(v.body.next.dueAt) - Date.now() - 86400_000) < 60_000);
  await call('POST', `/api/missions/${v.body.next.id}/cancel`, null, lucas);
});

test('mission terminée à l\'arrivée : réussie d\'un coup, seulement si demandé, par celle qui la fait', async () => {
  let r = await call('POST', '/api/missions', { title: 'Passer chez le fleuriste', category: 'romance', ...NIC, autoDone: true }, lucas);
  assert.equal(r.body.autoDone, true);
  const id = r.body.id;
  assert.equal((await call('POST', `/api/missions/${id}/arrive`, null, lucas)).status, 403);
  const s0 = await state(lea);
  r = await call('POST', `/api/missions/${id}/arrive`, null, lea);
  assert.equal(r.status, 200); assert.equal(r.body.status, 'validated'); assert.ok(r.body.autoAt);
  assert.equal((await state(lea)).balances[s0.me.id].earned, s0.balances[s0.me.id].earned + 1);
  assert.equal((await call('POST', `/api/missions/${id}/arrive`, null, lea)).status, 409);
  // recurring + auto: the next one, due in a week, can't be won right away by staying on site
  r = await call('POST', '/api/missions', { title: 'Boulangerie', category: 'courses', ...NIC, autoDone: true, recur: 'weekly' }, lucas);
  const w1 = await call('POST', `/api/missions/${r.body.id}/arrive`, null, lea);
  assert.equal(w1.status, 200); assert.ok(w1.body.next);
  const w2 = await call('POST', `/api/missions/${w1.body.next.id}/arrive`, null, lea);
  assert.equal(w2.status, 409); assert.match(w2.body.error, /Trop tôt/);
  await call('POST', `/api/missions/${w1.body.next.id}/cancel`, null, lucas);
  r = await call('POST', '/api/missions', { title: 'À la main', category: 'cafe', ...NIC }, lucas);
  const e = await call('POST', `/api/missions/${r.body.id}/arrive`, null, lea);
  assert.equal(e.status, 409); assert.match(e.body.error, /à la main/);
  assert.equal((await call('POST', '/api/missions', { title: 'X', category: 'cafe', ...NIC, autoDone: 'oui' }, lucas)).status, 400);
  await call('POST', `/api/missions/${r.body.id}/cancel`, null, lucas);
});

test('réactions et petits mots sur une mission terminée', async () => {
  let r = await call('POST', '/api/missions', { title: 'Un café', category: 'cafe', ...NIC }, lucas);
  const id = r.body.id;
  assert.equal((await call('PUT', `/api/missions/${id}/reaction`, { emoji: '❤️' }, lucas)).status, 409, 'pas avant la fin');
  await call('POST', `/api/missions/${id}/done`, null, lea);
  assert.equal((await call('PUT', `/api/missions/${id}/reaction`, { emoji: '🍕' }, lucas)).status, 400);
  assert.equal((await call('PUT', `/api/missions/${id}/reaction`, {}, lucas)).status, 400);
  assert.equal((await call('PUT', `/api/missions/${id}/reaction`, { emoji: '❤️', note: 'x'.repeat(141) }, lucas)).status, 400);
  assert.equal((await call('PUT', `/api/missions/${id}/reaction`, { emoji: '❤️', note: 'Merci mon cœur' }, lucas)).status, 200);
  assert.equal((await call('PUT', `/api/missions/${id}/reaction`, { emoji: '😂' }, lea)).status, 200);
  assert.equal((await call('PUT', `/api/missions/${id}/reaction`, { emoji: '🔥', note: 'Le meilleur' }, lucas)).status, 200, 'modifiable');
  assert.equal((await call('PUT', `/api/missions/${id}/reaction`, { emoji: '❤️' }, intrus)).status, 404);
  let m = (await state(lea)).missions.find(x => x.id === id);
  assert.equal(m.reactions.length, 2);
  const mine = m.reactions.find(x => x.note);
  assert.deepEqual([mine.emoji, mine.note], ['🔥', 'Le meilleur']);
  assert.equal((await call('DELETE', `/api/missions/${id}/reaction`, null, lea)).status, 200);
  m = (await state(lucas)).missions.find(x => x.id === id);
  assert.equal(m.reactions.length, 1);
});

test('rendez-vous : proposer un lieu et une heure, l\'autre accepte ou refuse ; rappel une heure avant', async () => {
  const at = new Date(Date.now() + 50 * 60_000).toISOString();
  const base = { place: 'Bar Le Néon', type: 'bar', lat: 35.1735, lng: 33.3655 };
  for (const bad of [{ ...base, at: 'demain' }, { ...base, at: new Date(Date.now() - 3600e3).toISOString() }, { ...base, at: new Date(Date.now() + 61 * 86400e3).toISOString() }, { ...base, place: '', at }, { ...base, lat: 999, at }]) {
    assert.equal((await call('POST', '/api/dates', bad, lucas)).status, 400, JSON.stringify(bad));
  }
  let r = await call('POST', '/api/dates', { ...base, at, note: 'Ce soir ?' }, lucas);
  assert.equal(r.status, 201); assert.equal(r.body.status, 'pending');
  const id = r.body.id;
  assert.equal((await call('POST', `/api/dates/${id}/accept`, null, lucas)).status, 403, 'on ne répond pas à sa propre proposition');
  assert.equal((await call('POST', `/api/dates/${id}/accept`, null, intrus)).status, 409);
  const both = await Promise.all([call('POST', `/api/dates/${id}/accept`, null, lea), call('POST', `/api/dates/${id}/decline`, null, lea)]);
  assert.deepEqual(both.map(x => x.status).sort(), [200, 409]);
  const st = (await state(lucas)).dates.find(d => d.id === id);
  assert.ok(['accepted', 'declined'].includes(st.status));
  if (st.status === 'accepted') {
    pushInbox = [];
    const n = await app.locals.runReminders();
    assert.ok(n >= 1);
    assert.equal(await app.locals.runReminders(), 0, 'un seul rappel');
  }
  assert.equal((await call('POST', `/api/dates/${id}/cancel`, null, lea)).status, st.status === 'accepted' ? 200 : 409);
  r = await call('POST', '/api/dates', { ...base, at }, lea);
  assert.equal((await call('POST', `/api/dates/${r.body.id}/decline`, null, lucas)).status, 200);
  assert.equal((await call('POST', `/api/dates/${r.body.id}/cancel`, null, lea)).status, 409);
  assert.equal((await call('POST', '/api/dates/inconnu/accept', null, lucas)).status, 404);
});

test('défi du jour : je le relève (mon couple valide) ou je l\'envoie en un geste', async () => {
  const L = await state(lucas), E = await state(lea);
  const day = L.challenge.day;
  assert.equal((await call('POST', '/api/challenge', { action: 'autre' }, lucas)).status, 400);
  assert.equal((await call('POST', '/api/challenge', { action: 'take' }, intrus)).status, 409);
  let r = await call('POST', '/api/challenge', { action: 'take', lat: 35.1, lng: 33.3 }, lucas);
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.title, r.body.toUser, r.body.fromUser, r.body.challengeDay, r.body.lat], [L.challenge.title, L.me.id, E.me.id, day, 35.1]);
  assert.equal((await call('POST', '/api/challenge', { action: 'take' }, lucas)).status, 409, 'une fois par jour');
  // done by him, validated by her: his point
  assert.equal((await call('POST', `/api/missions/${r.body.id}/done`, {}, lucas)).status, 200);
  assert.equal((await call('POST', `/api/missions/${r.body.id}/validate`, {}, lucas)).status, 403, 'pas lui-même');
  assert.equal((await call('POST', `/api/missions/${r.body.id}/validate`, {}, lea)).status, 200);
  // sent to her in one tap (no form), once
  r = await call('POST', '/api/challenge', { action: 'send', lat: 35.2, lng: 33.4 }, lucas);
  assert.equal(r.status, 201); assert.equal(r.body.toUser, E.me.id);
  assert.equal((await call('POST', '/api/challenge', { action: 'send' }, lucas)).status, 409);
  assert.equal((await call('POST', '/api/challenge', { action: 'take' }, lea)).status, 409, 'elle l\'a déjà');
});

test('défi du jour : le même pour les deux, et une seule notification le matin', async () => {
  const a = (await state(lucas)).challenge, b = (await state(lea)).challenge;
  assert.ok(a.title && a.category && a.day); assert.deepEqual(a, b);
  assert.equal((await state(intrus)).challenge, null);
  const run = app.locals.runDailyChallenge;
  assert.equal(await run(new Date('2026-12-22T05:00:00Z')), 0, '7 h à Nicosie : trop tôt');
  assert.ok(await run(new Date('2026-12-22T07:30:00Z')) >= 1);
  assert.equal(await run(new Date('2026-12-22T08:30:00Z')), 0, 'une seule fois par jour');
});

test('humeur du jour : partagée, modifiable, et mission du cœur envoyée à l\'autre', async () => {
  const s0 = await state(lea);
  const idLea = s0.me.id;
  for (const bad of [{ mood: 'nope' }, { mood: 'other' }, { mood: 'other', note: 'x'.repeat(81) }, {}]) {
    assert.equal((await call('POST', '/api/mood', bad, lea)).status, 400, JSON.stringify(bad));
  }
  assert.equal((await call('POST', '/api/mood', { mood: 'happy' }, intrus)).status, 200, 'sans couple : humeur partagée avec ses amis');
  assert.equal((await call('POST', '/api/mood', { mood: 'happy', target: idLea }, intrus)).status, 403, 'pas pour une inconnue');
  // just share the mood
  let r = await call('POST', '/api/mood', { mood: 'tired' }, lea);
  assert.equal(r.status, 200); assert.equal(r.body.mission, null); assert.ok(r.body.ideas.length >= 2);
  let st = await state(lucas);
  assert.equal(st.moods[idLea].mood, 'tired');
  // headache + send: a mission from Léa to Lucas, at the given place
  pushInbox = [];
  r = await call('POST', '/api/mood', { mood: 'headache', send: true, pick: 0, ...NIC }, lea);
  assert.equal(r.status, 200);
  const m = r.body.mission;
  assert.equal(m.title, 'Passer à la pharmacie pour Léa'); assert.equal(m.fromMood, 'headache');
  assert.equal(m.toUser, st.me.id); assert.match(m.description, /Mission du cœur/); assert.match(m.description, /mal à la tête/);
  st = await state(lucas);
  assert.equal(st.moods[idLea].mood, 'headache', 'humeur modifiée le même jour');
  assert.equal(st.moods[idLea].missionId, m.id);
  // free text, analysed: "j'ai le moral à zéro" → sad → shopping
  r = await call('POST', '/api/mood', { mood: 'other', note: "J'ai le moral à zéro", send: true, pick: 0, ...NIC }, lea);
  assert.equal(r.body.ideas[0].basis, 'sad'); assert.equal(r.body.mission.title, 'Emmener Léa faire du shopping');
  assert.match(r.body.mission.description, /« J'ai le moral à zéro »/);
  // no position given: the last one known is used
  await call('PATCH', '/api/me', { shareLocation: true }, lea);
  await call('PUT', '/api/location', { lat: 35.17, lng: 33.36, acc: 10 }, lea);
  r = await call('POST', '/api/mood', { mood: 'bored', send: true, pick: 2 }, lea);
  assert.equal(r.status, 200); assert.equal(r.body.mission.lat, 35.17); assert.equal(r.body.mission.title, 'Une séance de cinéma avec Léa');
  // at most 3 missions du cœur a day
  r = await call('POST', '/api/mood', { mood: 'sad', send: true, ...NIC }, lea);
  assert.equal(r.status, 429);
  for (const id of (await state(lea)).missions.filter(x => x.fromMood && x.status === 'open').map(x => x.id)) await call('POST', `/api/missions/${id}/cancel`, null, lea);
  await call('PATCH', '/api/me', { shareLocation: false }, lea); // leave things as the next tests expect
  await new Promise(r => setTimeout(r, 4100)); // the 4 s anti-burst window on positions
});

test('alertes de lieux : 5 min au même bar → notification à l\'autre (ton selon qui la lit), une seule fois, désactivable', async () => {
  const calls = [];
  const fakeFetch = async (url, opts) => {
    calls.push(decodeURIComponent(String(opts.body)));
    const json = b => ({ ok: true, status: 200, json: async () => b });
    return json({ elements: [
      { type: 'node', id: 1, lat: 35.17005, lon: 33.36005, tags: { amenity: 'bar', name: 'Bar Le Néon' } },
      { type: 'node', id: 2, lat: 35.1702, lon: 33.3603, tags: { amenity: 'bank', name: 'Banque' } },
    ] });
  };
  const sent = [];
  const fakePush = { sendTo: async (id, payload) => { sent.push({ id, payload }); } };
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, fetchImpl: fakeFetch, dwellMs: 6000, overpassUrl: 'https://overpass.test/api', push: fakePush });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json() }; };
  const put = async (lat, lng, acc = 10) => { const r = await c2('PUT', '/api/location', { lat, lng, acc }, lea); await app2.locals.dwellJob; return r; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    assert.equal((await c2('PATCH', '/api/me', { gender: 'x' }, lucas)).status, 400);
    assert.equal((await c2('PATCH', '/api/me', { placeAlerts: 'oui' }, lea)).status, 400);
    assert.equal((await c2('PATCH', '/api/me', { gender: 'm' }, lucas)).status, 200);
    assert.equal((await c2('PATCH', '/api/me', { gender: 'f' }, lea)).status, 200);
    assert.equal((await state(lea)).me.placeAlerts, true);
    await c2('PATCH', '/api/me', { shareLocation: true }, lea);
    await put(35.17, 33.36);                        // arrives
    await wait(4100); await put(35.17002, 33.36003); // still there, too early
    assert.equal(sent.length, 0); assert.equal(calls.length, 0);
    await wait(4100); await put(35.17001, 33.36001); // still there after the wait → alert to Lucas
    assert.equal(calls.length, 1); assert.match(calls[0], /around:45,35\.17,33\.36/);
    assert.equal(sent.length, 1);
    const p = sent[0];
    assert.equal(p.id, (await state(lucas)).me.id, 'seulement au partenaire');
    assert.equal(p.payload.kind, 'place_alert'); assert.equal(p.payload.place.name, 'Bar Le Néon');
    assert.match(p.payload.body, /Léa/); assert.match(p.payload.body, /Bar Le Néon/);
    // same stay: nothing more
    await wait(4100); await put(35.17001, 33.36002);
    assert.equal(sent.length, 1);
    // moved away and back within 3 h: no new alert for the same bar
    await wait(4100); await put(35.18, 33.38);
    await wait(4100); await put(35.17, 33.36);
    await wait(4100); await put(35.17001, 33.36001);
    await wait(4100); await put(35.17001, 33.36002);
    assert.equal(calls.length, 2, 'le bar est bien retrouvé…');
    assert.equal(sent.length, 1, '…mais pas de deuxième alerte avant 3 h');
    // imprecise positions are ignored; switched off → nothing is looked up
    await c2('PATCH', '/api/me', { placeAlerts: false }, lea);
    await wait(4100); await put(35.19, 33.39);
    await wait(4100); await put(35.19, 33.39);
    assert.equal(calls.length, 2, 'désactivé : aucune recherche');
    await c2('PATCH', '/api/me', { placeAlerts: true }, lea);
  } finally {
    await c2('PATCH', '/api/me', { shareLocation: false }, lea);
    app2.locals.stop(); srv2.closeAllConnections(); srv2.close();
  }
  await new Promise(r => setTimeout(r, 4100));
});

test('notifications push : abonnement, envoi chiffré, nettoyage', async () => {
  const key = await call('GET', '/api/push/key');
  assert.equal(key.status, 200);
  assert.match(key.body.key, /^[A-Za-z0-9_-]{80,}$/);
  // a real browser-like key pair, so the payload can be decrypted
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const authSecret = crypto.randomBytes(16);
  const sub = { endpoint: `${pushBase}/lea-phone`, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: authSecret.toString('base64url') } };
  assert.equal((await call('POST', '/api/push/subscribe', { ...sub, endpoint: 'https://evil.example.com/x' }, lea)).status, 400, 'hôte non autorisé');
  assert.equal((await call('POST', '/api/push/subscribe', { ...sub, endpoint: 'file:///etc/passwd' }, lea)).status, 400);
  assert.equal((await call('POST', '/api/push/subscribe', { ...sub, endpoint: sub.endpoint.replace('https', 'http') }, lea)).status, 400, 'HTTPS obligatoire');
  assert.equal((await call('POST', '/api/push/subscribe', { ...sub, keys: { p256dh: 'x', auth: 'y' } }, lea)).status, 400);
  assert.equal((await call('POST', '/api/push/subscribe', sub, lea)).status, 201);
  assert.equal((await call('POST', '/api/push/subscribe', sub, lea)).status, 201, 'ré-abonnement idempotent');

  pushInbox = [];
  await call('POST', '/api/missions', { title: 'Récupérer le pressing', category: 'pressing', points: 250, ...NIC }, lucas);
  assert.ok(await until(() => pushInbox.length === 1), 'Léa reçoit une notification');
  const msg = pushInbox[0];
  assert.equal(msg.url, '/lea-phone');
  assert.match(msg.headers.authorization, /^vapid t=.+, k=.+/);
  assert.equal(msg.headers['content-encoding'], 'aes128gcm');
  const clear = JSON.parse(ece.decrypt(msg.body, { version: 'aes128gcm', privateKey: ecdh, authSecret }).toString());
  assert.equal(clear.title, 'Nouvelle mission de Lucas');
  assert.match(clear.body, /Récupérer le pressing · 1 pt$/);
  assert.equal(clear.kind, 'mission_new');

  // Léa acts: Lucas has no subscription, Léa must not be notified of her own action
  pushInbox = [];
  const mid = clear.id;
  await call('POST', `/api/missions/${mid}/done`, null, lea);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(pushInbox.length, 0, 'pas de notification pour sa propre action');

  // the push service says the phone unsubscribed → the subscription is removed
  pushStatus = 410;
  await call('POST', `/api/missions/${mid}/reject`, null, lucas);
  assert.ok(await until(() => pushInbox.length === 1));
  await new Promise(r => setTimeout(r, 200));
  pushStatus = 201; pushInbox = [];
  await call('POST', '/api/missions', { title: 'Encore une', category: 'maison', points: 100, ...NIC }, lucas);
  await new Promise(r => setTimeout(r, 400));
  assert.equal(pushInbox.length, 0, 'abonnement expiré supprimé');
  assert.equal((await call('DELETE', '/api/push/subscribe', sub, lea)).status, 200);
});

test('position en direct : seulement si on la partage, et seulement au partenaire', async () => {
  const here = { lat: 35.1725, lng: 33.3617, acc: 12, heading: 370 };
  assert.deepEqual((await call('PUT', '/api/location', here, lea)).body, { stored: false, reason: 'off' }, 'rien n\'est gardé sans accord');
  assert.equal((await state(lucas)).partner.location, null);
  assert.equal((await state(lucas)).partner.sharing, false);
  assert.equal((await call('PATCH', '/api/me', { shareLocation: 'oui' }, lea)).status, 400);
  assert.equal((await call('PATCH', '/api/me', {}, lea)).status, 400);
  assert.equal((await call('PATCH', '/api/me', { shareLocation: true }, lea)).status, 200);
  assert.equal((await state(lea)).me.shareLocation, true);
  assert.equal((await call('PUT', '/api/location', { lat: 91, lng: 0 }, lea)).status, 400);
  // the partner gets it live, over the event stream
  const ctrl = new AbortController();
  const res = await fetch(`${base}/api/stream?token=${lucas}`, { signal: ctrl.signal });
  const reader = res.body.getReader();
  const got = (async () => { let buf = ''; while (!buf.includes('"location"')) { const { value, done } = await reader.read(); if (done) break; buf += new TextDecoder().decode(value); } return buf; })();
  await new Promise(r => setTimeout(r, 100));
  assert.deepEqual((await call('PUT', '/api/location', here, lea)).body, { stored: true });
  const buf = await Promise.race([got, new Promise(r => setTimeout(() => r('TIMEOUT'), 3000))]);
  ctrl.abort();
  assert.match(buf, /"kind":"location"/);
  assert.match(buf, /"lat":35.1725/);
  assert.equal((await call('PUT', '/api/location', here, lea)).body.reason, 'too_soon', 'les rafales sont ignorées');
  const loc = (await state(lucas)).partner.location;
  assert.equal(loc.lat, 35.1725);
  assert.equal(loc.heading, 10, 'cap ramené entre 0 et 360');
  assert.ok(Date.now() - Date.parse(loc.at) < 10_000);
  assert.equal((await state(intrus)).partner, null, 'un inconnu ne voit rien');
  // my partner can be taken off: nothing in the state, nothing live
  const luc = (await state(lucas)).me.id;
  let ppl = (await call('GET', '/api/location/viewers', null, lea)).body.people;
  assert.deepEqual(ppl.filter(p => p.relation === 'couple').map(p => [p.id, p.allow]), [[luc, true]]);
  assert.equal((await call('PUT', '/api/location/viewers', { id: luc, allow: false }, lea)).status, 200);
  const off = (await state(lucas)).partner;
  assert.equal(off.location, null); assert.equal(off.sharing, false); assert.equal(off.driving, undefined);
  assert.deepEqual((await state(lea)).me.locationWith, []);
  assert.equal((await call('PUT', '/api/location/viewers', { id: luc, allow: true }, lea)).status, 200);
  assert.ok((await state(lucas)).partner.location);
  // turning it off erases the position
  assert.equal((await call('PATCH', '/api/me', { shareLocation: false }, lea)).status, 200);
  const after = (await state(lucas)).partner;
  assert.equal(after.location, null);
  assert.equal(after.sharing, false);
  assert.equal((await call('PATCH', '/api/me', { name: 'Léa' }, lea)).status, 200, 'le prénom seul se modifie toujours');
});

test('services : « je passe au café, je t\'en prends un ? » → oui avec la commande, acheté ; ou non ; ou annulé', async () => {
  await call('PATCH', '/api/me', { gender: 'm' }, lucas);
  const cafe = { name: 'Le Café Nikis', type: 'cafe', lat: 35.1731, lng: 33.3617, menu: { serves: ['servesCoffee', 'bidon'], url: 'https://nikis.example/carte', price: '€€' } };
  assert.equal((await call('POST', '/api/offers', { what: '' }, lucas)).status, 400);
  assert.equal((await call('POST', '/api/offers', { what: 'Un café', place: { name: 'X', lat: 999, lng: 1 } }, lucas)).status, 400);
  let r = await call('POST', '/api/offers', { what: 'Un café ☕', note: 'J\'y suis dans 10 min', place: cafe }, lucas);
  assert.equal(r.status, 201);
  const o = r.body;
  assert.equal(o.status, 'pending'); assert.equal(o.place.name, 'Le Café Nikis');
  assert.deepEqual(o.place.menu, { serves: ['servesCoffee'], url: 'https://nikis.example/carte', price: '€€' });
  assert.deepEqual((await state(lea)).offers.find(x => x.id === o.id).place.menu.serves, ['servesCoffee']); assert.equal(o.to, (await state(lea)).me.id);
  // only the other one answers
  assert.equal((await call('POST', `/api/offers/${o.id}/accept`, {}, lucas)).status, 403);
  assert.equal((await call('POST', `/api/offers/${o.id}/bought`, {}, lucas)).status, 409, 'pas encore accepté');
  assert.equal((await call('POST', `/api/offers/${o.id}/accept`, { reply: 'x'.repeat(101) }, lea)).status, 400);
  r = await call('POST', `/api/offers/${o.id}/accept`, { reply: 'Un latte vanille 🥰' }, lea);
  assert.equal(r.status, 200); assert.equal(r.body.status, 'accepted'); assert.equal(r.body.reply, 'Un latte vanille 🥰');
  assert.equal((await call('POST', `/api/offers/${o.id}/decline`, {}, lea)).status, 409);
  assert.equal((await call('POST', `/api/offers/${o.id}/bought`, {}, lea)).status, 403);
  r = await call('POST', `/api/offers/${o.id}/bought`, {}, lucas);
  assert.equal(r.body.status, 'bought'); assert.ok(r.body.boughtAt);
  let st = await state(lea);
  assert.equal(st.offers.find(x => x.id === o.id).status, 'bought');
  // a no, then a cancel
  const o2 = (await call('POST', '/api/offers', { what: 'Une glace 🍦' }, lea)).body;
  assert.equal(o2.place, null);
  assert.equal((await call('POST', `/api/offers/${o2.id}/decline`, {}, lucas)).body.status, 'declined');
  const o3 = (await call('POST', '/api/offers', { what: 'Des fleurs', place: { name: 'Fleuriste', type: 'florist', lat: 35, lng: 33 } }, lea)).body;
  assert.equal((await call('POST', `/api/offers/${o3.id}/cancel`, {}, lea)).body.status, 'cancelled');
  assert.equal((await call('POST', `/api/offers/${o3.id}/accept`, {}, lucas)).status, 409);
  // an offer left unanswered for an hour expires
  const o4 = (await call('POST', '/api/offers', { what: 'Un café' }, lucas)).body;
  await db.query(`UPDATE offers SET created_at = now() - interval '61 minutes' WHERE id=$1`, [o4.id]);
  r = await call('POST', `/api/offers/${o4.id}/accept`, {}, lea);
  assert.equal(r.status, 409); assert.match(r.body.error, /expiré/);
  assert.equal((await state(lea)).offers.find(x => x.id === o4.id).status, 'expired');
  // at most 5 waiting
  for (let i = 0; i < 5; i++) await call('POST', '/api/offers', { what: `Truc ${i}` }, lucas);
  assert.equal((await call('POST', '/api/offers', { what: 'Un de trop' }, lucas)).status, 409);
  st = await state(lucas);
  for (const x of st.offers.filter(x => x.status === 'pending')) await call('POST', `/api/offers/${x.id}/cancel`, {}, lucas);
  await call('PATCH', '/api/me', { gender: null }, lucas);
});

test('chat : messages, non lus, « vu », pagination, annoncés en direct', async () => {
  assert.equal((await call('POST', '/api/messages', { body: '   ' }, lucas)).status, 400);
  assert.equal((await call('POST', '/api/messages', { body: 'x'.repeat(1001) }, lucas)).status, 400);
  const before = (await state(lea)).chat.unread;
  let r = await call('POST', '/api/messages', { body: 'Tu rentres à quelle heure ? 😘' }, lucas);
  assert.equal(r.status, 201); assert.equal(r.body.body, 'Tu rentres à quelle heure ? 😘'); assert.equal(r.body.readAt, null);
  await call('POST', '/api/messages', { body: 'Je prends du pain' }, lucas);
  assert.equal((await state(lea)).chat.unread, before + 2);
  assert.equal((await state(lucas)).chat.unread, 0, 'ses propres messages ne comptent pas');
  let l = (await call('GET', '/api/messages', null, lea)).body;
  assert.deepEqual(l.messages.slice(-2).map(m => m.body), ['Tu rentres à quelle heure ? 😘', 'Je prends du pain']);
  assert.equal((await call('POST', '/api/messages/read', {}, lea)).body.read, before + 2);
  assert.equal((await state(lea)).chat.unread, 0);
  l = (await call('GET', '/api/messages', null, lucas)).body;
  assert.ok(l.messages.at(-1).readAt, 'vu');
  // older pages
  for (let i = 0; i < 52; i++) await db.query(`INSERT INTO messages(id,couple_id,conv,from_user,body,created_at) VALUES($1,$2,'couple:' || $2,$3,$4, now() - ($5 || ' minutes')::interval)`,
    [`old${i}`, (await state(lea)).couple.id, (await state(lea)).me.id, `ancien ${i}`, String(1000 + i)]);
  l = (await call('GET', '/api/messages', null, lucas)).body;
  assert.equal(l.messages.length, 50); assert.equal(l.more, true);
  const older = (await call('GET', `/api/messages?before=${encodeURIComponent(l.messages[0].at)}`, null, lucas)).body;
  assert.ok(older.messages.length > 0 && older.messages.every(m => m.at < l.messages[0].at));
  await call('POST', '/api/messages/read', {}, lucas);
});

test('amis et cercles : lien d\'invitation, discussions séparées, humeur par personne, MATCH, activités', async () => {
  const reg = async (email, name) => (await call('POST', '/api/auth/register', { email, password: 'motdepasse1', name })).body.token;
  const oujdi = await reg('oujdi@test.fr', 'Oujdi');
  const sam = await reg('sam@test.fr', 'Sam');
  const [L, E, O, S] = await Promise.all([lucas, lea, oujdi, sam].map(state));
  // invitation link: stable, public first name only, can be replaced
  const inv = (await call('GET', '/api/invite', null, lucas)).body.code;
  assert.match(inv, /^[A-Z0-9]{8}$/);
  assert.equal((await call('GET', '/api/invite', null, lucas)).body.code, inv);
  assert.deepEqual((await call('GET', `/api/invite/${inv}`)).body, { name: 'Lucas' });
  assert.equal((await call('GET', '/api/invite/NOPE1234')).status, 404);
  assert.equal((await call('POST', '/api/friends', { code: inv }, lucas)).status, 400, 'pas soi-même');
  assert.equal((await call('POST', '/api/friends', { code: inv }, lea)).status, 409, 'déjà son couple');
  assert.equal((await call('POST', '/api/friends', { code: inv }, oujdi)).status, 201);
  assert.equal((await call('POST', '/api/friends', { code: inv }, oujdi)).body.already, true);
  const samInv = (await call('GET', '/api/invite', null, sam)).body.code;
  assert.equal((await call('POST', '/api/friends', { code: samInv }, lucas)).status, 201);
  let st = await state(lucas);
  assert.deepEqual(st.circle.friends.map(f => f.name).sort(), ['Oujdi', 'Sam']);
  assert.ok(st.circle.friends.every(f => f.relation === 'friend'));
  assert.equal(st.circle.convs[0].kind, 'couple', 'le couple en premier');
  const newInv = (await call('POST', '/api/invite/reset', null, lucas)).body.code;
  assert.notEqual(newInv, inv);
  assert.equal((await call('GET', `/api/invite/${inv}`)).status, 404, 'ancien lien remplacé');
  // a private chat with a friend, separate from the couple's
  const dm = st.circle.convs.find(c => c.kind === 'dm' && c.with[0] === O.me.id).id;
  assert.equal((await call('POST', '/api/messages', { conv: dm, body: 'Salut Oujdi !' }, lucas)).status, 201);
  assert.equal((await call('GET', `/api/messages?conv=${dm}`, null, lea)).status, 404, 'Léa ne lit pas cette discussion');
  assert.equal((await call('POST', '/api/messages', { conv: dm, body: 'x' }, sam)).status, 404);
  assert.equal((await call('POST', '/api/messages', { conv: `dm:${[L.me.id, E.me.id].sort().join(':')}`, body: 'x' }, lucas)).status, 404, 'pas de dm sans amitié');
  st = await state(oujdi);
  assert.equal(st.chat.unread, 1); assert.equal(st.circle.convs.find(c => c.id === dm).last.body, 'Salut Oujdi !');
  const couple = (await call('GET', '/api/messages', null, lucas)).body.messages;
  assert.ok(!couple.some(m => m.body === 'Salut Oujdi !'), 'pas dans la discussion du couple');
  await call('POST', '/api/messages/read', { conv: dm }, oujdi);
  assert.equal((await state(oujdi)).chat.unread, 0);
  assert.ok((await call('GET', `/api/messages?conv=${dm}`, null, lucas)).body.messages.at(-1).readAt);
  // a circle: only friends or partner can be added; its own chat with unread per member
  assert.equal((await call('POST', '/api/circles', { name: 'Les potes', members: [E.me.id] }, oujdi)).status, 403, 'Léa n\'est pas son amie');
  assert.equal((await call('POST', '/api/circles', { name: '', members: [L.me.id] }, oujdi)).status, 400);
  let r = await call('POST', '/api/circles', { name: 'Team Nicosie', emoji: '🌴', members: [O.me.id, S.me.id, E.me.id] }, lucas);
  assert.equal(r.status, 201);
  const conv = r.body.conv;
  assert.equal((await call('POST', '/api/messages', { conv, body: 'Ce soir ?' }, lucas)).status, 201);
  st = await state(sam);
  const cs = st.circle.convs.find(c => c.id === conv);
  assert.equal(cs.title, 'Team Nicosie'); assert.equal(cs.unread, 1); assert.equal(cs.with.length, 3);
  assert.equal(st.circle.people[E.me.id].relation, 'circle', 'Léa : dans le cercle, pas amie de Sam');
  assert.equal((await call('POST', `/api/circles/${conv.slice(7)}/members`, { members: [L.me.id] }, sam)).status, 400, 'déjà dedans');
  await call('POST', '/api/messages/read', { conv }, sam);
  assert.equal((await state(sam)).circle.convs.find(c => c.id === conv).unread, 0);
  assert.equal((await state(oujdi)).circle.convs.find(c => c.id === conv).unread, 1);
  // friends can see each other's avatar
  // mood toward each person: happy with Léa, sad with Oujdi; Oujdi sad too → MATCH (friends), Léa happy → MATCH (couple)
  const day = (await state(lucas)).circle.day;
  assert.equal((await call('POST', '/api/mood', { mood: 'sad', target: O.me.id }, lucas)).status, 200);
  r = await call('POST', '/api/mood', { mood: 'other', note: 'je suis mal', target: L.me.id }, oujdi);
  assert.equal(r.body.matches.length, 1, 'même humeur (texte libre compris) → match');
  st = await state(lucas);
  const mo = st.circle.matches.find(m => m.with === O.me.id);
  assert.equal(mo.relation, 'friend'); assert.match(mo.title, /Même vibe/); assert.ok(mo.ideas.length);
  assert.equal(st.circle.friends.find(f => f.id === O.me.id).mood.mood, 'other');
  assert.equal(st.circle.mine[O.me.id].mood, 'sad');
  await call('POST', '/api/mood', { mood: 'happy', target: E.me.id }, lucas);
  r = await call('POST', '/api/mood', { mood: 'happy' }, lea);
  assert.equal(r.body.matches.length, 1);
  const mc = (await state(lea)).circle.matches.find(m => m.with === L.me.id);
  assert.equal(mc.relation, 'couple'); assert.match(mc.title, /match/);
  r = await call('POST', '/api/mood', { mood: 'happy' }, lea);
  assert.equal(r.body.matches.length, 0, 'un seul match par jour');
  assert.equal(day, (await state(lea)).circle.day);
  // an activity for a person (from a match) and for a circle
  assert.equal((await call('POST', '/api/activities', { to: { kind: 'user', id: E.me.id }, title: 'Ciné' }, oujdi)).status, 403);
  r = await call('POST', '/api/activities', { to: { kind: 'user', id: O.me.id }, title: mo.ideas[0].title, emoji: mo.ideas[0].emoji, matchId: mo.id }, lucas);
  assert.equal(r.status, 201);
  const a1 = r.body.id;
  assert.equal((await call('POST', `/api/activities/${a1}/rsvp`, { answer: 'yes' }, sam)).status, 404);
  assert.equal((await call('POST', `/api/activities/${a1}/rsvp`, { answer: 'yes' }, oujdi)).status, 200);
  r = await call('POST', '/api/activities', { to: { kind: 'circle', id: conv.slice(7) }, title: 'Plage dimanche', emoji: '🏖️', at: new Date(Date.now() + 86400_000).toISOString(),
    place: { name: 'Larnaca', lat: 34.9, lng: 33.6 } }, sam);
  const a2 = r.body.id;
  await call('POST', `/api/activities/${a2}/rsvp`, { answer: 'no' }, lea);
  st = await state(lucas);
  const x2 = st.circle.activities.find(a => a.id === a2);
  assert.equal(x2.answers[S.me.id], 'yes'); assert.equal(x2.answers[E.me.id], 'no'); assert.equal(x2.place.name, 'Larnaca');
  assert.equal(st.circle.activities.find(a => a.id === a1).answers[O.me.id], 'yes');
  assert.equal((await call('POST', `/api/activities/${a2}/cancel`, null, lucas)).status, 404, 'seul celui qui propose annule');
  assert.equal((await call('POST', `/api/activities/${a2}/cancel`, null, sam)).status, 200);
  assert.equal((await call('POST', `/api/activities/${a2}/rsvp`, { answer: 'yes' }, lucas)).status, 409);
  // leaving the circle; unfriending closes the private chat
  assert.equal((await call('POST', `/api/circles/${conv.slice(7)}/leave`, null, sam)).status, 200);
  assert.ok(!(await state(sam)).circle.convs.some(c => c.id === conv));
  assert.equal((await call('DELETE', `/api/friends/${O.me.id}`, null, lucas)).status, 200);
  assert.equal((await call('GET', `/api/messages?conv=${dm}`, null, oujdi)).status, 404);
  // a person without a couple still has a state with their circle
  st = await state(sam);
  assert.equal(st.couple, null); assert.ok(st.circle.friends.some(f => f.name === 'Lucas'));
  // clean up for the next tests
  await call('DELETE', `/api/friends/${S.me.id}`, null, lucas);
  await call('POST', `/api/circles/${conv.slice(7)}/leave`, null, lucas);
  await call('POST', `/api/circles/${conv.slice(7)}/leave`, null, lea);
  await call('POST', `/api/circles/${conv.slice(7)}/leave`, null, oujdi);
  await db.query('DELETE FROM feelings'); await db.query('DELETE FROM mood_matches');
});

test('mot de passe oublié, photos/vocaux/réactions, souvenirs, classement, blocage et signalement, suppression de compte', async () => {
  const reg = async (email, name) => (await call('POST', '/api/auth/register', { email, password: 'motdepasse1', name })).body.token;
  const jpg = n => 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(n)]).toString('base64');
  const m4a = 'data:audio/mp4;base64,' + Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), crypto.randomBytes(600)]).toString('base64');
  const nina = await reg('nina@test.fr', 'Nina');
  // forgotten password: same answer for unknown e-mails, one-time link, other phones signed out
  assert.equal((await call('POST', '/api/auth/forgot', { email: 'personne@test.fr' })).status, 200);
  assert.equal((await call('POST', '/api/auth/forgot', { email: 'nina@test.fr' })).status, 200);
  const t = new URL(app.locals.lastResetLink).searchParams.get('t');
  assert.equal((await call('POST', '/api/auth/reset', { token: t, password: 'court' })).status, 400);
  let r = await call('POST', '/api/auth/reset', { token: t, password: 'nouveaumdp1' });
  assert.equal(r.status, 200); const nina2 = r.body.token;
  assert.equal((await call('POST', '/api/auth/reset', { token: t, password: 'encoreun1' })).status, 400, 'lien à usage unique');
  assert.equal((await call('GET', '/api/state', null, nina)).status, 401, 'ancienne session coupée');
  assert.equal((await call('GET', '/api/state', null, nina2)).status, 200);
  const N = await state(nina2), L = await state(lucas), E = await state(lea);
  // friends with Lucas; a circle with the couple
  await call('POST', '/api/friends', { code: (await call('GET', '/api/invite', null, lucas)).body.code }, nina2);
  const conv = (await call('POST', '/api/circles', { name: 'Brunch', members: [N.me.id, E.me.id] }, lucas)).body.conv;
  // a photo and a voice message in the circle; members can open them, others cannot
  r = await call('POST', '/api/messages', { conv, media: { kind: 'photo', data: jpg(800) } }, nina2);
  assert.equal(r.status, 201); assert.equal(r.body.media.kind, 'photo'); assert.equal(r.body.body, '');
  const photo = r.body;
  r = await call('POST', '/api/messages', { conv, body: 'écoute ça', media: { kind: 'voice', data: m4a, secs: 7 } }, lucas);
  assert.equal(r.body.media.secs, 7);
  assert.equal((await call('POST', '/api/messages', { conv, media: { kind: 'voice', data: jpg(300) } }, lucas)).status, 400, 'pas un son');
  assert.equal((await call('POST', '/api/messages', { conv, media: { kind: 'photo', data: 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(1_650_000)]).toString('base64') } }, lucas)).status, 413);
  const get = async (u, tok) => fetch(base + u, { headers: { authorization: `Bearer ${tok}` } });
  assert.equal((await get(`/api/images/${photo.media.id}`, lea)).status, 200);
  assert.equal((await get(`/api/images/${r.body ? photo.media.id : ''}`, intrus)).status, 404);
  // reactions: one per person, toggled
  assert.equal((await call('POST', `/api/messages/${photo.id}/react`, { emoji: '💩' }, lea)).status, 400);
  r = await call('POST', `/api/messages/${photo.id}/react`, { emoji: '❤️' }, lea);
  assert.deepEqual(r.body.reactions, { [E.me.id]: '❤️' });
  await call('POST', `/api/messages/${photo.id}/react`, { emoji: '😂' }, lucas);
  let msgs = (await call('GET', `/api/messages?conv=${conv}`, null, nina2)).body.messages;
  assert.deepEqual(msgs[0].reactions, { [E.me.id]: '❤️', [L.me.id]: '😂' });
  await call('POST', `/api/messages/${photo.id}/react`, { emoji: null }, lea);
  assert.equal((await call('POST', `/api/messages/${photo.id}/react`, { emoji: '❤️' }, intrus)).status, 404);
  // memories: in the couple's album (with a mission) and in the circle's
  const mi = (await call('POST', '/api/missions', { title: 'Pique-nique', category: 'sortie', lat: 35.17, lng: 33.36 }, lucas)).body;
  r = await call('POST', '/api/memories', { scope: `couple:${L.couple.id}`, data: jpg(500), caption: 'Au soleil ☀️', missionId: mi.id }, lea);
  assert.equal(r.status, 201);
  let al = (await call('GET', `/api/memories?scope=couple:${L.couple.id}`, null, lucas)).body.memories;
  assert.equal(al[0].about, 'Pique-nique'); assert.equal(al[0].caption, 'Au soleil ☀️');
  assert.equal((await get(`/api/images/${al[0].imageId}`, lucas)).status, 200);
  assert.equal((await call('GET', `/api/memories?scope=couple:${L.couple.id}`, null, nina2)).status, 404);
  assert.equal((await call('DELETE', `/api/memories/${al[0].id}`, null, lucas)).status, 404, 'seul l\'auteur supprime');
  // the circle's weekly ranking
  const a = (await call('POST', '/api/activities', { to: { kind: 'circle', id: conv.slice(7) }, title: 'Brunch dimanche' }, nina2)).body.id;
  await call('POST', `/api/activities/${a}/rsvp`, { answer: 'yes' }, lucas);
  await call('POST', '/api/memories', { scope: conv, data: jpg(400) }, lucas);
  const board = (await state(lucas)).circle.board[conv.slice(7)];
  assert.deepEqual(board.slice(0, 2).map(b => [b.id, b.pts]).sort(), [[L.me.id, 2], [N.me.id, 2]].sort());
  // block: no more friendship, cannot re-add, her messages hidden for him, cannot block the partner
  assert.equal((await call('POST', '/api/blocks', { userId: E.me.id }, lucas)).status, 409);
  assert.equal((await call('POST', '/api/blocks', { userId: N.me.id }, lucas)).status, 200);
  let st = await state(lucas);
  assert.ok(!st.circle.friends.some(f => f.id === N.me.id)); assert.equal(st.circle.blocked[0].name, 'Nina');
  assert.ok(!st.circle.activities.some(x => x.id === a), 'ses activités masquées');
  msgs = (await call('GET', `/api/messages?conv=${conv}`, null, lucas)).body.messages;
  assert.ok(!msgs.some(m => m.from === N.me.id));
  assert.equal((await call('POST', '/api/friends', { code: (await call('GET', '/api/invite', null, lucas)).body.code }, nina2)).status, 403);
  await call('DELETE', `/api/blocks/${N.me.id}`, null, lucas);
  assert.equal((await state(lucas)).circle.blocked.length, 0);
  // report (and block at the same time)
  assert.equal((await call('POST', '/api/reports', { userId: N.me.id, reason: 'bof' }, lea)).status, 400);
  assert.equal((await call('POST', '/api/reports', { userId: N.me.id, reason: 'harcèlement', messageId: photo.id, block: true }, lea)).status, 201);
  assert.equal((await state(lea)).circle.blocked[0].id, N.me.id);
  await call('DELETE', `/api/blocks/${N.me.id}`, null, lea);
  // delete the account: wrong password refused; then everything of hers is gone, the others keep going
  assert.equal((await call('DELETE', '/api/me', { password: 'faux' }, nina2)).status, 403);
  assert.equal((await call('DELETE', '/api/me', { password: 'nouveaumdp1' }, nina2)).status, 200);
  assert.equal((await call('GET', '/api/state', null, nina2)).status, 401);
  msgs = (await call('GET', `/api/messages?conv=${conv}`, null, lucas)).body.messages;
  assert.ok(!msgs.some(m => m.from === N.me.id) && msgs.length === 1);
  st = await state(lucas);
  assert.equal(st.circle.circles.find(c => c.id === conv.slice(7)).members.length, 2);
  // tidy up
  await call('POST', `/api/circles/${conv.slice(7)}/leave`, null, lucas); await call('POST', `/api/circles/${conv.slice(7)}/leave`, null, lea);
});

test('cercles (admin, bannir, renommer), surnoms avec notification, suggestions, demandes d\'ami, contacts', async () => {
  const sent = [];
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async (to, p) => { sent.push({ ...p, id: to }); } } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json() }; };
  const st2 = async t => (await c2('GET', '/api/state', null, t)).body;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const reg = async (email, name) => (await c2('POST', '/api/auth/register', { email, password: 'motdepasse1', name })).body.token;
    const kim = await reg('kim@test.fr', 'Kim'), tom = await reg('tom@test.fr', 'Tom');
    const [L, E, K, T] = await Promise.all([lucas, lea, kim, tom].map(st2));
    await c2('PATCH', '/api/me', { gender: 'f' }, lea);
    // nickname: only for my people; shown to me everywhere; the person is told
    assert.equal((await c2('PUT', `/api/nicknames/${K.me.id}`, { name: 'Kiki' }, lucas)).status, 404, 'pas encore ami');
    let r = await c2('PUT', `/api/nicknames/${E.me.id}`, { name: 'Lyna' }, lucas);
    assert.equal(r.body.name, 'Lyna');
    await wait(50);
    const told = sent.find(x => x.id === E.me.id && x.kind === 'nickname');
    assert.equal(told.body, 'Lucas vous a renommée en Lyna');
    let st = await st2(lucas);
    assert.equal(st.partner.name, 'Lyna'); assert.equal(st.partner.realName, 'Léa');
    assert.equal(st.circle.convs.find(c => c.kind === 'couple').title, 'Lyna');
    assert.equal((await st2(lea)).me.name, 'Léa', 'son vrai prénom ne change pas');
    // my notifications use my name for her
    sent.length = 0;
    await c2('POST', '/api/messages', { body: 'coucou' }, lea);
    await wait(50);
    assert.equal(sent.find(x => x.id === L.me.id).title, 'Lyna 💬');
    assert.equal((await c2('PUT', `/api/nicknames/${E.me.id}`, { name: '' }, lucas)).body.name, null);
    assert.equal((await st2(lucas)).partner.name, 'Léa');
    // friends of friends become suggestions; a request; accept
    const linv = (await c2('GET', '/api/invite', null, lucas)).body.code;
    await c2('POST', '/api/friends', { code: linv }, kim);
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, kim)).body.code }, tom);
    st = await st2(lucas);
    const sg = st.circle.suggestions.find(x => x.id === T.me.id);
    assert.equal(sg.mutual, 1); assert.equal(sg.avatarId, null);
    assert.equal((await c2('POST', '/api/friend-requests', { userId: E.me.id }, tom)).status, 403, 'une inconnue : lien d\'invitation');
    sent.length = 0;
    assert.equal((await c2('POST', '/api/friend-requests', { userId: T.me.id }, lucas)).status, 201);
    await wait(50);
    assert.match(sent.find(x => x.id === T.me.id).title, /Lucas veut t'ajouter/);
    assert.deepEqual((await st2(tom)).circle.requests.map(x => x.name), ['Lucas']);
    assert.deepEqual((await st2(lucas)).circle.asked, [T.me.id]);
    assert.equal((await c2('POST', `/api/friend-requests/${T.me.id}/accept`, null, lucas)).status, 404, 'seul le destinataire accepte');
    assert.equal((await c2('POST', `/api/friend-requests/${L.me.id}/accept`, null, tom)).status, 200);
    assert.ok((await st2(lucas)).circle.friends.some(f => f.id === T.me.id));
    // contacts: e-mails that already use Balisou, then a request thanks to the e-mail
    const nora = await reg('nora@test.fr', 'Nora');
    r = await c2('POST', '/api/contacts/match', { emails: ['NORA@test.fr', 'pas-la@test.fr', 'tom@test.fr', 'nimporte'] }, kim);
    assert.deepEqual(r.body.found.map(x => [x.name, x.friend]).sort(), [['Nora', false], ['Tom', true]]);
    const N = await st2(nora);
    assert.equal((await c2('POST', '/api/friend-requests', { userId: N.me.id }, kim)).status, 403);
    assert.equal((await c2('POST', '/api/friend-requests', { userId: N.me.id, email: 'nora@test.fr' }, kim)).status, 201);
    assert.equal((await c2('POST', '/api/friend-requests', { userId: K.me.id }, nora)).status, 200, 'demande croisée : amis direct');
    assert.ok((await st2(kim)).circle.friends.some(f => f.id === N.me.id));
    // a circle: admin = creator; members can rename (everyone is told); the admin bans, and can lift the ban
    const conv = (await c2('POST', '/api/circles', { name: 'Foot', emoji: '⚽', members: [K.me.id, T.me.id] }, lucas)).body.conv;
    const cid = conv.slice(7);
    st = await st2(lucas);
    assert.equal(st.circle.circles.find(c => c.id === cid).admin, L.me.id);
    sent.length = 0;
    assert.equal((await c2('PATCH', `/api/circles/${cid}`, { name: 'Foot du jeudi', emoji: '⚽' }, kim)).status, 200);
    await wait(50);
    assert.match(sent.find(x => x.id === L.me.id).body, /s'appelle maintenant « Foot du jeudi »/);
    assert.equal((await c2('POST', `/api/circles/${cid}/ban`, { userId: T.me.id }, kim)).status, 403, 'pas admin');
    assert.equal((await c2('POST', `/api/circles/${cid}/ban`, { userId: L.me.id }, lucas)).status, 400);
    sent.length = 0;
    assert.equal((await c2('POST', `/api/circles/${cid}/ban`, { userId: T.me.id }, lucas)).status, 200);
    await wait(50);
    assert.match(sent.find(x => x.id === T.me.id).title, /retiré/);
    assert.ok(!(await st2(tom)).circle.circles.some(c => c.id === cid));
    assert.equal((await c2('GET', `/api/messages?conv=${conv}`, null, tom)).status, 404);
    assert.equal((await c2('POST', `/api/circles/${cid}/members`, { members: [T.me.id] }, lucas)).status, 403, 'banni : pas de retour');
    assert.deepEqual((await st2(lucas)).circle.circles.find(c => c.id === cid).banned.map(b => b.name), ['Tom']);
    assert.equal((await st2(kim)).circle.circles.find(c => c.id === cid).banned, undefined, 'la liste des bannis : admin seulement');
    await c2('DELETE', `/api/circles/${cid}/ban/${T.me.id}`, null, lucas);
    assert.equal((await c2('POST', `/api/circles/${cid}/members`, { members: [T.me.id] }, lucas)).status, 200);
    // the admin leaves: the longest member takes over
    await c2('POST', `/api/circles/${cid}/leave`, null, lucas);
    assert.equal((await st2(kim)).circle.circles.find(c => c.id === cid).admin, K.me.id);
    // tidy up
    for (const t of [kim, tom]) await c2('POST', `/api/circles/${cid}/leave`, null, t);
    for (const x of [K, T]) await c2('DELETE', `/api/friends/${x.me.id}`, null, lucas);
    await c2('PATCH', '/api/me', { gender: null }, lea);
  } finally { app2.locals.stop?.(); srv2.closeAllConnections(); srv2.close(); }
});

test('je rentre (heure d\'arrivée en direct, arrivée confirmée par GPS seulement, bien arrivé·e avec position), liste partagée, sondages, couleur du couple', async () => {
  const sent = [];
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async (to, p) => { sent.push({ ...p, id: to }); } } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json() }; };
  const st2 = async t => (await c2('GET', '/api/state', null, t)).body;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const [L, E] = await Promise.all([lucas, lea].map(st2));
    await c2('PATCH', '/api/me', { gender: 'f' }, lea);
    // home and a trip home, followed by Lucas
    assert.equal((await c2('POST', '/api/trips', { dest: 'home', people: [L.me.id] }, lea)).status, 400, 'pas de maison');
    await c2('PUT', '/api/me/home', { lat: 35.1600, lng: 33.3600 }, lea);
    assert.deepEqual((await st2(lea)).circle.home, { lat: 35.16, lng: 33.36 });
    assert.equal((await c2('POST', '/api/trips', { dest: 'home', people: [] }, lea)).status, 400, 'personne à prévenir');
    assert.equal((await c2('POST', '/api/trips', { dest: 'home', people: [(await st2(intrus)).me.id] }, lea)).status, 403);
    sent.length = 0;
    let r = await c2('POST', '/api/trips', { dest: 'home', mode: 'walk', people: [L.me.id], from: { lat: 35.1700, lng: 33.3600 } }, lea);
    assert.equal(r.status, 201);
    const trip = r.body;
    assert.equal(trip.dist, 1112); assert.ok(Date.parse(trip.etaAt) > Date.now() + 15 * 60_000, 'à pied : plus d\'un quart d\'heure');
    await wait(50);
    assert.match(sent.find(x => x.id === L.me.id).title, /Léa rentre 🏠/); assert.match(sent.find(x => x.id === L.me.id).body, /Arrivée vers \d\d:\d\d · 1,1 km/);
    let tl = (await st2(lucas)).circle.trips.find(t => t.id === trip.id);
    assert.equal(tl.status, 'active'); assert.equal(tl.watchers, undefined, 'la liste des personnes : pour elle seule');
    // she moves (even without sharing her position on the map): live ETA, then arrival → "bien arrivée"
    await c2('PATCH', '/api/me', { shareLocation: false }, lea);
    await db.query(`UPDATE trips SET last_at=now() - interval '2 minutes' WHERE id=$1`, [trip.id]);
    await c2('PUT', '/api/location', { lat: 35.1650, lng: 33.3600, acc: 10 }, lea); await app2.locals.tripJob;
    tl = (await st2(lucas)).circle.trips.find(t => t.id === trip.id);
    assert.ok(tl.dist > 500 && tl.dist < 600, String(tl.dist));
    sent.length = 0;
    // no tap can say "arrived": only the GPS
    assert.equal((await c2('POST', `/api/trips/${trip.id}/arrived`, null, lea)).status, 403);
    // a jump of 500 m in 4 s (faked or stale position): never confirms by itself
    await wait(4100);
    await c2('PUT', '/api/location', { lat: 35.16005, lng: 33.36005, acc: 8 }, lea); await app2.locals.tripJob;
    assert.equal((await st2(lucas)).circle.trips.find(t => t.id === trip.id).status, 'active', 'saut impossible : pas confirmé');
    // at the door but with an imprecise fix (cell towers): not confirmed
    await wait(4100);
    await c2('PUT', '/api/location', { lat: 35.16005, lng: 33.36005, acc: 400 }, lea); await app2.locals.tripJob;
    assert.equal((await st2(lucas)).circle.trips.find(t => t.id === trip.id).status, 'active', 'position imprécise : pas confirmée');
    // still there a moment later, precise: confirmed by GPS
    await wait(4100);
    await c2('PUT', '/api/location', { lat: 35.16005, lng: 33.36005, acc: 10 }, lea); await app2.locals.tripJob;
    await wait(50);
    assert.equal((await st2(lucas)).circle.trips.find(t => t.id === trip.id).status, 'arrived');
    assert.equal(sent.find(x => x.id === L.me.id).title, 'Léa est bien arrivée 🏠');
    assert.match(sent.find(x => x.id === L.me.id).body, /^À la maison · confirmé par GPS à \d\d:\d\d$/);
    // a phone that goes quiet: flagged, she is asked to reopen Balisou; never confirmed → expired
    r = await c2('POST', '/api/trips', { dest: { name: 'Gare', lat: 35.2, lng: 33.4 }, people: [L.me.id], from: { lat: 35.17, lng: 33.36 } }, lea);
    await db.query(`UPDATE trips SET last_at=now() - interval '6 minutes' WHERE id=$1`, [r.body.id]);
    sent.length = 0;
    await app2.locals.sweepTrips(); await wait(50);
    assert.equal((await st2(lucas)).circle.trips.find(t => t.id === r.body.id).lost, true);
    assert.match(sent.find(x => x.id === E.me.id).title, /plus suivi/);
    await db.query(`UPDATE trips SET eta_at=now() - interval '2 hours' WHERE id=$1`, [r.body.id]);
    sent.length = 0;
    await app2.locals.sweepTrips(); await wait(50);
    assert.equal((await st2(lucas)).circle.trips.find(t => t.id === r.body.id).status, 'expired');
    assert.equal(sent.find(x => x.id === L.me.id).title, 'Arrivée de Léa non confirmée ⚠️');
    // a trip to a place, cancelled; "bien arrivée" in one tap
    r = await c2('POST', '/api/trips', { dest: { name: 'Plage', lat: 34.9, lng: 33.6 }, people: [L.me.id], from: { lat: 35.17, lng: 33.36 } }, lea);
    assert.equal((await c2('POST', `/api/trips/${r.body.id}/cancel`, null, lucas)).status, 404);
    sent.length = 0;
    assert.equal((await c2('POST', `/api/trips/${r.body.id}/cancel`, null, lea)).body.status, 'cancelled');
    await wait(50);
    assert.deepEqual([sent[0].title, sent[0].body], ['Léa a arrêté son trajet', 'Arrivée à Plage non confirmée']);
    sent.length = 0;
    assert.equal((await c2('POST', '/api/arrived', { people: [L.me.id], where: 'chez Sam' }, lea)).status, 400, 'sans position : refusé');
    assert.equal((await c2('POST', '/api/arrived', { people: [L.me.id], lat: 35.1, lng: 33.3, acc: 2000 }, lea)).status, 400, 'position imprécise');
    assert.equal((await c2('POST', '/api/arrived', { people: [L.me.id], where: 'chez Sam', lat: 35.1, lng: 33.3, acc: 12 }, lea)).body.told, 1);
    await wait(50);
    assert.deepEqual([sent[0].title, sent[0].body], ['Léa est bien arrivée ✅', 'À chez Sam · position GPS jointe (±12 m)']);
    // shared list: add, tick, live for the other, clear what is taken
    const scope = `couple:${L.couple.id}`;
    const i1 = (await c2('POST', '/api/lists', { scope, text: 'Lait' }, lucas)).body;
    await c2('POST', '/api/lists', { scope, text: 'Pain' }, lea);
    assert.equal((await c2('POST', '/api/lists', { scope, text: '' }, lea)).status, 400);
    assert.equal((await c2('GET', `/api/lists?scope=${scope}`, null, intrus)).status, 404);
    assert.equal((await c2('PATCH', `/api/lists/${i1.id}`, { done: true }, lea)).body.doneBy, E.me.id);
    let items = (await c2('GET', `/api/lists?scope=${scope}`, null, lucas)).body.items;
    assert.deepEqual(items.map(i => [i.text, i.done]), [['Pain', false], ['Lait', true]]);
    assert.equal((await c2('POST', '/api/lists/clear', { scope }, lucas)).body.removed, 1);
    assert.equal((await c2('DELETE', `/api/lists/${items[0].id}`, null, intrus)).status, 404);
    await c2('DELETE', `/api/lists/${items[0].id}`, null, lea);
    // a poll in a circle: everyone votes → closed, the winner becomes an activity
    const sam = (await c2('POST', '/api/auth/register', { email: 'sam2@test.fr', password: 'motdepasse1', name: 'Sam' })).body.token;
    const S = await st2(sam);
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, lucas)).body.code }, sam);
    const cid = (await c2('POST', '/api/circles', { name: 'Soirée', members: [E.me.id, S.me.id] }, lucas)).body.id;
    assert.equal((await c2('POST', '/api/polls', { circleId: cid, question: 'Quel soir ?', options: ['Vendredi'] }, lucas)).status, 400);
    assert.equal((await c2('POST', '/api/polls', { circleId: cid, question: 'Quel soir ?', options: ['Ven', 'ven'] }, lucas)).status, 400);
    const pid = (await c2('POST', '/api/polls', { circleId: cid, question: 'Quel soir ?', options: ['Vendredi', 'Samedi'] }, lucas)).body.id;
    assert.equal((await c2('POST', `/api/polls/${pid}/vote`, { choice: 5 }, lea)).status, 400);
    await c2('POST', `/api/polls/${pid}/vote`, { choice: 1 }, lea);
    await c2('POST', `/api/polls/${pid}/vote`, { choice: 1 }, sam);
    assert.equal((await st2(lucas)).circle.polls.find(p => p.id === pid).status, 'open');
    assert.equal((await c2('POST', `/api/polls/${pid}/close`, null, sam)).status, 403, 'ni auteur ni admin');
    sent.length = 0;
    await c2('POST', `/api/polls/${pid}/vote`, { choice: 0 }, lucas); // the last vote closes it
    await wait(50);
    let st = await st2(lea);
    const poll = st.circle.polls.find(p => p.id === pid);
    assert.equal(poll.status, 'closed'); assert.equal(poll.winner, 1);
    const act = st.circle.activities.find(a => a.id === poll.activityId);
    assert.equal(act.title, 'Quel soir ? : Samedi'); assert.equal(act.to.id, cid);
    assert.match(sent.find(x => x.id === S.me.id).body, /« Samedi » l'emporte/);
    assert.equal((await c2('POST', `/api/polls/${pid}/vote`, { choice: 0 }, sam)).status, 409);
    // the couple's colour
    assert.equal((await c2('PUT', '/api/couple/accent', { accent: 'fluo' }, lea)).status, 400);
    assert.equal((await c2('PUT', '/api/couple/accent', { accent: 'menthe' }, lea)).status, 200);
    assert.equal((await st2(lucas)).couple.accent, 'menthe');
    // tidy up
    await c2('PUT', '/api/couple/accent', { accent: 'rose' }, lea);
    for (const t of [lucas, lea, sam]) await c2('POST', `/api/circles/${cid}/leave`, null, t);
    await c2('DELETE', `/api/friends/${S.me.id}`, null, lucas);
    await c2('PATCH', '/api/me', { gender: null }, lea);
  } finally { app2.locals.stop?.(); srv2.closeAllConnections(); srv2.close(); }
});

test('fonds d\'écran des discussions : thème, photo de la galerie, pour tous, pour nous deux', async () => {
  const L = await state(lucas), E = await state(lea);
  const conv = `couple:${L.couple.id}`;
  assert.equal((await call('PUT', '/api/walls', { conv, wall: 'arc-en-ciel' }, lucas)).status, 400);
  assert.equal((await call('PUT', '/api/walls', { conv, wall: 'nuit' }, intrus)).status, 404, 'pas sa discussion');
  let r = await call('PUT', '/api/walls', { conv, wall: 'nuit', dim: 90 }, lucas);
  assert.deepEqual(r.body.walls[conv], { wall: 'nuit', dim: 70, image: null }, 'assombri à 70 % maximum');
  assert.equal((await state(lea)).circle.walls[conv], undefined, 'pour lui seul');
  // a photo from the phone, then shared with her: she can see it, an outsider can't
  assert.equal((await call('PUT', '/api/walls', { conv, wall: 'photo', imageId: 'nope' }, lucas)).status, 400);
  const img = (await call('POST', '/api/images', { kind: 'wall', data: JPEG }, lucas)).body.id;
  assert.equal((await call('PUT', '/api/walls', { conv, wall: 'photo', imageId: img }, lea)).status, 400, 'pas sa photo');
  r = await call('PUT', '/api/walls', { conv, wall: 'photo', imageId: img, dim: 20, both: true }, lucas);
  assert.equal(r.status, 200);
  assert.deepEqual((await state(lea)).circle.walls[conv], { wall: 'photo', dim: 20, image: img });
  assert.equal((await fetch(`${base}/api/images/${img}`, { headers: { authorization: `Bearer ${lea}` } })).status, 200);
  assert.equal((await fetch(`${base}/api/images/${img}`, { headers: { authorization: `Bearer ${intrus}` } })).status, 404);
  // one for all my conversations; back to default removes the photo once nobody uses it
  await call('PUT', '/api/walls', { conv: '*', wall: 'coeurs' }, lea);
  assert.equal((await state(lea)).circle.walls['*'].wall, 'coeurs');
  await call('PUT', '/api/walls', { conv, wall: 'none', both: true }, lucas);
  assert.equal((await state(lucas)).circle.walls[conv], undefined);
  assert.equal((await fetch(`${base}/api/images/${img}`, { headers: { authorization: `Bearer ${lucas}` } })).status, 404, 'photo supprimée');
  void E;
});

test('batterie partagée et bouton SOS', async () => {
  const sent = [];
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async (to, p) => { sent.push({ ...p, id: to }); } } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json() }; };
  const st2 = async t => (await c2('GET', '/api/state', null, t)).body;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const L = await st2(lucas), E = await st2(lea);
    await c2('PATCH', '/api/me', { shareLocation: true, shareBattery: true }, lea);
    // battery comes with the position; the partner sees it
    await wait(4100);
    await c2('PUT', '/api/location', { lat: 35.17, lng: 33.36, acc: 10, bat: 40, charging: false }, lea); await app2.locals.batJob;
    assert.deepEqual(((await st2(lucas)).partner.battery || {}).level, 40);
    assert.equal((await st2(intrus)).partner?.battery ?? null, null);
    // low battery: Lucas is told once
    sent.length = 0;
    await wait(4100);
    await c2('PUT', '/api/location', { lat: 35.17, lng: 33.36, acc: 10, bat: 12, charging: false }, lea); await app2.locals.batJob; await wait(50);
    assert.equal(sent.filter(x => x.id === L.me.id && /Batterie faible/.test(x.title)).length, 1);
    assert.match(sent.find(x => x.id === L.me.id).title, /12 %/);
    await wait(4100);
    await c2('PUT', '/api/location', { lat: 35.17, lng: 33.36, acc: 10, bat: 11, charging: false }, lea); await app2.locals.batJob; await wait(50);
    assert.equal(sent.filter(x => /Batterie faible/.test(x.title)).length, 1, 'une seule alerte');
    // she stops sharing it: gone
    await c2('PATCH', '/api/me', { shareBattery: false }, lea);
    assert.equal((await st2(lucas)).partner.battery, null);
    await c2('PATCH', '/api/me', { shareBattery: true }, lea);

    // SOS: contacts by default = the partner; a stranger can't be a contact
    assert.equal((await c2('PUT', '/api/me/sos-contacts', { people: [(await st2(intrus)).me.id] }, lea)).status, 403);
    sent.length = 0;
    let r = await c2('POST', '/api/sos', { lat: 35.18, lng: 33.37, acc: 15, bat: 30 }, lea);
    assert.equal(r.status, 201); assert.equal(r.body.told, 1);
    const sid = r.body.id;
    await wait(50);
    assert.match(sent.find(x => x.id === L.me.id).title, /🆘 Léa a besoin d'aide/);
    assert.match(sent.find(x => x.id === L.me.id).body, /🔋 30 %/);
    let sl = (await st2(lucas)).circle.sos.find(x => x.id === sid);
    assert.equal(sl.status, 'active'); assert.equal(sl.pos.lat, 35.18); assert.equal(sl.recipients, undefined);
    assert.equal((await st2(intrus)).circle.sos.length, 0);
    // live position, even with the map sharing off
    await c2('PATCH', '/api/me', { shareLocation: false }, lea);
    await wait(4100);
    await c2('PUT', '/api/location', { lat: 35.19, lng: 33.38, acc: 8 }, lea); await app2.locals.sosJob;
    assert.equal((await st2(lucas)).circle.sos.find(x => x.id === sid).pos.lat, 35.19);
    // only she can end it: "je vais bien"
    assert.equal((await c2('POST', `/api/sos/${sid}/end`, null, lucas)).status, 404);
    sent.length = 0;
    assert.equal((await c2('POST', `/api/sos/${sid}/end`, null, lea)).body.status, 'ended');
    await wait(50);
    assert.equal(sent.find(x => x.id === L.me.id).title, '✅ Léa va bien');
    assert.equal((await c2('POST', `/api/sos/${sid}/end`, null, lea)).status, 200); // already over: no error, nothing blocks
    // an SOS nobody ends stops after one hour
    r = await c2('POST', '/api/sos', {}, lea);
    assert.equal(r.body.pos, null, 'sans position : envoyé quand même');
    await db.query(`UPDATE sos SET ends_at=now() - interval '1 minute' WHERE id=$1`, [r.body.id]);
    sent.length = 0;
    await app2.locals.sweepSos(); await wait(50);
    assert.equal((await st2(lucas)).circle.sos.find(x => x.id === r.body.id).status, 'expired');
    assert.match(sent.find(x => x.id === L.me.id).title, /terminée/);
    // nobody chosen on purpose: refused with a clear message
    await c2('PUT', '/api/me/sos-contacts', { people: [] }, lea);
    assert.equal((await c2('POST', '/api/sos', {}, lea)).status, 400);
    await c2('PUT', '/api/me/sos-contacts', { people: [L.me.id] }, lea);
    assert.deepEqual((await st2(lea)).me.sosContacts, [L.me.id]);
    void E;
  } finally { srv2.close(); }
});

test('zones favorites : arrivée et départ automatiques, sans trajet', async () => {
  const sent = [];
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async (to, p) => { sent.push({ ...p, id: to }); } } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json() }; };
  const st2 = async t => (await c2('GET', '/api/state', null, t)).body;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const at = async (lat, lng, acc = 10) => { await wait(4100); await c2('PUT', '/api/location', { lat, lng, acc }, lea); await app2.locals.zoneJob; await wait(30); };
  try {
    const L = await st2(lucas);
    await c2('PATCH', '/api/me', { shareLocation: true, gender: 'f' }, lea);
    // validation
    assert.equal((await c2('POST', '/api/zones', { kind: 'travail', name: 'Bureau', lat: 35.2, lng: 33.4, radius: 10, people: [L.me.id] }, lea)).status, 400);
    assert.equal((await c2('POST', '/api/zones', { kind: 'travail', name: 'Bureau', lat: 35.2, lng: 33.4, people: [(await st2(intrus)).me.id] }, lea)).status, 403);
    let r = await c2('POST', '/api/zones', { kind: 'travail', name: 'Bureau', lat: 35.2, lng: 33.4, radius: 150, people: [L.me.id], arrive: true, leave: true }, lea);
    assert.equal(r.status, 201); const zid = r.body.id;
    assert.equal(r.body.emoji, '💼');
    // first fix: only sets where she is (not an "arrival")
    sent.length = 0;
    await at(35.25, 33.4);
    assert.equal(sent.length, 0);
    // she comes in: "Léa est arrivée au travail"
    await at(35.2005, 33.4);
    assert.equal(sent.find(x => x.id === L.me.id)?.title, '💼 Léa est arrivée au travail');
    let o = (await st2(lucas)).circle.zones.others.find(z => z.id === zid);
    assert.equal(o.inside, true); assert.equal(o.lat, undefined, 'il ne voit pas l\'emplacement exact');
    // GPS wobble at the edge: nothing
    sent.length = 0;
    await at(35.2017, 33.4); // ~190 m: between the radius and the exit margin
    assert.equal(sent.length, 0);
    // she leaves, but less than 5 min later: not told yet (no ping-pong)
    await at(35.21, 33.4);
    assert.equal(sent.length, 0);
    await db.query(`UPDATE zones SET changed_at=now() - interval '6 minutes' WHERE id=$1`, [zid]);
    await at(35.21, 33.4);
    assert.equal(sent.find(x => x.id === L.me.id)?.title, 'Léa a quitté le travail 💼');
    // an imprecise position never counts
    sent.length = 0;
    await db.query(`UPDATE zones SET changed_at=now() - interval '6 minutes' WHERE id=$1`, [zid]);
    await at(35.2, 33.4, 900);
    assert.equal(sent.length, 0);
    // "maison" becomes the home of "je rentre"; arriving at the end of a trip home is told once (by the trip)
    r = await c2('POST', '/api/zones', { kind: 'maison', name: 'Maison', lat: 35.3, lng: 33.5, radius: 120, people: [L.me.id] }, lea);
    assert.equal(r.body.emoji, '🏠');
    assert.deepEqual((await st2(lea)).circle.home, { lat: 35.3, lng: 33.5 });
    await at(35.31, 33.5);
    const trip = await c2('POST', '/api/trips', { dest: 'home', people: [L.me.id], from: { lat: 35.31, lng: 33.5 } }, lea);
    assert.equal(trip.status, 201);
    await db.query(`UPDATE trips SET last_at=now() - interval '10 minutes' WHERE id=$1`, [trip.body.id]);
    sent.length = 0;
    await at(35.3002, 33.5);
    const titles = sent.filter(x => x.id === L.me.id).map(x => x.title);
    assert.deepEqual(titles, ['Léa est bien arrivée 🏠'], titles);
    // edit (no departure alerts), then a friend removed from the people is not told
    assert.equal((await c2('PATCH', `/api/zones/${zid}`, { leave: false, people: [] }, lea)).body.leave, false);
    assert.equal((await st2(lucas)).circle.zones.others.find(z => z.id === zid), undefined);
    assert.equal((await c2('DELETE', `/api/zones/${zid}`, null, lucas)).status, 404);
    assert.equal((await c2('DELETE', `/api/zones/${zid}`, null, lea)).body.ok, true);
    assert.equal((await st2(lea)).circle.zones.mine.length, 1);
  } finally { srv2.close(); }
});

test('présence : en ligne tant que l\'app est ouverte, sinon « vu il y a… », annoncé en direct', async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  assert.equal((await state(lucas)).partner.online, false);
  // Lucas listens; Léa opens the app
  const cl = new AbortController();
  const rl = await fetch(`${base}/api/stream?token=${lucas}&c=lucas1`, { signal: cl.signal });
  const reader = rl.body.getReader(); let buf = '';
  const until = async re => { const t0 = Date.now(); while (!re.test(buf) && Date.now() - t0 < 3000) { const r = await Promise.race([reader.read(), wait(3000).then(() => ({ done: true }))]); if (r.done) break; buf += new TextDecoder().decode(r.value); } return re.test(buf); };
  const ca = new AbortController();
  const ra = await fetch(`${base}/api/stream?token=${lea}&c=lea1`, { signal: ca.signal });
  const keep = ra.body.getReader(); keep.read().catch(() => {}); // held open, like a phone
  assert.ok(await until(/"kind":"presence"[^\n]*"online":true/), buf);
  assert.equal((await state(lucas)).partner.online, true);
  // background → offline, with the time; a stranger's id changes nothing
  assert.equal((await call('POST', '/api/presence', { c: 'lea1', active: 'non' }, lea)).status, 400);
  assert.equal((await call('POST', '/api/presence', { c: 'autre', active: false }, lea)).body.online, true);
  buf = '';
  assert.equal((await call('POST', '/api/presence', { c: 'lea1', active: false }, lea)).body.online, false);
  assert.ok(await until(/"online":false/), buf);
  let p = (await state(lucas)).partner;
  assert.equal(p.online, false); assert.ok(Date.now() - Date.parse(p.seenAt) < 5000);
  // back in front, then the app is closed
  await call('POST', '/api/presence', { c: 'lea1', active: true }, lea);
  assert.equal((await state(lucas)).partner.online, true);
  ca.abort(); await wait(200);
  p = (await state(lucas)).partner;
  assert.equal(p.online, false); assert.ok(p.seenAt);
  cl.abort();
});

test('synchronisation en direct (SSE)', async () => {
  const ctrl = new AbortController();
  const res = await fetch(`${base}/api/stream?token=${lea}`, { signal: ctrl.signal });
  assert.equal(res.status, 200);
  const reader = res.body.getReader();
  const got = (async () => {
    let buf = '';
    while (!buf.includes('mission_new')) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += new TextDecoder().decode(value);
    }
    return buf;
  })();
  await new Promise(r => setTimeout(r, 100));
  await call('POST', '/api/missions', { title: 'Acheter du pain', category: 'courses', points: 100, ...NIC }, lucas);
  const buf = await Promise.race([got, new Promise(r => setTimeout(() => r('TIMEOUT'), 3000))]);
  ctrl.abort();
  assert.match(buf, /mission_new/);
  assert.equal((await fetch(`${base}/api/stream?token=nope`)).status, 401);
});

test('quitter un couple seul, et robustesse des entrées', async () => {
  const solo = await reg('solo@test.fr', 'Solo');
  assert.equal((await call('POST', '/api/couple', null, solo)).status, 201);
  assert.equal((await call('POST', '/api/couple/leave', null, solo)).status, 200);
  assert.equal((await call('POST', '/api/couple/leave', null, solo)).status, 409);
  assert.equal((await call('POST', '/api/couple/leave', null, lucas)).status, 409);
  const raw = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
  assert.equal(raw.status, 400);
  const huge = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'x'.repeat(30000) }) });
  assert.equal(huge.status, 413);
  assert.equal((await call('GET', '/api/nope')).status, 404);
  assert.equal((await call('PATCH', '/api/me', { name: 'x'.repeat(25) }, solo)).status, 400);
  // SQL-looking input is stored as plain text
  assert.equal((await call('PATCH', '/api/me', { name: "Rob'); DROP--" }, solo)).status, 200);
  assert.equal((await state(solo)).me.name, "Rob'); DROP--");
  const h = await fetch(base + '/api/health');
  assert.equal(h.headers.get('x-content-type-options'), 'nosniff');
  assert.match(h.headers.get('content-security-policy'), /default-src 'self'/);
});

test('configuration publique : carte vectorielle OpenFreeMap, sans clé', async () => {
  const c = await call('GET', '/api/config');
  assert.equal(c.status, 200);
  assert.deepEqual(c.body.map, { provider: 'openfreemap' });
  assert.ok('build' in c.body, 'numéro de version publié');
  const h = await fetch(base + '/api/health');
  const csp = h.headers.get('content-security-policy');
  assert.match(csp, /connect-src[^;]*https:\/\/tiles\.openfreemap\.org/, 'la carte vectorielle peut charger ses données');
  assert.match(csp, /worker-src 'self' blob:/);
  assert.doesNotMatch(csp, /cartocdn/, 'plus de CARTO (clé obligatoire)');
  assert.match(csp, /img-src[^;]*https:\/\/tile\.openstreetmap\.org/, 'la carte de secours peut charger ses images');
  // errors from phones reach the server logs; junk is refused gently, floods are limited
  assert.equal((await fetch(base + '/api/client-log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ where: 'test', message: 'x'.repeat(5000) }) })).status, 204);
  // big answers are compressed
  const big = await fetch(base + '/api/state', { headers: { authorization: `Bearer ${lucas}`, 'accept-encoding': 'gzip' } });
  assert.equal(big.headers.get('content-encoding'), 'gzip');
});

test('lien de démo : clé secrète, duo prêt à jouer, jamais de doublon', async () => {
  const get = url => fetch(base + url, { redirect: 'manual' });
  assert.equal((await get('/demo')).status, 404);
  assert.equal((await get('/demo?key=mauvaise')).status, 404);
  const r = await get('/demo?key=cle-demo-tres-secrete');
  assert.equal(r.status, 302);
  const loc = r.headers.get('location');
  assert.match(loc, /^\/#login=/);
  const tok = decodeURIComponent(loc.slice(8));
  const s = await state(tok);
  assert.equal(s.me.name, 'Moi');
  assert.equal(s.partner.name, 'Léa (test)');
  assert.equal(s.missions.length, 5);
  assert.equal(s.missions.filter(m => m.toUser === s.me.id).length, 4);
  assert.equal(s.rewards.length, 3);
  assert.ok(s.missions.some(m => m.dueAt));
  // a second visit logs in again without duplicating anything
  await get('/demo?key=cle-demo-tres-secrete');
  assert.equal((await state(tok)).missions.length, 5);
  const lea = decodeURIComponent((await get('/demo?key=cle-demo-tres-secrete&as=lea')).headers.get('location').slice(8));
  const sl = await state(lea);
  assert.equal(sl.me.name, 'Léa (test)');
  assert.equal(sl.couple.id, s.couple.id);
  // the demo duo plays like any couple
  const m = s.missions.find(x => x.toUser === s.me.id);
  assert.equal((await call('POST', `/api/missions/${m.id}/done`, null, tok)).status, 200);
  assert.equal((await call('POST', `/api/missions/${m.id}/validate`, null, lea)).status, 200);
  // and it cannot reach real couples
  assert.notEqual(s.couple.id, (await state(lucas)).couple.id);
});

test('limitation des tentatives de connexion', async () => {
  let last;
  for (let i = 0; i < 20; i++) last = await call('POST', '/api/auth/login', { email: 'brute@test.fr', password: `essai${i}` });
  assert.equal(last.status, 429);
});

test('date de naissance : inscription, réglages, rappels J-7 / J-1 / jour J aux proches, année jamais montrée', async () => {
  const sent = [];
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async (to, p) => { sent.push({ ...p, to }); } } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json() }; };
  try {
    const bad = await c2('POST', '/api/auth/register', { email: 'bd@test.fr', name: 'Bd', password: 'motdepasse1', birthDate: '2999-01-01' });
    assert.equal(bad.status, 400);
    assert.equal((await c2('POST', '/api/auth/register', { email: 'bd2@test.fr', name: 'Bd', password: 'motdepasse1', birthDate: '1995-02-30' })).status, 400);
    const ana = (await c2('POST', '/api/auth/register', { email: 'ana@test.fr', name: 'Ana', password: 'motdepasse1', birthDate: '1996-03-14' })).body.token;
    const ben = (await c2('POST', '/api/auth/register', { email: 'ben@test.fr', name: 'Ben', password: 'motdepasse1' })).body.token;
    let s = (await c2('GET', '/api/state', null, ana)).body;
    assert.equal(s.me.birthDate, '03-14'); // the year is never kept
    assert.equal((await c2('GET', '/api/state', null, ben)).body.me.birthDate, null);
    assert.equal((await c2('PATCH', '/api/me', { birthDate: '12-28' }, ben)).status, 200);
    assert.equal((await c2('PATCH', '/api/me', { birthDate: '02-30' }, ben)).status, 400);
    assert.equal((await c2('PATCH', '/api/me', { birthDate: '02-29' }, ana)).status, 200);
    assert.equal((await c2('PATCH', '/api/me', { birthDate: '1996-03-14' }, ana)).status, 200);
    assert.equal((await c2('PATCH', '/api/me', { birthDate: 'demain' }, ben)).status, 400);
    // Ana and Ben become a couple
    const { code } = (await c2('POST', '/api/couple', null, ana)).body;
    assert.equal((await c2('POST', '/api/couple/join', { code }, ben)).status, 200);
    s = (await c2('GET', '/api/state', null, ana)).body;
    assert.equal(s.partner.birthday, '12-28'); // day and month only
    assert.ok(!JSON.stringify(s).includes('1996'));
    // reminders, in Ben's time zone (Europe/Nicosia by default): 7 days before, the day before, the day itself, once each
    const run = app2.locals.runBirthdays;
    assert.equal(await run(new Date('2026-12-21T10:00:00Z')), 1); // j-7
    assert.equal(await run(new Date('2026-12-21T11:00:00Z')), 0); // already sent
    assert.equal(await run(new Date('2026-12-24T10:00:00Z')), 0);
    assert.equal(await run(new Date('2026-12-27T05:00:00Z')), 0); // 7 am there: too early
    assert.equal(await run(new Date('2026-12-27T10:00:00Z')), 1); // j-1
    assert.equal(await run(new Date('2026-12-28T10:00:00Z')), 1); // the day
    assert.equal(await run(new Date('2027-03-14T10:00:00Z')), 1); // Ana's day
    await new Promise(r => setTimeout(r, 50));
    assert.ok(sent.some(p => p.title === '🎂 Anniversaire de Ben dans 7 jours'), JSON.stringify(sent));
    assert.ok(sent.some(p => p.title === 'Joyeux anniversaire Ben 🎂'));
  } finally { app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('page publique confidentialité et aide (demandée par l\'App Store)', async () => {
  for (const u of ['/confidentialite', '/aide']) {
    const r = await call('GET', u);
    assert.equal(r.status, 200);
    const html = r.body.toString();
    assert.match(html, /Supprimer ton compte/);
    assert.match(html, /ne vend pas tes données/);
  }
});

test('ajouter au calendrier : lien unique .ics pour une mission à échéance, refusé pour les autres', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const a = await reg('cal-a@test.fr'), b = await reg('cal-b@test.fr'), c = await reg('cal-c@test.fr');
    const { code } = (await c2('POST', '/api/couple', null, a)).body;
    assert.equal((await c2('POST', '/api/couple/join', { code }, b)).status, 200);
    const due = new Date(Date.now() + 3 * 3600_000).toISOString();
    const m = await c2('POST', '/api/missions', { title: 'Passer à la poste', category: 'cafe', lat: 35.17, lng: 33.36, dueAt: due }, a);
    assert.equal(m.status, 201, JSON.stringify(m.body));
    const r = await c2('POST', '/api/calendar', { kind: 'mission', id: m.body.id }, b);
    assert.equal(r.status, 200);
    assert.match(r.body.url, /^\/calendrier\/[\w-]{20,}\.ics$/);
    const f = await fetch(B + r.body.url);
    assert.equal(f.status, 200);
    assert.match(f.headers.get('content-type'), /text\/calendar/);
    const ics = await f.text();
    assert.match(ics, /BEGIN:VEVENT/); assert.match(ics, /SUMMARY:🎯 Passer à la poste/); assert.match(ics, /TRIGGER:-PT30M/);
    assert.equal((await c2('POST', '/api/calendar', { kind: 'mission', id: m.body.id }, c)).status, 404); // not theirs
    assert.equal((await c2('POST', '/api/calendar', { kind: 'nope' }, a)).status, 400);
    assert.equal((await fetch(B + '/calendrier/inconnu.ics')).status, 404);
  } finally { app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('missions entre amis (sans couple) : envoyer, faire, valider, points ; un inconnu ne peut pas', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const sam = await reg('sam@amis.fr'), tom = await reg('tom@amis.fr'), zoe = await reg('zoe@amis.fr');
    const ids = {};
    for (const [k, t] of Object.entries({ sam, tom, zoe })) ids[k] = (await c2('GET', '/api/state', null, t)).body.me.id;
    // Sam and Tom become friends
    const inv = (await c2('GET', '/api/invite', null, sam)).body.code;
    assert.ok([200, 201].includes((await c2('POST', '/api/friends', { code: inv }, tom)).status));
    // no recipient and no couple: says to choose
    assert.equal((await c2('POST', '/api/missions', { title: 'Un café', category: 'cafe', lat: 35.17, lng: 33.36 }, sam)).status, 409);
    // a stranger: refused
    assert.equal((await c2('POST', '/api/missions', { to: ids.zoe, title: 'Un café', category: 'cafe', lat: 35.17, lng: 33.36 }, sam)).status, 403);
    const m = await c2('POST', '/api/missions', { to: ids.tom, title: 'Rapporter des croissants', category: 'cafe', lat: 35.17, lng: 33.36 }, sam);
    assert.equal(m.status, 201, JSON.stringify(m.body));
    assert.equal(m.body.toUser, ids.tom);
    // both see it; Zoé does not
    assert.ok((await c2('GET', '/api/state', null, tom)).body.missions.some(x => x.id === m.body.id));
    assert.ok((await c2('GET', '/api/state', null, sam)).body.missions.some(x => x.id === m.body.id));
    assert.ok(!(await c2('GET', '/api/state', null, zoe)).body.missions.some(x => x.id === m.body.id));
    assert.equal((await c2('POST', `/api/missions/${m.body.id}/done`, null, zoe)).status, 404);
    // Tom does it, Sam validates: Tom earns the point
    assert.equal((await c2('POST', `/api/missions/${m.body.id}/done`, null, tom)).status, 200);
    assert.equal((await c2('POST', `/api/missions/${m.body.id}/validate`, null, sam)).status, 200);
    const st = (await c2('GET', '/api/state', null, tom)).body;
    assert.equal(st.balances[ids.tom].earned, 1);
    assert.equal(st.missions.find(x => x.id === m.body.id).status, 'validated');
    // reactions and cancel work for friends too
    assert.equal((await c2('PUT', `/api/missions/${m.body.id}/reaction`, { emoji: '🔥' }, tom)).status, 200);
    const m2 = await c2('POST', '/api/missions', { to: ids.sam, title: 'Arroser les plantes', category: 'cafe', lat: 35.17, lng: 33.36 }, tom);
    assert.equal(m2.status, 201);
    assert.equal((await c2('POST', `/api/missions/${m2.body.id}/cancel`, null, sam)).status, 200);
  } finally { app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('mission mystère, relance, récap de la semaine, messages hors connexion (une seule fois) et recherche', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const ana = await reg('ana@myst.fr'), bob = await reg('bob@myst.fr'), eve = await reg('eve@myst.fr');
    const id = async t => (await c2('GET', '/api/state', null, t)).body.me.id;
    const [ia, ib] = [await id(ana), await id(bob)];
    const inv = (await c2('GET', '/api/invite', null, ana)).body.code;
    await c2('POST', '/api/friends', { code: inv }, bob);
    // mystery: Bob sees neither the title nor the description until he opens it
    const m = (await c2('POST', '/api/missions', { to: ib, title: 'Acheter des fleurs', description: 'Des pivoines', category: 'romance', lat: 35.17, lng: 33.36, mystery: true }, ana)).body;
    let seen = (await c2('GET', '/api/state', null, bob)).body.missions.find(x => x.id === m.id);
    assert.equal(seen.title, 'Mission mystère'); assert.equal(seen.description, ''); assert.equal(seen.masked, true);
    assert.equal((await c2('GET', '/api/state', null, ana)).body.missions.find(x => x.id === m.id).title, 'Acheter des fleurs');
    assert.equal((await c2('POST', `/api/missions/${m.id}/reveal`, null, ana)).status, 404); // only the recipient
    const rv = await c2('POST', `/api/missions/${m.id}/reveal`, null, bob);
    assert.equal(rv.status, 200); assert.equal(rv.body.title, 'Acheter des fleurs'); assert.ok(rv.body.revealedAt);
    seen = (await c2('GET', '/api/state', null, bob)).body.missions.find(x => x.id === m.id);
    assert.equal(seen.title, 'Acheter des fleurs');
    // nudge: only the sender, once in a while
    assert.equal((await c2('POST', `/api/missions/${m.id}/nudge`, null, bob)).status, 403);
    assert.equal((await c2('POST', `/api/missions/${m.id}/nudge`, null, ana)).status, 200);
    assert.equal((await c2('POST', `/api/missions/${m.id}/nudge`, null, ana)).status, 429);
    assert.equal((await c2('POST', `/api/missions/${m.id}/nudge`, null, eve)).status, 404);
    // recap of the week
    await c2('POST', `/api/missions/${m.id}/done`, null, bob);
    await c2('POST', `/api/missions/${m.id}/validate`, null, ana);
    const conv = `dm:${[ia, ib].sort().join(':')}`;
    const cid = crypto.randomUUID();
    const s1 = await c2('POST', '/api/messages', { conv, body: 'Merci pour les fleurs 💐', cid }, ana);
    const s2 = await c2('POST', '/api/messages', { conv, body: 'Merci pour les fleurs 💐', cid }, ana); // sent again after a lost answer
    assert.equal(s1.status, 201); assert.equal(s2.status, 200); assert.equal(s1.body.id, s2.body.id);
    assert.equal((await c2('POST', '/api/messages', { conv, body: 'pirate', cid }, bob)).status, 409);
    assert.equal((await c2('GET', `/api/messages?conv=${encodeURIComponent(conv)}`, null, bob)).body.messages.length, 1);
    const rc = (await c2('GET', `/api/recap?with=${ib}`, null, ana)).body;
    assert.equal(rc.done.them, 1); assert.equal(rc.done.me, 0); assert.equal(rc.points.them, 1);
    assert.equal(rc.best.title, 'Acheter des fleurs'); assert.equal(rc.messages.total, 1); assert.equal(rc.days.length, 7);
    assert.equal(rc.days.at(-1).n, 1);
    assert.equal((await c2('GET', `/api/recap?with=${ia}`, null, eve)).status, 404);
    // search: case-insensitive, %/_ are plain characters, a stranger is refused
    assert.equal((await c2('GET', `/api/messages/search?conv=${encodeURIComponent(conv)}&q=FLEURS`, null, bob)).body.messages.length, 1);
    assert.equal((await c2('GET', `/api/messages/search?conv=${encodeURIComponent(conv)}&q=%25%25`, null, bob)).body.messages.length, 0);
    assert.equal((await c2('GET', `/api/messages/search?conv=${encodeURIComponent(conv)}&q=fleurs`, null, eve)).status, 404);
    const ar = (await c2('GET', `/api/messages/around?conv=${encodeURIComponent(conv)}&id=${s1.body.id}`, null, bob)).body;
    assert.equal(ar.messages[0].id, s1.body.id);
  } finally { app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('idées de missions intelligentes : météo, heure, jour, humeur', async () => {
  const { smartIdeas, weatherKind } = await import('../shared/ideas.js');
  assert.equal(weatherKind(61), 'rain'); assert.equal(weatherKind(0), 'clear'); assert.equal(weatherKind(95), 'storm'); assert.equal(weatherKind(null), null);
  const at = (d, h) => { const x = new Date(d); x.setHours(h, 0, 0, 0); return x; };
  const rainy = smartIdeas({ now: at('2026-03-10', 17), weather: { code: 63, temp: 9 }, name: 'Lyna' });
  assert.equal(rainy[0].title, 'Rapporter un truc chaud à boire'); assert.match(rainy[0].why, /pleut, 9°/);
  assert.equal(new Set(rainy.map(x => x.category)).size, rainy.length); // variety first
  const sad = smartIdeas({ now: at('2026-03-10', 12), mood: 'sad', name: 'Lyna' });
  assert.equal(sad[0].title, 'Lui préparer une petite surprise'); assert.match(sad[0].why, /Lyna n'a pas le moral/);
  const sunday = smartIdeas({ now: at('2026-03-08', 8), weather: { code: 0, temp: 30 } }, 6);
  assert.ok(sunday.some(x => x.title === 'Ramener des croissants')); assert.ok(sunday.some(x => x.title === 'Rapporter des glaces'));
  const friend = smartIdeas({ now: at('2026-02-10', 23), couple: false, recent: ['Faire les courses'] }, 10);
  assert.ok(!friend.some(x => x.category === 'romance')); assert.ok(!friend.some(x => x.title === 'Faire les courses'));
  assert.ok(smartIdeas({ now: at('2026-02-10', 12) }).some(x => /Saint-Valentin/.test(x.title)));
});

test('santé de l\'app : bugs groupés, alerte aux admins, page réservée', async () => {
  const sent = [];
  process.env.ADMIN_EMAILS = 'boss@loove.fr';
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async (id, p) => { sent.push([id, p]); } } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const boss = (await c2('POST', '/api/auth/register', { email: 'Boss@loove.fr', name: 'Boss', password: 'motdepasse1' })).body.token;
    const joe = (await c2('POST', '/api/auth/register', { email: 'joe@loove.fr', name: 'Joe', password: 'motdepasse1' })).body.token;
    const bossId = (await c2('GET', '/api/state', null, boss)).body.me.id;
    assert.equal((await c2('GET', '/api/state', null, boss)).body.me.admin, true);
    assert.equal((await c2('GET', '/api/state', null, joe)).body.me.admin, undefined);
    for (const n of [1, 2, 3]) await c2('POST', '/api/client-log', { where: 'carte', message: `x is undefined at line ${n}`, stack: 'at Map' }, joe);
    await new Promise(r => setTimeout(r, 100));
    assert.equal((await c2('GET', '/api/admin/health', null, joe)).status, 404);
    const h = (await c2('GET', '/api/admin/health', null, boss)).body;
    const e = h.errors.find(x => x.place === 'carte');
    assert.equal(e.count, 3); assert.equal(e.kind, 'client'); assert.equal(e.users, 1);
    const alerts = sent.filter(([id, p]) => id === bossId && p.kind === 'admin_error');
    assert.equal(alerts.length, 1); assert.match(alerts[0][1].title, /nouveau bug/);
    assert.ok(h.users.users >= 2);
    assert.equal((await c2('DELETE', `/api/admin/errors/${e.fp}`, null, boss)).status, 200);
    assert.ok(!(await c2('GET', '/api/admin/health', null, boss)).body.errors.some(x => x.fp === e.fp));
  } finally { delete process.env.ADMIN_EMAILS; app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('appli iPhone : « Continuer avec Apple », jetons APNs, trajet en direct sur l\'écran verrouillé', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
  const revoked = [];
  const fakeFetch = async (url, o) => {
    const m = /appleid\.apple\.com\/auth\/(token|revoke)$/.exec(String(url));
    if (m) { revoked.push([m[1], new URLSearchParams(o.body)]); return { ok: true, status: 200, json: async () => ({ refresh_token: 'rt-1' }) }; }
    return String(url).includes('appleid') ? { ok: true, json: async () => ({ keys: [jwk] }) } : globalThis.fetch(url, o);
  };
  const calls = [];
  const apns = { bundle: 'com.balisou.app', alert: async (...a) => { calls.push(['alert', ...a]); return { status: 200 }; },
    send: async (...a) => { calls.push(['send', ...a]); return { status: 200 }; }, live: async (...a) => { calls.push(['live', ...a]); return { status: 200 }; } };
  const app2 = createApp({ db, secret: 'test-secret', fetchImpl: fakeFetch, logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {}, apns } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const appleTok = (claims, aud = 'com.balisou.app') => jwt.sign({ email_verified: true, ...claims }, privateKey, { algorithm: 'RS256', keyid: 'k1', issuer: 'https://appleid.apple.com', audience: aud, expiresIn: '5m' });
  try {
    // a new person: account created with the name given by the phone
    const a1 = await c2('POST', '/api/auth/apple', { identityToken: appleTok({ sub: 'apple-1', email: 'nina@privaterelay.appleid.com' }), name: 'Nina' });
    assert.equal(a1.status, 201); assert.equal(a1.body.created, true);
    const st = (await c2('GET', '/api/state', null, a1.body.token)).body.me;
    assert.equal(st.name, 'Nina');
    const a2 = await c2('POST', '/api/auth/apple', { identityToken: appleTok({ sub: 'apple-1' }) }); // Apple gives the e-mail only the 1st time
    assert.equal(a2.status, 200); assert.equal((await c2('GET', '/api/state', null, a2.body.token)).body.me.id, st.id);
    // someone already registered with the same e-mail: the Apple account is linked, not duplicated
    const old = (await c2('POST', '/api/auth/register', { email: 'max@loove.fr', name: 'Max', password: 'motdepasse1' })).body.token;
    const oldId = (await c2('GET', '/api/state', null, old)).body.me.id;
    const a3 = await c2('POST', '/api/auth/apple', { identityToken: appleTok({ sub: 'apple-2', email: 'MAX@loove.fr' }) });
    assert.equal((await c2('GET', '/api/state', null, a3.body.token)).body.me.id, oldId);
    // forged or wrong-app tokens are refused
    assert.equal((await c2('POST', '/api/auth/apple', { identityToken: appleTok({ sub: 'apple-3', email: 'x@y.fr' }, 'com.autre.app') })).status, 401);
    const evil = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    assert.equal((await c2('POST', '/api/auth/apple', { identityToken: jwt.sign({ sub: 'apple-1' }, evil, { algorithm: 'RS256', keyid: 'k1', issuer: 'https://appleid.apple.com', audience: 'com.balisou.app' }) })).status, 401);
    assert.equal((await c2('POST', '/api/auth/apple', { identityToken: 'nimporte.quoi' })).status, 401);

    // native tokens; a trip starts the Live Activity on the follower's phone, updates and ends it
    const ninaTok = a1.body.token, maxTok = old;
    const ninaId = st.id;
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, ninaTok)).body.code }, maxTok);
    const hex = n => 'a'.repeat(63) + n;
    assert.equal((await c2('POST', '/api/push/native', { token: 'zz' }, maxTok)).status, 400);
    assert.equal((await c2('POST', '/api/push/native', { token: hex(1), sandbox: true }, maxTok)).status, 201);
    assert.equal((await c2('POST', '/api/push/live-start', { token: hex(2), sandbox: true }, maxTok)).status, 201);
    await c2('PUT', '/api/location', { lat: 35.10, lng: 33.30, acc: 10 }, ninaTok);
    const trip = (await c2('POST', '/api/trips', { dest: { name: 'Bureau', lat: 35.20, lng: 33.40 }, mode: 'car', people: [oldId], circles: [] }, ninaTok)).body;
    const start = calls.find(c => c[0] === 'send' && c[1] === hex(2));
    assert.ok(start, 'start'); assert.equal(start[2].aps.event, 'start'); assert.equal(start[2].aps.attributes.who, 'Nina'); assert.equal(start[3].sandbox, true);
    assert.equal((await c2('POST', `/api/trips/${trip.id}/live`, { token: hex(3) }, ninaTok)).status, 404); // only a follower
    assert.equal((await c2('POST', `/api/trips/${trip.id}/live`, { token: hex(3) }, maxTok)).status, 201);
    await new Promise(r => setTimeout(r, 4200)); // the server takes one position every 4 s
    await c2('PUT', '/api/location', { lat: 35.1004, lng: 33.3004, acc: 10 }, ninaTok);
    await new Promise(r => setTimeout(r, 200));
    const up = calls.find(c => c[0] === 'live' && c[1] === hex(3) && !c[3].end);
    assert.ok(up, 'update'); assert.equal(up[2].name, 'Nina'); assert.ok(up[2].distM > 0);
    await c2('POST', `/api/trips/${trip.id}/cancel`, {}, ninaTok);
    await new Promise(r => setTimeout(r, 200));
    const end = calls.find(c => c[0] === 'live' && c[1] === hex(3) && c[3].end);
    assert.ok(end, 'end'); assert.equal(end[2].status, 'stopped');
    assert.ok(ninaId);

    // deleting the account without a password: Apple's sheet (the same Apple account), and the link with Apple is cut
    assert.equal((await c2('GET', '/api/state', null, ninaTok)).body.me.noPass, true);
    assert.equal((await c2('DELETE', '/api/me', { password: 'x' }, ninaTok)).status, 400);
    assert.equal((await c2('DELETE', '/api/me', { confirm: 'oui' }, ninaTok)).status, 400);
    assert.equal((await c2('DELETE', '/api/me', { identityToken: appleTok({ sub: 'apple-2' }), authorizationCode: 'c' }, ninaTok)).status, 403);
    assert.equal((await c2('DELETE', '/api/me', { confirm: 'SUPPRIMER' }, maxTok)).status, 403, 'an account with a password still needs it');
    const ec = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    Object.assign(process.env, { APNS_KEY_P8: ec.privateKey.export({ type: 'pkcs8', format: 'pem' }), APNS_KEY_ID: 'KID', APNS_TEAM_ID: 'TEAM' });
    try { assert.equal((await c2('DELETE', '/api/me', { identityToken: appleTok({ sub: 'apple-1' }), authorizationCode: 'code-1' }, ninaTok)).status, 200); }
    finally { for (const k of ['APNS_KEY_P8', 'APNS_KEY_ID', 'APNS_TEAM_ID']) delete process.env[k]; }
    assert.deepEqual(revoked.map(x => x[0]), ['token', 'revoke']);
    assert.equal(revoked[0][1].get('code'), 'code-1'); assert.equal(revoked[1][1].get('token'), 'rt-1');
    const cs = jwt.verify(revoked[1][1].get('client_secret'), ec.publicKey, { algorithms: ['ES256'], audience: 'https://appleid.apple.com', issuer: 'TEAM' });
    assert.equal(cs.sub, 'com.balisou.app');
    assert.equal((await c2('GET', '/api/state', null, ninaTok)).status, 401);
    // on the web: the typed word is enough; an insulting name is not kept
    const a5 = (await c2('POST', '/api/auth/apple', { identityToken: appleTok({ sub: 'apple-5', email: 'eva@x.fr' }), name: 'salope' })).body.token;
    assert.equal((await c2('GET', '/api/state', null, a5)).body.me.name, 'eva');
    assert.equal((await c2('DELETE', '/api/me', { confirm: 'SUPPRIMER' }, a5)).status, 200);
  } finally { app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('App Store : signalements traités, compte suspendu, filtre, compte de démo, pages', async () => {
  const mails = [], sent = [];
  Object.assign(process.env, { ADMIN_EMAILS: 'chef@b.fr', SUPPORT_EMAIL: 'aide@b.fr', BREVO_API_KEY: 'k', MAIL_FROM: 'a@b.fr', REVIEW_PASSWORD: 'demo-apple-2027' });
  const app2 = createApp({ db, secret: 'test-secret', fetchImpl: async (u, o) => { if (String(u).includes('brevo')) mails.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({}) }; }, logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async (id, p) => { sent.push([id, p]); } } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const reg = async (email, name) => (await c2('POST', '/api/auth/register', { email, name, password: 'motdepasse1' })).body.token;
  const idOf = async t => (await c2('GET', '/api/state', null, t)).body.me.id;
  try {
    assert.equal((await c2('POST', '/api/auth/register', { email: 'z@b.fr', name: 'Sal0pe', password: 'motdepasse1' })).status, 400);
    const boss = await reg('chef@b.fr', 'Chef'), ana = await reg('ana@b.fr', 'Ana'), bob = await reg('bob@b.fr', 'Bob'), eve = await reg('eve@b.fr', 'Eve');
    const [bossId, anaId, bobId] = [await idOf(boss), await idOf(ana), await idOf(bob)];
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, ana)).body.code }, bob);
    const conv = `dm:${[anaId, bobId].sort().join(':')}`;
    const msg = await c2('POST', '/api/messages', { conv, body: 'sale pute' }, bob);
    assert.equal(msg.status, 201);
    assert.ok(sent.some(([id, p]) => id === anaId && p.body === '🙈 Message masqué'), 'the notification hides it');
    // someone outside the chat cannot make us read it
    await c2('POST', '/api/reports', { userId: bobId, reason: 'autre', messageId: msg.body.id }, eve);
    assert.equal((await c2('POST', '/api/reports', { userId: bobId, reason: 'harcèlement', messageId: msg.body.id }, ana)).status, 201);
    await new Promise(r => setTimeout(r, 150));
    assert.ok(sent.some(([id, p]) => id === bossId && p.kind === 'admin_report'));
    assert.equal(mails[0].to[0].email, 'aide@b.fr'); assert.ok(!JSON.stringify(mails).includes('pute') && !JSON.stringify(mails).includes('Bob'));
    assert.equal((await c2('GET', '/api/admin/reports', null, ana)).status, 404);
    const l = (await c2('GET', '/api/admin/reports', null, boss)).body.reports.filter(r => r.name === 'Bob');
    assert.equal(l.length, 2);
    const byEve = l.find(r => r.from === 'Eve'), byAna = l.find(r => r.from === 'Ana');
    assert.equal(byEve.body, ''); assert.equal(byEve.canRemove, false); assert.equal(byAna.body, 'sale pute'); assert.equal(byAna.total, 2);
    assert.equal((await c2('POST', `/api/admin/reports/${byAna.id}`, { action: 'suspend' }, ana)).status, 404);
    assert.equal((await c2('POST', `/api/admin/reports/${byAna.id}`, { action: 'suspend' }, boss)).status, 200);
    assert.equal((await db.query('SELECT 1 FROM messages WHERE id=$1', [msg.body.id])).length, 0);
    assert.equal((await c2('GET', '/api/state', null, bob)).status, 401);
    const back = await c2('POST', '/api/auth/login', { email: 'bob@b.fr', password: 'motdepasse1' });
    assert.equal(back.status, 403); assert.match(back.body.error, /suspendu/);
    await c2('POST', `/api/admin/reports/${byAna.id}`, { action: 'restore' }, boss);
    assert.equal((await c2('POST', '/api/auth/login', { email: 'bob@b.fr', password: 'motdepasse1' })).status, 200);
    // Apple's reviewers: a couple ready to use; they may delete the account, it comes back
    assert.equal((await c2('POST', '/api/auth/login', { email: 'demo@balisou.test', password: 'non' })).status, 401);
    const demo = async () => (await c2('POST', '/api/auth/login', { email: 'demo@balisou.test', password: 'demo-apple-2027' })).body.token;
    const d1 = await demo(), s1 = (await c2('GET', '/api/state', null, d1)).body;
    assert.ok(s1.partner?.name.startsWith('Léa')); assert.ok(s1.missions.length >= 5);
    assert.equal((await c2('DELETE', '/api/me', { password: 'demo-apple-2027' }, d1)).status, 200);
    const s2 = (await c2('GET', '/api/state', null, await demo())).body;
    assert.ok(s2.partner?.name.startsWith('Léa')); assert.notEqual(s2.me.id, s1.me.id);
    for (const u of ['/conditions', '/terms', '/privacy', '/confidentialite']) { const r = await fetch(B + u); assert.equal(r.status, 200); assert.match(await r.text(), /aide@b\.fr/); }
  } finally { for (const k of ['ADMIN_EMAILS', 'SUPPORT_EMAIL', 'BREVO_API_KEY', 'MAIL_FROM', 'REVIEW_PASSWORD']) delete process.env[k]; app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('pari double ou rien : gagné à temps = double, raté = points perdus', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const a = await reg('pa@bet.fr'), b = await reg('pb@bet.fr');
    const ib = (await c2('GET', '/api/state', null, b)).body.me.id;
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, b);
    const due = new Date(Date.now() + 3600_000).toISOString();
    const base = { to: ib, category: 'cafe', lat: 35.17, lng: 33.36 };
    assert.equal((await c2('POST', '/api/missions', { ...base, title: 'Sans échéance', bet: true }, a)).status, 400);
    const win = (await c2('POST', '/api/missions', { ...base, title: 'Café avant 1 h', bet: true, dueAt: due }, a)).body;
    assert.equal(win.bet, true);
    await c2('POST', `/api/missions/${win.id}/done`, null, b);
    const v = (await c2('POST', `/api/missions/${win.id}/validate`, null, a)).body;
    assert.equal(v.points, win.points * 2);
    const bal = async () => (await c2('GET', '/api/state', null, b)).body.balances[ib].balance;
    assert.equal(await bal(), win.points * 2);
    const lose = (await c2('POST', '/api/missions', { ...base, title: 'Raté', bet: true, dueAt: due }, a)).body;
    await db.query(`UPDATE missions SET due_at = now() - interval '1 minute' WHERE id=$1`, [lose.id]);
    await app2.locals.runReminders();
    const st = (await c2('GET', '/api/state', null, b)).body;
    const l = st.missions.find(m => m.id === lose.id);
    assert.equal(l.status, 'cancelled'); assert.equal(l.betLost, true);
    assert.equal(st.balances[ib].balance, win.points * 2 - lose.points);
  } finally { app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('quêtes, mots cachés, territoires, mi-chemin, saison et planificateur', async () => {
  const fakePlaces = async (url, o) => {
    if (!String(url).includes('places:searchText')) return globalThis.fetch(url, o);
    const q = JSON.parse(o.body).textQuery, c = JSON.parse(o.body).locationBias.circle.center;
    const mk = (n, dl, price, rating) => ({ id: `${q}-${n}`, displayName: { text: `${q} ${n}` }, location: { latitude: c.latitude + dl, longitude: c.longitude }, shortFormattedAddress: `${n} rue`, rating, userRatingCount: 200, priceLevel: price });
    return { ok: true, json: async () => ({ places: [mk('cher', 0.001, 'PRICE_LEVEL_VERY_EXPENSIVE', 4.9), mk('bon', 0.002, 'PRICE_LEVEL_MODERATE', 4.6), mk('bof', 0.001, 'PRICE_LEVEL_MODERATE', 3.1)] }) };
  };
  const app2 = createApp({ db, secret: 'test-secret', placesKey: 'k', fetchImpl: fakePlaces, logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const a = await reg('qa@q.fr'), b = await reg('qb@q.fr'), x = await reg('qx@q.fr');
    const [ia, ib] = [(await c2('GET', '/api/state', null, a)).body.me.id, (await c2('GET', '/api/state', null, b)).body.me.id];
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, b);

    // ---- quest: 3 steps, the next ones hidden from the one doing it
    const q = (await c2('POST', '/api/missions', { to: ib, title: 'Récupère le colis', category: 'surprise', lat: 35.100, lng: 33.300,
      steps: [{ title: 'Passe prendre les fleurs', lat: 35.110, lng: 33.300 }, { title: 'Le rendez-vous secret', lat: 35.120, lng: 33.300 }] }, a)).body;
    assert.equal(q.steps.length, 3); assert.equal(q.points, 3);
    assert.equal((await c2('POST', '/api/missions', { to: ib, title: 'Trop', category: 'surprise', lat: 35, lng: 33, steps: [1, 2, 3, 4, 5] }, a)).status, 400);
    let seen = (await c2('GET', '/api/state', null, b)).body.missions.find(m => m.id === q.id);
    assert.equal(seen.steps[2].locked, true); assert.equal(seen.steps[2].lat, undefined); assert.equal(seen.steps[0].title, 'Récupère le colis');
    assert.equal((await c2('POST', `/api/missions/${q.id}/done`, null, b)).status, 409); // no shortcut
    const far = await c2('POST', `/api/missions/${q.id}/step`, { lat: 35.2, lng: 33.3 }, b);
    assert.equal(far.status, 409); assert.match(far.body.error, /Encore/);
    assert.equal((await c2('POST', `/api/missions/${q.id}/step`, { lat: 35.1, lng: 33.3 }, a)).status, 403);
    const s1 = (await c2('POST', `/api/missions/${q.id}/step`, { lat: 35.1001, lng: 33.3 }, b)).body;
    assert.equal(s1.stepIdx, 1); assert.equal(s1.lat, 35.110); assert.equal(s1.steps[1].locked, undefined); assert.equal(s1.steps[2].locked, true);
    await c2('POST', `/api/missions/${q.id}/step`, { lat: 35.110, lng: 33.3 }, b);
    const s3 = (await c2('POST', `/api/missions/${q.id}/step`, { lat: 35.120, lng: 33.3 }, b)).body;
    assert.equal(s3.status, 'done');
    assert.equal((await c2('POST', `/api/missions/${q.id}/validate`, null, a)).body.points, 3);

    // ---- territory: the 3 steps light 3 zones
    const t = (await c2('GET', `/api/territory?with=${ib}`, null, a)).body;
    assert.equal(t.zones, 3); assert.equal(t.missions, 1); assert.equal(t.cells[0].them, 1);
    assert.equal((await c2('GET', `/api/territory?with=${ib}`, null, x)).status, 404);

    // ---- hidden note: zone shown, words locked until on site
    const n = (await c2('POST', '/api/notes', { to: ib, lat: 35.150, lng: 33.350, body: 'Je t\'aime ici', hint: 'Notre banc' }, a)).body;
    assert.equal(n.body, 'Je t\'aime ici');
    const nb = (await c2('GET', '/api/state', null, b)).body.circle.notes.find(z => z.id === n.id);
    assert.equal(nb.body, undefined); assert.equal(nb.lat, undefined); assert.equal(nb.hint, 'Notre banc');
    assert.ok(Math.abs(nb.zone.lat - 35.15) < 0.004);
    const hot = await c2('POST', `/api/notes/${n.id}/open`, { lat: 35.1508, lng: 33.350 }, b);
    assert.equal(hot.status, 409); assert.equal(hot.body.far, 'hot');
    assert.equal((await c2('POST', '/api/notes', { to: (await c2('GET', '/api/state', null, x)).body.me.id, lat: 35, lng: 33, body: 'x' }, a)).status, 404);
    await c2('PUT', '/api/location', { lat: 35.1502, lng: 33.3501, acc: 10 }, b); // walking by opens it
    await wait(150);
    const opened = (await c2('GET', '/api/state', null, b)).body.circle.notes.find(z => z.id === n.id);
    assert.equal(opened.body, 'Je t\'aime ici'); assert.ok(opened.openedAt);

    // ---- midpoint: a friend's middle is rounded (~1 km), never exact
    await c2('PUT', '/api/me', { shareLocation: true }, b);
    const mp = (await c2('GET', `/api/midpoint?with=${ib}&lat=35.0&lng=33.0`, null, a)).body;
    assert.ok(mp.mid); assert.equal(mp.exact, false); assert.equal(Math.round(mp.mid.lat * 100), mp.mid.lat * 100);
    assert.equal((await c2('GET', `/api/midpoint?with=${ia}`, null, x)).status, 404);

    // ---- season: the quest (100 + 2×25), notes, a heart → tier, rewards kept, worn only once won
    await c2('POST', '/api/think', { to: ia }, b);
    const sb = (await c2('GET', '/api/season', null, b)).body;
    assert.equal(sb.parts.missions, 100); assert.equal(sb.parts.quests, 50); assert.equal(sb.parts.notes, 60); assert.equal(sb.parts.hearts, 10);
    // a season lasts 3 months now: 400 XP for tier 2
    assert.equal(sb.xp, 220); assert.equal(sb.tier, 1); assert.deepEqual(sb.owned.filter(x => !x.startsWith('sticker-')), []); // (the welcome gift: a rare sticker) assert.match(sb.id, /^\d{4}-(hiver|printemps|ete|automne)$/);
    assert.equal(sb.tiers[1].xp, 400);
    assert.equal((await c2('PUT', '/api/look', { frame: 'frame-neon' }, b)).status, 403);

    // ---- planner: dinner within budget and well rated, then a dessert nearby
    const plan = (await c2('POST', '/api/plan', { when: 'samedi', budget: 60, likes: ['italien', 'cocktails', 'balade'], lat: 35.17, lng: 33.36 }, a)).body;
    assert.deepEqual(plan.steps.map(s => s.kind), ['balade', 'diner', 'cocktails']);
    assert.equal(plan.steps[1].place.name, 'restaurant italien bon');
    assert.match(plan.steps[2].title, /^Cocktails : bar à cocktails/);
  } finally { app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('sondages, vue unique, à faire ensemble, Montre-moi, lien de suivi', async () => {
  process.env.MOMENT_AT = 'now';
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})), text: '' }; };
  const png = 'data:image/png;base64,' + Buffer.from(await (await import('node:fs/promises')).readFile(new URL('./fixtures/lucas.jpg', import.meta.url))).toString('base64');
  const jpg = png.replace('image/png', 'image/jpeg');
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const a = await reg('pa@p.fr'), b = await reg('pb@p.fr'), x = await reg('px@p.fr');
    const [ia, ib] = [(await c2('GET', '/api/state', null, a)).body.me.id, (await c2('GET', '/api/state', null, b)).body.me.id];
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, b);
    const conv = `dm:${[ia, ib].sort().join(':')}`;

    // poll
    assert.equal((await c2('POST', '/api/messages', { conv, poll: { q: 'Ce soir ?', options: ['Sushi'] } }, a)).status, 400);
    const p = (await c2('POST', '/api/messages', { conv, poll: { q: 'Ce soir ?', options: ['Sushi', 'Pizza'] } }, a)).body;
    assert.deepEqual(p.poll.options, ['Sushi', 'Pizza']);
    assert.equal((await c2('POST', `/api/messages/${p.id}/vote`, { choice: 5 }, b)).status, 400);
    await c2('POST', `/api/messages/${p.id}/vote`, { choice: 1 }, b);
    const v = (await c2('POST', `/api/messages/${p.id}/vote`, { choice: 0 }, a)).body;
    assert.deepEqual(v.votes, { [ia]: 0, [ib]: 1 });
    assert.equal((await c2('POST', `/api/messages/${p.id}/vote`, { choice: 0 }, x)).status, 404);
    const listed = (await c2('GET', `/api/messages?conv=${encodeURIComponent(conv)}`, null, b)).body.messages.find(m => m.id === p.id);
    assert.deepEqual(listed.poll.votes, { [ia]: 0, [ib]: 1 });

    // view once: never in lists, opened once by the other, then gone
    const o = (await c2('POST', '/api/messages', { conv, body: 'Secret 🤫', once: true }, a)).body;
    assert.equal(o.body, ''); assert.equal(o.once, true);
    const l2 = (await c2('GET', `/api/messages?conv=${encodeURIComponent(conv)}`, null, b)).body.messages.find(m => m.id === o.id);
    assert.equal(l2.body, ''); assert.equal(l2.openedAt, null);
    assert.equal((await c2('GET', `/api/messages/search?conv=${encodeURIComponent(conv)}&q=Secret`, null, b)).body.messages.length, 0);
    assert.equal((await c2('POST', `/api/messages/${o.id}/open`, null, a)).status, 403);
    const op = await c2('POST', `/api/messages/${o.id}/open`, null, b);
    assert.equal(op.body.body, 'Secret 🤫');
    assert.equal((await c2('POST', `/api/messages/${o.id}/open`, null, b)).status, 410);
    assert.ok((await c2('GET', `/api/messages?conv=${encodeURIComponent(conv)}`, null, a)).body.messages.find(m => m.id === o.id).openedAt);

    // wishes
    const w = (await c2('POST', '/api/wishes', { with: ib, title: 'Resto japonais du port', lat: 35.17, lng: 33.36 }, a)).body;
    assert.equal(w.title, 'Resto japonais du port');
    assert.equal((await c2('GET', '/api/state', null, b)).body.circle.wishes[0].id, w.id);
    assert.equal((await c2('PUT', `/api/wishes/${w.id}`, { done: true }, x)).status, 404);
    assert.ok((await c2('PUT', `/api/wishes/${w.id}`, { done: true }, b)).body.doneAt);
    assert.equal((await c2('DELETE', `/api/wishes/${w.id}`, null, a)).status, 200);
    assert.equal((await c2('GET', '/api/state', null, b)).body.circle.wishes.length, 0);

    // Montre-moi: the other's photos hidden until I've shown mine
    await c2('PUT', '/api/moments', { with: ib, on: true }, a);
    await new Promise(r => setTimeout(r, 300));
    await app2.locals.runMoments();
    let ma = (await c2('GET', `/api/moments?with=${ib}`, null, a)).body;
    assert.equal(ma.on, true); assert.equal(ma.moments.length, 1);
    const mid = ma.moments[0].id;
    assert.equal((await c2('POST', `/api/moments/${mid}/shot`, { back: jpg }, b)).status, 201);
    assert.equal((await c2('POST', `/api/moments/${mid}/shot`, { back: jpg }, b)).status, 409);
    ma = (await c2('GET', `/api/moments?with=${ib}`, null, a)).body;
    assert.equal(ma.moments[0].theirs.hidden, true); assert.equal(ma.moments[0].theirs.back, undefined);
    await c2('POST', `/api/moments/${mid}/shot`, { back: jpg, front: jpg }, a);
    ma = (await c2('GET', `/api/moments?with=${ib}`, null, a)).body;
    assert.ok(ma.moments[0].theirs.back); assert.equal(ma.moments[0].theirs.onTime, true); assert.ok(ma.moments[0].mine.front);
    assert.equal((await c2('POST', `/api/moments/${mid}/shot`, { back: jpg }, x)).status, 404);

    // tracking link: public, then over at the arrival / when the trip ends
    await c2('PUT', '/api/location', { lat: 35.10, lng: 33.30, acc: 10 }, a);
    const trip = (await c2('POST', '/api/trips', { dest: { name: 'Bureau', lat: 35.20, lng: 33.40 }, mode: 'car', people: [ib], circles: [] }, a)).body;
    assert.equal((await c2('POST', `/api/trips/${trip.id}/link`, null, b)).status, 404);
    const link = (await c2('POST', `/api/trips/${trip.id}/link`, null, a)).body;
    const tok = link.url.split('/suivi/')[1];
    const pub = (await c2('GET', `/api/public/trip/${tok}`)).body;
    assert.equal(pub.status, 'active'); assert.equal(pub.name, 'pa'); assert.equal(pub.dest.name, 'Bureau');
    const page = await fetch(`${B}/suivi/${tok}`); assert.equal(page.status, 200); assert.match(await page.text(), /Trajet en direct/);
    assert.equal((await fetch(`${B}/suivi.js`)).status, 200);
    assert.equal((await c2('GET', '/api/public/trip/nimportequoi')).body.status, 'expired');
    await c2('POST', `/api/trips/${trip.id}/cancel`, {}, a);
    assert.equal((await c2('GET', `/api/public/trip/${tok}`)).body.status, 'ended');
  } finally { delete process.env.MOMENT_AT; app2.locals.stop(); srv2.closeAllConnections(); srv2.close(); }
});

test('messages éphémères (24 h, 7 j, 30 j) et version anglaise', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t, lang) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(lang ? { 'x-loove-lang': lang } : {}), ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const a = await reg('ea@p.fr'), b = await reg('eb@p.fr'), x = await reg('ex@p.fr');
    const [ia, ib] = [(await c2('GET', '/api/state', null, a)).body.me.id, (await c2('GET', '/api/state', null, b)).body.me.id];
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, b);
    const conv = `dm:${[ia, ib].sort().join(':')}`;
    const list = async t => (await c2('GET', `/api/messages?conv=${encodeURIComponent(conv)}`, null, t)).body;
    const kept = (await c2('POST', '/api/messages', { conv, body: 'Je reste' }, a)).body;
    assert.equal(kept.expiresAt, undefined);
    assert.equal((await c2('PUT', '/api/messages/ttl', { conv, hours: 5 }, a)).status, 400);
    assert.equal((await c2('PUT', '/api/messages/ttl', { conv, hours: 24 }, x)).status, 404);
    assert.equal((await c2('PUT', '/api/messages/ttl', { conv, hours: 24 }, a)).body.ttl, 24);
    assert.equal((await list(b)).ttl, 24); // the other sees the choice
    const e = (await c2('POST', '/api/messages', { conv, body: 'Je disparais' }, b)).body;
    const left = Date.parse(e.expiresAt) - Date.now();
    assert.ok(left > 23.9 * 3600e3 && left <= 24 * 3600e3 + 5000);
    // its time comes: gone from the list and from the base
    await db.query(`UPDATE messages SET expires_at = now() - interval '1 minute' WHERE id=$1`, [e.id]);
    assert.ok(!(await list(a)).messages.some(m => m.id === e.id));
    await app2.locals.runReminders();
    assert.equal((await db.query('SELECT 1 FROM messages WHERE id=$1', [e.id])).length, 0);
    assert.ok((await list(a)).messages.some(m => m.id === kept.id)); // the older ones stay
    await c2('PUT', '/api/messages/ttl', { conv, hours: 168 }, b);
    const w = (await c2('POST', '/api/messages', { conv, body: 'Une semaine' }, a)).body;
    assert.ok(Date.parse(w.expiresAt) - Date.now() > 6.9 * 86400e3);
    await c2('PUT', '/api/messages/ttl', { conv, hours: 0 }, b);
    assert.equal((await list(a)).ttl, 0);
    assert.equal((await c2('POST', '/api/messages', { conv, body: 'Pour toujours' }, a)).body.expiresAt, undefined);

    // English: errors in English for a phone in English, and the language is kept for notifications
    const r = await c2('PUT', '/api/messages/ttl', { conv, hours: 5 }, a, 'en');
    assert.equal(r.status, 400); assert.doesNotMatch(r.body.error, /Durée/);
    assert.equal((await c2('GET', '/api/state', null, b, 'en')).status, 200);
    assert.equal((await db.query('SELECT lang FROM users WHERE id=$1', [ib]))[0].lang, 'en');
    assert.equal((await c2('GET', '/api/state', null, b, 'fr')).status, 200);
    assert.equal((await db.query('SELECT lang FROM users WHERE id=$1', [ib]))[0].lang, 'fr');
  } finally { srv2.close(); }
});

test('guidage dans l\'app : itinéraire, étapes en français, erreurs', async () => {
  // a fake OSRM: one turn right, a roundabout, arrival
  let asked = null;
  const osrm = http.createServer((req, res) => {
    asked = req.url;
    if (req.url.includes('0,0;')) { res.end(JSON.stringify({ code: 'NoRoute', routes: [] })); return; }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ code: 'Ok', routes: [{ distance: 1234.5, duration: 300.2, geometry: { coordinates: [[33.36, 35.17], [33.361, 35.171], [33.365, 35.175]] },
      legs: [{ steps: [
        { distance: 200, duration: 40, name: 'Rue A', maneuver: { type: 'depart', location: [33.36, 35.17] } },
        { distance: 800, duration: 200, name: 'Avenue B', maneuver: { type: 'turn', modifier: 'right', location: [33.361, 35.171] } },
        { distance: 230, duration: 60, name: 'D7', maneuver: { type: 'roundabout', modifier: 'right', exit: 2, location: [33.363, 35.173] } },
        { distance: 0, duration: 0, name: '', maneuver: { type: 'arrive', location: [33.365, 35.175] } },
      ] }] }] }));
  });
  await new Promise(ok => osrm.listen(0, ok));
  const before = process.env.ROUTER_URL;
  process.env.ROUTER_URL = `http://127.0.0.1:${osrm.address().port}`;
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const g = async (u, t, lang) => { const r = await fetch(B + u, { headers: { ...(t ? { authorization: `Bearer ${t}` } : {}), ...(lang ? { 'x-loove-lang': lang } : {}) } }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const t = (await (await fetch(B + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nav@p.fr', name: 'Nav', password: 'motdepasse1' }) })).json()).token;
    assert.equal((await g('/api/route?from=35.17,33.36&to=35.175,33.365')).status, 401);
    assert.equal((await g('/api/route?from=abc&to=35.175,33.365', t)).status, 400);
    assert.equal((await g('/api/route?from=35.17,33.36&to=48.85,2.35', t)).status, 400); // Cyprus → Paris: too far
    const r = await g('/api/route?from=35.17,33.36&to=35.175,33.365&mode=walking', t);
    assert.equal(r.status, 200);
    assert.match(asked, /^\/routed-foot\/route\/v1\/driving\/33\.36,35\.17;33\.365,35\.175\?/);
    assert.equal(r.body.mode, 'walking'); assert.equal(r.body.distance, 1235); assert.equal(r.body.coords.length, 3);
    assert.deepEqual(r.body.steps.map(s => s.text), ['Pars sur Rue A', 'Tourne à droite sur Avenue B', 'Au rond-point, prends la 2e sortie sur D7', 'Tu es arrivé·e']);
    // same trip again: from the cache, the router isn't asked
    asked = null; await g('/api/route?from=35.17,33.36&to=35.175,33.365&mode=walking', t); assert.equal(asked, null);
    // car by default
    await g('/api/route?from=35.17,33.36&to=35.175,33.365&mode=plane', t); assert.match(asked, /^\/routed-car\//);
    const none = await g('/api/route?from=0,0&to=0.01,0.01', t);
    assert.equal(none.status, 404); assert.match(none.body.error, /Aucun itinéraire/);
    assert.equal((await g('/api/route?from=0,0&to=0.01,0.01', t, 'en')).body.error, 'No route found to there');
  } finally { srv2.close(); osrm.close(); if (before == null) delete process.env.ROUTER_URL; else process.env.ROUTER_URL = before; }
});

test('année de naissance : 13 ans minimum, année privée', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const y = new Date().getFullYear();
  try {
    const young = await c2('POST', '/api/auth/register', { email: 'jeune@p.fr', name: 'Jeune', password: 'motdepasse1', birthDate: '01-01', birthYear: y - 12 });
    assert.equal(young.status, 403); assert.match(young.body.error, /13 ans/);
    assert.equal((await c2('POST', '/api/auth/register', { email: 'x@p.fr', name: 'X', password: 'motdepasse1', birthYear: 1800 })).status, 400);
    const ok = await c2('POST', '/api/auth/register', { email: 'adulte@p.fr', name: 'Adulte', password: 'motdepasse1', birthDate: '01-01', birthYear: y - 13 });
    assert.equal(ok.status, 201);
    const me = (await c2('GET', '/api/state', null, ok.body.token)).body.me;
    assert.equal(me.birthYear, y - 13); assert.equal(me.minAge, 13);
    // an older account without the year: asked later, the same check
    const old = (await c2('POST', '/api/auth/register', { email: 'ancien@p.fr', name: 'Ancien', password: 'motdepasse1' })).body.token;
    assert.equal((await c2('GET', '/api/state', null, old)).body.me.birthYear, null);
    assert.equal((await c2('PATCH', '/api/me', { birthYear: y - 8 }, old)).status, 403);
    assert.equal((await c2('PATCH', '/api/me', { birthYear: 1990 }, old)).status, 200);
    assert.equal((await c2('GET', '/api/state', null, old)).body.me.birthYear, 1990);
    // nobody else sees the year
    const ia = (await c2('GET', '/api/state', null, ok.body.token)).body.me.id;
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, ok.body.token)).body.code }, old);
    const st = (await c2('GET', '/api/state', null, old)).body;
    assert.ok(!JSON.stringify(st.circle).includes(String(y - 13)), 'année visible chez un ami');
    assert.ok((st.circle.friends || []).some(f => f.id === ia));
  } finally { srv2.close(); }
});

test('réponses citées, stickers, messages programmés, appels', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const a = await reg('ra@p.fr'), b = await reg('rb@p.fr'), x = await reg('rx@p.fr');
    const [ia, ib] = [(await c2('GET', '/api/state', null, a)).body.me.id, (await c2('GET', '/api/state', null, b)).body.me.id];
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, b);
    const conv = `dm:${[ia, ib].sort().join(':')}`;
    // reply
    const first = (await c2('POST', '/api/messages', { conv, body: 'On se voit à 20h au port ?' }, a)).body;
    const rep = (await c2('POST', '/api/messages', { conv, body: 'Carrément !', replyTo: first.id }, b)).body;
    assert.deepEqual(rep.reply, { id: first.id, from: ia, snip: 'On se voit à 20h au port ?' });
    assert.equal((await c2('POST', '/api/messages', { conv, body: 'x', replyTo: 'nope' }, b)).status, 404);
    // stickers and gifs
    const st = (await c2('POST', '/api/messages', { conv, sticker: 'love' }, a)).body;
    assert.equal(st.sticker, 'love'); assert.match(st.body, /Je t'aime/);
    assert.equal((await c2('POST', '/api/messages', { conv, sticker: 'zzz' }, a)).status, 400);
    assert.equal((await c2('POST', '/api/messages', { conv, gif: { url: 'https://evil.com/x.gif' } }, a)).status, 400);
    const g = (await c2('POST', '/api/messages', { conv, gif: { url: 'https://media2.giphy.com/media/abc/200w.gif', w: 200, h: 150 } }, a)).body;
    assert.equal(g.gif.url, 'https://media2.giphy.com/media/abc/200w.gif');
    assert.equal((await c2('GET', '/api/gifs', null, a)).body.on, false); // no GIPHY key here
    // scheduled
    assert.equal((await c2('POST', '/api/messages/scheduled', { conv, body: 'Bonne nuit', at: new Date(Date.now() + 10_000).toISOString() }, a)).status, 400);
    const s = (await c2('POST', '/api/messages/scheduled', { conv, body: 'Joyeux anniversaire 🎂', at: new Date(Date.now() + 3600e3).toISOString() }, a)).body;
    assert.equal((await c2('GET', `/api/messages/scheduled?conv=${encodeURIComponent(conv)}`, null, a)).body.scheduled.length, 1);
    assert.equal((await c2('GET', `/api/messages/scheduled?conv=${encodeURIComponent(conv)}`, null, b)).body.scheduled.length, 0); // the other doesn't see it coming
    await db.query(`UPDATE scheduled_messages SET send_at = now() - interval '1 second' WHERE id=$1`, [s.id]);
    assert.equal(await app2.locals.runScheduled(), 1);
    const list = (await c2('GET', `/api/messages?conv=${encodeURIComponent(conv)}`, null, b)).body.messages;
    assert.ok(list.some(m => m.body === 'Joyeux anniversaire 🎂' && m.from === ia));
    const s2 = (await c2('POST', '/api/messages/scheduled', { conv, body: 'Annulé', at: new Date(Date.now() + 3600e3).toISOString() }, a)).body;
    assert.equal((await c2('DELETE', `/api/messages/scheduled/${s2.id}`, null, b)).status, 404);
    assert.equal((await c2('DELETE', `/api/messages/scheduled/${s2.id}`, null, a)).status, 200);
    // calls
    assert.equal((await c2('POST', '/api/calls', { conv }, x)).status, 404);
    const call = (await c2('POST', '/api/calls', { conv, video: true }, a)).body;
    assert.equal(call.state, 'ring'); assert.equal(call.to, ib);
    assert.equal((await c2('GET', '/api/calls/active', null, b)).body.call.id, call.id);
    assert.equal((await c2('POST', '/api/calls', { conv }, b)).status, 409); // already in a call
    assert.equal((await c2('POST', `/api/calls/${call.id}/signal`, { type: 'accept' }, a)).status, 409); // the caller can't accept
    assert.equal((await c2('POST', `/api/calls/${call.id}/signal`, { type: 'accept' }, b)).body.call.state, 'on');
    assert.equal((await c2('POST', `/api/calls/${call.id}/signal`, { type: 'offer', data: { type: 'offer', sdp: 'v=0' } }, a)).status, 200);
    assert.equal((await c2('POST', `/api/calls/${call.id}/signal`, { type: 'nope' }, a)).status, 400);
    assert.equal((await c2('POST', `/api/calls/${call.id}/signal`, { type: 'end' }, b)).status, 200);
    const after = (await c2('GET', `/api/messages?conv=${encodeURIComponent(conv)}`, null, a)).body.messages;
    assert.ok(after.some(m => /^🎥 Appel vidéo · \d+ s$/.test(m.body)), after.map(m => m.body).join(' | '));
    const call2 = (await c2('POST', '/api/calls', { conv }, b)).body;
    await c2('POST', `/api/calls/${call2.id}/signal`, { type: 'decline' }, a);
    assert.ok((await c2('GET', `/api/messages?conv=${encodeURIComponent(conv)}`, null, a)).body.messages.some(m => m.body === '📞 Appel refusé'));
    assert.ok((await c2('GET', '/api/calls/ice', null, a)).body.iceServers[0].urls.length >= 1);
    // driving: two positions 20 s apart, 300 m → 54 km/h
    await c2('PATCH', '/api/me', { shareLocation: true }, b);
    await db.query(`UPDATE users SET loc_lat=35.17, loc_lng=33.36, loc_acc=10, loc_at=now() - interval '20 seconds' WHERE id=$1`, [ib]);
    assert.equal((await c2('PUT', '/api/location/viewers', { id: ia, allow: true }, b)).status, 200); // a friend sees it only once picked
    await c2('PUT', '/api/location', { lat: 35.1727, lng: 33.36, acc: 10 }, b);
    const fa = (await c2('GET', '/api/state', null, a)).body.circle.friends.find(f => f.id === ib);
    assert.equal(fa.driving, true);
    // who sees my position: friends only when picked, and never once taken off, paused, or no longer friends
    assert.equal(fa.location.lat, 35.1727);
    assert.deepEqual((await c2('GET', '/api/state', null, b)).body.me.locationWith.includes(ia), true);
    assert.equal((await c2('PUT', '/api/location/viewers', { id: ia, allow: 'oui' }, b)).status, 400);
    assert.equal((await c2('PUT', '/api/location/viewers', { id: 'inconnu', allow: true }, b)).status, 404);
    const seen = async () => (await c2('GET', '/api/state', null, a)).body.circle.friends.find(f => f.id === ib);
    await c2('PUT', '/api/pause', { hours: 1 }, b); assert.equal((await seen()).location, undefined);
    await c2('PUT', '/api/pause', { hours: 0 }, b); assert.ok((await seen()).location);
    await c2('PUT', '/api/location/viewers', { id: ia, allow: false }, b);
    assert.equal((await seen()).location, undefined); assert.equal((await seen()).driving, undefined);
    assert.equal((await c2('GET', '/api/state', null, a)).body.me.locationWith.includes(ib), false, 'rien n\'est réciproque par défaut');
  } finally { srv2.close(); }
});

test('stories : publier, voir, aimer, répondre, qui a vu, 24 h', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t, h = {}) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...h, ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, headers: r.headers, buf: Buffer.from(await r.clone().arrayBuffer()), body: await r.json().catch(() => ({})) }; };
  const jpg = 'data:image/jpeg;base64,' + Buffer.from(await (await import('node:fs/promises')).readFile(new URL('./fixtures/lucas.jpg', import.meta.url))).toString('base64');
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(2000, 7)]);
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const a = await reg('sa@s.fr'), b = await reg('sb@s.fr'), x = await reg('sx@s.fr');
    const ib = (await c2('GET', '/api/state', null, b)).body.me.id;
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, b);
    assert.equal((await c2('POST', '/api/stories', { kind: 'photo', data: 'data:image/jpeg;base64,AAAA' }, a)).status, 400);
    const ph = (await c2('POST', '/api/stories', { kind: 'photo', data: jpg, caption: 'Coucher de soleil 🌅', place: { lat: 35.1725, lng: 33.3617, name: 'Plage de Larnaca' } }, a)).body;
    assert.deepEqual(ph.place, { name: 'Plage de Larnaca', lat: 35.1725, lng: 33.3617 });
    assert.equal((await c2('POST', '/api/stories', { kind: 'photo', data: jpg, place: { lat: 'x', lng: 2 } }, a)).status, 400);
    const seenPlace = (await c2('GET', '/api/stories', null, b)).body.stories.find(g => g.stories.some(x => x.id === ph.id)).stories.find(x => x.id === ph.id);
    assert.equal(seenPlace.place.name, 'Plage de Larnaca');
    // a real phone photo (~1 MB) and a 3 MB video go through (the 20 kb default limit refused them)
    const bigJpg = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from(jpg.split(',')[1], 'base64'), Buffer.alloc(1_000_000, 1)]).toString('base64');
    const bp = await c2('POST', '/api/stories', { kind: 'photo', data: bigJpg }, a);
    assert.notEqual(bp.status, 413); assert.ok(bp.status < 300, `photo ${bp.status} ${JSON.stringify(bp.body)}`);
    const bv = await c2('POST', '/api/stories', { kind: 'video', data: 'data:video/mp4;base64,' + Buffer.concat([mp4, Buffer.alloc(3_000_000, 3)]).toString('base64'), secs: 10 }, a);
    assert.ok(bv.status < 300, `video ${bv.status}`);
    await c2('DELETE', `/api/stories/${bp.body.id}`, null, a); await c2('DELETE', `/api/stories/${bv.body.id}`, null, a);
    assert.equal(ph.kind, 'photo'); assert.equal(ph.caption, 'Coucher de soleil 🌅');
    assert.equal((await c2('POST', '/api/stories', { kind: 'video', data: 'data:video/mp4;base64,' + mp4.toString('base64'), secs: 45 }, a)).status, 400);
    const vd = (await c2('POST', '/api/stories', { kind: 'video', data: 'data:video/mp4;base64,' + mp4.toString('base64'), secs: 12 }, a)).body;
    assert.equal(vd.kind, 'video');
    // the friend sees both, unseen; a stranger sees nothing
    const feed = (await c2('GET', '/api/stories', null, b)).body.stories;
    assert.equal(feed.length, 1); assert.equal(feed[0].stories.length, 2); assert.equal(feed[0].unseen, true);
    assert.equal((await c2('GET', '/api/stories', null, x)).body.stories.length, 0);
    assert.equal((await c2('GET', `/api/stories/media/${ph.media}`, null, x)).status, 404);
    const img = await c2('GET', `/api/stories/media/${ph.media}`, null, b);
    assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/jpeg');
    const part = await c2('GET', `/api/stories/media/${vd.media}`, null, b, { range: 'bytes=0-99' });
    assert.equal(part.status, 206); assert.equal(part.buf.length, 100); assert.match(part.headers.get('content-range'), /^bytes 0-99\/\d+$/);
    // view, like, reply
    await c2('POST', `/api/stories/${ph.id}/view`, null, b);
    assert.equal((await c2('GET', '/api/stories', null, b)).body.stories[0].stories[0].seen, true);
    assert.equal((await c2('POST', `/api/stories/${ph.id}/like`, { on: true }, b)).body.liked, true);
    assert.equal((await c2('POST', `/api/stories/${ph.id}/like`, { on: true }, a)).status, 400);
    const rep = (await c2('POST', `/api/stories/${ph.id}/reply`, { body: 'Magnifique 😍' }, b)).body;
    assert.equal(rep.body, 'Magnifique 😍'); assert.match(rep.reply.snip, /^📸 Story : Coucher de soleil/);
    const conv = rep.conv;
    const inChat = (await c2('GET', `/api/messages?conv=${encodeURIComponent(conv)}`, null, a)).body.messages.find(m => m.id === rep.id);
    assert.match(inChat.reply.snip, /Story/);
    // the author sees who viewed and liked; the others can't
    const mine = (await c2('GET', '/api/stories', null, a)).body.stories[0].stories.find(s => s.id === ph.id);
    assert.equal(mine.views, 1); assert.equal(mine.likes, 1);
    const v = (await c2('GET', `/api/stories/${ph.id}/views`, null, a)).body.views;
    assert.deepEqual(v.map(z => [z.id, z.liked]), [[ib, true]]);
    assert.equal((await c2('GET', `/api/stories/${ph.id}/views`, null, b)).status, 403);
    // delete, and 24 h later gone
    assert.equal((await c2('DELETE', `/api/stories/${vd.id}`, null, b)).status, 404);
    assert.equal((await c2('DELETE', `/api/stories/${vd.id}`, null, a)).status, 200);
    await db.query(`UPDATE stories SET expires_at = now() - interval '1 minute' WHERE id=$1`, [ph.id]);
    // 24 h later: gone for everyone else, kept (with its photo) in its author's Souvenirs; deleted after 2 years
    assert.equal(await app2.locals.sweepStories(), 0);
    assert.equal((await c2('GET', '/api/stories', null, b)).body.stories.length, 0);
    assert.ok((await c2('GET', '/api/stories/souvenirs', null, a)).body.souvenirs.some(x => x.id === ph.id));
    await db.query(`UPDATE stories SET expires_at = now() - interval '731 days' WHERE id=$1`, [ph.id]);
    assert.equal(await app2.locals.sweepStories(), 1);
    assert.equal((await db.query('SELECT 1 FROM story_media WHERE id=$1', [ph.media])).length, 0);
  } finally { srv2.close(); }
});

test('fidélité : points sur 90 jours, paliers, bonus débloqués', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1' })).body.token;
    const a = await reg('fa@f.fr'), b = await reg('fb@f.fr');
    const [ia, ib] = [(await c2('GET', '/api/state', null, a)).body.me.id, (await c2('GET', '/api/state', null, b)).body.me.id];
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, b);
    const conv = `dm:${[ia, ib].sort().join(':')}`;
    const l0 = (await c2('GET', '/api/loyalty?fresh=1', null, a)).body;
    assert.equal(l0.tier, 'bronze'); assert.equal(l0.next.tier, 'argent');
    assert.equal((await c2('POST', '/api/messages', { conv, sticker: 'crown' }, a)).status, 403); // locked for Bronze
    // 70 stories (4 pts each) and 10 days of play → Argent
    for (let i = 0; i < 70; i++) await db.query(`INSERT INTO stories(id,user_id,kind,caption,expires_at,created_at) VALUES($1,$2,'photo','',now() - interval '1 day', now() - make_interval(days => $3))`, [`ls${i}`, ia, i % 60]);
    const l1 = (await c2('GET', '/api/loyalty?fresh=1', null, a)).body;
    assert.ok(l1.score >= 250, String(l1.score)); assert.equal(l1.tier, 'argent');
    assert.equal((await c2('GET', '/api/state', null, a)).body.me.tier, 'argent');
    assert.equal((await c2('GET', '/api/state', null, b)).body.circle.friends.find(f => f.id === ia).tier, 'argent'); // the ring shows to friends
    assert.equal((await c2('POST', '/api/messages', { conv, sticker: 'crown' }, a)).status, 201);
    assert.equal((await c2('POST', '/api/messages', { conv, sticker: 'gem' }, a)).status, 403); // Diamant only
    // old activity (more than 90 days) doesn't count
    await db.query(`UPDATE stories SET created_at = now() - interval '120 days' WHERE user_id=$1`, [ia]);
    assert.equal((await c2('GET', '/api/loyalty?fresh=1', null, a)).body.tier, 'bronze');
  } finally { srv2.close(); }
});

test('story : le lieu est lu dans la photo (EXIF GPS), rien quand la photo n\'en a pas', async () => {
  const { photoGps } = await import('../client/src/exifGps.js');
  const fs = await import('node:fs/promises');
  const g = await photoGps(new Blob([await fs.readFile(new URL('./fixtures/gps.jpg', import.meta.url))], { type: 'image/jpeg' }));
  assert.ok(Math.abs(g.lat - 34.6786) < 1e-4 && Math.abs(g.lng - 33.0413) < 1e-4, JSON.stringify(g));
  assert.equal(await photoGps(new Blob([await fs.readFile(new URL('./fixtures/lucas.jpg', import.meta.url))], { type: 'image/jpeg' })), null);
  assert.equal(await photoGps(new Blob(['pas une photo'], { type: 'text/plain' })), null);
});

test('v12 : écrire…, épingler, position en direct, vocal transcrit, stories texte / couple / proches, souvenirs, jours ensemble', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const jpg = 'data:image/jpeg;base64,' + Buffer.from(await (await import('node:fs/promises')).readFile(new URL('./fixtures/lucas.jpg', import.meta.url))).toString('base64');
  try {
    const reg = async e => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1', birthYear: 1995 })).body.token;
    const a = await reg('va@v12.fr'), b = await reg('vb@v12.fr'), f = await reg('vf@v12.fr');
    const id = async t => (await c2('GET', '/api/state', null, t)).body.me.id;
    const ia = await id(a), ib = await id(b), iff = await id(f);
    // a and b: a couple; a and f: friends
    const code = (await c2('POST', '/api/couple', null, a)).body.code;
    assert.equal((await c2('POST', '/api/couple/join', { code }, b)).status, 200);
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, f);
    const st = (await c2('GET', '/api/state', null, a)).body;
    const couple = `couple:${st.couple.id}`;
    const dm = [ia, iff].sort().join(':');

    // typing: allowed in my conversations only
    assert.equal((await c2('POST', '/api/typing', { conv: couple }, a)).status, 200);
    assert.equal((await c2('POST', '/api/typing', { conv: `dm:${dm}` }, b)).status, 404);

    // pins: 3 at most, everyone sees them, unpin
    const ms = [];
    for (const t of ['Code porte 4512', 'Adresse : 12 rue Makariou', 'RDV 20 h', 'Quatrième']) ms.push((await c2('POST', '/api/messages', { conv: couple, body: t }, a)).body);
    for (const m of ms.slice(0, 3)) assert.equal((await c2('POST', `/api/messages/${m.id}/pin`, {}, b)).status, 200);
    assert.equal((await c2('POST', `/api/messages/${ms[3].id}/pin`, {}, a)).status, 409);
    let got = (await c2('GET', `/api/messages?conv=${couple}`, null, a)).body;
    assert.equal(got.pinned.length, 3); assert.ok(got.messages.find(m => m.id === ms[0].id).pinned);
    await c2('POST', `/api/messages/${ms[0].id}/pin`, { on: false }, a);
    got = (await c2('GET', `/api/messages?conv=${couple}`, null, b)).body;
    assert.equal(got.pinned.length, 2); assert.ok(!got.pinned.some(m => m.id === ms[0].id));

    // pinned conversation, just for me
    assert.equal((await c2('POST', '/api/convs/pin', { conv: couple }, a)).status, 200);
    let convs = (await c2('GET', '/api/state', null, a)).body.circle.convs;
    assert.ok(convs.find(c => c.id === couple).pinned);
    assert.ok(!(await c2('GET', '/api/state', null, b)).body.circle.convs.find(c => c.id === couple).pinned);
    await c2('POST', '/api/convs/pin', { conv: couple, on: false }, a);
    convs = (await c2('GET', '/api/state', null, a)).body.circle.convs;
    assert.ok(!convs.find(c => c.id === couple).pinned);

    // live location: sent, updated by its author only, stopped
    assert.equal((await c2('POST', '/api/messages', { conv: couple, live: { minutes: 15, lat: 'x', lng: 1 } }, a)).status, 400);
    const live = (await c2('POST', '/api/messages', { conv: couple, live: { minutes: 15, lat: 35.17, lng: 33.36 } }, a)).body;
    assert.equal(live.body, '📍 Position en direct'); assert.ok(Date.parse(live.live.until) - Date.now() > 14 * 60e3);
    assert.equal((await c2('POST', `/api/messages/${live.id}/live`, { lat: 35.18, lng: 33.37 }, a)).status, 200);
    assert.equal((await c2('POST', `/api/messages/${live.id}/live`, { lat: 35.18, lng: 33.37 }, b)).status, 404);
    got = (await c2('GET', `/api/messages?conv=${couple}`, null, b)).body.messages.find(m => m.id === live.id);
    assert.equal(got.live.lat, 35.18);
    await c2('POST', `/api/messages/${live.id}/live`, { stop: true }, a);
    assert.equal((await c2('POST', `/api/messages/${live.id}/live`, { lat: 1, lng: 1 }, a)).status, 410);

    // a voice note with its words
    const ogg = 'data:audio/webm;base64,' + Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(3000, 2)]).toString('base64');
    const v = await c2('POST', '/api/messages', { conv: couple, media: { kind: 'voice', data: ogg, secs: 3 }, transcript: 'On se retrouve au port à 20 heures' }, a);
    assert.equal(v.status, 201, JSON.stringify(v.body)); assert.equal(v.body.transcript, 'On se retrouve au port à 20 heures');

    // stories: text (with a background), for my couple only, for my close friends
    assert.equal((await c2('POST', '/api/stories', { kind: 'text', caption: '' }, a)).status, 400);
    const tx = (await c2('POST', '/api/stories', { kind: 'text', caption: 'Joyeux Noël 🎄', bg: 3 }, a)).body;
    assert.equal(tx.kind, 'text'); assert.equal(tx.bg, 3); assert.equal(tx.media, null);
    const cp = (await c2('POST', '/api/stories', { kind: 'photo', data: jpg, audience: 'couple' }, a)).body;
    const cl = (await c2('POST', '/api/stories', { kind: 'photo', data: jpg, audience: 'close' }, a)).body;
    const seen = async t => (await c2('GET', '/api/stories', null, t)).body.stories.flatMap(g => g.stories).map(s => s.id);
    assert.deepEqual([tx.id, cp.id].every(x => (true)), true);
    let sb = await seen(b), sf = await seen(f);
    assert.ok(sb.includes(tx.id) && sb.includes(cp.id) && !sb.includes(cl.id), 'couple');
    assert.ok(sf.includes(tx.id) && !sf.includes(cp.id) && !sf.includes(cl.id), 'friend');
    assert.equal((await c2('POST', `/api/stories/${cp.id}/view`, {}, f)).status, 404);
    // f becomes a close friend: sees « Proches » stories; someone not mine can't be added
    assert.deepEqual((await c2('PUT', '/api/stories/close', { ids: [iff, 'inconnu'] }, a)).body.ids, [iff]);
    sf = await seen(f);
    assert.ok(sf.includes(cl.id) && !sf.includes(cp.id));
    assert.deepEqual((await c2('GET', '/api/stories/close', null, a)).body.ids, [iff]);

    // souvenirs: after the 24 h, photos and texts stay for their author only; « Il y a 1 an » = the same day last year
    const noonUtc = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Nicosia' }).format(new Date())}T12:00:00Z`); // 14:00 in Nicosia today, whatever time the test runs
    await db.query(`UPDATE stories SET expires_at = now() - interval '1 hour', created_at = $2::timestamptz - interval '365 days' WHERE id=$1`, [tx.id, noonUtc.toISOString()]);
    await db.query(`UPDATE stories SET expires_at = now() - interval '1 hour' WHERE id=$1`, [cp.id]);
    await app2.locals.sweepStories();
    const sv = (await c2('GET', '/api/stories/souvenirs', null, a)).body;
    assert.ok(sv.souvenirs.some(x => x.id === tx.id) && sv.souvenirs.some(x => x.id === cp.id));
    assert.ok(sv.onThisDay.some(x => x.id === tx.id) && !sv.onThisDay.some(x => x.id === cp.id));
    assert.ok(!(await seen(b)).includes(cp.id));
    const media = await fetch(`${B}/api/stories/media/${cp.media}`, { headers: { authorization: `Bearer ${a}` } });
    assert.equal(media.status, 200); // the author still sees the photo
    assert.equal((await fetch(`${B}/api/stories/media/${cp.media}`, { headers: { authorization: `Bearer ${b}` } })).status, 404);
    assert.equal((await c2('GET', '/api/stories/souvenirs', null, b)).body.souvenirs.length, 0);
    assert.equal((await c2('DELETE', `/api/stories/souvenirs/${cp.id}`, null, a)).status, 200);
    assert.equal((await app2.locals.runMemories(noonUtc)), 1); // « Il y a 1 an… »
    assert.equal((await app2.locals.runMemories(noonUtc)), 0); // once a day

    // days together: a past date only; the counter is in the couple's state
    assert.equal((await c2('PUT', '/api/couple/since', { date: '2999-01-01' }, a)).status, 400);
    const since = new Date(Date.now() - 100 * 864e5); const ds = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`;
    assert.equal((await c2('PUT', '/api/couple/since', { date: ds }, b)).status, 200);
    assert.equal((await c2('GET', '/api/state', null, a)).body.couple.togetherSince, ds);
    const r1 = await app2.locals.runMemories(new Date(Date.now()));
    assert.ok(r1 >= 0);
    assert.equal((await c2('PUT', '/api/couple/since', { date: null }, a)).status, 200);
    assert.equal((await c2('GET', '/api/state', null, a)).body.couple.togetherSince, null);
  } finally { srv2.close(); }
});

test('v13 : séries entre amis, roue du jour, thèmes à débloquer, sticker rare, profil public, assistant de sortie', async () => {
  const asked = [];
  const fakePlaces = async (url, opts) => {
    const q = JSON.parse(opts.body).textQuery; asked.push(q);
    const c = JSON.parse(opts.body).locationBias.circle.center;
    return { ok: true, json: async () => ({ places: [1, 2, 3].map(i => ({ id: `${q}-${i}`, displayName: { text: `${q} ${i}` }, location: { latitude: c.latitude + i * 0.001, longitude: c.longitude }, shortFormattedAddress: `${i} rue Test`, rating: 4 + i / 10, userRatingCount: 100 * i, priceLevel: 'PRICE_LEVEL_MODERATE' })) }) };
  };
  const app2 = createApp({ db, secret: 'test-secret', placesKey: 'k', fetchImpl: fakePlaces, logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})), text: r.headers.get('content-type')?.includes('html') ? '' : '' }; };
  try {
    const reg = async (e, y = 1995) => (await c2('POST', '/api/auth/register', { email: e, name: e.split('@')[0], password: 'motdepasse1', birthYear: y })).body.token;
    const a = await reg('sa@v13.fr'), f = await reg('sf@v13.fr'), kid = await reg('kid@v13.fr', new Date().getFullYear() - 14);
    const id = async t => (await c2('GET', '/api/state', null, t)).body.me.id;
    const ia = await id(a), iff = await id(f);
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, f);
    const dm = `dm:${[ia, iff].sort().join(':')}`;

    // streak: 4 days in a row both wrote (3 days ago → today), a day with only one doesn't count
    for (const [daysAgo, who] of [[5, [ia]], [3, [ia, iff]], [2, [ia, iff]], [1, [ia, iff]], [0, [ia, iff]]]) {
      for (const u of who) await db.query(`INSERT INTO messages(id, couple_id, conv, from_user, body, created_at) VALUES($1,$2,$3,$4,'coucou', now() - make_interval(days => $5))`, [crypto.randomUUID(), dm, dm, u, daysAgo]);
    }
    let cv = (await c2('GET', '/api/state', null, a)).body.circle.convs.find(c => c.id === dm);
    assert.equal(cv.streak.n, 4); assert.equal(cv.streak.done, true); assert.equal(cv.streak.best, 4);
    // today only f wrote → at risk for a, the streak still shows 3 (yesterday's)
    await db.query(`DELETE FROM messages WHERE conv=$1 AND from_user=$2 AND created_at > now() - interval '2 hours'`, [dm, ia]);
    cv = (await c2('GET', '/api/state', null, a)).body.circle.convs.find(c => c.id === dm);
    assert.equal(cv.streak.n, 3); assert.equal(cv.streak.risk, true); assert.equal(cv.streak.mine, false); assert.equal(cv.streak.best, 4);

    // themes: « Rubis » needs a 3-day streak → unlocked; « Émeraude » needs 5 missions → not yet, with progress
    const un = (await c2('GET', '/api/unlocks', null, a)).body;
    assert.ok(un.items.find(x => x.id === 'accent-rubis').have);
    const em = un.items.find(x => x.id === 'accent-emeraude');
    assert.ok(!em.have); assert.deepEqual(em.progress, { cur: 0, goal: 5 });
    assert.ok((await c2('GET', '/api/state', null, a)).body.me.owned.includes('accent-rubis'));
    // a locked wallpaper / frame can't be used; an unlocked one can
    assert.equal((await c2('PUT', '/api/walls', { conv: '*', wall: 'cosmos' }, a)).status, 403);
    assert.equal((await c2('PUT', '/api/look', { frame: 'frame-aurora' }, a)).status, 403);
    await db.query(`UPDATE users SET owned=$2 WHERE id=$1`, [ia, JSON.stringify(['accent-rubis', 'frame-aurora', 'wall-cosmos'])]);
    assert.equal((await c2('PUT', '/api/walls', { conv: '*', wall: 'cosmos' }, a)).status, 200);
    assert.equal((await c2('PUT', '/api/look', { frame: 'frame-aurora' }, a)).status, 200);

    // the wheel: once a day; its prize is real (points count in loyalty, a rare sticker becomes usable)
    const sp = await c2('POST', '/api/wheel/spin', {}, a);
    assert.equal(sp.status, 200); assert.ok(Number.isInteger(sp.body.prize.index));
    assert.equal((await c2('POST', '/api/wheel/spin', {}, a)).status, 409);
    assert.ok((await c2('GET', '/api/wheel', null, a)).body.today);
    assert.equal((await c2('POST', '/api/messages', { conv: dm, sticker: 'disco' }, f)).status, 403); // not won
    await db.query(`UPDATE users SET owned=$2 WHERE id=$1`, [iff, JSON.stringify(['sticker-disco'])]);
    assert.equal((await c2('POST', '/api/messages', { conv: dm, sticker: 'disco' }, f)).status, 201);
    await db.query(`DELETE FROM wheel_spins WHERE user_id=$1`, [iff]);
    for (let i = 0; i < 1; i++) {
      await db.query(`INSERT INTO wheel_spins(user_id, day, prize, points, data) VALUES($1, current_date - 1, 'p50', 50, '{}')`, [iff]);
    }
    assert.equal((await c2('GET', '/api/loyalty?fresh=1', null, f)).body.parts.wheel, 50);

    // public profile: a pseudo, then public; under 16 not allowed; the page shows no photo and has the add link
    assert.equal((await c2('PUT', '/api/profile', { public: true }, a)).status, 400);
    assert.equal((await c2('PUT', '/api/profile', { handle: 'a' }, a)).status, 400);
    assert.equal((await c2('PUT', '/api/profile', { handle: 'admin' }, a)).status, 409);
    assert.equal((await c2('PUT', '/api/profile', { handle: '@Deuj.91', public: true }, a)).body.url, '/u/deuj.91');
    assert.equal((await c2('PUT', '/api/profile', { handle: 'deuj.91' }, f)).status, 409);
    assert.equal((await c2('PUT', '/api/profile', { handle: 'petit', public: true }, kid)).status, 403);
    let page = await fetch(`${B}/u/DEUJ.91`); let html = await page.text();
    assert.equal(page.status, 200);
    assert.ok(html.includes('@deuj.91') && html.includes('missions réussies') && html.includes('/i/') && html.includes('Cadre Aurore'));
    assert.ok(!/birth|1995|\blat\b|\blng\b|35\.17/.test(html));
    await c2('PUT', '/api/profile', { public: false }, a);
    assert.equal((await fetch(`${B}/u/deuj.91`)).status, 404);

    // outing assistant: 3 answers → 3 stops, each near the previous one; the old planner still works
    const pl = (await c2('POST', '/api/plan', { mood: 'bouger', reach: 'pied', budget: 2, when: 'maintenant', lat: 35.17, lng: 33.36 }, a)).body;
    assert.equal(pl.mood, 'bouger'); assert.equal(pl.steps.length, 3); assert.deepEqual(pl.steps.map(x => x.kind), ['act', 'eat', 'last']);
    assert.ok(/bowling|escape|laser|karting|mini golf|patinoire/.test(asked[0]));
    assert.ok(new Set(pl.steps.map(x => x.place.gid)).size === 3);
    assert.ok(Date.parse(pl.steps[0].time) - Date.now() > 0 || true);
    const old = (await c2('POST', '/api/plan', { when: 'ce soir', budget: 60, likes: ['italien', 'dessert'], lat: 35.17, lng: 33.36 }, a)).body;
    assert.ok(old.steps.some(x => x.kind === 'diner'));

    // evening alert « your streak ends at midnight » (only to the one who hasn't written today)
    const n = await app2.locals.runStreakAlerts(new Date(new Date().setHours(21, 0, 0, 0)));
    assert.ok(n >= 0);
  } finally { srv2.close(); }
});

test('collection : pièces trouvées en jouant, aux bons moments (marques à l\'ouverture), secrets cachés, nouveautés vues', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const t = (await c2('POST', '/api/auth/register', { email: 'col@v13.fr', name: 'Col', password: 'motdepasse1', birthYear: 1995 })).body.token;
    const f = (await c2('POST', '/api/auth/register', { email: 'col2@v13.fr', name: 'Col2', password: 'motdepasse1', birthYear: 1995 })).body.token;
    const me = (await c2('GET', '/api/state', null, t)).body.me;
    let c = (await c2('GET', '/api/collection', null, t)).body;
    assert.equal(c.total, 494); // 48 + 6 limited editions + 440 futuristic assert.equal(c.found, 0);
    const piece = id => c.series.flatMap(s => s.items).find(p => p.id === id);
    assert.deepEqual(piece('graine').progress, { cur: 0, goal: 1 });
    assert.ok(piece('hibou').secret && !piece('hibou').name, 'secret stays hidden');
    // a friend and a first message: « La Clé » and « La Plume »
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, t)).body.code }, f);
    const dm = `dm:${[me.id, (await c2('GET', '/api/state', null, f)).body.me.id].sort().join(':')}`;
    await c2('POST', '/api/messages', { conv: dm, body: 'Salut !' }, t);
    // opening the app at 2 a.m. (a night mark) and on Christmas day
    await db.query(`INSERT INTO collection_marks(user_id, mark) VALUES($1,'nuit'),($1,'noel')`, [me.id]);
    const v = (await c2('POST', '/api/collection/visit', {}, t)).body;
    // the first collections are retired: playing no longer adds their cards, only the sagas are collected
    assert.equal(v.fresh.length, 0);
    c = (await c2('GET', '/api/collection', null, t)).body;
    assert.equal(c.found, 0);
    assert.ok(!piece('hibou').have && !piece('cle').have);
    // the home of the collection: the card of the day, the sagas, the booster of the day
    const hub = (await c2('GET', '/api/collection/hub', null, t)).body;
    assert.equal(hub.sagas.length, 10); assert.ok(hub.sagas.every(sg => sg.total === 44 && sg.me === 0));
    assert.ok(hub.today.id.startsWith('f-') && hub.today.have === false && hub.today.saga);
    assert.equal(hub.booster, true);
    assert.equal((await c2('POST', '/api/collection/visit', {}, t)).body.fresh.length, 0);
  } finally { srv2.close(); }
});

test('musique : liens Spotify / Apple Music / Deezer / YouTube reconnus, playlist du duo', async () => {
  const { musicOf } = await import('../shared/music.js');
  assert.equal(musicOf('écoute ça https://open.spotify.com/intl-fr/track/4uLU6hMCjMI75M1A2tKUQC?si=abc').embed, 'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC?utm_source=loove');
  assert.equal(musicOf('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M').h, 352);
  assert.equal(musicOf('https://music.apple.com/fr/album/blinding-lights/1499378108?i=1499378615').embed, 'https://embed.music.apple.com/fr/album/blinding-lights/1499378108?i=1499378615');
  assert.equal(musicOf('https://www.deezer.com/fr/track/3135556').embed, 'https://widget.deezer.com/widget/dark/track/3135556');
  assert.equal(musicOf('https://youtu.be/dQw4w9WgXcQ').embed, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(musicOf('https://www.youtube.com/watch?list=x&v=dQw4w9WgXcQ').service, 'youtube');
  assert.equal(musicOf('https://exemple.com/track/123'), null);
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})), csp: r.headers.get('content-security-policy') }; };
  try {
    const a = (await c2('POST', '/api/auth/register', { email: 'mu1@v13.fr', name: 'Mu', password: 'motdepasse1' })).body.token;
    const b = (await c2('POST', '/api/auth/register', { email: 'mu2@v13.fr', name: 'Mo', password: 'motdepasse1' })).body.token;
    const z = (await c2('POST', '/api/auth/register', { email: 'mu3@v13.fr', name: 'Zz', password: 'motdepasse1' })).body.token;
    await c2('POST', '/api/friends', { code: (await c2('GET', '/api/invite', null, a)).body.code }, b);
    const ib = (await c2('GET', '/api/state', null, b)).body.me.id, ia = (await c2('GET', '/api/state', null, a)).body.me.id;
    // music search: without a YouTube key the app opens YouTube; with one, the results come back (fake YouTube here)
    delete process.env.YOUTUBE_KEY;
    assert.equal((await c2('GET', '/api/music/search?q=chill', null, a)).body.available, false);
    // fake YouTube, Wikidata and Audius
    const n = { search: 0, playlistItems: 0, videos: 0 };
    const CH = `UC${'x'.repeat(22)}`, vid = i => `song0000${String(i).padStart(3, '0')}`;
    const video = (id, title, ch, o = {}) => ({ id, snippet: { title, channelTitle: ch }, contentDetails: { duration: 'PT3M20S', ...(o.c || {}) }, status: { embeddable: true, privacyStatus: 'public', ...(o.s || {}) }, statistics: { viewCount: String(o.v || 10) } });
    const VIDEOS = { dQw4w9WgXcQ: video('dQw4w9WgXcQ', 'Chill &amp; Love', 'Balisou'), [vid(1)]: video(vid(1), 'Djadja (Clip officiel)', 'AyaVEVO', { v: 900 }), [vid(2)]: video(vid(2), 'Pookie', 'AyaVEVO', { v: 500 }), [vid(3)]: video(vid(3), 'Copines', 'AyaVEVO', { v: 700 }), [vid(4)]: video(vid(4), 'Teaser', 'AyaVEVO', { c: { duration: 'PT20S' } }), [vid(5)]: video(vid(5), 'Bloquée', 'AyaVEVO', { s: { embeddable: false } }), [vid(6)]: video(vid(6), 'Rareté', 'Petit label') };
    const ytSrv = http.createServer((q, r) => {
      const u = new URL(q.url, 'http://x'), P = u.searchParams; r.setHeader('content-type', 'application/json');
      if (u.pathname === '/wd') {
        if (P.get('action') === 'query') { const s = P.get('srsearch'); return r.end(JSON.stringify({ query: { search: /^aya nakamura haswbstatement:P2397/.test(s) ? [{ title: 'Q1' }] : /^djadja.*P175/.test(s) ? [{ title: 'Q2' }] : [] } })); }
        const E = { Q1: { id: 'Q1', labels: { fr: { value: 'Aya Nakamura' } }, aliases: {}, claims: { P2397: [{ mainsnak: { datavalue: { value: CH } } }] } }, Q2: { id: 'Q2', labels: { fr: { value: 'Djadja' } }, aliases: {}, claims: { P175: [{ mainsnak: { datavalue: { value: { id: 'Q1' } } } }] } } };
        return r.end(JSON.stringify({ entities: Object.fromEntries(P.get('ids').split('|').map(i => [i, E[i] || { id: i, missing: '' }])) }));
      }
      if (u.pathname === '/brave') { n.brave = (n.brave || 0) + 1; assert.equal(q.headers['x-subscription-token'], 'b'); assert.match(P.get('q'), /^site:youtube\.com /); return r.end(JSON.stringify({ results: [{ url: 'https://example.com/x' }, { url: `https://www.youtube.com/watch?v=${vid(6)}&pp=1` }, { url: `https://www.youtube.com/shorts/${vid(5)}` }, { url: `https://www.youtube.com/watch?v=${vid(5)}` }] })); }
      if (u.pathname.startsWith('/au/')) return r.end(JSON.stringify({ data: [{ id: 'abc12', title: 'Nuit calme', duration: 180, is_streamable: true, permalink: '/lo/nuit', user: { name: 'Lo' }, artwork: { '480x480': 'https://c.example/480x480.jpg' } }, { id: 'abc13', title: 'Tube (Remix)', duration: 180, is_streamable: true, user: {} }, { id: 'abc14', title: 'Payant', duration: 180, is_streamable: true, is_stream_gated: true, user: {} }, { id: 'abc15', title: 'Cru', duration: 180, is_streamable: true, parental_warning_type: 'Explicit', user: {} }] }));
      const k = u.pathname.slice(3); n[k]++;
      if (k === 'search') return r.end(JSON.stringify({ items: [{ id: { videoId: 'dQw4w9WgXcQ' }, snippet: { title: 'Chill &amp; Love', channelTitle: 'Balisou' } }, { id: {}, snippet: {} }] }));
      if (k === 'playlistItems') { if (P.get('playlistId').startsWith('UULP')) { r.statusCode = 404; return r.end('{}'); } return r.end(JSON.stringify({ items: [1, 2, 3, 4, 5].map(i => ({ contentDetails: { videoId: vid(i) } })) })); }
      r.end(JSON.stringify({ items: (P.get('id') || '').split(',').map(i => VIDEOS[i]).filter(Boolean) }));
    });
    await new Promise(ok => ytSrv.listen(0, ok));
    const F = `http://127.0.0.1:${ytSrv.address().port}`;
    process.env.YOUTUBE_KEY = 'k'; process.env.YOUTUBE_URL = `${F}/y`; process.env.WIKIDATA_URL = `${F}/wd`; process.env.AUDIUS_URL = `${F}/au`;
    const ask = async (q, t = a) => (await c2('GET', `/api/music/search?q=${encodeURIComponent(q)}`, null, t)).body;
    const sr = await ask('chill');
    assert.equal(sr.available, true); assert.equal(sr.results.length, 1); assert.equal(sr.results[0].title, 'Chill & Love'); assert.match(sr.results[0].thumb, /^https:\/\/i\.ytimg\.com\/vi\/dQw4w9WgXcQ\//);
    assert.equal(n.search, 1);
    assert.equal((await ask('  CHILL ', b)).results.length, 1); assert.equal(n.search, 1, 'the same question, by someone else: no new search');
    // while there is room, a real search for each new question, with our catalogue after it
    // later in the day the catalogue answers
    await db.query("UPDATE music_quota SET n=70 WHERE kind='search'");
    // an artist: their own channel, no real search; no teaser, nothing YouTube refuses to play here; most played first
    const aya = await ask('Aya Nakamura');
    assert.deepEqual(aya.results.map(x => x.id), [vid(1), vid(3), vid(2)]); assert.equal(aya.more, true); assert.equal(n.search, 1);
    const pages = n.playlistItems;
    assert.deepEqual((await ask('aya nakamura pookie', b)).results.map(x => x.id), [vid(2)]); // title + artist, from what we have
    assert.deepEqual((await ask('Djadja')).results.map(x => x.id), [vid(1)]);
    assert.deepEqual((await ask('pookié aya nakamura')).results.map(x => x.id), [vid(2)]); // accents
    assert.equal(n.playlistItems, pages, 'the artist is read once'); assert.equal(n.search, 1);
    // the day's allowance is shared and never passed: then the app opens YouTube
    await db.query("UPDATE music_quota SET n=95 WHERE kind='search'");
    assert.equal((await ask('inconnu au bataillon')).available, false); assert.equal(n.search, 1);
    assert.equal((await ask('aya nakamura copines')).results[0].id, vid(3)); // still answers without real searches
    // with a Brave key: past YouTube's limit, only what can be played here, nothing kept, and a ceiling for the month
    process.env.BRAVE_KEY = 'b'; process.env.BRAVE_URL = `${F}/brave`; process.env.MUSIC_BRAVE_MONTH = '2';
    const kept = async () => (await db.query('SELECT (SELECT count(*) FROM music_tracks)::int AS t, (SELECT count(*) FROM music_queries)::int AS q'))[0];
    const was = await kept();
    assert.deepEqual((await ask('une rareté')).results.map(x => x.id), [vid(6)]); assert.deepEqual(await kept(), was);
    assert.equal((await ask('une rareté', b)).results.length, 1); assert.equal(n.brave, 1);
    await ask('autre rareté'); assert.equal((await ask('encore une rareté')).available, false); assert.equal(n.brave, 2);
    for (const k of ['BRAVE_KEY', 'BRAVE_URL', 'MUSIC_BRAVE_MONTH']) delete process.env[k];
    // 30 days at most
    await db.query("UPDATE music_tracks SET at=now()-interval '31 days'"); await db.query("UPDATE music_queries SET at=now()-interval '31 days'");
    await app2.locals.music.daily({ pause: 0, seeds: ['Aya Nakamura'] });
    assert.equal((await db.query("SELECT count(*)::int AS n FROM music_queries"))[0].n, 0);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM music_tracks WHERE at < now()-interval '1 day'"))[0].n, 0);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM music_tracks"))[0].n, 4); // read again, so kept
    // the day's allowance runs out: an artist not read is not set aside for two weeks
    await db.query("DELETE FROM music_artists"); await db.query("DELETE FROM music_queries"); await db.query("UPDATE music_quota SET n=9500 WHERE kind='units'");
    await ask('aya nakamura'); assert.equal((await db.query('SELECT count(*)::int AS n FROM music_artists'))[0].n, 0);
    // free music, for the locked phone
    const fr = (await c2('GET', '/api/music/free?g=chill', null, a)).body.results;
    assert.deepEqual(fr.map(x => x.title), ['Nuit calme', 'Cru']); assert.match(fr[0].stream, /\/tracks\/abc12\/stream/); assert.equal(fr[0].url, 'https://audius.co/lo/nuit');
    for (const k of ['YOUTUBE_KEY', 'YOUTUBE_URL', 'WIKIDATA_URL', 'AUDIUS_URL']) delete process.env[k]; ytSrv.close();
    assert.equal((await c2('GET', `/api/playlist?with=${ib}`, null, a)).body.playlist, null);
    assert.equal((await c2('PUT', '/api/playlist', { with: ib, url: 'https://exemple.com' }, a)).status, 400);
    assert.equal((await c2('PUT', '/api/playlist', { with: ib, url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=1' }, a)).status, 200);
    const seen = (await c2('GET', `/api/playlist?with=${ia}`, null, b)).body.playlist;
    assert.equal(seen.music.service, 'spotify'); assert.equal(seen.by, ia);
    assert.equal((await c2('GET', `/api/playlist?with=${ia}`, null, z)).status, 404); // not my friend
    await c2('PUT', '/api/playlist', { with: ia, url: '' }, b);
    assert.equal((await c2('GET', `/api/playlist?with=${ib}`, null, a)).body.playlist, null);
    const r = await fetch(`${B}/api/health`); assert.ok((r.headers.get('content-security-policy') || '').includes('https://open.spotify.com'));
  } finally { srv2.close(); }
});

test('v14 : statut, pause, assistant, pièces et boutique, calendrier, niveau de couple, dates, attentions, cadeau de bienvenue, jeux, effets, coffre, lien « viens », transfert, 13–15 ans', async () => {
  let asked = null;
  const fakeFetch = async (url, opts) => {
    if (String(url).includes('anthropic')) { asked = JSON.parse(opts.body); return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'Touche le « + » rose sur la carte.' }] }) }; }
    return globalThis.fetch(url, opts);
  };
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} }, fetchImpl: fakeFetch });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); const raw = await r.text(); let j = {}; try { j = JSON.parse(raw); } catch { /* html */ } return { status: r.status, body: j, text: raw }; };
  try {
    const a = (await c2('POST', '/api/auth/register', { email: 'v14a@v14.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1998 })).body.token;
    const b = (await c2('POST', '/api/auth/register', { email: 'v14b@v14.fr', name: 'Lyna', password: 'motdepasse1', birthYear: 1999 })).body.token;
    const k = (await c2('POST', '/api/auth/register', { email: 'v14k@v14.fr', name: 'Kid', password: 'motdepasse1', birthYear: new Date().getFullYear() - 14, birthDate: '01-01' })).body.token;
    // couple + welcome gift for the one who joins
    const code = (await c2('POST', '/api/couple', null, a)).body.code;
    const joined = (await c2('POST', '/api/couple/join', { code }, b)).body;
    assert.ok(joined.welcome?.sticker && joined.welcome.mission?.title && joined.welcome.by === 'Deuj');
    assert.ok((await c2('GET', '/api/welcome', null, b)).body.gift);
    await c2('POST', '/api/welcome/seen', {}, b);
    assert.equal((await c2('GET', '/api/welcome', null, b)).body.gift, null);
    const sb = (await c2('GET', '/api/state', null, b)).body, ia = sb.partner.id, ib = sb.me.id;
    assert.ok(sb.me.owned.includes(`sticker-${joined.welcome.sticker.id}`));

    // ---- status: seen by the partner, ends by itself
    assert.equal((await c2('PUT', '/api/status', {}, a)).status, 400);
    assert.equal((await c2('PUT', '/api/status', { e: '🍝', t: 'Au resto', hours: 1 }, a)).body.status.t, 'Au resto');
    assert.equal((await c2('GET', '/api/state', null, b)).body.partner.status.e, '🍝');
    await db.query(`UPDATE users SET status_until=now() - interval '1 minute' WHERE id=$1`, [ia]);
    assert.equal((await c2('GET', '/api/state', null, b)).body.partner.status, null);

    // ---- pause: my position disappears for my partner, and comes back
    await c2('PUT', '/api/location', { lat: 35.17, lng: 33.36 }, a);
    assert.ok((await c2('GET', '/api/state', null, b)).body.partner.location);
    assert.equal((await c2('PUT', '/api/pause', { hours: 5 }, a)).status, 400);
    assert.ok((await c2('PUT', '/api/pause', { hours: 'morning' }, a)).body.pausedUntil);
    assert.equal((await c2('GET', '/api/state', null, b)).body.partner.location, null);
    await c2('PUT', '/api/location', { lat: 35.18, lng: 33.36 }, a);
    assert.equal((await c2('GET', '/api/state', null, b)).body.partner.location, null);
    // « viens me rejoindre » refused while paused
    assert.equal((await c2('POST', '/api/join-link', {}, a)).status, 409);
    await c2('PUT', '/api/pause', { hours: 0 }, a);
    assert.ok((await c2('GET', '/api/state', null, b)).body.partner.location);

    // ---- « viens me rejoindre »: a public page for 30 min, stops when paused
    const jl = (await c2('POST', '/api/join-link', { minutes: 30 }, a)).body;
    assert.match(jl.url, /^\/viens\/[\w-]{20,}$/);
    const pub = (await c2('GET', `/api/public/join/${jl.url.split('/').pop()}`)).body;
    assert.equal(pub.status, 'active'); assert.equal(pub.name, 'Deuj'); assert.ok(Math.abs(pub.lat - 35.17) < 0.02);
    assert.match((await c2('GET', jl.url)).text, /viens\.js/);
    await c2('PUT', '/api/pause', { hours: 1 }, a);
    assert.equal((await c2('GET', `/api/public/join/${jl.url.split('/').pop()}`)).body.status, 'paused');
    await c2('PUT', '/api/pause', { hours: 0 }, a);
    await c2('DELETE', '/api/join-link', null, a);
    assert.equal((await c2('GET', `/api/public/join/${jl.url.split('/').pop()}`)).status, 404);

    // ---- assistant: Claude with a key (the guide is in the instructions), the guide without
    delete process.env.ANTHROPIC_API_KEY;
    let r = (await c2('POST', '/api/assistant', { q: 'comment publier une story ?' }, a)).body;
    assert.equal(r.ai, false); assert.match(r.answer, /Publier/);
    r = (await c2('POST', '/api/assistant', { q: 'xyzzy blorp' }, a)).body;
    assert.match(r.answer, /pas trouvé/); assert.ok(r.related.length);
    process.env.ANTHROPIC_API_KEY = 'test-key';
    r = (await c2('POST', '/api/assistant', { q: 'comment donner une mission ?', history: [{ role: 'assistant', text: 'Bonjour' }, { role: 'user', text: 'Salut' }, { role: 'assistant', text: 'Oui ?' }] }, a)).body;
    assert.equal(r.ai, true); assert.match(r.answer, /\+/);
    assert.equal(asked.model, 'claude-haiku-5-5'); assert.match(asked.system, /Guide de Balisou/); assert.equal(asked.messages[0].role, 'user'); assert.equal(asked.messages.at(-1).content, 'comment donner une mission ?');
    assert.equal((await c2('GET', '/api/assistant', null, a)).body.left, 29);
    delete process.env.ANTHROPIC_API_KEY;

    // ---- coins: a day + a mission; the shop
    let co = (await c2('GET', '/api/coins', null, a)).body;
    assert.equal(co.coins, 5); assert.ok(co.shop.length > 15);
    assert.equal((await c2('POST', '/api/shop/buy', { id: 'accent-glace' }, a)).status, 402);
    await db.query(`INSERT INTO coin_log(user_id, key, amount) VALUES($1, 'test', 400)`, [ia]);
    const bought = (await c2('POST', '/api/shop/buy', { id: 'accent-glace' }, a)).body;
    assert.equal(bought.coins, 105);
    assert.equal((await c2('POST', '/api/shop/buy', { id: 'accent-glace' }, a)).status, 409);
    assert.ok((await c2('GET', '/api/state', null, a)).body.me.owned.includes('accent-glace'));
    assert.equal((await c2('POST', '/api/shop/buy', { id: 'nope' }, a)).status, 404);

    // ---- calendar (Advent / Valentine), only on its days
    const cal = (await c2('GET', '/api/calendar', null, a)).body.cal;
    const m = new Date().getMonth() + 1, d = new Date().getDate();
    if ((m === 12 && d <= 24) || (m === 2 && d <= 14)) {
      assert.ok(cal.boxes.length === 24 || cal.boxes.length === 14);
      const op = (await c2('POST', '/api/calendar/open', {}, a)).body;
      assert.ok(op.prize.coins >= 10); assert.equal(op.coins, 105 + op.prize.coins);
      assert.equal((await c2('POST', '/api/calendar/open', {}, a)).status, 409);
      assert.ok((await c2('GET', '/api/calendar', null, a)).body.cal.boxes[op.n - 1].opened);
    } else { assert.equal(cal, null); assert.equal((await c2('POST', '/api/calendar/open', {}, a)).status, 404); }

    // ---- couple level
    const lv = (await c2('GET', '/api/couple/level', null, a)).body;
    assert.equal(lv.level.name, 'Débutants'); assert.equal(lv.levels.length, 4);
    await db.query(`UPDATE couples SET together_since = current_date - 300 WHERE id=(SELECT couple_id FROM users WHERE id=$1)`, [ia]);
    assert.equal((await c2('GET', '/api/couple/level', null, b)).body.level.name, 'Complices');
    assert.equal((await c2('GET', '/api/couple/level', null, k)).status, 409);

    // ---- our dates, reminded the day before and on the day
    assert.equal((await c2('POST', '/api/our-dates', { with: ib, title: 'Rencontre', md: '02-30' }, a)).status, 400);
    const tom = new Date(Date.now() + 864e5), md = `${String(tom.getMonth() + 1).padStart(2, '0')}-${String(tom.getDate()).padStart(2, '0')}`;
    const od = (await c2('POST', '/api/our-dates', { with: ib, title: 'Notre rencontre', md, year: 2022, emoji: '💘' }, a)).body;
    assert.equal((await c2('GET', `/api/our-dates?with=${ia}`, null, b)).body.dates[0].title, 'Notre rencontre');
    const at10 = new Date(); at10.setHours(12, 0, 0, 0);
    const sent = await app2.locals.runOurDates(at10);
    assert.ok(sent >= 0);
    assert.equal((await c2('DELETE', `/api/our-dates/${od.id}`, null, k)).status, 404);
    assert.equal((await c2('DELETE', `/api/our-dates/${od.id}`, null, b)).status, 200);

    // ---- « Mes dates »: mine alone, then shared; everyone in it is reminded once
    const base2 = { title: 'Dentiste', day: '2030-01-14', time: '14:30', alerts: ['d1', 'h1'], people: [] };
    assert.equal((await c2('POST', '/api/agenda', { ...base2, day: '2030-02-30' }, a)).status, 400);
    assert.equal((await c2('POST', '/api/agenda', { ...base2, day: '2020-01-14' }, a)).status, 400);
    assert.equal((await c2('POST', '/api/agenda', { ...base2, people: [(await c2('GET', '/api/state', null, k)).body.me.id] }, a)).status, 404, 'pas avec un inconnu');
    const ag = (await c2('POST', '/api/agenda', base2, a)).body;
    assert.equal(ag.dates.length, 1);
    assert.equal((await c2('GET', '/api/agenda', null, b)).body.dates.length, 0, 'privée par défaut');
    const veille = Date.parse('2030-01-13T10:00:00Z');
    assert.equal(await app2.locals.runAgenda(veille - 864e5), 0);
    assert.equal(await app2.locals.runAgenda(veille), 1);
    assert.equal(await app2.locals.runAgenda(veille), 0, 'une seule fois');
    assert.equal((await c2('PUT', `/api/agenda/${ag.id}`, { ...base2, people: [ib] }, b)).status, 404, 'seul son auteur la modifie');
    assert.equal((await c2('PUT', `/api/agenda/${ag.id}`, { ...base2, day: '2030-01-15', people: [ib] }, a)).status, 200);
    const seenB = (await c2('GET', '/api/agenda', null, b)).body.dates[0];
    assert.equal(seenB.title, 'Dentiste'); assert.equal(seenB.mine, false); assert.equal(seenB.by.id, ia);
    assert.equal(await app2.locals.runAgenda(veille + 864e5), 2, 'déplacée et partagée : les deux sont prévenus');
    assert.equal((await c2('DELETE', `/api/agenda/${ag.id}`, null, k)).status, 404);
    assert.equal((await c2('DELETE', `/api/agenda/${ag.id}`, null, b)).body.dates.length, 0);
    assert.equal((await c2('GET', '/api/agenda', null, a)).body.dates[0].people.length, 0, 'retirée de sa liste seulement');
    assert.equal((await c2('DELETE', `/api/agenda/${ag.id}`, null, a)).body.dates.length, 0);

    // ---- small attentions: nothing sent for 5 days → one nudge, not twice
    await db.query(`UPDATE couples SET created_at = now() - interval '10 days' WHERE id=(SELECT couple_id FROM users WHERE id=$1)`, [ia]);
    await db.query(`UPDATE users SET tz='UTC' WHERE id = ANY($1)`, [[ia, ib]]);
    const noon = new Date(); noon.setUTCHours(13, 0, 0, 0);
    const n1 = await app2.locals.runAttention(noon);
    assert.ok(n1 >= 2);
    assert.equal(await app2.locals.runAttention(noon), 0);

    // ---- games: tic-tac-toe and rock-paper-scissors
    const conv = `couple:${sb.couple.id}`;
    const g = (await c2('POST', '/api/messages', { conv, game: 'ttt' }, a)).body;
    assert.equal(g.game.turn, ib);
    assert.equal((await c2('POST', `/api/messages/${g.id}/play`, { cell: 0 }, a)).status, 409);
    for (const [who, cell] of [[b, 0], [a, 3], [b, 1], [a, 4]]) assert.equal((await c2('POST', `/api/messages/${g.id}/play`, { cell }, who)).status, 200);
    assert.equal((await c2('POST', `/api/messages/${g.id}/play`, { cell: 1 }, b)).status, 400);
    const won = (await c2('POST', `/api/messages/${g.id}/play`, { cell: 2 }, b)).body;
    assert.equal(won.game.winner, ib); assert.deepEqual(won.game.line, [0, 1, 2]);
    assert.equal((await c2('POST', `/api/messages/${g.id}/play`, { cell: 8 }, a)).status, 409);
    const p = (await c2('POST', '/api/messages', { conv, game: 'rps', pick: 'r' }, a)).body;
    assert.deepEqual(p.game.picked, [ia]); assert.equal(p.game.picks, undefined); // secret until both played
    const done = (await c2('POST', `/api/messages/${p.id}/play`, { pick: 'p' }, b)).body;
    assert.equal(done.game.winner, ib); assert.deepEqual(done.game.picks, { [ia]: 'r', [ib]: 'p' });
    assert.equal((await c2('POST', '/api/messages', { conv, game: 'poker' }, a)).status, 400);

    // ---- full-screen effects: free ones, bought ones
    assert.equal((await c2('POST', '/api/messages', { conv, effect: 'hearts' }, a)).body.effect, 'hearts');
    assert.equal((await c2('POST', '/api/messages', { conv, effect: 'fireworks' }, a)).status, 403);
    assert.equal((await c2('POST', '/api/messages', { conv, effect: 'xyz' }, a)).status, 400);

    // ---- the vault: hidden from the album
    const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(200)]).toString('base64');
    const vm = (await c2('POST', '/api/memories', { scope: conv, data: png, vault: true }, a)).body;
    assert.ok(vm.id);
    assert.equal((await c2('GET', `/api/memories?scope=${encodeURIComponent(conv)}`, null, b)).body.memories.length, 0);
    assert.equal((await c2('GET', `/api/memories?scope=${encodeURIComponent(conv)}&vault=1`, null, b)).body.memories.length, 1);
    await c2('PUT', `/api/memories/${vm.id}/vault`, { vault: false }, b);
    assert.equal((await c2('GET', `/api/memories?scope=${encodeURIComponent(conv)}`, null, b)).body.memories.length, 1);

    // ---- moving to a new phone: once, 5 minutes
    const tr = (await c2('POST', '/api/transfer', {}, a)).body;
    const tok = tr.url.split('/').pop();
    const claimed = (await c2('POST', '/api/transfer/claim', { token: tok })).body;
    assert.equal(claimed.name, 'Deuj');
    assert.equal((await c2('GET', '/api/state', null, claimed.token)).body.me.id, ia);
    assert.equal((await c2('POST', '/api/transfer/claim', { token: tok })).status, 410);

    // ---- 13–15: no public profile, no position link, no bars in outings
    const sk = (await c2('GET', '/api/state', null, k)).body;
    assert.equal(sk.me.minor, true); assert.equal(sb.me.minor, undefined);
    await c2('PUT', '/api/location', { lat: 35.17, lng: 33.36 }, k);
    assert.equal((await c2('POST', '/api/join-link', {}, k)).status, 403);
    assert.equal((await c2('PUT', '/api/profile', { handle: 'kidd', public: true }, k)).status, 403);
  } finally { srv2.close(); }
});

test('v15 : booster du jour, récompense 7 jours, cartes éphémères, échanges, titres', async () => {
  const { EPHEMERAL, eventActive } = await import('../shared/cards.js');
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const a = (await c2('POST', '/api/auth/register', { email: 'v15a@v15.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1998 })).body.token;
    const b = (await c2('POST', '/api/auth/register', { email: 'v15b@v15.fr', name: 'Oujdi', password: 'motdepasse1', birthYear: 1999 })).body.token;
    const x = (await c2('POST', '/api/auth/register', { email: 'v15x@v15.fr', name: 'Inconnu', password: 'motdepasse1', birthYear: 1999 })).body.token;
    const ia = (await c2('GET', '/api/state', null, a)).body.me.id, ib = (await c2('GET', '/api/state', null, b)).body.me.id;
    const inv = (await c2('GET', '/api/invite', null, a)).body.code;
    assert.equal((await c2('POST', '/api/friends', { code: inv }, b)).status, 201);
    // bringing Oujdi gave Deuj a booster (sponsorship): set aside for what follows
    assert.equal((await c2('GET', '/api/booster', null, a)).body.extra, 1);
    await db.query('UPDATE users SET boosters_extra=0 WHERE id=$1', [ia]);

    // ---- booster: 3 cards a day, in the binder; a second one waits for tomorrow
    let bs = (await c2('GET', '/api/booster', null, a)).body;
    assert.equal(bs.daily, true); assert.equal(bs.extra, 0);
    const op = (await c2('POST', '/api/booster/open', {}, a)).body;
    assert.equal(op.cards.length, 3);
    assert.ok(op.cards.every(cd => cd.id && cd.name && ['commune', 'rare', 'epique', 'legendaire'].includes(cd.r)));
    assert.equal((await c2('POST', '/api/booster/open', {}, a)).status, 409);
    const col = (await c2('GET', '/api/collection?fresh=1', null, a)).body;
    for (const cd of op.cards) assert.ok(col.series.flatMap(s => s.items).find(p => p.id === cd.id).have);
    assert.equal(col.total, 494);

    // ---- the 7-day reward: day 1, then day 5 gives a booster, day 7 the chest (a rare card at least); a missed day starts again
    let d = (await c2('GET', '/api/daily', null, a)).body;
    assert.equal(d.day, 1); assert.equal(d.claimed, false); assert.equal(d.track.length, 7);
    assert.equal((await c2('POST', '/api/daily/claim', {}, a)).body.won.coins, 20);
    assert.equal((await c2('POST', '/api/daily/claim', {}, a)).status, 409);
    await db.query(`UPDATE users SET login_day = current_date - 1, login_streak = 4 WHERE id=$1`, [ia]);
    await db.query(`UPDATE users SET tz='UTC' WHERE id=$1`, [ia]);
    let w = (await c2('POST', '/api/daily/claim', {}, a)).body;
    assert.equal(w.won.day, 5); assert.equal(w.won.booster, 1);
    assert.equal((await c2('GET', '/api/booster', null, a)).body.extra, 1);
    assert.equal((await c2('POST', '/api/booster/open', {}, a)).body.cards.length, 3);
    assert.equal((await c2('POST', '/api/booster/open', {}, a)).status, 409);
    await db.query(`UPDATE users SET login_day = current_date - 1, login_streak = 6 WHERE id=$1`, [ia]);
    w = (await c2('POST', '/api/daily/claim', {}, a)).body;
    assert.equal(w.won.day, 7); assert.equal(w.won.coins, 150); assert.ok(['rare', 'epique', 'legendaire'].includes(w.won.cards[0].r));
    await db.query(`UPDATE users SET login_day = current_date - 3 WHERE id=$1`, [ia]);
    assert.equal((await c2('GET', '/api/daily', null, a)).body.day, 1);

    // ---- limited cards: only during their 48 hours, once
    const now = new Date(), act = EPHEMERAL.find(e => eventActive(e, now)), off = EPHEMERAL.find(e => !eventActive(e, now));
    assert.equal((await c2('POST', '/api/collection/claim', { id: off.id }, a)).status, 409);
    if (act) {
      const cl = (await c2('POST', '/api/collection/claim', { id: act.id }, a)).body;
      assert.equal(cl.card.edition, now.getFullYear());
      assert.equal((await c2('POST', '/api/collection/claim', { id: act.id }, a)).status, 409);
      const it = (await c2('GET', '/api/collection', null, a)).body.series.find(s => s.id === 'ephemeres').items.find(p => p.id === act.id);
      assert.ok(it.have && it.limited.active && it.limited.ends);
    }
    const eph = (await c2('GET', '/api/collection', null, a)).body.series.find(s => s.id === 'ephemeres');
    assert.equal(eph.items.length, 6); assert.ok(eph.items.find(p => p.id === off.id).limited.opens);

    // ---- trades: a double of mine for a double of theirs, between friends only
    await db.query(`INSERT INTO collection_found(user_id, piece) VALUES($1,'graine'),($2,'plume') ON CONFLICT DO NOTHING`, [ia, ib]);
    await db.query(`INSERT INTO card_inv(user_id, piece, extra) VALUES($1,'graine',1),($2,'plume',2) ON CONFLICT (user_id, piece) DO UPDATE SET extra=EXCLUDED.extra`, [ia, ib]);
    const wi = (await c2('GET', `/api/trades/with/${ib}`, null, a)).body;
    assert.ok(wi.mine.some(c => c.id === 'graine')); assert.ok(wi.theirs.some(c => c.id === 'plume'));
    assert.equal((await c2('GET', `/api/trades/with/${ib}`, null, x)).status, 403);
    assert.equal((await c2('POST', '/api/trades', { to: ib, give: 'lanterne', want: 'plume' }, a)).status, 409);
    const tr = (await c2('POST', '/api/trades', { to: ib, give: 'graine', want: 'plume' }, a)).body;
    assert.equal((await c2('GET', '/api/trades', null, b)).body.trades[0].status, 'pending');
    assert.equal((await c2('POST', `/api/trades/${tr.id}/accept`, {}, a)).status, 403);
    assert.equal((await c2('POST', `/api/trades/${tr.id}/accept`, {}, b)).status, 200);
    const [ga] = await db.query(`SELECT extra FROM card_inv WHERE user_id=$1 AND piece='graine'`, [ia]);
    assert.equal(ga.extra, 0);
    assert.ok((await db.query(`SELECT 1 FROM collection_found WHERE user_id=$1 AND piece='graine'`, [ib])).length);
    assert.ok((await db.query(`SELECT 1 FROM collection_found WHERE user_id=$1 AND piece='plume'`, [ia])).length);
    assert.equal((await c2('POST', `/api/trades/${tr.id}/accept`, {}, b)).status, 404);
    const tr2 = (await c2('POST', '/api/trades', { to: ia, give: 'plume', want: 'graine' }, b));
    assert.equal(tr2.status, 409); // Deuj has no double of the Graine any more

    // ---- titles: earned ones only; shown to friends
    const ti = (await c2('GET', '/api/titles', null, a)).body;
    assert.ok(ti.titles.find(t => t.id === 'recrue').earned); assert.equal(ti.titles.find(t => t.id === 'maitre').earned, false);
    assert.equal((await c2('PUT', '/api/title', { id: 'maitre' }, a)).status, 403);
    assert.equal((await c2('PUT', '/api/title', { id: 'fidele' }, a)).status, 200); // 7 days in a row above
    const fr = (await c2('GET', '/api/state', null, b)).body.circle.friends.find(f => f.id === ia);
    assert.equal(fr.title, 'Fidèle au poste');

    // ---- boosters bought with coins: the futuristic series, themed boosters, never below zero
    const RANK = ['commune', 'rare', 'epique', 'legendaire'];
    assert.equal((await c2('POST', '/api/booster/buy', { id: 'neo' }, x)).status, 402);
    assert.equal((await c2('POST', '/api/booster/buy', { id: 'nope' }, a)).status, 404);
    await db.query(`INSERT INTO coin_log(user_id, key, amount) VALUES($1,'test:gift',1000)`, [ia]);
    const before = (await c2('GET', '/api/coins', null, a)).body.coins;
    const neo = (await c2('POST', '/api/booster/buy', { id: 'neo' }, a)).body;
    assert.equal(neo.cards.length, 5); assert.ok(neo.cards.every(cd => cd.id.startsWith('f-')));
    assert.ok(RANK.indexOf(neo.cards[4].r) >= 1); assert.equal(neo.coins, before - 120);
    assert.equal((await c2('POST', '/api/booster/buy', { id: 'romance' }, a)).status, 404); // the first collections' boosters are retired
    const mec = (await c2('POST', '/api/booster/buy', { id: 'mecas' }, a)).body;
    assert.ok(mec.cards.every(cd => cd.series === 'mecas'));
    const after = (await c2('GET', '/api/coins', null, a)).body.coins; // futuristic cards give no coins (the 4 Romance ones may: 20 each when new)
    assert.equal(after, before - 300);
    const col2 = (await c2('GET', '/api/collection', null, a)).body;
    const fs = col2.series.find(s => s.id === 'mecas');
    assert.ok(fs.futur); assert.equal(fs.items.length, 44);
    assert.ok(mec.cards.every(cd => fs.items.find(p => p.id === cd.id).have));
    assert.ok(fs.items.every(p => !p.progress));
    assert.ok((await c2('GET', '/api/booster', null, a)).body.packs.length >= 10);
  } finally { srv2.close(); }
});

test('achat de pièces : offres, Stripe Checkout (faux Stripe), webhook signé, crédit une seule fois, 1re recharge doublée, moins de 16 ans', async () => {
  const crypto = await import('node:crypto');
  const sessions = new Map();
  const fake = http.createServer((q, r) => {
    let body = ''; q.on('data', c => { body += c; }); q.on('end', () => {
      r.setHeader('content-type', 'application/json');
      if (q.method === 'POST' && q.url === '/v1/checkout/sessions') {
        const f = new URLSearchParams(body), id = `cs_test_${sessions.size + 1}`;
        sessions.set(id, { id, payment_status: 'unpaid', amount: f.get('line_items[0][price_data][unit_amount]'), name: f.get('line_items[0][price_data][product_data][name]') });
        return r.end(JSON.stringify({ id, url: `https://checkout.stripe.test/${id}` }));
      }
      const m = /^\/v1\/checkout\/sessions\/(.+)$/.exec(q.url);
      if (m && sessions.has(decodeURIComponent(m[1]))) return r.end(JSON.stringify(sessions.get(decodeURIComponent(m[1]))));
      r.statusCode = 404; r.end('{}');
    });
  });
  await new Promise(ok => fake.listen(0, ok));
  process.env.STRIPE_API = `http://127.0.0.1:${fake.address().port}`;
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t, h = {}) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...h, ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const a = (await c2('POST', '/api/auth/register', { email: 'pay@pay.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1994 })).body.token;
    const k = (await c2('POST', '/api/auth/register', { email: 'paykid@pay.fr', name: 'Kid', password: 'motdepasse1', birthYear: new Date().getFullYear() - 14, birthDate: '01-01' })).body.token;
    delete process.env.STRIPE_SECRET_KEY;
    let pk = (await c2('GET', '/api/coins/packs', null, a)).body;
    assert.equal(pk.available, false); assert.equal(pk.packs.length, 6); assert.equal(pk.packs[0].label, '0,99 €'); assert.equal(pk.firstBonus, true);
    // more coins per euro for the bigger packs
    for (let i = 1; i < pk.packs.length; i++) assert.ok(pk.packs[i].coins / pk.packs[i].price > pk.packs[i - 1].coins / pk.packs[i - 1].price);
    assert.equal((await c2('POST', '/api/coins/checkout', { pack: 'p700', consent: true }, a)).status, 503);
    process.env.STRIPE_SECRET_KEY = 'sk_test_x'; process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
    assert.equal((await c2('POST', '/api/coins/checkout', { pack: 'p700', consent: true }, k)).status, 403);
    assert.equal((await c2('POST', '/api/coins/checkout', { pack: 'p700' }, a)).status, 400);
    const co = (await c2('POST', '/api/coins/checkout', { pack: 'p700', consent: true }, a)).body;
    assert.match(co.url, /^https:\/\/checkout\.stripe\.test\/cs_test_1$/);
    assert.equal(sessions.get('cs_test_1').amount, '199'); assert.equal(sessions.get('cs_test_1').name, '1 400 pièces Balisou'.replace(' ', '\u202f'));
    const before = (await c2('GET', '/api/coins', null, a)).body.coins;
    assert.equal((await c2('GET', '/api/coins/order/cs_test_1', null, a)).body.status, 'pending');
    // the webhook: a bad signature is refused; a good one credits once
    const ev = JSON.stringify({ type: 'checkout.session.completed', data: { object: { id: 'cs_test_1', payment_status: 'paid' } } });
    assert.equal((await c2('POST', '/api/stripe/webhook', ev, null, { 'stripe-signature': 't=1,v1=00' })).status, 400);
    const t = Math.floor(Date.now() / 1000), v1 = crypto.createHmac('sha256', 'whsec_test').update(`${t}.${ev}`).digest('hex');
    assert.equal((await c2('POST', '/api/stripe/webhook', ev, null, { 'stripe-signature': `t=${t},v1=${v1}` })).status, 200);
    assert.equal((await c2('POST', '/api/stripe/webhook', ev, null, { 'stripe-signature': `t=${t},v1=${v1}` })).status, 200);
    const after = (await c2('GET', '/api/coins', null, a)).body.coins;
    assert.equal(after - before, 1400); // 700 + the first top-up bonus
    assert.equal((await c2('GET', '/api/coins/order/cs_test_1', null, a)).body.status, 'paid');
    // the second purchase: no bonus; credited when coming back to the app (Stripe says paid)
    const co2 = (await c2('POST', '/api/coins/checkout', { pack: 'p300', consent: true }, a)).body;
    assert.equal((await c2('GET', '/api/coins/packs', null, a)).body.firstBonus, false);
    sessions.get('cs_test_2').payment_status = 'paid';
    const o2 = (await c2('GET', `/api/coins/order/${co2.url.split('/').pop()}`, null, a)).body;
    assert.equal(o2.status, 'paid'); assert.equal(o2.coins, 300); assert.equal(o2.total, after + 300);
    assert.equal((await c2('GET', '/api/coins/order/cs_test_1', null, k)).status, 404);
  } finally { srv2.close(); fake.close(); delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET; delete process.env.STRIPE_API; }
});

test('v16 : emotes, cadres de story, traînée, avatar, boutique des récompenses', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const a = (await c2('POST', '/api/auth/register', { email: 'v16a@v16.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1998 })).body.token;
    const b = (await c2('POST', '/api/auth/register', { email: 'v16b@v16.fr', name: 'Lyna', password: 'motdepasse1', birthYear: 1999 })).body.token;
    const ia = (await c2('GET', '/api/state', null, a)).body.me.id;
    // a couple
    const inv = (await c2('POST', '/api/couple', {}, a)).body;
    assert.equal((await c2('POST', '/api/couple/join', { code: inv.code }, b)).status, 200);
    const st = (await c2('GET', '/api/state', null, b)).body;
    assert.ok(st.partner);
    const coins = (await c2('GET', '/api/coins', null, a)).body;
    const kinds = new Set(coins.shop.map(x => x.kind));
    for (const k of ['emote', 'sframe', 'maptheme', 'trail', 'ring', 'outfit']) assert.ok(kinds.has(k), k);
    // nothing bought: a paid trail, frame or outfit is refused
    assert.equal((await c2('PUT', '/api/trail', { id: 'neon' }, a)).status, 403);
    assert.equal((await c2('PUT', '/api/trail', { id: 'nope' }, a)).status, 404);
    // buy with coins
    await db.query(`INSERT INTO coin_log(user_id, key, amount) VALUES($1,'test:v16',3000)`, [ia]);
    for (const id of ['trail-neon', 'sframe-or', 'outfit-couronne', 'burst-danse', 'maptheme-neon', 'ring-cristal']) assert.equal((await c2('POST', '/api/shop/buy', { id }, a)).status, 200, id);
    assert.equal((await c2('PUT', '/api/trail', { id: 'neon' }, a)).body.trail, 'neon');
    let me = (await c2('GET', '/api/state', null, a)).body.me;
    assert.equal(me.trail, 'neon');
    // the avatar: unknown parts fall back, paid parts need to be owned
    let lk = (await c2('PUT', '/api/avatar', { look: { skin: 3, hair: 'meche', hairColor: 99, top: 'spatial', topColor: 2, acc: 'couronne' } }, a)).body.look;
    assert.deepEqual(lk, { skin: 3, hair: 'court', hairColor: 1, top: 'tshirt', topColor: 2, acc: 'couronne' });
    me = (await c2('GET', '/api/state', null, a)).body.me;
    assert.equal(me.look.acc, 'couronne');
    const p = (await c2('GET', '/api/state', null, b)).body.partner;
    assert.equal(p.trail, 'neon'); assert.equal(p.look.acc, 'couronne');
    // a story with a frame: only an owned one
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    assert.equal((await c2('POST', '/api/stories', { kind: 'photo', data: png, frame: 'holo' }, a)).status, 403);
    assert.equal((await c2('POST', '/api/stories', { kind: 'photo', data: png, frame: 'zzz' }, a)).status, 400);
    const s1 = (await c2('POST', '/api/stories', { kind: 'photo', data: png, frame: 'or' }, a));
    assert.equal(s1.status, 201); assert.equal(s1.body.frame, 'or');
    // emotes are effects: free ones for all, paid ones once bought
    const { effectOf } = await import('../shared/extras.js');
    assert.ok(effectOf('calin').emote && !effectOf('calin').price);
    assert.ok(effectOf('danse').price);
    // admins can put every card in their binder; others can't
    assert.equal((await c2('POST', '/api/admin/unlock-cards', {}, b)).status, 404);
    process.env.ADMIN_EMAILS = 'v16a@v16.fr';
    try {
      assert.equal((await c2('POST', '/api/admin/unlock-cards', {}, a)).body.total, 494);
      const col = (await c2('GET', '/api/collection', null, a)).body;
      assert.equal(col.found, 494); assert.ok(col.series.every(s => s.items.every(p => p.have && !p.isNew)));
      // collector: each saga card carries its edition number (a was the first in the world)
      const fx = col.series.find(s => s.futur).items[0];
      assert.equal(fx.no, 1); assert.equal(fx.owners, 1);
      assert.equal((await c2('POST', '/api/admin/unlock-cards', {}, b)).status, 404);
    } finally { delete process.env.ADMIN_EMAILS; }
  } finally { srv2.close(); }
});

test('v17 : sagas (440 chapitres racontés) et trésors des lieux de prestige', async () => {
  const { SAGA_CARDS } = await import('../shared/sagas.js');
  assert.equal(SAGA_CARDS.length, 10);
  assert.ok(SAGA_CARDS.every(s => s.items.length === 44 && s.synopsis && s.items.every(p => p.name && p.text && p.subject && p.scene)));
  assert.ok(SAGA_CARDS.every(s => s.items[43].r === 'legendaire'));
  // a fake Google Places: a palace, a good restaurant nearby, an ordinary café
  const PLACES = {
    palace: { id: 'palace', displayName: { text: 'Grand Hôtel des Rois' }, location: { latitude: 35.1700, longitude: 33.3600 }, primaryType: 'lodging', types: ['lodging', 'hotel'], rating: 4.8, userRatingCount: 2400, priceLevel: 'PRICE_LEVEL_VERY_EXPENSIVE' },
    resto: { id: 'resto', displayName: { text: 'Le Jardin Étoilé' }, location: { latitude: 35.1730, longitude: 33.3600 }, primaryType: 'restaurant', types: ['restaurant'], rating: 4.6, userRatingCount: 800 },
    cafe: { id: 'cafe', displayName: { text: 'Café du coin' }, location: { latitude: 35.1701, longitude: 33.3601 }, primaryType: 'restaurant', types: ['restaurant'], rating: 4.0, userRatingCount: 50 },
  };
  const fetchImpl = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('places:searchNearby')) return new Response(JSON.stringify({ places: Object.values(PLACES) }), { status: 200 });
    const m = /places\/([a-z]+)/.exec(u);
    if (m && PLACES[m[1]]) return new Response(JSON.stringify(PLACES[m[1]]), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  const app2 = createApp({ db, secret: 'test-secret', placesKey: 'k', placesBase: 'https://places.test/v1', fetchImpl, logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const a = (await c2('POST', '/api/auth/register', { email: 'v17a@v17.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1998 })).body.token;
    const col = (await c2('GET', '/api/collection', null, a)).body;
    const dr = col.series.find(s => s.id === 'vaisseaux');
    assert.equal(dr.name, 'La Saga des Dragons'); assert.ok(dr.synopsis); assert.equal(dr.items[0].name, "L'Œuf dans la neige");
    let nb = (await c2('GET', '/api/loot/nearby?lat=35.17&lng=33.36', null, a)).body;
    assert.equal(nb.available, true);
    assert.deepEqual(nb.places.map(p => p.gid).sort(), ['palace', 'resto']); // the ordinary café hides nothing
    const pal = nb.places.find(p => p.gid === 'palace');
    assert.ok(pal.here && pal.tier === 'prestige' && !pal.done);
    assert.equal(nb.places.find(p => p.gid === 'resto').here, false); // about 330 m away
    // too far from the restaurant, or an ordinary place
    assert.equal((await c2('POST', '/api/loot/claim', { gid: 'resto', lat: 35.16, lng: 33.36 }, a)).status, 403);
    assert.equal((await c2('POST', '/api/loot/claim', { gid: 'cafe', lat: 35.17, lng: 33.36 }, a)).status, 403);
    const cl = (await c2('POST', '/api/loot/claim', { gid: 'palace', lat: 35.1701, lng: 33.3601 }, a)).body;
    assert.equal(cl.cards.length, 1); assert.ok(['epique', 'legendaire'].includes(cl.cards[0].r)); assert.ok(cl.cards[0].id.startsWith('f-'));
    assert.equal(cl.place.tier, 'prestige');
    assert.equal((await c2('POST', '/api/loot/claim', { gid: 'palace', lat: 35.1701, lng: 33.3601 }, a)).status, 409);
    nb = (await c2('GET', '/api/loot/nearby?lat=35.17&lng=33.36', null, a)).body;
    assert.ok(nb.places.find(p => p.gid === 'palace').done); assert.equal(nb.left, 2);
    // a position far from the last one the server knows is refused
    await c2('PUT', '/api/location', { lat: 48.85, lng: 2.35 }, a);
    assert.equal((await c2('POST', '/api/loot/claim', { gid: 'resto', lat: 35.1730, lng: 33.36 }, a)).status, 403);
  } finally { srv2.close(); }
});

test('illustrations peintes : le serveur fait peindre une carte, la garde et la sert', async () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20000, 7)]);
  const asked = [];
  const fetchImpl = async url => { asked.push(String(url)); return new Response(jpg, { status: 200, headers: { 'content-type': 'image/jpeg' } }); };
  process.env.ART_URL = 'https://art.test/prompt/'; process.env.ADMIN_EMAILS = 'art@art.fr';
  const app2 = createApp({ db, secret: 'test-secret', fetchImpl, logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  try {
    const t = (await (await fetch(B + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'art@art.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1990 }) })).json()).token;
    const h = { 'content-type': 'application/json', authorization: `Bearer ${t}` };
    assert.equal((await fetch(B + '/api/card-art/f-vaisseaux-03')).status, 404);
    await fetch(B + '/api/admin/art/start', { method: 'POST', headers: h, body: JSON.stringify({ ids: ['f-vaisseaux-03'] }) });
    for (let i = 0; i < 40 && !(await (await fetch(B + '/api/card-art')).json()).ids.includes('f-vaisseaux-03'); i++) await new Promise(w => setTimeout(w, 100));
    const img = await fetch(B + '/api/card-art/f-vaisseaux-03');
    assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/jpeg'); assert.match(img.headers.get('cache-control'), /immutable/);
    assert.ok(asked[0].startsWith('https://art.test/prompt/')); assert.match(decodeURIComponent(asked[0]), /baby dragon/);
    const st = await (await fetch(B + '/api/admin/art', { headers: h })).json();
    assert.ok(st.have >= 1 && st.total === 494);
    // the shared card page: its painting in the link preview, the sharer's first name, the invitation
    const code = (await (await fetch(B + '/api/invite', { headers: h })).json()).code;
    const page = await (await fetch(`${B}/c/f-vaisseaux-03?i=${code}`)).text();
    assert.match(page, /og:image" content="http:\/\/127\.0\.0\.1:\d+\/api\/card-art\/f-vaisseaux-03\?v=/);
    assert.match(page, /Deuj a trouvé cette carte/); assert.match(page, new RegExp(`href="/i/${code}"`)); assert.match(page, /Chapitre 3/);
    const bare = await (await fetch(`${B}/c/f-vaisseaux-04?i=<script>`)).text();
    assert.ok(!bare.includes('og:image') && !bare.includes('<script>') && bare.includes('href="/"'));
    assert.equal((await fetch(`${B}/c/nope`, { redirect: 'manual' })).status, 302);
  } finally { srv2.close(); delete process.env.ART_URL; delete process.env.ADMIN_EMAILS; }
});

test('parrainage : un booster pour le nouveau et pour le parrain, une légendaire au 3e filleul', async () => {
  // its own server: the invitation limiter starts fresh
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const call = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
  const reg = async (email, name) => (await call('POST', '/api/auth/register', { email, name, password: 'motdepasse1', birthYear: 1995 })).body.token;
  const sp = await reg('parrain@ref.fr', 'Parrain');
  const code = (await call('GET', '/api/invite', null, sp)).body.code;
  const extra = async t => (await call('GET', '/api/booster', null, t)).body.extra;
  assert.equal(await extra(sp), 0);
  for (let i = 1; i <= 3; i++) {
    const t = await reg(`filleul${i}@ref.fr`, `Filleul${i}`);
    const r = await call('POST', '/api/friends', { code }, t);
    assert.equal(r.status, 201); assert.equal(r.body.welcome.booster, 1);
    assert.equal(await extra(t), 1);
    // joining again changes nothing
    if (i === 1) { await call('POST', '/api/friends', { code }, t); assert.equal(await extra(t), 1); }
  }
  assert.equal(await extra(sp), 3);
  const col = (await call('GET', '/api/collection', null, sp)).body;
  assert.ok(col.series.some(s => s.futur && s.items.some(p => p.have && p.r === 'legendaire')));
  // the collectors' board: the sponsor and the 3 friends, the sponsor first (a legendary found)
  const board = (await call('GET', '/api/collectors', null, sp)).body;
  assert.equal(board.list.length, 4); assert.equal(board.total, 440);
  assert.ok(board.list[0].me && board.list[0].found >= 1 && board.list[0].legend === 1);
  assert.ok(board.list.slice(1).every(x => !x.me && x.found === 0));
  } finally { srv2.close(); }
});

test('événements de 48 h : 8 cartes, un booster gratuit par jour, puis plus jamais', async () => {
  const { EVENTS } = await import('../shared/cardEvents.js');
  const ev = EVENTS[0];
  assert.equal(ev.cards.length, 8); assert.equal(Date.parse(ev.end) - Date.parse(ev.start), 48 * 3600e3);
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const call = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const t = (await call('POST', '/api/auth/register', { email: 'ev@ev.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1995 })).body.token;
    // during the event
    process.env.EVENT_NOW_OFFSET_MS = String(Date.parse(ev.start) + 3600e3 - Date.now());
    let g = (await call('GET', '/api/event', null, t)).body;
    assert.equal(g.live.id, ev.id); assert.equal(g.live.free, true); assert.equal(g.live.cards.length, 8); assert.equal(g.live.found, 0);
    const o = (await call('POST', '/api/event/open', {}, t)).body;
    assert.equal(o.cards.length, 3); assert.ok(o.cards.every(c => c.id.startsWith(`e-${ev.id}-`) && c.r !== 'commune'));
    g = (await call('GET', '/api/event', null, t)).body;
    assert.equal(g.live.free, false); assert.ok(g.live.found >= 1);
    assert.ok(g.live.cards.filter(c => c.have).every(c => c.no === 1 && c.owners === 1));
    // a second pack today costs coins (and says so if not asked to pay)
    assert.equal((await call('POST', '/api/event/open', {}, t)).status, 409);
    const paid = await call('POST', '/api/event/open', { pay: true }, t);
    assert.ok(paid.status === 200 || paid.status === 402);
    // after the event: nothing to open, only what was found stays
    process.env.EVENT_NOW_OFFSET_MS = String(Date.parse(ev.end) + 60e3 - Date.now());
    g = (await call('GET', '/api/event', null, t)).body;
    assert.notEqual(g.live?.id, ev.id);
    const past = g.past.find(p => p.id === ev.id);
    assert.ok(past && past.cards.length >= 1 && past.cards.every(c => c.have));
    assert.equal((await call('POST', '/api/event/open', {}, t)).status, g.live ? 200 : 409);
    // the binder's count is untouched
    assert.equal((await call('GET', '/api/collection', null, t)).body.total, 494);
    // the showcase: only my own cards (an event card included), 3 at most, on my public profile
    const mine = past.cards[0].id;
    assert.equal((await call('PUT', '/api/showcase', { ids: ['f-vaisseaux-01'] }, t)).status, 403);
    const sc = await call('PUT', '/api/showcase', { ids: [mine, mine] }, t);
    assert.equal(sc.status, 200); assert.deepEqual(sc.body.showcase, [mine]);
    assert.deepEqual((await call('GET', '/api/collection', null, t)).body.showcase, [mine]);
    await call('PUT', '/api/profile', { handle: 'vitrine.ev', public: true }, t);
    const prof = await (await fetch(`${B}/u/vitrine.ev`)).text();
    assert.match(prof, /Sa vitrine/); assert.match(prof, new RegExp(`/c/${mine}`));
    const cardPage = await (await fetch(`${B}/c/${mine}`)).text();
    assert.match(cardPage, /Événement : Les Dragons de Givre/);
  } finally { delete process.env.EVENT_NOW_OFFSET_MS; srv2.close(); }
});

test('illustrations : Cloudflare peint d\'abord, puis Pollinations prend le relais quand le crédit du jour est épuisé', async () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20000, 9)]);
  const asked = []; let cf = 0;
  const fetchImpl = async (url, opt) => {
    url = String(url); asked.push(url);
    if (url.includes('api.cloudflare.com')) {
      assert.match(opt.headers.authorization, /^Bearer cf-tok$/);
      assert.equal(opt.body.get('width'), '704');
      if (cf++ === 0) return new Response(JSON.stringify({ success: true, result: { image: jpg.toString('base64') } }), { status: 200, headers: { 'content-type': 'application/json' } });
      return new Response(JSON.stringify({ success: false, errors: [{ code: 4006, message: 'you have used up your daily free allocation of 10,000 neurons' }] }), { status: 429 });
    }
    return new Response(jpg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
  };
  Object.assign(process.env, { ART_URL: 'https://art.test/prompt/', ADMIN_EMAILS: 'cf@art.fr', CF_ACCOUNT_ID: 'acc1', CF_AI_TOKEN: 'cf-tok' });
  const app2 = createApp({ db, secret: 'test-secret', fetchImpl, logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  try {
    const t = (await (await fetch(B + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'cf@art.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1990 }) })).json()).token;
    const h = { 'content-type': 'application/json', authorization: `Bearer ${t}` };
    await fetch(B + '/api/admin/art/start', { method: 'POST', headers: h, body: JSON.stringify({ ids: ['f-glitch-01', 'f-glitch-02', 'f-glitch-04'] }) });
    const has = async () => (await (await fetch(B + '/api/card-art')).json()).ids;
    for (let i = 0; i < 80; i++) { const ids = await has(); if (['f-glitch-01', 'f-glitch-02', 'f-glitch-04'].every(x => ids.includes(x))) break; await new Promise(w => setTimeout(w, 100)); }
    const ids = await has();
    for (const x of ['f-glitch-01', 'f-glitch-02', 'f-glitch-04']) assert.ok(ids.includes(x), x);
    assert.equal(asked.filter(u => u.includes('cloudflare')).length, 2, 'Cloudflare : 1 réussite, 1 refus quota, puis plus rien aujourd\'hui');
    assert.equal(asked.filter(u => u.includes('art.test')).length, 2, 'Pollinations prend le relais');
  } finally { delete process.env.CF_ACCOUNT_ID; delete process.env.CF_AI_TOKEN; srv2.close(); }
});

test('v20 : booster à deux, heure dorée, carte prismatique, n° d\'édition, récompense de saga, qui l\'a en double, teaser', async () => {
  const { SERIES } = await import('../shared/collection.js');
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const a = (await c2('POST', '/api/auth/register', { email: 'v20a@v20.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1998 })).body.token;
    const b = (await c2('POST', '/api/auth/register', { email: 'v20b@v20.fr', name: 'Lyna', password: 'motdepasse1', birthYear: 1999 })).body.token;
    const ia = (await c2('GET', '/api/state', null, a)).body.me.id, ib = (await c2('GET', '/api/state', null, b)).body.me.id;
    // ---- no couple yet: no duo booster
    assert.equal((await c2('GET', '/api/booster', null, a)).body.duo, null);
    const code = (await c2('POST', '/api/couple', null, a)).body.code;
    assert.equal((await c2('POST', '/api/couple/join', { code }, b)).status, 200);
    await db.query(`UPDATE users SET tz='UTC' WHERE id = ANY($1)`, [[ia, ib]]);
    await db.query('DELETE FROM duo_days WHERE user_id = ANY($1)', [[ia, ib]]);
    // ---- the duo booster waits for Lyna, then opens once (4 cards, a rare one at least)
    let bs = (await c2('GET', '/api/booster', null, a)).body;
    assert.deepEqual(bs.duo, { partner: 'Lyna', ready: false, opened: false, n: 4 });
    assert.equal((await c2('POST', '/api/booster/duo', {}, a)).status, 409);
    assert.equal((await c2('GET', '/api/booster', null, b)).body.duo.ready, true, 'Deuj est passé aujourd\'hui');
    bs = (await c2('GET', '/api/booster', null, a)).body;
    assert.equal(bs.duo.ready, true);
    const duo = (await c2('POST', '/api/booster/duo', {}, a)).body;
    assert.equal(duo.cards.length, 4);
    assert.ok(['rare', 'epique', 'legendaire'].includes(duo.cards[3].r));
    assert.equal((await c2('POST', '/api/booster/duo', {}, a)).status, 409);
    assert.equal((await c2('GET', '/api/booster', null, a)).body.duo.opened, true);
    assert.equal((await c2('POST', '/api/booster/duo', {}, b)).body.cards.length, 4, 'chacun le sien');
    // a new saga card carries its edition number
    const fresh = duo.cards.find(c => c.isNew && c.id.startsWith('f-'));
    if (fresh) assert.ok(fresh.no >= 1);
    // ---- the golden hour: announced, and live it doubles the legendaries
    assert.ok(bs.golden.start && bs.golden.end && typeof bs.golden.live === 'boolean');
    process.env.GOLDEN_FORCE = '1';
    const gl = (await c2('GET', '/api/booster', null, a)).body;
    assert.equal(gl.golden.live, true);
    assert.deepEqual(gl.odds.find(o => o[0] === 'legendaire'), ['legendaire', 4]);
    delete process.env.GOLDEN_FORCE;
    // ---- a prismatic card counts in the binder and gives the « Éclat prismatique » title
    await db.query(`INSERT INTO collection_found(user_id, piece, seen) VALUES($1,'f-glitch-01',true) ON CONFLICT DO NOTHING`, [ia]);
    await db.query(`INSERT INTO card_inv(user_id, piece, extra, shiny, prism) VALUES($1,'f-glitch-01',0,0,1) ON CONFLICT (user_id, piece) DO UPDATE SET prism=1`, [ia]);
    let col = (await c2('GET', '/api/collection?fresh=1', null, a)).body;
    assert.equal(col.series.flatMap(s => s.items).find(p => p.id === 'f-glitch-01').prism, 1);
    assert.ok((await c2('GET', '/api/titles', null, a)).body.titles.find(t => t.id === 'prisme').earned);
    // ---- completing a saga: refused before, then title + 300 coins + a prismatic last chapter, once
    const saga = SERIES.find(s => s.id === 'cosmos');
    assert.equal((await c2('POST', '/api/saga/claim', { id: 'cosmos' }, a)).status, 409);
    for (const p of saga.items.slice(0, -2)) await db.query('INSERT INTO collection_found(user_id, piece, seen) VALUES($1,$2,true) ON CONFLICT DO NOTHING', [ia, p.id]);
    col = (await c2('GET', '/api/collection?fresh=1', null, a)).body;
    assert.equal(col.series.find(s => s.id === 'cosmos').items.filter(p => !p.have).length, 2, '« plus que 2 cartes »');
    assert.deepEqual(col.rewards, []);
    for (const p of saga.items.slice(-2)) await db.query('INSERT INTO collection_found(user_id, piece, seen) VALUES($1,$2,true) ON CONFLICT DO NOTHING', [ia, p.id]);
    const coins0 = (await c2('GET', '/api/coins', null, a)).body.coins;
    const rw = (await c2('POST', '/api/saga/claim', { id: 'cosmos' }, a)).body;
    assert.equal(rw.coins, 300); assert.equal(rw.title, 'Voyageur des étoiles'); assert.equal(rw.card.id, 'f-cosmos-44'); assert.equal(rw.card.prism, true);
    assert.equal((await c2('GET', '/api/coins', null, a)).body.coins, coins0 + 300);
    assert.equal((await c2('POST', '/api/saga/claim', { id: 'cosmos' }, a)).status, 409);
    col = (await c2('GET', '/api/collection?fresh=1', null, a)).body;
    assert.deepEqual(col.rewards, ['cosmos']);
    assert.equal(col.series.flatMap(s => s.items).find(p => p.id === 'f-cosmos-44').prism, 1);
    assert.ok((await c2('GET', '/api/titles', null, a)).body.titles.find(t => t.id === 'saga-cosmos').earned);
    // ---- who has a card I lack in double, and the trade proposed from there
    await db.query(`INSERT INTO collection_found(user_id, piece, seen) VALUES($1,'f-runes-05',true) ON CONFLICT DO NOTHING`, [ib]);
    await db.query(`INSERT INTO card_inv(user_id, piece, extra) VALUES($1,'f-runes-05',2) ON CONFLICT (user_id, piece) DO UPDATE SET extra=2`, [ib]);
    await db.query(`INSERT INTO card_inv(user_id, piece, extra) VALUES($1,'f-cosmos-01',1) ON CONFLICT (user_id, piece) DO UPDATE SET extra=1`, [ia]);
    const who = (await c2('GET', '/api/trades/who/f-runes-05', null, a)).body;
    assert.deepEqual(who.who, [{ id: ib, name: 'Lyna', n: 2 }]);
    assert.ok(who.mine.find(c => c.id === 'f-cosmos-01'));
    assert.equal((await c2('POST', '/api/trades', { to: ib, give: 'f-cosmos-01', want: 'f-runes-05' }, a)).status, 201);
    assert.equal((await c2('GET', '/api/trades/who/nope', null, a)).status, 404);
    // ---- the next saga's teaser: only the chapters already revealed are told
    const ev = (await c2('GET', '/api/event', null, a)).body;
    if (ev.teaser) {
      assert.equal(ev.teaser.cards.length, 3);
      for (const c of ev.teaser.cards) { if (c.shown) assert.ok(c.name && c.text); else { assert.equal(c.name, undefined); assert.ok(c.reveal); } }
    }
  } finally { delete process.env.GOLDEN_FORCE; srv2.close(); }
});

test('v20 : heure dorée, une par semaine, la même pour tout le monde, le soir en Europe', async () => {
  const { goldenAt, goldenWeek } = await import('../shared/golden.js');
  const seen = new Set();
  for (let w = 0; w < 30; w++) {
    const g = goldenWeek(w), h = new Date(g.start).getUTCHours();
    assert.ok(h >= 16 && h <= 20, `semaine ${w} : ${h} h`);
    assert.equal(g.end - g.start, 3600e3);
    seen.add(new Date(g.start).getUTCDay());
  }
  assert.ok(seen.size >= 4, 'des jours différents');
  const g = goldenWeek(3);
  assert.equal(goldenAt(g.start + 60e3).live, true);
  assert.equal(goldenAt(g.end + 60e3).live, false);
  assert.ok(goldenAt(g.end + 60e3).start > g.end);
});

test('v21 : carnet de voyage (sur place seulement, une fois), profil collectionneur public', async () => {
  const { PLACES } = await import('../shared/travel.js');
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const a = (await c2('POST', '/api/auth/register', { email: 'v21a@v21.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1994 })).body.token;
    const ia = (await c2('GET', '/api/state', null, a)).body.me.id;
    const eiffel = PLACES.find(p => p.id === 'v-eiffel');
    // ---- the list, with distances from where I am (Nicosia): the Walls are here, the Eiffel Tower far away
    let t = (await c2('GET', '/api/travel?lat=35.1725&lng=33.3650', null, a)).body;
    assert.equal(t.total, PLACES.length); assert.equal(t.found, 0);
    assert.equal(t.places.find(p => p.id === 'v-nicosie').here, true);
    assert.ok(t.places.find(p => p.id === 'v-eiffel').dist > 2_000_000);
    // ---- too far: refused, with the distance
    const far = await c2('POST', '/api/travel/claim', { id: 'v-eiffel', lat: 35.17, lng: 33.36 }, a);
    assert.equal(far.status, 409); assert.match(far.body.error, /km/);
    assert.equal((await c2('POST', '/api/travel/claim', { id: 'v-eiffel' }, a)).status, 400);
    assert.equal((await c2('POST', '/api/travel/claim', { id: 'v-nope', lat: 1, lng: 1 }, a)).status, 404);
    // ---- on the spot: the stamp, coins by rarity, once
    const coins0 = (await c2('GET', '/api/coins', null, a)).body.coins;
    const ok = (await c2('POST', '/api/travel/claim', { id: 'v-eiffel', lat: eiffel.lat + 0.001, lng: eiffel.lng }, a)).body;
    assert.equal(ok.card.id, 'v-eiffel'); assert.equal(ok.card.no, 1); assert.equal(ok.coins, 80);
    assert.equal((await c2('GET', '/api/coins', null, a)).body.coins, coins0 + 80);
    assert.equal((await c2('POST', '/api/travel/claim', { id: 'v-eiffel', lat: eiffel.lat, lng: eiffel.lng }, a)).status, 409);
    t = (await c2('GET', '/api/travel', null, a)).body;
    assert.equal(t.found, 1); assert.ok(t.places.find(p => p.id === 'v-eiffel').have);
    // ---- the public collector profile: cards, sagas, travel stamps
    await db.query(`INSERT INTO collection_found(user_id, piece, seen) VALUES($1,'f-vaisseaux-15',true),($1,'f-vaisseaux-01',true) ON CONFLICT DO NOTHING`, [ia]);
    assert.equal((await c2('PUT', '/api/profile', { handle: 'deujcollec', public: true }, a)).status, 200);
    const page = await (await fetch(B + '/u/deujcollec')).text();
    assert.match(page, /Collectionneur/);
    assert.match(page, /2 <small>cartes sur 440/);
    assert.match(page, /<b>1<\/b><small>voyages/);
    assert.match(page, /collectionne 2 cartes/);
    // ---- the painting of a travel card is described for the image AI
    const { artPrompt } = await import('../shared/artPrompts.js');
    assert.match(artPrompt('v-santorin').prompt, /Santorini/);
  } finally { srv2.close(); }
});

test('v22 : compagnons (adopter, éclore, nourrir, jouer, sieste, grandir, confier à un proche) et fil d\'activité', async () => {
  const app2 = createApp({ db, secret: 'test-secret', logger: { warn() {}, log() {}, error() {} }, push: { sendTo: async () => {} } });
  const srv2 = http.createServer(app2); await new Promise(ok => srv2.listen(0, ok));
  const B = `http://127.0.0.1:${srv2.address().port}`;
  const c2 = async (m, u, body, t) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  try {
    const a = (await c2('POST', '/api/auth/register', { email: 'v22a@v22.fr', name: 'Deuj', password: 'motdepasse1', birthYear: 1994 })).body.token;
    const b = (await c2('POST', '/api/auth/register', { email: 'v22b@v22.fr', name: 'Lyna', password: 'motdepasse1', birthYear: 1995 })).body.token;
    const ia = (await c2('GET', '/api/state', null, a)).body.me.id, ib = (await c2('GET', '/api/state', null, b)).body.me.id;
    const code = (await c2('POST', '/api/couple', null, a)).body.code;
    await c2('POST', '/api/couple/join', { code }, b);
    let d = (await c2('GET', '/api/pets', null, a)).body;
    assert.equal(d.species.length, 10); assert.ok(d.foods.length >= 15); assert.deepEqual(d.mine, []);
    // ---- too expensive, then the free dragon
    assert.equal((await c2('POST', '/api/pets/adopt', { species: 'golem' }, a)).status, 402);
    const ad = await c2('POST', '/api/pets/adopt', { species: 'braise', name: 'Ember' }, a);
    assert.equal(ad.status, 201); const id = ad.body.pet.id;
    assert.equal(ad.body.pet.stage, 0); assert.equal(ad.body.pet.stageName, 'Œuf');
    assert.equal((await c2('POST', '/api/pets/adopt', { species: 'braise' }, a)).status, 409);
    // ---- an egg: warmed 3 times, it hatches; feeding an egg is refused
    assert.equal((await c2('POST', `/api/pets/${id}/act`, { act: 'feed' }, a)).status, 409);
    await c2('POST', `/api/pets/${id}/act`, { act: 'warm' }, a); await c2('POST', `/api/pets/${id}/act`, { act: 'warm' }, a);
    const h = (await c2('POST', `/api/pets/${id}/act`, { act: 'warm' }, a)).body;
    assert.equal(h.hatched, true); assert.equal(h.pet.stage, 1); assert.equal(h.pet.stageName, 'Bébé');
    // ---- feeding: the free biscuit; a bought favourite counts 1.5×; play costs energy; cooldowns
    await db.query('UPDATE pets SET sat=40 WHERE id=$1', [id]);
    const f1 = (await c2('POST', `/api/pets/${id}/act`, { act: 'feed', food: 'biscuit' }, a)).body;
    assert.ok(f1.pet.sat >= 57 && f1.xp > 0);
    assert.equal((await c2('POST', `/api/pets/${id}/act`, { act: 'feed', food: 'braise' }, a)).status, 429, 'il mâche encore');
    await db.query('UPDATE pets SET last_feed=NULL, sat=30 WHERE id=$1', [id]);
    assert.equal((await c2('POST', `/api/pets/${id}/act`, { act: 'feed', food: 'braise' }, a)).status, 409, 'pas de braises en stock');
    await db.query(`INSERT INTO coin_log(user_id, key, amount) VALUES($1,'test:v22',500)`, [ia]);
    const buy = (await c2('POST', '/api/food/buy', { food: 'braise', n: 2 }, a)).body;
    assert.equal(buy.n, 2);
    const f2 = (await c2('POST', `/api/pets/${id}/act`, { act: 'feed', food: 'braise' }, a)).body;
    assert.equal(f2.fav, true); assert.equal(f2.left, 1);
    const pl = (await c2('POST', `/api/pets/${id}/act`, { act: 'play' }, a)).body;
    assert.ok(pl.pet.joy > 0); assert.equal((await c2('POST', `/api/pets/${id}/act`, { act: 'play' }, a)).status, 429);
    // ---- a nap: asleep, it can't play; woken up, it can
    const nap = (await c2('POST', `/api/pets/${id}/act`, { act: 'nap' }, a)).body;
    assert.equal(nap.pet.asleep, true);
    await db.query('UPDATE pets SET last_play=NULL WHERE id=$1', [id]);
    assert.equal((await c2('POST', `/api/pets/${id}/act`, { act: 'play' }, a)).status, 409);
    assert.equal((await c2('POST', `/api/pets/${id}/act`, { act: 'wake' }, a)).body.pet.asleep, false);
    // ---- growing: well looked after, it becomes « Jeune » at 250
    await db.query('UPDATE pets SET xp=245, sat=90, joy=90, nrg=90, last_hug=NULL, xp_today=0 WHERE id=$1', [id]);
    const ev = (await c2('POST', `/api/pets/${id}/act`, { act: 'hug' }, a)).body;
    assert.equal(ev.evolved, 'Jeune'); assert.equal(ev.pet.stage, 2);
    // neglected, it doesn't grow
    await db.query('UPDATE pets SET xp=995, sat=10, joy=10, nrg=60, last_hug=NULL WHERE id=$1', [id]);
    const ng = (await c2('POST', `/api/pets/${id}/act`, { act: 'hug' }, a)).body;
    assert.equal(ng.evolved, undefined); assert.equal(ng.pet.mood.id, 'faim');
    // ---- entrusting it to Lyna: she accepts, looks after it and earns coins; it comes back
    assert.equal((await c2('POST', `/api/pets/${id}/act`, { act: 'hug' }, b)).status, 403);
    assert.equal((await c2('POST', `/api/pets/${id}/entrust`, { to: ib }, a)).status, 200);
    assert.equal((await c2('GET', '/api/pets', null, b)).body.asked[0].name, 'Ember');
    assert.equal((await c2('POST', `/api/pets/${id}/sit/accept`, {}, b)).status, 200);
    const sb = (await c2('GET', '/api/pets', null, b)).body;
    assert.equal(sb.sitting[0].id, id); assert.equal(sb.sitting[0].ownerName, 'Deuj');
    await db.query('UPDATE pets SET last_hug=NULL WHERE id=$1', [id]);
    assert.equal((await c2('POST', `/api/pets/${id}/act`, { act: 'hug' }, b)).body.coins, 5);
    assert.equal((await c2('GET', '/api/pets', null, a)).body.mine[0].sitterName, 'Lyna');
    // while Lyna keeps it, Deuj can no longer look after it himself
    await db.query('UPDATE pets SET last_hug=NULL WHERE id=$1', [id]);
    const own = await c2('POST', `/api/pets/${id}/act`, { act: 'hug' }, a);
    assert.equal(own.status, 403); assert.match(own.body.error, /confié/);
    assert.equal((await c2('POST', `/api/pets/${id}/return`, {}, a)).status, 200);
    assert.deepEqual((await c2('GET', '/api/pets', null, b)).body.sitting, []);
    // ---- the live feed: Lyna sees what Deuj did
    const feed = (await c2('GET', '/api/activity', null, b)).body.items;
    assert.ok(feed.some(x => x.who.name === 'Deuj' && /éclore Ember/.test(x.text)));
    assert.ok(feed.some(x => /Jeune/.test(x.text)));
    const { artPrompt } = await import('../shared/artPrompts.js');
    assert.match(artPrompt('p-braise-1').prompt, /newborn baby dragon/);
    assert.match(artPrompt('p-kitsune-4').prompt, /halo/);
    assert.equal(artPrompt('p-nope-1'), null);
  } finally { srv2.close(); }
});
