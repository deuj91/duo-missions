// On the server: all the languages at hand, to answer each person in theirs (errors, notifications)
import en from './lang-en.js';
import es from './lang-es.js';
import el from './lang-el.js';
import ar from './lang-ar.js';
import { LANGS } from './langs.js';
const T = { en, es, el, ar };
/** the code of a language we have ('fr' when unknown) */
export const langCode = v => { const k = String(v || '').toLowerCase().slice(0, 2); return LANGS[k] ? k : 'fr'; };
/** a French text in that language (unchanged when French or unknown) */
export const tr = (lang, text) => (T[lang] ? T[lang](text) ?? text : text);
