// Opening hours from Google (Places API "periods", in the place's own time) → "Ouvert · ferme à 20 h".
const WEEK = 7 * 1440;
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const hm = m => { const h = Math.floor(m / 60) % 24, mm = m % 60; return mm ? `${h} h ${String(mm).padStart(2, '0')}` : `${h} h`; };
const at = p => (p ? p.day * 1440 + (p.hour || 0) * 60 + (p.minute || 0) : null);

/** { open, label, soon } for now, or null when the hours are unknown. */
export function openState(hours, now = Date.now()) {
  const periods = hours?.periods;
  if (!Array.isArray(periods) || !periods.length) return null;
  if (periods.length === 1 && !periods[0].close && at(periods[0].open) === 0) return { open: true, label: 'Ouvert 24 h/24', soon: false };
  const local = new Date(now + (Number(hours.utcOffset) || 0) * 60_000);
  const w = local.getUTCDay() * 1440 + local.getUTCHours() * 60 + local.getUTCMinutes();
  const spans = periods.filter(p => p.open).map(p => {
    const o = at(p.open); let c = p.close ? at(p.close) : o + 1440;
    if (c <= o) c += WEEK;
    return [o, c];
  });
  for (const [o, c] of spans) {
    for (const x of [w, w + WEEK]) if (x >= o && x < c) {
      const left = c - x;
      return { open: true, label: `Ouvert · ferme à ${hm(c % WEEK)}`, soon: left <= 60 };
    }
  }
  // next opening
  let best = null;
  for (const [o] of spans) { const d = (o - w + WEEK) % WEEK; if (best === null || d < best.d) best = { d, o }; }
  if (!best) return { open: false, label: 'Fermé', soon: false };
  const day = Math.floor(best.o / 1440), today = local.getUTCDay();
  const when = best.d < 1440 && day === today ? '' : day === (today + 1) % 7 && best.d < 2880 ? 'demain ' : `${DAYS[day]} `;
  return { open: false, label: `Fermé · ouvre ${when}à ${hm(best.o % 1440)}`, soon: best.d <= 60 };
}

/** Today's line first, from Google's "lundi: 09:00–19:00" list (Monday first). */
export function weekLines(hours, now = Date.now()) {
  const list = hours?.week;
  if (!Array.isArray(list) || list.length !== 7) return [];
  const local = new Date(now + (Number(hours.utcOffset) || 0) * 60_000);
  const idx = (local.getUTCDay() + 6) % 7; // Google lists Monday first
  return list.map((l, i) => ({ text: String(l), today: i === idx }));
}
