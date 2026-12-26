/* L'heure dorée: once a week, one hour (a different day and time each week, the same for everybody) when
   legendary cards come twice as often in every booster. */
export const GOLDEN_MIN = 60;
const WEEK = 7 * 864e5;
const EPOCH = Date.UTC(2026, 11, 21); // a Monday
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
/** The golden hour of week number w: { week, start, end } (ms). Between 16 and 20 h UTC (evenings in Europe). */
export function goldenWeek(w) {
  const h = hash(`loove-gold-${w}`);
  const start = EPOCH + w * WEEK + (h % 7) * 864e5 + (16 + ((h >>> 4) % 5)) * 3600e3 + ((h >>> 9) % 2) * 30 * 60e3;
  return { week: w, start, end: start + GOLDEN_MIN * 60e3 };
}
/** The golden hour going on now, else the next one. */
export function goldenAt(t = Date.now()) {
  const w = Math.floor((t - EPOCH) / WEEK);
  for (const g of [goldenWeek(w - 1), goldenWeek(w), goldenWeek(w + 1)]) if (t < g.end) return { ...g, live: t >= g.start };
  return { ...goldenWeek(w + 2), live: false };
}
// the booster odds during the golden hour: legendaries twice as often (taken from the commons)
export const GOLDEN_ODDS = [['commune', 58], ['rare', 28], ['epique', 10], ['legendaire', 4]];
