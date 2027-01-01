/* What the app shows. A name in HIDDEN is a function put aside: its code and everything people already have are kept,
   its buttons, cards, texts and rewards no longer appear. To bring one back: take its name out of the list.
   Tests of the hidden functions: FEATURES_ALL=1 on the server, VITE_ALL_FEATURES=1 when building the app. */
export const HIDDEN = new Set([
  'roue',         // the wheel of the day
  'fidelite',     // loyalty tiers (Bronze → Couronne)
  'taxi',         // taxi apps
  'jeux',         // mini-games in the chat (the ones already sent can still be finished)
  'territoires',  // the city coloured by the missions won
  'sondages',     // polls (the ones already sent stay readable)
  'michemin',     // the point halfway
  'evenements',   // 48-hour card events
  'voyages',      // the travel book
  // 1 January 2027: « Nous » had become five screens long
  'scores',       // points, score of the week, streaks, complicity, levels, season, trophies, titles, the duo's goal, weekly recap
  'recompenses',  // the couple's rewards, paid with points
  'nosdates',     // « Nos dates »: its dates now live in « Mes dates » (copied by the server)
  'services',     // « je passe au café, je te prends un truc ? » (a mission does it)
  'humeur',       // mood of the day (the status stays)
  'defi',         // challenge of the day
  'montremoi',    // « Montre-moi », one moment a day
  'idees',        // « Idée de sortie »
  'envies',       // « À faire ensemble »
  'mots',         // hiding a note on the map (the ones already hidden can still be found)
  'radio',        // Radio Balisou
  'trainee',      // the trail behind you on the map
  'meteo',        // rain and snow on the map
  'fetes',        // the colours of the big days
  'effets',       // full-screen effects in the chat
  'personnage',   // the 3D character
  'assistant',    // the chat assistant (the written help stays)
  'jeudansnous',  // cards, companion and feed inside « Nous » (they keep their own tabs)
]);
const ALL = (typeof process !== 'undefined' && process.env?.FEATURES_ALL === '1') || import.meta.env?.VITE_ALL_FEATURES === '1';
export const on = k => ALL || !HIDDEN.has(k);
