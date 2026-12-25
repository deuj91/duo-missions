/* The futuristic collection: 10 series of 46 cards, drawn by a generator (client/src/futurArt.jsx) from each card's id.
   Names, rarities and series are fixed here so the server and the app agree. They come from boosters. */

// a small seeded random generator (same results on the server and in the app)
export function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// [noun, gender] — invariable words after it, so the names stay correct in French
const ADJ = ['Azur', 'Néon', 'Quantique', 'Solaire', 'Fantôme', 'Prisme', 'Nova', 'Zénith', 'Oméga', 'Écarlate', 'Cobalt', 'Spectre', 'Titane', 'Hélix', 'Vortex', 'Polaire', 'Magenta', 'Lunaire', 'Alpha', 'Onyx'];
// each word has its light: the drawing takes this colour
export const ADJ_COLOR = { Azur: '#2ec5ff', Néon: '#ff2ea6', Quantique: '#8a6cff', Solaire: '#ffb020', Fantôme: '#b8c7ff', Prisme: '#5effd8', Nova: '#ff6a3d', Zénith: '#ffe14a', Oméga: '#c03dff', Écarlate: '#ff2e4d',
  Cobalt: '#3d6bff', Spectre: '#9affea', Titane: '#d4dcea', Hélix: '#3dff8a', Vortex: '#a13dff', Polaire: '#bff4ff', Magenta: '#ff3df2', Lunaire: '#e8e0ff', Alpha: '#3dffc8', Onyx: '#8a90b0' };
export const FUTUR_SERIES = [
  { id: 'neon', name: 'Néo-Ville', icon: '🌃', how: 'Les nuits sans fin d\'une ville de néons', nouns: [['Tour', 'f'], ['Ruelle', 'f'], ['Enseigne', 'f'], ['Skyline', 'f'], ['District', 'm'], ['Toit', 'm'], ['Boulevard', 'm'], ['Quartier', 'm'], ['Station', 'f'], ['Arcade', 'f'], ['Passerelle', 'f'], ['Néon', 'm']] },
  { id: 'mecas', name: 'Mécas', icon: '🤖', how: 'Des robots compagnons venus de l\'an 3000', nouns: [['Méca', 'm'], ['Androïde', 'm'], ['Sentinelle', 'f'], ['Drone', 'm'], ['Golem', 'm'], ['Unité', 'f'], ['Cyborg', 'm'], ['Gardien', 'm'], ['Automate', 'm'], ['Titan', 'm'], ['Pilote', 'm'], ['Machine', 'f']] },
  { id: 'cosmos', name: 'Cosmos', icon: '🪐', how: 'Les planètes et les étoiles les plus lointaines', nouns: [['Planète', 'f'], ['Lune', 'f'], ['Nébuleuse', 'f'], ['Étoile', 'f'], ['Galaxie', 'f'], ['Comète', 'f'], ['Astre', 'm'], ['Anneau', 'm'], ['Pulsar', 'm'], ['Monde', 'm'], ['Orbite', 'f'], ['Quasar', 'm']] },
  { id: 'cristaux', name: 'Cristaux', icon: '💎', how: 'Des gemmes qui captent la lumière du futur', nouns: [['Cristal', 'm'], ['Gemme', 'f'], ['Quartz', 'm'], ['Prisme', 'm'], ['Éclat', 'm'], ['Géode', 'f'], ['Diamant', 'm'], ['Amas', 'm'], ['Obélisque', 'm'], ['Facette', 'f'], ['Pierre', 'f'], ['Cœur', 'm']] },
  { id: 'synth', name: 'Synthwave', icon: '🌅', how: 'Le coucher de soleil rétro-futuriste éternel', nouns: [['Horizon', 'm'], ['Couchant', 'm'], ['Route', 'f'], ['Grille', 'f'], ['Palmier', 'm'], ['Mirage', 'm'], ['Soleil', 'm'], ['Vallée', 'f'], ['Rivage', 'm'], ['Bolide', 'm'], ['Pyramide', 'f'], ['Rêve', 'm']] },
  { id: 'holo', name: 'Totems holo', icon: '🦊', how: 'Les esprits-animaux en hologramme', nouns: [['Renard', 'm'], ['Loup', 'm'], ['Hibou', 'm'], ['Cerf', 'm'], ['Tigre', 'm'], ['Corbeau', 'm'], ['Lynx', 'm'], ['Taureau', 'm'], ['Panthère', 'f'], ['Chouette', 'f'], ['Louve', 'f'], ['Dragon', 'm']] },
  { id: 'vaisseaux', name: 'Vaisseaux', icon: '🚀', how: 'La flotte qui traverse la galaxie', nouns: [['Vaisseau', 'm'], ['Croiseur', 'm'], ['Chasseur', 'm'], ['Navette', 'f'], ['Frégate', 'f'], ['Éclaireur', 'm'], ['Intercepteur', 'm'], ['Cargo', 'm'], ['Corvette', 'f'], ['Voilier', 'm'], ['Sonde', 'f'], ['Arche', 'f']] },
  { id: 'glitch', name: 'Glitch', icon: '👾', how: 'Les bugs les plus beaux du réseau', nouns: [['Pixel', 'm'], ['Signal', 'm'], ['Écho', 'm'], ['Code', 'm'], ['Bug', 'm'], ['Fréquence', 'f'], ['Trame', 'f'], ['Fragment', 'm'], ['Virus', 'm'], ['Onde', 'f'], ['Matrice', 'f'], ['Erreur', 'f']] },
  { id: 'bio', name: 'Bio-lumière', icon: '🪼', how: 'Les créatures qui brillent au fond des océans', nouns: [['Méduse', 'f'], ['Corail', 'm'], ['Champignon', 'm'], ['Spore', 'f'], ['Plancton', 'm'], ['Algue', 'f'], ['Luciole', 'f'], ['Anémone', 'f'], ['Racine', 'f'], ['Lagon', 'm'], ['Bulle', 'f'], ['Abysse', 'm']] },
  { id: 'runes', name: 'Runes quantiques', icon: '🔯', how: 'Les symboles qui relient les dimensions', nouns: [['Rune', 'f'], ['Sceau', 'm'], ['Sigil', 'm'], ['Cercle', 'm'], ['Portail', 'm'], ['Mandala', 'm'], ['Glyphe', 'm'], ['Oracle', 'm'], ['Spirale', 'f'], ['Clé', 'f'], ['Talisman', 'm'], ['Axe', 'm']] },
];
export const PER_SERIES = 44; // 44 cards + the cover = 5 full binder pages of 9
const rarityAt = i => (i % 15 === 14 ? 'legendaire' : i % 8 === 7 ? 'epique' : i % 3 === 2 ? 'rare' : 'commune');
const article = (n, g) => (/^[AEIOUÉÈÊÂÎÔ]/i.test(n) ? 'L\'' : g === 'f' ? 'La ' : 'Le ');

/** All the futuristic series, with their cards: { id: 'f-neon-07', name, r, series, gen } */
export const FUTUR = FUTUR_SERIES.map(s => {
  // each noun in turn, with a different word each time (spread out, never twice the same name)
  const rnd = seeded(`names:${s.id}`);
  const nouns = [...s.nouns], adj = [...ADJ];
  for (const arr of [nouns, adj]) for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  const items = Array.from({ length: PER_SERIES }, (_, i) => {
    const k = Math.floor(i / nouns.length), r0 = i % nouns.length;
    const [n, g] = nouns[r0], a = adj[(k * 3 + r0 * 5) % adj.length];
    const r = rarityAt(i);
    return { id: `f-${s.id}-${String(i + 1).padStart(2, '0')}`, name: `${article(n, g)}${n} ${a}`, e: s.icon, r, how: 'À trouver dans les boosters', rule: ['booster', 1], futur: true, noun: s.nouns.findIndex(x => x[0] === n), adj: a };
  });
  return { id: s.id, name: s.name, icon: s.icon, how: s.how, items, futur: true };
});

const FUTUR_BY_ID = new Map(FUTUR.flatMap(s => s.items.map((p, i) => [p.id, { ...p, series: s.id, i }])));
/** A futuristic card by its id (with its series and its place in the series), or null. */
export const futurOf = id => FUTUR_BY_ID.get(id) || null;
