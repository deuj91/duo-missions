/* What to ask the image AI for each card (in English: the model understands it better). Two looks, chosen by saga:
   « cute » (round creatures, huge glossy eyes, soft pastel light) and « epic » (detailed fantasy painting).
   Every card gets its own subject, light, place and seed, so no two look alike. */
import { sagaCard } from './sagas.js';
import { EN } from './i18n-en.js';
import { ALL_PIECES } from './collection.js';
import { eventCard, eventOf, TEASER } from './cardEvents.js';
import { placeOf } from './travel.js';
import { speciesOf } from './pets.js';

const CUTE = 'adorable chibi fantasy creature, huge glossy expressive eyes with sparkling reflections, soft fluffy texture, iridescent scales, pastel colors, magical sparkles and glitter, soft cinematic lighting, highly detailed 3d render, pixar style, depth of field, collectible card art';
const EPIC = 'epic fantasy digital painting, intricate details, highly detailed iridescent scales, glowing eyes, dramatic cinematic lighting, rich saturated colors, volumetric light, magical atmosphere, artstation trending, collectible card art';
const NO = 'no text, no letters, no watermark, no border, no frame';

const STYLE = { vaisseaux: EPIC, glitch: CUTE, bio: EPIC, cosmos: EPIC, neon: EPIC, mecas: CUTE, runes: EPIC, cristaux: EPIC, holo: CUTE, synth: EPIC };
const TINT = { vaisseaux: 'purple and ember orange', glitch: 'emerald green and gold', bio: 'deep blue and cyan bioluminescence', cosmos: 'violet nebula and starlight', neon: 'neon pink and cyan', mecas: 'warm copper and sky blue', runes: 'mystic violet and silver', cristaux: 'turquoise and diamond white', holo: 'aurora green and soft pink', synth: 'golden sun and fiery red' };

const TIME = { aube: 'at dawn, soft pink sunrise', jour: 'in bright daylight, blue sky', couchant: 'at golden sunset', crepuscule: 'at violet twilight', nuit: 'at night under a big glowing moon and stars', orage: 'in a stormy sky with lightning', aurore: 'under shimmering northern lights', espace: 'in deep space among galaxies and nebulae', abysse: 'deep underwater with light rays from above', neon: 'in a rainy neon-lit night', grotte: 'in a dark cave lit by warm glowing light', brume: 'in soft magical mist', feu: 'surrounded by fire and embers', givre: 'in a frozen icy landscape', or: 'bathed in golden magical light' };
const LAND = { montagnes: 'majestic mountains', collines: 'rolling hills', plaine: 'a vast plain', foret: 'an enchanted forest', mer: 'the ocean', lac: 'a mirror lake', ville: 'a city', toits: 'city rooftops', desert: 'golden desert dunes', grotte: 'a crystal cave', nuages: 'above the clouds', falaise: 'high cliffs', cristaux: 'glowing crystal formations', ruines: 'ancient ruins', temple: 'an ancient temple', glace: 'glaciers', recif: 'a coral reef', alien: 'an alien planet', station: 'a spaceship interior', espace: 'outer space' };
const PART = { braises: 'floating embers', neige: 'falling snow', lucioles: 'glowing fireflies', pluie: 'rain', bulles: 'bubbles', etoiles: 'twinkling stars', petales: 'drifting petals', etincelles: 'magical sparkles', cendres: 'drifting ashes', poussiere: 'golden dust in the light', brume: 'mist' };

// the subjects, by family (and variant when it matters)
const SUBJ = {
  dragon: { egg: 'a glowing jeweled dragon egg cracking with light in a nest', baby: 'an adorable baby dragon with huge shiny eyes and tiny wings', perch: 'a majestic dragon perched on a rock, wings folded', head: 'a close-up portrait of a dragon head with glowing eyes and detailed scales', breath: 'a dragon breathing a stream of fire', dark: 'a menacing black dragon with purple glowing eyes', king: 'a regal dragon wearing a golden crown', duel: 'two dragons fighting in the sky, one golden and one black', flock: 'a flock of dragons flying together', fly: 'a magnificent dragon flying with wide spread wings' },
  figure: { cape: 'a young shepherdess in a flowing cape seen from behind', hood: 'a hooded mage with a glowing staff', priestess: 'a wise old priestess in flowing white and gold robes holding a glowing amulet, kind ancient face', knight: 'a knight in grey armor with a sword', diver: 'a deep sea diver with a glowing helmet', astronaut: 'an astronaut in a white spacesuit', detective: 'a detective in a long coat and hat', android: 'a beautiful female android with glowing eyes', girl: 'a young girl inventor with goggles', child: 'a little girl in a warm fur parka', elder: 'a wise old grandmother', old: 'an old inventor with a lantern', miner: 'a young miner with a helmet lamp', witch: 'a witch with a pointed hat casting green magic', prince: 'a young desert prince with a golden crown', princess: 'a desert princess in a flowing dress', vizier: 'an evil vizier holding a moon staff', boss: 'a powerful corporate boss in a suit', singer: 'a singer with glowing light hair on stage', run: 'a character running on rooftops', fall: 'a character falling into a glowing well', climb: 'a girl climbing an icy mountain', army: 'an army of knights', crowd: 'a crowd of people', kids: 'children looking at the stars', council: 'a council of mages', royals: 'a royal couple being crowned' },
  tree: { giant: 'a gigantic glowing world tree', dead: 'a lone burnt tree', house: 'a cozy treehouse with a lantern', willow: 'a weeping willow', autumn: 'an autumn tree with red leaves', clocks: 'a tree with clocks hanging from its branches', inside: 'the glowing interior of a giant tree trunk' },
  fairy: { wisp: 'a tiny glowing firefly fairy', flower: 'a tiny fairy drinking dew from a moon flower', queen: 'a fairy queen on a throne of petals', trio: 'three glowing lights dancing: dawn, water and fire', swarm: 'thousands of glowing fireflies' },
  owl: 'a wise old owl with huge glowing eyes', stag: 'a spirit stag with antlers made of stars', fox: 'a white fox in the mist', boar: 'a stone boar spirit covered in moss', mushroom: 'a ring of glowing mushrooms', flower: 'magical glowing flowers', thorns: 'dark creeping thorns', spirit: 'a spirit made of thorns and sadness', salamander: 'a cute fire salamander', giant: 'a sleeping moss-covered giant', hill: 'a hill at sunrise', volcano: 'a sleeping volcano covered in flowers', lake: 'a magical glowing lake', river: 'a singing river', path: 'a path of glowing blue moss stones', bridge: 'a bridge of giant roots', lantern: 'floating paper lanterns', seed: 'a glowing golden seed beating like a heart',
  mermaid: { portrait: 'a beautiful mermaid with silver hair, portrait', swim: 'a mermaid with silver hair swimming' }, serpent: { eye: 'the giant glowing eye of a sea leviathan', rise: 'a colossal sea serpent rising', sleep: 'a gigantic sea serpent sleeping on the sea floor' },
  jelly: 'glowing jellyfish lanterns', ray: 'a giant manta ray', whale: 'a white whale', turtle: 'an ancient sea turtle', seahorse: 'a herd of seahorses', kelp: 'a towering kelp forest', coral: 'a colorful coral garden', shell: 'a glowing magical seashell with a pearl', palace: 'a sunken palace with alabaster towers', statue: 'an ancient statue', rift: 'a deep ocean rift', lighthouse: 'an old lighthouse', ship: { ghost: 'a ghost ship in the mist', wreck: 'a shipwreck on the sea floor', big: 'a sleek exploration starship', warp: 'a starship jumping to warp speed' },
  castle: { village: 'a small cozy village', cliff: 'a city carved into cliffs', burning: 'a castle burning under the moon' }, ruins: 'ancient ruins', sword: { stone: 'a legendary sword in a stone', raised: 'a girl raising a glowing legendary sword' }, hoard: 'a dragon treasure hoard of gold coins and a crown', mountain: 'a majestic snowy peak', cliff: 'royal tombs carved in a cliff', wall: 'a wall of glowing hieroglyphs',
  planet: 'a beautiful planet', station: 'a space station', blackhole: 'a black hole with a glowing accretion disk', comet: 'a blue comet', nebula: 'a pink nebula', galaxy: 'the glowing core of a galaxy', asteroid: 'an asteroid field', sun: 'a blazing sun', star: 'a tiny star held in hands', alien: { trees: 'alien glowing blue trees', light: 'beings made of pure light', creature: 'a cute alien creature with huge eyes' }, geyser: 'ice geysers erupting',
  city: 'a futuristic skyline', sign: 'a glowing neon sign', car: 'a flying car', drone: 'black surveillance drones', train: 'a night train', market: 'a night market', room: 'a detective office with rain on the window', tower: 'a tall tower', tunnel: 'an underground tunnel', plant: 'an old power plant', crystal: 'a cluster of glowing crystals',
  robot: 'a cute small robot with big glowing eyes', mech: 'a giant mecha robot', ai: 'a glowing artificial intelligence core', heart: 'a glowing mechanical heart', workshop: 'an inventor workshop full of gears', factory: 'a robot factory', scrap: 'mountains of scrap metal', vehicle: 'a vintage sidecar motorbike', glider: 'a paraglider',
  circle: 'a glowing magic circle with runes', book: 'an ancient magic grimoire', portal: 'a glowing magic portal', rune: 'a floating glowing rune', hourglass: 'a giant hourglass', island: 'floating islands in the sky', shadow: 'a shadowy creature', duel: 'a magic duel between two mages', cage: 'a moonlight cage holding a baby phoenix', cat: 'a black cat with glowing eyes',
  golem: 'a giant crystal golem', gem: 'a glowing diamond heart', cave: 'a cave', stalactite: 'giant stalactites', lava: 'a river of lava', well: 'a bottomless well', mole: 'cute little mole miners', totem: 'a carved totem pole', sky: 'the night sky', blizzard: 'a blizzard', forest: 'a snowy boreal forest',
  phoenix: 'a magnificent phoenix of fire', pyramid: 'golden pyramids', sphinx: 'a stone sphinx', scarab: 'a golden scarab amulet', obelisk: 'a black obelisk', dune: 'golden dunes', oasis: 'a desert oasis with palm trees', caravan: 'a camel caravan', storm: 'a sandstorm',
};
const ANIMAL = { wolf: 'a spirit wolf made of stars and aurora light', bear: 'a spirit bear made of stars', eagle: 'a spirit eagle made of stars', fox: 'a spirit fox made of stars', owl: 'a spirit owl made of ice and stars', whale: 'a spirit whale swimming in the starry sky', deer: 'a spirit deer made of stars', fish: 'spirit salmon made of stars under the ice', circle: 'seven spirit animals made of stars in a circle', thorn: 'a spirit made of thorns' };
const PHOENIX = { ash: 'a pile of glowing ashes with a spark', chick: 'an adorable baby phoenix chick with fiery feathers and big eyes', fly: 'a magnificent phoenix of fire flying', perch: 'a phoenix perched on top of a pyramid', rebirth: 'a huge phoenix reborn from flames' };
const subjectOf = (fam, v) => {
  if (fam === 'spirit') return ANIMAL[v] || ANIMAL.wolf;
  if (fam === 'phoenix') return PHOENIX[v] || PHOENIX.fly;
  const s = SUBJ[fam];
  if (!s) return `a ${fam}`;
  return typeof s === 'string' ? s : s[v] || Object.values(s)[0];
};
// more imagination: each card also gets its own camera and one wondrous detail (picked from the card's id, so it never changes)
const CAMERA = ['dramatic low angle hero shot', 'sweeping wide cinematic panorama', 'intimate close-up with shallow depth of field', 'seen from above, bird eye view', 'silhouette against a huge glowing light', 'framed by foreground leaves and glowing particles', 'dynamic diagonal composition full of motion', 'symmetrical, iconic and majestic composition', 'reflection in still water below', 'tilt-shift miniature world feeling'];
const WONDER = ['floating islands drifting in the background', 'giant glowing moons in the sky', 'ribbons of magical light swirling around', 'tiny luminous creatures watching from afar', 'ancient glowing runes hovering in the air', 'a waterfall falling upward into the sky', 'petals turning into butterflies', 'stars reflected like jewels on every surface', 'a rainbow of liquid light', 'crystal shards orbiting slowly', 'lanterns rising into the night', 'a hidden smaller creature peeking playfully', 'clouds shaped like spirals of gold', 'glowing footprints on the ground'];
const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

/** The prompt and seed of a card's illustration (null if the card isn't known). */
export function artPrompt(id) {
  const c = sagaCard(id);
  if (c) {
    const [fam, v] = c.subject.split('.');
    const [time, land, part] = c.scene.split(' ');
    // the rarer the card, the more breathtaking the painting: you can tell a legendary from across the room
    const rare = {
      legendaire: ', LEGENDARY: divine radiant aura, ornate golden filigree light, cosmic sparkles and holy light rays, awe-inspiring grand scale, breathtaking ultra detailed masterpiece',
      epique: ', EPIC: swirling arcane energy, iridescent holographic highlights, ornate details, grand dramatic scale, masterpiece',
      rare: ', glowing magical aura, rich fine details',
    }[c.r] || '';
    const prompt = [subjectOf(fam, v), LAND[land] && land !== 'espace' ? `in ${LAND[land]}` : '', TIME[time] || '', PART[part] ? `with ${PART[part]}` : '',
      c.saga.id === 'vaisseaux' ? '' : `${CAMERA[hash(id + 'c') % CAMERA.length]}, ${WONDER[hash(id + 'w') % WONDER.length]}`,
      `color palette of ${TINT[c.saga.id]}`, STYLE[c.saga.id] + rare, NO].filter(Boolean).join(', ');
    return { prompt, seed: hash(id) % 1000000 };
  }
  // a 48-hour event card: its own scene, in the event's colours, painted as a precious limited edition
  const EV_TINT = { givre: 'icy blue, silver and aurora green', lanternes: 'warm amber, gold and deep night blue', coeurs: 'rose pink, ruby and gold', eclipse: 'deep purple, black and fiery violet' };
  const ev = eventCard(id);
  if (ev) {
    const rare = { legendaire: ', LEGENDARY: divine radiant aura, ornate golden filigree light, cosmic sparkles, breathtaking ultra detailed masterpiece', epique: ', EPIC: swirling arcane energy, iridescent holographic highlights, masterpiece', rare: ', glowing magical aura, rich fine details' }[ev.r] || '';
    const cute = /adorable|chibi/.test(ev.art);
    const prompt = [ev.art, `${CAMERA[hash(id + 'c') % CAMERA.length]}`, `limited edition event card, color palette of ${EV_TINT[ev.event] || eventOf(ev.event)?.tint || (ev.event === TEASER.id ? 'antique gold, brass and twilight blue' : 'gold and white')}`, (cute ? CUTE : EPIC) + rare, NO].join(', ');
    return { prompt, seed: hash(id) % 1000000 };
  }
  // a companion, at each of its ages (p-<species>-<stage>): the same creature as in the 3D room, painted like the cards
  const pm = /^p-([a-z]+)-([1-4])$/.exec(id);
  if (pm && speciesOf(pm[1])) {
    const EN = { braise: 'a dragon with orange scales, cream belly, little ivory horns and red bat wings', givre: 'an ice dragon with pale blue scales, crystal horns and translucent blue wings', phenix: 'a golden phoenix bird with a flame crest, fiery red wing tips and glowing tail feathers', kitsune: 'a white spirit fox with three fluffy tails tipped with glowing cyan light and a glowing mark on its forehead', axolotl: 'a pink axolotl with frilly magenta gills and a glossy skin', meca: 'a copper robot with a round body, a glowing antenna and a face screen with cyan smiling eyes', licorne: 'a white unicorn with a golden spiral horn and a pastel rainbow mane', hibou: 'a violet owl with golden eyes, ear tufts and a glowing rune on its forehead', golem: 'a crystal golem made of turquoise crystals with a glowing heart inside', chatneon: 'a dark purple cat with glowing neon pink stripes and cyan eyes' }[pm[1]];
    const AGE = { 1: 'a tiny newborn baby', 2: 'a young', 3: 'a proud grown-up', 4: 'a legendary ancient divine' }[pm[2]];
    const extra = { 1: 'just hatched next to its broken shell', 2: 'playful and curious', 3: 'confident, wings and horns fully grown', 4: 'with a golden halo, glowing runes orbiting around it, divine aura' }[pm[2]];
    const sp = speciesOf(pm[1]);
    return { prompt: `${AGE} ${EN.replace(/^an? /, '')}, ${extra}, adorable chibi fantasy creature, huge glossy expressive eyes with sparkling reflections, centered full body portrait, color palette of ${sp.look.body} and ${sp.look.accent}, pastel colors, magical sparkles and glitter, soft cinematic lighting, highly detailed 3d render, depth of field, collectible card art, ${NO}`, seed: hash(id) % 1000000 };
  }
  // a « Voyages » card: the real place, painted like a dreamy travel poster
  const pl = placeOf(id);
  if (pl) {
    const rare = { legendaire: ', LEGENDARY: divine golden light rays, breathtaking ultra detailed masterpiece', epique: ', EPIC: iridescent highlights, grand dramatic scale, masterpiece', rare: ', glowing magical light, rich fine details' }[pl.r] || ', rich fine details';
    return { prompt: [pl.art, `${CAMERA[hash(id + 'c') % CAMERA.length]}`, 'travel collectible card, vibrant dreamy digital painting, painterly travel poster style, warm cinematic light, rich saturated colors' + rare, NO].join(', '), seed: hash(id) % 1000000 };
  }
  const p = ALL_PIECES.find(x => x.id === id);
  if (!p) return null;
  const name = EN[p.name] || p.name;
  return { prompt: `${name}, a cute magical collectible object, ${CUTE}, ${NO}`, seed: hash(id) % 1000000 };
}
