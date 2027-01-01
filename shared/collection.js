import { on } from './features.js';
import { EPHEMERAL } from './cards.js';
import { FUTUR } from './futur.js';
/* The Balisou collection: original pieces to find, in 6 series. Each one is unlocked in its own way (playing, friends,
   love, the calendar, secrets). Secret ones show « ??? » until found. Rarity: commune, rare, epique, legendaire.
   rule: [stat, at least] — the stats are counted by the server (collectionStats). */
export const RARITY = {
  commune: { name: 'Commune', color: '#9aa3c7' },
  rare: { name: 'Rare', color: '#2ee6ff' },
  epique: { name: 'Épique', color: '#b26bff' },
  legendaire: { name: 'Légendaire', color: '#ffc23d' },
};
export const SERIES = [
  { id: 'debuts', name: 'Premiers pas', icon: '🌱', items: [
    { id: 'graine', name: 'La Graine', e: '🌱', r: 'commune', how: 'Réussir ta première mission', rule: ['done', 1] },
    { id: 'plume', name: 'La Plume', e: '🪶', r: 'commune', how: 'Envoyer ton premier message', rule: ['msgs', 1] },
    { id: 'lanterne', name: 'La Lanterne', e: '🏮', r: 'commune', how: 'Publier ta première story', rule: ['stories', 1] },
    { id: 'boussole', name: 'La Boussole', e: '🧭', r: 'commune', how: 'Donner ta première mission', rule: ['gave', 1] },
    { id: 'micro', name: 'Le Micro d\'or', e: '🎙️', r: 'commune', how: 'Envoyer ton premier vocal', rule: ['voices', 1] },
    { id: 'cle', name: 'La Clé', e: '🗝️', r: 'commune', how: 'Ajouter ton premier ami', rule: ['friends', 1] },
    { id: 'roue', name: 'Le Ticket', e: '🎟️', r: 'commune', how: 'Tourner la roue du jour', rule: ['spins', 1] },
    { id: 'epingle', name: 'L\'Épingle', e: '📌', r: 'rare', how: 'Épingler un message', rule: ['pins', 1] },
  ] },
  { id: 'explorateur', name: 'Explorateur', icon: '🗺️', items: [
    { id: 'sac', name: 'Le Sac à dos', e: '🎒', r: 'commune', how: '5 missions réussies', rule: ['done', 5] },
    { id: 'jumelles', name: 'Les Jumelles', e: '🔭', r: 'rare', how: '15 missions réussies', rule: ['done', 15] },
    { id: 'montgolfiere', name: 'La Montgolfière', e: '🎈', r: 'epique', how: '40 missions réussies', rule: ['done', 40] },
    { id: 'couronne', name: 'La Couronne de la ville', e: '👑', r: 'legendaire', how: '100 missions réussies', rule: ['done', 100] },
    { id: 'parchemin', name: 'Le Parchemin', e: '📜', r: 'rare', how: 'Terminer une quête à étapes', rule: ['quests', 1] },
    { id: 'tresor', name: 'Le Coffre', e: '🧰', r: 'rare', how: 'Trouver un mot caché sur la carte', rule: ['notes', 1] },
    { id: 'arc', name: 'L\'Arc-en-ciel', e: '🌈', r: 'epique', how: 'Réussir des missions de 5 catégories différentes', rule: ['cats', 5] },
    { id: 'drapeau', name: 'Le Drapeau', e: '🚩', r: 'rare', how: 'Arriver au bout de 3 trajets suivis', rule: ['trips', 3] },
  ] },
  { id: 'amitie', name: 'Amitié', icon: '🤝', items: [
    { id: 'bracelet', name: 'Le Bracelet', e: '📿', r: 'commune', how: '3 amis dans Balisou', rule: ['friends', 3] },
    { id: 'tribu', name: 'Le Totem', e: '🗿', r: 'rare', how: '10 amis dans Balisou', rule: ['friends', 10] },
    { id: 'etincelle', name: 'L\'Étincelle', e: '✨', r: 'commune', how: 'Une série de 3 jours avec un ami', rule: ['streak', 3] },
    { id: 'braise', name: 'La Braise', e: '🔥', r: 'rare', how: 'Une série de 7 jours', rule: ['streak', 7] },
    { id: 'comete', name: 'La Comète', e: '☄️', r: 'epique', how: 'Une série de 30 jours', rule: ['streak', 30] },
    { id: 'eternel', name: 'Le Lien éternel', e: '♾️', r: 'legendaire', how: 'Une série de 100 jours', rule: ['streak', 100] },
    { id: 'cercle', name: 'La Table ronde', e: '🛡️', r: 'rare', how: 'Faire partie d\'un cercle', rule: ['circles', 1] },
    { id: 'bavard', name: 'Le Perroquet', e: '🦜', r: 'rare', how: 'Envoyer 300 messages', rule: ['msgs', 300] },
  ] },
  { id: 'coeur', name: 'Cœur à cœur', icon: '💞', items: [
    { id: 'rose', name: 'La Rose', e: '🌹', r: 'commune', how: 'Entrer la date où vous vous êtes mis ensemble', rule: ['since', 0] },
    { id: 'cadenas', name: 'Le Cadenas d\'amour', e: '🔐', r: 'rare', how: '100 jours ensemble', rule: ['together', 100] },
    { id: 'alliance', name: 'L\'Alliance', e: '💍', r: 'epique', how: '1 an ensemble', rule: ['together', 365] },
    { id: 'phare', name: 'Le Phare', e: '🗼', r: 'legendaire', how: '5 ans ensemble', rule: ['together', 1825] },
    { id: 'bougie', name: 'La Bougie', e: '🕯️', r: 'commune', how: 'Un rendez-vous accepté', rule: ['dates', 1] },
    { id: 'violon', name: 'Le Violon', e: '🎻', r: 'rare', how: '10 rendez-vous acceptés', rule: ['dates', 10] },
    { id: 'pensee', name: 'La Pensée', e: '💭', r: 'commune', how: 'Envoyer 10 « Je pense à toi »', rule: ['thinks', 10] },
    { id: 'polaroid', name: 'Le Polaroïd', e: '📸', r: 'rare', how: 'Répondre 7 fois à « Montre-moi »', rule: ['moments', 7] },
  ] },
  { id: 'saisons', name: 'Fêtes et saisons', icon: '🎄', items: [
    { id: 'sapin', name: 'Le Sapin', e: '🎄', r: 'rare', how: 'Ouvrir Balisou un jour de Noël', rule: ['mark:noel', 1] },
    { id: 'champagne', name: 'Le Champagne', e: '🍾', r: 'rare', how: 'Ouvrir Balisou le jour de l\'An', rule: ['mark:nouvelan', 1] },
    { id: 'cupidon', name: 'Cupidon', e: '💘', r: 'rare', how: 'Ouvrir Balisou à la Saint-Valentin', rule: ['mark:valentin', 1] },
    { id: 'citrouille', name: 'La Citrouille', e: '🎃', r: 'rare', how: 'Ouvrir Balisou à Halloween', rule: ['mark:halloween', 1] },
    { id: 'soleil', name: 'Le Soleil d\'été', e: '🌞', r: 'commune', how: 'Ouvrir Balisou en été (juillet ou août)', rule: ['mark:ete', 1] },
    { id: 'flocon', name: 'Le Flocon', e: '❄️', r: 'commune', how: 'Ouvrir Balisou en hiver (janvier ou février)', rule: ['mark:hiver', 1] },
    { id: 'gateau', name: 'Le Gâteau', e: '🎂', r: 'epique', how: 'Ouvrir Balisou le jour de ton anniversaire', rule: ['mark:anniv', 1] },
    { id: 'lune', name: 'La Pleine lune', e: '🌕', r: 'epique', how: 'Ouvrir Balisou un soir de pleine lune', rule: ['mark:pleinelune', 1] },
  ] },
  { id: 'secrets', name: 'Secrets', icon: '🔮', items: [
    { id: 'hibou', name: 'Le Hibou', e: '🦉', r: 'rare', how: 'Être actif entre minuit et 4 h', secret: true, rule: ['mark:nuit', 1] },
    { id: 'coq', name: 'Le Coq', e: '🐓', r: 'rare', how: 'Être actif entre 5 h et 7 h du matin', secret: true, rule: ['mark:aube', 1] },
    { id: 'voeu', name: 'Le Vœu de 11:11', e: '🌠', r: 'epique', how: 'Ouvrir Balisou à 11:11 pile', secret: true, rule: ['mark:1111', 1] },
    { id: 'fidele', name: 'Le Fidèle', e: '🐕', r: 'rare', how: 'Ouvrir Balisou 7 jours d\'affilée', secret: true, rule: ['visits', 7] },
    { id: 'pilier', name: 'Le Pilier', e: '🏛️', r: 'legendaire', how: 'Ouvrir Balisou 60 jours d\'affilée', secret: true, rule: ['visits', 60] },
    { id: 'chanceux', name: 'Le Trèfle', e: '🍀', r: 'epique', how: 'Gagner un lot rare à la roue', secret: true, rule: ['rarewin', 1] },
    { id: 'artiste', name: 'La Palette', e: '🎨', r: 'epique', how: 'Débloquer 5 thèmes', secret: true, rule: ['themes', 5] },
    { id: 'star', name: 'La Star', e: '🌟', r: 'rare', how: 'Rendre ton profil public', secret: true, rule: ['public', 1] },
  ] },
];
// limited editions: claimed only during their 48 hours (see cards.js)
// cards whose way to win was put aside get another one
const ELSE = { roue: ['roue', 'Envoyer 20 messages', ['msgs', 20]], chanceux: ['roue', '30 missions réussies', ['done', 30]], tresor: ['mots', 'Publier 10 stories', ['stories', 10]],
  polaroid: ['montremoi', 'Envoyer 7 vocaux', ['voices', 7]], parchemin: ['idees', 'Donner 10 missions', ['gave', 10]] };
for (const x of SERIES.flatMap(y => y.items)) { const e = ELSE[x.id]; if (e && !on(e[0])) { x.how = e[1]; x.rule = e[2]; } }
SERIES.push({ id: 'ephemeres', name: 'Éphémères', icon: '⏳', items: EPHEMERAL.map(({ from, to, ...x }) => ({ ...x, limited: { from, to }, rule: ['event', 1] })) });
// the futuristic series (440 cards, only in boosters)
SERIES.push(...FUTUR);
export const ALL_PIECES = SERIES.flatMap(s => s.items.map(i => ({ ...i, series: s.id })));
export const pieceOf = id => ALL_PIECES.find(p => p.id === id) || null;
