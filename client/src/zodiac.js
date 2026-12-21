// Star signs from a birthday "MM-DD", and a light, playful compatibility between two signs (by element).
export const SIGNS = [
  ['capricorne', 'Capricorne', '♑', 'terre', [12, 22]], ['verseau', 'Verseau', '♒', 'air', [1, 20]], ['poissons', 'Poissons', '♓', 'eau', [2, 19]],
  ['belier', 'Bélier', '♈', 'feu', [3, 21]], ['taureau', 'Taureau', '♉', 'terre', [4, 20]], ['gemeaux', 'Gémeaux', '♊', 'air', [5, 21]],
  ['cancer', 'Cancer', '♋', 'eau', [6, 21]], ['lion', 'Lion', '♌', 'feu', [7, 23]], ['vierge', 'Vierge', '♍', 'terre', [8, 23]],
  ['balance', 'Balance', '♎', 'air', [9, 23]], ['scorpion', 'Scorpion', '♏', 'eau', [10, 23]], ['sagittaire', 'Sagittaire', '♐', 'feu', [11, 22]],
];
const ORDER = ['belier', 'taureau', 'gemeaux', 'cancer', 'lion', 'vierge', 'balance', 'scorpion', 'sagittaire', 'capricorne', 'verseau', 'poissons'];

/** the sign of a birthday "MM-DD" (or "YYYY-MM-DD"), or null */
export function signOf(md) {
  const m = /(\d{2})-(\d{2})$/.exec(String(md || ''));
  if (!m) return null;
  const mo = +m[1], da = +m[2];
  // each sign starts on [month, day]; before that day, it's the previous sign
  // signs in calendar order of their first day; 1-19 January is still Capricorne
  const byStart = [...SIGNS].sort((x, y) => x[4][0] - y[4][0]);
  let pick = SIGNS[0];
  for (const s of byStart) { const [sm, sd] = s[4]; if (mo > sm || (mo === sm && da >= sd)) pick = s; }
  return { id: pick[0], name: pick[1], sym: `${pick[2].replace('\uFE0E', '')}\uFE0E`, element: pick[3] }; // text glyph, not the coloured emoji
}

const GOOD = { feu: 'air', air: 'feu', terre: 'eau', eau: 'terre' };
/** a playful score (0-100) and a word for two signs */
export function compat(a, b) {
  if (!a || !b) return null;
  const gap = Math.abs(ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  const d = Math.min(gap, 12 - gap);
  let score;
  if (a.id === b.id) score = 82;
  else if (a.element === b.element) score = 91;
  else if (GOOD[a.element] === b.element) score = d === 6 ? 88 : 85;
  else if (d === 6) score = 76;
  else score = d === 1 || d === 5 ? 58 : 66;
  score += (ORDER.indexOf(a.id) * 7 + ORDER.indexOf(b.id) * 7) % 5; // a little variety, the same for the same pair
  const word = score >= 88 ? 'Âmes sœurs' : score >= 80 ? 'Duo complice' : score >= 70 ? 'Belle alchimie' : score >= 62 ? 'Complémentaires' : 'Le défi pimente tout';
  return { score: Math.min(98, score), word };
}

export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const mdLabel = md => { const m = /(\d{2})-(\d{2})$/.exec(String(md || '')); return m ? `${+m[2]} ${MONTHS[+m[1] - 1]}` : ''; };
