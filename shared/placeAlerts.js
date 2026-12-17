// "Stayed 5 minutes at a place" alerts sent to the partner. {n} = who is there, {p} = the place.
// Tone depends on who receives it: 'f' (playful, girly), 'm' (cheekier), '' (neutral).

export const KINDS = {
  bar: { amenity: ['bar', 'pub', 'nightclub', 'biergarten'], label: 'bar' },
  restaurant: { amenity: ['restaurant', 'fast_food'], label: 'resto' },
  cafe: { amenity: ['cafe', 'ice_cream'], label: 'café' },
  shopping: { shop: ['clothes', 'shoes', 'boutique', 'fashion', 'jewelry', 'cosmetics', 'perfumery'], label: 'boutique' },
  cinema: { amenity: ['cinema'], label: 'cinéma' },
};

const LINES = {
  bar: {
    f: [
      ['Oh là là ! 🍸', '{n} est au {p} depuis 5 min… Tu le rejoins ou tu lui lances une mission ? 💅'],
      ['OMG ! 😱', '{n} sirote un verre au {p}. Il a pensé à t\'inviter au moins ? 💕'],
      ['Oh my god ! 👀', '{n} s\'est posé au {p}. Mission express pour lui, vite ! ✨'],
      ['Ouh ouh ! 💃', 'Ton chéri est au {p}… et si tu débarquais en surprise ? 😘'],
    ],
    m: [
      ['Alerte rouge 🚨', '{n} est au {p} depuis 5 min. Tu fais quoi, champion ?'],
      ['Oh oh ! 👀', '{n} trinque au {p}… Et toi t\'es où ? Fonce ! 🏃‍♂️'],
      ['Breaking news 📰', '{n} s\'est installée au {p}. Va la rejoindre, elle t\'attend peut-être 😏'],
      ['Boom ! 💥', '{n} est au {p}. Le premier verre est pour toi, c\'est la règle 🍻'],
    ],
    '': [
      ['Oh ! 🍸', '{n} est au {p} depuis 5 min. On le ou la rejoint ?'],
      ['Alerte apéro 🚨', '{n} s\'est posé·e au {p}. Une mission express ?'],
    ],
  },
  restaurant: {
    f: [['Miam miam ! 🍝', '{n} est au {p}… Il te ramène un dessert ? 🍰'], ['Oh my god ! 😋', '{n} mange au {p} sans toi ?! Mission à lui envoyer, vite 💅']],
    m: [['Alerte gourmande 🍕', '{n} est au {p}. Réserve la prochaine fois, champion 😉'], ['Oh oh ! 🍽️', '{n} dîne au {p}… Tu la rejoins pour le dessert ?']],
    '': [['Miam ! 🍽️', '{n} est au {p}. On l\'y rejoint ?']],
  },
  cafe: {
    f: [['Coucou ! ☕', '{n} est au {p}… Un latte pour toi en mission ? 💕'], ['Oh là là ! 🥐', '{n} fait une pause au {p}. Il te ramène une douceur ?']],
    m: [['Pause café ☕', '{n} est au {p}. Elle a peut-être envie de compagnie 😏'], ['Oh oh ! ☕', '{n} se pose au {p}. Mission croissant ?']],
    '': [['Pause café ☕', '{n} est au {p}. Une mission gourmande ?']],
  },
  shopping: {
    f: [['OMG ! 🛍️', '{n} fait du shopping au {p}… Pour toi j\'espère ! 💅'], ['Oh my god ! 👠', '{n} est au {p}. Envoie-lui ta wishlist, vite !']],
    m: [['Alerte carte bancaire 💳', '{n} est au {p} depuis 5 min. Courage champion 😅'], ['Oh oh ! 🛍️', '{n} fait les boutiques au {p}… Mission sac à porter ? 💪']],
    '': [['Shopping ! 🛍️', '{n} est au {p}. Une petite mission ?']],
  },
  cinema: {
    f: [['Oh là là ! 🍿', '{n} est au {p}… Il t\'a gardé une place ? 💕']],
    m: [['Séance ! 🍿', '{n} est au {p}. Pop-corn sucré ou salé, à toi de jouer 😉']],
    '': [['Ciné ! 🍿', '{n} est au {p}. On l\'y rejoint ?']],
  },
};

/** Kind of place from OpenStreetMap tags (null if not one we alert about). */
export function kindOf(tags = {}) {
  for (const [k, d] of Object.entries(KINDS)) {
    if (d.amenity?.includes(tags.amenity) || d.shop?.includes(tags.shop)) return k;
  }
  return null;
}

/** The notification for the partner (tone picked from the reader's gender, line varies with `seed`). */
// "au Néon", not "au Le Néon": French contracts the article of the place's own name
export function au(place) {
  const m = /^(les\s+|le\s+|la\s+|l['’]\s*)(.+)$/i.exec(String(place).trim());
  if (!m) return `au ${place}`;
  const art = m[1].trim().toLowerCase();
  return art === 'le' ? `au ${m[2]}` : art === 'les' ? `aux ${m[2]}` : `à ${place}`;
}

export function alertFor(kind, readerGender, who, place, seed = 0) {
  const set = LINES[kind] || LINES.bar;
  const list = set[readerGender] || set[''];
  const [title, body] = list[Math.abs(seed) % list.length];
  return { title, body: body.replaceAll('{n}', who).replaceAll('au {p}', au(place)).replaceAll('{p}', place) };
}
