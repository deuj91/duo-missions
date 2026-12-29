/* ---------- storage ---------- */
export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
  json(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
};

/* ---------- API ---------- */
const TOKEN = 'dm_token';
export const getToken = () => store.get(TOKEN);
export const setToken = t => store.set(TOKEN, t);

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// a request lost on a weak network (or during a server wake-up) must never hang forever:
// past the limit it is cut and fails, so the app can ask again. `signal` lets a caller cut it sooner.
export const API_TIMEOUT = { GET: 25_000, other: 90_000 };
export async function api(method, url, body, { signal, timeout } = {}) {
  const token = getToken();
  const ctl = new AbortController();
  const limit = timeout || (method === 'GET' ? API_TIMEOUT.GET : API_TIMEOUT.other);
  const timer = setTimeout(() => ctl.abort(), limit);
  const onAbort = () => ctl.abort();
  signal?.addEventListener('abort', onAbort);
  let res, data;
  try {
    res = await fetch(`/api${url}`, {
      method,
      cache: 'no-store',
      signal: ctl.signal,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        'x-loove-lang': document.documentElement.lang || 'fr', // errors and notifications in this language
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    data = await res.json().catch(() => ({}));
    // an answer from the phone's copy (no internet): the app says so
    const off = res.headers.get('x-loove-offline') === '1';
    if (off !== !!window.__looveOffline) { window.__looveOffline = off; window.dispatchEvent(new CustomEvent('dm-offline', { detail: off })); }
  } catch {
    throw new ApiError(0, ctl.signal.aborted && !signal?.aborted ? 'Le serveur met trop de temps à répondre, nouvel essai…' : 'Pas de connexion internet');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
  if (!res.ok) {
    if (res.status === 401 && token) {
      setToken(null);
      window.dispatchEvent(new Event('dm-logout'));
    }
    throw new ApiError(res.status, data.error || `Erreur ${res.status}`);
  }
  return data;
}

/* ---------- geo ---------- */
export function distanceKm(a, b) {
  if (!a || !b) return null;
  const R = 6371, rad = x => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function fmtKm(km) {
  if (km == null) return '';
  if (km < 1) return `${Math.max(10, Math.round(km * 1000 / 10) * 10)} m`;
  return `${km.toLocaleString('fr-FR', { maximumFractionDigits: km < 10 ? 2 : 0 })} km`;
}

const NOMINATIM = 'https://nominatim.openstreetmap.org';
function shortAddress(a, fallback) {
  if (!a) return fallback || '';
  const street = a.road || a.pedestrian || a.footway || a.square || a.neighbourhood || a.suburb;
  const place = a.amenity || a.shop || a.leisure || a.tourism || a.building;
  const num = a.house_number ? `${a.house_number} ` : '';
  if (place && street) return `${place}, ${street}`;
  if (street) return `${num}${street}`;
  return fallback || a.city || a.town || a.village || '';
}
/** Street and town of a point (for a place card and a precise Google search). */
export async function reverseStreetTown({ lat, lng }) {
  try {
    const r = await fetch(`${NOMINATIM}/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=fr&lat=${lat}&lon=${lng}`);
    if (!r.ok) return { street: '', town: '' };
    const a = (await r.json()).address || {};
    return { street: a.road || a.pedestrian || a.square || '', town: a.city || a.town || a.village || a.municipality || '' };
  } catch { return { street: '', town: '' }; }
}
export async function reverseGeocode({ lat, lng }) {
  try {
    const r = await fetch(`${NOMINATIM}/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=fr&lat=${lat}&lon=${lng}`);
    if (!r.ok) return '';
    const j = await r.json();
    return shortAddress(j.address, (j.display_name || '').split(',').slice(0, 2).join(',')).slice(0, 140);
  } catch { return ''; }
}
export async function searchPlaces(q, near) {
  const box = near ? `&viewbox=${near.lng - 0.25},${near.lat + 0.25},${near.lng + 0.25},${near.lat - 0.25}` : '';
  const r = await fetch(`${NOMINATIM}/search?format=jsonv2&addressdetails=1&limit=6&accept-language=fr&q=${encodeURIComponent(q)}${box}`);
  if (!r.ok) throw new Error('Recherche indisponible');
  const j = await r.json();
  return j.map(x => ({
    lat: +x.lat, lng: +x.lon,
    label: shortAddress(x.address, x.name || x.display_name.split(',')[0]).slice(0, 140),
    detail: x.display_name.split(',').slice(1, 4).join(',').trim(),
  }));
}

/* navigation apps the person can choose from for a mission's itinerary */
export const NAV_APPS = [
  { id: 'waze', label: 'Waze', url: p => `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes` },
  { id: 'google', label: 'Google Maps', url: p => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` },
  { id: 'apple', label: 'Plans', url: p => `https://maps.apple.com/?daddr=${p.lat},${p.lng}` },
];
/** The last app used comes first. */
export function navApps() {
  const last = store.get('dm_nav');
  return [...NAV_APPS].sort((a, b) => (b.id === last) - (a.id === last));
}

/* ---------- formatting ---------- */
export const fmtDate = iso => (iso ? new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
export const initial = name => (name || '?').trim().charAt(0).toUpperCase();
export const COLORS = { A: '#4fb3ff', B: '#ff5c8a' };
export const level = earned => Math.floor(earned / 150) + 1;

/* ---------- catalogue ---------- */
export const CATEGORIES = {
  cafe: { label: 'Café', d: 'M5 8h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 9.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2M11 3.5v2M14 3.5v2' },
  courses: { label: 'Courses', d: 'M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 7H6.2M9 20h.01M17 20h.01' },
  maison: { label: 'Maison', d: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6' },
  pressing: { label: 'Pressing', d: 'M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z' },
  romance: { label: 'Romantique', d: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z' },
  sport: { label: 'Sport', d: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12' },
  sortie: { label: 'Sortie', d: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z' },
  surprise: { label: 'Surprise', d: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7S10.5 3 8 4.2 9.5 7 12 7zm0 0s1.5-4 4-2.8S14.5 7 12 7z' },
};
export const catIcon = (cat, size = 20, color = '#fff') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${(CATEGORIES[cat] || CATEGORIES.surprise).d}"/></svg>`;
export const IDEAS = [
  ['Lui apporter un café', 'cafe', 250],
  ['Récupérer le pressing', 'pressing', 250],
  ['Faire les courses', 'courses', 500],
  ['Rapporter des fleurs', 'romance', 500],
  ['Footing de 30 minutes', 'sport', 500],
  ['Réserver un resto', 'sortie', 1000],
];
export const REWARD_IDEAS = [['Massage de 15 minutes', 4], ['Tu choisis le film ce soir', 2], ['Petit-déjeuner au lit', 6], ['Soirée sans corvées', 5]];

/* ---------- points: one per mission done for the other ---------- */
export const money = n => { const v = Math.round(Number(n) || 0); return `${v.toLocaleString('fr-FR')} pt${Math.abs(v) > 1 ? 's' : ''}`; };

/* ---------- ranks, complicity, achievements ---------- */
export const RANKS = [[0, 'Étincelle'], [3, 'Complice'], [10, 'Partenaire de choc'], [25, 'Duo de choc'], [50, 'Inséparables']]; // in missions done
export function rankOf(earned) {
  let i = 0;
  while (i + 1 < RANKS.length && earned >= RANKS[i + 1][0]) i++;
  const [from, title] = RANKS[i];
  const next = RANKS[i + 1];
  return { level: i + 1, title, next: next ? next[0] : null, nextTitle: next ? next[1] : null, pct: next ? Math.min(100, Math.round(((earned - from) / (next[0] - from)) * 100)) : 100 };
}
const DAY = 86400_000;
/** 0 to 4 hearts: missions validated by the two of you over the last 7 days. */
export function complicity(missions, now = Date.now()) {
  const n = missions.filter(m => m.status === 'validated' && now - Date.parse(m.validatedAt) < 7 * DAY).length;
  return [1, 3, 6, 10].filter(t => n >= t).length;
}
const ymd = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const shift = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Consecutive days (local time) with at least one mission validated for this user: best run and current run. */
export function streaks(missions, userId, now = Date.now()) {
  const days = new Set(missions.filter(m => m.toUser === userId && m.status === 'validated' && m.validatedAt).map(m => ymd(new Date(m.validatedAt))));
  let best = 0;
  for (const key of days) {
    const [y, mo, d] = key.split('-').map(Number);
    let t = new Date(y, mo, d);
    if (days.has(ymd(shift(t, -1)))) continue; // not the start of a run
    let len = 0;
    while (days.has(ymd(t))) { len++; t = shift(t, 1); }
    best = Math.max(best, len);
  }
  let t = new Date(now);
  t = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  if (!days.has(ymd(t))) t = shift(t, -1); // today not played yet: the run is still alive
  let current = 0;
  while (days.has(ymd(t))) { current++; t = shift(t, -1); }
  return { best, current };
}
export const ACHIEVEMENTS = [
  { id: 'first', title: 'Premier pas', desc: 'Réussir sa première mission', icon: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z', test: c => c.done >= 1 },
  { id: 'barista', title: 'Barista', desc: '3 missions café', icon: CATEGORIES.cafe.d, test: c => (c.cat.cafe || 0) >= 3 },
  { id: 'romance', title: 'Grand romantique', desc: '3 missions romantiques', icon: CATEGORIES.romance.d, test: c => (c.cat.romance || 0) >= 3 },
  { id: 'sport', title: 'Athlète', desc: '5 missions sport', icon: CATEGORIES.sport.d, test: c => (c.cat.sport || 0) >= 5 },
  { id: 'flash', title: 'Éclair', desc: 'Une mission faite en moins de 30 min', icon: 'M13 2 4 14h7l-1 8 9-12h-7z', test: c => c.flash >= 1 },
  { id: 'ontime', title: "Pile à l'heure", desc: '3 missions finies avant l\'échéance', icon: 'M12 8v4l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', test: c => c.ontime >= 3 },
  { id: 'photo', title: 'Paparazzi', desc: '5 missions prouvées en photo', icon: 'M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', test: c => c.photos >= 5 },
  { id: 'streak', title: 'En série', desc: '3 jours d\'affilée avec une mission réussie', icon: 'M12 2c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5', test: c => c.streak >= 3 },
  { id: 'ten', title: 'Inarrêtable', desc: '10 missions réussies', icon: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4', test: c => c.done >= 10 },
  { id: 'generous', title: 'Généreux', desc: 'Offrir 3 récompenses', icon: CATEGORIES.surprise.d, test: c => c.offered >= 3 },
  { id: 'spender', title: 'Flambeur', desc: 'Débloquer 3 récompenses', icon: 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6', test: c => c.bought >= 3 },
  { id: 'legend', title: 'Indétrônable', desc: '50 missions réussies', icon: 'M2 18h20M4 18l2-10 6 5 6-5 2 10', test: c => c.done >= 50 },
  { id: 'week', title: 'Champion de la semaine', desc: 'Gagner une semaine', icon: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z', test: c => c.weeksWon >= 1 },
  { id: 'month', title: 'Champion du mois', desc: 'Gagner une saison (un mois)', icon: 'M2 18h20M4 18l2-10 6 5 6-5 2 10M12 3v2', test: c => c.monthsWon >= 1 },
  { id: 'dates', title: 'Rendez-vous galant', desc: '3 rendez-vous acceptés', icon: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z', test: c => c.dates >= 3 },
  { id: 'regular', title: 'Réglé comme une horloge', desc: '5 missions récurrentes réussies', icon: 'M12 8v4l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4', test: c => c.recurDone >= 5 },
  { id: 'onsite', title: 'Pile sur place', desc: '3 missions réussies dès l\'arrivée', icon: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', test: c => c.onsite >= 3 },
  { id: 'sweet', title: 'Mots doux', desc: '5 petits mots laissés', icon: 'M4 5h16v11H8l-4 4z', test: c => c.notes >= 5 },
];
export function statsFor(userId, missions, purchases, now = Date.now(), { dates = [], otherId = null } = {}) {
  const won = missions.filter(m => m.toUser === userId && m.status === 'validated');
  const cat = {};
  for (const m of won) cat[m.category] = (cat[m.category] || 0) + 1;
  const c = {
    done: won.length,
    cat,
    flash: won.filter(m => m.doneAt && Date.parse(m.doneAt) - Date.parse(m.createdAt) < 30 * 60_000).length,
    ontime: won.filter(m => m.dueAt && m.doneAt && Date.parse(m.doneAt) <= Date.parse(m.dueAt)).length,
    photos: won.filter(m => m.proofId).length,
    streak: streaks(missions, userId, now).best,
    offered: purchases.filter(p => p.seller === userId && p.usedAt).length,
    bought: purchases.filter(p => p.buyer === userId).length,
    given: missions.filter(m => m.fromUser === userId).length,
    recurDone: won.filter(m => m.recur || m.seriesId).length,
    onsite: won.filter(m => m.autoAt).length,
    notes: missions.filter(m => (m.reactions || []).some(r => r.user === userId && r.note)).length,
    dates: dates.filter(d => d.status === 'accepted' && (d.from === userId || d.to === userId)).length,
    weeksWon: otherId ? periodsWon(missions, userId, otherId, now, 'week') : 0,
    monthsWon: otherId ? periodsWon(missions, userId, otherId, now, 'month') : 0,
  };
  return { ...c, unlocked: ACHIEVEMENTS.filter(a => a.test(c)).map(a => a.id) };
}

/* ---------- deadlines ---------- */
export function dueLabel(iso, now = Date.now()) {
  if (!iso) return null;
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return { text: 'En retard', late: true };
  const min = Math.round(ms / 60_000);
  if (min < 60) return { text: `${min} min`, soon: true };
  if (min < 24 * 60) return { text: `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`, soon: min < 180 };
  return { text: new Date(iso).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) };
}
export function duePresets(now = new Date()) {
  const at = (d, h) => { const x = new Date(d); x.setHours(h, 0, 0, 0); return x; };
  const tonight = at(now, 21);
  const tomorrow = at(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), 20);
  const list = [['none', 'Sans limite', null], ['1h', 'Dans 1 h', new Date(now.getTime() + 3600_000)], ['3h', 'Dans 3 h', new Date(now.getTime() + 3 * 3600_000)]];
  if (tonight - now > 90 * 60_000) list.push(['tonight', 'Ce soir 21 h', tonight]);
  list.push(['tomorrow', 'Demain 20 h', tomorrow]);
  return list;
}

/* ---------- photos ---------- */
/** Resize a picked photo in the browser (keeps uploads small and strips camera metadata). */
export async function compressImage(file, maxSide = 1280, maxBytes = 900_000) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Choisis une photo');
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
    src = await new Promise((ok, ko) => { const img = new Image(); img.onload = () => ok(img); img.onerror = () => ko(new Error('Photo illisible')); img.src = URL.createObjectURL(file); });
  }
  const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
  const k = Math.min(1, maxSide / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  let q = 0.82, out = c.toDataURL('image/jpeg', q);
  while (out.length * 0.75 > maxBytes && q > 0.4) { q -= 0.12; out = c.toDataURL('image/jpeg', q); }
  return out;
}
const imgCache = new Map();
/** Images need the login token, so they are fetched then shown from a local URL. */
export function loadImage(id) {
  if (!id) return Promise.resolve(null);
  if (!imgCache.has(id)) {
    const p = fetch(`/api/images/${encodeURIComponent(id)}`, { headers: { authorization: `Bearer ${getToken()}` } })
      .then(r => (r.ok ? r.blob() : null)).then(b => (b ? URL.createObjectURL(b) : null)).catch(() => null);
    imgCache.set(id, p);
    p.then(u => { if (!u) imgCache.delete(id); });
  }
  return imgCache.get(id);
}

/* ---------- sound: an original little fanfare, made in the browser ---------- */
let audio;
/** Returns true once sound is really allowed, so the listeners can stop. */
export function unlockAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    // iOS also wants a sound to actually start inside the gesture: a silent blip
    const o = audio.createOscillator(), g = audio.createGain();
    g.gain.value = 0; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.01);
    return audio.state === 'running';
  } catch { return false; }
}
/** the sound output already allowed by a tap (iPhone blocks any other), or null */
export const sharedAudio = () => (audio && audio.state === 'running' ? audio : null);
export function fanfare() {
  if (!audio || audio.state !== 'running' || store.get('dm_sound') === 'off') return;
  const t0 = audio.currentTime + 0.02;
  const notes = [[392, 0, 0.12], [523.25, 0.12, 0.12], [659.25, 0.24, 0.12], [783.99, 0.36, 0.5], [659.25, 0.36, 0.5], [523.25, 0.36, 0.5]];
  for (const [f, at, len] of notes) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.18, t0 + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
    o.connect(g).connect(audio.destination);
    o.start(t0 + at); o.stop(t0 + at + len + 0.05);
  }
}

/* ---------- push notifications ---------- */
const b64 = s => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
export const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export function pushSupport() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIOS && !isStandalone() ? 'install' : 'unsupported';
  }
  return 'ok';
}
export async function pushStatus() {
  if (pushSupport() !== 'ok') return pushSupport();
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}
export async function enablePush() {
  if (pushSupport() !== 'ok') throw new Error(isIOS ? "Installe d'abord l'app sur l'écran d'accueil" : 'Notifications non disponibles sur ce navigateur');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications refusées : autorise-les dans les réglages du téléphone');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api('GET', '/push/key');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
  await api('POST', '/push/subscribe', sub.toJSON());
}
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await api('DELETE', '/push/subscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
}

/* ---------- error reporting (to the server logs) and capability checks ---------- */
const reported = new Set();
export function reportError(where, err) {
  try {
    const message = String(err?.message || err || 'inconnu');
    const key = `${where}:${message}`;
    if (reported.has(key) || reported.size > 20) return;
    reported.add(key);
    fetch('/api/client-log', {
      method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', ...(getToken() ? { authorization: `Bearer ${getToken()}` } : {}) },
      body: JSON.stringify({ where, message, stack: String(err?.stack || ''), build: typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : '' }),
    }).catch(() => {});
  } catch { /* never throw from the reporter */ }
}
/** The vector map needs WebGL 2. */
export function canUseVectorMap() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

/* ---------- cagnotte (real euros, kept in cents) ---------- */
export const eur = c => {
  const n = Number(c) || 0;
  return (n / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 });
};
// "60", "45,90", "12.5 €" → cents; null when it isn't a valid amount (max 10 000 €)
export function parseEuros(s) {
  const t = String(s ?? '').trim().replace(/[\s  €]/g, '').replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(parseFloat(t) * 100);
  return c > 0 && c <= 1_000_000 ? c : null;
}
// links that open the partner's payment app; Revolut.me lets the sender type the amount, PayPal.me takes it in the link
export function payLinks(pay, cents) {
  const out = [];
  if (pay?.revolut) out.push({ id: 'revolut', label: 'Revolut', url: `https://revolut.me/${encodeURIComponent(pay.revolut)}`, typeAmount: true });
  if (pay?.paypal) out.push({ id: 'paypal', label: 'PayPal', url: `https://paypal.me/${encodeURIComponent(pay.paypal)}${cents ? `/${(cents / 100).toFixed(2)}EUR` : ''}` });
  return out;
}

/* ---------- open a web page in the browser of the phone's choice ---------- */
const UA = typeof navigator !== 'undefined' ? navigator.userAgent : '';
export const platform = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) ? 'ios'
  : /Android/.test(UA) ? 'android' : 'other';
/** Links that open `url` in Safari / Chrome / Firefox (iPhone), Chrome / Firefox (Android), or the default browser. Last one used first. */
export function browserApps(url, os = platform) {
  const bare = url.replace(/^https:\/\//, '');
  const fb = encodeURIComponent(url);
  const list = os === 'ios' ? [
    { id: 'safari', label: 'Safari', url: `x-safari-https://${bare}` },
    { id: 'chrome', label: 'Chrome', url: `googlechromes://${bare}` },
    { id: 'firefox', label: 'Firefox', url: `firefox://open-url?url=${fb}` },
    { id: 'default', label: 'Par défaut', url },
  ] : os === 'android' ? [
    { id: 'chrome', label: 'Chrome', url: `intent://${bare}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fb};end` },
    { id: 'firefox', label: 'Firefox', url: `intent://${bare}#Intent;scheme=https;package=org.mozilla.firefox;S.browser_fallback_url=${fb};end` },
    { id: 'default', label: 'Par défaut', url },
  ] : [{ id: 'default', label: 'Navigateur', url }];
  const last = store.get('dm_browser');
  return list.sort((a, b) => (b.id === last) - (a.id === last));
}

/* ---------- the week's score: missions each one did for the other (validated), Monday to Sunday ---------- */
export function weekStartLocal(now = Date.now()) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
}
export function weekScore(missions, ids, from, to = Infinity) {
  const out = Object.fromEntries(ids.map(id => [id, 0]));
  for (const m of missions) {
    if (m.status !== 'validated' || !(m.toUser in out)) continue;
    const t = Date.parse(m.validatedAt);
    if (t >= from && t < to) out[m.toUser]++;
  }
  return out;
}
/** "Lynoush 5 – 3 Deuj · Lynoush remporte la semaine 🏆" */
export function recapLine(a, b, score) {
  const x = score[a.id] || 0, y = score[b.id] || 0;
  if (!x && !y) return 'Aucune mission validée cette semaine-là.';
  const s = `${a.name} ${x} – ${y} ${b.name}`;
  return x === y ? `${s} · Égalité, bravo à vous deux !` : `${s} · ${x > y ? a.name : b.name} remporte la semaine 🏆`;
}

/** My position on the map: my photo (or initial) in my colour; a small arrow turns around it when I move. */
export function meMarkerHtml({ photo, name, color, heading, turn = false }) {
  const e = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const face = photo ? `<img src="${e(photo)}" alt="">` : `<b>${e(initial(name || '?'))}</b>`;
  // the way I'm facing: a soft beam of light, like in Plans (turned by the map, see MapView)
  const dir = heading == null ? '' : `<div class="me-dir"${turn ? ` style="transform:rotate(${Math.round(heading)}deg)"` : ''}><svg width="120" height="120" viewBox="-60 -60 120 120" aria-hidden="true"><defs><radialGradient id="me-beam" cx="0" cy="0" r="56" gradientUnits="userSpaceOnUse"><stop offset=".25" stop-color="${e(color)}" stop-opacity=".55"/><stop offset="1" stop-color="${e(color)}" stop-opacity="0"/></radialGradient></defs><path d="M0 0L-28 -48A56 56 0 0 1 28 -48Z" fill="url(#me-beam)"/></svg></div>`;
  return `<div class="me-av" style="--c:${e(color)}">${dir}<div class="me-face">${face}</div></div>`;
}

/* ---------- seasons: one per calendar month ---------- */
const monthStart = (y, m) => new Date(y, m, 1).getTime();
/** Finished weeks or months (before the current one) where `a` did more missions for the other than `b`. */
export function periodsWon(missions, a, b, now = Date.now(), kind = 'week') {
  const vals = missions.filter(m => m.status === 'validated' && m.validatedAt).map(m => Date.parse(m.validatedAt));
  if (!vals.length) return 0;
  const first = Math.min(...vals);
  let won = 0;
  if (kind === 'week') {
    const cur = weekStartLocal(now);
    for (let to = cur; to > first; to -= 7 * 86400_000) {
      const from = weekStartLocal(to - 3 * 86400_000);
      const s = weekScore(missions, [a, b], from, to);
      if (s[a] > s[b]) won++;
      if (from <= first) break;
    }
  } else {
    const d = new Date(now);
    for (let y = d.getFullYear(), mo = d.getMonth(); ;) {
      const to = monthStart(y, mo);
      mo -= 1; if (mo < 0) { mo = 11; y -= 1; }
      const from = monthStart(y, mo);
      if (to <= first) break;
      const s = weekScore(missions, [a, b], from, to);
      if (s[a] > s[b]) won++;
    }
  }
  return won;
}
/** Current season and up to `n` past ones: { label, score, champion (id or null) }. */
export function seasons(missions, ids, now = Date.now(), n = 6) {
  const d = new Date(now);
  const out = [];
  for (let k = 0; k <= n; k++) {
    const y = d.getFullYear(), mo = d.getMonth() - k;
    const from = new Date(y, mo, 1).getTime(), to = new Date(y, mo + 1, 1).getTime();
    const score = weekScore(missions, ids, from, to);
    const [a, b] = ids;
    if (k > 0 && !score[a] && !score[b]) continue;
    const label = new Date(from).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    out.push({ label: label.charAt(0).toUpperCase() + label.slice(1), score, current: k === 0, champion: score[a] === score[b] ? null : score[a] > score[b] ? a : b });
  }
  return out;
}

/* presence: "En ligne" / "Vu il y a 3 min" */
export function seenLabel(p, now = Date.now()) {
  if (!p) return '';
  if (p.driving || p.location?.driving) return '🚗 Au volant';
  if (p.online) return 'En ligne';
  if (!p.seenAt) return '';
  const s = Math.max(0, (now - new Date(p.seenAt).getTime()) / 1000);
  if (s < 60) return 'Vu à l\'instant';
  if (s < 3600) return `Vu il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `Vu il y a ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'Vu hier' : d < 30 ? `Vu il y a ${d} j` : 'Vu il y a longtemps';
}

/** « Ajouter au calendrier »: the server makes a one-time .ics link, the phone opens it in Calendar */
export async function addToCalendar(kind, id) {
  const { url } = await api('POST', '/calendar', { kind, id });
  window.location.href = url;
}

/* ---------- messages written offline: kept on the phone, sent when the network is back ---------- */
const OUTBOX = 'loove_outbox';
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
export const outbox = {
  list(conv) { const l = store.json(OUTBOX, []); return conv ? l.filter(m => m.conv === conv) : l; },
  newId: uuid,
  add(m) { store.set(OUTBOX, JSON.stringify([...outbox.list().filter(x => x.cid !== m.cid), m])); },
  drop(cid) { store.set(OUTBOX, JSON.stringify(outbox.list().filter(x => x.cid !== cid))); },
};
let flushing = false;
/** Sends every waiting message, oldest first; each one sent is announced like a live message. */
export async function flushOutbox() {
  if (flushing || !getToken()) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const m of outbox.list()) {
      try {
        const r = await api('POST', '/messages', { conv: m.conv, body: m.body, cid: m.cid });
        outbox.drop(m.cid); sent++;
        window.dispatchEvent(new CustomEvent('dm-outbox-sent', { detail: { cid: m.cid, message: { ...r, conv: m.conv } } }));
      } catch (e) {
        if (e.status === 0) break; // still offline: try again later
        outbox.drop(m.cid); // refused for good (conversation gone…)
        window.dispatchEvent(new CustomEvent('dm-outbox-sent', { detail: { cid: m.cid, failed: e.message } }));
      }
    }
  } finally { flushing = false; }
  return sent;
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => setTimeout(flushOutbox, 800));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine !== false) flushOutbox(); });
  setInterval(() => { if (outbox.list().length && navigator.onLine !== false) flushOutbox(); }, 20_000);
}

/* ---------- seasons: what each person wears (frame, title, victory effect and sound) ---------- */
let looks = {};
export const setLooks = l => { looks = l || {}; };
export const lookOf = id => looks[id] || {};
export const TITLES = { 'title-agent': 'Agent spécial', 'title-legend': 'Étoile de la ville' };
