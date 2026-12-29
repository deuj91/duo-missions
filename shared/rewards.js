/* v16: rewards bought with coins (or free): animated emotes, story frames, map themes, trails on the map,
   Balisou ringtones, the couple's avatars and their outfits. Everything bought stays forever. */

// animated emotes, sent full screen in a conversation (the first two are free)
export const EMOTES = [
  { id: 'calin', e: '🤗', t: 'Câlin' },
  { id: 'highfive', e: '🙌', t: 'High-five' },
  { id: 'danse', e: '🕺', t: 'Danse', price: 120 },
  { id: 'bisou', e: '😘', t: 'Bisou volant', price: 120 },
  { id: 'mdr', e: '😂', t: 'Mort de rire', price: 100 },
  { id: 'feu', e: '🔥', t: 'En feu', price: 100 },
  { id: 'bouquet', e: '💐', t: 'Bouquet', price: 150 },
  { id: 'trophee', e: '🏆', t: 'Trophée', price: 150 },
];

// animated frames around a story
export const STORY_FRAMES = [
  { id: 'or', t: 'Or', price: 200 },
  { id: 'neon', t: 'Néon', price: 200 },
  { id: 'holo', t: 'Holographique', price: 250 },
  { id: 'coeurs', t: 'Cœurs', price: 150 },
  { id: 'neige', t: 'Hiver', price: 150 },
  { id: 'aurore', t: 'Aurore', price: 250 },
];
export const frameOf = id => STORY_FRAMES.find(f => f.id === id) || null;

// map themes (only what I see)
export const MAP_THEMES = [
  { id: 'neon', t: 'Néon', price: 300, dark: true },
  { id: 'etoiles', t: 'Nuit étoilée', price: 350, dark: true },
  { id: 'retro', t: 'Rétro', price: 300 },
  { id: 'hiver', t: 'Hiver', price: 300 },
];

// the trail behind me on the map, seen by my close ones; it fades as I move on
export const TRAILS = [
  { id: 'neon', t: 'Néon', c: ['#ff2ea6', '#ff8ad0'], price: 200 },
  { id: 'aurore', t: 'Aurore', c: ['#3dff8a', '#2ee6ff', '#a13dff'], price: 300 },
  { id: 'flammes', t: 'Flammes', c: ['#ff3d1f', '#ffb020', '#ffe96a'], price: 300 },
  { id: 'etoiles', t: 'Étoiles', c: ['#7c5cff', '#ffffff'], dots: 'star', price: 250 },
  { id: 'coeurs', t: 'Cœurs', c: ['#ff3d8b', '#ffc2d8'], dots: 'heart', price: 250 },
];
export const trailOf = id => TRAILS.find(t => t.id === id) || null;

// ringtones for calls and the duo's notifications (synthesised in the app: original sounds)
export const RINGTONES = [
  { id: 'loove', t: 'Balisou' },
  { id: 'cristal', t: 'Cristal', price: 120 },
  { id: 'bulles', t: 'Bulles', price: 120 },
  { id: 'synth', t: 'Synthwave', price: 150 },
  { id: 'arcade', t: 'Arcade', price: 150 },
  { id: 'harpe', t: 'Harpe', price: 150 },
];

// the avatars: free basics, some outfits and accessories to buy
export const AV_SKIN = ['#ffe0c7', '#f5c9a3', '#e0a77c', '#c68456', '#8d5a3b', '#5c3a26'];
export const AV_HAIR_COLOR = ['#2a1a12', '#5a3420', '#a8642c', '#e8c07a', '#d94a2b', '#f2f2f2', '#ff5fa8', '#3ec5ff'];
export const AV_HAIR = [
  { id: 'court', t: 'Court' }, { id: 'long', t: 'Long' }, { id: 'boucles', t: 'Bouclé' }, { id: 'chignon', t: 'Chignon' },
  { id: 'rase', t: 'Rasé' }, { id: 'meche', t: 'Mèche', price: 120 }, { id: 'tresses', t: 'Tresses', price: 120 },
];
export const AV_TOP = [
  { id: 'tshirt', t: 'T-shirt' }, { id: 'sweat', t: 'Sweat' }, { id: 'chemise', t: 'Chemise' }, { id: 'robe', t: 'Robe' },
  { id: 'cuir', t: 'Veste en cuir', price: 180 }, { id: 'smoking', t: 'Smoking', price: 220 }, { id: 'kimono', t: 'Kimono', price: 220 }, { id: 'spatial', t: 'Combinaison spatiale', price: 280 },
];
export const AV_TOP_COLOR = ['#ff3d8b', '#7c5cff', '#2ee6ff', '#19d38a', '#ffb020', '#f4f4f8', '#1d2240', '#d81b3a'];
export const AV_ACC = [
  { id: 'aucun', t: 'Rien' }, { id: 'lunettes', t: 'Lunettes' }, { id: 'casquette', t: 'Casquette' }, { id: 'bonnet', t: 'Bonnet' },
  { id: 'couronne', t: 'Couronne', price: 250 }, { id: 'visiere', t: 'Visière néon', price: 220 }, { id: 'aureole', t: 'Auréole', price: 200 }, { id: 'chat', t: 'Oreilles de chat', price: 150 },
];
export const AV_DEFAULT = { skin: 1, hair: 'court', hairColor: 1, top: 'tshirt', topColor: 0, acc: 'aucun' };
/** A look sent by the app, made safe (unknown parts fall back to the default; paid parts need to be owned). */
export function cleanLook(x, owned = new Set()) {
  const o = x && typeof x === 'object' ? x : {};
  const pick = (list, v, d) => { const it = list.find(i => i.id === v); return it && (!it.price || owned.has(`outfit-${it.id}`)) ? it.id : d; };
  const idx = (arr, v, d) => (Number.isInteger(v) && v >= 0 && v < arr.length ? v : d);
  return { skin: idx(AV_SKIN, o.skin, AV_DEFAULT.skin), hair: pick(AV_HAIR, o.hair, AV_DEFAULT.hair), hairColor: idx(AV_HAIR_COLOR, o.hairColor, AV_DEFAULT.hairColor),
    top: pick(AV_TOP, o.top, AV_DEFAULT.top), topColor: idx(AV_TOP_COLOR, o.topColor, AV_DEFAULT.topColor), acc: pick(AV_ACC, o.acc, AV_DEFAULT.acc) };
}

/** Everything of v16 that is sold in the shop (one-off, forever). */
export const REWARD_SHOP = [
  ...EMOTES.filter(x => x.price).map(x => ({ id: `burst-${x.id}`, kind: 'emote', name: `Emote ${x.t}`, e: x.e, price: x.price, key: x.id })),
  ...STORY_FRAMES.map(x => ({ id: `sframe-${x.id}`, kind: 'sframe', name: `Cadre ${x.t}`, price: x.price, key: x.id })),
  ...MAP_THEMES.map(x => ({ id: `maptheme-${x.id}`, kind: 'maptheme', name: `Carte ${x.t}`, price: x.price, key: x.id })),
  ...TRAILS.map(x => ({ id: `trail-${x.id}`, kind: 'trail', name: `Traînée ${x.t}`, price: x.price, key: x.id })),
  ...RINGTONES.filter(x => x.price).map(x => ({ id: `ring-${x.id}`, kind: 'ring', name: `Sonnerie ${x.t}`, price: x.price, key: x.id })),
  ...[...AV_HAIR, ...AV_TOP, ...AV_ACC].filter(x => x.price).map(x => ({ id: `outfit-${x.id}`, kind: 'outfit', name: `Avatar : ${x.t}`, price: x.price, key: x.id })),
];
