/* v14: statuses, full-screen effects, the coin shop, couple levels, the calendars (Advent, Valentine). */
import { on } from './features.js';
import { UNLOCKS } from './unlocks.js';
import { STICKERS } from './stickers.js';
import { EMOTES, REWARD_SHOP } from './rewards.js';

// temporary statuses (they end by themselves)
export const STATUSES = [
  { e: '🍝', t: 'Au resto' }, { e: '🏋️', t: 'En sport' }, { e: '📚', t: 'En cours' }, { e: '💼', t: 'Au travail' },
  { e: '🎬', t: 'Au ciné' }, { e: '🚗', t: 'En route' }, { e: '😴', t: 'Je dors' }, { e: '🎉', t: 'En soirée' },
  { e: '✈️', t: 'En voyage' }, { e: '🎮', t: 'Je joue' }, { e: '🤒', t: 'Malade' }, { e: '🔕', t: 'Ne pas déranger' },
];
export const STATUS_HOURS = [1, 3, 8, 24];

// full-screen effects sent in a conversation; the last two are bought with coins
export const EFFECTS = [
  { id: 'hearts', e: '💖', t: 'Pluie de cœurs' },
  { id: 'confetti', e: '🎊', t: 'Confettis' },
  { id: 'kiss', e: '💋', t: 'Bisous' },
  { id: 'fireworks', e: '🎆', t: 'Feu d\'artifice', price: 80 },
  { id: 'stars', e: '🌠', t: 'Étoiles filantes', price: 80 },
  ...EMOTES.map(x => ({ ...x, emote: true })),
];
export const effectOf = id => EFFECTS.find(x => x.id === id) || null;

// the coin shop: every theme (a shortcut for those won by playing), rare stickers, premium effects
export const SHOP = [
  ...UNLOCKS.map(u => ({ id: u.id, kind: u.kind, name: u.name, price: u.need.wheel ? 300 : u.kind === 'wall' ? 400 : 250, ...(u.color ? { color: u.color } : {}), key: u.key })),
  ...STICKERS.filter(s => s.rare).map(s => ({ id: `sticker-${s.id}`, kind: 'sticker', name: `Sticker ${s.t}`, e: s.e, price: 120 })),
  ...EFFECTS.filter(f => f.price && !f.emote).map(f => ({ id: `burst-${f.id}`, kind: 'effect', name: `Effet ${f.t}`, e: f.e, price: f.price })),
  ...REWARD_SHOP,
].filter(x => on({ trail: 'trainee', outfit: 'personnage', emote: 'effets', effect: 'effets' }[x.kind] || ''));
export const shopItem = id => SHOP.find(x => x.id === id) || null;

// how coins are won (shown in the shop)
export const COIN_RULES = [
  { k: 'day', t: 'Ouvrir Balisou chaque jour', n: 5 },
  { k: 'mission', t: 'Une mission réussie', n: 15 },
  { k: 'piece', t: 'Une pièce de collection trouvée', n: 20 },
  { k: 'wheel', t: 'Un tour de roue', n: 5 },
  { k: 'cal', t: 'Une case du calendrier', n: '10 à 100' },
].filter(r => r.k !== 'wheel' || on('roue'));

// the couple's level, from what you live together
export const LEVELS = [
  { n: 1, name: 'Débutants', xp: 0, e: '🌱' },
  { n: 2, name: 'Complices', xp: 200, e: '💞' },
  { n: 3, name: 'Inséparables', xp: 800, e: '🔥' },
  { n: 4, name: 'Légendaires', xp: 2500, e: '👑' },
];
export function levelOf(xp) {
  const i = LEVELS.filter(l => xp >= l.xp).length - 1;
  const cur = LEVELS[i], next = LEVELS[i + 1] || null;
  return { ...cur, next, pct: next ? Math.round((xp - cur.xp) / (next.xp - cur.xp) * 100) : 100, xp };
}

// the calendars: one box a day, Advent (1–24 December) and Valentine (1–14 February)
export function calendarOf(local) {
  const m = local.getMonth() + 1, d = local.getDate(), y = local.getFullYear();
  if (m === 12 && d <= 24) return { kind: 'avent', name: 'Calendrier de l\'Avent', days: 24, today: d, year: y };
  if (m === 2 && d <= 14) return { kind: 'valentin', name: 'Calendrier de la Saint-Valentin', days: 14, today: d, year: y };
  return null;
}

// coins to buy (real money, web only): the more you take, the more you get per euro
export const COIN_PACKS = [
  { id: 'p300', coins: 300, price: 99, t: 'Une poignée' },
  { id: 'p700', coins: 700, price: 199, t: 'Une bourse' },
  { id: 'p1600', coins: 1600, price: 399, t: 'Un sac', tag: 'Populaire' },
  { id: 'p3500', coins: 3500, price: 799, t: 'Un coffret' },
  { id: 'p7500', coins: 7500, price: 1499, t: 'Un coffre', tag: 'Meilleure offre' },
  { id: 'p16000', coins: 16000, price: 2999, t: 'Le trésor' },
];
export const coinPack = id => COIN_PACKS.find(p => p.id === id) || null;
export const euros = c => `${(c / 100).toFixed(2).replace('.', ',')} €`;
