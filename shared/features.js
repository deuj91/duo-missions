/* What the app shows. A name in HIDDEN is a function put aside: its code and everything people already have are kept,
   its buttons, cards, texts and rewards no longer appear. To bring one back: take its name out of the list.
   Tests of the hidden functions: FEATURES_ALL=1 on the server, VITE_ALL_FEATURES=1 when building the app. */
export const HIDDEN = new Set([
  'roue',         // the wheel of the day
  'fidelite',     // loyalty tiers (Bronze → Couronne)
  'taxi',         // taxi apps
  'livraison',    // meal delivery apps
  'jeux',         // mini-games in the chat (the ones already sent can still be finished)
  'territoires',  // the city coloured by the missions won
  'sondages',     // polls (the ones already sent stay readable)
  'michemin',     // the point halfway
  'evenements',   // 48-hour card events
  'voyages',      // the travel book
]);
const ALL = (typeof process !== 'undefined' && process.env?.FEATURES_ALL === '1') || import.meta.env?.VITE_ALL_FEATURES === '1';
export const on = k => ALL || !HIDDEN.has(k);
