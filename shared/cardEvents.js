/* 48-hour events: a mini-saga of 8 cards that can only be found while the event lasts, never again afterwards.
   Each card tells a piece of the event's story; « art » is what the image AI paints (in English). */
export const EVENT_HOURS = 48;
export const EVENT_PACK_PRICE = 150;

const E = (id, name, icon, color, start, synopsis, cards, tint = null) => ({
  id, name, icon, color, start, tint, end: new Date(Date.parse(start) + EVENT_HOURS * 3600e3).toISOString(), synopsis,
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
  E('etoiles', 'La Pluie d\'Étoiles', '🌠', '#9db8ff', '2027-01-16T12:00:00Z',
    'Une nuit de janvier, les étoiles tombent comme de la neige et chacune cache un petit monde.', [
      ['Le Ciel qui Tremble', 'rare', 'Une première étoile file, puis dix, puis mille.', 'a night sky filling with thousands of shooting stars above snowy mountains, a small observatory glowing'],
      ['L\'Observatoire', 'rare', 'Le vieux télescope s\'allume tout seul.', 'an old brass observatory telescope glowing by itself under a sky full of falling stars, cozy dome'],
      ['Pipo', 'epique', 'Une étoile tombée a des yeux et un sourire.', 'an adorable fallen star creature with big shiny eyes and a tiny smile sitting in the snow, chibi, glowing'],
      ['Le Lac aux Reflets', 'rare', 'Chaque étoile qui touche l\'eau devient un poisson de lumière.', 'falling stars turning into glowing fish as they touch a still lake at night, magical reflections'],
      ['Les Collecteurs', 'rare', 'Deux enfants ramassent des étoiles dans des bocaux.', 'two children collecting glowing fallen stars in glass jars on a hill at night, warm lights'],
      ['La Baleine Céleste', 'epique', 'Une baleine de constellations nage entre les étoiles filantes.', 'a giant whale made of constellations swimming through a sky of shooting stars, breathtaking'],
      ['Le Vœu Partagé', 'rare', 'Une seule étoile, deux vœux murmurés ensemble.', 'a couple on a rooftop pointing at a single huge shooting star, city lights below, dreamy'],
      ['L\'Étoile Mère', 'legendaire', 'Au matin, il en reste une : la plus ancienne étoile du ciel.', 'an ancient radiant mother star floating above a frozen sea, crowned with light rays, constellations orbiting it'],
    ], 'midnight blue, silver and pale gold'),
  E('cerisiers', 'Le Réveil des Cerisiers', '🌸', '#ffb7d5', '2027-04-17T08:00:00Z',
    'Pendant deux jours, la vallée des cerisiers fleurit d\'un seul coup et les esprits du printemps descendent jouer.', [
      ['Le Premier Bourgeon', 'rare', 'Un bourgeon s\'ouvre et la vallée entière retient son souffle.', 'a single cherry blossom bud opening with a burst of pink light at dawn, misty valley behind'],
      ['Le Pont Vermillon', 'rare', 'Le pont rouge disparaît sous une pluie de pétales.', 'a red wooden bridge over a stream covered in falling cherry blossom petals, soft morning light'],
      ['Sakuri', 'epique', 'Un petit esprit-lapin se cache dans les fleurs.', 'an adorable tiny rabbit spirit made of cherry blossoms with glowing pink eyes, chibi, petals swirling'],
      ['Le Pique-nique', 'rare', 'Une nappe, deux bentos, et le temps qui s\'arrête.', 'a cozy picnic under a huge blooming cherry tree, two bento boxes, petals falling, golden afternoon'],
      ['Les Lanternes de Printemps', 'rare', 'Le soir, les branches s\'allument de petites lanternes.', 'blooming cherry trees at dusk lit by hundreds of small hanging lanterns, path of stones, magical'],
      ['Le Dragon de Pétales', 'epique', 'Le vent forme un dragon de pétales roses.', 'a graceful dragon made of swirling pink cherry petals flying over a temple, dreamy spring sky'],
      ['Le Temple du Vent', 'rare', 'Les clochettes du temple sonnent sans qu\'on les touche.', 'a mountain temple with wind chimes ringing among cherry blossoms, clouds below, serene'],
      ['L\'Arbre Millénaire', 'legendaire', 'Le plus vieil arbre du monde fleurit enfin, une fois tous les mille ans.', 'a colossal thousand-year-old cherry tree in full divine bloom glowing with pink and gold light, spirits dancing around'],
    ], 'sakura pink, white and soft gold'),
  E('tresor', 'L\'Île au Trésor', '🏝️', '#2fd3c4', '2027-05-15T10:00:00Z',
    'Une carte au trésor déchirée en huit morceaux : réunis-les avant que la marée ne recouvre l\'île.', [
      ['La Bouteille', 'rare', 'Une bouteille s\'échoue avec un morceau de carte.', 'a glass bottle with an old treasure map washed up on a turquoise beach at sunrise'],
      ['Le Navire', 'rare', 'Le petit voilier hisse ses voiles turquoise.', 'a small sailing ship with turquoise sails on a crystal clear sea, flying fish, sunny sky'],
      ['Capitaine Plume', 'epique', 'Un perroquet capitaine guide l\'équipage.', 'an adorable parrot captain with a tiny tricorn hat and a spyglass, chibi, tropical colors'],
      ['La Crique Secrète', 'rare', 'Derrière la cascade, une crique que personne ne connaît.', 'a hidden lagoon cove behind a waterfall, turquoise water, palm trees, rays of light'],
      ['La Jungle', 'rare', 'Des fleurs géantes s\'ouvrent au passage des explorateurs.', 'two explorers walking through a lush jungle with giant glowing flowers and vines, adventure'],
      ['Le Gardien de Corail', 'epique', 'Une tortue géante porte un temple sur sa carapace.', 'a giant sea turtle carrying an ancient coral temple on its shell, swimming in clear water'],
      ['La Grotte aux Reflets', 'rare', 'L\'eau de la grotte brille comme des pièces d\'or.', 'a sea cave with glowing golden water reflections on the walls, a small boat, mysterious'],
      ['Le Coffre du Soleil', 'legendaire', 'Le trésor n\'est pas de l\'or : c\'est un soleil enfermé dans un coffre.', 'an ancient treasure chest opening to release a miniature radiant sun, gold coins and gems flying, epic beach sunset'],
    ], 'turquoise, sand gold and coral'),
  E('solstice', 'La Fête du Solstice', '☀️', '#ffd23f', '2027-06-19T10:00:00Z',
    'Le jour le plus long de l\'année, le soleil ne se couche pas et tout le monde danse.', [
      ['L\'Aube Dorée', 'rare', 'Le soleil se lève sur un champ de tournesols immense.', 'a vast field of sunflowers at golden dawn, the sun rising huge on the horizon, warm haze'],
      ['Le Grand Feu', 'rare', 'Au village, on allume un feu qui monte jusqu\'aux nuages.', 'a giant festival bonfire in a village square with people dancing around, sparks rising, summer night'],
      ['Soli', 'epique', 'Un petit lion de lumière court entre les danseurs.', 'an adorable little lion cub made of sunlight with a glowing mane, chibi, golden sparkles'],
      ['Les Couronnes de Fleurs', 'rare', 'On tresse des couronnes de fleurs sauvages.', 'hands braiding crowns of wildflowers in a sunny meadow, butterflies, summer light'],
      ['La Danse des Lucioles', 'rare', 'À minuit, il fait encore jour et les lucioles dansent.', 'fireflies dancing over a lake under a midnight sun, pink and gold sky, magical'],
      ['Le Phénix d\'Été', 'epique', 'Un phénix doré traverse le ciel sans fin.', 'a golden summer phoenix flying across an endless bright sky over hills of flowers'],
      ['Le Cercle de Pierres', 'rare', 'Le soleil passe pile entre les deux pierres levées.', 'ancient standing stones with the sun shining exactly between two stones, solstice light beams'],
      ['Le Soleil Éternel', 'legendaire', 'Pour une nuit, le soleil reste au ciel et veille sur le monde.', 'a divine eternal sun with a face of light watching over a peaceful sleeping world, golden rays, breathtaking'],
    ], 'golden yellow, warm orange and sky blue'),
  E('masques', 'Le Carnaval des Masques', '🎭', '#ff6b6b', '2027-07-17T12:00:00Z',
    'Dans une ville sur l\'eau, un carnaval où personne ne sait qui se cache derrière les masques.', [
      ['La Gondole', 'rare', 'Une gondole glisse sous les ponts illuminés.', 'a gondola gliding under illuminated stone bridges in a canal city at dusk, reflections'],
      ['L\'Atelier des Masques', 'rare', 'Des centaines de masques regardent depuis les murs.', 'a workshop full of ornate carnival masks covering the walls, candlelight, gold and velvet'],
      ['Mimo', 'epique', 'Un petit chat masqué vole les confettis.', 'an adorable cat wearing a tiny golden carnival mask, playing with confetti, chibi'],
      ['La Place en Fête', 'rare', 'Toute la ville danse sous les confettis.', 'a crowded festive square with masked dancers and confetti, colorful flags, evening lights'],
      ['Le Bal Masqué', 'rare', 'Deux inconnus masqués dansent toute la nuit.', 'two masked strangers dancing in a grand palace ballroom, candles, mirrors, mystery'],
      ['Le Lion Ailé', 'epique', 'La statue du lion ailé s\'envole au-dessus des toits.', 'a golden winged lion statue coming to life and flying over the rooftops of a canal city at night'],
      ['Les Feux sur l\'Eau', 'rare', 'Les feux d\'artifice se reflètent dans le canal.', 'fireworks exploding over a lagoon city and reflecting in the water, boats full of lights'],
      ['Le Masque d\'Or', 'legendaire', 'Qui porte le Masque d\'Or voit le vrai visage des cœurs.', 'a legendary golden carnival mask floating and radiating divine light over a canal city, sparkles, breathtaking'],
    ], 'crimson red, gold and deep teal'),
  E('lucioles', 'Le Festival des Lucioles', '✨', '#c6ff5c', '2027-08-14T16:00:00Z',
    'Une fois par an, les lucioles de la forêt s\'allument toutes ensemble et dessinent des histoires dans la nuit.', [
      ['Le Sentier', 'rare', 'Un sentier de lucioles s\'allume devant les promeneurs.', 'a forest path lit by a trail of glowing fireflies at night, two walkers, magical green light'],
      ['La Cabane', 'rare', 'Une cabane dans un arbre, une lampe, une nuit d\'été.', 'a cozy treehouse with warm lamps in a forest full of fireflies, summer night'],
      ['Luma', 'epique', 'La reine des lucioles est grande comme un pouce.', 'an adorable tiny firefly fairy queen with glowing wings and a crown of dew, chibi, green sparkles'],
      ['Le Ruisseau', 'rare', 'L\'eau emporte des milliers de petites lumières.', 'a forest stream carrying thousands of tiny glowing lights, moss and ferns, night'],
      ['Les Constellations Vivantes', 'rare', 'Les lucioles dessinent un cerf dans le ciel.', 'fireflies forming the shape of a giant glowing stag above the forest canopy at night'],
      ['Le Hibou Ancien', 'epique', 'Un hibou aux plumes lumineuses veille sur la fête.', 'an ancient owl with glowing feathers perched on a giant branch surrounded by fireflies'],
      ['La Clairière', 'rare', 'Au centre de la forêt, tout le monde se tait.', 'a forest clearing filled with floating fireflies and silent animals watching, moonlight'],
      ['Le Grand Allumage', 'legendaire', 'D\'un coup, toute la forêt s\'illumine comme un ciel étoilé tombé sur terre.', 'an entire forest suddenly illuminated by millions of fireflies like a starry sky on earth, breathtaking, divine green and gold'],
    ], 'lime green, gold and night blue'),
  E('moissons', 'La Lune des Moissons', '🌕', '#ffa94d', '2027-09-18T14:00:00Z',
    'La lune d\'automne est si grande et si basse qu\'on pourrait la cueillir.', [
      ['Les Champs d\'Or', 'rare', 'Le blé ondule sous une lune orange géante.', 'golden wheat fields waving under a gigantic low orange harvest moon, warm night'],
      ['Le Moulin', 'rare', 'Le vieux moulin tourne tout seul au clair de lune.', 'an old windmill turning by itself under a huge harvest moon, fields of gold'],
      ['Pomelo', 'epique', 'Un petit renard roux porte une lanterne-citrouille.', 'an adorable little red fox carrying a tiny pumpkin lantern in a wheat field, chibi, moonlight'],
      ['Le Banquet', 'rare', 'Une longue table au milieu des champs, pour tout le village.', 'a long festive table in the middle of harvest fields under the moon, lanterns, villagers'],
      ['Les Épouvantails', 'rare', 'Les épouvantails dansent quand personne ne regarde.', 'friendly scarecrows dancing in a moonlit field, whimsical, warm orange light'],
      ['Le Lapin de Lune', 'epique', 'Sur la lune, un lapin pile des gâteaux de riz.', 'a giant moon with a glowing rabbit making rice cakes on its surface, seen from a field below'],
      ['L\'Échelle', 'rare', 'Une échelle de bois monte jusqu\'à la lune.', 'a tall wooden ladder rising from a wheat field up to a giant harvest moon, dreamy'],
      ['La Lune Cueillie', 'legendaire', 'Un enfant tient la lune dans ses mains, le temps d\'un souffle.', 'a child holding a tiny glowing harvest moon in their hands in a golden field, the sky full of stars, breathtaking'],
    ], 'harvest orange, gold and deep indigo'),
  E('citrouilles', 'La Nuit des Citrouilles', '🎃', '#ff7b1c', '2027-10-30T14:00:00Z',
    'Une nuit où les citrouilles s\'allument toutes seules et où les fantômes sont plutôt gentils.', [
      ['Le Champ de Citrouilles', 'rare', 'Mille citrouilles s\'allument d\'un coup.', 'a field of a thousand glowing jack-o-lanterns lighting up at dusk, cozy and magical, not scary'],
      ['La Maison Biscornue', 'rare', 'Une maison tordue où chaque fenêtre raconte une histoire.', 'a crooked whimsical haunted house with warm glowing windows, friendly, autumn leaves'],
      ['Boubou', 'epique', 'Un petit fantôme timide veut juste un bonbon.', 'an adorable shy little ghost holding a candy, chibi, big eyes, soft glow, cute not scary'],
      ['Le Chaudron', 'rare', 'Une potion qui fait des bulles en forme de cœur.', 'a bubbling witch cauldron making heart-shaped glowing bubbles, cozy cottage, candles'],
      ['La Parade', 'rare', 'Des enfants déguisés défilent avec des lanternes.', 'children in cute costumes parading with lanterns through an autumn village at night'],
      ['La Sorcière des Bonbons', 'epique', 'Elle vole sur un balai couvert de sucreries.', 'a friendly witch flying on a broom decorated with candies across a full moon, sparkles'],
      ['Le Chat Noir', 'rare', 'Un chat noir aux yeux d\'or montre le chemin.', 'a black cat with golden eyes leading the way on a path of glowing pumpkins'],
      ['La Citrouille Reine', 'legendaire', 'Une citrouille géante s\'ouvre sur un palais de lumière.', 'a giant pumpkin opening to reveal a glowing palace of light inside, magical autumn night, breathtaking, cute'],
    ], 'pumpkin orange, violet and night black'),
  E('ambre', 'La Forêt d\'Ambre', '🍁', '#e07b39', '2027-11-20T10:00:00Z',
    'En novembre, une forêt devient d\'ambre et garde, dans chaque feuille, un souvenir de l\'été.', [
      ['La Première Feuille', 'rare', 'Une feuille d\'ambre tombe et garde un rayon de soleil.', 'a single amber maple leaf falling with a sunbeam trapped inside it, autumn forest'],
      ['Le Sentier Roux', 'rare', 'Un chemin couvert de feuilles qui craquent.', 'a forest path covered with red and amber leaves, golden light through the trees, two walkers'],
      ['Noisette', 'epique', 'Un petit écureuil garde une noisette lumineuse.', 'an adorable squirrel holding a glowing golden acorn, chibi, autumn leaves'],
      ['La Cabane au Thé', 'rare', 'Une tasse de thé fumante au milieu des bois.', 'a cozy tea hut in an autumn forest, steaming cups, warm lanterns, falling leaves'],
      ['La Pluie Rousse', 'rare', 'Le vent fait pleuvoir des feuilles d\'or.', 'a rain of golden and red leaves blown by the wind through a sunlit forest'],
      ['Le Cerf d\'Ambre', 'epique', 'Un cerf aux bois d\'ambre traverse la brume.', 'a majestic stag with antlers of glowing amber walking through autumn mist'],
      ['Le Souvenir d\'Été', 'rare', 'Dans une goutte d\'ambre, on voit une plage d\'été.', 'a drop of amber containing a tiny summer beach scene inside, held in a hand, autumn light'],
      ['Le Cœur de la Forêt', 'legendaire', 'Le plus vieux chêne garde tous les souvenirs de la forêt.', 'an ancient oak tree with a glowing amber heart in its trunk, memories floating around as lights, breathtaking autumn'],
    ], 'amber, rust red and gold'),
  E('atelier', 'Le Grand Atelier de Noël', '🎁', '#e63946', '2027-12-23T10:00:00Z',
    'Dans un atelier caché sous la neige, les jouets prennent vie la nuit avant Noël.', [
      ['La Lettre', 'rare', 'Une lettre s\'envole par la cheminée.', 'a handwritten letter flying up through a chimney into a snowy starry night, warm glow'],
      ['L\'Atelier', 'rare', 'Des établis, des rubans, des clochettes partout.', 'a cozy toy workshop full of ribbons, bells and wooden toys, warm candlelight, snow outside'],
      ['Pépin', 'epique', 'Un petit renne en peluche apprend à voler.', 'an adorable plush baby reindeer learning to fly, chibi, glowing red nose, snowflakes'],
      ['Le Train des Jouets', 'rare', 'Un petit train fait le tour du sapin.', 'a toy train circling a decorated christmas tree, presents, warm lights'],
      ['Le Village en Pain d\'Épices', 'rare', 'Des maisons de biscuit s\'allument sous la neige.', 'a gingerbread village glowing under falling snow, candy lights, magical night'],
      ['Le Traîneau d\'Or', 'epique', 'Le traîneau doré décolle au-dessus des toits.', 'a golden sleigh pulled by reindeer taking off over snowy rooftops under a full moon'],
      ['La Boule de Neige', 'rare', 'Dans la boule à neige, un couple danse.', 'a snow globe with a tiny couple dancing inside, sparkling snow, warm background lights'],
      ['L\'Étoile du Sapin', 'legendaire', 'L\'étoile au sommet du sapin s\'allume et éclaire toute la ville.', 'a radiant star on top of a giant christmas tree lighting up a whole snowy town, golden rays, breathtaking'],
    ], 'christmas red, gold and snowy white'),
];

/* The next saga, teased before it comes out: one chapter more revealed each week until the release. */
export const TEASER = {
  id: 'temps', name: 'Les Gardiens du Temps', icon: '⏳', color: '#e8c36a', release: '2027-01-15T10:00:00Z',
  synopsis: 'Une horlogère trouve une montre qui ne donne pas l\'heure : elle donne une époque. La onzième saga arrive bientôt.',
  cards: [
    { id: 't-temps-1', name: 'La Montre Brisée', r: 'rare', reveal: '2026-12-26T06:00:00Z', text: 'Dans un tiroir, une montre arrêtée à minuit… qui se remet à battre.', art: 'an ornate broken golden pocket watch glowing in an old drawer, gears floating out of it, magical dust, clockwork fantasy' },
    { id: 't-temps-2', name: 'La Ville des Horloges', r: 'epique', reveal: '2027-01-02T10:00:00Z', text: 'Une cité où chaque tour est une horloge, et chaque horloge une porte.', art: 'a fantasy city of giant clock towers floating among golden clouds, gears turning in the sky, sunset, clockwork fantasy' },
    { id: 't-temps-3', name: 'Le Gardien d\'Airain', r: 'legendaire', reveal: '2027-01-09T10:00:00Z', text: 'Le premier Gardien du Temps ouvre les yeux.', art: 'a majestic brass clockwork guardian with a glowing hourglass heart opening its eyes in a cathedral of gears, epic, clockwork fantasy' },
  ],
};

export const EVENT_CARDS = EVENTS.flatMap(e => e.cards);
const TEASER_CARDS = TEASER.cards.map(c => ({ ...c, event: TEASER.id }));
export const eventCard = id => EVENT_CARDS.find(c => c.id === id) || TEASER_CARDS.find(c => c.id === id) || null;
export const eventOf = id => EVENTS.find(e => e.id === id) || null;
/** The event going on at this moment, or null. */
export const liveEvent = (now = Date.now()) => EVENTS.find(e => now >= Date.parse(e.start) && now < Date.parse(e.end)) || null;
/** The next event to come, or null. */
export const nextEvent = (now = Date.now()) => EVENTS.filter(e => Date.parse(e.start) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0] || null;
// in an event pack: 3 cards, rare at least; épique 1 in 4, légendaire 1 in 20
export const EVENT_ODDS = [['legendaire', 5], ['epique', 25], ['rare', 70]];
