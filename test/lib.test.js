import { missionCategory, splitMission } from '../shared/missionText.js';
import { dueAlerts, instant, nextDay } from '../shared/agenda.js';
// Unit tests for the game rules computed in the app (money, ranks, complicity, streaks, achievements, deadlines).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { money, rankOf, complicity, streaks, statsFor, dueLabel, duePresets, distanceKm, fmtKm, weekStartLocal, weekScore, recapLine, meMarkerHtml, periodsWon, seasons } from '../client/src/lib.js';
import { challengeFor, CHALLENGES } from '../shared/challenges.js';

const H = 3600_000, D = 24 * H;
const at = (y, mo, d, h = 12) => new Date(y, mo, d, h).toISOString();
const won = (validatedAt, extra = {}) => ({ toUser: 'u', fromUser: 'p', status: 'validated', category: 'cafe', points: 250, createdAt: new Date(Date.parse(validatedAt) - D).toISOString(), doneAt: validatedAt, validatedAt, ...extra });

test('points', () => {
  assert.equal(money(1), '1 pt');
  assert.equal(money(0), '0 pt');
  assert.equal(money(undefined), '0 pt');
  assert.equal(money(12), '12 pts');
  assert.equal(money(1234.6).replace(/\s/g, ' '), '1 235 pts');
});

test('rangs', () => {
  assert.deepEqual([rankOf(0).title, rankOf(2).title, rankOf(3).title, rankOf(60).title], ['Étincelle', 'Étincelle', 'Complice', 'Inséparables']);
  assert.equal(rankOf(6).pct, 43);
  assert.equal(rankOf(60).next, null);
  assert.equal(rankOf(60).pct, 100);
  assert.equal(rankOf(10).level, 3);
});

test('complicité sur 7 jours (0 à 4 cœurs)', () => {
  const now = Date.now();
  const recent = n => Array.from({ length: n }, (_, i) => won(new Date(now - i * H).toISOString()));
  assert.equal(complicity([], now), 0);
  assert.equal(complicity(recent(1), now), 1);
  assert.equal(complicity(recent(5), now), 2);
  assert.equal(complicity(recent(6), now), 3);
  assert.equal(complicity(recent(12), now), 4);
  assert.equal(complicity([won(new Date(now - 8 * D).toISOString())], now), 0, 'trop ancien');
  assert.equal(complicity([{ ...won(new Date(now).toISOString()), status: 'done' }], now), 0, 'non validée');
});

test('séries de jours consécutifs', () => {
  const now = new Date(2026, 11, 16, 15).getTime();
  const list = [won(at(2026, 11, 10)), won(at(2026, 11, 11)), won(at(2026, 11, 11, 20)), won(at(2026, 11, 12)), won(at(2026, 11, 15)), won(at(2026, 11, 16, 9))];
  assert.deepEqual(streaks(list, 'u', now), { best: 3, current: 2 });
  assert.deepEqual(streaks(list.slice(0, 5), 'u', now), { best: 3, current: 1 }, 'pas encore joué aujourd\'hui : la série d\'hier compte');
  assert.deepEqual(streaks(list, 'autre', now), { best: 0, current: 0 });
  // across a month boundary
  assert.equal(streaks([won(at(2026, 10, 30)), won(at(2026, 11, 1))], 'u', now).best, 2);
});

test('succès', () => {
  const base = Date.parse(at(2026, 11, 1));
  const ms = [
    won(at(2026, 11, 1), { createdAt: new Date(base - 10 * 60_000).toISOString(), proofId: 'x' }),
    won(at(2026, 11, 2), { dueAt: at(2026, 11, 3), proofId: 'y' }),
    won(at(2026, 11, 3)),
  ];
  const s = statsFor('u', ms, [{ buyer: 'u', seller: 'p' }, { buyer: 'p', seller: 'u', usedAt: 'x' }]);
  assert.equal(s.done, 3);
  assert.equal(s.flash, 1);
  assert.equal(s.ontime, 1);
  assert.equal(s.photos, 2);
  assert.equal(s.streak, 3);
  assert.deepEqual(s.unlocked.sort(), ['barista', 'first', 'flash', 'streak'].sort());
  assert.equal(statsFor('u', [], []).unlocked.length, 0);
});

test('échéances', () => {
  const now = Date.parse('2026-12-16T10:00:00Z');
  assert.equal(dueLabel(null, now), null);
  assert.deepEqual(dueLabel('2026-12-16T09:59:00Z', now), { text: 'En retard', late: true });
  assert.deepEqual(dueLabel('2026-12-16T10:45:00Z', now), { text: '45 min', soon: true });
  assert.deepEqual(dueLabel('2026-12-16T12:05:00Z', now), { text: '2 h 05', soon: true });
  assert.equal(dueLabel('2026-12-16T16:00:00Z', now).soon, false);
  const late = duePresets(new Date(2026, 11, 16, 20, 30)).map(p => p[0]);
  assert.ok(!late.includes('tonight'), 'pas de « ce soir » après 19 h 30');
  const morning = duePresets(new Date(2026, 11, 16, 9)).map(p => p[0]);
  assert.deepEqual(morning, ['none', '1h', '3h', 'tonight', 'tomorrow']);
  const tm = duePresets(new Date(2026, 11, 31, 9)).find(p => p[0] === 'tomorrow')[2];
  assert.equal(tm.getFullYear(), 2027, 'passage à l\'année suivante');
});

test('distances', () => {
  const km = distanceKm({ lat: 35.1725, lng: 33.3617 }, { lat: 35.1790, lng: 33.3700 });
  assert.ok(km > 1.0 && km < 1.1, String(km));
  assert.equal(fmtKm(0.004), '10 m');
  assert.equal(fmtKm(0.67), '670 m');
  assert.equal(fmtKm(1.114), '1,11 km');
  assert.equal(fmtKm(null), '');
});

test('score de la semaine (lundi → dimanche) et phrase du récap', () => {
  const mon = new Date(2026, 11, 14).getTime(); // lundi 14 décembre 2026, minuit local
  assert.equal(weekStartLocal(new Date(2026, 11, 20, 23, 59).getTime()), mon);
  assert.equal(weekStartLocal(new Date(2026, 11, 14, 0, 0).getTime()), mon);
  assert.equal(weekStartLocal(new Date(2026, 11, 21, 0, 1).getTime()), new Date(2026, 11, 21).getTime());
  const v = (to, d, status = 'validated') => ({ toUser: to, status, validatedAt: new Date(d).toISOString() });
  const ms = [v('a', mon + 3600e3), v('a', mon + 2 * 86400e3), v('b', mon + 86400e3), v('b', mon - 1000), v('a', mon + 3600e3, 'done'), v('z', mon + 5)];
  assert.deepEqual(weekScore(ms, ['a', 'b'], mon, mon + 7 * 86400e3), { a: 2, b: 1 });
  assert.deepEqual(weekScore(ms, ['a', 'b'], mon - 7 * 86400e3, mon), { a: 0, b: 1 });
  const A = { id: 'a', name: 'Deuj' }, B = { id: 'b', name: 'Lynoush' };
  assert.equal(recapLine(A, B, { a: 2, b: 5 }), 'Deuj 2 – 5 Lynoush · Lynoush remporte la semaine 🏆');
  assert.equal(recapLine(A, B, { a: 3, b: 3 }), 'Deuj 3 – 3 Lynoush · Égalité, bravo à vous deux !');
  assert.equal(recapLine(A, B, { a: 0, b: 0 }), 'Aucune mission validée cette semaine-là.');
});

test('mon marqueur sur la carte : ma photo, sinon mon initiale ; faisceau seulement avec une direction ; rien d\'injectable', () => {
  const still = meMarkerHtml({ photo: 'blob:x', name: 'Deuj', color: '#ff3d8b', heading: null });
  assert.match(still, /<img src="blob:x"/); assert.doesNotMatch(still, /me-dir/);
  const moving = meMarkerHtml({ photo: null, name: 'deuj', color: '#ff3d8b', heading: 92.4 });
  assert.match(moving, /<b>D<\/b>/); assert.match(moving, /me-dir/); assert.doesNotMatch(moving, /rotate/); // the map turns the beam
  assert.match(meMarkerHtml({ photo: null, name: 'deuj', color: '#ff3d8b', heading: 92.4, turn: true }), /rotate\(92deg\)/); // the simple map: turned here
  assert.doesNotMatch(meMarkerHtml({ photo: '"><script>', name: '<x>', color: '"red', heading: null }), /<script>|<x>|"red/);
});

test('saisons (mois) et semaines gagnées', () => {
  const now = new Date(2026, 11, 17, 12).getTime(); // jeudi 17 décembre 2026
  const v = (to, y, mo, d) => ({ toUser: to, status: 'validated', validatedAt: new Date(y, mo, d, 12).toISOString(), reactions: [] });
  const ms = [v('a', 2026, 9, 5), v('a', 2026, 9, 6), v('b', 2026, 9, 7),   // octobre : a 2-1
    v('b', 2026, 10, 3), v('b', 2026, 10, 4),                                 // novembre : b 2-0
    v('a', 2026, 11, 7), v('b', 2026, 11, 8), v('a', 2026, 11, 16)];          // décembre : 2-1 (en cours)
  const ss = seasons(ms, ['a', 'b'], now);
  assert.equal(ss[0].current, true); assert.deepEqual(ss[0].score, { a: 2, b: 1 });
  assert.deepEqual(ss.slice(1).map(x => [x.label, x.champion]), [['Novembre 2026', 'b'], ['Octobre 2026', 'a']]);
  assert.equal(periodsWon(ms, 'a', 'b', now, 'month'), 1);
  assert.equal(periodsWon(ms, 'b', 'a', now, 'month'), 1);
  // semaines terminées : 7-13 déc : a 1 (7 déc = lundi) – b 1 → égalité ; 5-11 oct : a 2 – b 1 ; 2-8 nov : b 2
  assert.equal(periodsWon(ms, 'a', 'b', now, 'week'), 1);
  assert.equal(periodsWon(ms, 'b', 'a', now, 'week'), 1);
  const st = statsFor('a', ms, [], now, { otherId: 'b', dates: [{ status: 'accepted', from: 'a', to: 'b' }, { status: 'declined', from: 'a', to: 'b' }] });
  assert.equal(st.dates, 1); assert.ok(st.unlocked.includes('week')); assert.ok(st.unlocked.includes('month'));
});

test('défi du jour : stable par couple et par jour, varié', () => {
  assert.deepEqual(challengeFor('c1', '2026-12-17'), challengeFor('c1', '2026-12-17'));
  const days = Array.from({ length: 30 }, (_, i) => challengeFor('c1', `2026-12-${String(i + 1).padStart(2, '0')}`).title);
  assert.ok(new Set(days).size >= 12, 'au moins 12 défis différents sur un mois');
  for (const [t, c] of CHALLENGES) { assert.ok(t.length <= 60, t); assert.ok(['cafe', 'courses', 'maison', 'pressing', 'romance', 'sport', 'sortie', 'surprise'].includes(c), c); }
});

test('alertes de lieux : bons mots selon le lieu et qui lit', async () => {
  const { au, alertFor, kindOf } = await import('../shared/placeAlerts.js');
  assert.equal(au('Le Néon'), 'au Néon'); assert.equal(au('Les Deux Magots'), 'aux Deux Magots');
  assert.equal(au('La Perla'), 'à La Perla'); assert.equal(au("L'Atelier"), "à L'Atelier"); assert.equal(au('Lemon Bar'), 'au Lemon Bar');
  assert.equal(kindOf({ amenity: 'pub' }), 'bar'); assert.equal(kindOf({ shop: 'shoes' }), 'shopping'); assert.equal(kindOf({ amenity: 'bank' }), null);
  for (const k of ['bar', 'restaurant', 'cafe', 'shopping', 'cinema']) for (const g of ['f', 'm', '']) for (let i = 0; i < 6; i++) {
    const a = alertFor(k, g, 'Lyna', 'Le Néon', i);
    assert.ok(a.title && (a.body.includes('Lyna') || /^Ton chéri|^Ta chérie/.test(a.body)) && a.body.includes('Néon') && !a.body.includes('{'), JSON.stringify(a));
    assert.ok(!/au Le /.test(a.body), a.body);
  }
});

test('menu des restos, bars et cafés : ce que Google sait, vérifié', async () => {
  const { menuOf, cleanMenu, menuPicks } = await import('../shared/menu.js');
  assert.equal(menuOf({}), null);
  const m = menuOf({ servesCoffee: true, servesDessert: true, servesBeer: false, takeout: true, websiteUri: 'https://cafe.example/menu', priceLevel: 'PRICE_LEVEL_MODERATE' });
  assert.deepEqual(m, { serves: ['servesCoffee', 'servesDessert', 'takeout'], url: 'https://cafe.example/menu', price: '€€' });
  assert.equal(menuOf({ priceRange: { startPrice: { units: '10', currencyCode: 'EUR' }, endPrice: { units: '20', currencyCode: 'EUR' } } }).price, '10–20 €');
  assert.equal(menuOf({ websiteUri: 'http://pas-sur.example' }), null);
  assert.deepEqual(menuPicks(m), ['Un café ☕', 'Un dessert 🍰']);
  assert.deepEqual(cleanMenu({ serves: ['servesCoffee', 'hack', 'servesCoffee'], url: 'javascript:alert(1)', price: '<b>' }), { serves: ['servesCoffee'], url: null, price: null });
  assert.equal(cleanMenu({ serves: 'x' }), null);
});

test('« Mes dates » : prochaine fois, heure du pays, et chaque rappel au bon moment', () => {
  assert.equal(nextDay({ day: '2027-01-14', repeat: '' }, '2027-01-15'), null);
  assert.equal(nextDay({ day: '2027-01-14', repeat: 'week' }, '2027-01-15'), '2027-01-21');
  assert.equal(nextDay({ day: '2027-01-31', repeat: 'month' }, '2027-02-01'), '2027-02-28');
  assert.equal(nextDay({ day: '2027-01-31', repeat: 'month' }, '2027-03-01'), '2027-03-31', 'le 31 revient');
  assert.equal(nextDay({ day: '2024-02-29', repeat: 'year' }, '2026-12-30'), '2027-02-28');
  assert.equal(new Date(instant('2027-01-14', '14:30', 'Asia/Nicosia')).toISOString(), '2027-01-14T12:30:00.000Z');
  assert.equal(new Date(instant('2027-07-14', '14:30', 'Asia/Nicosia')).toISOString(), '2027-07-14T11:30:00.000Z', 'heure d\'été');
  const dueAlert = (...a) => dueAlerts(...a)[0] || null;
  const ev = { day: '2027-01-14', time: '14:30', tz: 'Asia/Nicosia', repeat: '', alerts: ['d1', 'h1'] }, at = s => Date.parse(s);
  assert.equal(dueAlert(ev, 'Asia/Nicosia', at('2027-01-13T06:59:00Z')), null);
  assert.deepEqual(dueAlert(ev, 'Asia/Nicosia', at('2027-01-13T07:00:00Z')), { occ: '2027-01-14', keys: ['d1'], body: 'Demain à 14:30' });
  assert.equal(dueAlert(ev, 'Europe/Paris', at('2027-01-13T07:00:00Z')), null, 'pas encore 9 h à Paris');
  assert.equal(dueAlert(ev, 'Europe/Paris', at('2027-01-13T08:00:00Z')).body, 'Demain à 13:30');
  assert.deepEqual(dueAlert(ev, 'Asia/Nicosia', at('2027-01-14T11:30:00Z'), at('2027-01-14T10:00:00Z')), { occ: '2027-01-14', keys: ['h1'], body: 'Dans 1 h, à 14:30' }, 'ce qui était dû avant l\'ajout n\'est pas envoyé');
  assert.equal(dueAlert(ev, 'Asia/Nicosia', at('2027-01-14T12:30:00Z')), null, 'plus rien une fois commencé');
  const full = { day: '2027-01-14', time: null, tz: 'Asia/Nicosia', repeat: 'year', alerts: ['w1', 'd0'] };
  assert.equal(dueAlert(full, 'Asia/Nicosia', at('2028-01-07T07:00:00Z')).body, 'Dans 7 jours, le 14/01');
  assert.deepEqual(dueAlerts({ ...full, repeat: 'week', alerts: ['w1'] }, 'Asia/Nicosia', at('2027-01-14T08:00:00Z')).map(d => d.occ), ['2027-01-14', '2027-01-21'], 'celle d\'après aussi');
});

test('mission en une phrase : titre, message et icône', () => {
  assert.deepEqual(splitMission('  Le colis   de Léa '), { title: 'Le colis de Léa', description: '' });
  assert.deepEqual(splitMission('Du pain\nEt du lait'), { title: 'Du pain', description: 'Et du lait' });
  const long = 'Le colis au nom de Léa au comptoir du fond, avec sa carte d\'identité et le code reçu ce matin';
  const x = splitMission(long); assert.ok(x.title.length <= 60 && x.title.endsWith('…')); assert.equal(x.description, long);
  assert.ok(splitMission('a'.repeat(300)).title.length <= 60);
  assert.deepEqual(['Mon café', 'Récupérer le pressing', 'Les clés', 'Le colis', 'Un cadeau'].map(missionCategory), ['cafe', 'pressing', 'maison', 'courses', 'surprise']);
});
