/* v15: the daily booster, the 7-day reward, limited (ephemeral) cards, titles. */

// limited cards: they can only be claimed during their 48 hours (month-day, local time), each year
export const EPHEMERAL = [
  { id: 'renne', name: 'Le Renne étoilé', e: '🦌', r: 'epique', how: 'Édition limitée de Noël (24 et 25 décembre)', from: '12-24', to: '12-25' },
  { id: 'fusee', name: 'La Fusée du Nouvel An', e: '🚀', r: 'epique', how: 'Édition limitée du Nouvel An (31 décembre et 1er janvier)', from: '12-31', to: '01-01' },
  { id: 'colombes', name: 'Les Colombes', e: '🕊️', r: 'epique', how: 'Édition limitée de la Saint-Valentin (13 et 14 février)', from: '02-13', to: '02-14' },
  { id: 'vinyle', name: 'Le Vinyle d\'or', e: '💿', r: 'epique', how: 'Édition limitée de la Fête de la musique (20 et 21 juin)', from: '06-20', to: '06-21' },
  { id: 'feuille', name: 'La Feuille d\'automne', e: '🍁', r: 'epique', how: 'Édition limitée du premier week-end d\'automne (22 et 23 septembre)', from: '09-22', to: '09-23' },
  { id: 'chauvesouris', name: 'La Chauve-souris', e: '🦇', r: 'epique', how: 'Édition limitée d\'Halloween (30 et 31 octobre)', from: '10-30', to: '10-31' },
];
const md = d => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Is this limited card claimable on this local date? (windows may cross the new year) */
export function eventActive(ev, local) {
  const t = md(local);
  return ev.from <= ev.to ? t >= ev.from && t <= ev.to : t >= ev.from || t <= ev.to;
}
/** When the window of a limited card ends (end of its last day, local) and when it next opens. */
export function eventDates(ev, local) {
  const y = local.getFullYear();
  const mk = (s, yy, end) => { const [m, d] = s.split('-').map(Number); return end ? new Date(yy, m - 1, d, 23, 59, 59) : new Date(yy, m - 1, d); };
  if (eventActive(ev, local)) {
    const endY = ev.from > ev.to && md(local) >= ev.from ? y + 1 : y;
    return { active: true, ends: mk(ev.to, endY, true) };
  }
  let start = mk(ev.from, y);
  if (start < local) start = mk(ev.from, y + 1);
  return { active: false, opens: start };
}

// the daily booster: 3 cards; rarity odds; a shiny one now and then
export const BOOSTER_SIZE = 3;
export const BOOSTER_ODDS = [['commune', 60], ['rare', 28], ['epique', 10], ['legendaire', 2]];
export const SHINY_ODDS = 6; // in 100
// a prismatic card: the rarest finish of all, 1 card in 100 (any rarity)
export const PRISM_ODDS = 1; // in 100

// boosters bought with coins in the shop: the last card is at least of the rarity given
// pool: 'futur' (the 10 futuristic series), 'all', or a series id (themed boosters)
export const BOOSTER_PACKS = [
  { id: 'neo', name: 'Booster Légendes', n: 5, price: 120, min: 'rare', pool: 'futur', t: '5 cartes des dix sagas, dont une rare ou mieux' },
  { id: 'prestige', name: 'Booster Prestige', n: 7, price: 450, min: 'epique', pool: 'all', shiny: 2, t: '7 cartes, dont une épique ou mieux, et 2 fois plus de brillantes' },
  { id: 'romance', name: 'Booster Romance', n: 4, price: 160, min: 'rare', pool: 'coeur', t: '4 cartes de la série Cœur à cœur' },
  { id: 'aventure', name: 'Booster Aventure', n: 4, price: 160, min: 'rare', pool: 'explorateur', t: '4 cartes de la série Explorateur' },
  { id: 'neon', name: 'Booster Néo-Ville', n: 5, price: 180, min: 'rare', pool: 'neon', t: '5 chapitres de « Les Nuits de Néo-Ville »' },
  { id: 'mecas', name: 'Booster Mécas', n: 5, price: 180, min: 'rare', pool: 'mecas', t: '5 chapitres de « Le Cœur des Mécas »' },
  { id: 'cosmos', name: 'Booster Odyssée', n: 5, price: 180, min: 'rare', pool: 'cosmos', t: "5 chapitres de « L'Odyssée Stellaire »" },
  { id: 'cristaux', name: 'Booster Cristal', n: 5, price: 180, min: 'rare', pool: 'cristaux', t: '5 chapitres de « Le Royaume de Cristal »' },
  { id: 'synth', name: 'Booster Soleil', n: 5, price: 180, min: 'rare', pool: 'synth', t: "5 chapitres de « L'Empire du Soleil »" },
  { id: 'holo', name: 'Booster Esprits', n: 5, price: 180, min: 'rare', pool: 'holo', t: '5 chapitres de « Les Esprits Totems »' },
  { id: 'vaisseaux', name: 'Booster Dragons', n: 5, price: 180, min: 'rare', pool: 'vaisseaux', t: '5 chapitres de « La Saga des Dragons »' },
  { id: 'glitch', name: 'Booster Forêt Enchantée', n: 5, price: 180, min: 'rare', pool: 'glitch', t: '5 chapitres de « La Forêt Enchantée »' },
  { id: 'bio', name: 'Booster Abysses', n: 5, price: 180, min: 'rare', pool: 'bio', t: '5 chapitres de « Le Royaume des Abysses »' },
  { id: 'runes', name: 'Booster Arcanes', n: 5, price: 180, min: 'rare', pool: 'runes', t: '5 chapitres de « Les Arcanes »' },
];
export const boosterPack = id => BOOSTER_PACKS.find(x => x.id === id) || null;

// the 7-day reward: missing a day starts again at day 1
export const LOGIN_TRACK = [
  { day: 1, coins: 20, t: '20 pièces' },
  { day: 2, coins: 30, t: '30 pièces' },
  { day: 3, sticker: true, t: 'Un sticker rare' },
  { day: 4, coins: 40, t: '40 pièces' },
  { day: 5, booster: 1, t: 'Un booster en plus' },
  { day: 6, coins: 60, t: '60 pièces' },
  { day: 7, coins: 150, card: 'rare', t: 'Le coffre : 150 pièces et une carte rare' },
];

// titles shown under your name; earned by playing
export const TITLES = [
  { id: 'recrue', name: 'Nouvelle recrue', how: 'Bienvenue sur Loove' },
  { id: 'aventurier', name: 'Aventurier', how: '25 missions réussies' },
  { id: 'collectionneur', name: 'Collectionneur', how: '24 cartes dans ton classeur' },
  { id: 'maitre', name: 'Maître du classeur', how: 'Les 48 cartes de base' },
  { id: 'futuriste', name: 'Futuriste', how: '100 cartes futuristes' },
  { id: 'archiviste', name: 'Archiviste du futur', how: 'Une série futuriste complète' },
  { id: 'chanceux', name: 'Main chanceuse', how: 'Une carte brillante' },
  { id: 'negociant', name: 'Négociant', how: '3 échanges de cartes' },
  { id: 'fidele', name: 'Fidèle au poste', how: '7 jours de récompenses d\'affilée' },
  { id: 'chasseur', name: 'Chasseur d\'éphémères', how: '3 cartes éphémères' },
  { id: 'nocturne', name: 'Explorateur nocturne', how: 'La carte du Hibou' },
  { id: 'levetot', name: 'Lève-tôt', how: 'La carte du Coq' },
  { id: 'ami', name: 'Ami en or', how: 'Une série de 30 jours avec un ami' },
  { id: 'romantique', name: 'Grand romantique', how: '10 rendez-vous acceptés' },
  { id: 'agent', name: 'Agent spécial', how: 'Palier 4 du passe de saison' },
  { id: 'legende', name: 'Légende de la ville', how: 'Palier 9 du passe de saison' },
  { id: 'prisme', name: 'Éclat prismatique', how: 'Une carte prismatique' },
  // one per saga, for whoever completes it (the 44 chapters)
  { id: 'saga-vaisseaux', name: 'Dompteur de dragons', how: 'La Saga des Dragons complète', saga: 'vaisseaux' },
  { id: 'saga-glitch', name: 'Gardien de la forêt', how: 'La Forêt Enchantée complète', saga: 'glitch' },
  { id: 'saga-bio', name: 'Souverain des abysses', how: 'Le Royaume des Abysses complet', saga: 'bio' },
  { id: 'saga-cosmos', name: 'Voyageur des étoiles', how: 'L\'Odyssée Stellaire complète', saga: 'cosmos' },
  { id: 'saga-neon', name: 'Légende de Néo-Ville', how: 'Les Nuits de Néo-Ville complètes', saga: 'neon' },
  { id: 'saga-mecas', name: 'Cœur de méca', how: 'Le Cœur des Mécas complet', saga: 'mecas' },
  { id: 'saga-runes', name: 'Maître des arcanes', how: 'Les Arcanes complètes', saga: 'runes' },
  { id: 'saga-cristaux', name: 'Âme de cristal', how: 'Le Royaume de Cristal complet', saga: 'cristaux' },
  { id: 'saga-holo', name: 'Ami des esprits', how: 'Les Esprits Totems complets', saga: 'holo' },
  { id: 'saga-synth', name: 'Enfant du soleil', how: 'L\'Empire du Soleil complet', saga: 'synth' },
];
// what completing a saga gives: these coins, the saga's title and a prismatic copy of its last chapter
export const SAGA_REWARD_COINS = 300;
export const titleOf = id => TITLES.find(t => t.id === id) || null;
