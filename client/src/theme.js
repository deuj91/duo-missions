/* Appearance: dark / light / auto per person (kept on this phone), and an accent colour shared by the couple. */
export const ACCENTS = [
  ['rose', 'Rose', '#ff3d8b'], ['violet', 'Violet', '#a970ff'], ['bleu', 'Bleu', '#3d9bff'],
  ['menthe', 'Menthe', '#2fd3a0'], ['corail', 'Corail', '#ff7a4d'], ['or', 'Or', '#ffc23d'],
];
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;

export const themeChoice = () => get('loove_theme') || 'dark';
function paint() {
  const c = themeChoice();
  const light = c === 'light' || (c === 'auto' && mq?.matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#f4f2fb' : '#151a33');
}
export function setTheme(c) { put('loove_theme', c); paint(); }
export function setAccent(a) {
  const ok = ACCENTS.some(x => x[0] === a) ? a : 'rose';
  put('loove_accent', ok);
  if (ok === 'rose') delete document.documentElement.dataset.accent; else document.documentElement.dataset.accent = ok;
}
export function initTheme() {
  paint();
  setAccent(get('loove_accent') || 'rose');
  mq?.addEventListener?.('change', paint);
}
