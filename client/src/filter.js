import { isShocking } from '../../shared/moderation.js';
import { store } from './lib.js';

/* Shocking words received from friends and circles are covered; one tap shows them. On by default, can be turned off in
   Réglages from 16 years old. Never in the couple's chat. */
export const filterOn = () => !!window.__looveWho?.minor || store.get('loove_filter') !== '0';
export const setFilter = on => store.set('loove_filter', on ? null : '0');
export const covered = (t, kind) => kind !== 'couple' && filterOn() && isShocking(t);
export const cover = (t, kind) => (covered(t, kind) ? '🙈 Message masqué' : t);
