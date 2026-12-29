// the languages of Balisou (French is the original): code → name in the language itself
export const LANGS = { fr: 'Français', en: 'English', es: 'Español', el: 'Ελληνικά', ar: 'العربية' };
export const RTL = new Set(['ar']);
// the phone's language → one of ours (null: French)
export function langOfPhone(tag = 'fr') {
  const k = String(tag).toLowerCase().slice(0, 2);
  return k === 'fr' ? 'fr' : LANGS[k] ? k : 'en';
}
