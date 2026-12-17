// Mood of the day: what each one feels, and the "missions du cœur" it suggests to the other.
// {n} is replaced by the first name of the person who shares the mood. Titles stay under 60 characters.

export const MOODS = {
  happy:    { emoji: '😄', label: 'En forme' },
  love:     { emoji: '🥰', label: 'Pleine d\'amour' },
  tired:    { emoji: '😴', label: 'Fatigué·e' },
  stressed: { emoji: '😣', label: 'Stressé·e' },
  sad:      { emoji: '😢', label: 'Pas le moral' },
  sick:     { emoji: '🤒', label: 'Pas bien' },
  headache: { emoji: '🤕', label: 'Mal à la tête' },
  bored:    { emoji: '🥱', label: 'Je m\'ennuie' },
  hungry:   { emoji: '🍕', label: 'J\'ai faim' },
  angry:    { emoji: '😠', label: 'Énervé·e' },
  other:    { emoji: '✏️', label: 'Autre' },
};

// [title, category, description]
export const HEART_MISSIONS = {
  happy: [
    ['Sortie ce soir avec {n}', 'sortie', '{n} est en forme : on en profite !'],
    ['Prendre une belle photo de vous deux', 'romance', 'Un souvenir de cette belle journée.'],
    ['Boire un verre au coucher du soleil avec {n}', 'sortie', 'Une terrasse avec vue.'],
  ],
  love: [
    ['Organiser un dîner romantique pour {n}', 'romance', 'Bougies, musique, le grand jeu.'],
    ['Écrire un petit mot doux à {n}', 'romance', 'À cacher dans son sac ou sa veste.'],
    ['Rapporter des fleurs à {n}', 'romance', 'Juste comme ça.'],
  ],
  tired: [
    ['Tu gères le dîner ce soir', 'maison', '{n} est fatigué·e : repos pour lui ou elle.'],
    ['Préparer un petit-déjeuner au lit à {n}', 'surprise', 'Demain matin, laisse-lui la grasse matinée.'],
    ['Ramener son café préféré à {n}', 'cafe', 'Un petit coup de boost.'],
  ],
  stressed: [
    ['Offrir un massage de 15 minutes à {n}', 'romance', 'Épaules et nuque, sans téléphone.'],
    ['Prendre une corvée à la place de {n}', 'maison', 'Une chose de moins à penser.'],
    ['Emmener {n} boire un verre', 'sortie', 'Pour décompresser.'],
  ],
  sad: [
    ['Emmener {n} faire du shopping', 'sortie', 'Pour lui changer les idées.'],
    ['Offrir des fleurs à {n}', 'romance', 'Un sourire garanti.'],
    ['Ramener son dessert préféré à {n}', 'surprise', 'Le réconfort, version sucrée.'],
    ['Une balade au bord de la mer avec {n}', 'sport', 'Prendre l\'air, main dans la main.'],
  ],
  sick: [
    ['Passer à la pharmacie pour {n}', 'courses', 'Demande-lui ce qu\'il lui faut.'],
    ['Préparer une bonne soupe à {n}', 'maison', 'Bien chaude, avec amour.'],
    ['Plaid et film : tu t\'occupes de {n}', 'romance', 'Repos complet, tu gères tout.'],
  ],
  headache: [
    ['Passer à la pharmacie pour {n}', 'courses', '{n} a mal à la tête : demande-lui ce qu\'il lui faut.'],
    ['Préparer une tisane à {n}', 'maison', 'Lumière douce et calme.'],
    ['Faire le calme pour {n} ce soir', 'maison', 'Tu gères tout, {n} se repose.'],
  ],
  bored: [
    ['Emmener {n} faire du shopping', 'sortie', 'Une virée rien que pour {n}.'],
    ['Organiser une sortie surprise pour {n}', 'surprise', 'Tu choisis, {n} découvre.'],
    ['Une séance de cinéma avec {n}', 'sortie', '{n} choisit le film.'],
  ],
  hungry: [
    ['Réserver le resto préféré de {n}', 'sortie', '{n} a faim !'],
    ['Ramener à manger à {n}', 'courses', 'Ce qui lui fait envie.'],
    ['Cuisiner le plat préféré de {n}', 'maison', 'Avec amour.'],
  ],
  angry: [
    ['Préparer une surprise pour {n}', 'surprise', 'Laisse-lui un peu d\'espace, puis surprends-le ou la.'],
    ['Ramener un dessert à {n} pour faire la paix', 'surprise', 'La douceur, ça aide toujours.'],
    ['Prendre une corvée à la place de {n}', 'maison', 'Un souci de moins.'],
  ],
  other: [
    ['Prendre soin de {n} aujourd\'hui', 'romance', 'Demande-lui ce qui lui ferait plaisir.'],
    ['Une petite surprise pour {n}', 'surprise', 'Un geste qui lui fera du bien.'],
  ],
};

// free text → closest mood (simple French keywords)
const WORDS = [
  ['headache', /t[eê]te|migraine|c[eé]phal/],
  ['sick', /malade|fi[eè]vre|rhume|grippe|ventre|naus[ée]e|r[eè]gles|douleur|mal au|toux|crev[eé] de mal/],
  ['sad', /triste|d[ée]prim|moral|pleur|seul|nul|d[ée]gout|chagrin|d[ée][çc]u|\bmal\b|pas bien/],
  ['stressed', /stress|angoiss|anxi|boulot|travail|examen|press[ée]|d[ée]bord|charg[ée]/],
  ['tired', /fatigu|crev[ée]|[ée]puis|dormi|sommeil|ko\b|vann[ée]/],
  ['bored', /ennui|m'ennuie|rien [àa] faire|bof/],
  ['hungry', /faim|manger|bouffe|affam/],
  ['angry', /[ée]nerv|col[eè]re|agac|saoul|soul[ée]|furieu|rage/],
  ['love', /amour|c[aâ]lin|manque|bisou|amoureu/],
  ['happy', /heureu|content|super|g[ée]nial|top|bien|joie|en forme|motiv/],
];
export function moodFromText(text) {
  const t = String(text || '').toLowerCase();
  for (const [k, re] of WORDS) if (re.test(t)) return k;
  return 'other';
}

/** The missions suggested for a mood (free text analysed when the mood is "other"). */
export function heartMissions(mood, note, name) {
  const key = mood === 'other' ? moodFromText(note) : mood;
  const list = HEART_MISSIONS[key] || HEART_MISSIONS.other;
  return list.map(([t, c, d]) => ({ title: t.replaceAll('{n}', name).slice(0, 60), category: c, description: d.replaceAll('{n}', name), basis: key }));
}

/** The mood used to compare two people: the chosen one, or what the free text says. */
export const moodKey = (mood, note) => (mood === 'other' ? moodFromText(note) : mood);
