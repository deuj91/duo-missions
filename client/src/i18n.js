// Balisou in English, Spanish, Greek or Arabic: the app is written in French; on a phone in another language (or when
// chosen in Réglages), every text shown is translated as it appears (a watcher on the page), and the server answers
// in that language too. What people write themselves (messages, mission titles, notes) is never touched.
// Each dictionary is loaded only by the people who use it (French phones download none).
import { LANGS, RTL, langOfPhone } from '../../shared/langs.js';

let toEnglish = () => null; // the translator of the language in use
const LOAD = { en: () => import('../../shared/lang-en.js'), es: () => import('../../shared/lang-es.js'), el: () => import('../../shared/lang-el.js'), ar: () => import('../../shared/lang-ar.js') };
const VOICE = { en: 'en-US', es: 'es-ES', el: 'el-GR', ar: 'ar-SA' };
export { LANGS };

const KEY = 'loove_lang';
export const langChoice = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } };
export const appLang = () => { const c = langChoice(); return LANGS[c] ? c : langOfPhone(navigator.language || 'fr'); };
export function setLang(l) { try { localStorage.setItem(KEY, l); } catch { /* private mode */ } location.reload(); }

const SKIP = '.b-text, .msg .b-body, .note-open p, .once-view p, textarea, input, [contenteditable], [data-noi18n], .chat-who b, .cf-res span, script, style, svg';
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const done = new WeakMap(); // node → the text we put there (to not redo it, nor loop)
const orig = new WeakMap(); // node → the French React wrote

// the French of a node: what React last wrote (our own English doesn't count)
function src(n) {
  const v = n.nodeValue;
  if (done.has(n) && done.get(n) === v) return orig.get(n) ?? v;
  orig.set(n, v);
  return v;
}
// the privacy and terms pages exist in French and in English (the other languages get the English ones)
export const legalUrl = k => (appLang() === 'fr' ? { terms: '/conditions', privacy: '/confidentialite' } : { terms: '/terms', privacy: '/privacy' })[k];
/** a French text in the language shown (to search in it) */
export const say = t => { try { return toEnglish(t) || t; } catch { return t; } };
const wrap = (v, e) => v.match(/^\s*/)[0] + e + v.match(/\s*$/)[0];
function textNode(n) {
  const p = n.parentElement;
  if (!p || p.closest(SKIP)) return;
  // React writes « Mission envoyée à {name} » as several text nodes side by side: one sentence, translated whole
  const kids = p.childNodes;
  if (kids.length > 1 && [...kids].every(k => k.nodeType === 3)) { group(p); return; }
  const v = src(n);
  if (!v || !/[a-zà-ÿ]{2}/i.test(v)) { done.set(n, n.nodeValue); return; }
  const e = toEnglish(v);
  const out = e != null ? wrap(v, e) : v;
  done.set(n, out);
  if (n.nodeValue !== out) n.nodeValue = out;
}
function group(p) {
  const nodes = [...p.childNodes], parts = nodes.map(src), whole = parts.join('');
  const e = /[a-zà-ÿ]{2}/i.test(whole) ? toEnglish(whole) : null;
  nodes.forEach((n, i) => {
    const out = e != null ? (i === 0 ? wrap(whole, e) : '') : (toEnglish(parts[i]) != null ? wrap(parts[i], toEnglish(parts[i])) : parts[i]);
    done.set(n, out);
    if (n.nodeValue !== out) n.nodeValue = out;
  });
}
function attrs(el) {
  if (el.closest?.('[data-noi18n]')) return;
  for (const a of ATTRS) {
    const v = el.getAttribute?.(a);
    if (!v) continue;
    const k = `__i18n_${a}`;
    if (el[k] === v) continue;
    const e = toEnglish(v);
    el[k] = e ?? v;
    if (e != null && e !== v) el.setAttribute(a, e);
  }
}
function walk(root) {
  if (root.nodeType === 3) { textNode(root); return; }
  if (root.nodeType !== 1) return;
  attrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) textNode(n); else attrs(n); }
}

export function startI18n() {
  const lang = appLang();
  document.documentElement.lang = lang;
  if (RTL.has(lang)) document.documentElement.dir = 'rtl';
  if (lang === 'fr' || !LOAD[lang]) return;
  // hidden for the blink it takes to load the words, so French never shows
  document.documentElement.classList.add('i18n-wait');
  const shown = () => document.documentElement.classList.remove('i18n-wait');
  setTimeout(shown, 2500);
  LOAD[lang]().then(m => { toEnglish = m.default; start(VOICE[lang]); shown(); }).catch(shown);
}
function start(voice) {
  const go = () => {
    walk(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') textNode(m.target);
        else if (m.type === 'attributes') attrs(m.target);
        else for (const n of m.addedNodes) walk(n);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    const t = toEnglish(document.title); if (t) document.title = t;
  };
  if (document.body) go(); else addEventListener('DOMContentLoaded', go);
  // the voice-over (Radio Balisou) and the guidance voice speak the language too
  const S = window.SpeechSynthesisUtterance;
  if (S) window.SpeechSynthesisUtterance = function (text) { const u = new S(toEnglish(text) ?? text); u.lang = voice; Object.defineProperty(u, 'lang', { get: () => voice, set: () => {} }); return u; };
  // confirm() / alert() texts
  const c = window.confirm.bind(window), a = window.alert.bind(window);
  window.confirm = m => c(toEnglish(m) ?? m); window.alert = m => a(toEnglish(m) ?? m);
}
