/* « Mes dates »: appointments with reminders. The day and the time are those of the person who wrote them (their time zone). */
export const REPEATS = { '': 'Une seule fois', week: 'Chaque semaine', month: 'Chaque mois', year: 'Chaque année' };
// when to remind: days before at 9 am (each person's own time), or minutes before a timed appointment
export const ALERTS = [
  { k: 'w1', days: 7, label: '1 semaine avant' },
  { k: 'd2', days: 2, label: '2 jours avant' },
  { k: 'd1', days: 1, label: 'La veille' },
  { k: 'd0', days: 0, label: 'Le matin même' },
  { k: 'h2', min: 120, label: '2 h avant' },
  { k: 'h1', min: 60, label: '1 h avant' },
  { k: 'm15', min: 15, label: '15 min avant' },
];
export const DEFAULT_ALERTS = timed => (timed ? ['d1', 'h1'] : ['d1', 'd0']);
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const utc = day => new Date(`${day}T00:00:00Z`);
export const validDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+utc(s)) && key(utc(s)) === s;
export const validTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const addDays = (day, n) => key(new Date(+utc(day) + n * 864e5));
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
/** the first day of this date on or after `from`; null when it is over */
export function nextDay({ day, repeat }, from) {
  if (day >= from) return day;
  if (repeat === 'week') return addDays(day, Math.ceil(daysBetween(day, from) / 7) * 7);
  if (repeat !== 'month' && repeat !== 'year') return null;
  const [y, m, d] = day.split('-').map(Number), [fy, fm] = from.split('-').map(Number);
  for (let i = 0; i < 3; i++) {
    const t = repeat === 'year' ? [fy + i, m] : [fy + Math.floor((fm - 1 + i) / 12), ((fm - 1 + i) % 12) + 1];
    const last = new Date(Date.UTC(t[0], t[1], 0)).getUTCDate(); // the 31st in a short month: its last day
    const x = `${t[0]}-${pad(t[1])}-${pad(Math.min(d, last))}`;
    if (x >= from && t[0] >= y) return x;
  }
  return null;
}
const wall = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
};
const zone = tz => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz || 'Europe/Nicosia'; } catch { return 'Europe/Nicosia'; } };
export const wallIn = (ms, tz) => wall(+ms, zone(tz));
/** a wall clock in a time zone → the instant (ms) */
export function instant(day, time, tz) {
  const want = Date.parse(`${day}T${time}:00Z`), z = zone(tz);
  let t = want;
  for (let i = 0; i < 2; i++) { const w = wall(t, z); t += want - Date.parse(`${w.day}T${w.time}:00Z`); }
  return t;
}
/** The reminders due now for a person: one entry per coming occurrence (a weekly date « 1 semaine avant » is due on the day
 *  of the one before). `since`: when they got the date (what was due before is never sent late). → [{ occ, keys, body }] */
export function dueAlerts(ev, tz, now, since = 0) {
  const out = [];
  // from yesterday in the owner's zone, so a person further west still has their « jour même »
  const own = wallIn(now, ev.tz).day, last = addDays(own, 9);
  for (let occ = nextDay(ev, addDays(own, -1)); occ && occ <= last; occ = nextDay(ev, addDays(occ, 1))) {
    const at = ev.time ? instant(occ, ev.time, ev.tz) : null;
    const day = at != null ? wallIn(at, tz).day : occ;           // the day it is for this person
    const end = at ?? instant(addDays(day, 1), '00:00', tz) - 1; // all day: until midnight
    const due = now >= end ? [] : ALERTS.filter(a => ev.alerts.includes(a.k) && (a.days != null || at != null))
      .map(a => ({ k: a.k, t: a.days != null ? instant(addDays(day, -a.days), '09:00', tz) : at - a.min * 6e4 }))
      .filter(a => a.t <= now && a.t >= since && a.t < end);
    if (due.length) out.push({ occ, keys: due.map(a => a.k), body: whenText(day, at, tz, now) });
  }
  return out;
}
/** « Demain à 14:30 », « Aujourd'hui, dans 1 h (14:30) » */
export function whenText(day, at, tz, now) {
  const n = daysBetween(wallIn(now, tz).day, day), time = at != null ? wallIn(at, tz).time : '';
  if (at != null && at - now <= 125 * 6e4) { const m = Math.max(1, Math.round((at - now) / 6e4)); return m > 55 ? `Dans ${Math.round(m / 60)} h, à ${time}` : `Dans ${m} min, à ${time}`; }
  if (n <= 0) return time ? `Aujourd'hui à ${time}` : 'C\'est aujourd\'hui';
  if (n === 1) return time ? `Demain à ${time}` : 'C\'est demain';
  const [, m, d] = day.split('-');
  return time ? `Dans ${n} jours, le ${d}/${m} à ${time}` : `Dans ${n} jours, le ${d}/${m}`;
}
