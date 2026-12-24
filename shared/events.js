// The big days of the year, all over the world: the app and the map take their colours by themselves.
// Fixed dates are computed, moving ones (Easter) too; lunar ones (Ramadan, Eid, Diwali, Holi, Lunar New Year)
// come from the published calendars (they can be off by a day from one country to another).
// Pure functions, shared by the client and the tests.

const D = (y, m, d) => new Date(y, m - 1, d);
const day = 86400e3;
const strip = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Western Easter Sunday (the "anonymous Gregorian" computation). */
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return D(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
}
// nth weekday (0 = Sunday) of a month; n = -1 for the last one
function nthDay(y, m, wd, n) {
  if (n > 0) { const f = D(y, m, 1); return D(y, m, 1 + ((wd - f.getDay() + 7) % 7) + 7 * (n - 1)); }
  const l = D(y, m + 1, 0); return D(y, m, l.getDate() - ((l.getDay() - wd + 7) % 7));
}
// French Mother's Day: last Sunday of May, a week later when that's Pentecost
function fetesMeres(y) { const s = nthDay(y, 5, 0, -1); const pent = new Date(easter(y).getTime() + 49 * day); return strip(s).getTime() === strip(pent).getTime() ? new Date(s.getTime() + 7 * day) : s; }

// lunar calendars: [start of Ramadan, Eid al-Fitr, Eid al-Adha, Lunar New Year, Holi, Diwali]
const LUNAR = {
  2026: ['02-18', '03-20', '05-27', '02-17', '03-04', '11-08'],
  2027: ['02-08', '03-09', '05-16', '02-06', '03-22', '10-29'],
  2028: ['01-28', '02-26', '05-05', '01-26', '03-11', '10-17'],
  2029: ['01-16', '02-14', '04-24', '02-13', '03-01', '11-05'],
  2030: ['01-06', '02-05', '04-13', '02-03', '03-20', '10-26'],
};
const lunar = (y, i) => { const v = LUNAR[y]?.[i]; if (!v) return null; const [m, d] = v.split('-').map(Number); return D(y, m, d); };

/**
 * Every theme: its name, colours (gradient + map tint), what falls on the screen, and a short line.
 * `fx`: snow | confetti | hearts | emoji (then `emoji` lists what falls), `tint`: the colour laid over the map.
 */
export const EVENTS = {
  nouvelan: { name: 'Nouvel An', icon: '🥂', fx: 'confetti', grad: ['#ffd36e', '#f0a830', '#a970ff'], tint: null },
  lunaire: { name: 'Nouvel An lunaire', icon: '🧧', fx: 'emoji', emoji: ['🏮', '🧧', '✨'], grad: ['#ff3b30', '#d7261e', '#ffc94a'], tint: '#e0262b' },
  valentin: { name: 'Saint-Valentin', icon: '💘', fx: 'hearts', grad: ['#ff5c9f', '#ff2d55', '#c0306b'], tint: '#ff2d6f' },
  ramadan: { name: 'Ramadan', icon: '🌙', fx: 'emoji', emoji: ['🌙', '✨', '⭐'], grad: ['#1f8f6a', '#16624f', '#e6c46a'], tint: '#1b6f5a', calm: true },
  aid: { name: 'Aïd el-Fitr', icon: '🌙', fx: 'emoji', emoji: ['🌙', '⭐', '✨', '🏮'], grad: ['#22b07d', '#1a7a5c', '#f2d27a'], tint: '#21946b' },
  aidadha: { name: 'Aïd el-Kébir', icon: '🌙', fx: 'emoji', emoji: ['🌙', '⭐', '✨'], grad: ['#22b07d', '#1a7a5c', '#f2d27a'], tint: '#21946b' },
  femmes: { name: 'Journée des droits des femmes', icon: '💜', fx: 'emoji', emoji: ['💜', '✨'], grad: ['#b05cff', '#7a2fd6', '#ff7ac8'], tint: '#8c3be0' },
  holi: { name: 'Holi', icon: '🎨', fx: 'emoji', emoji: ['🟣', '🟡', '🟢', '🔴', '🔵'], grad: ['#ff3fa4', '#ffb400', '#00c2ff'], tint: '#ff3fa4' },
  stpatrick: { name: 'Saint-Patrick', icon: '☘️', fx: 'emoji', emoji: ['☘️', '🍀'], grad: ['#2ecc71', '#169a4f', '#f1c40f'], tint: '#18a058' },
  paques: { name: 'Pâques', icon: '🍫', fx: 'emoji', emoji: ['🥚', '🍫', '🐣', '🐰'], grad: ['#ffb6d9', '#b89cff', '#ffe27a'], tint: '#c79bff' },
  terre: { name: 'Jour de la Terre', icon: '🌍', fx: 'emoji', emoji: ['🌱', '🌍', '🍃'], grad: ['#3ac47d', '#1e88e5', '#8bd450'], tint: '#2aa86b' },
  muguet: { name: '1er mai', icon: '🌿', fx: 'emoji', emoji: ['🌿', '🤍'], grad: ['#7ed492', '#3fa45b', '#f5fff6'], tint: '#58b874' },
  meres: { name: 'Fête des mères', icon: '💐', fx: 'emoji', emoji: ['💐', '🌷', '💗'], grad: ['#ff8fb8', '#ff5c9f', '#ffd1e3'], tint: '#ff7aab' },
  musique: { name: 'Fête de la musique', icon: '🎶', fx: 'emoji', emoji: ['🎵', '🎶', '🎸', '🎷'], grad: ['#ff4f9a', '#7a5cff', '#00d0ff'], tint: '#7a5cff' },
  peres: { name: 'Fête des pères', icon: '👔', fx: 'emoji', emoji: ['💙', '⭐'], grad: ['#3d8bff', '#2457d6', '#8fd3ff'], tint: '#2f6fe6' },
  quatorze: { name: '14 juillet', icon: '🎆', fx: 'emoji', emoji: ['🎆', '🎇', '✨'], grad: ['#2b5cff', '#ffffff', '#ff3b3b'], tint: '#3550c8' },
  rose: { name: 'Octobre rose', icon: '🎀', fx: 'emoji', emoji: ['🎀', '🩷'], grad: ['#ff8cc6', '#ff4fa3', '#ffc2df'], tint: '#ff5fae', calm: true },
  halloween: { name: 'Halloween', icon: '🎃', fx: 'emoji', emoji: ['🎃', '🦇', '👻'], grad: ['#ff8a00', '#d4461f', '#7b3fe4'], tint: '#ff7a00' },
  diwali: { name: 'Diwali', icon: '🪔', fx: 'emoji', emoji: ['🪔', '✨', '🎇'], grad: ['#ffb400', '#ff6a00', '#d62f8b'], tint: '#ff9500' },
  movember: { name: 'Movember', icon: '💙', fx: 'emoji', emoji: ['💙'], grad: ['#43a6ff', '#1f6fe0', '#9ad2ff'], tint: '#2f7fe8', calm: true },
  sida: { name: 'Journée mondiale de lutte contre le sida', icon: '🎗️', fx: 'emoji', emoji: ['🎗️', '❤️'], grad: ['#ff3b3b', '#c8102e', '#ff8a8a'], tint: '#d0142f' },
  noel: { name: 'Noël', icon: '🎄', fx: 'snow', grad: ['#ff4d6d', '#e0344d', '#ffb347'], tint: null }, // the map keeps its own colours: only the snow
};

/**
 * The theme of a day, or null. One day can be several things: the most specific wins
 * (a feast day beats a whole month, e.g. Halloween over Octobre rose, Diwali over Movember).
 */
export function eventOf(d0 = new Date()) {
  const d = strip(d0), y = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate(), t = d.getTime();
  const within = (from, days) => from && t >= strip(from).getTime() && t < strip(from).getTime() + days * day;
  // fixed days and short windows first
  if ((m === 12 && dd >= 27) || (m === 1 && dd <= 2)) return 'nouvelan';
  if (m === 12 && dd === 1) return 'sida';
  if (m === 12 && dd <= 26) return 'noel';
  const back = (x, n) => x && new Date(x.getTime() - n * day);
  if (within(back(lunar(y, 3), 1), 4)) return 'lunaire'; // the eve, the day and two days after
  if (within(lunar(y, 1), 3)) return 'aid';
  if (within(lunar(y, 2), 3)) return 'aidadha';
  if (within(lunar(y, 4), 2)) return 'holi';
  if (within(back(lunar(y, 5), 2), 5)) return 'diwali';
  if (m === 2 && dd >= 7 && dd <= 14) return 'valentin';
  if (m === 3 && dd === 8) return 'femmes';
  if (m === 3 && dd === 17) return 'stpatrick';
  const e = easter(y);
  if (within(new Date(e.getTime() - 2 * day), 4)) return 'paques'; // Good Friday → Easter Monday
  if (m === 4 && dd === 22) return 'terre';
  if (m === 5 && dd === 1) return 'muguet';
  if (within(fetesMeres(y), 1)) return 'meres';
  if (within(nthDay(y, 6, 0, 3), 1)) return 'peres';
  if (m === 6 && dd === 21) return 'musique';
  if (m === 7 && dd >= 13 && dd <= 14) return 'quatorze';
  if (m === 10 && dd >= 25) return 'halloween';
  // whole months, softer
  const r = lunar(y, 0);
  if (r && t >= r.getTime() && t < lunar(y, 1).getTime()) return 'ramadan';
  if (m === 10) return 'rose';
  if (m === 11) return 'movember';
  return null;
}

/** Name + icon, for Réglages and the small banner. */
export const eventLabel = k => (EVENTS[k] ? `${EVENTS[k].name} ${EVENTS[k].icon}` : '');
