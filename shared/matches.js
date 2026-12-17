// Mood MATCH: two people who feel the same today get an activity to share.
// The tone (and the animation in the app) depends on the relation: couple or friends.
import { MOODS } from './moods.js';

// [title, emoji, description]
const IDEAS = {
  couple: {
    happy: [['Sortie surprise ce soir, rien que vous deux', '🌆', 'Vous êtes au top tous les deux : profitez-en !'], ['Dîner en terrasse au coucher du soleil', '🌅', 'Une belle énergie à partager.']],
    love: [['Soirée en amoureux', '🕯️', 'Bougies, musique, téléphones rangés.'], ['Week-end improvisé à deux', '🧳', 'Vous êtes sur la même longueur d\'onde 💞']],
    tired: [['Soirée cocooning : plaid, série et pizza', '🍕', 'Zéro effort ce soir, juste vous deux.'], ['Grasse matinée et petit-déj au lit', '🥐', 'Rechargez les batteries ensemble.']],
    stressed: [['Massage à deux et tisane', '💆', 'On décompresse ensemble, sans écran.'], ['Balade au bord de la mer', '🌊', 'Prendre l\'air main dans la main.']],
    sad: [['Câlins, film doudou et chocolat chaud', '🍫', 'Vous avez tous les deux besoin de douceur.'], ['Balade et glace, juste vous deux', '🍦', 'Pour se changer les idées ensemble.']],
    sick: [['Journée canapé, soupe et films', '🍲', 'On se soigne à deux.'], ['Commander à manger et se reposer', '🛋️', 'Personne ne cuisine aujourd\'hui.']],
    headache: [['Soirée calme : lumière douce et tisane', '🫖', 'Pas de bruit, juste vous deux.']],
    bored: [['Un ciné ce soir', '🎬', 'Choisissez le film ensemble.'], ['Tester un nouveau resto à deux', '🍜', 'Un peu de nouveauté !']],
    hungry: [['Resto ce soir, vous deux', '🍽️', 'Vous avez faim tous les deux : à table !'], ['Cuisiner ensemble', '👩‍🍳', 'Un bon plat à quatre mains.']],
    angry: [['Sport à deux pour se défouler', '🥊', 'On évacue, puis on se fait un câlin.'], ['Grande balade pour souffler', '🚶', 'De l\'air et un peu de calme.']],
  },
  friend: {
    happy: [['Afterwork tous ensemble', '🍻', 'Tout le monde est en forme : on sort !'], ['Brunch entre potes', '🥞', 'Bonne humeur partagée.']],
    love: [['Soirée bons moments entre amis', '🥂', 'Plein d\'amour à partager.']],
    tired: [['Soirée chill : jeux et pizzas', '🎮', 'Pas d\'effort, juste de la bonne compagnie.'], ['Café tranquille', '☕', 'Un petit boost ensemble.']],
    stressed: [['Footing ou séance de sport ensemble', '🏃', 'Rien de mieux pour décompresser.'], ['Un verre pour se vider la tête', '🍹', 'On parle de tout sauf du boulot.']],
    sad: [['Un verre pour se remonter le moral', '🍹', 'Vous êtes deux à avoir besoin de soutien.'], ['Balade et glace entre potes', '🍦', 'On se change les idées.']],
    sick: [['Prendre des nouvelles et se reposer', '📞', 'Un petit appel, et on se voit quand ça va mieux.']],
    headache: [['Café calme, sans bruit', '☕', 'Doucement, ensemble.']],
    bored: [['Ciné entre amis', '🎬', 'Vous vous ennuyez tous les deux : go !'], ['Bowling ou karaoké', '🎳', 'De quoi mettre l\'ambiance.']],
    hungry: [['Resto entre potes', '🍔', 'Tout le monde a faim : à table !'], ['Street food ensemble', '🌮', 'On teste un nouveau spot.']],
    angry: [['Séance de sport pour se défouler', '🥊', 'On évacue ensemble.'], ['Grande balade pour souffler', '🚶', 'De l\'air et un peu de calme.']],
  },
};

export function matchIdeas(key, relation) {
  const r = relation === 'couple' ? 'couple' : 'friend';
  return (IDEAS[r][key] || IDEAS[r].happy).map(([title, emoji, description]) => ({ title, emoji, description }));
}

/** Words of the match screen, by relation. */
export function matchText(key, relation, name) {
  const m = MOODS[key] || MOODS.other;
  return relation === 'couple'
    ? { title: 'C\'est un match 💘', body: `${name} et toi, vous êtes tous les deux « ${m.label.toLowerCase()} » ${m.emoji} aujourd'hui` }
    : { title: 'Même vibe ! 🤝', body: `${name} se sent aussi « ${m.label.toLowerCase()} » ${m.emoji}. Faites quelque chose ensemble !` };
}
