// Unit tests for the game rules computed in the app (money, ranks, complicity, streaks, achievements, deadlines).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { money, rankOf, complicity, streaks, statsFor, dueLabel, duePresets, distanceKm, fmtKm } from '../client/src/lib.js';

const H = 3600_000, D = 24 * H;
const at = (y, mo, d, h = 12) => new Date(y, mo, d, h).toISOString();
const won = (validatedAt, extra = {}) => ({ toUser: 'u', fromUser: 'p', status: 'validated', category: 'cafe', points: 250, createdAt: new Date(Date.parse(validatedAt) - D).toISOString(), doneAt: validatedAt, validatedAt, ...extra });

test('argent', () => {
  assert.equal(money(50023), '$50,023');
  assert.equal(money(0), '$0');
  assert.equal(money(undefined), '$0');
  assert.equal(money(1234.6), '$1,235');
});

test('rangs', () => {
  assert.deepEqual([rankOf(0).title, rankOf(999).title, rankOf(1000).title, rankOf(20000).title], ['Recrue', 'Recrue', 'Complice', 'Légende']);
  assert.equal(rankOf(500).pct, 50);
  assert.equal(rankOf(20000).next, null);
  assert.equal(rankOf(20000).pct, 100);
  assert.equal(rankOf(3000).level, 3);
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
