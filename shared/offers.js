// "Je passe au café, je t'en prends un ?": what to offer, by kind of place
export const OFFER_TTL_MIN = 60; // an offer nobody answered is stale after an hour

const PICKS = {
  cafe: ['Un café ☕', 'Un cappuccino', 'Une pâtisserie 🥐'],
  bar: ['Un verre 🍹', 'Un cocktail 🍸'],
  restaurant: ['De quoi manger 🍝', 'Un dessert 🍰'],
  fastfood: ['De quoi manger 🍔', 'Des frites 🍟'],
  icecream: ['Une glace 🍦', 'Deux boules 🍨'],
  grocery: ['Des courses 🛒', 'Un snack 🍫'],
  pharmacy: ['Des médicaments 💊', 'Un truc de la pharmacie'],
  florist: ['Des fleurs 💐'],
  clothes: ['Un petit cadeau 🎁'],
};
export const offerPicks = type => PICKS[type] || ['Un petit truc 🎁', 'Un café ☕'];

/** emoji that goes with what is offered, for notifications */
export function offerEmoji(what = '', type = '') {
  const m = /\p{Extended_Pictographic}/u.exec(what);
  if (m) return m[0];
  return { cafe: '☕', bar: '🍹', restaurant: '🍽️', fastfood: '🍔', icecream: '🍦', grocery: '🛒', pharmacy: '💊', florist: '💐' }[type] || '🎁';
}

/** "un café" from "Un café ☕": for sentences */
export const plainWhat = what => String(what).replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').trim().replace(/^./, c => c.toLowerCase());
