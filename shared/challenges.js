// Daily challenge: one mission idea per day and per couple, the same on both phones and on the server.
// [title, category, description]
export const CHALLENGES = [
  ['Lui ramener son café préféré', 'cafe', 'Exactement comme il ou elle l\'aime.'],
  ['Un petit-déjeuner surprise', 'surprise', 'Viennoiseries, jus pressé, le grand jeu.'],
  ['Rapporter des fleurs', 'romance', 'Juste comme ça, sans raison.'],
  ['Réserver une table pour ce soir', 'sortie', 'Un endroit où vous n\'êtes jamais allés.'],
  ['Footing de 30 minutes ensemble', 'sport', 'Le premier arrivé choisit le dîner.'],
  ['Faire les courses de la semaine', 'courses', 'Liste sur le frigo, rien d\'oublié.'],
  ['Récupérer le pressing', 'pressing', 'Le ticket est dans l\'entrée.'],
  ['Un dessert de chez le meilleur pâtissier', 'surprise', 'Celui du coin qui fait la queue le dimanche.'],
  ['Écrire un petit mot et le cacher', 'romance', 'Dans son sac, sa veste ou sa voiture.'],
  ['Boire un verre au coucher du soleil', 'sortie', 'Une terrasse avec vue.'],
  ['Une balade de 20 minutes main dans la main', 'sport', 'Sans téléphone.'],
  ['Lui offrir une glace', 'surprise', 'Son parfum préféré, double boule.'],
  ['Préparer son plat préféré', 'romance', 'Avec la musique qu\'il ou elle aime.'],
  ['Trouver un nouveau café à tester', 'cafe', 'Photo du latte art obligatoire.'],
  ['Passer à la pharmacie pour moi', 'courses', 'La liste est dans le message.'],
  ['Un apéro surprise à la maison', 'sortie', 'Olives, fromage, bonne bouteille.'],
  ['Laver la voiture', 'maison', 'Dedans et dehors.'],
  ['Une séance de cinéma ce soir', 'sortie', 'C\'est toi qui choisis le film.'],
  ['Un massage de 10 minutes', 'romance', 'Épaules et nuque.'],
  ['Ramener des viennoiseries demain matin', 'cafe', 'Croissants tout chauds.'],
  ['Prendre une photo de nous deux', 'romance', 'Dans un endroit qu\'on aime.'],
  ['Faire une course pour moi au supermarché', 'courses', 'Juste ce qui manque pour ce soir.'],
  ['Choisir un resto pour le week-end', 'sortie', 'Et réserver.'],
  ['10 minutes d\'étirements ensemble', 'sport', 'Le soir avant de dormir.'],
];
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Same idea for the same couple and day, everywhere. */
export function challengeFor(coupleId, key) {
  let h = 2166136261;
  for (const c of `${coupleId}|${key}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const [title, category, description] = CHALLENGES[h % CHALLENGES.length];
  return { title, category, description, day: key };
}
