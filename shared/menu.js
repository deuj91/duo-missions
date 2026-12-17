// What a restaurant, bar or café serves (from Google), to choose what to bring back
export const MENU_TYPES = new Set(['restaurant', 'bar', 'cafe', 'fastfood']);

// [Google field, label on the card, emoji, what to offer]
export const SERVES = [
  ['servesCoffee', 'Cafés', '☕', 'Un café ☕'],
  ['servesBreakfast', 'Petit-déj', '🥐', 'Un petit-déj 🥐'],
  ['servesBrunch', 'Brunch', '🍳', 'Un brunch 🍳'],
  ['servesLunch', 'Déjeuner', '🥗', 'De quoi manger 🍽️'],
  ['servesDinner', 'Dîner', '🍽️', 'De quoi manger 🍽️'],
  ['servesDessert', 'Desserts', '🍰', 'Un dessert 🍰'],
  ['servesCocktails', 'Cocktails', '🍸', 'Un cocktail 🍸'],
  ['servesBeer', 'Bières', '🍺', 'Une bière 🍺'],
  ['servesWine', 'Vins', '🍷', 'Un verre de vin 🍷'],
  ['servesVegetarianFood', 'Végé', '🥦', null],
  ['takeout', 'À emporter', '🥡', null],
];
const KEYS = new Set(SERVES.map(s => s[0]));
const PRICE = { PRICE_LEVEL_INEXPENSIVE: '€', PRICE_LEVEL_MODERATE: '€€', PRICE_LEVEL_EXPENSIVE: '€€€', PRICE_LEVEL_VERY_EXPENSIVE: '€€€€' };

/** From a Google place: { serves: [...keys], url, price } or null when Google knows nothing. */
export function menuOf(p) {
  if (!p) return null;
  const serves = SERVES.map(s => s[0]).filter(k => p[k] === true);
  const url = typeof p.websiteUri === 'string' && /^https:\/\/[^\s"<>]{4,290}$/.test(p.websiteUri) ? p.websiteUri : null;
  let price = PRICE[p.priceLevel] || null;
  const a = p.priceRange?.startPrice, b = p.priceRange?.endPrice;
  if (a?.units) price = `${a.units}${b?.units ? `–${b.units}` : '+'} ${a.currencyCode === 'EUR' || !a.currencyCode ? '€' : a.currencyCode}`;
  return serves.length || url || price ? { serves, url, price } : null;
}

/** Same shape, checked (it comes from the phone when an offer is sent). */
export function cleanMenu(m) {
  if (!m || typeof m !== 'object') return null;
  const serves = Array.isArray(m.serves) ? [...new Set(m.serves.filter(k => KEYS.has(k)))] : [];
  const url = typeof m.url === 'string' && /^https:\/\/[^\s"<>]{4,290}$/.test(m.url) ? m.url : null;
  const price = typeof m.price === 'string' && /^[\d€$£A-Z +–-]{1,20}$/.test(m.price) ? m.price : null;
  return serves.length || url || price ? { serves, url, price } : null;
}

/** What to offer, from what the place serves. */
export const menuPicks = m => [...new Set((m?.serves || []).map(k => SERVES.find(s => s[0] === k)?.[3]).filter(Boolean))];
