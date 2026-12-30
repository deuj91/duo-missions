// What people get now that some functions are put aside (shared/features.js), without the FEATURES_ALL switch of the other tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HIDDEN, on } from '../shared/features.js';
import { UNLOCKS } from '../shared/unlocks.js';
import { perksOf } from '../shared/loyalty.js';
import { COIN_RULES } from '../shared/extras.js';
import { HELP } from '../shared/help.js';
import { profilePage } from '../server/pages/profile.js';

test('fonctions mises de côté : cachées, la musique reste', () => {
  for (const k of ['roue', 'fidelite', 'taxi', 'jeux', 'territoires', 'sondages', 'michemin', 'evenements', 'voyages']) { assert.ok(HIDDEN.has(k)); assert.equal(on(k), false, k); }
  assert.equal(on('musique'), true); assert.equal(on('livraison'), true);
});
test('rien ne dépend plus de la roue ni des paliers', () => {
  for (const u of UNLOCKS) { assert.ok(u.need.missions || u.need.streak, u.id); assert.doesNotMatch(u.how, /roue|palier/i); }
  assert.equal(UNLOCKS.filter(u => u.rare).length, 2); // still given by the calendar
  assert.equal(perksOf('bronze').places, 100);
  assert.ok(!COIN_RULES.some(r => r.k === 'wheel'));
  assert.doesNotMatch(JSON.stringify(HELP), /roue|morpion|palier|sondage/i);
});
test('profil public sans palier', () => {
  const h = profilePage({ name: 'Léa', handle: 'lea', tier: null, stats: { did: 3, gave: 2, streak: 1 }, badges: [], add: '/i/x', origin: 'https://x', collector: { found: 1, total: 2, legend: 0, prism: 0, ev: 4, trips: 5, sagas: [], titles: [] } });
  assert.doesNotMatch(h, /Bronze|voyages|événements|undefined|null/);
});
