/* One text for a mission → its title (60 characters at most), the rest as its message, and the icon that suits it. */
export function splitMission(raw) {
  const text = String(raw || '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  const nl = text.indexOf('\n'), first = nl < 0 ? text : text.slice(0, nl), rest = nl < 0 ? '' : text.slice(nl + 1);
  if (first.length <= 60) return { title: first, description: rest.slice(0, 280) };
  const cut = first.lastIndexOf(' ', 58), at = cut > 20 ? cut : 58;
  return { title: `${first.slice(0, at)}…`, description: text.slice(0, 280) }; // cut: the message says it whole
}
const WORDS = [
  ['pressing', /pressing|teinturier|blanchisserie/], ['cafe', /\bcafes?\b|cappuccino|latte|americano|coffee|\bthe glace/],
  ['romance', /fleur|\broses?\b|bouquet/], ['maison', /\bcles?\b|poubelle|menage|vaisselle|bricol/],
  ['surprise', /cadeau|surprise/], ['sport', /\bsport|footing|salle de sport/], ['sortie', /\bresto|restaurant|cinema|\bverre\b/],
];
export function missionCategory(raw) {
  const t = String(raw || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return WORDS.find(([, re]) => re.test(t))?.[0] || 'courses';
}
