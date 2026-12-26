/* « Voyages »: real places that give their card to whoever goes there (the phone's position, within the place's radius).
   Near home (Cyprus, France) the cards are common or rare; the world's great wonders are epic or legendary.
   « art » is what the image AI paints (in English): the place itself, as a dreamy travel painting. */
const P = (id, name, city, country, lat, lng, radius, r, icon, text, art) => ({ id: `v-${id}`, name, city, country, lat, lng, radius, r, icon, text, art });

export const PLACES = [
  // Chypre
  P('aphrodite', 'Le Rocher d\'Aphrodite', 'Paphos', 'Chypre', 34.6640, 32.6270, 700, 'rare', '🌊', 'On dit qu\'Aphrodite est née de l\'écume, ici même.', 'Aphrodite\'s Rock sea stack on the Cyprus coast at sunset, foamy turquoise waves'),
  P('greco', 'Le Cap Greco', 'Ayia Napa', 'Chypre', 34.9620, 34.0790, 1200, 'rare', '🪨', 'Des grottes marines et une eau d\'un bleu impossible.', 'Cape Greco sea caves and natural rock bridge with crystal turquoise water, Cyprus'),
  P('tombeaux', 'Les Tombeaux des Rois', 'Paphos', 'Chypre', 34.7760, 32.4060, 500, 'rare', '🏛️', 'Des tombes taillées dans la roche, face à la mer.', 'ancient Tombs of the Kings carved in rock with doric columns near the sea, Paphos, golden light'),
  P('kykkos', 'Le Monastère de Kykkos', 'Troodos', 'Chypre', 34.9830, 32.7410, 600, 'rare', '⛪', 'Perché dans les pins des montagnes de Troodos.', 'Kykkos monastery among pine forests in the Troodos mountains, golden mosaics glowing'),
  P('nicosie', 'Les Remparts de Nicosie', 'Nicosie', 'Chypre', 35.1720, 33.3640, 900, 'commune', '🏰', 'Une étoile de pierre vénitienne autour de la vieille ville.', 'Venetian star-shaped walls of Nicosia old town seen from above at dusk, warm lights'),
  P('limassol', 'La Marina de Limassol', 'Limassol', 'Chypre', 34.6710, 33.0430, 700, 'commune', '⛵', 'Des voiliers, des terrasses et la mer en face.', 'Limassol marina with sailboats and waterfront terraces at golden hour'),
  P('larnaca', 'Le Lac Salé de Larnaca', 'Larnaca', 'Chypre', 34.9050, 33.6190, 1500, 'rare', '🦩', 'L\'hiver, des milliers de flamants roses s\'y posent.', 'Larnaca salt lake with hundreds of pink flamingos and a mosque by the water at sunset'),
  P('kourion', 'Le Théâtre de Kourion', 'Limassol', 'Chypre', 34.6640, 32.8880, 600, 'rare', '🎭', 'Un théâtre antique suspendu au-dessus de la mer.', 'ancient Greco-Roman theatre of Kourion on a cliff above the blue sea, Cyprus'),
  // France
  P('eiffel', 'La Tour Eiffel', 'Paris', 'France', 48.8584, 2.2945, 500, 'epique', '🗼', 'La dame de fer s\'illumine à chaque heure pile.', 'the Eiffel Tower sparkling at night above Paris, dreamy lights'),
  P('louvre', 'Le Louvre', 'Paris', 'France', 48.8606, 2.3376, 500, 'rare', '🖼️', 'Une pyramide de verre au cœur d\'un palais.', 'the Louvre glass pyramid glowing at blue hour, palace around it'),
  P('sacrecoeur', 'Le Sacré-Cœur', 'Paris', 'France', 48.8867, 2.3431, 400, 'rare', '⛪', 'Tout Paris à tes pieds, en haut de Montmartre.', 'Sacre-Coeur basilica on Montmartre hill at sunrise, Paris rooftops below'),
  P('arc', 'L\'Arc de Triomphe', 'Paris', 'France', 48.8738, 2.2950, 400, 'commune', '🏛️', 'Douze avenues partent en étoile depuis son sommet.', 'the Arc de Triomphe at sunset with the Champs-Elysees glowing'),
  P('notredame', 'Notre-Dame de Paris', 'Paris', 'France', 48.8530, 2.3499, 400, 'rare', '🔔', 'Ses cloches sonnent à nouveau sur la Seine.', 'Notre-Dame de Paris cathedral by the Seine at dawn, gothic towers'),
  P('versailles', 'Le Château de Versailles', 'Versailles', 'France', 48.8049, 2.1204, 900, 'epique', '👑', 'La galerie des Glaces, et des jardins à perte de vue.', 'the Palace of Versailles and its gardens with golden gates and fountains'),
  P('montstmichel', 'Le Mont-Saint-Michel', 'Normandie', 'France', 48.6361, -1.5115, 1200, 'legendaire', '🏰', 'Une abbaye sur un rocher, que la mer encercle deux fois par jour.', 'Mont-Saint-Michel abbey island surrounded by the sea at high tide, magical sunset'),
  P('etretat', 'Les Falaises d\'Étretat', 'Normandie', 'France', 49.7070, 0.1980, 1200, 'rare', '🌊', 'Une arche de craie blanche plongée dans la Manche.', 'the white chalk cliffs and natural arch of Etretat above the sea'),
  P('pilat', 'La Dune du Pilat', 'Arcachon', 'France', 44.5890, -1.2130, 1500, 'rare', '🏜️', 'La plus haute dune d\'Europe, entre forêt et océan.', 'the Dune du Pilat, a giant sand dune between pine forest and ocean at sunset'),
  P('carcassonne', 'La Cité de Carcassonne', 'Carcassonne', 'France', 43.2060, 2.3640, 800, 'epique', '🏰', 'Cinquante-deux tours et trois kilomètres de remparts.', 'the medieval walled city of Carcassonne with its towers at dusk'),
  P('pontdugard', 'Le Pont du Gard', 'Gard', 'France', 43.9475, 4.5350, 700, 'rare', '🌉', 'Un pont romain de deux mille ans, toujours debout.', 'the Pont du Gard Roman aqueduct over a green river in summer'),
  P('marseille', 'Notre-Dame de la Garde', 'Marseille', 'France', 43.2840, 5.3710, 500, 'commune', '⚓', 'La Bonne Mère veille sur le Vieux-Port.', 'Notre-Dame de la Garde basilica above Marseille and the old port, Mediterranean light'),
  P('nice', 'La Promenade des Anglais', 'Nice', 'France', 43.6950, 7.2650, 1200, 'commune', '🏖️', 'Sept kilomètres de mer bleue et de chaises bleues.', 'the Promenade des Anglais in Nice along the blue Mediterranean bay'),
  P('chamonix', 'Le Mont Blanc', 'Chamonix', 'France', 45.9237, 6.8694, 4000, 'epique', '🏔️', 'Le toit des Alpes, au-dessus des nuages.', 'Mont Blanc snowy summit above the clouds seen from Chamonix, alpine sunrise'),
  P('lyon', 'Fourvière', 'Lyon', 'France', 45.7623, 4.8225, 500, 'commune', '💡', 'Le 8 décembre, toute la ville s\'allume de lumignons.', 'Fourviere basilica above Lyon at night with thousands of candles in the windows'),
  P('strasbourg', 'La Cathédrale de Strasbourg', 'Strasbourg', 'France', 48.5818, 7.7509, 400, 'rare', '🎄', 'Une dentelle de grès rose, au-dessus du marché de Noël.', 'Strasbourg pink sandstone cathedral above a glowing Christmas market'),
  // Le monde
  P('colisee', 'Le Colisée', 'Rome', 'Italie', 41.8902, 12.4922, 500, 'epique', '🏟️', 'Cinquante mille spectateurs y criaient il y a deux mille ans.', 'the Colosseum in Rome at golden hour, epic and ancient'),
  P('venise', 'Le Grand Canal', 'Venise', 'Italie', 45.4380, 12.3358, 800, 'epique', '🛶', 'Une ville entière posée sur l\'eau.', 'the Grand Canal of Venice with gondolas and the Rialto bridge at sunset'),
  P('florence', 'Le Duomo', 'Florence', 'Italie', 43.7731, 11.2560, 500, 'rare', '⛪', 'Un dôme rouge que l\'on voit de toute la Toscane.', 'the Florence cathedral dome over terracotta rooftops at sunrise'),
  P('acropole', 'L\'Acropole', 'Athènes', 'Grèce', 37.9715, 23.7257, 600, 'epique', '🏛️', 'Le Parthénon, blanc comme un nuage, au-dessus d\'Athènes.', 'the Parthenon on the Acropolis above Athens at sunset'),
  P('santorin', 'Oia', 'Santorin', 'Grèce', 36.4618, 25.3753, 1000, 'legendaire', '🌅', 'Le plus beau coucher de soleil du monde, dit-on.', 'Oia village in Santorini with white houses and blue domes at a breathtaking sunset'),
  P('sagrada', 'La Sagrada Família', 'Barcelone', 'Espagne', 41.4036, 2.1744, 400, 'epique', '⛪', 'Une forêt de pierre en construction depuis 1882.', 'the Sagrada Familia basilica towers in Barcelona under a blue sky'),
  P('alhambra', 'L\'Alhambra', 'Grenade', 'Espagne', 37.1761, -3.5881, 700, 'epique', '🕌', 'Un palais de dentelle face à la Sierra Nevada.', 'the Alhambra palace in Granada at sunset with snowy Sierra Nevada behind'),
  P('bigben', 'Big Ben', 'Londres', 'Royaume-Uni', 51.5007, -0.1246, 400, 'rare', '🕰️', 'La plus célèbre horloge du monde, au bord de la Tamise.', 'Big Ben clock tower and Westminster by the Thames at dusk'),
  P('neuschwanstein', 'Neuschwanstein', 'Bavière', 'Allemagne', 47.5576, 10.7498, 900, 'legendaire', '🏰', 'Le château qui a inspiré tous les contes de fées.', 'Neuschwanstein castle on a mountain cliff above an autumn forest, fairytale'),
  P('brandebourg', 'La Porte de Brandebourg', 'Berlin', 'Allemagne', 52.5163, 13.3777, 400, 'rare', '🏛️', 'Le symbole d\'une ville réunie.', 'the Brandenburg Gate in Berlin at night with warm lights'),
  P('amsterdam', 'Les Canaux d\'Amsterdam', 'Amsterdam', 'Pays-Bas', 52.3730, 4.8850, 1200, 'rare', '🚲', 'Des maisons penchées et des vélos sur chaque pont.', 'Amsterdam canal houses and bicycles on a bridge at golden hour'),
  P('pyramides', 'Les Pyramides de Gizeh', 'Le Caire', 'Égypte', 29.9792, 31.1342, 1500, 'legendaire', '🔺', 'La dernière des sept merveilles du monde antique.', 'the Great Pyramids of Giza and the Sphinx under a golden desert sunset'),
  P('petra', 'Petra', 'Wadi Moussa', 'Jordanie', 30.3285, 35.4444, 1200, 'legendaire', '🏜️', 'Une cité rose taillée dans la falaise.', 'the Treasury of Petra carved in rose-red cliff, light at the end of the canyon'),
  P('dubai', 'Burj Khalifa', 'Dubaï', 'Émirats arabes unis', 25.1972, 55.2744, 600, 'epique', '🏙️', 'Huit cent vingt-huit mètres, la plus haute tour du monde.', 'the Burj Khalifa skyscraper piercing the clouds above Dubai at sunset'),
  P('taj', 'Le Taj Mahal', 'Agra', 'Inde', 27.1751, 78.0421, 800, 'legendaire', '🕌', 'Un palais de marbre élevé par amour.', 'the Taj Mahal reflected in its long pool at sunrise, white marble glowing'),
  P('fuji', 'Le Mont Fuji', 'Shizuoka', 'Japon', 35.3606, 138.7274, 15000, 'legendaire', '🗻', 'La montagne sacrée, coiffée de neige.', 'Mount Fuji with snow cap behind blooming cherry blossoms and a pagoda'),
  P('kyoto', 'Fushimi Inari', 'Kyoto', 'Japon', 34.9671, 135.7727, 800, 'epique', '⛩️', 'Des milliers de portes vermillon dans la montagne.', 'thousands of red torii gates of Fushimi Inari winding up the forest mountain'),
  P('liberte', 'La Statue de la Liberté', 'New York', 'États-Unis', 40.6892, -74.0445, 700, 'epique', '🗽', 'Elle accueille les bateaux depuis 1886.', 'the Statue of Liberty at sunset with the New York skyline behind'),
  P('timessquare', 'Times Square', 'New York', 'États-Unis', 40.7580, -73.9855, 400, 'rare', '🌃', 'La place qui ne dort jamais.', 'Times Square at night full of glowing lights and crowds, no readable text'),
  P('goldengate', 'Le Golden Gate', 'San Francisco', 'États-Unis', 37.8199, -122.4783, 1500, 'epique', '🌉', 'Un pont rouge qui sort du brouillard.', 'the Golden Gate Bridge emerging from the fog at sunrise'),
  P('rio', 'Le Christ Rédempteur', 'Rio de Janeiro', 'Brésil', -22.9519, -43.2105, 600, 'legendaire', '⛰️', 'Les bras ouverts au-dessus de la baie de Rio.', 'the Christ the Redeemer statue above Rio de Janeiro bay at sunset, clouds'),
  P('sydney', 'L\'Opéra de Sydney', 'Sydney', 'Australie', -33.8568, 151.2153, 600, 'epique', '🎶', 'Des voiles blanches posées sur le port.', 'the Sydney Opera House white sails by the harbour at golden hour'),
  P('machu', 'Machu Picchu', 'Cuzco', 'Pérou', -13.1631, -72.5450, 1500, 'legendaire', '🦙', 'Une cité inca cachée dans les nuages.', 'Machu Picchu Inca citadel in the misty Andes mountains, llamas, sunrise'),
];

export const PLACE_BY_ID = new Map(PLACES.map(p => [p.id, p]));
export const placeOf = id => PLACE_BY_ID.get(id) || null;
// coins for a new stamp in the travel book, by rarity
export const TRAVEL_COINS = { commune: 20, rare: 40, epique: 80, legendaire: 150 };
/** Distance in metres between two points (haversine). */
export function metres(a, b) {
  const R = 6371000, rad = x => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
