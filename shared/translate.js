// fr → another language: an exact text, or a sentence with blanks (« Mission envoyée à {} » → « Mission sent to {} »).
// In a translation, {} takes the next blank in order and {2} takes the 2nd one (for languages that put words elsewhere).
// One translator per language, made from its dictionary.

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FR_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const FR_SHORT = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
const FR_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const WORDS = new RegExp(`(?<![\\p{L}])(${[...FR_MONTHS, ...FR_SHORT, ...FR_DAYS].join('|')})(?![\\p{L}])\\.?`, 'giu');

export function makeTranslator(DICT, PAIRS, locale) {
  const TPL = PAIRS.map(([fr, out]) => ({ re: new RegExp(`^${fr.split('{}').map(esc).join('([\\s\\S]+?)')}$`), out, n: fr.length })).sort((a, b) => b.n - a.n);
  // month and day names in the language itself (from the phone's own calendar)
  const names = {};
  try {
    const fm = new Intl.DateTimeFormat(locale, { month: 'long' }), fs = new Intl.DateTimeFormat(locale, { month: 'short' }), fd = new Intl.DateTimeFormat(locale, { weekday: 'long' });
    FR_MONTHS.forEach((m, i) => { names[FR_SHORT[i]] = fs.format(new Date(2026, i, 15)).replace('.', ''); });
    FR_MONTHS.forEach((m, i) => { names[m] = fm.format(new Date(2026, i, 15)); });
    FR_DAYS.forEach((d, i) => { names[d] = fd.format(new Date(2026, 0, 4 + i)); });
  } catch { /* no Intl here */ }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const dates = s => s.replace(WORDS, w => { const k = w.replace('.', '').toLowerCase(); const v = names[k]; return v ? (/^[A-ZÀ-Ý]/.test(w) ? cap(v) : v) : w; });
  const cache = new Map();
  const fill = (x, m, depth) => { let i = 0; return x.out.replace(/\{(\d*)\}/g, (_, n) => part(m[n ? +n : ++i] ?? '', depth)); };
  function at(t, depth) {
    if (DICT[t] != null) return DICT[t];
    for (const x of TPL) { const m = x.re.exec(t); if (m) return fill(x, m, depth); }
    return null;
  }
  // a piece inside a sentence: translated if known (also when it starts in lower case), else left as is (names, numbers)
  function part(p, depth = 0) {
    const t = p.trim();
    if (!t) return p;
    if (DICT[t] != null) return DICT[t];
    const up = cap(t);
    if (depth < 2 && up !== t) { const e = at(up, depth + 1); if (e != null) return e.charAt(0).toLowerCase() + e.slice(1); }
    if (depth < 2 && t.length > 6) { const e = at(t, depth + 1); if (e != null) return e; }
    return dates(p);
  }
  /** The translation of a French text, or null when unknown (then it stays as it is). */
  function translate(text) {
    if (!text) return null;
    const t = text.replace(/\s+/g, ' ').trim();
    if (!t || !/[a-zà-ÿ]/i.test(t)) return null;
    if (cache.has(t)) return cache.get(t);
    let r = DICT[t] ?? null;
    if (r == null && t.length < 400) for (const x of TPL) { const m = x.re.exec(t); if (m) { r = fill(x, m, 0); break; } }
    if (r == null) { const d = dates(t); if (d !== t) r = d; }
    if (cache.size > 5000) cache.clear();
    cache.set(t, r);
    return r;
  }
  return translate;
}
