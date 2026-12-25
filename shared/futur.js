/* The ten sagas as collection series (440 cards, found in boosters). The stories live in sagas.js;
   the drawings are painted by client/src/saga/ from each chapter's subject and scene. */
import { SAGA_CARDS } from './sagas.js';

// a small seeded random generator (same results on the server and in the app)
export function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const PER_SERIES = 44; // 44 chapters + the cover = 5 full binder pages of 9

/** All the saga series, with their cards: { id, name, r, text, chapter, futur } */
export const FUTUR = SAGA_CARDS.map(s => ({
  id: s.id, name: s.name, icon: s.icon, how: s.synopsis, synopsis: s.synopsis, futur: true,
  items: s.items.map(p => ({ id: p.id, name: p.name, e: s.icon, r: p.r, how: 'À trouver dans les boosters', text: p.text, chapter: p.chapter, rule: ['booster', 1], futur: true })),
}));
const FUTUR_BY_ID = new Map(FUTUR.flatMap(s => s.items.map((p, i) => [p.id, { ...p, series: s.id, i }])));
/** A saga card by its id (with its series and its place in the series), or null. */
export const futurOf = id => FUTUR_BY_ID.get(id) || null;
