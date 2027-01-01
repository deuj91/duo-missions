// What people get now that some functions are put aside (shared/features.js), without the FEATURES_ALL switch of the other tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HIDDEN, on } from '../shared/features.js';
import { UNLOCKS } from '../shared/unlocks.js';
import { perksOf } from '../shared/loyalty.js';
import { COIN_RULES, SHOP } from '../shared/extras.js';
import { HELP } from '../shared/help.js';
import { SERIES } from '../shared/collection.js';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { profilePage } from '../server/pages/profile.js';

test('fonctions mises de côté : cachées, la musique reste', () => {
  for (const k of ['roue', 'fidelite', 'taxi', 'jeux', 'territoires', 'sondages', 'michemin', 'evenements', 'voyages', 'scores', 'recompenses', 'nosdates', 'services', 'humeur', 'defi', 'montremoi', 'idees', 'envies', 'mots', 'radio', 'trainee', 'meteo', 'fetes', 'effets', 'personnage', 'assistant', 'jeudansnous']) { assert.ok(HIDDEN.has(k)); assert.equal(on(k), false, k); }
  assert.equal(on('musique'), true); assert.equal(on('livraison'), true);
});
test('rien ne dépend plus de la roue ni des paliers', () => {
  for (const u of UNLOCKS) { assert.ok(u.need.missions, u.id); assert.doesNotMatch(u.how, /roue|palier|série/i); }
  assert.equal(UNLOCKS.filter(u => u.rare).length, 2); // still given by the calendar
  assert.equal(perksOf('bronze').places, 100);
  assert.ok(!COIN_RULES.some(r => r.k === 'wheel'));
  assert.doesNotMatch(JSON.stringify(HELP), /roue|morpion|palier|sondage|traînée|tenue|idée de sortie|nos dates|idées de sortie|« Effets »|humeur envers|jours d'affilée/i);
});
test('profil public sans palier', () => {
  const h = profilePage({ name: 'Léa', handle: 'lea', tier: null, stats: { did: 3, gave: 2, streak: 1 }, badges: [], add: '/i/x', origin: 'https://x', collector: { found: 1, total: 2, legend: 0, prism: 0, ev: 4, trips: 5, sagas: [], titles: [] } });
  assert.doesNotMatch(h, /Bronze|voyages|événements|undefined|null/);
});

test('toutes les cartes et la boutique restent possibles', () => {
  const how = SERIES.flatMap(s => s.items).map(x => x.how || '').join('|');
  assert.doesNotMatch(how, /roue|Montre-moi|mot caché|quête/);
  assert.ok(!SHOP.some(x => ['trail', 'outfit', 'emote', 'effect'].includes(x.kind))); assert.ok(SHOP.some(x => x.kind === 'maptheme'));
});
test('« Nos dates » passent dans « Mes dates », une seule fois', async () => {
  const db = await openDb({ url: '', dir: 'memory://' }), app = createApp({ db, secret: 'x', logger: { log() {}, warn() {}, error() {} } });
  try {
    await db.query("INSERT INTO couples(id, code) VALUES('c1','AAAAAA')");
    for (const [id, slot] of [['a', 'A'], ['b', 'B']]) await db.query('INSERT INTO users(id,email,name,pass_hash,couple_id,slot) VALUES($1,$2,$1,$3,$4,$5)', [id, `${id}@x.fr`, 'x', 'c1', slot]);
    await db.query("INSERT INTO pair_dates(id,pair_id,title,md,year,emoji,by_user) VALUES('d1','c1','Rencontre','02-29',NULL,'💘','b'),('d2','c1','Mariage','06-12',2019,'','a')");
    assert.equal(await app.locals.moveOurDates(), 2); assert.equal(await app.locals.moveOurDates(), 0);
    const rows = await db.query('SELECT id, user_id, title, day, repeat, alerts FROM agenda ORDER BY id');
    assert.deepEqual(rows.map(r => [r.user_id, r.repeat, r.alerts]), [['b', 'year', 'd1,d0'], ['a', 'year', 'd1,d0']]); assert.match(rows[0].day, /-02-29$/); assert.equal(rows[1].day, '2019-06-12');
    assert.deepEqual((await db.query('SELECT user_id FROM agenda_people ORDER BY event_id')).map(r => r.user_id), ['a', 'b']);
    await db.query("DELETE FROM agenda WHERE id='od-d1'"); assert.equal(await app.locals.moveOurDates(), 0); // deleted there: does not come back
  } finally { app.locals.stop(); await db.close?.(); }
});
