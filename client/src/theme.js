import { on as shows } from '../../shared/features.js';
import { eventOf, EVENTS } from '../../shared/events.js';
import { UNLOCKS } from '../../shared/unlocks.js';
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
  const ok = ACCENTS.some(x => x[0] === a) || UNLOCKS.some(u => u.kind === 'accent' && u.key === a) ? a : 'rose';
  put('loove_accent', ok);
  if (ok === 'rose') delete document.documentElement.dataset.accent; else document.documentElement.dataset.accent = ok;
}
export function initTheme() {
  paint();
  paintFete();
  setInterval(paintFete, 30 * 60_000); // the theme changes by itself at the right date
  setAccent(get('loove_accent') || 'rose');
  mq?.addEventListener?.('change', paint);
}

/* The big days of the year, all over the world (Christmas, Easter, Ramadan, Diwali, Octobre rose…): the app
   and the map take their colours by themselves; only the look changes, never missions. Can be turned off in Réglages. */
export { eventOf as feteOf, EVENTS } from '../../shared/events.js';
export const FETES = Object.fromEntries(Object.entries(EVENTS).map(([k, e]) => [k, `${e.name} ${e.icon}`]));
export const feteOn = () => shows('fetes') && get('loove_fete') !== 'off';
export function paintFete() {
  const forced = get('loove_fete_force'); // tests / preview
  const f = feteOn() ? (forced || eventOf()) : null;
  const h = document.documentElement, e = f && EVENTS[f];
  if (e) {
    h.dataset.fete = f;
    h.style.setProperty('--grad', `linear-gradient(135deg, ${e.grad[0]} 0%, ${e.grad[1]} 50%, ${e.grad[2]} 100%)`);
    if (e.tint) h.style.setProperty('--map-tint', e.tint); else h.style.removeProperty('--map-tint');
  } else { delete h.dataset.fete; h.style.removeProperty('--grad'); h.style.removeProperty('--map-tint'); }
  return f;
}
export function setFeteOn(on) { put('loove_fete', on ? 'on' : 'off'); paintFete(); window.dispatchEvent(new Event('dm-fete')); }
