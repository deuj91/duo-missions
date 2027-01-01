import { on } from './features.js';

/* Themes to unlock by playing: avatar frames (seen by everyone), app colours and chat wallpapers.
   « need »: missions = missions réussies (ever), streak = best friend streak (days), tier = loyalty tier, wheel = won at the wheel. */
const ITEMS = [
  { id: 'accent-emeraude', kind: 'accent', key: 'emeraude', name: 'Couleur Émeraude', color: '#19d38a', how: '5 missions réussies', need: { missions: 5 } },
  { id: 'accent-rubis', kind: 'accent', key: 'rubis', name: 'Couleur Rubis', color: '#ff2d55', how: 'Une série de 3 jours avec un ami', need: { streak: 3 } },
  { id: 'accent-platine', kind: 'accent', key: 'platine', name: 'Couleur Platine', color: '#c3cdf5', how: 'Atteindre le palier Argent', need: { tier: 'argent' } },
  { id: 'accent-glace', kind: 'accent', key: 'glace', name: 'Couleur Glace', color: '#6fe3ff', how: 'À gagner à la roue du jour', need: { wheel: true } },
  { id: 'frame-aurora', kind: 'frame', key: 'frame-aurora', name: 'Cadre Aurore', how: '10 missions réussies', need: { missions: 10 } },
  { id: 'frame-fire', kind: 'frame', key: 'frame-fire', name: 'Cadre Flamme', how: 'Une série de 7 jours avec un ami', need: { streak: 7 } },
  { id: 'frame-galaxy', kind: 'frame', key: 'frame-galaxy', name: 'Cadre Galaxie', how: 'Atteindre le palier Or', need: { tier: 'or' } },
  { id: 'frame-ice', kind: 'frame', key: 'frame-ice', name: 'Cadre Givré', how: 'À gagner à la roue du jour', need: { wheel: true } },
  { id: 'wall-braise', kind: 'wall', key: 'braise', name: 'Fond Braise', how: 'Une série de 14 jours avec un ami', need: { streak: 14 } },
  { id: 'wall-cosmos', kind: 'wall', key: 'cosmos', name: 'Fond Cosmos', how: '30 missions réussies', need: { missions: 30 } },
  { id: 'wall-cristal', kind: 'wall', key: 'cristal', name: 'Fond Cristal', how: 'Atteindre le palier Diamant', need: { tier: 'diamant' } },
];
// with the tiers and the wheel put aside, what they gave is won with missions instead (« rare »: also in the calendar)
const STREAK_FOR = { 3: 8, 7: 12, 14: 35 }; // and without the streaks
const MISSIONS_FOR = { argent: 15, or: 25, diamant: 60, 'accent-glace': 20, 'frame-ice': 40 };
export const UNLOCKS = ITEMS.map(u => {
  const rare = !!u.need.wheel, n = u.need.tier && !on('fidelite') ? MISSIONS_FOR[u.need.tier] : rare && !on('roue') ? MISSIONS_FOR[u.id] : u.need.streak && !on('scores') ? STREAK_FOR[u.need.streak] : 0;
  return { ...u, ...(rare ? { rare } : {}), ...(n ? { how: `${n} missions réussies`, need: { missions: n } } : {}) };
});
export const unlockOf = id => UNLOCKS.find(u => u.id === id) || null;
export const lockedAccent = key => UNLOCKS.find(u => u.kind === 'accent' && u.key === key) || null;
export const lockedWall = key => UNLOCKS.find(u => u.kind === 'wall' && u.key === key) || null;

/* The wheel of the day: 8 slices, drawn by the server. */
export const WHEEL = [
  { k: 'p10', label: '+10 points', icon: '✨', color: '#7c5cff' },
  { k: 'mission', label: 'Mission surprise', icon: '🎯', color: '#ff3d8b' },
  { k: 'p25', label: '+25 points', icon: '💫', color: '#2ee6ff' },
  { k: 'sticker', label: 'Sticker rare', icon: '🪩', color: '#ffb347' },
  { k: 'p10', label: '+10 points', icon: '✨', color: '#7c5cff' },
  { k: 'mission', label: 'Mission surprise', icon: '🎯', color: '#ff3d8b' },
  { k: 'p50', label: '+50 points', icon: '🌟', color: '#19d38a' },
  { k: 'theme', label: 'Thème rare', icon: '🎨', color: '#ff7a4d' },
];
// chances (in %) of each kind of slice
export const WHEEL_ODDS = { p10: 30, mission: 30, p25: 14, sticker: 12, p50: 6, theme: 8 };
// surprise missions the wheel can give (to send to someone, or to do yourself)
export const WHEEL_MISSIONS = [
  { title: 'Un selfie devant un coucher de soleil', description: 'Trouve un beau point de vue et envoie la photo avant que le soleil disparaisse.', category: 'surprise' },
  { title: 'Un compliment inattendu', description: 'Fais un compliment sincère à quelqu\'un que tu croises aujourd\'hui, puis raconte.', category: 'romance' },
  { title: 'Le café le plus original du coin', description: 'Trouve le café le plus surprenant du quartier et commande quelque chose que tu n\'as jamais goûté.', category: 'sortie' },
  { title: 'La chanson de notre histoire', description: 'Envoie la chanson qui te fait penser à vous, avec un message qui explique pourquoi.', category: 'romance' },
  { title: '10 000 pas ensemble', description: 'Une grande balade aujourd\'hui : au moins 10 000 pas, et une photo de l\'endroit le plus loin.', category: 'sport' },
  { title: 'Cuisine un plat d\'un autre pays', description: 'Choisis un pays au hasard sur une carte et cuisine une de ses spécialités.', category: 'sortie' },
  { title: 'Une photo en noir et blanc artistique', description: 'Une ombre, un reflet, une rue vide : fais la plus belle photo en noir et blanc de la semaine.', category: 'surprise' },
  { title: 'Un petit mot caché', description: 'Cache un petit mot doux là où l\'autre le trouvera sans s\'y attendre.', category: 'romance' },
  { title: 'Le dessert le plus fou de la ville', description: 'Trouvez le dessert le plus spectaculaire du coin et partagez-le.', category: 'sortie' },
  { title: 'Danse 30 secondes en pleine rue', description: 'Mets ta chanson préférée et danse 30 secondes dehors. Vidéo obligatoire !', category: 'surprise' },
];
