/* Compagnons: ten fantastic creatures from the sagas, adopted with Balisou coins, fed with fantastic food, played with,
   cuddled. They grow (bébé → jeune → adulte → ancestral) when they are well looked after, rest when tired, and can be
   left in the care of a friend or a partner who accepts. Everything that changes with time is computed here
   (the same on the server and in the app). */

// the look of each creature is built in 3D in the app (client/src/pet3d.js) from these parts and colours
export const SPECIES = [
  { id: 'braise', name: 'Dragon de Braise', saga: 'La Saga des Dragons', price: 0, r: 'commune', icon: '🐉',
    look: { body: '#ff7a3d', belly: '#ffd27a', accent: '#c2410c', eye: '#e08a2a', horns: 'dragon', wings: 'bat', tail: 'dragon', ears: 'none', snout: true, spikes: true, glow: '#ffb347' },
    paint: {url: '/pets/braise-paint.webp', model: '/pets/braise-3d.glb', pieces: {body: [0.2041, 0.4783, 0.8278, 1.0], wingL: [0.0145, 0.2848, 0.3965, 0.6858], wingR: [0.6006, 0.2709, 0.987, 0.6765], tail: [0.6729, 0.7415, 0.8828, 0.9567], head: [0.2388, 0.0155, 0.78, 0.5186]}, rig: '/pets/braise-rig.webp', aspect: 1.0697, hingeL: [0.3546, 0.5526], hingeR: [0.6397, 0.5526], tail: [0.7019, 0.8932], neck: [0.4978, 0.5155], mouth: [0.4978, 0.4334], eyes: [[0.3936, 0.3096, 0.0579, 0.0681], [0.6078, 0.3096, 0.0579, 0.0681]], lid: '#f87c4e', lash: '#3a1004', breath: 'fire'},
    habitat: ['#3a1206', '#7a2a0c', '#ff8a3d'], likes: ['braise', 'piment', 'coeurlave'], text: 'Un petit dragon qui crache des étincelles quand il est content.' },
  { id: 'givre', name: 'Dragonne de Givre', saga: 'Les Dragons de Givre', price: 600, r: 'rare', icon: '❄️',
    look: { body: '#9fe6ff', belly: '#eafaff', accent: '#4fb3e8', eye: '#3a9be8', horns: 'crystal', wings: 'bat', tail: 'dragon', ears: 'none', snout: true, spikes: false, glow: '#c8f4ff' },
    paint: {url: '/pets/givre-paint.webp', model: '/pets/givre-3d.glb', pieces: {body: [0.2721, 0.4966, 0.7357, 1.0], wingL: [0.0104, 0.3649, 0.4089, 0.701], wingR: [0.5964, 0.3649, 0.9896, 0.6955], tail: [0.6628, 0.6159, 0.9766, 0.9698], head: [0.2096, 0.0137, 0.793, 0.5377]}, rig: '/pets/givre-rig.webp', aspect: 1.0535, hingeL: [0.3802, 0.5501], hingeR: [0.6198, 0.5501], tail: [0.6901, 0.8834], neck: [0.5, 0.5309], mouth: [0.5, 0.4486], eyes: [[0.3841, 0.3443, 0.0651, 0.0768], [0.6198, 0.3443, 0.0651, 0.0768]], lid: '#c6def1', lash: '#1f3a66', breath: 'frost'},
    habitat: ['#06192e', '#12406a', '#9fe6ff'], likes: ['flocon', 'aurore', 'baies'], text: 'Elle éternue des flocons et adore les nuits d\'aurore.',
  },
  { id: 'phenix', name: 'Phénix Solaire', saga: 'L\'Empire du Soleil', price: 1200, r: 'epique', icon: '🔥',
    look: { body: '#ffb020', belly: '#fff0b8', accent: '#e5482b', eye: '#e8641e', horns: 'none', wings: 'feather', tail: 'feather', ears: 'none', beak: true, crest: true, glow: '#ffd23f' },
    paint: {url: '/pets/phenix-paint.webp', model: '/pets/phenix-3d.glb', pieces: {body: [0.2259, 0.3311, 0.7834, 1.0], wingL: [0.0132, 0.3037, 0.3765, 0.7606], wingR: [0.642, 0.3256, 0.9432, 0.7141], tail: [0.5826, 0.6416, 0.9881, 0.9658], head: [0.2312, 0.0137, 0.7028, 0.5828]}, rig: '/pets/phenix-rig.webp', aspect: 1.0356, hingeL: [0.3448, 0.6019], hingeR: [0.6658, 0.6019], tail: [0.6063, 0.8208], neck: [0.5059, 0.5773], mouth: [0.4676, 0.4405], eyes: [[0.3725, 0.3666, 0.0608, 0.0629], [0.5667, 0.3899, 0.0608, 0.0657]], lid: '#fcc848', lash: '#7a3008', breath: 'fire'},
    habitat: ['#2a1300', '#7a3a05', '#ffc23d'], likes: ['soleil', 'pomme', 'braise'], text: 'Il renaît de ses cendres… et réclame son goûter.' },
  { id: 'kitsune', name: 'Renard-Esprit', saga: 'Les Esprits Totems', price: 600, r: 'rare', icon: '🦊',
    look: { body: '#e6eefa', belly: '#f6f9ff', accent: '#3ee6ff', eye: '#2bbfe0', horns: 'none', wings: 'none', tail: 'fox3', ears: 'fox', snout: true, glow: '#7affe0' },
    paint: {url: '/pets/kitsune-paint.webp', model: '/pets/kitsune-3d.glb', pieces: {body: [0.1225, 0.0081, 0.892, 1.0], tail: [0.0132, 0.3933, 0.9881, 0.9342], head: [0.191, 0.0322, 0.8129, 0.6523]}, rig: '/pets/kitsune-rig.webp', aspect: 1.0188, hingeL: [0.3913, 0.6711], hingeR: [0.6126, 0.6711], tail: [0.502, 0.8591], neck: [0.502, 0.647], mouth: [0.502, 0.5638], eyes: [[0.3913, 0.4765, 0.0606, 0.0644], [0.61, 0.4765, 0.0606, 0.0644]], lid: '#eceaec', lash: '#1a2a40', breath: 'spirit'},
    habitat: ['#061a24', '#0f3d4f', '#7affe0'], likes: ['etoile', 'miel', 'baies'], text: 'Trois queues, un cœur immense, et beaucoup de malice.' },
  { id: 'axolotl', name: 'Axolotl des Abysses', saga: 'Le Royaume des Abysses', price: 250, r: 'commune', icon: '🌊',
    look: { body: '#ff9ec4', belly: '#ffe0ec', accent: '#ff4f9a', eye: '#8a3a9a', horns: 'none', wings: 'none', tail: 'axolotl', ears: 'none', gills: true, glow: '#7fdcff' },
    paint: {url: '/pets/axolotl-paint.webp', model: '/pets/axolotl-3d.glb', pieces: {body: [0.0133, 0.3523, 0.6787, 1.0], tail: [0.5813, 0.5243, 0.988, 0.9584], head: [0.0133, 0.0139, 0.9173, 0.5479]}, rig: '/pets/axolotl-rig.webp', aspect: 1.0402, hingeL: [0.388, 0.6019], hingeR: [0.612, 0.6019], tail: [0.608, 0.81], neck: [0.5, 0.5354], mouth: [0.4613, 0.4355], eyes: [[0.308, 0.3315, 0.064, 0.0693], [0.6147, 0.3315, 0.064, 0.0693]], lid: '#f7b7cb', lash: '#7a2a5a', breath: 'bubbles'},
    habitat: ['#031a2a', '#07466a', '#3dd5ff'], likes: ['corail', 'lanterne', 'baies'], text: 'Il sourit tout le temps, même au fond des abysses.' },
  { id: 'meca', name: 'Petit Méca', saga: 'Le Cœur des Mécas', price: 250, r: 'commune', icon: '🤖',
    look: { body: '#e8a062', belly: '#ffe2bd', accent: '#6fd6ff', eye: '#6fd6ff', horns: 'antenna', wings: 'none', tail: 'none', ears: 'bolt', metal: true, screen: true, glow: '#6fd6ff' },
    paint: {url: '/pets/meca-paint.webp', model: '/pets/meca-3d.glb', pieces: {body: [0.0554, 0.5101, 0.9386, 1.0], tail: [0.6495, 0.7584, 0.8851, 0.8805], head: [0.0198, 0.0094, 0.9822, 0.545]}, rig: '/pets/meca-rig.webp', aspect: 0.6779, hingeL: [0.2396, 0.604], hingeR: [0.7703, 0.604], tail: [0.6851, 0.8188], neck: [0.505, 0.5396], mouth: [0.505, 0.4295], eyes: [[0.3386, 0.3691, 0.0871, 0.0671], [0.6752, 0.3691, 0.0871, 0.0671]], lid: '#1c2d37', lash: '#6fd6ff', breath: 'sparks'},
    habitat: ['#141a2a', '#2d3a55', '#7fb2ff'], likes: ['ecrou', 'etincelle', 'miel'], text: 'Un robot de cuivre qui ronronne quand on le câline.' },
  { id: 'licorne', name: 'Licorne des Nuages', saga: 'La Forêt Enchantée', price: 1200, r: 'epique', icon: '🦄',
    look: { body: '#efe6fb', belly: '#fbf6ff', accent: '#ff9ad5', eye: '#9a6be0', horns: 'unicorn', wings: 'none', tail: 'mane', ears: 'cat', snout: true, mane: true, glow: '#ffc8f0' },
    paint: {url: '/pets/licorne-paint.webp', model: '/pets/licorne-3d.glb', pieces: {body: [0.1505, 0.0692, 0.7173, 1.0], tail: [0.5775, 0.4953, 0.9863, 0.9145], head: [0.0152, 0.0109, 0.7188, 0.6594]}, rig: '/pets/licorne-rig.webp', aspect: 0.8928, hingeL: [0.2492, 0.7056], hingeR: [0.5532, 0.7056], tail: [0.614, 0.6784], neck: [0.3708, 0.654], mouth: [0.3556, 0.5563], eyes: [[0.2295, 0.4545, 0.0684, 0.0678], [0.5137, 0.4613, 0.0684, 0.0678]], lid: '#f3e1e1', lash: '#3a1a4a', breath: 'rainbow'},
    habitat: ['#1d1240', '#5b3aa0', '#ffb8e8'], likes: ['nuage', 'aurore', 'pomme'], text: 'Elle laisse un arc-en-ciel derrière elle quand elle court.' },
  { id: 'hibou', name: 'Hibou des Arcanes', saga: 'Les Arcanes', price: 600, r: 'rare', icon: '🦉',
    look: { body: '#7a4fd6', belly: '#d9c8ff', accent: '#ffd23f', eye: '#ffd23f', horns: 'none', wings: 'feather', tail: 'none', ears: 'tuft', beak: true, glow: '#c03dff' },
    paint: {url: '/pets/hibou-paint.webp', model: '/pets/hibou-3d.glb', pieces: {body: [0.2513, 0.0144, 0.75, 1.0], wingL: [0.0, 0.3175, 0.3763, 0.7859], wingR: [0.625, 0.319, 1.0, 0.7859], head: [0.2096, 0.0287, 0.7904, 0.5991]}, rig: '/pets/hibou-rig.webp', aspect: 1.1034, hingeL: [0.3411, 0.5934], hingeR: [0.6589, 0.5934], tail: [0.5, 0.8779], neck: [0.5, 0.5934], mouth: [0.5, 0.4253], eyes: [[0.3776, 0.3678, 0.0807, 0.0891], [0.6198, 0.3678, 0.0807, 0.0891]], lid: '#b293b2', lash: '#2a1050', breath: 'stars'},
    habitat: ['#120a2a', '#35206a', '#c08aff'], likes: ['champignon', 'lune', 'etoile'], text: 'Il lit dans les étoiles et connaît tous tes secrets.' },
  { id: 'golem', name: 'Golem de Cristal', saga: 'Le Royaume de Cristal', price: 2500, r: 'legendaire', icon: '💎',
    look: { body: '#5effd8', belly: '#c9fff2', accent: '#2a9d8f', eye: '#3fe0c0', horns: 'crystal', wings: 'none', tail: 'none', ears: 'none', crystal: true, glow: '#5effd8' },
    paint: {url: '/pets/golem-paint.webp', model: '/pets/golem-3d.glb', pieces: {body: [0.2143, 0.592, 0.7799, 1.0], wingL: [0.0637, 0.592, 0.3012, 0.8006], wingR: [0.7124, 0.592, 0.9614, 0.7898], head: [0.0193, 0.0155, 0.9826, 0.6507]}, rig: '/pets/golem-rig.webp', aspect: 0.8006, hingeL: [0.251, 0.6646], hingeR: [0.7587, 0.6646], tail: [0.5058, 0.9351], neck: [0.5058, 0.6368], mouth: [0.5058, 0.5023], eyes: [[0.3147, 0.3632, 0.1004, 0.0896], [0.6815, 0.3632, 0.1004, 0.0896]], lid: '#d2f8f4', lash: '#1e5a52', breath: 'crystal'},
    habitat: ['#04191a', '#0b4a48', '#5effd8'], likes: ['cristal', 'lune', 'ecrou'], text: 'Un géant de cristal tout doux, qui brille quand il rêve.' },
  { id: 'chatneon', name: 'Chat de Néo-Ville', saga: 'Les Nuits de Néo-Ville', price: 1200, r: 'epique', icon: '🐈‍⬛',
    look: { body: '#463d6e', belly: '#6c6199', accent: '#ff2ea6', eye: '#3ee6ff', horns: 'none', wings: 'none', tail: 'cat', ears: 'cat', snout: true, stripes: true, glow: '#ff2ea6' },
    paint: {url: '/pets/chatneon-paint.webp', model: '/pets/chatneon-3d.glb', pieces: {body: [0.2641, 0.5805, 0.787, 1.0], tail: [0.7148, 0.6603, 0.9842, 0.9585], head: [0.0176, 0.0159, 0.9718, 0.6491]}, rig: '/pets/chatneon-rig.webp', aspect: 0.9059, hingeL: [0.3539, 0.7033], hingeR: [0.6496, 0.7033], tail: [0.75, 0.9107], neck: [0.5018, 0.6348], mouth: [0.4771, 0.4641], eyes: [[0.2923, 0.3604, 0.0845, 0.0797], [0.6743, 0.3604, 0.0845, 0.0797]], lid: '#483d92', lash: '#14102a', breath: 'neon'},
    habitat: ['#0d0820', '#2a0c4a', '#ff2ea6'], likes: ['lanterne', 'etincelle', 'corail'], text: 'Il dort le jour et brille de mille néons la nuit.' },
];
// the 3D view only receives the look: it carries the painting too (client/src/petPaint.js)
for (const s of SPECIES) if (s.paint) s.look.paint = s.paint;
export const speciesOf = id => SPECIES.find(s => s.id === id) || null;

// food: fantastic, each with its effects (satiety, joy, energy, growth); « biscuit » is free and always there
export const FOODS = [
  { id: 'biscuit', name: 'Biscuit d\'étoile', icon: '⭐', price: 0, sat: 18, joy: 2, nrg: 0, xp: 4, text: 'Le classique. Gratuit et toujours dans la poche.' },
  { id: 'baies', name: 'Baies de lune', icon: '🫐', price: 12, sat: 25, joy: 8, nrg: 4, xp: 10, text: 'Elles brillent doucement dans le noir.' },
  { id: 'braise', name: 'Braises dorées', icon: '🔥', price: 25, sat: 35, joy: 10, nrg: 10, xp: 16, text: 'Croustillantes, chaudes : le régal des dragons.' },
  { id: 'piment', name: 'Piment volcanique', icon: '🌶️', price: 30, sat: 20, joy: 25, nrg: 15, xp: 18, text: 'Une flamme de joie, attention aux étincelles.' },
  { id: 'coeurlave', name: 'Cœur de lave', icon: '❤️‍🔥', price: 80, sat: 50, joy: 30, nrg: 25, xp: 40, text: 'Un festin rare, cueilli au fond d\'un volcan.' },
  { id: 'flocon', name: 'Flocons sucrés', icon: '❄️', price: 20, sat: 28, joy: 14, nrg: 6, xp: 14, text: 'Ils fondent sur la langue comme du sucre glace.' },
  { id: 'aurore', name: 'Nectar d\'aurore', icon: '🌈', price: 60, sat: 30, joy: 35, nrg: 20, xp: 32, text: 'Récolté goutte à goutte dans les aurores boréales.' },
  { id: 'soleil', name: 'Graines de soleil', icon: '🌻', price: 35, sat: 32, joy: 15, nrg: 20, xp: 20, text: 'Chaque graine garde un rayon de soleil.' },
  { id: 'pomme', name: 'Pomme d\'or', icon: '🍎', price: 45, sat: 40, joy: 20, nrg: 12, xp: 24, text: 'Elle pousse dans le jardin des légendes.' },
  { id: 'etoile', name: 'Poussière d\'étoile', icon: '✨', price: 40, sat: 15, joy: 30, nrg: 18, xp: 22, text: 'Une pincée, et les yeux se mettent à briller.' },
  { id: 'miel', name: 'Miel de lune', icon: '🍯', price: 25, sat: 30, joy: 18, nrg: 8, xp: 15, text: 'Doux et doré, fait par les abeilles de la nuit.' },
  { id: 'corail', name: 'Sushi de corail', icon: '🍣', price: 30, sat: 36, joy: 12, nrg: 10, xp: 17, text: 'La spécialité des abysses.' },
  { id: 'lanterne', name: 'Poisson-lanterne', icon: '🐟', price: 35, sat: 38, joy: 16, nrg: 12, xp: 19, text: 'Il éclaire le ventre de celui qui le mange.' },
  { id: 'ecrou', name: 'Écrous caramélisés', icon: '🔩', price: 20, sat: 30, joy: 12, nrg: 16, xp: 14, text: 'Croquants, au caramel d\'huile de cuivre.' },
  { id: 'etincelle', name: 'Bonbons étincelle', icon: '⚡', price: 28, sat: 14, joy: 26, nrg: 30, xp: 16, text: 'Ça pétille et ça redonne de l\'énergie.' },
  { id: 'nuage', name: 'Barbe à papa de nuage', icon: '☁️', price: 30, sat: 22, joy: 28, nrg: 8, xp: 17, text: 'Cueillie au-dessus de la forêt enchantée.' },
  { id: 'champignon', name: 'Champignon lumineux', icon: '🍄', price: 22, sat: 26, joy: 16, nrg: 10, xp: 14, text: 'Il pousse là où les fées ont dansé.' },
  { id: 'lune', name: 'Gâteau de lune', icon: '🥮', price: 50, sat: 42, joy: 22, nrg: 15, xp: 28, text: 'Fourré à la crème d\'étoile filante.' },
  { id: 'cristal', name: 'Cristal sucré', icon: '💎', price: 55, sat: 40, joy: 18, nrg: 22, xp: 30, text: 'Il croque comme un bonbon et brille comme un diamant.' },
];
export const foodOf = id => FOODS.find(f => f.id === id) || null;

export const STAGES = [
  { id: 0, name: 'Œuf', xp: 0 },
  { id: 1, name: 'Bébé', xp: 0 },
  { id: 2, name: 'Jeune', xp: 250 },
  { id: 3, name: 'Adulte', xp: 1000 },
  { id: 4, name: 'Ancestral', xp: 3000 },
];
export const HATCH_WARMS = 3; // an egg hatches after being warmed 3 times
export const XP_DAY = 260; // growth gained per day at most
export const PLAY_COST = 12; // energy a game costs
export const COOLDOWN = { play: 20 * 60e3, hug: 5 * 60e3, feed: 2 * 60e3 };
export const SITTER_COINS = 5, SITTER_COINS_DAY = 40;

// per hour: satiety and joy go down; energy goes down awake and comes back asleep
const RATE = { sat: 5, joy: 3.5, nrg: 2.5, nrgSleep: 22 };
const clamp = x => Math.max(0, Math.min(100, x));
/** The pet now: stats moved on since « at », asleep or awake. sleepUntil: a nap started by tapping « Sieste ». */
export function petNow(p, now = Date.now()) {
  const t0 = Date.parse(p.at) || now, h = Math.max(0, (now - t0) / 3600e3);
  const napEnd = p.nap_until ? Date.parse(p.nap_until) : 0;
  const napH = napEnd > t0 ? Math.min(h, (napEnd - t0) / 3600e3) : 0;
  const sat = clamp(p.sat - RATE.sat * h * (napH ? 0.5 : 1));
  const joy = clamp(p.joy - RATE.joy * (h - napH));
  let nrg = clamp(p.nrg + RATE.nrgSleep * napH - RATE.nrg * (h - napH));
  // exhausted: it falls asleep on its own (and gets its energy back slowly)
  const asleep = napEnd > now || nrg < 8;
  if (nrg < 8 && napEnd <= now) nrg = clamp(nrg + 4 * Math.min(h, 3));
  return { sat: Math.round(sat), joy: Math.round(joy), nrg: Math.round(nrg), asleep, napUntil: napEnd > now ? new Date(napEnd).toISOString() : null };
}
/** Its mood, from its needs: radieux, heureux, bien, triste, affamé, épuisé. */
export function moodOf(s) {
  if (s.sat < 20) return { id: 'faim', name: 'Affamé', smile: -0.6 };
  if (s.nrg < 15) return { id: 'fatigue', name: 'Épuisé', smile: -0.2 };
  const avg = (s.sat + s.joy + s.nrg) / 3;
  if (s.joy < 25) return { id: 'triste', name: 'Triste', smile: -0.8 };
  if (avg >= 80) return { id: 'radieux', name: 'Radieux', smile: 1 };
  if (avg >= 60) return { id: 'heureux', name: 'Heureux', smile: 0.7 };
  return { id: 'bien', name: 'Tranquille', smile: 0.25 };
}
/** How much of the growth an action gives: a pet well looked after grows, a neglected one hardly. */
export const careFactor = s => { const avg = (s.sat + s.joy + s.nrg) / 3; return avg >= 60 ? 1 : avg >= 35 ? 0.5 : 0.2; };
export const stageFor = xp => (xp >= 3000 ? 4 : xp >= 1000 ? 3 : xp >= 250 ? 2 : 1);
/** Its temperament, from how it is looked after. */
export function temperOf(p) {
  const f = p.feeds || 0, pl = p.plays || 0, h = p.hugs || 0, n = f + pl + h;
  if (n < 6) return null;
  if (pl >= f && pl >= h) return 'Joueur';
  if (h >= f && h >= pl) return 'Câlin';
  return 'Gourmand';
}
