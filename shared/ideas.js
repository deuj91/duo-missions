// Smart mission ideas: what fits right now, from the weather, the time, the day, the season and the other's mood.
// Pure function, shared by the server (tests) and the client.

// weather codes (WMO, as Open-Meteo gives them)
export const weatherKind = code => {
  if (code == null) return null;
  if ([95, 96, 99].includes(code)) return 'storm';
  if (code >= 71 && code <= 77) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 86)) return 'rain';
  if (code <= 1) return 'clear';
  return 'clouds';
};

const I = (title, category, why, score = 1) => ({ title, category, why, score });

/**
 * @param {object} c { now: Date, weather?: { code, temp }, mood?: string, couple?: boolean, name?: string, recent?: string[] }
 * @returns {Array<{title, category, why}>} best first, at most `max`
 */
export function smartIdeas(c, max = 4) {
  const now = c.now || new Date();
  const h = now.getHours(), wd = now.getDay(), month = now.getMonth(), day = now.getDate();
  const w = weatherKind(c.weather?.code), t = c.weather?.temp;
  const couple = c.couple !== false;
  const out = [];
  const add = (...a) => out.push(I(...a));

  // weather
  if (w === 'rain' || w === 'storm') {
    add('Rapporter un truc chaud à boire', 'cafe', `Il pleut${t != null ? `, ${Math.round(t)}°` : ''} : un chocolat chaud fera plaisir`, 5);
    add('Lancer une soirée film sous la couette', 'maison', 'Temps parfait pour rester au chaud', 4);
    add('Faire les courses pour éviter la pluie', 'courses', 'Un trajet sous la pluie de moins', 3);
  }
  if (w === 'snow') add('Préparer un chocolat chaud maison', 'maison', 'Il neige ❄️', 5);
  if (w === 'clear' && t != null && t >= 26) {
    add('Rapporter des glaces', 'surprise', `${Math.round(t)}° dehors : une glace s'impose 🍦`, 5);
    add('Boisson fraîche au frigo avant son retour', 'maison', 'Il fait chaud aujourd\'hui', 3);
  }
  if (w === 'clear' && t != null && t >= 14 && t < 26) {
    add(couple ? 'Balade au coucher du soleil' : 'Balade au soleil ensemble', 'sortie', `Beau temps${t != null ? `, ${Math.round(t)}°` : ''} : profitez-en dehors`, 4);
    add('Footing ensemble', 'sport', 'Météo idéale pour courir', 2);
  }
  if (t != null && t <= 5) add('Réchauffer la voiture ou la maison avant son retour', 'maison', `Il fait ${Math.round(t)}° : petite attention qui compte`, 3);

  // time of day
  if (h >= 6 && h < 11) add('Lui apporter un café', 'cafe', 'Parfait pour bien commencer la journée ☕', 4);
  if (h >= 6 && h < 10 && (wd === 0 || wd === 6)) add('Ramener des croissants', 'surprise', 'Matin de week-end 🥐', 5);
  if (h >= 11 && h < 14) add('Réserver une table pour midi', 'sortie', 'C\'est l\'heure du déjeuner', 3);
  if (h >= 16 && h < 20 && wd >= 1 && wd <= 5) add('Passer prendre le pain en rentrant', 'courses', 'Sur le chemin du retour du travail', 3);
  if (h >= 18 && h < 22) add('Préparer le dîner ce soir', 'maison', 'Un dîner prêt en rentrant, ça change tout', 3);
  if (h >= 21 || h < 2) add('Laisser un petit mot sur l\'oreiller', 'romance', 'Une surprise pour la nuit', couple ? 3 : 0);

  // days and seasons
  if (wd === 5 && h >= 12) add('Organiser la sortie du week-end', 'sortie', 'C\'est vendredi 🎉', 4);
  if (wd === 0) add('Préparer la semaine : courses et repas', 'courses', 'Dimanche, jour d\'organisation', 2);
  if (month === 1 && day <= 14 && couple) add('Préparer une surprise pour la Saint-Valentin', 'romance', `Plus que ${14 - day} jours avant le 14 février 💘`, day >= 7 ? 6 : 3);
  if (month === 11 && day <= 24) add('Choisir un cadeau de Noël ensemble', 'sortie', `Plus que ${24 - day} jours avant Noël 🎄`, 4);
  if (month === 11 && day >= 26) add('Planifier le réveillon du Nouvel An', 'sortie', 'Le 31 arrive vite 🥂', 4);

  // the other's mood
  const m = c.mood, n = c.name || 'ton duo';
  if (m === 'tired') add('Faire une corvée à sa place ce soir', 'maison', `${n} est fatigué·e aujourd'hui`, 6);
  if (m === 'stressed') add('Offrir 20 minutes de calme : thé et massage', 'romance', `${n} est stressé·e`, 6);
  if (m === 'sad') add('Lui préparer une petite surprise', 'surprise', `${n} n'a pas le moral : un geste fait du bien`, 7);
  if (m === 'sick' || m === 'headache') add('Passer à la pharmacie pour lui', 'courses', `${n} ne se sent pas bien`, 7);
  if (m === 'hungry') add('Rapporter son plat préféré', 'sortie', `${n} a faim 🍕`, 7);
  if (m === 'bored') add('Proposer une sortie surprise', 'sortie', `${n} s'ennuie`, 6);
  if (m === 'love' && couple) add('Rapporter des fleurs', 'romance', `${n} est d'humeur câline 🥰`, 5);

  // always something
  add('Rapporter des fleurs', 'romance', 'Un classique qui marche toujours', couple ? 1 : 0);
  add('Faire les courses', 'courses', 'Toujours utile', 1);
  add('Récupérer un colis', 'courses', 'Un service rapide', 0.5);
  if (!couple) { add('Proposer un verre cette semaine', 'sortie', 'Pour se voir, tout simplement', 1.5); add('Rendre un service', 'surprise', 'Un coup de main fait toujours plaisir', 1); add('Faire un footing ensemble', 'sport', 'Plus motivant à deux', 1); }

  const seen = new Set((c.recent || []).map(x => x.toLowerCase()));
  const uniq = new Map();
  for (const x of out.filter(x => x.score > 0 && !seen.has(x.title.toLowerCase())).sort((a, b) => b.score - a.score)) if (!uniq.has(x.title)) uniq.set(x.title, x);
  // keep variety: not two of the same category first
  const res = [], cats = new Set();
  for (const x of uniq.values()) if (!cats.has(x.category)) { res.push(x); cats.add(x.category); }
  for (const x of uniq.values()) if (!res.includes(x)) res.push(x);
  return res.slice(0, max).map(({ title, category, why }) => ({ title, category, why }));
}
