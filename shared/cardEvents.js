/* 48-hour events: a mini-saga of 8 cards that can only be found while the event lasts, never again afterwards.
   Each card tells a piece of the event's story; « art » is what the image AI paints (in English). */
export const EVENT_HOURS = 48;
export const EVENT_PACK_PRICE = 150;

const E = (id, name, icon, color, start, synopsis, cards) => ({
  id, name, icon, color, start, end: new Date(Date.parse(start) + EVENT_HOURS * 3600e3).toISOString(), synopsis,
  cards: cards.map(([name2, r, text, art], i) => ({ id: `e-${id}-${String(i + 1).padStart(2, '0')}`, name: name2, r, text, art, n: i + 1, event: id })),
});

export const EVENTS = [
  E('givre', 'Les Dragons de Givre', '❄️', '#7fd8ff', '2026-12-25T16:00:00Z',
    'Une nuit par siècle, les dragons de glace descendent des aurores pour offrir un vœu.', [
      ['La Première Neige', 'rare', 'La neige tombe en silence : quelque chose approche des montagnes.', 'snow falling on a sleeping frozen village at blue night, a huge shadow of a dragon in the aurora sky'],
      ['L\'Œuf de Cristal', 'rare', 'Dans un nid de glace, un œuf brille comme une étoile.', 'a glowing crystal dragon egg in a nest of ice shards, frost sparkles, blue magical light'],
      ['Givrelle', 'epique', 'Une petite dragonne de glace éclot et éternue des flocons.', 'an adorable baby ice dragon hatching from a crystal egg, sneezing snowflakes, huge sparkling blue eyes'],
      ['Le Lac Gelé', 'rare', 'Sous la glace du lac, des milliers de lumières attendent.', 'a frozen lake at night with thousands of glowing lights trapped under transparent ice, aurora reflection'],
      ['Le Traîneau des Aurores', 'rare', 'Deux voyageurs suivent les dragons sur un traîneau d\'argent.', 'a silver sleigh pulled through the snow by glowing ice foxes, aurora borealis, two travelers wrapped in furs'],
      ['La Reine Boréale', 'epique', 'La reine des dragons de givre déploie ses ailes de verre.', 'a majestic ice dragon queen with translucent glass wings and a crown of icicles, aurora borealis behind'],
      ['Le Vœu sous les Aurores', 'rare', 'Main dans la main, ils murmurent un vœu au ciel.', 'a couple holding hands on a snowy hill, making a wish under a gigantic swirling aurora shaped like a dragon'],
      ['Le Cœur de l\'Hiver', 'legendaire', 'Le vœu est exaucé : l\'hiver offre son cœur, un diamant vivant.', 'a living diamond heart floating above an ice altar, radiating aurora light, ice dragons circling around it'],
    ]),
  E('lanternes', 'La Nuit des Mille Lanternes', '🏮', '#ffb347', '2026-12-31T10:00:00Z',
    'Le dernier soir de l\'année, chaque lanterne lâchée porte un souhait jusqu\'aux étoiles.', [
      ['Le Marché du Soir', 'rare', 'Les ruelles s\'illuminent : on vend des lanternes de toutes les couleurs.', 'a cozy night market alley full of colorful glowing paper lanterns, warm golden light, magical atmosphere'],
      ['L\'Artisan de Papier', 'rare', 'Un vieil artisan plie une lanterne qui respire.', 'an old lantern maker folding a paper lantern that glows and breathes like a living creature, warm workshop'],
      ['Lumio', 'epique', 'Une lanterne s\'éveille : elle a deux grands yeux curieux.', 'an adorable living paper lantern creature with big curious glowing eyes, floating, chibi, warm orange light'],
      ['Le Pont des Souhaits', 'rare', 'Sur le pont, chacun écrit son vœu sur un ruban.', 'a wooden bridge over a river covered with glowing wish ribbons and lanterns reflected in the water'],
      ['La Rivière de Feu', 'rare', 'Mille lanternes flottent sur l\'eau comme une rivière d\'or.', 'a thousand floating lanterns on a calm river forming a river of golden light at night'],
      ['Le Dragon de Papier', 'epique', 'Un dragon de lanternes danse au-dessus des toits.', 'a giant dragon made of glowing paper lanterns dancing over city rooftops at night, fireworks'],
      ['Minuit', 'rare', 'Dix, neuf, huit… tout le monde lève les yeux.', 'a crowd looking up at the sky at midnight, a giant glowing clock, first fireworks exploding'],
      ['Le Ciel des Mille Vœux', 'legendaire', 'Toutes les lanternes s\'envolent : le ciel devient un océan de vœux.', 'thousands of glowing lanterns rising into a starry sky forming a galaxy, breathtaking, golden and pink fireworks'],
    ]),
  E('coeurs', 'Le Bal des Cœurs', '💘', '#ff5c9a', '2027-02-13T08:00:00Z',
    'Dans un palais de verre rose, les cœurs perdus se retrouvent le temps d\'une danse.', [
      ['L\'Invitation', 'rare', 'Une enveloppe scellée d\'un cœur glisse sous la porte.', 'a magical envelope sealed with a glowing heart wax seal, floating, rose petals, soft pink light'],
      ['Le Palais de Verre', 'rare', 'Le palais rose scintille au sommet de la colline.', 'a glass palace glowing pink on a hill under a starry sky, rose gardens, fairy lights'],
      ['Cupi', 'epique', 'Un petit renard ailé distribue des flèches de lumière.', 'an adorable winged fox cupid with a tiny golden bow and arrows of light, huge eyes, chibi, pink sparkles'],
      ['La Valse', 'rare', 'Ils dansent si bien que le sol se couvre de pétales.', 'a couple waltzing in a ballroom, rose petals swirling around them, crystal chandeliers, dreamy'],
      ['Le Jardin des Roses', 'rare', 'Chaque rose du jardin chante une chanson d\'amour.', 'an enchanted rose garden at night where roses glow like lanterns, a fountain shaped like a heart'],
      ['Les Âmes Sœurs', 'epique', 'Deux étoiles filantes se rejoignent et n\'en font plus qu\'une.', 'two shooting stars meeting in the night sky and merging into a glowing heart over a palace'],
      ['Le Balcon', 'rare', 'Un mot doux, un regard, la lune pour témoin.', 'a romantic balcony with flowers under a giant full moon, a couple silhouette, soft pink and violet light'],
      ['Le Cœur Éternel', 'legendaire', 'Au dernier coup de minuit, le palais offre un cœur qui ne s\'éteint jamais.', 'an eternal glowing crystal heart floating above the palace, divine pink and gold light rays, petals and stars'],
    ]),
  E('eclipse', 'L\'Éclipse Pourpre', '🌘', '#b06cff', '2027-03-20T12:00:00Z',
    'Quand la lune avale le soleil, les créatures de l\'ombre sortent jouer.', [
      ['L\'Ombre qui Grandit', 'rare', 'Le soleil pâlit : une ombre pourpre glisse sur le monde.', 'a purple shadow sweeping over a fantasy landscape as the sun starts to be eclipsed, dramatic sky'],
      ['Le Temple Lunaire', 'rare', 'Les portes du vieux temple s\'ouvrent toutes seules.', 'an ancient moon temple with glowing purple runes, its doors opening by themselves, eclipse in the sky'],
      ['Nyx', 'epique', 'Un chaton d\'ombre aux yeux de lune suit les voyageurs.', 'an adorable shadow kitten made of purple smoke with glowing moon eyes, chibi, sparkles'],
      ['Les Papillons Noirs', 'rare', 'Des papillons d\'encre dessinent des étoiles dans l\'air.', 'black ink butterflies drawing glowing purple stars in the air, mysterious forest, eclipse light'],
      ['Le Miroir', 'rare', 'Dans le miroir, un autre monde regarde le nôtre.', 'a magical standing mirror in a dark forest showing another glowing world inside, purple mist'],
      ['Le Gardien d\'Obsidienne', 'epique', 'Un loup d\'obsidienne garde la frontière entre jour et nuit.', 'a giant obsidian wolf with purple glowing cracks guarding a portal between day and night'],
      ['La Couronne d\'Ombre', 'rare', 'Une couronne flotte, faite de nuit et d\'étoiles.', 'a floating crown made of night and stars with purple flames, ancient altar, eclipse'],
      ['L\'Anneau de Feu', 'legendaire', 'L\'éclipse est totale : un anneau de feu pourpre couronne le ciel.', 'a total solar eclipse forming a ring of purple fire in the sky, a dragon of shadow and light circling it, epic, breathtaking'],
    ]),
];

export const EVENT_CARDS = EVENTS.flatMap(e => e.cards);
export const eventCard = id => EVENT_CARDS.find(c => c.id === id) || null;
export const eventOf = id => EVENTS.find(e => e.id === id) || null;
/** The event going on at this moment, or null. */
export const liveEvent = (now = Date.now()) => EVENTS.find(e => now >= Date.parse(e.start) && now < Date.parse(e.end)) || null;
/** The next event to come, or null. */
export const nextEvent = (now = Date.now()) => EVENTS.filter(e => Date.parse(e.start) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0] || null;
// in an event pack: 3 cards, rare at least; épique 1 in 4, légendaire 1 in 20
export const EVENT_ODDS = [['legendaire', 5], ['epique', 25], ['rare', 70]];
