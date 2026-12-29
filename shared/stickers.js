// Balisou's own stickers: a big animated emoji with a short line, drawn by the app (no image to download).
// id → { e: emoji, t: line, a: animation }
export const STICKERS = [
  { id: 'miss', e: '🥺', t: 'Tu me manques', a: 'float' },
  { id: 'love', e: '💖', t: 'Je t\'aime', a: 'beat' },
  { id: 'kiss', e: '😘', t: 'Bisous', a: 'pop' },
  { id: 'otw', e: '🏃', t: 'J\'arrive !', a: 'run' },
  { id: 'eat', e: '🍕', t: 'On mange ?', a: 'wiggle' },
  { id: 'home', e: '🏠', t: 'Bien rentré·e', a: 'pop' },
  { id: 'gn', e: '😴', t: 'Bonne nuit', a: 'float' },
  { id: 'gm', e: '☀️', t: 'Bonjour !', a: 'spin' },
  { id: 'bravo', e: '🏆', t: 'Bravo !', a: 'pop' },
  { id: 'lol', e: '😂', t: 'Mort de rire', a: 'shake' },
  { id: 'hug', e: '🤗', t: 'Câlin', a: 'beat' },
  { id: 'sorry', e: '🙏', t: 'Pardon', a: 'float' },
  { id: 'proud', e: '🥹', t: 'Trop fier·e', a: 'beat' },
  { id: 'party', e: '🎉', t: 'Ce soir on sort', a: 'wiggle' },
  { id: 'coffee', e: '☕', t: 'Un café ?', a: 'wiggle' },
  { id: 'fire', e: '🔥', t: 'Mission réussie', a: 'shake' },
  // loyalty stickers: unlocked by tier
  { id: 'crown', e: '👑', t: 'Mon roi / ma reine', a: 'float', tier: 'argent' },
  { id: 'star', e: '🌟', t: 'Tu brilles', a: 'spin', tier: 'argent' },
  { id: 'rocket', e: '🚀', t: 'On décolle', a: 'run', tier: 'argent' },
  { id: 'kissy', e: '💋', t: 'Mmmh', a: 'beat', tier: 'argent' },
  { id: 'gem', e: '💎', t: 'Précieux·se', a: 'spin', tier: 'diamant' },
  { id: 'unicorn', e: '🦄', t: 'Magique', a: 'float', tier: 'diamant' },
  { id: 'fw', e: '🎆', t: 'Feu d\'artifice', a: 'pop', tier: 'diamant' },
  { id: 'infinity', e: '♾️', t: 'Pour toujours', a: 'beat', tier: 'diamant' },
  // rare: won at the wheel of the day, kept forever
  { id: 'disco', e: '🪩', t: 'Fiesta', a: 'spin', rare: true },
  { id: 'alien', e: '👽', t: 'Ovni', a: 'float', rare: true },
  { id: 'dragon', e: '🐉', t: 'Dragon', a: 'run', rare: true },
  { id: 'crystal', e: '🔮', t: 'Je le savais', a: 'beat', rare: true },
  { id: 'robot', e: '🤖', t: 'Bip bip', a: 'pop', rare: true },
  { id: 'genie', e: '🧞', t: 'Un vœu ?', a: 'float', rare: true },
];
export const stickerOf = id => STICKERS.find(s => s.id === id) || null;
