// fr → en: an exact text, or a text made from a template (« Mission envoyée à {} » → « Mission sent to {} »).
import { EN, EN_TPL } from './i18n-en.js';

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// longest templates first: the most specific wins
const TPL = EN_TPL.map(([fr, en]) => ({ re: new RegExp(`^${fr.split('{}').map(esc).join('([\\s\\S]+?)')}$`), en, n: fr.length }))
  .sort((a, b) => b.n - a.n);
const MONTHS = { janvier: 'January', février: 'February', mars: 'March', avril: 'April', mai: 'May', juin: 'June', juillet: 'July', août: 'August', septembre: 'September', octobre: 'October', novembre: 'November', décembre: 'December',
  janv: 'Jan', févr: 'Feb', avr: 'Apr', juil: 'Jul', sept: 'Sep', oct: 'Oct', nov: 'Nov', déc: 'Dec' };
const DAYS = { lundi: 'Monday', mardi: 'Tuesday', mercredi: 'Wednesday', jeudi: 'Thursday', vendredi: 'Friday', samedi: 'Saturday', dimanche: 'Sunday' };
const WORDS = new RegExp(`\\b(${[...Object.keys(MONTHS), ...Object.keys(DAYS)].join('|')})\\b\\.?`, 'gi');
const cache = new Map();

/** The English of a French text, or null when unknown (then it stays as it is). */
export function toEnglish(text) {
  if (!text) return null;
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || !/[a-zà-ÿ]/i.test(t)) return null;
  if (cache.has(t)) return cache.get(t);
  let r = EN[t] ?? null;
  if (r == null && t.length < 400) {
    for (const x of TPL) {
      const m = x.re.exec(t);
      if (!m) continue;
      let i = 0;
      r = x.en.replace(/\{\}/g, () => part(m[++i] ?? ''));
      break;
    }
  }
  if (r == null && WORDS.test(t)) { WORDS.lastIndex = 0; const d = dates(t); if (d !== t) r = d; }
  WORDS.lastIndex = 0;
  if (cache.size > 5000) cache.clear();
  cache.set(t, r);
  return r;
}
// a piece inside a sentence: translated if known (also when it starts in lower case), else left as is (names, numbers)
function part(p, depth = 0) {
  const t = p.trim();
  if (!t) return p;
  if (EN[t]) return EN[t];
  const up = t.charAt(0).toUpperCase() + t.slice(1);
  if (depth < 2 && up !== t) { const e = toEnglishAt(up, depth + 1); if (e != null) return e.charAt(0).toLowerCase() + e.slice(1); }
  if (depth < 2 && t.length > 6) { const e = toEnglishAt(t, depth + 1); if (e != null) return e; }
  return dates(p);
}
function toEnglishAt(t, depth) {
  if (EN[t] != null) return EN[t];
  for (const x of TPL) { const m = x.re.exec(t); if (!m) continue; let i = 0; return x.en.replace(/\{\}/g, () => part(m[++i] ?? '', depth)); }
  return null;
}
function dates(s) { return s.replace(WORDS, w => { const k = w.replace('.', '').toLowerCase(); const v = MONTHS[k] || DAYS[k] || w; return /^[A-ZÀ-Ý]/.test(w) ? v : v; }); }
/** For the server: keeps the text when there's no English for it. */
export const en = text => toEnglish(text) ?? text;
