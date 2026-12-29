// Balisou's loyalty programme: the more you play over time (the last 90 days), the higher your tier.
// Each tier unlocks looks (a ring around your photo, stickers, themes) and more room (places, stories, videos).
// Shared by the server (limits, checks) and the app (the card, the locks).

import { on } from './features.js';

export const TIERS = [
  { id: 'bronze', name: 'Bronze', icon: '🥉', min: 0, color: '#d08a4c' },
  { id: 'argent', name: 'Argent', icon: '🥈', min: 250, color: '#c9d3e6' },
  { id: 'or', name: 'Or', icon: '🥇', min: 800, color: '#ffc94a' },
  { id: 'diamant', name: 'Diamant', icon: '💎', min: 1800, color: '#7fe3ff' },
  { id: 'legende', name: 'Couronne', icon: '👑', min: 3500, color: '#ff4f9a' },
];
export const tierIndex = id => Math.max(0, TIERS.findIndex(t => t.id === id));
export function tierOf(score) { let t = TIERS[0]; for (const x of TIERS) if (score >= x.min) t = x; return t; }

// what each tier allows (a tier keeps everything of the ones below)
export const PERKS = {
  bronze: { places: 10, storySecs: 30, storyHours: 24 },
  argent: { places: 15, storySecs: 30, storyHours: 24 },
  or: { places: 25, storySecs: 60, storyHours: 24 },
  diamant: { places: 50, storySecs: 60, storyHours: 48 },
  legende: { places: 100, storySecs: 60, storyHours: 48 },
};
// without tiers, everyone has the room
const OPEN = { places: 100, storySecs: 60, storyHours: 24 };
export const perksOf = id => (on('fidelite') ? PERKS[id] || PERKS.bronze : OPEN);

// the list shown in the app: what unlocks at which tier
export const UNLOCKS = [
  { tier: 'argent', icon: '⭕', text: 'Anneau argent autour de ta photo' },
  { tier: 'argent', icon: '🎨', text: '4 stickers exclusifs « Argent »' },
  { tier: 'argent', icon: '📍', text: '15 lieux enregistrés (au lieu de 10)' },
  { tier: 'or', icon: '🟡', text: 'Anneau doré animé' },
  { tier: 'or', icon: '🎬', text: 'Stories vidéo de 60 secondes' },
  { tier: 'or', icon: '✨', text: 'Thème « Or » pour l\'app' },
  { tier: 'or', icon: '📍', text: '25 lieux enregistrés' },
  { tier: 'diamant', icon: '💎', text: 'Anneau diamant scintillant' },
  { tier: 'diamant', icon: '⏳', text: 'Stories visibles 48 heures' },
  { tier: 'diamant', icon: '🎨', text: '4 stickers exclusifs « Diamant »' },
  { tier: 'diamant', icon: '📍', text: '50 lieux enregistrés' },
  { tier: 'legende', icon: '👑', text: 'Couronne et prénom en néon animé' },
  { tier: 'legende', icon: '📍', text: '100 lieux enregistrés' },
];

// how points are earned (shown in the app, counted by the server over 90 days)
export const EARN = [
  { icon: '🎯', text: 'Mission réussie', pts: 10 },
  { icon: '🤝', text: 'Mission donnée et réussie par l\'autre', pts: 4 },
  { icon: '📅', text: 'Jour où tu joues', pts: 3 },
  { icon: '💘', text: 'Rendez-vous accepté', pts: 8 },
  { icon: '📸', text: 'Story publiée', pts: 4 },
  { icon: '⚡', text: '« Montre-moi » envoyé', pts: 5 },
  { icon: '🏠', text: 'Trajet « Je rentre » arrivé', pts: 3 },
  { icon: '💬', text: 'Message envoyé (jusqu\'à 150 pts)', pts: 0.3 },
];
