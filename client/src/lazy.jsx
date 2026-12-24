import { lazy, Suspense } from 'react';

/* Parts of the app loaded only when they're opened (settings, chat, guidance, shop…): the app starts faster.
   A failed download (a new version was just put online) is tried again once. */
const again = load => () => load().catch(() => new Promise(r => setTimeout(r, 800)).then(load));
const queue = [];
let warmed = false;
// a few seconds after the app opened, the other parts download quietly, so opening them is instant
function warm() {
  if (warmed || typeof window === 'undefined') return;
  warmed = true;
  const go = () => { const next = queue.shift(); if (!next) return; next().catch(() => {}).finally(() => (window.requestIdleCallback || setTimeout)(go)); };
  setTimeout(() => (navigator.connection?.saveData ? null : go()), 4000);
}
export function later(load, pick = 'default') {
  queue.push(load); warm();
  const C = lazy(again(() => load().then(m => ({ default: m[pick] }))));
  const Wrapped = props => <Suspense fallback={null}><C {...props} /></Suspense>;
  Wrapped.preload = load;
  return Wrapped;
}
