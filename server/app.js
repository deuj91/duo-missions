import express from 'express';
import { privacyPage, privacyPageEn } from './pages/privacy.js';
import { termsPage, termsPageEn } from './pages/terms.js';
import { appleRevoke } from './apple.js';
import { isShocking, isBadName } from '../shared/moderation.js';
import compression from 'compression';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { challengeFor, dayKey } from '../shared/challenges.js';
import { MOODS, heartMissions, moodKey } from '../shared/moods.js';
import { matchIdeas, matchText } from '../shared/matches.js';
import { kindOf, alertFor, KINDS, au } from '../shared/placeAlerts.js';
import { OFFER_TTL_MIN, offerEmoji, plainWhat } from '../shared/offers.js';
import { trackPage, trackScript } from './pages/track.js';
import { tr, langCode } from '../shared/tr-server.js';
import { stickerOf, STICKERS } from '../shared/stickers.js';
import { UNLOCKS, lockedAccent, lockedWall, WHEEL, WHEEL_ODDS, WHEEL_MISSIONS } from '../shared/unlocks.js';
import { profilePage, profileMissing } from './pages/profile.js';
import { cardPage } from './pages/card.js';
import { sagaCard } from '../shared/sagas.js';
import { EVENTS, EVENT_PACK_PRICE, EVENT_ODDS, liveEvent, nextEvent, eventCard, TEASER } from '../shared/cardEvents.js';
import { SERIES, ALL_PIECES, RARITY } from '../shared/collection.js';
import { EPHEMERAL, eventActive, eventDates, BOOSTER_SIZE, BOOSTER_ODDS, SHINY_ODDS, LOGIN_TRACK, TITLES, titleOf, BOOSTER_PACKS, boosterPack, PRISM_ODDS, SAGA_REWARD_COINS } from '../shared/cards.js';
import { goldenAt, GOLDEN_ODDS } from '../shared/golden.js';
import { PLACES, placeOf, metres as placeDist, TRAVEL_COINS } from '../shared/travel.js';
import { SPECIES, speciesOf, FOODS, foodOf, STAGES, HATCH_WARMS, XP_DAY, PLAY_COST, COOLDOWN, SITTER_COINS, SITTER_COINS_DAY, petNow, moodOf, careFactor, stageFor, temperOf } from '../shared/pets.js';
import { musicOf, MUSIC_HOSTS } from '../shared/music.js';
import { createMusic, FREE_GENRES, SEARCH_MAX } from './music.js';
import { frameOf, trailOf, cleanLook } from '../shared/rewards.js';
import { artPrompt } from '../shared/artPrompts.js';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { readFileSync, existsSync } from 'node:fs';
import { STATUSES, STATUS_HOURS, effectOf, SHOP, shopItem, COIN_RULES, LEVELS, levelOf, calendarOf, COIN_PACKS, coinPack, euros } from '../shared/extras.js';
import { HELP, findHelp } from '../shared/help.js';
import { joinPage, joinScript } from './pages/join.js';
import { on as shows } from '../shared/features.js';
import { ALERTS, REPEATS, addDays, dueAlerts, instant, nextDay, validDay, validTime, wallIn } from '../shared/agenda.js';
import { TIERS, tierOf, tierIndex, perksOf } from '../shared/loyalty.js';
import { menuOf, cleanMenu, SERVES } from '../shared/menu.js';

const scrypt = promisify(crypto.scrypt);

export const CATEGORIES = ['cafe', 'courses', 'maison', 'pressing', 'romance', 'sport', 'sortie', 'surprise'];
export const POINT = 1; // every mission is worth one point

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };

/* ---------- validation ---------- */
function text(v, field, min, max) {
  if (typeof v !== 'string') fail(400, `${field} manquant`);
  const s = v.trim().replace(/\s+/g, ' ');
  if (s.length < min) fail(400, `${field} trop court`);
  if (s.length > max) fail(400, `${field} trop long (${max} caractères max)`);
  return s;
}
// a name other people will see: no insult, no hate
function nameText(v, field, max) {
  const s = text(v, field, 1, max);
  if (isBadName(s)) fail(400, 'Ce nom n\'est pas accepté : choisis-en un autre');
  return s;
}
function optText(v, field, max) {
  if (v == null || v === '') return '';
  if (typeof v !== 'string') fail(400, `${field} invalide`);
  const s = v.trim();
  if (s.length > max) fail(400, `${field} trop long (${max} caractères max)`);
  return s;
}
function coord(v, field, lim) {
  const n = Number(v);
  if (!Number.isFinite(n) || Math.abs(n) > lim) fail(400, `${field} invalide`);
  return n;
}
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

/* ---------- passwords ---------- */
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `s1$${salt.toString('base64')}$${key.toString('base64')}`;
}
async function checkPassword(pw, stored) {
  const [, s, k] = String(stored).split('$');
  if (!s || !k) return false;
  const key = await scrypt(pw, Buffer.from(s, 'base64'), 64);
  const want = Buffer.from(k, 'base64');
  return want.length === key.length && crypto.timingSafeEqual(want, key);
}

/* ---------- simple rate limiter (per IP) ---------- */
function limiter({ windowMs, max }) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, windowMs).unref();
  return (req, res, next) => {
    const now = Date.now();
    const k = req.ip;
    let h = hits.get(k);
    if (!h || h.reset < now) { h = { n: 0, reset: now + windowMs }; hits.set(k, h); }
    if (++h.n > max) return res.status(429).json({ error: 'Trop de tentatives, réessaie dans une minute.' });
    next();
  };
}

/* ---------- mappers ---------- */
const iso = d => (d ? new Date(d).toISOString() : null);
const mapMission = r => ({
  id: r.id, fromUser: r.from_user, toUser: r.to_user, title: r.title, description: r.description,
  category: r.category, points: r.points, challengeDay: r.challenge_day || null, challengeTaken: !!r.challenge_taken, lat: r.lat, lng: r.lng, address: r.address, status: r.status,
  createdAt: iso(r.created_at), doneAt: iso(r.done_at), validatedAt: iso(r.validated_at),
  dueAt: iso(r.due_at), proofId: r.proof_id || null, budget: r.budget_cents || 0, spent: r.spent_cents ?? null,
  cancelledBy: r.cancelled_by || null, cancelledAt: iso(r.cancelled_at),
  recur: r.recur || null, seriesId: r.series_id || null, autoDone: !!r.auto_done, autoAt: iso(r.auto_at), fromMood: r.from_mood || null,
  mystery: !!r.mystery, revealedAt: iso(r.revealed_at), nudgedAt: iso(r.nudged_at), bet: !!r.bet, betLost: !!r.bet_lost,
  steps: r.steps ? JSON.parse(r.steps) : null, stepIdx: r.step_idx || 0,
});
// a mystery mission is hidden from the one who must do it, until they open it
const hidden = (r, viewer) => !!r.mystery && !r.revealed_at && r.to_user === viewer && r.status === 'open';
const MYSTERY = 'Mission mystère';
// a quest: the one doing it sees only the steps reached so far
const lockSteps = (m, r, viewer) => {
  if (!m.steps || r.to_user !== viewer || r.status !== 'open') return m;
  const last = m.steps.length - 1;
  return { ...m, steps: m.steps.map((s, i) => (i <= m.stepIdx ? s : { title: i === last ? 'Étape finale' : `Étape ${i + 1}`, locked: true })) };
};
const missionFor = (r, viewer) => lockSteps(hidden(r, viewer) ? { ...mapMission(r), title: MYSTERY, description: '', category: 'surprise', masked: true } : mapMission(r), r, viewer);
const mapReward = r => ({ id: r.id, offeredBy: r.offered_by, title: r.title, cost: r.cost, createdAt: iso(r.created_at) });
const mapPurchase = r => ({
  id: r.id, rewardId: r.reward_id, title: r.title, cost: r.cost, buyer: r.buyer, seller: r.seller,
  createdAt: iso(r.created_at), usedAt: iso(r.used_at),
});

const LOC_TTL = 12 * 3600_000; // a position older than 12 h is not shown
// the battery level of a person, if shared and recent (30 min)
const batteryOf = r => (r && r.share_battery !== false && r.battery != null && r.battery_at && Date.now() - new Date(r.battery_at).getTime() < 30 * 60_000
  ? { level: r.battery, charging: !!r.battery_charging, at: iso(r.battery_at) } : null);
// driving: seen moving at car speed in the last 3 minutes (a status, shown to one's people; nothing is restricted)
const DRIVE_MS = 3 * 60_000;
const isDriving = r => !!r?.driving_at && Date.now() - new Date(r.driving_at).getTime() < DRIVE_MS;
const mapLoc = r => ({ lat: r.loc_lat, lng: r.loc_lng, acc: r.loc_acc, heading: r.loc_heading, at: iso(r.loc_at), ...(isDriving(r) ? { driving: true } : {}) });

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(6), b => CODE_CHARS[b % CODE_CHARS.length]).join('');

async function balanceOf(q, userId) {
  // a lost bet takes its points back
  const [e] = await q(`SELECT COALESCE(SUM(CASE WHEN status='validated' THEN points WHEN bet_lost THEN -points ELSE 0 END),0) AS n FROM missions WHERE to_user=$1 AND (status='validated' OR bet_lost)`, [userId]);
  const [s] = await q(`SELECT COALESCE(SUM(cost),0) AS n FROM purchases WHERE buyer=$1`, [userId]);
  const earned = Number(e.n), spent = Number(s.n);
  return { earned, spent, balance: earned - spent };
}

/* ---------- cagnotte (euro cents) ---------- */
const MAX_TX = 1_000_000, MAX_POT = 10_000_000; // 10 000 € per operation, 100 000 € in a pot
const eur = c => `${(c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })} €`;
function cents(v, field, min = 1) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > MAX_TX) fail(400, `${field} invalide (${eur(Math.max(min, 1))} à ${eur(MAX_TX)})`);
  return n;
}
async function potOf(q, userId) {
  // what can be spent: confirmed credits, minus spending, minus money given back (even while it awaits confirmation)
  const [r] = await q(`SELECT COALESCE(SUM(CASE WHEN kind='credit' THEN amount_cents ELSE -amount_cents END),0) AS n FROM wallet_tx
    WHERE owner=$1 AND (status='approved' OR (kind='withdraw' AND status='pending'))`, [userId]);
  return Number(r.n);
}
const mapDate = d => ({ id: d.id, from: d.from_user, to: d.to_user, place: d.place_name, type: d.place_type, lat: d.lat, lng: d.lng,
  at: iso(d.at), note: d.note, status: d.status, decidedAt: iso(d.decided_at), createdAt: iso(d.created_at) });
const mapOffer = o => {
  const stale = o.status === 'pending' && Date.now() - new Date(o.created_at).getTime() > OFFER_TTL_MIN * 60_000;
  return { id: o.id, from: o.from_user, to: o.to_user, what: o.what, note: o.note || '', reply: o.reply || '',
    place: o.place_name ? { name: o.place_name, type: o.place_type || null, lat: o.lat, lng: o.lng, menu: o.menu ? cleanMenu(JSON.parse(o.menu)) : null } : null,
    status: stale ? 'expired' : o.status, createdAt: iso(o.created_at), decidedAt: iso(o.decided_at), boughtAt: iso(o.bought_at) };
};
// a guidance step, said in French (OSRM maneuver → words)
const TURN = { left: 'à gauche', right: 'à droite', 'slight left': 'légèrement à gauche', 'slight right': 'légèrement à droite',
  'sharp left': 'franchement à gauche', 'sharp right': 'franchement à droite', straight: 'tout droit', uturn: 'demi-tour' };
const ORD = ['', '1re', '2e', '3e', '4e', '5e', '6e', '7e', '8e'];
function stepText(s) {
  const m = s.maneuver || {}, t = m.type, dir = TURN[m.modifier] || '', on = s.name ? ` sur ${s.name}` : '';
  if (t === 'depart') return `Pars${on || ' tout droit'}`;
  if (t === 'arrive') return 'Tu es arrivé·e';
  if (t === 'roundabout' || t === 'rotary') return m.exit ? `Au rond-point, prends la ${ORD[m.exit] || `${m.exit}e`} sortie${on}` : `Prends le rond-point${on}`;
  if (t === 'exit roundabout' || t === 'exit rotary') return `Sors du rond-point${on}`;
  if (m.modifier === 'uturn') return `Fais demi-tour${on}`;
  if (t === 'merge') return `Insère-toi${dir && dir !== 'tout droit' ? ` ${dir}` : ''}${on}`;
  if (t === 'on ramp') return `Prends la bretelle${dir && dir !== 'tout droit' ? ` ${dir}` : ''}${on}`;
  if (t === 'off ramp') return `Prends la sortie${dir && dir !== 'tout droit' ? ` ${dir}` : ''}${on}`;
  if (t === 'fork') return `À l'embranchement, garde ${dir.replace('légèrement ', '') || 'tout droit'}${on}`;
  if (t === 'end of road') return `Au bout de la route, tourne ${dir}${on}`;
  if (m.modifier === 'straight' || t === 'new name' || t === 'continue') return `Continue tout droit${on}`;
  return dir ? `Tourne ${dir}${on}` : `Continue${on}`;
}
// a game in the chat: rock-paper-scissors choices stay secret until both have played
const gameOut = g => (g.t === 'rps' ? { t: g.t, players: g.players, winner: g.winner || null, picked: Object.keys(g.picks || {}), ...(g.winner ? { picks: g.picks } : {}) }
  : { t: g.t, players: g.players, board: g.board, turn: g.turn, winner: g.winner || null, line: g.line || null });
// a message seen only once: its content never goes in lists or live events; it is given once, to the one who opens it
const mapMsg = (m, reacts = [], votes = []) => ({ id: m.id, conv: m.conv || (m.couple_id ? `couple:${m.couple_id}` : null), from: m.from_user,
  body: m.once ? '' : m.body, at: iso(m.created_at), readAt: iso(m.read_at), ...(m.expires_at ? { expiresAt: iso(m.expires_at) } : {}),
  media: m.media_id && !m.once ? { id: m.media_id, kind: m.media_kind, secs: m.media_secs || null } : m.once && m.media_kind ? { kind: m.media_kind, hidden: true } : null,
  ...(m.once ? { once: true, openedAt: iso(m.opened_at) } : {}),
  ...(m.reply_to ? { reply: { id: m.reply_to, from: m.reply_from, snip: m.reply_snip || '' } } : {}),
  ...(m.sticker ? { sticker: m.sticker } : {}),
  ...(m.transcript && !m.once ? { transcript: m.transcript } : {}),
  ...(m.live_until ? { live: { until: iso(m.live_until), lat: m.live_lat, lng: m.live_lng, at: iso(m.live_at) } } : {}),
  ...(m.pinned_at ? { pinned: { at: iso(m.pinned_at), by: m.pinned_by } } : {}),
  ...(m.gif && !m.once ? { gif: JSON.parse(m.gif) } : {}),
  ...(m.game ? { game: gameOut(JSON.parse(m.game)) } : {}),
  ...(m.effect ? { effect: m.effect } : {}),
  ...(m.poll ? { poll: { ...JSON.parse(m.poll), votes: Object.fromEntries(votes.filter(v => v.message_id === m.id).map(v => [v.user_id, v.choice])) } } : {}),
  reactions: Object.fromEntries(reacts.filter(r => r.message_id === m.id).map(r => [r.user_id, r.emoji])) });
// "now" as a wall clock in a time zone, as a Date whose local fields are those of that zone (for day keys)
function localNow(tz, now = new Date()) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz || 'Europe/Nicosia', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(now).map(x => [x.type, x.value]));
    return new Date(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  } catch { return now; }
}
// birthday: day and month only, "MM-DD" (a full "YYYY-MM-DD" from an older app is accepted, its year dropped).
// Kept as "2000-MM-DD" (a leap year, so 29 February exists): the real year is never stored.
// minimum age to use Balisou (13 by default, MIN_AGE to change it); the year of birth stays private
const MIN_AGE = Number(process.env.MIN_AGE) || 13;
function ageOf(year, mmdd, now = new Date()) {
  const [mo, da] = String(mmdd || '01-01').split('-').map(Number);
  let a = now.getFullYear() - year;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < da)) a--;
  return a;
}
function birthYear(v) {
  const y = Number(v);
  if (!Number.isInteger(y) || y < 1900 || y > new Date().getFullYear()) fail(400, 'Année de naissance invalide');
  return y;
}
const tooYoung = () => fail(403, `Balisou est réservé aux personnes de ${MIN_AGE} ans et plus`);
function birthDate(v) {
  const s = String(v ?? '').trim();
  let m = /^(\d{2})-(\d{2})$/.exec(s), mo, da;
  if (m) { mo = +m[1]; da = +m[2]; } else {
    m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m || +m[1] < 1900 || Date.UTC(+m[1], +m[2] - 1, +m[3]) > Date.now()) return null;
    mo = +m[2]; da = +m[3];
  }
  const d = new Date(Date.UTC(2000, mo - 1, da));
  if (d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== da) return null;
  return `2000-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}
// days from a local day to the next birthday (0 = today); 29 February is celebrated on the 28th in other years
function daysToBirthday(birth, local) {
  if (!birth) return null;
  const [, mo, da] = birth.split('-').map(Number);
  const today = new Date(local.getFullYear(), local.getMonth(), local.getDate());
  const on = y => { const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; return new Date(y, mo - 1, mo === 2 && da === 29 && !leap ? 28 : da); };
  let next = on(today.getFullYear());
  if (next < today) next = on(today.getFullYear() + 1);
  return Math.round((next - today) / 86400000);
}
const mapTx = r => ({
  id: r.id, owner: r.owner, by: r.by_user, kind: r.kind, amount: r.amount_cents, note: r.note,
  missionId: r.mission_id || null, proofId: r.proof_id || null, createdAt: iso(r.created_at),
  status: r.status || 'approved', sentAt: iso(r.sent_at), decidedAt: iso(r.decided_at),
});
// accepts "lyna", "@lyna", "revolut.me/lyna", "https://paypal.me/lyna" …
function payHandle(v, host) {
  if (v == null || v === '') return null;
  const s = String(v).trim().replace(new RegExp(`^(https?://)?(www\\.)?${host.replace('.', '\\.')}/`, 'i'), '').replace(/^@/, '').replace(/\/+$/, '');
  if (!s) return null;
  if (!/^[A-Za-z0-9._-]{2,40}$/.test(s)) fail(400, `Identifiant ${host} invalide`);
  return s;
}

/* ======================================================================= */
export function createApp({ db, secret, staticDir, push = null, demoKey = process.env.DEMO_KEY || '', logger = console,
  placesKey = process.env.GOOGLE_PLACES_KEY || '', fetchImpl = globalThis.fetch,
  dwellMs = 5 * 60_000, overpassUrl = 'https://overpass-api.de/api/interpreter', placesBase = process.env.PLACES_BASE || 'https://places.googleapis.com/v1' }) {
  if (!secret) throw new Error('JWT secret required');
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // gzip everything except the live event stream (which must not be buffered)
  app.use(compression({ filter: (req, res) => !req.path.startsWith('/api/stream') && compression.filter(req, res) }));

  /* security headers */
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Balisou', '1'); // lets the phone tell our pages from a host's "waking up" page
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=(self)');
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'",
      "script-src 'self' 'wasm-unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.googleusercontent.com https://upload.wikimedia.org https://server.arcgisonline.com https://*.giphy.com https://i.ytimg.com https:", // the simple fallback map, satellite; https: = covers of the free music (Audius serves them from many machines)
      "media-src 'self' blob: https:", // the free music (same reason)
      "connect-src 'self' blob: https://nominatim.openstreetmap.org https://tiles.openfreemap.org https://overpass-api.de https://commons.wikimedia.org https://server.arcgisonline.com",
      `frame-src https://www.google.com ${MUSIC_HOSTS.join(' ')}`, // Street View (Google's own viewer), music players (Spotify, Apple Music, Deezer, YouTube)
      "manifest-src 'self'",
      "worker-src 'self' blob:",
      "child-src 'self' blob:",
      "frame-ancestors 'none'",
    ].join('; '));
    next();
  });

  // English: error messages follow the phone's language (header sent by the app)
  app.use('/api', (req, res, next) => {
    const lang = langCode(req.get('x-loove-lang'));
    if (lang !== 'fr') {
      const json = res.json.bind(res);
      res.json = body => json(body && typeof body.error === 'string' ? { ...body, error: tr(lang, body.error) } : body);
    }
    next();
  });
  // Stripe calls this with a signed raw body: it must be read before the JSON parsers
  app.post('/api/stripe/webhook', express.raw({ type: () => true, limit: '300kb' }), (req, res, next) => stripeWebhook(req, res).catch(next));
  app.use('/api/images', express.json({ limit: '2mb' }));
  app.use(['/api/messages', '/api/memories'], express.json({ limit: '2200kb' })); // a photo or a voice message
  app.use('/api/moments', express.json({ limit: '4500kb' })); // « Montre-moi »: two photos
  app.use('/api/stories', express.json({ limit: '13mb' })); // a story photo or video (must come before the 20 kb default)
  app.use('/api', express.json({ limit: '20kb' }));
  app.use('/api', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

  /* ---------- live sync hub (Server-Sent Events) ---------- */
  const rooms = new Map(); // coupleId -> Set<res>
  const notify = (coupleId, event, alert) => {
    const set = rooms.get(coupleId);
    if (set) {
      const msg = `event: sync\ndata: ${JSON.stringify(event)}\n\n`;
      for (const res of set) res.write(msg);
    }
    // lock-screen notification for the partner of whoever acted
    if (push && alert && event.by) {
      db.query('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [coupleId, event.by])
        .then(rows => Promise.all(rows.map(async r => push.sendTo(r.id, { ...(await renamed(r.id, event.by, alert)), kind: event.kind, id: event.kind === 'wallet' ? null : event.id || null, by: event.by || null, ...(event.place ? { place: event.place } : {}), ...(event.conv ? { conv: event.conv } : {}) }))))
        .catch(e => logger.warn?.(`push: ${e.message}`));
    }
  };
  // "Lynoush 💬" becomes "Lyna 💬" on the phone of the person who renamed her
  async function renamed(rid, by, alert) {
    if (!by) return alert;
    const [n] = await db.query('SELECT n.name AS nick, u.name FROM nicknames n JOIN users u ON u.id=n.target WHERE n.owner=$1 AND n.target=$2', [rid, by]);
    if (!n) return alert;
    const sw = x => (typeof x === 'string' ? x.split(n.name).join(n.nick) : x);
    return { ...alert, title: sw(alert.title), body: sw(alert.body) };
  }
  const money = n => `${Number(n)} pt${Math.abs(Number(n)) > 1 ? 's' : ''}`;
  const userRoom = new Map(); // 'u:'+userId -> Set<res>: every open app of a person (friends, circles, pairing)
  // live event to some people (friends, a circle), and a lock-screen notification to all of them but the author
  const notifyUsers = (ids, event, alert) => {
    const msg = `event: sync\ndata: ${JSON.stringify(event)}\n\n`;
    for (const id of new Set(ids)) for (const res of userRoom.get(`u:${id}`) || []) res.write(msg);
    if (push && alert) {
      Promise.all([...new Set(ids)].filter(id => id !== event.by).map(async id => push.sendTo(id, { ...(await renamed(id, event.by, alert)), kind: event.kind, id: event.id || null, by: event.by || null, ...(event.conv ? { conv: event.conv } : {}) })))
        .catch(e => logger.warn?.(`push: ${e.message}`));
    }
  };
  // people linked to someone outside the couple: friends, and everyone in their circles
  const relatedIds = async uid => (await db.query(
    `SELECT CASE WHEN user_a=$1 THEN user_b ELSE user_a END AS id FROM friendships WHERE user_a=$1 OR user_b=$1
     UNION SELECT cm2.user_id FROM circle_members cm JOIN circle_members cm2 ON cm2.circle_id=cm.circle_id WHERE cm.user_id=$1 AND cm2.user_id<>$1`, [uid])).map(r => r.id);

  /* ---------- who sees my live position: my partner (unless I say no) and the friends I picked, nobody else ---------- */
  async function locViewers(u) {
    const [partner] = u.couple_id ? await db.query('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [u.couple_id, u.id]) : [];
    const said = new Map((await db.query('SELECT viewer_id, allow FROM location_viewers WHERE user_id=$1', [u.id])).map(r => [r.viewer_id, r.allow]));
    const friends = [...said.values()].some(Boolean) ? (await db.query('SELECT CASE WHEN user_a=$1 THEN user_b ELSE user_a END AS id FROM friendships WHERE user_a=$1 OR user_b=$1', [u.id])).map(r => r.id) : [];
    return [...(partner && said.get(partner.id) !== false ? [partner.id] : []), ...friends.filter(id => id !== partner?.id && said.get(id) === true)];
  }
  // the partner said no to me? (the usual case is yes)
  const locRefused = async (owner, viewer) => (await db.query('SELECT 1 FROM location_viewers WHERE user_id=$1 AND viewer_id=$2 AND NOT allow', [owner, viewer])).length > 0;

  /* ---------- presence: "en ligne" while the app is open and in front, else "vu il y a x min" ---------- */
  const presence = new Map(); // userId -> Map<connId, { active }>
  const isOnline = uid => [...(presence.get(uid)?.values() || [])].some(c => c.active);
  const seen = new Map(); // userId -> last time seen (ms), mirrors users.seen_at
  const setPresence = async (user, connId, active) => {
    const was = isOnline(user.id);
    const conns = presence.get(user.id) || new Map();
    if (active === null) conns.delete(connId); else conns.set(connId, { active });
    if (conns.size) presence.set(user.id, conns); else presence.delete(user.id);
    const now = isOnline(user.id);
    if (now === was) return;
    seen.set(user.id, Date.now());
    await db.query('UPDATE users SET seen_at=now() WHERE id=$1', [user.id]).catch(() => {});
    if (now) markDuoDay(user).catch(() => {});
    const ev = { kind: 'presence', by: user.id, online: now, seenAt: new Date().toISOString() };
    if (user.couple_id) notify(user.couple_id, ev);
    notifyUsers(await relatedIds(user.id).catch(() => []), ev);
  };

  /* ---------- auth ---------- */
  const sign = u => jwt.sign({ sub: u.id, ...(u.token_v ? { v: u.token_v } : {}) }, secret, { expiresIn: '90d' });
  const SUSPENDED = () => `Compte suspendu après un signalement${process.env.SUPPORT_EMAIL ? ` : écris à ${process.env.SUPPORT_EMAIL}` : ''}`;
  async function auth(req, res, next) {
    const h = req.get('authorization') || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : req.query.token;
    if (!token) return res.status(401).json({ error: 'Connexion requise' });
    let sub, v;
    try { ({ sub, v } = jwt.verify(String(token), secret)); } catch { return res.status(401).json({ error: 'Session expirée, reconnecte-toi' }); }
    const [u] = await db.query('SELECT id, email, name, couple_id, slot, avatar_id, share_loc, pay_revolut, pay_paypal, tz, gender, place_alerts, invite_code, token_v, share_battery, sos_contacts, battery, birth_date, birth_year, lang, trail, avatar_look, no_pass, apple_sub, suspended_at FROM users WHERE id=$1', [sub]);
    if (!u) return res.status(401).json({ error: 'Compte introuvable' });
    if (u.suspended_at) return res.status(401).json({ error: SUSPENDED() });
    // a password change signs out every other phone
    if ((v || 0) !== (u.token_v || 0)) return res.status(401).json({ error: 'Session expirée, reconnecte-toi' });
    req.user = u;
    // remember the language, for the notifications sent later
    const lang = req.get('x-loove-lang') ? langCode(req.get('x-loove-lang')) : null;
    if (lang && lang !== u.lang) db.query('UPDATE users SET lang=$2 WHERE id=$1', [u.id, lang]).catch(() => {});
    next();
  }
  const needCouple = (req, res, next) => {
    if (!req.user.couple_id) return res.status(409).json({ error: "Relie d'abord ton compte à celui de ton ou ta partenaire" });
    next();
  };

  const authLimit = limiter({ windowMs: 60_000, max: 15 });

  app.post('/api/auth/register', authLimit, async (req, res) => {
    const b = req.body || {};
    const email = text(b.email, 'Email', 3, 254).toLowerCase();
    if (!EMAIL.test(email)) fail(400, 'Email invalide');
    const name = nameText(b.name, 'Prénom', 24);
    // asked by the app at sign-up (older apps don't send it: asked later in the app)
    const birth = b.birthDate == null || b.birthDate === '' ? null : birthDate(b.birthDate);
    if (b.birthDate && !birth) fail(400, 'Date de naissance invalide');
    // the year: the minimum age is checked here, and the year is never shown to anyone
    const year = b.birthYear == null || b.birthYear === '' ? null : birthYear(b.birthYear);
    if (year && ageOf(year, birth ? birth.slice(5) : '12-31') < MIN_AGE) tooYoung();
    if (typeof b.password !== 'string' || b.password.length < 8) fail(400, 'Mot de passe : 8 caractères minimum');
    if (b.password.length > 200) fail(400, 'Mot de passe trop long');
    const [exists] = await db.query('SELECT 1 FROM users WHERE email=$1', [email]);
    if (exists) fail(409, 'Un compte existe déjà avec cet email');
    const u = { id: crypto.randomUUID(), email, name };
    try {
      await db.query('INSERT INTO users(id,email,name,pass_hash,share_loc,birth_date,birth_year,terms_at) VALUES($1,$2,$3,$4,true,$5,$6,now())', [u.id, email, name, await hashPassword(b.password), birth, year]);
    } catch (e) {
      if (e.code === '23505') fail(409, 'Un compte existe déjà avec cet email');
      throw e;
    }
    res.status(201).json({ token: sign(u) });
  });

  app.post('/api/auth/login', authLimit, async (req, res) => {
    const b = req.body || {};
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    // the account given to Apple's reviewers: a ready-made couple, never a real person (REVIEW_PASSWORD on the server)
    if (email === REVIEW_EMAIL && process.env.REVIEW_PASSWORD?.length >= 10 && typeof b.password === 'string' && sameKey(b.password, process.env.REVIEW_PASSWORD)) {
      const { a } = await ensureDemo();
      const [d] = await db.query('UPDATE users SET pass_hash=$2, no_pass=false, suspended_at=NULL WHERE id=$1 RETURNING id, token_v', [a.id, await hashPassword(b.password)]);
      return res.json({ token: sign(d) });
    }
    const [u] = await db.query('SELECT id, pass_hash, token_v, suspended_at FROM users WHERE email=$1', [email]);
    const ok = u && typeof b.password === 'string' && await checkPassword(b.password, u.pass_hash);
    if (!ok) fail(401, 'Email ou mot de passe incorrect');
    if (u.suspended_at) fail(403, SUSPENDED());
    res.json({ token: sign(u) });
  });

  /* ---------- « Continuer avec Apple » (iPhone app): Apple's signed token is checked against Apple's public keys ---------- */
  let appleKeys = { at: 0, keys: [] };
  async function appleKey(kid) {
    if (Date.now() - appleKeys.at > 6 * 3600_000 || !appleKeys.keys.some(k => k.kid === kid)) {
      const r = await fetchImpl(process.env.APPLE_KEYS_URL || 'https://appleid.apple.com/auth/keys', { signal: AbortSignal.timeout(5000) });
      appleKeys = { at: Date.now(), keys: (await r.json()).keys || [] };
    }
    const k = appleKeys.keys.find(x => x.kid === kid);
    return k ? crypto.createPublicKey({ key: k, format: 'jwk' }) : null;
  }
  async function appleClaims(idt) {
    try {
      const kid = JSON.parse(Buffer.from(idt.split('.')[0] || '', 'base64url').toString()).kid;
      const key = await appleKey(kid);
      if (!key) throw new Error('clé');
      const auds = String(process.env.APPLE_AUDIENCES || 'com.balisou.app').split(',').map(x => x.trim()).filter(Boolean);
      return jwt.verify(idt, key, { algorithms: ['RS256'], issuer: 'https://appleid.apple.com', audience: auds });
    } catch { return fail(401, 'Connexion Apple refusée, réessaie'); }
  }
  app.post('/api/auth/apple', authLimit, async (req, res) => {
    const b = req.body || {};
    const claims = await appleClaims(String(b.identityToken || ''));
    const sub = String(claims.sub);
    const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : '';
    let [u] = await db.query('SELECT id, token_v, suspended_at FROM users WHERE apple_sub=$1', [sub]);
    let created = false;
    if (!u && email && (claims.email_verified === true || claims.email_verified === 'true')) {
      [u] = await db.query('UPDATE users SET apple_sub=$2 WHERE email=$1 AND apple_sub IS NULL RETURNING id, token_v, suspended_at', [email, sub]);
    }
    if (!u) {
      if (!email) fail(400, 'Apple n\'a pas donné d\'e-mail : connecte-toi avec ton e-mail et ton mot de passe');
      const given = String(b.name || '').trim().slice(0, 30);
      const name = (isBadName(given) ? '' : given) || email.split('@')[0].replace(/[._-]+/g, ' ').slice(0, 30) || 'Moi';
      const id = crypto.randomUUID();
      // no password: a random one nobody knows (« Mot de passe oublié » can set one later)
      await db.query('INSERT INTO users(id,email,name,pass_hash,share_loc,apple_sub,no_pass,terms_at) VALUES($1,$2,$3,$4,true,$5,true,now())', [id, email, name, await hashPassword(crypto.randomBytes(24).toString('hex')), sub]);
      u = { id, token_v: 0 }; created = true;
    }
    if (u.suspended_at) fail(403, SUSPENDED());
    res.status(created ? 201 : 200).json({ token: sign(u), created });
  });

  /* ---------- forgotten password: a link by e-mail, valid one hour ---------- */
  const resetLimit = limiter({ windowMs: 15 * 60_000, max: 5 });
  const publicUrl = () => process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT || 3000}`;
  const sha = t => crypto.createHash('sha256').update(t).digest('hex');
  async function sendMail(to, subject, html, textBody) {
    const key = process.env.BREVO_API_KEY, from = process.env.MAIL_FROM;
    if (!key || !from) return false;
    const r = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Balisou', email: from }, to: [{ email: to }], subject, htmlContent: html, textContent: textBody }),
    }).catch(() => null);
    if (!r?.ok) { logger.warn?.(`mail: ${r ? r.status : 'réseau'}`); return false; }
    return true;
  }
  app.post('/api/auth/forgot', resetLimit, async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!EMAIL.test(email)) fail(400, 'Email invalide');
    const mailOn = !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM);
    if (!mailOn && process.env.NODE_ENV === 'production') fail(503, 'La réinitialisation par e-mail n\'est pas encore activée');
    const [u] = await db.query('SELECT id, name FROM users WHERE email=$1', [email]);
    if (u) {
      const token = crypto.randomBytes(32).toString('base64url');
      await db.query('DELETE FROM password_resets WHERE user_id=$1 AND (used_at IS NOT NULL OR expires_at < now())', [u.id]);
      await db.query(`INSERT INTO password_resets(token_hash,user_id,expires_at) VALUES($1,$2, now() + interval '1 hour')`, [sha(token), u.id]);
      const link = `${publicUrl()}/reset?t=${token}`;
      if (mailOn) {
        await sendMail(email, 'Ton nouveau mot de passe Balisou',
          `<p>Salut ${u.name.replace(/[<>&"]/g, '')},</p><p>Pour choisir un nouveau mot de passe, touche ce lien (valable 1 heure) :</p><p><a href="${link}">Choisir mon nouveau mot de passe</a></p><p>Si ce n'est pas toi, ignore cet e-mail : rien ne change.</p>`,
          `Salut ${u.name}, pour choisir un nouveau mot de passe Balisou (valable 1 heure) : ${link}\nSi ce n'est pas toi, ignore cet e-mail.`);
      } else logger.log?.(`[dev] lien de réinitialisation pour ${email} : ${link}`);
      app.locals.lastResetLink = link; // tests
    }
    // same answer either way: nobody can find out who has an account
    res.json({ ok: true });
  });
  app.post('/api/auth/reset', resetLimit, async (req, res) => {
    const token = String(req.body?.token || '');
    const pw = req.body?.password;
    if (typeof pw !== 'string' || pw.length < 8) fail(400, 'Mot de passe : 8 caractères minimum');
    if (pw.length > 200) fail(400, 'Mot de passe trop long');
    const [r] = token.length > 20 ? await db.query(`UPDATE password_resets SET used_at=now() WHERE token_hash=$1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [sha(token)]) : [];
    if (!r) fail(400, 'Lien expiré ou déjà utilisé : redemande un e-mail');
    const [u] = await db.query(`UPDATE users SET pass_hash=$2, no_pass=false, token_v=token_v+1 WHERE id=$1 RETURNING id, token_v`, [r.user_id, await hashPassword(pw)]);
    await db.query('DELETE FROM password_resets WHERE user_id=$1', [r.user_id]);
    res.json({ token: sign(u) });
  });

  /* ---------- delete my account (and everything that is only mine) ---------- */
  app.delete('/api/me', limiter({ windowMs: 15 * 60_000, max: 8 }), auth, async (req, res) => {
    const [u] = await db.query('SELECT pass_hash FROM users WHERE id=$1', [req.user.id]);
    // « Continuer avec Apple »: Apple's own sheet confirms (the same Apple account); on the web, without a password, a typed word does
    const ap = req.body?.identityToken ? await appleClaims(String(req.body.identityToken)) : null;
    if (ap && (!req.user.apple_sub || String(ap.sub) !== req.user.apple_sub)) fail(403, 'Ce n\'est pas le compte Apple de ce profil');
    if (req.user.no_pass) { if (!ap && req.body?.confirm !== 'SUPPRIMER') fail(400, 'Écris SUPPRIMER pour confirmer'); }
    else if (typeof req.body?.password !== 'string' || !(await checkPassword(req.body.password, u.pass_hash))) fail(403, 'Mot de passe incorrect');
    // Apple asks to cut the link with the Apple account; the account is deleted even if Apple doesn't answer
    if (ap && req.body.authorizationCode) await appleRevoke(String(req.body.authorizationCode), { fetchImpl, logger });
    const others = [...await relatedIds(req.user.id)];
    const id = req.user.id;
    await db.tx(async q => {
      await q('DELETE FROM messages WHERE from_user=$1', [id]);
      await q('DELETE FROM message_reactions WHERE user_id=$1', [id]);
      await q('DELETE FROM offers WHERE from_user=$1 OR to_user=$1', [id]);
      await q('DELETE FROM place_alerts WHERE user_id=$1', [id]);
      await q('DELETE FROM location_viewers WHERE user_id=$1 OR viewer_id=$1', [id]);
      await q('DELETE FROM memories WHERE by_user=$1', [id]);
      await q(`DELETE FROM activities WHERE target_kind='user' AND target_id=$1`, [id]);
      await q('DELETE FROM reports WHERE reported=$1', [id]);
      await q('DELETE FROM circles WHERE id IN (SELECT circle_id FROM circle_members WHERE user_id=$1) AND (SELECT COUNT(*) FROM circle_members cm WHERE cm.circle_id=circles.id) <= 1', [id]);
      await q('DELETE FROM users WHERE id=$1', [id]);
    });
    if (req.user.couple_id) notify(req.user.couple_id, { kind: 'profile', by: id });
    notifyUsers(others, { kind: 'friend', by: id });
    res.json({ deleted: true });
  });

  /* ---------- full state for the signed-in user ---------- */
  /* ---------- crashes: grouped by kind + place + message; the admins get a push at the 1st, 10th, 100th time ---------- */
  const admins = () => String(process.env.ADMIN_EMAILS || '').toLowerCase().split(/[,\s]+/).filter(Boolean);
  function isAdmin(user) { return !!user?.email && admins().includes(String(user.email).toLowerCase()); }
  const errUsers = new Map(); // fp -> Set of user ids (since start)
  async function recordError({ kind, place = '', message, stack = '', build = '', ua = '', userId = null }) {
    try {
      const norm = String(message || 'inconnu').replace(/\d+/g, '#').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, 'ID').slice(0, 200);
      const fp = crypto.createHash('sha1').update(`${kind}|${place}|${norm}`).digest('hex').slice(0, 16);
      const set = errUsers.get(fp) || new Set(); if (userId) set.add(userId); errUsers.set(fp, set);
      const [r] = await db.query(`INSERT INTO app_errors(fp,kind,place,message,stack,build,ua,users) VALUES($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (fp) DO UPDATE SET count=app_errors.count+1, last_at=now(), stack=EXCLUDED.stack, build=EXCLUDED.build, ua=EXCLUDED.ua, users=GREATEST(app_errors.users, EXCLUDED.users)
        RETURNING count`, [fp, kind, String(place).slice(0, 60), String(message || 'inconnu').slice(0, 400), String(stack).slice(0, 2000), String(build).slice(0, 40), String(ua).slice(0, 200), set.size]);
      if (push && [1, 10, 100, 1000].includes(r.count) && admins().length) {
        const ids = await db.query('SELECT id FROM users WHERE lower(email) = ANY($1)', [admins()]);
        for (const a of ids) push.sendTo(a.id, { title: r.count === 1 ? `⚠️ Balisou : nouveau bug (${kind === 'server' ? 'serveur' : 'téléphone'})` : `⚠️ Balisou : ce bug est arrivé ${r.count} fois`, body: `${place ? `${place} · ` : ''}${String(message).slice(0, 120)}`, kind: 'admin_error', id: fp }).catch(() => {});
      }
    } catch { /* never fail because of the reporter */ }
  }
  app.locals.recordError = recordError;
  const adminOnly = (req, res, next) => (isAdmin(req.user) ? next() : next(new HttpError(404, 'Introuvable')));
  app.get('/api/admin/health', auth, adminOnly, async (req, res) => {
    const errors = await db.query('SELECT * FROM app_errors ORDER BY last_at DESC LIMIT 60');
    const [u] = await db.query(`SELECT count(*)::int AS users, count(*) FILTER (WHERE seen_at > now() - interval '1 day')::int AS day, count(*) FILTER (WHERE seen_at > now() - interval '7 days')::int AS week FROM users`);
    const [m] = await db.query(`SELECT count(*)::int AS missions, count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS week FROM missions`);
    res.json({ users: u, missions: m, uptime: Math.round(process.uptime()), errors: errors.map(e => ({ fp: e.fp, kind: e.kind, place: e.place, message: e.message, stack: e.stack, build: e.build, ua: e.ua, count: e.count, users: e.users, firstAt: e.first_at, lastAt: e.last_at })) });
  });
  /* ---------- painted card illustrations: an image AI (Pollinations, free, no key) paints each card once, on the server ---------- */
  const ART_URL = process.env.ART_URL || 'https://image.pollinations.ai/prompt/';
  const art = { ids: null, running: false, done: 0, failed: 0, last: null, error: null };
  const artIds = async () => {
    if (!art.ids) { const rows = await db.query('SELECT id, at FROM card_art'); art.ids = new Set(rows.map(r => r.id)); art.ver = new Map(rows.map(r => [r.id, Math.floor(+new Date(r.at) / 1000).toString(36)])); }
    return art.ids;
  };
  const cfOn = () => !!(process.env.CF_ACCOUNT_ID && process.env.CF_AI_TOKEN) && !(art.cfUntil > Date.now());
  const nextUtcMidnight = () => { const d = new Date(); d.setUTCHours(24, 2, 0, 0); return +d; };
  async function cfPaint(ap) {
    const model = process.env.CF_MODEL || 'flux-2-klein-4b';
    const form = new FormData();
    form.append('prompt', ap.prompt.slice(0, 2048));
    form.append('width', '704'); form.append('height', '1024');
    form.append('seed', String(ap.seed));
    const r = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/${model}`, {
      method: 'POST', body: form, headers: { authorization: `Bearer ${process.env.CF_AI_TOKEN}` }, signal: AbortSignal.timeout(180_000),
    }).catch(e => ({ ok: false, status: e.name, text: async () => '' }));
    const txt = await r.text();
    if (!r.ok) {
      // the free daily allowance (10 000 neurons) is spent: Cloudflare answers 429 / error 4006
      if (/4006|neurons|daily free allocation/i.test(txt)) throw new Error(`quota cloudflare ${r.status} ${txt.slice(0, 140)}`);
      // a 429 without those words is « too many at once »: wait a few minutes, not the whole day
      if (r.status === 429) throw new Error(`busy cloudflare ${txt.slice(0, 160)}`);
      throw new Error(`cloudflare ${r.status} ${txt.slice(0, 160)}`);
    }
    let b64 = null; try { const j = JSON.parse(txt); b64 = j.result?.image || j.image; } catch { /* below */ }
    if (!b64) throw new Error(`cloudflare réponse ${txt.slice(0, 120)}`);
    let buf = Buffer.from(b64, 'base64'), mime = buf[0] === 0x89 ? 'image/png' : buf[0] === 0xff ? 'image/jpeg' : buf.slice(8, 12).toString() === 'WEBP' ? 'image/webp' : '';
    if (mime === 'image/png') { buf = Buffer.from(toJpeg(buf, mime)); mime = 'image/jpeg'; }
    if (!mime || buf.length < 8000) throw new Error(`cloudflare image ${mime} ${buf.length}`);
    return { mime, buf, src: `cloudflare ${model}` };
  }
  async function paintOne(id) {
    const ap = artPrompt(id);
    if (!ap) return false;
    // Cloudflare Workers AI (free daily allowance, FLUX.2 klein) first; once its allowance is spent for the day, Pollinations
    let got = null;
    if (cfOn()) {
      try { got = await cfPaint(ap); } catch (e) {
        if (/^busy/.test(e.message)) { art.cfUntil = Date.now() + 5 * 60e3; logger.log?.(`illustrations : Cloudflare occupé (${e.message.slice(0, 120)}), reprise dans 5 min`); throw e; }
        if (!/quota/.test(e.message)) throw e;
        art.cfUntil = nextUtcMidnight(); logger.log?.(`illustrations : crédit Cloudflare du jour épuisé (${e.message.slice(0, 160)}), Pollinations jusqu'à ${new Date(art.cfUntil).toISOString()}`);
      }
    }
    if (got) return storeArt(id, ap, got.mime, got.buf, got.src);
    // with a (free) Pollinations key: the new gateway; without one: the old open endpoint
    // ART_ANON=1: the open endpoint even with a key (when the key's free credit is spent)
    const key = process.env.ART_ANON === '1' ? '' : process.env.ART_KEY, model = process.env.ART_ANON === '1' ? 'flux' : process.env.ART_MODEL || (key ? 'flux' : '');
    const base = key ? (process.env.ART_URL || 'https://gen.pollinations.ai/image/') : ART_URL;
    const [pw, ph] = process.env.ART_ANON === '1' ? [704, 1024] : [512, 720];
    const url = `${base}${encodeURIComponent(ap.prompt)}?width=${pw}&height=${ph}&seed=${ap.seed}${model ? `&model=${model}` : ''}&nologo=true&private=true&enhance=false`;
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(180_000), headers: { accept: 'image/*', ...(key ? { authorization: `Bearer ${key}` } : {}) } }).catch(e => ({ ok: false, status: e.name }));
    if (!r.ok) throw new Error(`image ${r.status}`);
    const mime = (r.headers.get('content-type') || '').split(';')[0];
    if (!/^image\/(jpeg|png|webp)$/.test(mime)) throw new Error(`type ${mime}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 8000 || buf.length > 3_000_000) throw new Error(`taille ${buf.length}`);
    return storeArt(id, ap, mime, buf, 'pollinations');
  }
  async function storeArt(id, ap, mime, buf, src) {
    const small = mime === 'image/jpeg' ? thumbOf(buf) : null;
    await db.query('INSERT INTO card_art(id, mime, data, prompt, small) VALUES($1,$2,$3,$4,$5) ON CONFLICT (id) DO UPDATE SET mime=EXCLUDED.mime, data=EXCLUDED.data, prompt=EXCLUDED.prompt, small=EXCLUDED.small, at=now()', [id, mime, buf, ap.prompt, small]);
    artMem.delete(id);
    (await artIds()).add(id); art.ver.set(id, Math.floor(Date.now() / 1000).toString(36));
    logger.log?.(`illustration peinte : ${id} (${Math.round(buf.length / 1024)} Ko, ${src})`);
    if (process.env.ART_DUMP === '1') dumpArt(id, buf);
    return true;
  }
  // paintings made in Figma (finer than the free service): server/art-import.json lists { id, url }; each one is fetched
  // once from Figma, turned into a 704 px wide jpeg, and the free painter never paints over it
  function toJpeg(buf, mime, width = 704) {
    const im = mime === 'image/png' ? PNG.sync.read(buf) : jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 128 });
    const w = Math.min(width, im.width), h = Math.round(im.height * w / im.width), out = Buffer.alloc(w * h * 4), sx = im.width / w, sy = im.height / h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // the mean of the source pixels under this one (a clean downscale)
      const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx)), y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
      for (let c = 0; c < 3; c++) {
        let t = 0, n = 0;
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { t += im.data[(j * im.width + i) * 4 + c]; n++; }
        out[(y * w + x) * 4 + c] = t / n;
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
    return jpeg.encode({ data: out, width: w, height: h }, 86).data;
  }
  const IMPORT_FILE = new URL('./art-import.json', import.meta.url);
  async function importArt() {
    if (!existsSync(IMPORT_FILE)) return 0;
    let list = [];
    try { list = JSON.parse(readFileSync(IMPORT_FILE, 'utf8')); } catch { return 0; }
    const done = new Map((await db.query("SELECT id, prompt FROM card_art WHERE prompt LIKE 'figma:%'")).map(r => [r.id, r.prompt]));
    let n = 0;
    for (const { id, url, file } of list) {
      if (file) { // a painting shipped with the code (server/art-files/<id>.jpg), made for free elsewhere
        if (!artPrompt(id) || !/^[a-z0-9-]+\.jpg$/.test(file) || done.get(id) === `figma:file:${file}`) continue;
        try {
          const buf = readFileSync(new URL(`./art-files/${file}`, import.meta.url));
          await db.query('INSERT INTO card_art(id, mime, data, prompt, small) VALUES($1,$2,$3,$4,$5) ON CONFLICT (id) DO UPDATE SET mime=EXCLUDED.mime, data=EXCLUDED.data, prompt=EXCLUDED.prompt, small=EXCLUDED.small, at=now()', [id, 'image/jpeg', buf, `figma:file:${file}`, thumbOf(buf)]);
          artMem.delete(id); artMem.delete(`${id}@s`);
          (await artIds()).add(id); art.ver.set(id, Math.floor(Date.now() / 1000).toString(36));
          n++; logger.log?.(`illustration importée : ${id} (${Math.round(buf.length / 1024)} Ko)`);
        } catch (e) { logger.log?.(`illustration ${id} non importée : ${e.message}`); }
        continue;
      }
      if (!artPrompt(id) || done.get(id) === `figma:${url}`) continue;
      try {
        const u = new URL(url);
        if (u.protocol !== 'https:' || !/(^|\.)figma\.com$/.test(u.hostname)) throw new Error('adresse refusée');
        const r = await fetchImpl(url, { signal: AbortSignal.timeout(60_000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const mime = (r.headers.get('content-type') || '').split(';')[0];
        if (!/^image\/(png|jpeg)$/.test(mime)) throw new Error(`type ${mime}`);
        const raw = Buffer.from(await r.arrayBuffer());
        if (raw.length > 25e6) throw new Error('trop lourde');
        const buf = toJpeg(raw, mime);
        await db.query('INSERT INTO card_art(id, mime, data, prompt, small) VALUES($1,$2,$3,$4,$5) ON CONFLICT (id) DO UPDATE SET mime=EXCLUDED.mime, data=EXCLUDED.data, prompt=EXCLUDED.prompt, small=EXCLUDED.small, at=now()', [id, 'image/jpeg', buf, `figma:${url}`, thumbOf(buf)]);
        artMem.delete(id); artMem.delete(`${id}@s`);
        (await artIds()).add(id); art.ver.set(id, Math.floor(Date.now() / 1000).toString(36));
        n++; logger.log?.(`illustration Figma importée : ${id} (${Math.round(buf.length / 1024)} Ko)`);
        await new Promise(w => setTimeout(w, 200));
      } catch (e) { logger.warn?.(`import Figma raté : ${id}: ${e.message}`); }
    }
    return n;
  }
  if (!process.env.NODE_TEST_CONTEXT) setTimeout(() => importArt().catch(e => logger.warn?.(`import Figma : ${e.message}`)), 5000).unref?.();

  // to look at the paintings from the team's tools: the image written in the logs, in pieces (only when ART_DUMP=1)
  // a small copy of a painting (half size, lighter jpeg) for the binder pages and the logs
  function thumbOf(buf, f = 2, q = 68) {
    try {
      const im = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 64 });
      const w = Math.floor(im.width / f), h = Math.floor(im.height / f), out = Buffer.alloc(w * h * 4), n = f * f;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
        let t = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) t += im.data[((y * f + j) * im.width + x * f + i) * 4 + c];
        out[(y * w + x) * 4 + c] = t / n;
      }
      return jpeg.encode({ data: out, width: w, height: h }, q).data;
    } catch { return null; }
  }
  function dumpArt(id, full) {
    const buf = process.env.ART_DUMP_SMALL === '1' ? (thumbOf(full) || full) : full;
    const b = buf.toString('base64'), n = Math.ceil(b.length / 3500);
    for (let i = 0; i < n; i++) logger.log?.(`ARTDUMP ${id} ${i + 1}/${n} ${b.slice(i * 3500, (i + 1) * 3500)}`);
  }
  // the sagas first (chapter order), then the base cards; one at a time, gently (the free service limits the pace)
  async function artJob({ only = null, delay = Number(process.env.ART_DELAY || 4000) } = {}) {
    if (art.running) return;
    art.running = true; art.error = null;
    try {
      const have = await artIds();
      const order = [...ALL_PIECES.filter(p => p.futur), ...ALL_PIECES.filter(p => !p.futur)].map(p => p.id);
      const list = only || order;
      if (process.env.ART_DUMP === '1') for (const id of list.filter(x => have.has(x))) { const [r] = await db.query('SELECT data FROM card_art WHERE id=$1', [id]); if (r) dumpArt(id, r.data); }
      // ART_REPAINT_BEFORE: the paintings older than this date are made again (a better model, say)
      const before = process.env.ART_REPAINT_BEFORE ? new Date(process.env.ART_REPAINT_BEFORE) : null;
      const old = before && !Number.isNaN(+before) ? new Set((await db.query('SELECT id FROM card_art WHERE at < $1', [before.toISOString()])).map(r => r.id)) : new Set();
      const fig = new Set((await db.query("SELECT id FROM card_art WHERE prompt LIKE 'figma:%'")).map(r => r.id));
      let todo = list.filter(id => !fig.has(id) && (!have.has(id) || old.has(id)));
      // the free service answers 402 when it is busy: wait a good while, and come back later for the cards it refused
      const busy = e => /402|429/.test(e.message);
      // 402 again and again: the free daily allowance is spent; wait for it to come back (the service says when), then go on
      let in402 = 0;
      const waitRefill = async () => {
        let until = Date.now() + 60 * 60_000;
        try {
          const r = await fetchImpl('https://gen.pollinations.ai/account/profile', { headers: { authorization: `Bearer ${process.env.ART_KEY}` }, signal: AbortSignal.timeout(20_000) });
          const t = r.ok ? Date.parse((await r.json()).nextResetAt) : NaN;
          if (t > Date.now()) until = Math.min(t + 60_000, Date.now() + 24 * 3600_000);
        } catch { /* keep the hour */ }
        art.paused = new Date(until).toISOString();
        logger.log?.(`illustrations : crédit gratuit épuisé, reprise vers ${art.paused}`);
        await new Promise(w => setTimeout(w, until - Date.now()));
        art.paused = null; in402 = 0;
      };
      for (let pass = 0; pass < 40 && todo.length; pass++) {
        const missed = [];
        for (const id of todo) {
          let ok = false;
          for (let k = 0; k < 2 && !ok; k++) {
            try { ok = await paintOne(id); art.done++; art.last = id; in402 = 0; } catch (e) {
              art.error = `${id}: ${e.message}`; logger.warn?.(`illustration ratée : ${art.error}`);
              if (/402/.test(e.message) && ++in402 >= 6 && process.env.ART_KEY && process.env.ART_ANON !== '1' && !cfOn()) { await waitRefill(); continue; }
              await new Promise(w => setTimeout(w, busy(e) ? Math.max(delay * 5, 30_000) * (k + 1) : delay * (k + 2)));
            }
          }
          if (!ok) missed.push(id);
          await new Promise(w => setTimeout(w, delay));
        }
        todo = missed;
        if (todo.length) { logger.log?.(`illustrations : ${todo.length} à reprendre (passage ${pass + 2})`); await new Promise(w => setTimeout(w, Math.max(delay * 20, 120_000))); }
      }
      art.failed += todo.length;
    } finally { art.running = false; logger.log?.(`illustrations : ${art.done} peintes, ${art.failed} ratées`); }
  }
  // ART_ONLY: ids separated by commas; « f-glitch-* » means every card of that saga, « sagas » every saga card, « base » the other cards
  const expandIds = txt => txt.split(',').map(x => x.trim()).filter(Boolean).flatMap(x => {
    const all = [...ALL_PIECES.filter(p => p.futur), ...ALL_PIECES.filter(p => !p.futur)].map(p => p.id);
    if (x === 'sagas') return all.filter(id => id.startsWith('f-'));
    if (x === 'base') return all.filter(id => !id.startsWith('f-'));
    if (x === 'events') return [...TEASER.cards.map(c => c.id), ...EVENTS.flatMap(e => e.cards.map(c => c.id))];
    if (x === 'voyages') return PLACES.map(p => p.id);
    if (x === 'pets') return SPECIES.flatMap(sp => [1, 2, 3, 4].map(st => `p-${sp.id}-${st}`));
    return x.endsWith('*') ? all.filter(id => id.startsWith(x.slice(0, -1))) : [x];
  });
  if (process.env.ART_AUTOGEN === '1') setTimeout(() => artJob({ only: process.env.ART_ONLY ? expandIds(process.env.ART_ONLY) : null }).catch(e => logger.warn?.(`illustrations : ${e.message}`)), 30_000);
  app.get('/api/card-art', async (req, res) => { res.set('cache-control', 'public, max-age=300'); const ids = [...(await artIds())]; res.json({ ids, v: Object.fromEntries(ids.map(id => [id, art.ver.get(id) || '0'])) }); });
  // the paintings are served from memory once read (the binder asks for many at once), the small copy for the little cards
  const artMem = new Map(); let artMemSize = 0;
  const memGet = async (id, small) => {
    const k = `${id}${small ? '@s' : ''}`;
    if (artMem.has(k)) { const v = artMem.get(k); artMem.delete(k); artMem.set(k, v); return v; }
    const [r] = await db.query(`SELECT mime, ${small ? 'COALESCE(small, data) AS data, small IS NOT NULL AS sm' : 'data'} FROM card_art WHERE id=$1`, [id]);
    if (!r) return null;
    let data = r.data, mime = r.mime;
    if (small && !r.sm && mime === 'image/jpeg') { const t = thumbOf(r.data); if (t) { data = t; db.query('UPDATE card_art SET small=$2 WHERE id=$1', [id, t]).catch(() => {}); } }
    const v = { mime, data: Buffer.from(data) };
    artMem.set(k, v); artMemSize += v.data.length;
    for (const key of artMem.keys()) { if (artMemSize < 60e6) break; artMemSize -= artMem.get(key).data.length; artMem.delete(key); }
    return v;
  };
  app.get('/api/card-art/:id', async (req, res) => {
    const v = await memGet(String(req.params.id), req.query.s === '1');
    if (!v) return res.status(404).json({ error: 'Pas encore peinte' });
    res.set('cache-control', 'public, max-age=31536000, immutable').type(v.mime).send(v.data);
  });
  // the small copies made once for the paintings made before them (in the background, gently)
  setTimeout(async () => {
    try {
      const rows = await db.query("SELECT id FROM card_art WHERE small IS NULL AND mime='image/jpeg'");
      for (const { id } of rows) { await memGet(id, true); artMem.delete(`${id}@s`); await new Promise(w => setTimeout(w, 50)); }
      if (rows.length) logger.log?.(`illustrations : ${rows.length} petites copies faites`);
    } catch (e) { logger.warn?.(`petites copies : ${e.message}`); }
  }, 20_000).unref?.();
  app.get('/api/admin/art', auth, adminOnly, async (req, res) => res.json({ have: (await artIds()).size, total: ALL_PIECES.length, running: art.running, paused: art.paused || null, done: art.done, failed: art.failed, last: art.last, error: art.error }));
  app.post('/api/admin/art/start', auth, adminOnly, async (req, res) => {
    const only = Array.isArray(req.body?.ids) ? req.body.ids.map(String).filter(id => artPrompt(id)).slice(0, 600) : null;
    artJob({ only }).catch(e => logger.warn?.(`illustrations : ${e.message}`));
    res.json({ started: true });
  });

  // admins: every card of the collection in their own binder (to look at them all), marked as seen
  app.post('/api/admin/unlock-cards', auth, adminOnly, async (req, res) => {
    const ids = ALL_PIECES.map(p => p.id);
    await db.query(`INSERT INTO collection_found(user_id, piece, seen) SELECT $1, x, true FROM unnest($2::text[]) AS x ON CONFLICT DO NOTHING`, [req.user.id, ids]);
    await db.query('UPDATE collection_found SET seen=true WHERE user_id=$1', [req.user.id]);
    colCache.delete(req.user.id);
    res.json({ ok: true, total: ids.length });
  });
  app.delete('/api/admin/errors/:fp', auth, adminOnly, async (req, res) => { await db.query('DELETE FROM app_errors WHERE fp=$1', [req.params.fp]); res.json({ ok: true }); });

  async function stateFor(user) {
    const me = { admin: isAdmin(user) || undefined, ...(user.no_pass ? { noPass: true } : {}), ...(user.apple_sub ? { apple: true } : {}), id: user.id, email: user.email, name: user.name, slot: user.slot, avatarId: user.avatar_id || null, shareLocation: !!user.share_loc, locationWith: await locViewers(user),
      gender: user.gender || '', placeAlerts: user.place_alerts !== false, shareBattery: user.share_battery !== false,
      sosContacts: JSON.parse(user.sos_contacts || 'null'), birthDate: user.birth_date ? user.birth_date.slice(5) : null, birthYear: user.birth_year || null, minAge: MIN_AGE, tier: (await loyaltyOf(user.id)).tier, owned: [...(await ownedOf(user.id))], ...(minorOf(user) ? { minor: true } : {}),
      trail: trailOf(user.trail) ? user.trail : null, look: lookOf(user),
      pay: { revolut: user.pay_revolut || '', paypal: user.pay_paypal || '' } };
    // every mission I gave or received, with my couple or my friends
    const myMissions = async () => {
      const rows = await db.query('SELECT * FROM missions WHERE from_user=$1 OR to_user=$1 ORDER BY created_at DESC LIMIT 500', [user.id]);
      const ids = rows.map(r => r.id);
      const reacts = ids.length ? await db.query('SELECT * FROM reactions WHERE mission_id = ANY($1)', [ids]) : [];
      const by = {};
      for (const r of reacts) (by[r.mission_id] ||= []).push({ user: r.user_id, emoji: r.emoji, note: r.note, at: iso(r.created_at) });
      const people = new Set([user.id]);
      for (const r of rows) { people.add(r.from_user); people.add(r.to_user); }
      const balances = {};
      for (const id of people) balances[id] = await balanceOf(db.query, id);
      return { missions: rows.map(m => ({ ...missionFor(m, user.id), reactions: by[m.id] || [] })), balances };
    };
    if (!user.couple_id) {
      const circle = await circleFor(user, null);
      const { missions, balances } = await myMissions();
      const [u] = await db.query('SELECT avatar_id FROM users WHERE id=$1', [user.id]);
      me.avatarId = u?.avatar_id || null;
      return { me, couple: null, partner: null, missions, rewards: [], purchases: [], balances, wallet: { pots: {}, incoming: {}, tx: [] }, dates: [], offers: [], circle, chat: { unread: circle.unread }, challenge: null, moods: {} };
    }
    const cid = user.couple_id;
    const [[couple], members, mine, rewards, purchases, txs] = await Promise.all([
      db.query("SELECT id, code, goal_title, goal_target, accent, to_char(together_since, 'YYYY-MM-DD') AS together_since FROM couples WHERE id=$1", [cid]),
      db.query('SELECT id, name, slot, avatar_id, tier, share_loc, loc_lat, loc_lng, loc_acc, loc_heading, loc_at, driving_at, pay_revolut, pay_paypal, seen_at, battery, battery_charging, battery_at, share_battery, birth_date, paused_until, status_emoji, status_text, status_until, title, trail, avatar_look FROM users WHERE couple_id=$1', [cid]),
      myMissions(),
      db.query('SELECT * FROM rewards WHERE couple_id=$1 AND active ORDER BY cost', [cid]),
      db.query('SELECT * FROM purchases WHERE couple_id=$1 ORDER BY created_at DESC LIMIT 200', [cid]),
      db.query(`SELECT * FROM wallet_tx WHERE couple_id=$1 ORDER BY (status='pending') DESC, created_at DESC, id LIMIT 150`, [cid]),
    ]);
    const [reacts, dates, moods, offers] = await Promise.all([
      Promise.resolve([]),
      db.query(`SELECT * FROM dates WHERE couple_id=$1 AND (status IN ('pending','accepted') AND at > now() - interval '6 hours' OR created_at > now() - interval '60 days') ORDER BY at LIMIT 60`, [cid]),
      db.query(`SELECT DISTINCT ON (user_id) * FROM moods WHERE couple_id=$1 ORDER BY user_id, day DESC`, [cid]),
      db.query(`SELECT * FROM offers WHERE couple_id=$1 AND created_at > now() - interval '24 hours' ORDER BY created_at DESC LIMIT 30`, [cid]),
    ]);
    const byMission = {};
    for (const r of reacts) (byMission[r.mission_id] ||= []).push({ user: r.user_id, emoji: r.emoji, note: r.note, at: iso(r.created_at) });
    const other = members.find(m => m.id !== user.id);
    if (other && await locRefused(other.id, user.id)) Object.assign(other, { share_loc: false }); // not shared with me: as if it were off
    const pub = m => (m ? {
      id: m.id, name: m.name, slot: m.slot, avatarId: m.avatar_id || null, tier: m.tier || 'bronze', sharing: !!m.share_loc,
      location: m.share_loc && !pausedNow(m) && m.loc_at && Date.now() - new Date(m.loc_at).getTime() < LOC_TTL ? mapLoc(m) : null,
      battery: batteryOf(m), status: statusOf(m), ...(titleOf(m.title) ? { title: titleOf(m.title).name } : {}),
      ...(m.share_loc && !pausedNow(m) && isDriving(m) ? { driving: true } : {}), ...(trailOf(m.trail) ? { trail: m.trail } : {}), look: lookOf(m),
      pay: { revolut: m.pay_revolut || '', paypal: m.pay_paypal || '' },
      online: isOnline(m.id), seenAt: seen.has(m.id) ? new Date(seen.get(m.id)).toISOString() : iso(m.seen_at) || null,
      birthday: m.birth_date ? m.birth_date.slice(5) : null, // day and month only: the year (age) stays private
    } : null);
    const partner0 = pub(members.find(m => m.id !== user.id));
    const nicks = new Map((await db.query('SELECT target, name FROM nicknames WHERE owner=$1', [user.id])).map(r => [r.target, r.name]));
    const partner = partner0 && nicks.has(partner0.id) ? { ...partner0, name: nicks.get(partner0.id), realName: partner0.name } : partner0;
    const circle = await circleFor(user, partner);
    const meRow = members.find(m => m.id === user.id);
    me.avatarId = meRow?.avatar_id || null;
    const balances = { ...mine.balances };
    const pots = {}, incoming = {};
    for (const m of members) {
      balances[m.id] = await balanceOf(db.query, m.id);
      pots[m.id] = await potOf(db.query, m.id);
      const [p] = await db.query(`SELECT COALESCE(SUM(amount_cents),0) AS n FROM wallet_tx WHERE owner=$1 AND kind='credit' AND status='pending'`, [m.id]);
      incoming[m.id] = Number(p.n);
    }
    return {
      me, partner,
      couple: { id: couple.id, code: couple.code, goalTitle: couple.goal_title || '', goalTarget: couple.goal_target || 0, accent: couple.accent || 'rose',
        togetherSince: couple.together_since || null },
      missions: mine.missions,
      dates: dates.map(mapDate),
      offers: offers.map(mapOffer),
      circle, chat: { unread: circle.unread },
      moods: Object.fromEntries(moods.map(m => [m.user_id, { mood: m.mood, note: m.note, day: m.day, missionId: m.mission_id || null, at: iso(m.created_at) }])),
      challenge: (() => { const day = dayKey(localNow(user.tz)); return { ...challengeFor(cid, day), day }; })(), rewards: rewards.map(mapReward), purchases: purchases.map(mapPurchase), balances,
      wallet: { pots, incoming, tx: txs.map(mapTx) },
    };
  }

  app.get('/api/state', auth, async (req, res) => res.json(await stateFor(req.user)));

  app.patch('/api/me', auth, async (req, res) => {
    const b = req.body || {};
    if (b.name === undefined && b.shareLocation === undefined && b.payRevolut === undefined && b.payPaypal === undefined && b.tz === undefined
      && b.gender === undefined && b.placeAlerts === undefined && b.shareBattery === undefined && b.birthDate === undefined && b.birthYear === undefined) fail(400, 'Rien à modifier');
    if (b.birthDate !== undefined) {
      const birth = birthDate(b.birthDate);
      if (!birth) fail(400, 'Date de naissance invalide');
      await db.query('UPDATE users SET birth_date=$1 WHERE id=$2', [birth, req.user.id]);
    }
    if (b.birthYear !== undefined) {
      const year = birthYear(b.birthYear);
      const [u] = await db.query('SELECT birth_date FROM users WHERE id=$1', [req.user.id]);
      if (ageOf(year, u?.birth_date ? u.birth_date.slice(5) : '12-31') < MIN_AGE) tooYoung();
      await db.query('UPDATE users SET birth_year=$1 WHERE id=$2', [year, req.user.id]);
    }
    if (b.shareBattery !== undefined) {
      if (typeof b.shareBattery !== 'boolean') fail(400, 'Valeur invalide');
      await db.query(`UPDATE users SET share_battery=$1${b.shareBattery ? '' : ', battery=NULL, battery_at=NULL'} WHERE id=$2`, [b.shareBattery, req.user.id]);
    }
    if (b.gender !== undefined) {
      if (![null, '', 'f', 'm'].includes(b.gender)) fail(400, 'Valeur invalide');
      await db.query('UPDATE users SET gender=$1 WHERE id=$2', [b.gender || null, req.user.id]);
    }
    if (b.placeAlerts !== undefined) {
      if (typeof b.placeAlerts !== 'boolean') fail(400, 'Valeur invalide');
      await db.query('UPDATE users SET place_alerts=$1 WHERE id=$2', [b.placeAlerts, req.user.id]);
    }
    if (b.tz !== undefined) { // time zone of the phone, for the Sunday-evening recap
      const tz = String(b.tz);
      try { if (tz.length > 60) throw 0; new Intl.DateTimeFormat('fr', { timeZone: tz }); } catch { fail(400, 'Fuseau horaire invalide'); }
      await db.query('UPDATE users SET tz=$1 WHERE id=$2', [tz, req.user.id]);
      if (b.name === undefined && b.shareLocation === undefined && b.payRevolut === undefined && b.payPaypal === undefined && b.gender === undefined && b.placeAlerts === undefined && b.birthDate === undefined && b.birthYear === undefined) return res.json({ ok: true });
    }
    if (b.payRevolut !== undefined) await db.query('UPDATE users SET pay_revolut=$1 WHERE id=$2', [payHandle(b.payRevolut, 'revolut.me'), req.user.id]);
    if (b.payPaypal !== undefined) await db.query('UPDATE users SET pay_paypal=$1 WHERE id=$2', [payHandle(b.payPaypal, 'paypal.me'), req.user.id]);
    if (b.name !== undefined) await db.query('UPDATE users SET name=$1 WHERE id=$2', [nameText(b.name, 'Prénom', 24), req.user.id]);
    if (b.shareLocation !== undefined) {
      if (typeof b.shareLocation !== 'boolean') fail(400, 'Valeur invalide');
      // turning sharing off also forgets the last known position
      await db.query(`UPDATE users SET share_loc=$1${b.shareLocation ? '' : ', loc_lat=NULL, loc_lng=NULL, loc_acc=NULL, loc_heading=NULL, loc_at=NULL, dwell_since=NULL, dwell_done=false'} WHERE id=$2`, [b.shareLocation, req.user.id]);
    }
    if (req.user.couple_id) notify(req.user.couple_id, { kind: 'profile', by: req.user.id });
    if (b.shareLocation === false) notifyUsers(await locViewers(req.user), { kind: 'location', by: req.user.id, location: null });
    res.json({ ok: true });
  });

  /* ---------- who sees my live position ---------- */
  const locPeople = async user => {
    const [partner] = user.couple_id ? await db.query('SELECT id, name, avatar_id FROM users WHERE couple_id=$1 AND id<>$2', [user.couple_id, user.id]) : [];
    const friends = await db.query(`SELECT u.id, u.name, u.avatar_id FROM friendships f JOIN users u ON u.id = CASE WHEN f.user_a=$1 THEN f.user_b ELSE f.user_a END WHERE f.user_a=$1 OR f.user_b=$1 ORDER BY u.name`, [user.id]);
    const nicks = new Map((await db.query('SELECT target, name FROM nicknames WHERE owner=$1', [user.id])).map(r => [r.target, r.name]));
    const yes = new Set(await locViewers(user));
    const one = (u, relation) => ({ id: u.id, name: nicks.get(u.id) || u.name, avatarId: u.avatar_id || null, relation, allow: yes.has(u.id) });
    return [...(partner ? [one(partner, 'couple')] : []), ...friends.filter(f => f.id !== partner?.id).map(f => one(f, 'friend'))];
  };
  app.get('/api/location/viewers', auth, async (req, res) => res.json({ people: await locPeople(req.user) }));
  app.put('/api/location/viewers', auth, async (req, res) => {
    const id = String(req.body?.id || ''), allow = req.body?.allow;
    if (typeof allow !== 'boolean') fail(400, 'Valeur invalide');
    if (!(await locPeople(req.user)).some(p => p.id === id)) fail(404, 'Personne introuvable');
    await db.query('INSERT INTO location_viewers(user_id, viewer_id, allow) VALUES($1,$2,$3) ON CONFLICT (user_id, viewer_id) DO UPDATE SET allow=EXCLUDED.allow, at=now()', [req.user.id, id, allow]);
    // hidden at once on their screen, or shown at their next refresh (asked now); no notification either way
    notifyUsers([id], allow ? { kind: 'status', by: req.user.id } : { kind: 'location', by: req.user.id, location: null });
    res.json({ people: await locPeople(req.user) });
  });

  /* ---------- "je rentre": a trip shared with chosen people, live arrival time, "bien arrivé·e" ---------- */
  const SPEED = { walk: 1.35, bike: 4.2, car: 8.5, transit: 6, taxi: 8.5 }; // m/s in town
  const ROUTE = 1.3; // roads are longer than a straight line
  const ARRIVE_M = 120;
  const etaFor = (dist, mode, speed) => new Date(Date.now() + (dist * ROUTE) / Math.max(speed || 0, SPEED[mode] * 0.5) * 1000);
  const hhmmIn = (d, tz) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: tz || 'Europe/Nicosia' });
  const kmTxt = m => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
  const arrivedWord = u => (u.gender === 'f' ? 'arrivée' : u.gender === 'm' ? 'arrivé' : 'arrivé·e');
  const MAX_ACC = 100; // a GPS fix less precise than this never confirms an arrival
  const LOST_MS = 5 * 60_000; // no position for 5 min: the owner is asked to reopen Balisou
  const mapTrip = (t, me) => ({ id: t.id, by: t.user_id, dest: { name: t.dest_name, lat: t.dest_lat, lng: t.dest_lng }, mode: t.mode, status: t.status,
    etaAt: iso(t.eta_at), dist: t.dist_m, startedAt: iso(t.started_at), endedAt: iso(t.ended_at), at: iso(t.last_at), lost: !!t.warned_at && t.status === 'active',
    pos: t.status === 'active' && t.last_lat != null ? { lat: t.last_lat, lng: t.last_lng } : null,
    ...(t.user_id === me ? { watchers: JSON.parse(t.watchers || '[]') } : {}) });
  // who may be told: my partner, my friends, the people of my circles
  async function audience(user, people = [], circles = []) {
    const partner = user.couple_id ? await partnerOf(db.query, user) : null;
    const ok = new Set([...(await relatedIds(user.id)), ...(partner ? [partner.id] : [])]);
    const ids = new Set();
    for (const id of (Array.isArray(people) ? people : []).map(String)) { if (!ok.has(id)) fail(403, 'Tu ne peux prévenir que tes proches'); ids.add(id); }
    for (const cid of (Array.isArray(circles) ? circles : []).map(String)) {
      const m = await circleIds(cid);
      if (!m.includes(user.id)) fail(404, 'Cercle introuvable');
      m.forEach(id => id !== user.id && ids.add(id));
    }
    return [...ids].slice(0, 60);
  }
  app.put('/api/me/home', auth, async (req, res) => {
    if (req.body?.clear) { await db.query('UPDATE users SET home_lat=NULL, home_lng=NULL WHERE id=$1', [req.user.id]); return res.json({ home: null }); }
    const lat = coord(req.body?.lat, 'Latitude', 90), lng = coord(req.body?.lng, 'Longitude', 180);
    await db.query('UPDATE users SET home_lat=$2, home_lng=$3 WHERE id=$1', [req.user.id, lat, lng]);
    // the favourite zone "Maison" follows (it is the same home); where the person is will be known at the next position
    const moved = await db.query(`UPDATE zones SET lat=$2, lng=$3, inside=NULL, changed_at=NULL WHERE user_id=$1 AND kind='maison' RETURNING people`, [req.user.id, lat, lng]);
    if (moved.length) notifyUsers([req.user.id, ...moved.flatMap(z => JSON.parse(z.people || '[]'))], { kind: 'zone', by: req.user.id }, null);
    res.json({ home: { lat, lng } });
  });
  app.post('/api/trips', auth, async (req, res) => {
    const b = req.body || {};
    const mode = SPEED[b.mode] ? b.mode : 'car';
    let dest;
    if (b.dest === 'home') {
      const [u] = await db.query('SELECT home_lat, home_lng FROM users WHERE id=$1', [req.user.id]);
      if (u.home_lat == null) fail(400, 'Définis d\'abord ta maison');
      dest = { name: 'Maison', lat: u.home_lat, lng: u.home_lng };
    } else dest = { name: text(b.dest?.name, 'Destination', 1, 80), lat: coord(b.dest?.lat, 'Latitude', 90), lng: coord(b.dest?.lng, 'Longitude', 180) };
    const watchers = await audience(req.user, b.people, b.circles);
    if (!watchers.length) fail(400, 'Choisis qui prévenir');
    let from = null;
    if (b.from) from = { lat: coord(b.from.lat, 'Latitude', 90), lng: coord(b.from.lng, 'Longitude', 180) };
    else { const [u] = await db.query('SELECT loc_lat, loc_lng FROM users WHERE id=$1', [req.user.id]); if (u.loc_lat != null) from = { lat: u.loc_lat, lng: u.loc_lng }; }
    const dist = from ? Math.round(metres(from.lat, from.lng, dest.lat, dest.lng)) : null;
    if (dist != null && dist <= ARRIVE_M) fail(400, 'Tu y es déjà 😉');
    const old = await db.query(`UPDATE trips SET status='cancelled', ended_at=now() WHERE user_id=$1 AND status='active' RETURNING watchers`, [req.user.id]);
    const eta = dist != null ? etaFor(dist, mode) : null;
    const [t] = await db.query(`INSERT INTO trips(id,user_id,dest_name,dest_lat,dest_lng,mode,watchers,eta_at,dist_m,last_lat,last_lng,last_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [crypto.randomUUID(), req.user.id, dest.name, dest.lat, dest.lng, mode, JSON.stringify(watchers), eta, dist, from?.lat ?? null, from?.lng ?? null, from ? new Date() : null]);
    const ev = { kind: 'trip', id: t.id, by: req.user.id };
    liveTrip(t, req.user, 'start');
    notifyUsers([...new Set([...watchers, req.user.id, ...old.flatMap(o => JSON.parse(o.watchers))])], ev, null);
    notifyUsers(watchers, ev, { title: `${req.user.name} ${dest.name === 'Maison' ? 'rentre 🏠' : `part vers ${dest.name} 🚗`}`, body: eta ? `Arrivée vers ${hhmmIn(eta, req.user.tz)} · ${kmTxt(dist)}` : 'Suis le trajet en direct dans Balisou' });
    res.status(201).json(mapTrip(t, req.user.id));
  });
  /* the trip on the followers' lock screen (Live Activity): started by a push, updated as it goes, ended at the arrival */
  const liveSent = new Map(); // trip id -> last update time
  const liveState = (t, user, status) => ({ name: user.name, dest: t.dest_name, etaAt: t.eta_at ? Math.floor(new Date(t.eta_at).getTime() / 1000) : 0,
    distM: t.dist_m ?? -1, status, updatedAt: Math.floor(Date.now() / 1000) });
  async function liveTrip(t, user, phase, how) {
    const apns = push?.apns;
    if (!apns) return;
    try {
      const w = JSON.parse(t.watchers || '[]');
      if (phase === 'start') {
        const toks = await db.query('SELECT user_id, token, sandbox FROM live_start WHERE user_id = ANY($1)', [w]);
        for (const x of toks) {
          apns.send(x.token, { aps: { timestamp: Math.floor(Date.now() / 1000), event: 'start', 'content-state': liveState(t, user, 'moving'),
            'attributes-type': 'TripAttributes', attributes: { tripId: t.id, who: user.name, dest: t.dest_name },
            alert: { title: `${user.name} ${t.dest_name === 'Maison' ? 'rentre 🏠' : `part vers ${t.dest_name}`}`, body: 'Suis son trajet sur ton écran verrouillé' } } },
          { sandbox: x.sandbox, type: 'liveactivity', topic: `${apns.bundle}.push-type.liveactivity` }).catch(() => {});
        }
        return;
      }
      if (phase === 'update') {
        const last = liveSent.get(t.id) || 0;
        if (Date.now() - last < 30_000) return; // Apple limits the updates: one every 30 s is plenty
        liveSent.set(t.id, Date.now());
      }
      const toks = await db.query('SELECT token, sandbox FROM live_tokens WHERE trip_id=$1', [t.id]);
      const status = phase === 'end' ? (how === 'arrived' ? 'arrived' : how === 'expired' ? 'lost' : 'stopped') : (t.warned_at ? 'lost' : 'moving');
      for (const x of toks) {
        apns.live(x.token, liveState(t, user, status), { end: phase === 'end', sandbox: x.sandbox,
          alertText: phase === 'end' && how === 'arrived' ? { title: `${user.name} est bien ${arrivedWord(user)}`, body: t.dest_name === 'Maison' ? 'À la maison 🏠' : `À ${t.dest_name}` } : undefined }).catch(() => {});
      }
      if (phase === 'end') { liveSent.delete(t.id); db.query('DELETE FROM live_tokens WHERE trip_id=$1', [t.id]).catch(() => {}); }
    } catch (e) { logger.warn?.(`live trip: ${e.message}`); }
  }
  // « lien de suivi »: a link that shows the trip to anyone, for 2 hours or until the arrival
  app.post('/api/trips/:id/link', auth, async (req, res) => {
    const [t] = await db.query(`SELECT * FROM trips WHERE id=$1 AND user_id=$2 AND status='active'`, [req.params.id, req.user.id]);
    if (!t) fail(404, 'Trajet introuvable');
    const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM trip_links WHERE trip_id=$1', [t.id]);
    if (Number(n) >= 5) fail(409, 'Déjà 5 liens pour ce trajet');
    const token = crypto.randomBytes(18).toString('base64url');
    const [l] = await db.query(`INSERT INTO trip_links(token,trip_id,user_id,expires_at) VALUES($1,$2,$3,now() + interval '2 hours') RETURNING *`, [token, t.id, req.user.id]);
    res.status(201).json({ url: `${req.protocol}://${req.get('host')}/suivi/${token}`, expiresAt: iso(l.expires_at) });
  });
  app.delete('/api/trips/:id/link', auth, async (req, res) => {
    await db.query('DELETE FROM trip_links WHERE trip_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    res.json({ ok: true });
  });
  const publicLimit = limiter({ windowMs: 60_000, max: 30 });
  app.get('/api/public/trip/:token', publicLimit, async (req, res) => {
    const [l] = await db.query('SELECT * FROM trip_links WHERE token=$1', [String(req.params.token).slice(0, 64)]);
    if (!l) return res.status(404).json({ status: 'expired' });
    const [t] = await db.query('SELECT t.*, u.name, u.loc_lat, u.loc_lng, u.loc_at FROM trips t JOIN users u ON u.id = t.user_id WHERE t.id=$1', [l.trip_id]);
    res.setHeader('Cache-Control', 'no-store');
    if (!t) return res.status(404).json({ status: 'expired' });
    if (t.status !== 'active') return res.json({ status: t.status === 'arrived' ? 'arrived' : 'ended', name: t.name });
    if (new Date(l.expires_at) < new Date()) return res.json({ status: 'expired', name: t.name });
    const lat = t.last_lat ?? t.loc_lat, lng = t.last_lng ?? t.loc_lng;
    if (lat == null) return res.json({ status: 'active', name: t.name, dest: { name: t.dest_name, lat: t.dest_lat, lng: t.dest_lng }, lat: t.dest_lat, lng: t.dest_lng, distM: null });
    res.json({ status: 'active', name: t.name, dest: { name: t.dest_name, lat: t.dest_lat, lng: t.dest_lng }, lat, lng, at: iso(t.last_at || t.loc_at), etaAt: iso(t.eta_at), distM: t.dist_m });
  });
  app.get('/suivi.js', (req, res) => { res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); res.setHeader('Cache-Control', 'public, max-age=300'); res.end(trackScript()); });
  app.get('/suivi/:token', (req, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(trackPage()); });
  app.post('/api/trips/:id/live', auth, async (req, res) => {
    const token = hexTok(req.body?.token);
    if (!token) fail(400, 'Jeton invalide');
    const [t] = await db.query(`SELECT * FROM trips WHERE id=$1 AND status='active'`, [req.params.id]);
    if (!t || !JSON.parse(t.watchers || '[]').includes(req.user.id)) fail(404, 'Trajet introuvable');
    await db.query(`INSERT INTO live_tokens(trip_id,user_id,token,sandbox) VALUES($1,$2,$3,$4) ON CONFLICT (trip_id,user_id) DO UPDATE SET token=EXCLUDED.token, sandbox=EXCLUDED.sandbox`,
      [t.id, req.user.id, token, !!req.body?.sandbox]);
    res.status(201).json({ ok: true });
  });
  async function endTrip(user, t, how) {
    const [x] = await db.query(`UPDATE trips SET status=$2, ended_at=now(), dist_m=CASE WHEN $2='arrived' THEN 0 ELSE dist_m END WHERE id=$1 AND status='active' RETURNING *`, [t.id, how]);
    if (!x) return null;
    const w = JSON.parse(x.watchers || '[]');
    liveTrip(x, user, 'end', how);
    notifyUsers([...w, user.id], { kind: 'trip', id: x.id, by: user.id }, null);
    const ev = { kind: 'trip', id: x.id, by: user.id };
    if (how === 'arrived') notifyUsers(w, ev, { title: `${user.name} est bien ${arrivedWord(user)} ${x.dest_name === 'Maison' ? '🏠' : '📍'}`, body: `${x.dest_name === 'Maison' ? 'À la maison' : `À ${x.dest_name}`} · confirmé par GPS à ${hhmmIn(new Date(), user.tz)}` });
    else if (how === 'cancelled') notifyUsers(w, ev, { title: `${user.name} a arrêté son trajet`, body: `Arrivée ${x.dest_name === 'Maison' ? 'à la maison' : `à ${x.dest_name}`} non confirmée` });
    else if (how === 'expired') {
      notifyUsers(w, ev, { title: `Arrivée de ${user.name} non confirmée ⚠️`, body: `Aucune position reçue près ${x.dest_name === 'Maison' ? 'de la maison' : `de ${x.dest_name}`}` });
      notifyUsers([user.id], { ...ev, by: 'loove' }, { title: 'Ton trajet a expiré', body: 'Ton arrivée n\'a pas pu être confirmée par GPS' });
    }
    return x;
  }
  // the arrival is only ever confirmed by the phone's GPS: a precise fix, at the place, reached at a believable speed
  async function trackTrip(user, lat, lng, acc) {
    const [t] = await db.query(`SELECT * FROM trips WHERE user_id=$1 AND status='active' ORDER BY started_at DESC LIMIT 1`, [user.id]);
    if (!t) return;
    if (acc == null || acc > 1000) return; // no precision given, or a cell-tower guess: not a GPS fix
    const dt = t.last_at ? (Date.now() - new Date(t.last_at).getTime()) / 1000 : 0;
    const dist = Math.round(metres(lat, lng, t.dest_lat, t.dest_lng));
    if (t.last_lat != null && metres(lat, lng, t.last_lat, t.last_lng) / Math.max(dt, 1) > 70) {
      // faster than 250 km/h: a jump (stale start, faked position…). It becomes the new starting point but never confirms an arrival by itself
      await db.query('UPDATE trips SET dist_m=$2, last_lat=$3, last_lng=$4, last_acc=$5, last_at=now(), warned_at=NULL WHERE id=$1', [t.id, dist, lat, lng, acc]);
      return;
    }
    if (dist <= ARRIVE_M + Math.min(acc, 30) && acc <= MAX_ACC) { await endTrip(user, t, 'arrived'); return; }
    let speed = t.speed;
    if (dt >= 3 && t.dist_m != null) {
      const v = Math.max(0, Math.min(45, (t.dist_m - dist) / dt)); // getting closer, in m/s
      speed = speed == null ? v : speed * 0.6 + v * 0.4;
    }
    const eta = etaFor(dist, t.mode, speed);
    await db.query('UPDATE trips SET dist_m=$2, speed=$3, eta_at=$4, last_lat=$5, last_lng=$6, last_acc=$7, last_at=now(), warned_at=NULL WHERE id=$1', [t.id, dist, speed, eta, lat, lng, acc]);
    // live update for the people who follow (no lock-screen notification: only at departure and arrival)
    const w = JSON.parse(t.watchers || '[]');
    liveTrip({ ...t, dist_m: dist, eta_at: eta, warned_at: null }, user, 'update');
    notifyUsers([...w, user.id], { kind: 'trip_live', id: t.id, by: user.id, trip: mapTrip({ ...t, dist_m: dist, eta_at: eta, last_lat: lat, last_lng: lng, last_at: new Date(), warned_at: null }, null) }, null);
  }
  // every minute: a trip whose phone went quiet (Balisou closed in a browser, no network) is flagged; a trip never confirmed expires
  async function sweepTrips() {
    const quiet = await db.query(`UPDATE trips SET warned_at=now() WHERE status='active' AND warned_at IS NULL AND COALESCE(last_at, started_at) < $1 RETURNING *`, [new Date(Date.now() - LOST_MS)]);
    for (const t of quiet) {
      const w = JSON.parse(t.watchers || '[]');
      notifyUsers([...w, t.user_id], { kind: 'trip', id: t.id, by: t.user_id }, null);
      notifyUsers([t.user_id], { kind: 'trip', id: t.id, by: 'loove' }, { title: 'Ton trajet n\'est plus suivi 📍', body: 'Rouvre Balisou : ton arrivée ne peut être confirmée que par ta position' });
    }
    const old = await db.query(`SELECT t.*, u.name, u.gender, u.tz FROM trips t JOIN users u ON u.id=t.user_id WHERE t.status='active'
      AND ((t.eta_at IS NOT NULL AND t.eta_at < $1) OR t.started_at < $2)`, [new Date(Date.now() - 90 * 60_000), new Date(Date.now() - 6 * 3600_000)]);
    for (const t of old) await endTrip({ id: t.user_id, name: t.name, gender: t.gender, tz: t.tz }, t, 'expired');
  }
  app.locals.sweepTrips = sweepTrips;
  app.post('/api/trips/:id/:act', auth, async (req, res) => {
    const act = req.params.act;
    if (act === 'arrived') fail(403, 'L\'arrivée se confirme toute seule par GPS, quand tu es sur place');
    if (act !== 'cancel') fail(404, 'Route inconnue');
    const [t] = await db.query(`SELECT * FROM trips WHERE id=$1 AND user_id=$2`, [req.params.id, req.user.id]);
    if (!t) fail(404, 'Trajet introuvable');
    const x = await endTrip(req.user, t, 'cancelled');
    if (!x) fail(409, 'Ce trajet est déjà terminé');
    res.json(mapTrip(x, req.user.id));
  });
  // "bien arrivé·e" in one tap, to friends or a circle: always with the GPS position of that moment, so it can't be faked by a tap
  app.post('/api/arrived', auth, limiter({ windowMs: 600_000, max: 10 }), async (req, res) => {
    const ids = await audience(req.user, req.body?.people, req.body?.circles);
    if (!ids.length) fail(400, 'Choisis qui prévenir');
    const b = req.body || {};
    if (b.lat == null || b.lng == null) fail(400, 'Active ta position : « bien arrivé·e » envoie l\'endroit où tu es');
    const lat = coord(b.lat, 'Latitude', 90), lng = coord(b.lng, 'Longitude', 180);
    const acc = Number(b.acc);
    if (!Number.isFinite(acc) || acc > 300) fail(400, 'Position trop imprécise, réessaie dans un instant (dehors ou près d\'une fenêtre)');
    const where = optText(b.where, 'Lieu', 60);
    const pos = { lat, lng, acc: Math.round(acc), at: new Date().toISOString() };
    notifyUsers(ids, { kind: 'arrived', by: req.user.id, where, pos }, { title: `${req.user.name} est bien ${arrivedWord(req.user)} ✅`, body: `${where ? `À ${where} · ` : ''}position GPS jointe (±${Math.max(5, Math.round(acc))} m)` });
    res.json({ told: ids.length });
  });
  async function tripsFor(user) {
    const rows = await db.query(`SELECT trips.*, u.battery, u.battery_charging, u.battery_at, u.share_battery FROM trips JOIN users u ON u.id=trips.user_id WHERE (user_id=$1 OR watchers LIKE $2) AND (status='active' OR ended_at > now() - interval '30 minutes')
      AND started_at > now() - interval '1 day' ORDER BY started_at DESC LIMIT 20`, [user.id, `%"${user.id}"%`]);
    return rows.map(t => ({ ...mapTrip(t, user.id), battery: t.status === 'active' ? batteryOf(t) : null }));
  }

  /* ---------- favourite zones: "Lyna est arrivée au travail 💼", without starting a trip ---------- */
  const ZONE_KINDS = {
    maison: { emoji: '🏠', at: 'à la maison', from: 'la maison' },
    travail: { emoji: '💼', at: 'au travail', from: 'le travail' },
    sport: { emoji: '🏋️', at: 'à la salle de sport', from: 'la salle de sport' },
    ecole: { emoji: '🎓', at: 'à l\'école', from: 'l\'école' },
    famille: { emoji: '👨‍👩‍👧', at: 'chez sa famille', from: 'chez sa famille' },
    autre: { emoji: '📍', at: null, from: null },
  };
  const zoneAt = z => ZONE_KINDS[z.kind]?.at || `à ${z.name}`;
  const zoneFrom = z => ZONE_KINDS[z.kind]?.from || z.name;
  const ZONE_GAP = Number(process.env.ZONE_GAP_MS) || 5 * 60_000; // a new event for the same zone at least 5 min after the last one (no ping-pong at the edge)
  const mapZone = (z, me) => ({ id: z.id, by: z.user_id, name: z.name, kind: z.kind, emoji: z.emoji, inside: z.inside, since: iso(z.changed_at),
    ...(z.user_id === me ? { lat: z.lat, lng: z.lng, radius: z.radius, people: JSON.parse(z.people || '[]'), arrive: z.on_arrive, leave: z.on_leave } : {}) });
  async function zoneAudience(user, people) {
    if (!Array.isArray(people)) fail(400, 'Choisis qui prévenir');
    return people.length ? audience(user, people.map(String), []) : [];
  }
  /* « Tu rentres ? »: leaving work or school in the evening, one tap tells the usual people */
  const askedHome = new Map(); // user id -> local day already asked
  async function homeWatchers(user) {
    const still = new Set(await relatedIds(user.id));
    const partner = user.couple_id ? await partnerOf(db.query, user) : null;
    if (partner) still.add(partner.id);
    const [last] = await db.query(`SELECT watchers FROM trips WHERE user_id=$1 AND dest_name='Maison' ORDER BY started_at DESC LIMIT 1`, [user.id]);
    let ids = last ? JSON.parse(last.watchers || '[]').filter(id => still.has(id)) : [];
    if (!ids.length && partner) ids = [partner.id];
    if (!ids.length) return [];
    return db.query('SELECT id, name FROM users WHERE id = ANY($1)', [ids]);
  }
  async function askHome(user) {
    const local = localNow(user.tz), h = local.getHours(), day = dayKey(local);
    const [h0, h1] = String(process.env.ASK_HOME_HOURS || '15-23').split('-').map(Number); // evening only
    if (h < h0 || h >= h1 || askedHome.get(user.id) === day) return;
    const [u] = await db.query('SELECT home_lat FROM users WHERE id=$1', [user.id]);
    if (u?.home_lat == null) return;
    if ((await db.query(`SELECT 1 FROM trips WHERE user_id=$1 AND status='active'`, [user.id])).length) return;
    askedHome.set(user.id, day);
    const who = await homeWatchers(user);
    const names = who.map(p => p.name);
    notifyUsers([user.id], { kind: 'ask_home', who }, { title: 'Tu rentres ? 🏠', body: names.length ? `Préviens ${names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0]} en un tap : trajet suivi jusqu'à la maison` : 'Partage ton trajet en un tap' });
  }
  app.get('/api/trips/ask', auth, async (req, res) => {
    const [u] = await db.query('SELECT home_lat FROM users WHERE id=$1', [req.user.id]);
    res.json({ home: u?.home_lat != null, who: await homeWatchers(req.user) });
  });

  /* ---------- words hidden on the map (« mots cachés »): the place shows as a zone ~250 m wide, the word opens within 60 m ---------- */
  const NOTE_OPEN_M = 60, NOTE_ZONE_M = 250;
  const mapNote = (n, viewer) => ({
    id: n.id, from: n.from_user, to: n.to_user, hint: n.hint, at: iso(n.created_at), openedAt: iso(n.opened_at),
    zone: { lat: n.zone_lat, lng: n.zone_lng, r: NOTE_ZONE_M },
    // the exact spot and the words: for the one who hid it, or once found
    ...(n.from_user === viewer || n.opened_at ? { body: n.body, lat: n.lat, lng: n.lng } : {}),
  });
  async function notesFor(user) {
    const rows = await db.query(`SELECT * FROM geo_notes WHERE (to_user=$1 OR from_user=$1) AND (opened_at IS NULL OR opened_at > now() - interval '30 days') ORDER BY created_at DESC LIMIT 60`, [user.id]);
    return rows.map(n => mapNote(n, user.id));
  }
  async function canReach(user, otherId) {
    const [o] = await db.query('SELECT id, name, couple_id FROM users WHERE id=$1', [otherId]);
    if (!o || o.id === user.id) return null;
    if (user.couple_id && o.couple_id === user.couple_id) return o;
    return (await areFriends(user.id, o.id)) ? o : null;
  }
  app.post('/api/notes', auth, async (req, res) => {
    const b = req.body || {};
    const o = await canReach(req.user, String(b.to || ''));
    if (!o) fail(404, 'Personne introuvable');
    const lat = coord(b.lat, 'Latitude', 90), lng = coord(b.lng, 'Longitude', 180);
    const body = text(b.body, 'Le mot', 1, 500);
    const hint = optText(b.hint, 'Indice', 80) || '';
    const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM geo_notes WHERE from_user=$1 AND opened_at IS NULL', [req.user.id]);
    if (Number(n) >= 20) fail(409, 'Déjà 20 mots cachés en attente : attends qu\'on en trouve');
    // the zone shown is shifted at random, so its centre doesn't give the spot away
    const ang = Math.random() * 2 * Math.PI, d = (0.25 + Math.random() * 0.5) * NOTE_ZONE_M;
    const zlat = lat + (d * Math.cos(ang)) / 111_320, zlng = lng + (d * Math.sin(ang)) / (111_320 * Math.cos(lat * Math.PI / 180));
    const [row] = await db.query('INSERT INTO geo_notes(id,from_user,to_user,lat,lng,zone_lat,zone_lng,body,hint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',
      [crypto.randomUUID(), req.user.id, o.id, lat, lng, zlat, zlng, body, hint]);
    notifyUsers([o.id, req.user.id], { kind: 'note', id: row.id, by: req.user.id }, { title: `💌 ${req.user.name} t'a caché un mot sur la carte`, body: hint ? `Indice : ${hint}` : 'Il ne s\'ouvre que sur place. À toi de le trouver !' });
    res.status(201).json(mapNote(row, req.user.id));
  });
  app.delete('/api/notes/:id', auth, async (req, res) => {
    const [r] = await db.query('DELETE FROM geo_notes WHERE id=$1 AND from_user=$2 AND opened_at IS NULL RETURNING id, to_user', [req.params.id, req.user.id]);
    if (!r) fail(404, 'Mot introuvable');
    notifyUsers([r.to_user, req.user.id], { kind: 'note', id: r.id, by: req.user.id }, null);
    res.json({ ok: true });
  });
  // the phone says where it is: the words close enough open
  async function openNotes(user, lat, lng, acc = 0) {
    const rows = await db.query('SELECT * FROM geo_notes WHERE to_user=$1 AND opened_at IS NULL', [user.id]);
    const found = [];
    for (const n of rows) {
      if (metres(lat, lng, n.lat, n.lng) > NOTE_OPEN_M + Math.min(acc || 0, 40)) continue;
      const [r] = await db.query('UPDATE geo_notes SET opened_at=now() WHERE id=$1 AND opened_at IS NULL RETURNING *', [n.id]);
      if (!r) continue;
      found.push(r);
      notifyUsers([user.id], { kind: 'note_found', id: r.id, by: r.from_user }, { title: '💌 Tu as trouvé un mot caché !', body: 'Ouvre Balisou pour le lire' });
      notifyUsers([r.from_user], { kind: 'note_found', id: r.id, by: user.id }, { title: `${user.name} a trouvé ton mot caché 💌`, body: r.hint || r.body.slice(0, 80) });
    }
    return found;
  }
  app.post('/api/notes/:id/open', auth, async (req, res) => {
    const [n] = await db.query('SELECT * FROM geo_notes WHERE id=$1 AND to_user=$2', [req.params.id, req.user.id]);
    if (!n) fail(404, 'Mot introuvable');
    if (n.opened_at) return res.json(mapNote(n, req.user.id));
    const lat = coord(req.body?.lat, 'Latitude', 90), lng = coord(req.body?.lng, 'Longitude', 180);
    const far = Math.round(metres(lat, lng, n.lat, n.lng));
    if (far > NOTE_OPEN_M + Math.min(Number(req.body?.acc) || 0, 40)) return res.status(409).json({ error: far < 150 ? 'Tu chauffes… 🔥' : far < 400 ? 'Tu t\'approches' : 'Encore loin', far: far < 150 ? 'hot' : far < 400 ? 'warm' : 'cold' });
    const [r] = (await openNotes(req.user, lat, lng, Number(req.body?.acc) || 0)).filter(x => x.id === n.id);
    res.json(mapNote(r || n, req.user.id));
  });

  async function trackZones(user, lat, lng, acc) {
    if (acc == null || acc > 250) return; // too vague to say "arrived" or "left"
    const zones = await db.query('SELECT * FROM zones WHERE user_id=$1', [user.id]);
    if (!zones.length) return;
    // only people still close to them (a removed friend is not told any more)
    const partner = user.couple_id ? await partnerOf(db.query, user) : null;
    const still = new Set([...(await relatedIds(user.id)), ...(partner ? [partner.id] : [])]);
    for (const z of zones) {
      const d = metres(lat, lng, z.lat, z.lng);
      // inside: within the radius (with a little of the GPS margin); outside: clearly beyond it, so the edge doesn't flicker
      const now = d <= z.radius + Math.min(acc, 50) ? true : d > z.radius + 100 + Math.min(acc, 100) ? false : null;
      if (now === null || now === z.inside) continue;
      const first = z.inside === null || z.inside === undefined;
      const recent = z.changed_at && Date.now() - new Date(z.changed_at).getTime() < ZONE_GAP;
      if (!first && recent) continue;
      // the first fix only says where the person is: no time is known, and it doesn't hold back the next real arrival
      const [y] = await db.query(`UPDATE zones SET inside=$2, changed_at=${first ? 'NULL' : 'now()'} WHERE id=$1 AND inside IS DISTINCT FROM $2 RETURNING *`, [z.id, now]);
      if (!y) continue;
      const ids = JSON.parse(y.people || '[]').filter(id => still.has(id));
      notifyUsers([user.id, ...ids], { kind: 'zone', id: y.id, by: user.id, zone: mapZone(y, null) }, null);
      if (!first && !now && (y.kind === 'travail' || y.kind === 'ecole')) askHome(user).catch(e => logger.warn?.(`ask home: ${e.message}`));
      if (first || !ids.length) continue; // the first fix only sets where the person is, it isn't an arrival
      if (now && !y.on_arrive) continue;
      if (!now && !y.on_leave) continue;
      // coming home at the end of a trip home: the trip already told it
      if (now) {
        const ended = await db.query(`SELECT dest_lat, dest_lng FROM trips WHERE user_id=$1 AND status='arrived' AND ended_at > now() - interval '3 minutes'`, [user.id]);
        if (ended.some(t => metres(t.dest_lat, t.dest_lng, y.lat, y.lng) <= y.radius + ARRIVE_M)) continue;
      }
      const hh = hhmmIn(new Date(), user.tz);
      notifyUsers(ids, { kind: 'zone', id: y.id, by: user.id }, now
        ? { title: `${y.emoji} ${user.name} est ${arrivedWord(user)} ${zoneAt(y)}`, body: `À ${hh} · position GPS` }
        : { title: `${user.name} a quitté ${zoneFrom(y)} ${y.emoji}`, body: `À ${hh}` });
    }
  }
  app.locals.trackZones = trackZones;
  // the zones of the people who tell me where they are (only "at home", never the place itself)
  async function zonesFor(user) {
    const mine = await db.query('SELECT * FROM zones WHERE user_id=$1 ORDER BY created_at', [user.id]);
    const theirs = await db.query('SELECT * FROM zones WHERE people LIKE $1 AND user_id<>$2', [`%"${user.id}"%`, user.id]);
    return { mine: mine.map(z => mapZone(z, user.id)), others: theirs.filter(z => JSON.parse(z.people || '[]').includes(user.id)).map(z => mapZone(z, user.id)) };
  }
  const zoneBody = async (user, b, z = {}) => {
    const kind = b.kind !== undefined ? String(b.kind) : z.kind || 'autre';
    if (!ZONE_KINDS[kind]) fail(400, 'Type de lieu inconnu');
    const name = b.name !== undefined ? optText(b.name, 'Nom', 30) : z.name;
    if (!name) fail(400, 'Donne un nom à ce lieu');
    const lat = b.lat !== undefined ? coord(b.lat, 'Latitude', 90) : z.lat, lng = b.lng !== undefined ? coord(b.lng, 'Longitude', 180) : z.lng;
    if (lat == null || lng == null) fail(400, 'Choisis l\'emplacement');
    const radius = b.radius !== undefined ? Math.round(Number(b.radius)) : z.radius ?? 150;
    if (!Number.isFinite(radius) || radius < 50 || radius > 2000) fail(400, 'Rayon entre 50 m et 2 km');
    const people = b.people !== undefined ? await zoneAudience(user, b.people) : JSON.parse(z.people || '[]');
    const arrive = b.arrive !== undefined ? !!b.arrive : z.on_arrive ?? true, leave = b.leave !== undefined ? !!b.leave : z.on_leave ?? false;
    return { kind, name, emoji: ZONE_KINDS[kind].emoji, lat, lng, radius, people, arrive, leave };
  };
  app.post('/api/zones', auth, async (req, res) => {
    const [{ n }] = await db.query('SELECT count(*)::int AS n FROM zones WHERE user_id=$1', [req.user.id]);
    const maxPlaces = perksOf(await tierNow(req.user.id)).places;
    if (n >= maxPlaces) fail(400, maxPlaces === 10 ? '10 lieux au maximum' : `${maxPlaces} lieux au maximum`);
    const z = await zoneBody(req.user, req.body || {});
    // where is the person now? "j'y suis" (added at their own position) says it; else their last position of the past 10 min, if any
    let inside = req.body?.here === true ? true : null;
    if (inside === null) {
      const [u] = await db.query(`SELECT loc_lat, loc_lng FROM users WHERE id=$1 AND loc_at > now() - interval '10 minutes'`, [req.user.id]);
      if (u?.loc_lat != null) inside = metres(u.loc_lat, u.loc_lng, z.lat, z.lng) <= z.radius;
    }
    const [y] = await db.query(`INSERT INTO zones(id, user_id, name, kind, emoji, lat, lng, radius, people, on_arrive, on_leave, inside) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [crypto.randomUUID(), req.user.id, z.name, z.kind, z.emoji, z.lat, z.lng, z.radius, JSON.stringify(z.people), z.arrive, z.leave, inside]);
    if (z.kind === 'maison') await db.query('UPDATE users SET home_lat=$2, home_lng=$3 WHERE id=$1', [req.user.id, z.lat, z.lng]); // "je rentre" goes there too
    notifyUsers([req.user.id, ...z.people], { kind: 'zone', id: y.id, by: req.user.id }, null);
    res.status(201).json(mapZone(y, req.user.id));
  });
  app.patch('/api/zones/:id', auth, async (req, res) => {
    const [z] = await db.query('SELECT * FROM zones WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    if (!z) fail(404, 'Lieu introuvable');
    const n = await zoneBody(req.user, req.body || {}, z);
    const moved = n.lat !== z.lat || n.lng !== z.lng || n.radius !== z.radius;
    const [y] = await db.query(`UPDATE zones SET name=$2, kind=$3, emoji=$4, lat=$5, lng=$6, radius=$7, people=$8, on_arrive=$9, on_leave=$10${moved ? ', inside=NULL, changed_at=NULL' : ''} WHERE id=$1 RETURNING *`,
      [z.id, n.name, n.kind, n.emoji, n.lat, n.lng, n.radius, JSON.stringify(n.people), n.arrive, n.leave]);
    if (n.kind === 'maison' && moved) await db.query('UPDATE users SET home_lat=$2, home_lng=$3 WHERE id=$1', [req.user.id, n.lat, n.lng]);
    notifyUsers([...new Set([req.user.id, ...n.people, ...JSON.parse(z.people || '[]')])], { kind: 'zone', id: y.id, by: req.user.id }, null);
    res.json(mapZone(y, req.user.id));
  });
  app.delete('/api/zones/:id', auth, async (req, res) => {
    const [z] = await db.query('DELETE FROM zones WHERE id=$1 AND user_id=$2 RETURNING people', [req.params.id, req.user.id]);
    if (!z) fail(404, 'Lieu introuvable');
    notifyUsers([req.user.id, ...JSON.parse(z.people || '[]')], { kind: 'zone', id: req.params.id, by: req.user.id }, null);
    res.json({ ok: true });
  });

  /* ---------- shared battery: sent with the position, seen by the partner and the people following a trip or an SOS ---------- */
  async function batteryWatchers(user) {
    const ids = new Set();
    if (user.couple_id) (await db.query('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [user.couple_id, user.id])).forEach(r => ids.add(r.id));
    for (const t of await db.query(`SELECT watchers FROM trips WHERE user_id=$1 AND status='active'`, [user.id])) JSON.parse(t.watchers || '[]').forEach(id => ids.add(id));
    for (const x of await db.query(`SELECT recipients FROM sos WHERE user_id=$1 AND status='active'`, [user.id])) JSON.parse(x.recipients || '[]').forEach(id => ids.add(id));
    return [...ids];
  }
  async function trackBattery(user, rawLevel, charging) {
    if (user.share_battery === false) return;
    const level = Math.round(Number(rawLevel));
    if (!Number.isFinite(level) || level < 0 || level > 100) return;
    const [u] = await db.query(`UPDATE users SET battery=$2, battery_charging=$3, battery_at=now() WHERE id=$1
      RETURNING battery_low_at`, [user.id, level, !!charging]);
    const before = user.battery;
    const watchers = await batteryWatchers(user);
    if (!watchers.length) return;
    notifyUsers(watchers, { kind: 'battery', by: user.id, battery: { level, charging: !!charging, at: new Date().toISOString() } }, null);
    // low battery: told once (again only after 6 hours), so a lost signal is understood
    const low = level <= 15 && !charging && (before == null || before > 15);
    if (low && (!u?.battery_low_at || Date.now() - new Date(u.battery_low_at).getTime() > 6 * 3600_000)) {
      await db.query('UPDATE users SET battery_low_at=now() WHERE id=$1', [user.id]);
      notifyUsers(watchers, { kind: 'battery', by: user.id }, { title: `🔋 Batterie faible chez ${user.name} (${level} %)`, body: 'Son téléphone risque de s\'éteindre : sa position pourrait ne plus arriver' });
    }
  }

  /* ---------- SOS: a long press sends the live position to chosen people for one hour ---------- */
  const SOS_MS = 60 * 60_000;
  const mapSos = (x, me) => ({ id: x.id, by: x.user_id, status: x.status, mistake: !!x.mistake, startedAt: iso(x.started_at), endsAt: iso(x.ends_at), endedAt: iso(x.ended_at),
    pos: x.last_lat != null ? { lat: x.last_lat, lng: x.last_lng, acc: x.last_acc, at: iso(x.last_at) } : null,
    battery: batteryOf(x.u_battery !== undefined ? { battery: x.u_battery, battery_charging: x.u_charging, battery_at: x.u_battery_at, share_battery: x.u_share_battery } : null),
    ...(x.user_id === me ? { recipients: JSON.parse(x.recipients || '[]') } : {}) });
  async function sosRecipients(user) {
    const partner = user.couple_id ? await partnerOf(db.query, user) : null;
    const ok = new Set([...(await relatedIds(user.id)), ...(partner ? [partner.id] : [])]);
    let ids = (JSON.parse(user.sos_contacts || 'null') || []).filter(id => ok.has(id));
    if (!ids.length && user.sos_contacts == null) ids = partner ? [partner.id] : [...ok].slice(0, 20); // nothing chosen yet: the partner, else the friends
    const blocked = await db.query('SELECT blocked FROM blocks WHERE blocker=$1', [user.id]).catch(() => []);
    const no = new Set(blocked.map(b => b.blocked));
    return ids.filter(id => !no.has(id)).slice(0, 30);
  }
  app.put('/api/me/sos-contacts', auth, async (req, res) => {
    const people = Array.isArray(req.body?.people) ? [...new Set(req.body.people.map(String))] : null;
    if (!people) fail(400, 'Liste invalide');
    const ids = people.length ? await audience(req.user, people, []) : [];
    await db.query('UPDATE users SET sos_contacts=$2 WHERE id=$1', [req.user.id, JSON.stringify(ids)]);
    res.json({ sosContacts: ids });
  });
  app.post('/api/sos', auth, limiter({ windowMs: 600_000, max: 6 }), async (req, res) => {
    const b = req.body || {};
    const ids = await sosRecipients(req.user);
    if (!ids.length) fail(400, 'Choisis d\'abord qui prévenir en cas de SOS (Réglages)');
    let pos = null;
    if (b.lat != null && b.lng != null) pos = { lat: coord(b.lat, 'Latitude', 90), lng: coord(b.lng, 'Longitude', 180), acc: Number.isFinite(Number(b.acc)) ? Math.min(100000, Math.max(0, Number(b.acc))) : null };
    if (b.bat != null) await trackBattery(req.user, b.bat, b.charging).catch(() => {});
    const old = await db.query(`UPDATE sos SET status='ended', ended_at=now() WHERE user_id=$1 AND status='active' RETURNING recipients`, [req.user.id]);
    const [x] = await db.query(`INSERT INTO sos(id, user_id, recipients, ends_at, last_lat, last_lng, last_acc, last_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [crypto.randomUUID(), req.user.id, JSON.stringify(ids), new Date(Date.now() + SOS_MS), pos?.lat ?? null, pos?.lng ?? null, pos?.acc ?? null, pos ? new Date() : null]);
    const ev = { kind: 'sos', id: x.id, by: req.user.id };
    notifyUsers([...new Set([req.user.id, ...ids, ...old.flatMap(o => JSON.parse(o.recipients))])], ev, null);
    const [u] = await db.query('SELECT battery, battery_at, share_battery FROM users WHERE id=$1', [req.user.id]);
    const bat = batteryOf({ ...u, battery_charging: false });
    notifyUsers(ids, ev, { title: `🆘 ${req.user.name} a besoin d'aide`, body: `${pos ? 'Position en direct dans Balisou' : 'Position pas encore reçue'}${bat ? ` · 🔋 ${bat.level} %` : ''} · touche pour voir` });
    res.status(201).json({ ...mapSos(x, req.user.id), told: ids.length });
  });
  async function trackSos(user, lat, lng, acc) {
    const [x] = await db.query(`UPDATE sos SET last_lat=$2, last_lng=$3, last_acc=$4, last_at=now() WHERE user_id=$1 AND status='active' RETURNING *`, [user.id, lat, lng, acc]);
    if (!x) return;
    notifyUsers([user.id, ...JSON.parse(x.recipients)], { kind: 'sos_live', id: x.id, by: user.id, pos: { lat, lng, acc, at: new Date().toISOString() } }, null);
  }
  async function endSos(x, how, name, mistake = false) {
    const [y] = await db.query(`UPDATE sos SET status=$2, ended_at=now(), mistake=$3 WHERE id=$1 AND status='active' RETURNING *`, [x.id, how, !!mistake]);
    if (!y) return null;
    const ids = JSON.parse(y.recipients);
    const ev = { kind: 'sos', id: y.id, by: y.user_id };
    notifyUsers([y.user_id, ...ids], ev, null);
    notifyUsers(ids, ev, how === 'ended'
      ? (mistake ? { title: `Fausse alerte : ${name} va bien`, body: 'Le SOS a été lancé par erreur, tout va bien ✅' } : { title: `✅ ${name} va bien`, body: 'L\'alerte SOS est terminée' })
      : { title: `Alerte SOS de ${name} terminée`, body: 'Une heure s\'est écoulée : prends des nouvelles si tu n\'en as pas eu' });
    return y;
  }
  app.post('/api/sos/:id/end', auth, async (req, res) => {
    const [x] = await db.query('SELECT * FROM sos WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    if (!x) fail(404, 'Alerte introuvable');
    // already over (pressed twice, or ended on another screen): that is what the person wanted, not an error
    if (x.status !== 'active') return res.json(mapSos(x, req.user.id));
    const y = await endSos(x, 'ended', req.user.name, !!req.body?.mistake);
    if (!y) { const [z] = await db.query('SELECT * FROM sos WHERE id=$1', [x.id]); return res.json(mapSos(z, req.user.id)); }
    res.json(mapSos(y, req.user.id));
  });
  async function sweepSos() {
    for (const x of await db.query(`SELECT s.*, u.name FROM sos s JOIN users u ON u.id=s.user_id WHERE s.status='active' AND s.ends_at < now()`)) {
      await endSos(x, 'expired', x.name);
      notifyUsers([x.user_id], { kind: 'sos', id: x.id, by: 'loove' }, { title: 'Ton alerte SOS est terminée', body: 'Elle a duré une heure. Relance-la si tu as encore besoin d\'aide' });
    }
  }
  app.locals.sweepSos = sweepSos;
  async function sosFor(user) {
    const rows = await db.query(`SELECT s.*, u.battery AS u_battery, u.battery_charging AS u_charging, u.battery_at AS u_battery_at, u.share_battery AS u_share_battery
      FROM sos s JOIN users u ON u.id=s.user_id WHERE (s.user_id=$1 OR s.recipients LIKE $2) AND (s.status='active' OR s.ended_at > now() - interval '30 minutes')
      ORDER BY s.started_at DESC LIMIT 10`, [user.id, `%"${user.id}"%`]);
    return rows.map(x => mapSos(x, user.id));
  }

  /* live position (only stored while the person shares it) */
  const lastLoc = new Map(); // userId -> ms, to ignore bursts
  const friendIdsOf = async uid => (await db.query('SELECT CASE WHEN user_a=$1 THEN user_b ELSE user_a END AS id FROM friendships WHERE user_a=$1 OR user_b=$1', [uid])).map(r => r.id);
  app.put('/api/location', auth, async (req, res) => {
    const b = req.body || {};
    const lat = coord(b.lat, 'Latitude', 90), lng = coord(b.lng, 'Longitude', 180);
    const acc = b.acc == null ? null : Math.min(100000, Math.max(0, Number(b.acc) || 0));
    const heading = b.heading == null || !Number.isFinite(Number(b.heading)) ? null : ((Number(b.heading) % 360) + 360) % 360;
    const now = Date.now();
    if (now - (lastLoc.get(req.user.id) || 0) < 4000) return res.json({ stored: false, reason: 'too_soon' });
    if (b.bat != null) app.locals.batJob = trackBattery(req.user, b.bat, b.charging).catch(e => logger.warn?.(`batterie: ${e.message}`));
    // an SOS in progress sends the position to the people alerted, whatever the sharing setting
    app.locals.sosJob = trackSos(req.user, lat, lng, acc).catch(e => logger.warn?.(`sos: ${e.message}`));
    // a trip in progress ("je rentre") follows the person even when the map sharing is off: it was shared on purpose
    app.locals.tripJob = trackTrip(req.user, lat, lng, acc).catch(e => logger.warn?.(`trajet: ${e.message}`));
    // favourite zones: arriving home, leaving work… (after the trip: a trip home that just ended is not told twice)
    app.locals.zoneJob = app.locals.tripJob.then(() => trackZones(req.user, lat, lng, acc)).catch(e => logger.warn?.(`zones: ${e.message}`));
    app.locals.noteJob = openNotes(req.user, lat, lng, acc).catch(e => logger.warn?.(`notes: ${e.message}`));
    if (!req.user.share_loc) return res.json({ stored: false, reason: 'off' });
    lastLoc.set(req.user.id, now);
    // speed: from the phone when it gives it, else from the last position; ≥ 25 km/h = « au volant », < 8 km/h for a while = no more
    const [prev] = await db.query('SELECT loc_lat, loc_lng, loc_at, loc_acc, driving_at FROM users WHERE id=$1', [req.user.id]);
    let kmh = Number.isFinite(Number(b.speed)) && Number(b.speed) >= 0 ? Number(b.speed) * 3.6 : null;
    if (kmh == null && prev?.loc_at && prev.loc_lat != null) {
      const dt = (now - new Date(prev.loc_at).getTime()) / 1000;
      if (dt >= 6 && dt <= 240 && (acc ?? 30) < 80 && (prev.loc_acc ?? 30) < 80) kmh = metres(prev.loc_lat, prev.loc_lng, lat, lng) / dt * 3.6;
    }
    const drive = kmh != null && kmh >= 25 && kmh <= 250 ? 'now' : kmh != null && kmh < 8 ? 'stop' : 'keep';
    const [row] = await db.query(`UPDATE users SET loc_lat=$1, loc_lng=$2, loc_acc=$3, loc_heading=$4, loc_at=now(),
      driving_at = CASE WHEN $6 = 'now' THEN now() WHEN $6 = 'stop' AND driving_at < now() - interval '60 seconds' THEN NULL ELSE driving_at END
      WHERE id=$5 RETURNING loc_lat, loc_lng, loc_acc, loc_heading, loc_at, driving_at`,
      [lat, lng, acc, heading, req.user.id, drive]);
    if (isDriving(row) !== isDriving(prev)) notifyUsers(await locViewers(req.user), { kind: 'presence', by: req.user.id, driving: isDriving(row) });
    if (!(await db.query('SELECT 1 FROM users WHERE id=$1 AND paused_until > now()', [req.user.id])).length) notifyUsers(await locViewers(req.user), { kind: 'location', by: req.user.id, location: mapLoc(row) });
    res.json({ stored: true });
    // after the answer: has this person been at the same spot (a bar, a resto…) for 5 minutes?
    app.locals.dwellJob = trackDwell(req.user, lat, lng, acc).catch(e => logger.warn?.(`lieux: ${e.message}`));
  });

  /* ---------- "stayed 5 min at a bar" → the partner gets a playful notification ---------- */
  const metres = (a, b, c, d) => {
    const R = 6371000, r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r;
    return Math.hypot(x, y) * R;
  };
  async function placesAround(lat, lng) {
    const am = [...new Set(Object.values(KINDS).flatMap(k => k.amenity || []))].join('|');
    const sh = [...new Set(Object.values(KINDS).flatMap(k => k.shop || []))].join('|');
    const q = `[out:json][timeout:8];(node(around:45,${lat},${lng})["amenity"~"^(${am})$"]["name"];way(around:45,${lat},${lng})["amenity"~"^(${am})$"]["name"];node(around:45,${lat},${lng})["shop"~"^(${sh})$"]["name"];);out center 15;`;
    const r = await fetchImpl(overpassUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(q)}`, signal: AbortSignal.timeout?.(10_000) });
    if (!r.ok) throw new Error(`overpass ${r.status}`);
    const els = (await r.json()).elements || [];
    return els.map(e => ({ key: `${e.type}/${e.id}`, name: e.tags?.name, kind: kindOf(e.tags), lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon }))
      .filter(p => p.name && p.kind && Number.isFinite(p.lat))
      .map(p => ({ ...p, d: metres(lat, lng, p.lat, p.lng) }))
      .sort((a, b) => a.d - b.d);
  }
  async function trackDwell(user, lat, lng, acc) {
    if (acc != null && acc > 80) return null; // too imprecise to know where we are
    const [u] = await db.query('SELECT dwell_lat, dwell_lng, dwell_since, dwell_done, place_alerts, couple_id, name FROM users WHERE id=$1', [user.id]);
    if (!u?.couple_id) return null;
    if (!u.dwell_since || metres(u.dwell_lat, u.dwell_lng, lat, lng) > 50) {
      await db.query('UPDATE users SET dwell_lat=$1, dwell_lng=$2, dwell_since=now(), dwell_done=false WHERE id=$3', [lat, lng, user.id]);
      return null;
    }
    if (u.dwell_done || !u.place_alerts || Date.now() - new Date(u.dwell_since).getTime() < dwellMs) return null;
    const [claim] = await db.query('UPDATE users SET dwell_done=true WHERE id=$1 AND NOT dwell_done RETURNING id', [user.id]);
    if (!claim) return null; // another update got there first
    const place = (await placesAround(u.dwell_lat, u.dwell_lng)).find(p => p.d <= 45);
    if (!place) return null;
    const [recent] = await db.query(`SELECT 1 FROM place_alerts WHERE user_id=$1 AND place_key=$2 AND created_at > now() - interval '3 hours'`, [user.id, place.key]);
    if (recent) return null;
    const [partner] = await db.query('SELECT id, gender FROM users WHERE couple_id=$1 AND id<>$2', [u.couple_id, user.id]);
    if (!partner || await locRefused(user.id, partner.id)) return null; // they don't see where I am: not told either
    const id = crypto.randomUUID();
    await db.query('INSERT INTO place_alerts(id,user_id,couple_id,place_key,place_name,kind,lat,lng) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [id, user.id, u.couple_id, place.key, place.name, place.kind, place.lat, place.lng]);
    const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM place_alerts WHERE user_id=$1', [user.id]);
    const msg = alertFor(place.kind, partner.gender || '', u.name, place.name, Number(n));
    const pl = { name: place.name, kind: place.kind, lat: place.lat, lng: place.lng };
    notify(u.couple_id, { kind: 'place_alert', id, by: user.id, place: pl, title: msg.title, body: msg.body }, msg);
    return { id, place: pl, ...msg };
  }

  /* ---------- couples ---------- */
  app.post('/api/couple', auth, async (req, res) => {
    const out = await db.tx(async q => {
      const [u] = await q('SELECT couple_id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
      if (u.couple_id) fail(409, 'Tu es déjà dans un couple');
      for (let i = 0; i < 5; i++) {
        const id = crypto.randomUUID(), code = newCode();
        const [clash] = await q('SELECT 1 FROM couples WHERE code=$1', [code]);
        if (clash) continue;
        await q('INSERT INTO couples(id, code) VALUES($1,$2)', [id, code]);
        await q("UPDATE users SET couple_id=$1, slot='A' WHERE id=$2", [id, req.user.id]);
        return { id, code };
      }
      fail(500, 'Impossible de générer un code, réessaie');
    });
    res.status(201).json(out);
  });

  app.post('/api/couple/join', auth, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) fail(400, 'Le code fait 6 caractères');
    const cid = await db.tx(async q => {
      const [u] = await q('SELECT couple_id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
      if (u.couple_id) fail(409, 'Tu es déjà dans un couple');
      const [c] = await q('SELECT id FROM couples WHERE code=$1 FOR UPDATE', [code]);
      if (!c) fail(404, 'Code introuvable, vérifie-le avec ton ou ta partenaire');
      const members = await q('SELECT slot FROM users WHERE couple_id=$1', [c.id]);
      if (members.length >= 2) fail(409, 'Ce couple est déjà complet');
      const slot = members.some(m => m.slot === 'A') ? 'B' : 'A';
      await q('UPDATE users SET couple_id=$1, slot=$2 WHERE id=$3', [c.id, slot, req.user.id]);
      return c.id;
    });
    notify(cid, { kind: 'partner_joined', by: req.user.id }, { title: `${req.user.name} a rejoint votre duo`, body: 'Donnez-vous votre première mission !' });
    const [p] = await db.query('SELECT id, name FROM users WHERE couple_id=$1 AND id<>$2', [cid, req.user.id]);
    const welcome = await giveWelcome(req.user, p?.name || '', p?.id);
    res.json({ ok: true, ...(welcome ? { welcome } : {}) });
  });

  app.post('/api/couple/leave', auth, needCouple, async (req, res) => {
    await db.tx(async q => {
      const members = await q('SELECT id FROM users WHERE couple_id=$1 FOR UPDATE', [req.user.couple_id]);
      if (members.length > 1) fail(409, 'Ton couple est complet : il ne peut pas être quitté depuis l\'app');
      await q('UPDATE users SET couple_id=NULL, slot=NULL WHERE id=$1', [req.user.id]);
      await q('DELETE FROM couples WHERE id=$1', [req.user.couple_id]);
    });
    res.json({ ok: true });
  });

  /* ---------- missions ---------- */
  const partnerOf = async (q, user) => {
    const [p] = await q('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [user.couple_id, user.id]);
    return p;
  };

  /* ---------- who can exchange missions: the couple, or two friends ----------
     Each mission belongs to a pair: the couple's id, or "f:<id>:<id>" for two friends (couple_id is then empty). */
  const pairId = (a, b) => `f:${[a, b].sort().join(':')}`;
  async function pairFor(user, toId) {
    if (user.couple_id) {
      const p = await partnerOf(db.query, user);
      if (p && (!toId || toId === p.id)) return { to: p.id, coupleId: user.couple_id, pair: user.couple_id };
    }
    if (!toId) fail(409, 'Choisis à qui envoyer la mission');
    toId = String(toId);
    if (toId === user.id) fail(400, 'Choisis quelqu\'un d\'autre que toi');
    if (!(await areFriends(user.id, toId))) fail(403, 'Tu peux envoyer des missions à ton couple et à tes amis');
    return { to: toId, coupleId: null, pair: pairId(user.id, toId) };
  }
  // the mission must be one of mine (given or received): its pair is then used by the route
  const missionPair = async (req, res, next) => {
    const [m] = await db.query('SELECT pair_id FROM missions WHERE id=$1 AND (from_user=$2 OR to_user=$2)', [req.params.id, req.user.id]);
    if (!m) return res.status(404).json({ error: 'Mission introuvable' });
    req.pair = m.pair_id;
    next();
  };
  // live update + lock-screen notification to the pair (couple room, or the two friends)
  const notifyPair = (pair, ev, alert) => (String(pair || '').startsWith('f:') ? notifyUsers(pair.slice(2).split(':'), ev, alert) : notify(pair, ev, alert));

  /* ---------- daily challenge: "je le relève" (it becomes my mission, my partner validates it) or "je te l'envoie" in one tap ---------- */
  app.post('/api/challenge', auth, needCouple, async (req, res) => {
    const how = req.body?.action;
    if (how !== 'take' && how !== 'send') fail(400, 'Action invalide');
    const partner = await partnerOf(db.query, req.user);
    if (!partner) fail(409, 'Ton ou ta partenaire doit d\'abord rejoindre le couple');
    const day = dayKey(localNow(req.user.tz));
    const ch = challengeFor(req.user.couple_id, day);
    // take: from my partner to me (they confirm I did it); send: from me to my partner
    const [from, to] = how === 'take' ? [partner.id, req.user.id] : [req.user.id, partner.id];
    const [already] = await db.query('SELECT id FROM missions WHERE couple_id=$1 AND challenge_day=$2 AND to_user=$3', [req.user.couple_id, day, to]);
    if (already) fail(409, how === 'take' ? 'Tu as déjà relevé le défi du jour' : `Le défi du jour est déjà chez ${partner.name}`);
    // a mission sits on the map: where the person who will do it is (sent by the phone), else their home or last position
    let lat = null, lng = null;
    if (how === 'take' && req.body?.lat != null && req.body?.lng != null) { lat = coord(req.body.lat, 'Latitude', 90); lng = coord(req.body.lng, 'Longitude', 180); }
    if (lat == null) {
      const [u] = await db.query('SELECT home_lat, home_lng, loc_lat, loc_lng FROM users WHERE id=$1', [to]);
      const known = u?.loc_lat != null && (to === req.user.id || !(await locRefused(to, req.user.id)));
      [lat, lng] = known ? [u.loc_lat, u.loc_lng] : u?.home_lat != null ? [u.home_lat, u.home_lng] : [null, null];
    }
    if (lat == null && req.body?.lat != null && req.body?.lng != null) { lat = coord(req.body.lat, 'Latitude', 90); lng = coord(req.body.lng, 'Longitude', 180); }
    if (lat == null) {
      const [u] = await db.query('SELECT home_lat, home_lng, loc_lat, loc_lng FROM users WHERE id=$1', [req.user.id]);
      [lat, lng] = u?.loc_lat != null ? [u.loc_lat, u.loc_lng] : u?.home_lat != null ? [u.home_lat, u.home_lng] : [null, null];
    }
    if (lat == null) fail(400, 'Active ta position pour relever le défi');
    const [r] = await db.query(`INSERT INTO missions(id,couple_id,from_user,to_user,title,description,category,points,challenge_day,challenge_taken,lat,lng,pair_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$2) RETURNING *`, [crypto.randomUUID(), req.user.couple_id, from, to, ch.title, ch.description || null, ch.category, POINT, day, how === 'take', lat, lng]);
    notify(req.user.couple_id, { kind: 'mission_new', id: r.id, by: req.user.id }, how === 'take'
      ? { title: `${req.user.name} relève le défi du jour 🎯`, body: `${ch.title} · tu valideras quand c'est fait` }
      : { title: `Défi du jour de ${req.user.name} 🎯`, body: `${ch.title} · ${money(POINT)}` });
    res.status(201).json(mapMission(r));
  });

  app.post('/api/missions', auth, async (req, res) => {
    const b = req.body || {};
    const pr = await pairFor(req.user, b.to || null);
    const partner = { id: pr.to };
    if (!CATEGORIES.includes(b.category)) fail(400, 'Catégorie invalide');
    const points = POINT;
    const m = {
      id: crypto.randomUUID(),
      title: text(b.title, 'Titre', 2, 60),
      description: optText(b.description, 'Description', 280),
      address: optText(b.address, 'Adresse', 140),
      lat: coord(b.lat, 'Latitude', 90),
      lng: coord(b.lng, 'Longitude', 180),
      dueAt: null,
    };
    if (b.dueAt != null && b.dueAt !== '') {
      const t = Date.parse(b.dueAt);
      if (!Number.isFinite(t)) fail(400, 'Échéance invalide');
      if (t < Date.now() - 60_000) fail(400, "L'échéance est déjà passée");
      if (t > Date.now() + 90 * 86400_000) fail(400, 'Échéance trop lointaine (90 jours max)');
      m.dueAt = new Date(t).toISOString();
    }
    const recur = b.recur == null || b.recur === '' ? null : b.recur;
    if (recur && !['daily', 'weekly'].includes(recur)) fail(400, 'Répétition invalide');
    if (b.autoDone != null && typeof b.autoDone !== 'boolean') fail(400, 'Valeur invalide');
    if (b.mystery != null && typeof b.mystery !== 'boolean') fail(400, 'Valeur invalide');
    if (b.bet != null && typeof b.bet !== 'boolean') fail(400, 'Valeur invalide');
    if (b.bet && (!b.dueAt || b.recur)) fail(400, 'Un pari a besoin d\'une échéance (et ne se répète pas)');
    // a quest: 2 to 5 steps, the 1st is the mission's own place; one point per step
    let steps = null;
    if (b.steps != null) {
      if (!Array.isArray(b.steps) || b.steps.length < 1 || b.steps.length > 4) fail(400, 'Une quête a de 2 à 5 étapes');
      if (b.recur || b.autoDone) fail(400, 'Une quête ne se répète pas et ne se valide pas toute seule');
      steps = [{ title: m.title, lat: m.lat, lng: m.lng, address: m.address }, ...b.steps.map((s, i) => ({
        title: text(s?.title, `Étape ${i + 2}`, 2, 60), lat: coord(s?.lat, 'Latitude', 90), lng: coord(s?.lng, 'Longitude', 180), address: optText(s?.address, 'Adresse', 140),
      }))];
    }
    // a budget is put straight into the partner's pot, so they can pay for it
    const budget = !pr.coupleId || b.budget == null || b.budget === '' || b.budget === 0 ? 0 : cents(b.budget, 'Budget');
    const row = await db.tx(async q => {
      const [r] = await q(
        `INSERT INTO missions(id,couple_id,from_user,to_user,title,description,category,points,lat,lng,address,due_at,budget_cents,recur,series_id,auto_done,pair_id,mystery,bet,steps)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING *`,
        [m.id, pr.coupleId, req.user.id, partner.id, m.title, m.description, b.category, steps ? steps.length * points : points, m.lat, m.lng, m.address, m.dueAt, budget || null, recur, recur ? m.id : null, !!b.autoDone, pr.pair, !!b.mystery, !!b.bet, steps ? JSON.stringify(steps) : null]);
      if (budget) { // the budget becomes a transfer to make: it reaches the pot only once the partner confirms receiving it
        await q(`INSERT INTO wallet_tx(id,couple_id,owner,by_user,kind,amount_cents,note,mission_id,status) VALUES($1,$2,$3,$4,'credit',$5,$6,$7,'pending')`,
          [crypto.randomUUID(), req.user.couple_id, partner.id, req.user.id, budget, m.title, m.id]);
      }
      return r;
    });
    notifyPair(pr.pair, { kind: 'mission_new', id: m.id, by: req.user.id },
      b.mystery ? { title: `🎁 Mission mystère de ${req.user.name}`, body: `Ouvre-la pour découvrir ce qui t'attend${shows('scores') ? ` · ${money(points)}` : ''}` }
        : b.bet ? { title: `🎲 ${req.user.name} te lance un pari`, body: `${m.title} · réussie à temps : ${money(points * 2)}, sinon −${money(points)}` }
        : { title: `Nouvelle mission de ${req.user.name}`, body: `${m.title}${shows('scores') ? ` · ${money(points)}` : ''}${budget ? ` · budget ${eur(budget)} à recevoir` : ''}` });
    res.status(201).json(mapMission(row));
  });

  // a quest: « J'y suis » at the current step; the next one appears, the last one finishes the mission
  const STEP_M = 150;

  app.post('/api/missions/:id/step', auth, missionPair, async (req, res) => {
    const [m] = await db.query('SELECT * FROM missions WHERE id=$1 AND pair_id=$2', [req.params.id, req.pair]);
    if (!m || !m.steps) fail(404, 'Quête introuvable');
    if (m.to_user !== req.user.id) fail(403, 'Seule la personne qui fait la quête avance');
    if (m.status !== 'open') fail(409, 'La quête n\'est plus en cours');
    const steps = JSON.parse(m.steps), i = m.step_idx || 0, cur = steps[i];
    const lat = coord(req.body?.lat, 'Latitude', 90), lng = coord(req.body?.lng, 'Longitude', 180);
    const far = Math.round(metres(lat, lng, cur.lat, cur.lng));
    if (far > STEP_M + Math.min(Number(req.body?.acc) || 0, 50)) return res.status(409).json({ error: `Encore ${far < 1000 ? `${far} m` : `${(far / 1000).toFixed(1).replace('.', ',')} km`} avant l'étape « ${cur.title} »`, far });
    const last = i >= steps.length - 1;
    const [r] = last
      ? await db.query(`UPDATE missions SET status='done', done_at=now(), step_idx=$3 WHERE id=$1 AND step_idx=$2 AND status='open' RETURNING *`, [m.id, i, i + 1])
      : await db.query(`UPDATE missions SET step_idx=$3, lat=$4, lng=$5, address=$6 WHERE id=$1 AND step_idx=$2 AND status='open' RETURNING *`, [m.id, i, i + 1, steps[i + 1].lat, steps[i + 1].lng, steps[i + 1].address || '']);
    if (!r) fail(409, 'La quête a déjà avancé');
    notifyPair(req.pair, { kind: last ? 'mission_done' : 'mission_step', id: m.id, by: req.user.id },
      last ? { title: `${req.user.name} a fini ta quête 🏁`, body: `${m.title} : à toi de valider` }
        : { title: `${req.user.name} a passé l'étape ${i + 1}/${steps.length} 🗺️`, body: `${cur.title} ✓ · prochaine : ${steps[i + 1].title}` });
    res.json(missionFor(r, req.user.id));
  });

  // open a mystery mission: its title appears, the sender is told
  app.post('/api/missions/:id/reveal', auth, missionPair, async (req, res) => {
    const [m] = await db.query('SELECT * FROM missions WHERE id=$1 AND to_user=$2 AND mystery', [req.params.id, req.user.id]);
    if (!m) fail(404, 'Mission introuvable');
    if (m.revealed_at) return res.json(mapMission(m));
    const [r] = await db.query('UPDATE missions SET revealed_at=now() WHERE id=$1 AND revealed_at IS NULL RETURNING *', [m.id]);
    if (r) notifyPair(req.pair, { kind: 'mission_reveal', id: r.id, by: req.user.id }, { title: `${req.user.name} a découvert ta mission mystère 🎁`, body: r.title });
    res.json(mapMission(r || m));
  });

  // "relancer": a gentle nudge on an open mission I gave (once every 2 hours)
  const NUDGE_GAP = Number(process.env.NUDGE_GAP_MS) || 2 * 3600_000;
  app.post('/api/missions/:id/nudge', auth, missionPair, async (req, res) => {
    const [m] = await db.query('SELECT * FROM missions WHERE id=$1', [req.params.id]);
    if (!m || m.from_user !== req.user.id) fail(403, 'Seule la personne qui a donné la mission peut relancer');
    if (m.status !== 'open') fail(409, 'La mission n\'est plus en cours');
    if (m.nudged_at && Date.now() - new Date(m.nudged_at).getTime() < NUDGE_GAP) fail(429, 'Tu as déjà relancé il y a peu : laisse-lui un peu de temps 😉');
    const [r] = await db.query('UPDATE missions SET nudged_at=now() WHERE id=$1 RETURNING *', [m.id]);
    notifyPair(req.pair, { kind: 'mission_nudge', id: m.id, by: req.user.id, to: m.to_user },
      { title: `${req.user.name} te relance 👀`, body: hidden(m, m.to_user) ? 'Ta mission mystère t\'attend 🎁' : m.title });
    res.json(mapMission(r));
  });

  const transition = (sql, whoField, from, kind, notFound, alert, extra) => async (req, res) => {
    const params = [req.params.id, req.pair, req.user.id];
    if (extra) params.push(await extra(req));
    const [row] = await db.query(sql, params);
    if (!row) {
      const [m] = await db.query('SELECT status, from_user, to_user FROM missions WHERE id=$1 AND pair_id=$2', [req.params.id, req.pair]);
      if (!m) fail(404, 'Mission introuvable');
      if (m[whoField] !== req.user.id) fail(403, notFound);
      fail(409, m.status === from ? 'Action impossible' : 'La mission a déjà changé de statut');
    }
    notifyPair(req.pair, { kind, id: row.id, by: req.user.id }, alert(req.user, row));
    res.json(mapMission(row));
  };

  // optional photo proof: must be an image this user uploaded in this couple
  const proofOf = async req => {
    const id = req.body?.proofId;
    if (id == null || id === '') return null;
    const [img] = await db.query('SELECT id FROM images WHERE id=$1 AND owner=$2', [String(id), req.user.id]);
    if (!img) fail(400, 'Photo introuvable');
    return img.id;
  };

  app.post('/api/missions/:id/done', auth, missionPair, async (req, res) => {
    const proofId = await proofOf(req);
    const sc = req.body?.spentCents;
    const spent = String(req.pair).startsWith('f:') || sc == null || sc === '' || sc === 0 ? 0 : cents(sc, 'Montant dépensé');
    const row = await db.tx(async q => {
      await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
      const [r] = await q(`UPDATE missions SET status='done', done_at=now(), proof_id=$4, spent_cents=$5 WHERE id=$1 AND pair_id=$2 AND to_user=$3 AND status='open' AND steps IS NULL RETURNING *`,
        [req.params.id, req.pair, req.user.id, proofId, spent || null]);
      if (!r) return null;
      if (spent) {
        const pot = await potOf(q, req.user.id);
        if (spent > pot) fail(409, `Ta cagnotte ne contient que ${eur(pot)}`);
        await q(`INSERT INTO wallet_tx(id,couple_id,owner,by_user,kind,amount_cents,note,mission_id,proof_id) VALUES($1,$2,$3,$3,'spend',$4,$5,$6,$7)`,
          [crypto.randomUUID(), req.user.couple_id, req.user.id, spent, r.title, r.id, proofId]);
      }
      return r;
    });
    if (!row) {
      const [m] = await db.query('SELECT status, to_user FROM missions WHERE id=$1 AND pair_id=$2', [req.params.id, req.pair]);
      if (!m) fail(404, 'Mission introuvable');
      if (m.to_user !== req.user.id) fail(403, 'Seule la personne qui a reçu la mission peut la terminer');
      fail(409, 'La mission a déjà changé de statut');
    }
    notifyPair(req.pair, { kind: 'mission_done', id: row.id, by: req.user.id },
      { title: `${req.user.name} a terminé une mission`, body: `À valider : ${row.title}${spent ? ` · ${eur(spent)} dépensés` : ''}${row.proof_id ? ' (photo jointe)' : ''}` });
    res.json(mapMission(row));
  });

  // recurring mission: once one is won, the next one is set up (same place, due one day / one week later)
  const spawnNext = async (q, r) => {
    if (!r.recur) return null;
    const step = r.recur === 'daily' ? 86400_000 : 7 * 86400_000;
    let t = (r.due_at ? new Date(r.due_at).getTime() : Date.now()) + step;
    while (t < Date.now() + 60_000) t += step;
    const [n] = await q(`INSERT INTO missions(id,couple_id,from_user,to_user,title,description,category,points,lat,lng,address,due_at,recur,series_id,auto_done,pair_id)
      SELECT $2,couple_id,from_user,to_user,title,description,category,points,lat,lng,address,$3,recur,COALESCE(series_id,id),auto_done,pair_id FROM missions WHERE id=$1 RETURNING *`,
      [r.id, crypto.randomUUID(), new Date(t).toISOString()]);
    return n;
  };
  const nextLabel = n => (n ? ` · prochaine le ${new Date(n.due_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}` : '');

  app.post('/api/missions/:id/validate', auth, missionPair, async (req, res) => {
    const out = await db.tx(async q => {
      // a bet done in time pays double
      const [r] = await q(`UPDATE missions SET status='validated', validated_at=now(), points = CASE WHEN bet AND due_at IS NOT NULL AND done_at <= due_at THEN points*2 ELSE points END
        WHERE id=$1 AND pair_id=$2 AND from_user=$3 AND status='done' RETURNING *`,
        [req.params.id, req.pair, req.user.id]);
      return r ? { r, next: await spawnNext(q, r) } : null;
    });
    if (!out) {
      const [m] = await db.query('SELECT status, from_user FROM missions WHERE id=$1 AND pair_id=$2', [req.params.id, req.pair]);
      if (!m) fail(404, 'Mission introuvable');
      if (m.from_user !== req.user.id) fail(403, 'Seule la personne qui a donné la mission peut la valider');
      fail(409, 'La mission a déjà changé de statut');
    }
    notifyPair(req.pair, { kind: 'mission_validated', id: out.r.id, by: req.user.id },
      { title: `Mission réussie !${shows('scores') ? ` +${money(out.r.points)}` : ''}`, body: `${req.user.name} a validé : ${out.r.title}${nextLabel(out.next)}` });
    res.json({ ...mapMission(out.r), next: out.next ? mapMission(out.next) : null });
  });

  // "done when I get there": the phone of the person doing it reports the arrival, and the mission is won at once
  app.post('/api/missions/:id/arrive', auth, missionPair, async (req, res) => {
    const out = await db.tx(async q => {
      // a later occurrence of a recurring mission only counts close to its due time (no chain of wins while staying on site)
      const [r] = await q(`UPDATE missions SET status='validated', done_at=now(), validated_at=now(), auto_at=now(), points = CASE WHEN bet AND due_at IS NOT NULL AND now() <= due_at THEN points*2 ELSE points END
        WHERE id=$1 AND pair_id=$2 AND to_user=$3 AND status='open' AND auto_done
          AND (series_id IS NULL OR series_id = id OR due_at IS NULL OR due_at <= now() + interval '12 hours') RETURNING *`, [req.params.id, req.pair, req.user.id]);
      return r ? { r, next: await spawnNext(q, r) } : null;
    });
    if (!out) {
      const [m] = await db.query('SELECT status, to_user, auto_done FROM missions WHERE id=$1 AND pair_id=$2', [req.params.id, req.pair]);
      if (!m) fail(404, 'Mission introuvable');
      if (m.to_user !== req.user.id) fail(403, 'Seule la personne qui a reçu la mission peut la terminer');
      if (!m.auto_done) fail(409, 'Cette mission se termine à la main');
      if (m.status === 'open') fail(409, 'Trop tôt : cette mission compte à partir de 12 h avant son échéance');
      fail(409, 'La mission a déjà changé de statut');
    }
    notifyPair(req.pair, { kind: 'mission_validated', id: out.r.id, by: req.user.id },
      { title: `${req.user.name} est arrivé·e sur place ✓`, body: `Mission réussie automatiquement : ${out.r.title}${nextLabel(out.next)}` });
    res.json({ ...mapMission(out.r), next: out.next ? mapMission(out.next) : null });
  });

  // the giver stops a recurring mission (the current one stays)
  app.post('/api/missions/:id/stop-repeat', auth, missionPair, async (req, res) => {
    const [r] = await db.query(`UPDATE missions SET recur=NULL WHERE id=$1 AND pair_id=$2 AND from_user=$3 AND recur IS NOT NULL RETURNING *`,
      [req.params.id, req.pair, req.user.id]);
    if (!r) {
      const [m] = await db.query('SELECT from_user FROM missions WHERE id=$1 AND pair_id=$2', [req.params.id, req.pair]);
      if (!m) fail(404, 'Mission introuvable');
      fail(m.from_user !== req.user.id ? 403 : 409, m.from_user !== req.user.id ? 'Seule la personne qui a donné la mission peut faire ça' : 'Cette mission ne se répète pas');
    }
    notifyPair(req.pair, { kind: 'mission_changed', id: r.id, by: req.user.id });
    res.json(mapMission(r));
  });

  /* ---------- reactions: an emoji and/or a little note on a mission that is done ---------- */
  const EMOJIS = ['❤️', '😍', '😂', '🔥', '👏', '🥹'];
  app.put('/api/missions/:id/reaction', auth, missionPair, async (req, res) => {
    const b = req.body || {};
    const emoji = b.emoji == null || b.emoji === '' ? null : String(b.emoji);
    if (emoji && !EMOJIS.includes(emoji)) fail(400, 'Réaction invalide');
    const note = optText(b.note, 'Petit mot', 140);
    if (!emoji && !note) fail(400, 'Choisis une réaction ou écris un mot');
    const [m] = await db.query('SELECT id, title, status FROM missions WHERE id=$1 AND pair_id=$2', [req.params.id, req.pair]);
    if (!m) fail(404, 'Mission introuvable');
    if (m.status !== 'done' && m.status !== 'validated') fail(409, 'On réagit à une mission terminée');
    await db.query(`INSERT INTO reactions(mission_id,user_id,emoji,note) VALUES($1,$2,$3,$4)
      ON CONFLICT (mission_id,user_id) DO UPDATE SET emoji=EXCLUDED.emoji, note=EXCLUDED.note, created_at=now()`, [m.id, req.user.id, emoji, note]);
    notifyPair(req.pair, { kind: 'reaction', id: m.id, by: req.user.id },
      { title: `${req.user.name} a réagi ${emoji || '💬'}`, body: note ? `« ${note} » · ${m.title}` : m.title });
    res.json({ ok: true });
  });
  app.delete('/api/missions/:id/reaction', auth, missionPair, async (req, res) => {
    await db.query('DELETE FROM reactions WHERE mission_id=$1 AND user_id=$2 AND mission_id IN (SELECT id FROM missions WHERE pair_id=$3)', [req.params.id, req.user.id, req.pair]);
    notifyPair(req.pair, { kind: 'reaction', id: req.params.id, by: req.user.id });
    res.json({ ok: true });
  });

  const imgLimit = limiter({ windowMs: 60_000, max: 20 });
  const routeLimitGif = limiter({ windowMs: 60_000, max: 40 });
  const sniff = b => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg'
    : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? 'image/png'
      : b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : null);

  /* ---------- chat: one conversation per couple, per pair of friends, per circle ---------- */
  const chatLimit = limiter({ windowMs: 60_000, max: 40 }); // 40 messages a minute, more is a runaway
  const dmId = (a, b) => `dm:${[a, b].sort().join(':')}`;
  const areFriends = async (a, b) => (await db.query('SELECT 1 FROM friendships WHERE user_a=$1 AND user_b=$2', [a < b ? a : b, a < b ? b : a])).length > 0;
  // who is in a conversation, if this person may use it
  async function convOf(user, raw) {
    const conv = String(raw || (user.couple_id ? `couple:${user.couple_id}` : ''));
    let m;
    if ((m = /^couple:([\w-]{1,64})$/.exec(conv))) {
      if (m[1] !== user.couple_id) fail(404, 'Discussion introuvable');
      const ids = (await db.query('SELECT id FROM users WHERE couple_id=$1', [m[1]])).map(r => r.id);
      if (ids.length < 2) fail(409, 'Ton ou ta partenaire doit d\'abord rejoindre le couple');
      return { conv, kind: 'couple', ids, coupleId: m[1] };
    }
    if ((m = /^dm:([\w-]{1,64}):([\w-]{1,64})$/.exec(conv))) {
      if (m[1] >= m[2] || (user.id !== m[1] && user.id !== m[2]) || !(await areFriends(m[1], m[2]))) fail(404, 'Discussion introuvable');
      return { conv, kind: 'dm', ids: [m[1], m[2]] };
    }
    if ((m = /^circle:([\w-]{1,64})$/.exec(conv))) {
      const rows = await db.query('SELECT cm.user_id, c.name FROM circle_members cm JOIN circles c ON c.id=cm.circle_id WHERE cm.circle_id=$1', [m[1]]);
      if (!rows.some(r => r.user_id === user.id)) fail(404, 'Discussion introuvable');
      return { conv, kind: 'circle', ids: rows.map(r => r.user_id), circleId: m[1], name: rows[0].name };
    }
    fail(404, 'Discussion introuvable');
  }
  app.get('/api/messages', auth, async (req, res) => {
    const c = await convOf(req.user, req.query.conv);
    const before = req.query.before ? Date.parse(req.query.before) : NaN;
    const rows = await db.query(`SELECT * FROM messages WHERE conv=$1 AND (expires_at IS NULL OR expires_at > now()) ${Number.isFinite(before) ? 'AND created_at < $2' : ''} ORDER BY created_at DESC, id DESC LIMIT 50`,
      Number.isFinite(before) ? [c.conv, new Date(before).toISOString()] : [c.conv]);
    const reacts = rows.length ? await db.query('SELECT * FROM message_reactions WHERE message_id = ANY($1)', [rows.map(r => r.id)]) : [];
    const votes = rows.some(r => r.poll) ? await db.query('SELECT * FROM msg_votes WHERE message_id = ANY($1)', [rows.filter(r => r.poll).map(r => r.id)]) : [];
    const hidden = await blockedBy(req.user.id); // people I blocked: their messages in a circle are hidden for me
    const [t] = await db.query('SELECT hours FROM conv_ttl WHERE conv=$1', [c.conv]);
    const pins = await db.query(`SELECT * FROM messages WHERE conv=$1 AND pinned_at IS NOT NULL AND (expires_at IS NULL OR expires_at > now()) ORDER BY pinned_at DESC LIMIT 3`, [c.conv]);
    res.json({ messages: rows.reverse().filter(m => !hidden.has(m.from_user)).map(m => mapMsg(m, reacts, votes)), more: rows.length === 50, ttl: t?.hours || 0,
      pinned: pins.filter(m => !hidden.has(m.from_user) && !m.once).map(m => mapMsg(m)) });
  });

  // « … est en train d'écrire » : a signal to the others of the conversation, at most every 2 s, never a notification
  const typingAt = new Map();
  app.post('/api/typing', auth, async (req, res) => {
    const c = await convOf(req.user, req.body?.conv);
    const k = `${req.user.id}|${c.conv}`, now = Date.now();
    if (now - (typingAt.get(k) || 0) > 2000) {
      typingAt.set(k, now);
      if (typingAt.size > 5000) typingAt.clear();
      notifyUsers(c.ids.filter(id => id !== req.user.id), { kind: 'typing', by: req.user.id, conv: c.conv, on: req.body?.on !== false });
    }
    res.json({ ok: true });
  });

  // pin a message at the top of the conversation (3 at most), for everyone in it
  app.post('/api/messages/:id/pin', auth, async (req, res) => {
    const [m] = await db.query('SELECT * FROM messages WHERE id=$1', [req.params.id]);
    if (!m) fail(404, 'Message introuvable');
    const c = await convOf(req.user, m.conv);
    const on = req.body?.on !== false;
    if (on && m.once) fail(400, 'Un message à vue unique ne s\'épingle pas');
    if (on && !m.pinned_at) {
      const [{ n }] = await db.query('SELECT count(*)::int AS n FROM messages WHERE conv=$1 AND pinned_at IS NOT NULL AND (expires_at IS NULL OR expires_at > now())', [c.conv]);
      if (n >= 3) fail(409, '3 messages épinglés au plus : désépingles-en un d\'abord');
    }
    const [u] = await db.query(`UPDATE messages SET pinned_at=${on ? 'COALESCE(pinned_at, now())' : 'NULL'}, pinned_by=$2 WHERE id=$1 RETURNING *`, [m.id, on ? req.user.id : null]);
    notifyUsers(c.ids, { kind: 'pin', by: req.user.id, conv: c.conv, id: m.id, on });
    res.json(mapMsg(u));
  });

  // live location in a message: the sender's phone sends its position while it lasts; « Arrêter » ends it
  app.post('/api/messages/:id/live', auth, async (req, res) => {
    const [m] = await db.query('SELECT * FROM messages WHERE id=$1 AND from_user=$2 AND live_until IS NOT NULL', [req.params.id, req.user.id]);
    if (!m) fail(404, 'Partage introuvable');
    const c = await convOf(req.user, m.conv);
    if (req.body?.stop) {
      await db.query('UPDATE messages SET live_until=LEAST(live_until, now()) WHERE id=$1', [m.id]);
      notifyUsers(c.ids, { kind: 'live_pos', by: req.user.id, conv: c.conv, id: m.id, stop: true });
      return res.json({ ok: true });
    }
    if (new Date(m.live_until) < new Date()) fail(410, 'Le partage de position est terminé');
    const lat = Number(req.body?.lat), lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) fail(400, 'Position invalide');
    const [u] = await db.query('UPDATE messages SET live_lat=$2, live_lng=$3, live_at=now() WHERE id=$1 RETURNING live_at', [m.id, lat, lng]);
    notifyUsers(c.ids.filter(id => id !== req.user.id), { kind: 'live_pos', by: req.user.id, conv: c.conv, id: m.id, lat, lng, at: iso(u.live_at) });
    res.json({ ok: true });
  });

  // pin a whole conversation at the top of my list (just for me)
  app.post('/api/convs/pin', auth, async (req, res) => {
    const c = await convOf(req.user, req.body?.conv);
    if (req.body?.on === false) await db.query('DELETE FROM conv_pins WHERE user_id=$1 AND conv=$2', [req.user.id, c.conv]);
    else {
      const [{ n }] = await db.query('SELECT count(*)::int AS n FROM conv_pins WHERE user_id=$1', [req.user.id]);
      if (n >= 5) fail(409, '5 discussions épinglées au plus');
      await db.query('INSERT INTO conv_pins(user_id, conv) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.user.id, c.conv]);
    }
    res.json({ ok: true });
  });
  // search in one conversation (text only), newest first
  app.get('/api/messages/search', auth, async (req, res) => {
    const c = await convOf(req.user, req.query.conv);
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (q.length < 2) return res.json({ messages: [] });
    const like = `%${q.replace(/[\\%_]/g, x => `\\${x}`)}%`;
    const rows = await db.query(`SELECT * FROM messages WHERE conv=$1 AND body ILIKE $2 AND NOT once AND (expires_at IS NULL OR expires_at > now()) ORDER BY created_at DESC LIMIT 40`, [c.conv, like]);
    const hidden = await blockedBy(req.user.id);
    res.json({ messages: rows.filter(m => !hidden.has(m.from_user)).map(m => mapMsg(m)) });
  });
  // the messages around one message (to jump to a search result)
  app.get('/api/messages/around', auth, async (req, res) => {
    const c = await convOf(req.user, req.query.conv);
    const [m] = await db.query('SELECT * FROM messages WHERE id=$1 AND conv=$2', [String(req.query.id || ''), c.conv]);
    if (!m) fail(404, 'Message introuvable');
    const rows = await db.query(`SELECT * FROM messages WHERE conv=$1 AND (expires_at IS NULL OR expires_at > now()) AND created_at >= $2 ORDER BY created_at ASC, id ASC LIMIT 80`, [c.conv, m.created_at]);
    const before = await db.query(`SELECT * FROM messages WHERE conv=$1 AND (expires_at IS NULL OR expires_at > now()) AND created_at < $2 ORDER BY created_at DESC LIMIT 10`, [c.conv, m.created_at]);
    const all = [...before.reverse(), ...rows];
    const reacts = all.length ? await db.query('SELECT * FROM message_reactions WHERE message_id = ANY($1)', [all.map(r => r.id)]) : [];
    const votes = all.some(r => r.poll) ? await db.query('SELECT * FROM msg_votes WHERE message_id = ANY($1)', [all.filter(r => r.poll).map(r => r.id)]) : [];
    const hidden = await blockedBy(req.user.id);
    res.json({ messages: all.filter(x => !hidden.has(x.from_user)).map(x => mapMsg(x, reacts, votes)), more: before.length === 10 });
  });
  // one message in a conversation, from the app or from a message sent later (the same checks, the same notifications)
  const GIF_HOST = /^https:\/\/media\d?\.giphy\.com\//;
  async function createMessage(user, c, b, cid = null) {
    const media = b.media ? await storeMedia(user, b.media, c.conv) : null;
    // a poll: a question and 2 to 4 answers
    let poll = null;
    if (b.poll) {
      const p = b.poll;
      if (!Array.isArray(p.options) || p.options.length < 2 || p.options.length > 4) fail(400, 'Un sondage a de 2 à 4 réponses');
      poll = { q: text(p.q, 'La question', 2, 120), options: p.options.map((o, i) => text(o, `Réponse ${i + 1}`, 1, 40)) };
    }
    const once = b.once === true;
    if (once && poll) fail(400, 'Un sondage ne peut pas être à vue unique');
    // a sticker of Balisou's own set, or a GIF from GIPHY
    const st = b.sticker ? stickerOf(String(b.sticker)) : null;
    if (b.sticker && !st) fail(400, 'Sticker inconnu');
    if (shows('fidelite') && st?.tier && tierIndex(await tierNow(user.id)) < tierIndex(st.tier)) fail(403, `Sticker réservé au palier ${TIERS[tierIndex(st.tier)].name}`);
    if (st?.rare && !(await ownedOf(user.id)).has(`sticker-${st.id}`)) fail(403, 'Sticker rare : à gagner à la roue du jour');
    let gif = null;
    if (b.gif) {
      const g = b.gif;
      if (!GIF_HOST.test(String(g.url || '')) || String(g.url).length > 400) fail(400, 'GIF invalide');
      gif = { url: String(g.url), still: GIF_HOST.test(String(g.still || '')) ? String(g.still) : null, w: Math.min(2000, Math.max(1, Number(g.w) || 200)), h: Math.min(2000, Math.max(1, Number(g.h) || 200)) };
    }
    // my position, live for a while (15 min, 1 h or 8 h): the map in the message follows me
    let live = null;
    if (b.live) {
      const mins = [15, 60, 480].includes(Number(b.live.minutes)) ? Number(b.live.minutes) : 60;
      const lat = Number(b.live.lat), lng = Number(b.live.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) fail(400, 'Position invalide');
      live = { until: new Date(Date.now() + mins * 60e3).toISOString(), lat, lng };
    }
    // a mini-game or a full-screen effect
    let game = null, effect = null;
    if (b.game) {
      if (c.ids.length !== 2) fail(400, 'Les jeux se jouent à deux');
      const other = c.ids.find(i => i !== user.id);
      if (b.game === 'ttt') game = { t: 'ttt', players: [user.id, other], board: Array(9).fill(null), turn: other };
      else if (b.game === 'rps') game = { t: 'rps', players: [user.id, other], picks: ['r', 'p', 's'].includes(b.pick) ? { [user.id]: b.pick } : {} };
      else fail(400, 'Jeu inconnu');
    }
    if (b.effect) {
      const fx = effectOf(String(b.effect));
      if (!fx) fail(400, 'Effet inconnu');
      if (fx.price && !(await ownedOf(user.id)).has(`burst-${fx.id}`)) fail(403, 'Effet à débloquer dans la boutique');
      effect = fx;
    }
    const body = game ? (game.t === 'ttt' ? '🎮 Morpion : à toi de jouer !' : '✊ Pierre-feuille-ciseaux') : effect ? `${effect.e} ${effect.t}` : live ? '📍 Position en direct' : poll ? poll.q : st ? `${st.e} ${st.t}` : gif ? optText(b.body, 'Message', 1000) || 'GIF' : media ? optText(b.body, 'Message', 1000) : text(b.body, 'Message', 1, 1000);
    const transcript = media?.kind === 'voice' ? optText(b.transcript, 'Texte du vocal', 2000) || null : null;
    // the message it answers: a few of its words are kept with the answer (still there if the first one disappears)
    let rep = null;
    if (b.replyTo) {
      const [o] = await db.query('SELECT * FROM messages WHERE id=$1 AND conv=$2', [String(b.replyTo), c.conv]);
      if (!o) fail(404, 'Message introuvable');
      const snip = o.once ? '👀 Vue unique' : o.poll ? `🗳️ ${o.body}` : o.sticker || o.gif ? o.body : o.media_kind === 'photo' && !o.body ? '📷 Photo' : o.media_kind === 'voice' ? '🎤 Message vocal' : o.body;
      rep = { id: o.id, from: o.from_user, snip: String(snip || '').slice(0, 90) };
    }
    const [ttl] = await db.query('SELECT hours FROM conv_ttl WHERE conv=$1', [c.conv]);
    const [m] = await db.query(`INSERT INTO messages(id,couple_id,conv,from_user,body,media_id,media_kind,media_secs,poll,once,expires_at,reply_to,reply_from,reply_snip,sticker,gif,transcript,live_until,live_lat,live_lng,live_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, CASE WHEN $11::int > 0 THEN now() + make_interval(hours => $11::int) END,$12,$13,$14,$15,$16,$17,$18,$19,$20, CASE WHEN $18::timestamptz IS NOT NULL THEN now() END) RETURNING *`,
      [cid || crypto.randomUUID(), c.coupleId || null, c.conv, user.id, body, media?.id || null, media?.kind || null, media?.secs || null, poll ? JSON.stringify(poll) : null, once, ttl?.hours || 0,
        rep?.id || null, rep?.from || null, rep?.snip || null, st?.id || null, gif ? JSON.stringify(gif) : null, transcript, live?.until || null, live?.lat ?? null, live?.lng ?? null]);
    if (game || effect) Object.assign(m, (await db.query('UPDATE messages SET game=$2, effect=$3 WHERE id=$1 RETURNING game, effect', [m.id, game ? JSON.stringify(game) : null, effect?.id || null]))[0]);
    const msg = mapMsg(m);
    const said = c.kind !== 'couple' && isShocking(body) ? '🙈 Message masqué' : once ? (media?.kind === 'photo' ? '👀 Photo à vue unique' : '👀 Message à vue unique') : poll ? `🗳️ Sondage : ${poll.q}` : gif ? 'GIF' : body || (media?.kind === 'voice' ? '🎤 Message vocal' : '📷 Photo');
    const short = said.length > 140 ? `${said.slice(0, 137)}…` : said;
    const ev = { kind: 'message', id: m.id, by: user.id, conv: c.conv, message: msg };
    if (c.kind === 'couple') notify(c.coupleId, ev, { title: `${user.name} 💬`, body: short });
    else notifyUsers(c.ids, ev, { title: c.kind === 'circle' ? `${c.name} · ${user.name}` : `${user.name} 💬`, body: short });
    return msg;
  }
  app.post('/api/messages', auth, chatLimit, async (req, res) => {
    const c = await convOf(req.user, req.body?.conv);
    // a message written offline is sent again with the same id: never twice
    const cid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.body?.cid || '') ? req.body.cid.toLowerCase() : null;
    if (cid) {
      const [old] = await db.query('SELECT * FROM messages WHERE id=$1', [cid]);
      if (old && old.from_user === req.user.id) return res.status(200).json(mapMsg(old));
      if (old) fail(409, 'Message déjà envoyé');
    }
    res.status(201).json(await createMessage(req.user, c, req.body || {}, cid));
  });
  // disappearing messages: everyone in the conversation sees the choice (and who made it)
  const TTLS = [0, 24, 168, 720];
  app.put('/api/messages/ttl', auth, async (req, res) => {
    const c = await convOf(req.user, req.body?.conv);
    const hours = Number(req.body?.hours);
    if (!TTLS.includes(hours)) fail(400, 'Durée inconnue');
    if (hours) await db.query(`INSERT INTO conv_ttl(conv,hours,by_user) VALUES($1,$2,$3) ON CONFLICT (conv) DO UPDATE SET hours=EXCLUDED.hours, by_user=EXCLUDED.by_user, at=now()`, [c.conv, hours, req.user.id]);
    else await db.query('DELETE FROM conv_ttl WHERE conv=$1', [c.conv]);
    const ev = { kind: 'message_ttl', by: req.user.id, conv: c.conv, hours };
    if (c.kind === 'couple') notify(c.coupleId, ev); else notifyUsers(c.ids, ev);
    res.json({ ttl: hours });
  });
  /* ---------- calls, audio or video, between two people (WebRTC: the server only passes the messages) ---------- */
  const calls = new Map(); // id -> { id, conv, from, to, video, state: ring|on|end, at, on }
  const CALL_RING_MS = 45_000;
  const callLimit = limiter({ windowMs: 60_000, max: 300 });
  const callOf = (id, uid) => { const k = calls.get(String(id)); if (!k || (k.from !== uid && k.to !== uid)) fail(404, 'Appel introuvable'); return k; };
  const pubCall = k => ({ id: k.id, conv: k.conv, from: k.from, to: k.to, video: k.video, state: k.state, at: new Date(k.at).toISOString() });
  // the servers that help two phones find each other (STUN; TURN when set, for strict networks)
  app.get('/api/calls/ice', auth, (req, res) => {
    const ice = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    if (process.env.TURN_URL) ice.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USER || '', credential: process.env.TURN_PASS || '' });
    res.json({ iceServers: ice });
  });
  // a call that rings for me right now (the app opened from the notification)
  app.get('/api/calls/active', auth, (req, res) => {
    const k = [...calls.values()].find(c => c.to === req.user.id && c.state === 'ring' && Date.now() - c.at < CALL_RING_MS);
    res.json({ call: k ? pubCall(k) : null });
  });
  app.post('/api/calls', auth, callLimit, async (req, res) => {
    const c = await convOf(req.user, req.body?.conv);
    if (c.kind === 'circle') fail(400, 'Les appels se font à deux');
    const to = c.ids.find(i => i !== req.user.id);
    if ((await blockedBy(to)).has(req.user.id) || (await blockedBy(req.user.id)).has(to)) fail(403, 'Appel impossible');
    const video = req.body?.video === true;
    // already in a call: busy
    const busy = [...calls.values()].some(k => k.state !== 'end' && Date.now() - k.at < 4 * 3600e3 && [k.from, k.to].includes(to) && (k.state === 'on' || Date.now() - k.at < CALL_RING_MS));
    if (busy) fail(409, 'Déjà en appel');
    const k = { id: crypto.randomUUID(), conv: c.conv, from: req.user.id, to, video, state: 'ring', at: Date.now(), on: null };
    calls.set(k.id, k);
    notifyUsers([to], { kind: 'call_ring', id: k.id, by: req.user.id, conv: c.conv, call: pubCall(k), name: req.user.name },
      { title: video ? `🎥 ${req.user.name} t'appelle en vidéo` : `📞 ${req.user.name} t'appelle`, body: 'Ouvre Balisou pour répondre' });
    setTimeout(() => { if (k.state === 'ring') endCall(k, 'missed').catch(() => {}); }, CALL_RING_MS + 2000);
    res.status(201).json(pubCall(k));
  });
  // the end of a call leaves a line in the conversation: missed, declined, or how long it lasted
  async function endCall(k, why) {
    if (k.state === 'end') return;
    const was = k.state; k.state = 'end';
    const secs = k.on ? Math.round((Date.now() - k.on) / 1000) : 0;
    const icon = k.video ? '🎥' : '📞';
    const line = was === 'on' ? `${icon} Appel ${k.video ? 'vidéo ' : ''}· ${secs < 60 ? `${secs} s` : `${Math.floor(secs / 60)} min ${String(secs % 60).padStart(2, '0')}`}`
      : why === 'declined' ? `${icon} Appel refusé` : `${icon} Appel manqué`;
    notifyUsers([k.from, k.to], { kind: 'call_signal', id: k.id, by: null, conv: k.conv, type: 'end', why });
    try {
      const [u] = await db.query('SELECT * FROM users WHERE id=$1', [k.from]);
      const c = u && await convOf(u, k.conv);
      if (c) {
        const [m] = await db.query('INSERT INTO messages(id,couple_id,conv,from_user,body) VALUES($1,$2,$3,$4,$5) RETURNING *', [crypto.randomUUID(), c.coupleId || null, c.conv, k.from, line]);
        const ev = { kind: 'message', id: m.id, by: k.from, conv: c.conv, message: mapMsg(m) };
        const missed = was !== 'on' && why === 'missed';
        if (c.kind === 'couple') notify(c.coupleId, ev, missed ? { title: `${icon} Appel manqué`, body: `${u.name} a essayé de t'appeler` } : undefined);
        else notifyUsers(c.ids, ev, missed ? { title: `${icon} Appel manqué`, body: `${u.name} a essayé de t'appeler` } : undefined);
      }
    } catch (e) { logger.warn?.(`appel: ${e.message}`); }
    setTimeout(() => calls.delete(k.id), 60_000);
  }
  app.post('/api/calls/:id/signal', auth, callLimit, async (req, res) => {
    const k = callOf(req.params.id, req.user.id);
    const type = String(req.body?.type || '');
    if (!['offer', 'answer', 'ice', 'accept', 'decline', 'end', 'video'].includes(type)) fail(400, 'Signal inconnu');
    if (k.state === 'end') fail(410, 'Appel terminé');
    const other = k.from === req.user.id ? k.to : k.from;
    if (type === 'accept') { if (req.user.id !== k.to || k.state !== 'ring') fail(409, 'Appel déjà pris'); k.state = 'on'; k.on = Date.now(); }
    if (type === 'decline' || type === 'end') { await endCall(k, type === 'decline' ? 'declined' : k.state === 'ring' ? 'missed' : 'hangup'); return res.json({ ok: true }); }
    const data = req.body?.data;
    if (data != null && JSON.stringify(data).length > 20_000) fail(413, 'Signal trop lourd');
    notifyUsers([other], { kind: 'call_signal', id: k.id, by: req.user.id, conv: k.conv, type, data: data ?? null });
    res.json({ ok: true, call: pubCall(k) });
  });

  /* ---------- loyalty: points over the last 90 days → a tier (Bronze → Couronne), its looks and its room ---------- */
  const loyaltyCache = new Map(); // userId -> { at, data }
  async function loyaltyOf(uid, fresh = false) {
    if (!shows('fidelite')) return { score: 0, tier: 'bronze', next: null, parts: {}, lifetime: 0 };
    const hit = loyaltyCache.get(uid);
    if (!fresh && hit && Date.now() - hit.at < 10 * 60_000) return hit.data;
    const since = `now() - interval '90 days'`;
    const one = async (sql) => Number((await db.query(sql, [uid]))[0]?.n || 0);
    const [done, given, days, dates, stories, moments, trips, msgs, life, wheel] = await Promise.all([
      one(`SELECT count(*) AS n FROM missions WHERE to_user=$1 AND status='validated' AND validated_at > ${since}`),
      one(`SELECT count(*) AS n FROM missions WHERE from_user=$1 AND to_user<>$1 AND status='validated' AND validated_at > ${since}`),
      one(`SELECT count(DISTINCT d) AS n FROM (SELECT date_trunc('day', created_at) AS d FROM messages WHERE from_user=$1 AND created_at > ${since}
           UNION SELECT date_trunc('day', created_at) FROM missions WHERE (from_user=$1 OR to_user=$1) AND created_at > ${since}) x`),
      one(`SELECT count(*) AS n FROM dates WHERE (from_user=$1 OR to_user=$1) AND status='accepted' AND created_at > ${since}`),
      one(`SELECT count(*) AS n FROM stories WHERE user_id=$1 AND created_at > ${since}`).catch(() => 0),
      one(`SELECT count(*) AS n FROM moment_shots WHERE user_id=$1 AND at > ${since}`).catch(() => 0),
      one(`SELECT count(*) AS n FROM trips WHERE user_id=$1 AND status='arrived' AND started_at > ${since}`).catch(() => 0),
      one(`SELECT count(*) AS n FROM messages WHERE from_user=$1 AND created_at > ${since}`),
      one(`SELECT count(*) AS n FROM missions WHERE to_user=$1 AND status='validated'`),
      one(`SELECT COALESCE(sum(points),0) AS n FROM wheel_spins WHERE user_id=$1 AND at > ${since}`).catch(() => 0),
    ]);
    const parts = [['missions', done * 10], ['given', given * 4], ['days', days * 3], ['dates', dates * 8], ['stories', stories * 4], ['moments', moments * 5], ['trips', trips * 3], ['messages', Math.min(150, Math.round(msgs * 0.3))], ['wheel', wheel]];
    const score = parts.reduce((a, [, v]) => a + v, 0);
    const t = tierOf(score), i = tierIndex(t.id), next = TIERS[i + 1] || null;
    const data = { score, tier: t.id, next: next ? { tier: next.id, at: next.min, left: next.min - score } : null, parts: Object.fromEntries(parts), lifetime: life };
    loyaltyCache.set(uid, { at: Date.now(), data });
    if (loyaltyCache.size > 5000) loyaltyCache.clear();
    const [u] = await db.query('SELECT tier FROM users WHERE id=$1', [uid]);
    if (u && u.tier !== t.id) {
      await db.query('UPDATE users SET tier=$2 WHERE id=$1', [uid, t.id]);
      if (tierIndex(t.id) > tierIndex(u.tier)) notifyUsers([uid], { kind: 'tier_up', by: null, tier: t.id }, { title: `${t.icon} Tu passes ${t.name} !`, body: 'De nouveaux bonus sont débloqués dans Balisou' });
    }
    return data;
  }
  app.get('/api/loyalty', auth, async (req, res) => res.json(await loyaltyOf(req.user.id, req.query.fresh === '1')));
  const tierNow = async uid => (await loyaltyOf(uid)).tier;

  /* ---------- stories: a photo or a video (30 s), with a caption, for 24 hours, seen by one's people ---------- */
  const STORY_MS = 24 * 3600e3;
  const storyLimit = limiter({ windowMs: 60_000, max: 20 });
  // who sees my stories: my partner, my friends, the people of my circles (not those I blocked or who blocked me)
  async function storyPeople(user) {
    const ids = new Set(await relatedIds(user.id));
    if (user.couple_id) for (const r of await db.query('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [user.couple_id, user.id])) ids.add(r.id);
    const blocked = await db.query('SELECT blocker, blocked FROM blocks WHERE blocker=$1 OR blocked=$1', [user.id]);
    for (const b of blocked) { ids.delete(b.blocker); ids.delete(b.blocked); }
    return [...ids];
  }
  const VIDEO = b => (b.length > 12 && b.toString('ascii', 4, 8) === 'ftyp' ? (b.toString('ascii', 8, 10) === 'qt' ? 'video/quicktime' : 'video/mp4')
    : b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 ? 'video/webm' : null);
  // the people who see a story of mine with this audience
  async function audienceOf(user, audience) {
    const people = await storyPeople(user);
    if (audience === 'couple') return user.couple_id ? (await db.query('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [user.couple_id, user.id])).map(r => r.id).filter(id => people.includes(id)) : [];
    if (audience === 'close') { const close = new Set((await db.query('SELECT friend_id FROM close_friends WHERE user_id=$1', [user.id])).map(r => r.friend_id)); return people.filter(id => close.has(id)); }
    return people;
  }
  // can I see this story of someone else (already one of my people)?
  async function seeRule(me) {
    const closeOf = new Set((await db.query('SELECT user_id FROM close_friends WHERE friend_id=$1', [me.id])).map(r => r.user_id));
    const partner = me.couple_id ? (await db.query('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [me.couple_id, me.id]))[0]?.id : null;
    return s => s.user_id === me.id || !s.audience || s.audience === 'all' || (s.audience === 'couple' && s.user_id === partner) || (s.audience === 'close' && closeOf.has(s.user_id));
  }
  const mapStory = (s, me, views = []) => {
    const mine = s.user_id === me;
    const v = views.filter(x => x.story_id === s.id);
    return { id: s.id, kind: s.kind, caption: s.caption, secs: s.secs || null, at: iso(s.created_at), expiresAt: iso(s.expires_at), media: s.media_id,
      ...(s.kind === 'text' ? { bg: s.bg || 0 } : {}), ...(mine ? { audience: s.audience || 'all' } : {}), ...(s.frame ? { frame: s.frame } : {}),
      ...(s.place_lat != null ? { place: { name: s.place_name || '', lat: s.place_lat, lng: s.place_lng } } : {}),
      seen: mine || v.some(x => x.user_id === me), liked: v.some(x => x.user_id === me && x.liked),
      ...(mine ? { views: v.length, likes: v.filter(x => x.liked).length } : {}) };
  };
  app.post('/api/stories', auth, storyLimit, async (req, res) => {
    const b = req.body || {};
    const kind = b.kind === 'video' ? 'video' : b.kind === 'text' ? 'text' : 'photo';
    // who sees it: everyone of mine, my couple only, or my close friends
    const audience = ['all', 'couple', 'close'].includes(b.audience) ? b.audience : 'all';
    if (audience === 'couple' && !req.user.couple_id) fail(400, 'Tu n\'es pas en couple dans Balisou');
    let buf = null, mime = null;
    if (kind !== 'text') {
      const m = /^data:([a-z]+\/[a-z0-9.+-]+)(;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || ''));
      if (!m) fail(400, 'Photo ou vidéo invalide');
      buf = Buffer.from(m[3], 'base64');
      mime = kind === 'video' ? VIDEO(buf) : sniff(buf);
      if (!mime) fail(400, kind === 'video' ? 'Format de vidéo non reconnu' : 'Format de photo non reconnu');
      if (buf.length > (kind === 'video' ? 12_000_000 : 1_800_000)) fail(413, kind === 'video' ? 'Vidéo trop lourde' : 'Photo trop lourde');
    }
    const caption = kind === 'text' ? text(b.caption, 'Le texte', 1, 300) : optText(b.caption, 'Légende', 200) || '';
    const perk = perksOf(await tierNow(req.user.id));
    const secs = kind === 'video' ? Math.min(perk.storySecs + 1, Math.max(1, Number(b.secs) || 10)) : null;
    if (kind === 'video' && Number(b.secs) > perk.storySecs + 1) fail(400, `Vidéo trop longue (${perk.storySecs} s max)`);
    const [{ n }] = await db.query(`SELECT count(*)::int AS n FROM stories WHERE user_id=$1 AND expires_at > now()`, [req.user.id]);
    if (n >= 30) fail(409, 'Déjà 30 stories en ligne');
    let pl = null; // where it was taken, if the author kept it
    if (b.place != null) {
      const lat = Number(b.place.lat), lng = Number(b.place.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) fail(400, 'Lieu invalide');
      pl = { name: optText(b.place.name, 'Nom du lieu', 120) || '', lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
    }
    let frame = null; // an animated frame bought in the shop
    if (b.frame) {
      if (!frameOf(String(b.frame))) fail(400, 'Cadre inconnu');
      if (!(await ownedOf(req.user.id)).has(`sframe-${b.frame}`)) fail(403, 'Cadre à débloquer dans la boutique');
      frame = String(b.frame);
    }
    const mid = buf ? crypto.randomUUID() : null;
    if (buf) await db.query('INSERT INTO story_media(id,owner,mime,data) VALUES($1,$2,$3,$4)', [mid, req.user.id, mime, buf]);
    const bg = kind === 'text' ? Math.max(0, Math.min(7, Math.round(Number(b.bg) || 0))) : null;
    const [s] = await db.query('INSERT INTO stories(id,user_id,media_id,kind,caption,secs,expires_at,place_name,place_lat,place_lng,audience,bg,frame) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *',
      [crypto.randomUUID(), req.user.id, mid, kind, caption, secs, new Date(Date.now() + perk.storyHours * 3600e3).toISOString(), pl?.name ?? null, pl?.lat ?? null, pl?.lng ?? null, audience, bg, frame]);
    notifyUsers(await audienceOf(req.user, audience), { kind: 'story', by: req.user.id, id: s.id });
    res.status(201).json(mapStory(s, req.user.id));
  });
  // my people's stories (and mine), unseen first
  app.get('/api/stories', auth, async (req, res) => {
    const people = await storyPeople(req.user);
    const ids = [req.user.id, ...people];
    const can = await seeRule(req.user);
    const rows = (await db.query(`SELECT s.*, u.name, u.avatar_id FROM stories s JOIN users u ON u.id=s.user_id WHERE s.user_id = ANY($1) AND s.expires_at > now() ORDER BY s.created_at`, [ids])).filter(can);
    const views = rows.length ? await db.query('SELECT story_id, user_id, liked FROM story_views WHERE story_id = ANY($1)', [rows.map(r => r.id)]) : [];
    const nicks = new Map((await db.query('SELECT target, name FROM nicknames WHERE owner=$1', [req.user.id])).map(r => [r.target, r.name]));
    const by = new Map();
    for (const r of rows) {
      if (!by.has(r.user_id)) by.set(r.user_id, { user: { id: r.user_id, name: nicks.get(r.user_id) || r.name, avatarId: r.avatar_id || null }, stories: [] });
      by.get(r.user_id).stories.push(mapStory(r, req.user.id, views.filter(v => r.user_id === req.user.id || v.user_id === req.user.id)));
    }
    const list = [...by.values()].map(g => ({ ...g, unseen: g.stories.some(s => !s.seen), last: g.stories[g.stories.length - 1].at }));
    list.sort((a, b) => (a.user.id === req.user.id ? -1 : b.user.id === req.user.id ? 1 : (b.unseen - a.unseen) || b.last.localeCompare(a.last)));
    res.json({ stories: list });
  });
  async function storyFor(user, id) {
    const [s] = await db.query('SELECT * FROM stories WHERE id=$1 AND expires_at > now()', [String(id)]);
    if (!s || (s.user_id !== user.id && (!(await storyPeople(user)).includes(s.user_id) || !(await seeRule(user))(s)))) fail(404, 'Story introuvable');
    return s;
  }
  // the photo or the video (with byte ranges: the iPhone reads videos in pieces)
  app.get('/api/stories/media/:id', auth, async (req, res) => {
    const [s] = await db.query('SELECT s.id, s.user_id, s.expires_at FROM stories s WHERE s.media_id=$1', [req.params.id]);
    if (!s) fail(404, 'Story introuvable');
    if (s.user_id !== req.user.id) await storyFor(req.user, s.id); // mine: also after the 24 h (my Souvenirs)
    const [m] = await db.query('SELECT mime, data FROM story_media WHERE id=$1', [req.params.id]);
    if (!m) fail(404, 'Story introuvable');
    const buf = Buffer.from(m.data);
    res.setHeader('Content-Type', m.mime); res.setHeader('Accept-Ranges', 'bytes'); res.setHeader('Cache-Control', 'private, max-age=86400');
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.get('range') || '');
    if (r) {
      const start = r[1] ? +r[1] : Math.max(0, buf.length - +r[2]), end = r[1] && r[2] ? Math.min(+r[2], buf.length - 1) : buf.length - 1;
      if (start >= buf.length || start > end) { res.status(416).setHeader('Content-Range', `bytes */${buf.length}`); return res.end(); }
      res.status(206).setHeader('Content-Range', `bytes ${start}-${end}/${buf.length}`);
      res.setHeader('Content-Length', String(end - start + 1));
      return res.end(buf.subarray(start, end + 1));
    }
    res.setHeader('Content-Length', String(buf.length));
    res.end(buf);
  });
  app.post('/api/stories/:id/view', auth, async (req, res) => {
    const s = await storyFor(req.user, req.params.id);
    if (s.user_id !== req.user.id) await db.query('INSERT INTO story_views(story_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [s.id, req.user.id]);
    res.json({ ok: true });
  });
  app.post('/api/stories/:id/like', auth, async (req, res) => {
    const s = await storyFor(req.user, req.params.id);
    if (s.user_id === req.user.id) fail(400, 'C\'est ta propre story 😄');
    const on = req.body?.on !== false;
    const [was] = await db.query('SELECT liked FROM story_views WHERE story_id=$1 AND user_id=$2', [s.id, req.user.id]);
    await db.query('INSERT INTO story_views(story_id,user_id,liked) VALUES($1,$2,$3) ON CONFLICT (story_id,user_id) DO UPDATE SET liked=EXCLUDED.liked', [s.id, req.user.id, on]);
    if (on && !was?.liked) notifyUsers([s.user_id], { kind: 'story_like', by: req.user.id, id: s.id }, { title: `❤️ ${req.user.name} a aimé ta story`, body: s.caption || (s.kind === 'video' ? '🎬 Ta vidéo' : s.kind === 'text' ? '✍️ Ta story' : '📸 Ta photo') });
    res.json({ liked: on });
  });
  // answering a story: a message in our chat, with a reminder of the story
  app.post('/api/stories/:id/reply', auth, chatLimit, async (req, res) => {
    const s = await storyFor(req.user, req.params.id);
    if (s.user_id === req.user.id) fail(400, 'C\'est ta propre story 😄');
    const [u] = await db.query('SELECT couple_id FROM users WHERE id=$1', [s.user_id]);
    const conv = u?.couple_id && u.couple_id === req.user.couple_id ? `couple:${u.couple_id}` : (await areFriends(req.user.id, s.user_id)) ? dmId(req.user.id, s.user_id) : null;
    if (!conv) fail(409, 'Ajoute d\'abord cette personne en ami pour lui répondre');
    const c = await convOf(req.user, conv);
    const body = text(req.body?.body, 'Message', 1, 1000);
    const msg = await createMessage(req.user, c, { body });
    const snip = `${s.kind === 'video' ? '🎬' : s.kind === 'text' ? '✍️' : '📸'} Story${s.caption ? ` : ${s.caption}` : ''}`.slice(0, 90);
    await db.query('UPDATE messages SET reply_to=$2, reply_from=$3, reply_snip=$4 WHERE id=$1', [msg.id, s.id, s.user_id, snip]);
    res.status(201).json({ ...msg, reply: { id: s.id, from: s.user_id, snip, story: true } });
  });
  app.get('/api/stories/:id/views', auth, async (req, res) => {
    const s = await storyFor(req.user, req.params.id);
    if (s.user_id !== req.user.id) fail(403, 'Seule la personne qui a publié la story voit qui l\'a vue');
    const rows = await db.query('SELECT v.user_id, v.liked, v.at, u.name, u.avatar_id FROM story_views v JOIN users u ON u.id=v.user_id WHERE v.story_id=$1 ORDER BY v.liked DESC, v.at DESC', [s.id]);
    res.json({ views: rows.map(r => ({ id: r.user_id, name: r.name, avatarId: r.avatar_id || null, liked: r.liked, at: iso(r.at) })) });
  });
  app.delete('/api/stories/:id', auth, async (req, res) => {
    const [s] = await db.query('DELETE FROM stories WHERE id=$1 AND user_id=$2 RETURNING media_id', [req.params.id, req.user.id]);
    if (!s) fail(404, 'Story introuvable');
    if (s.media_id) await db.query('DELETE FROM story_media WHERE id=$1', [s.media_id]);
    res.json({ ok: true });
  });
  // after their time, photo and text stories stay 2 years in their author's Souvenirs (private); videos go (too heavy)
  async function sweepStories() {
    const old = await db.query(`DELETE FROM stories WHERE (expires_at < now() AND kind='video') OR expires_at < now() - interval '730 days' RETURNING media_id`);
    const ids = old.map(o => o.media_id).filter(Boolean);
    if (ids.length) await db.query('DELETE FROM story_media WHERE id = ANY($1)', [ids]);
    return old.length;
  }
  // my Souvenirs: my stories once their 24 h are over, newest first; « Il y a 1 an » = the same day of past years
  app.get('/api/stories/souvenirs', auth, async (req, res) => {
    const rows = await db.query(`SELECT * FROM stories WHERE user_id=$1 AND expires_at <= now() ORDER BY created_at DESC LIMIT 300`, [req.user.id]);
    const tz = (await db.query('SELECT tz FROM users WHERE id=$1', [req.user.id]))[0]?.tz;
    const today = localNow(tz), md = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const list = rows.map(r => ({ ...mapStory(r, req.user.id), views: undefined, likes: undefined }));
    const dayOf = at => { const d = localNow(tz, new Date(at)); return { y: d.getFullYear(), md: `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }; };
    res.json({ souvenirs: list, onThisDay: list.filter(x => { const d = dayOf(x.at); return d.md === md && d.y < today.getFullYear(); }) });
  });
  app.delete('/api/stories/souvenirs/:id', auth, async (req, res) => {
    const [s] = await db.query('DELETE FROM stories WHERE id=$1 AND user_id=$2 AND expires_at <= now() RETURNING media_id', [req.params.id, req.user.id]);
    if (!s) fail(404, 'Souvenir introuvable');
    if (s.media_id) await db.query('DELETE FROM story_media WHERE id=$1', [s.media_id]);
    res.json({ ok: true });
  });
  // my close friends: who sees my « Proches » stories
  app.get('/api/stories/close', auth, async (req, res) => {
    res.json({ ids: (await db.query('SELECT friend_id FROM close_friends WHERE user_id=$1', [req.user.id])).map(r => r.friend_id) });
  });
  app.put('/api/stories/close', auth, async (req, res) => {
    const want = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids.map(String))].slice(0, 200) : fail(400, 'Liste invalide');
    const people = new Set(await storyPeople(req.user));
    const ids = want.filter(id => people.has(id));
    await db.query('DELETE FROM close_friends WHERE user_id=$1', [req.user.id]);
    for (const id of ids) await db.query('INSERT INTO close_friends(user_id, friend_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.user.id, id]);
    res.json({ ids });
  });
  app.locals.sweepStories = sweepStories;

  // messages sent later: written now, they leave by themselves at the chosen time (1 min to 1 year ahead)
  const mapSched = s => ({ id: s.id, conv: s.conv, body: s.body, at: iso(s.send_at) });
  app.get('/api/messages/scheduled', auth, async (req, res) => {
    const c = await convOf(req.user, req.query.conv);
    res.json({ scheduled: (await db.query('SELECT * FROM scheduled_messages WHERE conv=$1 AND from_user=$2 ORDER BY send_at', [c.conv, req.user.id])).map(mapSched) });
  });
  app.post('/api/messages/scheduled', auth, chatLimit, async (req, res) => {
    const c = await convOf(req.user, req.body?.conv);
    const body = text(req.body?.body, 'Message', 1, 1000);
    const at = Date.parse(req.body?.at);
    if (!Number.isFinite(at) || at < Date.now() + 50_000) fail(400, 'Choisis une heure dans le futur');
    if (at > Date.now() + 366 * 86400e3) fail(400, 'Pas plus d\'un an à l\'avance');
    const [{ n }] = await db.query('SELECT count(*)::int AS n FROM scheduled_messages WHERE from_user=$1', [req.user.id]);
    if (n >= 30) fail(409, 'Trop de messages programmés en attente');
    const [s] = await db.query('INSERT INTO scheduled_messages(id,conv,from_user,body,send_at) VALUES($1,$2,$3,$4,$5) RETURNING *', [crypto.randomUUID(), c.conv, req.user.id, body, new Date(at).toISOString()]);
    res.status(201).json(mapSched(s));
  });
  app.delete('/api/messages/scheduled/:id', auth, async (req, res) => {
    const gone = await db.query('DELETE FROM scheduled_messages WHERE id=$1 AND from_user=$2 RETURNING id', [req.params.id, req.user.id]);
    if (!gone.length) fail(404, 'Message introuvable');
    res.json({ ok: true });
  });
  async function runScheduled() {
    const due = await db.query('DELETE FROM scheduled_messages WHERE id IN (SELECT id FROM scheduled_messages WHERE send_at <= now() ORDER BY send_at LIMIT 50) RETURNING *');
    for (const s of due) {
      try {
        const [u] = await db.query('SELECT * FROM users WHERE id=$1', [s.from_user]);
        if (!u) continue;
        const c = await convOf(u, s.conv); // still friends / still in the circle, or it doesn't leave
        await createMessage(u, c, { body: s.body });
      } catch (e) { logger.warn?.(`message programmé ${s.id}: ${e.message}`); }
    }
    return due.length;
  }
  app.locals.runScheduled = runScheduled;
  // GIFs (GIPHY): only when a GIPHY key is set on the server
  app.get('/api/gifs', auth, routeLimitGif, async (req, res) => {
    const key = process.env.GIPHY_KEY;
    if (!key) return res.json({ on: false, gifs: [] });
    const q = String(req.query.q || '').trim().slice(0, 60);
    const base = process.env.GIPHY_URL || 'https://api.giphy.com';
    const lang = String(req.get('x-loove-lang') || 'fr').slice(0, 2);
    const url = q ? `${base}/v1/gifs/search?api_key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&limit=24&rating=${minorOf(req.user) ? 'g' : 'pg-13'}&lang=${lang}` : `${base}/v1/gifs/trending?api_key=${encodeURIComponent(key)}&limit=24&rating=${minorOf(req.user) ? 'g' : 'pg-13'}`;
    try {
      const d = await (await fetch(url, { signal: AbortSignal.timeout(5000) })).json();
      res.json({ on: true, gifs: (d.data || []).map(g => ({ id: g.id, url: g.images?.fixed_width?.url, still: g.images?.fixed_width_still?.url, w: Number(g.images?.fixed_width?.width) || 200, h: Number(g.images?.fixed_width?.height) || 200 })).filter(g => GIF_HOST.test(g.url || '')) });
    } catch { res.json({ on: true, gifs: [], error: 'GIF indisponibles pour le moment' }); }
  });
  // "vu": everything the others sent until now is read
  app.post('/api/messages/read', auth, async (req, res) => {
    const c = await convOf(req.user, req.body?.conv);
    let n = 0;
    if (c.kind === 'circle') n = (await db.query('UPDATE circle_members SET last_read_at=now() WHERE circle_id=$1 AND user_id=$2 RETURNING 1', [c.circleId, req.user.id])).length;
    else n = (await db.query(`UPDATE messages SET read_at=now() WHERE conv=$1 AND from_user<>$2 AND read_at IS NULL RETURNING id`, [c.conv, req.user.id])).length;
    const ev = { kind: 'message_read', by: req.user.id, conv: c.conv, at: new Date().toISOString() };
    if (n && c.kind === 'couple') notify(c.coupleId, ev);
    else if (n) notifyUsers(c.ids, ev);
    res.json({ read: n });
  });

  // a poll: my vote (changing it is allowed)
  app.post('/api/messages/:id/vote', auth, async (req, res) => {
    const [m] = await db.query('SELECT * FROM messages WHERE id=$1', [req.params.id]);
    if (!m || !m.poll) fail(404, 'Sondage introuvable');
    const c = await convOf(req.user, m.conv);
    const n = JSON.parse(m.poll).options.length, choice = Number(req.body?.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice >= n) fail(400, 'Réponse invalide');
    await db.query(`INSERT INTO msg_votes(message_id,user_id,choice) VALUES($1,$2,$3) ON CONFLICT (message_id,user_id) DO UPDATE SET choice=EXCLUDED.choice, at=now()`, [m.id, req.user.id, choice]);
    const votes = Object.fromEntries((await db.query('SELECT user_id, choice FROM msg_votes WHERE message_id=$1', [m.id])).map(v => [v.user_id, v.choice]));
    const ev = { kind: 'message_poll', by: req.user.id, conv: c.conv, id: m.id, votes };
    const p = JSON.parse(m.poll);
    const alert = m.from_user !== req.user.id ? { title: `${req.user.name} a voté 🗳️`, body: `${p.q} → ${p.options[choice]}` } : null;
    if (c.kind === 'couple') notify(c.coupleId, ev, alert); else notifyUsers(c.ids, ev, alert);
    res.json({ votes });
  });
  // seen only once: opening gives the content one time, then it's gone for everyone
  app.post('/api/messages/:id/open', auth, async (req, res) => {
    const [m] = await db.query('SELECT * FROM messages WHERE id=$1', [req.params.id]);
    if (!m || !m.once) fail(404, 'Message introuvable');
    const c = await convOf(req.user, m.conv);
    if (m.from_user === req.user.id) fail(403, 'C\'est toi qui l\'as envoyé : seul ton proche peut l\'ouvrir');
    const [r] = await db.query('UPDATE messages SET opened_at=now() WHERE id=$1 AND opened_at IS NULL RETURNING *', [m.id]);
    if (!r) fail(410, 'Déjà ouvert : ce message a disparu');
    const ev = { kind: 'message_opened', by: req.user.id, conv: c.conv, id: m.id, at: iso(r.opened_at) };
    if (c.kind === 'couple') notify(c.coupleId, ev); else notifyUsers(c.ids, ev);
    res.json({ body: r.body, media: r.media_id ? { id: r.media_id, kind: r.media_kind, secs: r.media_secs || null } : null });
  });
  // a screenshot of a « vue unique » (iPhone app): the sender is told
  app.post('/api/messages/:id/screenshot', auth, async (req, res) => {
    const [m] = await db.query('SELECT * FROM messages WHERE id=$1', [req.params.id]);
    if (!m || !m.once) fail(404, 'Message introuvable');
    const c = await convOf(req.user, m.conv);
    if (m.from_user !== req.user.id) notifyUsers([m.from_user], { kind: 'message_shot', by: req.user.id, conv: c.conv, id: m.id }, { title: `📸 ${req.user.name} a fait une capture d'écran`, body: 'de ton message à vue unique' });
    res.json({ ok: true });
  });

  // a reaction on a message (one per person; the same emoji again removes it)
  const REACTS = new Set(['❤️', '😂', '😮', '😢', '👍', '🔥']);
  app.post('/api/messages/:id/react', auth, async (req, res) => {
    const [m] = await db.query('SELECT * FROM messages WHERE id=$1', [req.params.id]);
    if (!m) fail(404, 'Message introuvable');
    const c = await convOf(req.user, m.conv);
    const emoji = req.body?.emoji ?? null;
    if (emoji !== null && !REACTS.has(emoji)) fail(400, 'Réaction invalide');
    if (emoji === null) await db.query('DELETE FROM message_reactions WHERE message_id=$1 AND user_id=$2', [m.id, req.user.id]);
    else await db.query(`INSERT INTO message_reactions(message_id,user_id,emoji) VALUES($1,$2,$3) ON CONFLICT (message_id,user_id) DO UPDATE SET emoji=EXCLUDED.emoji, at=now()`, [m.id, req.user.id, emoji]);
    const reactions = Object.fromEntries((await db.query('SELECT user_id, emoji FROM message_reactions WHERE message_id=$1', [m.id])).map(r => [r.user_id, r.emoji]));
    const ev = { kind: 'message_react', by: req.user.id, conv: c.conv, id: m.id, reactions };
    const alert = emoji && m.from_user !== req.user.id ? { title: `${req.user.name} a réagi ${emoji}`, body: m.body ? (m.body.length > 80 ? `${m.body.slice(0, 79)}…` : m.body) : m.media_kind === 'voice' ? 'à ton vocal' : 'à ta photo' } : null;
    if (c.kind === 'couple') notify(c.coupleId, ev, alert); else notifyUsers(c.ids, ev, alert);
    res.json({ reactions });
  });

  /* ---------- photos and voice messages of a conversation, memories ---------- */
  const AUDIO = b => (b.length > 12 && b.toString('ascii', 4, 8) === 'ftyp' ? 'audio/mp4'
    : b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 ? 'audio/webm'
      : b.toString('ascii', 0, 4) === 'OggS' ? 'audio/ogg' : null);
  async function storeMedia(user, media, conv) {
    const kind = media?.kind;
    if (kind !== 'photo' && kind !== 'voice') fail(400, 'Pièce jointe invalide');
    const m = /^data:([a-z]+\/[a-z0-9.+-]+)(;codecs=[^;,]+)?;base64,([A-Za-z0-9+/=]+)$/.exec(String(media.data || ''));
    if (!m) fail(400, 'Pièce jointe invalide');
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length < 100) fail(400, 'Pièce jointe invalide');
    if (buf.length > 1_600_000) fail(413, kind === 'voice' ? 'Vocal trop long' : 'Photo trop lourde');
    const mime = kind === 'photo' ? sniff(buf) : AUDIO(buf);
    if (!mime) fail(400, kind === 'photo' ? 'Format de photo non reconnu' : 'Format audio non reconnu');
    const secs = kind === 'voice' ? Math.max(1, Math.min(120, Math.round(Number(media.secs) || 1))) : null;
    const id = crypto.randomUUID();
    await db.query('INSERT INTO images(id, owner, couple_id, mime, data, conv) VALUES($1,$2,$3,$4,$5,$6)', [id, user.id, conv.startsWith('couple:') ? user.couple_id : null, mime, buf, conv]);
    return { id, kind, secs };
  }
  // memories: a photo for a mission done, an activity, or just a moment; for the couple or a circle
  app.get('/api/memories', auth, async (req, res) => {
    const c = await convOf(req.user, req.query.scope);
    const rows = await db.query('SELECT * FROM memories WHERE scope=$1 AND vault=$2 ORDER BY created_at DESC LIMIT 200', [c.conv, req.query.vault === '1']);
    const titles = new Map();
    const mids = rows.map(r => r.mission_id).filter(Boolean), aids = rows.map(r => r.activity_id).filter(Boolean);
    if (mids.length) for (const r of await db.query('SELECT id, title FROM missions WHERE id = ANY($1)', [mids])) titles.set(r.id, r.title);
    if (aids.length) for (const r of await db.query('SELECT id, title FROM activities WHERE id = ANY($1)', [aids])) titles.set(r.id, r.title);
    res.json({ memories: rows.map(r => ({ id: r.id, by: r.by_user, imageId: r.image_id, caption: r.caption, at: iso(r.created_at),
      about: titles.get(r.mission_id) || titles.get(r.activity_id) || null, missionId: r.mission_id || null, activityId: r.activity_id || null, vault: !!r.vault })) });
  });
  app.post('/api/memories', auth, imgLimit, async (req, res) => {
    const c = await convOf(req.user, req.body?.scope);
    const caption = optText(req.body?.caption, 'Légende', 140);
    let missionId = null, activityId = null;
    if (req.body?.missionId) {
      if (c.kind !== 'couple') fail(400, 'Mission inconnue');
      const [mi] = await db.query('SELECT id FROM missions WHERE id=$1 AND couple_id=$2', [String(req.body.missionId), c.coupleId]);
      if (!mi) fail(404, 'Mission introuvable'); missionId = mi.id;
    }
    if (req.body?.activityId) {
      const [a] = await db.query('SELECT * FROM activities WHERE id=$1', [String(req.body.activityId)]);
      if (!a || !(await activityPeople(a)).includes(req.user.id)) fail(404, 'Activité introuvable'); activityId = a.id;
    }
    const media = await storeMedia(req.user, { kind: 'photo', data: req.body?.data }, c.conv);
    const vault = req.body?.vault === true;
    const [r] = await db.query('INSERT INTO memories(id,scope,by_user,image_id,caption,mission_id,activity_id,vault) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [crypto.randomUUID(), c.conv, req.user.id, media.id, caption, missionId, activityId, vault]);
    const ev = { kind: 'memory', id: r.id, by: req.user.id, conv: c.conv };
    const alert = vault ? { title: `${req.user.name} a ajouté une photo au coffre 🔐`, body: 'Elle n\'apparaît que dans votre coffre' } : { title: `${req.user.name} a ajouté un souvenir 📸`, body: caption || (c.kind === 'circle' ? c.name : 'Dans votre album') };
    if (c.kind === 'couple') notify(c.coupleId, ev, alert); else notifyUsers(c.ids, ev, alert);
    res.status(201).json({ id: r.id, imageId: media.id });
  });
  app.delete('/api/memories/:id', auth, async (req, res) => {
    const [r] = await db.query('DELETE FROM memories WHERE id=$1 AND by_user=$2 RETURNING *', [req.params.id, req.user.id]);
    if (!r) fail(404, 'Souvenir introuvable');
    await db.query('DELETE FROM images WHERE id=$1 AND owner=$2', [r.image_id, req.user.id]);
    res.json({ ok: true });
  });

  /* ---------- friends: an invitation link, then a circle of friends ---------- */
  const inviteLimit = limiter({ windowMs: 60_000, max: 30 });
  const newInviteCode = () => Array.from(crypto.randomBytes(8), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
  async function inviteCode(user, reset = false) {
    if (user.invite_code && !reset) return user.invite_code;
    for (let i = 0; i < 5; i++) {
      const code = newInviteCode();
      const ok = await db.query('UPDATE users SET invite_code=$1 WHERE id=$2 AND NOT EXISTS (SELECT 1 FROM users WHERE invite_code=$1) RETURNING id', [code, user.id]);
      if (ok.length) { user.invite_code = code; return code; }
    }
    fail(500, 'Réessaie dans un instant');
  }
  app.get('/api/invite', auth, async (req, res) => res.json({ code: await inviteCode(req.user) }));
  app.post('/api/invite/reset', auth, async (req, res) => res.json({ code: await inviteCode(req.user, true) }));
  // public: who invites (first name only), for the welcome screen of someone without an account
  app.get('/api/invite/:code', inviteLimit, async (req, res) => {
    const code = String(req.params.code || '').toUpperCase();
    const [u] = /^[A-Z0-9]{6,12}$/.test(code) ? await db.query('SELECT name FROM users WHERE invite_code=$1', [code]) : [];
    if (!u) fail(404, 'Lien d\'invitation invalide ou remplacé');
    res.json({ name: u.name });
  });
  app.post('/api/friends', auth, inviteLimit, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const [u] = /^[A-Z0-9]{6,12}$/.test(code) ? await db.query('SELECT id, name, couple_id FROM users WHERE invite_code=$1', [code]) : [];
    if (!u) fail(404, 'Lien d\'invitation invalide ou remplacé');
    if (u.id === req.user.id) fail(400, 'C\'est ton propre lien 😄');
    if (req.user.couple_id && u.couple_id === req.user.couple_id) fail(409, `${u.name} est déjà ton couple 💞`);
    if (await isBlocked(req.user.id, u.id)) fail(403, 'Impossible d\'ajouter cette personne');
    if (minorOf(req.user) && (await db.query('SELECT count(*)::int AS n FROM friendships WHERE user_a=$1 OR user_b=$1', [req.user.id]))[0].n >= 100) fail(409, 'Avant 16 ans, Balisou limite le cercle à 100 amis');
    const [a, b] = [req.user.id, u.id].sort();
    const added = await db.query('INSERT INTO friendships(user_a,user_b) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [a, b]);
    if (added.length) {
      notifyUsers([u.id, req.user.id], { kind: 'friend', by: req.user.id }, { title: `${req.user.name} a rejoint ton cercle 🎉`, body: 'Vous êtes amis sur Balisou : écris-lui !' });
    }
    const welcome = added.length ? await giveWelcome(req.user, u.name, u.id) : null;
    res.status(added.length ? 201 : 200).json({ id: u.id, name: u.name, already: !added.length, ...(welcome ? { welcome } : {}) });
  });
  app.delete('/api/friends/:id', auth, async (req, res) => {
    const [a, b] = [req.user.id, String(req.params.id)].sort();
    const n = await db.query('DELETE FROM friendships WHERE user_a=$1 AND user_b=$2 RETURNING 1', [a, b]);
    await db.query('DELETE FROM location_viewers WHERE (user_id=$1 AND viewer_id=$2) OR (user_id=$2 AND viewer_id=$1)', [a, b]);
    if (!n.length) fail(404, 'Ami introuvable');
    notifyUsers([req.params.id, req.user.id], { kind: 'friend', by: req.user.id });
    res.json({ ok: true });
  });

  /* ---------- block and report ---------- */
  const blockedBy = async uid => new Set((await db.query('SELECT blocked FROM blocks WHERE blocker=$1', [uid])).map(r => r.blocked));
  const isBlocked = async (a, b) => (await db.query('SELECT 1 FROM blocks WHERE (blocker=$1 AND blocked=$2) OR (blocker=$2 AND blocked=$1)', [a, b])).length > 0;
  app.post('/api/blocks', auth, async (req, res) => {
    const id = String(req.body?.userId || '');
    const [u] = await db.query('SELECT id, couple_id FROM users WHERE id=$1', [id]);
    if (!u || id === req.user.id) fail(404, 'Personne introuvable');
    if (req.user.couple_id && u.couple_id === req.user.couple_id) fail(409, 'Tu ne peux pas bloquer ton couple');
    await db.query('INSERT INTO blocks(blocker,blocked) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.user.id, id]);
    const [a, b] = [req.user.id, id].sort();
    await db.query('DELETE FROM friendships WHERE user_a=$1 AND user_b=$2', [a, b]);
    await db.query('DELETE FROM location_viewers WHERE (user_id=$1 AND viewer_id=$2) OR (user_id=$2 AND viewer_id=$1)', [a, b]);
    notifyUsers([req.user.id, id], { kind: 'friend', by: req.user.id });
    res.json({ blocked: true });
  });
  app.delete('/api/blocks/:id', auth, async (req, res) => {
    await db.query('DELETE FROM blocks WHERE blocker=$1 AND blocked=$2', [req.user.id, req.params.id]);
    notifyUsers([req.user.id], { kind: 'friend', by: req.user.id });
    res.json({ blocked: false });
  });
  const REASONS = new Set(['harcèlement', 'contenu choquant', 'arnaque', 'faux profil', 'autre']);
  app.post('/api/reports', auth, limiter({ windowMs: 3600_000, max: 20 }), async (req, res) => {
    const id = String(req.body?.userId || '');
    const reason = String(req.body?.reason || '');
    if (!REASONS.has(reason)) fail(400, 'Choisis une raison');
    const details = optText(req.body?.details, 'Détails', 500);
    const [u] = await db.query('SELECT id, couple_id FROM users WHERE id=$1', [id]);
    if (!u || id === req.user.id) fail(404, 'Personne introuvable');
    if (u.couple_id && u.couple_id === req.user.couple_id) req.body.block = false; // the partner is reported, never blocked
    // what was reported is copied, only if the reporter can really see it: a message can disappear before we read it
    const snap = { mid: null, sid: null, kind: null, body: '', media: null };
    if (req.body?.messageId) {
      const [m] = await db.query('SELECT * FROM messages WHERE id=$1 AND from_user=$2', [String(req.body.messageId), id]);
      if (m && await convOf(req.user, m.conv).then(() => true, () => false)) Object.assign(snap, { mid: m.id, kind: m.media_kind || (m.gif ? 'gif' : 'text'), body: m.once && !m.opened_at ? '' : String(m.body || m.transcript || '').slice(0, 1000), media: m.media_id || null });
    } else if (req.body?.storyId) {
      const st = await storyFor(req.user, req.body.storyId).catch(() => null);
      if (st && st.user_id === id) Object.assign(snap, { sid: st.id, kind: `story-${st.kind}`, body: String(st.caption || ''), media: st.media_id || null });
    }
    await db.query('INSERT INTO reports(id,reporter,reported,message_id,reason,details,story_id,kind,body,media_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [crypto.randomUUID(), req.user.id, id, snap.mid, reason, details, snap.sid, snap.kind, snap.body, snap.media]);
    const mid = snap.mid;
    tellAdmins(reason);
    logger.warn?.(`signalement : ${req.user.id} → ${id} (${reason})${mid ? ` message ${mid}` : ''}`);
    if (req.body?.block) await db.query('INSERT INTO blocks(blocker,blocked) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.user.id, id]).then(async () => {
      const [a, b] = [req.user.id, id].sort();
      await db.query('DELETE FROM friendships WHERE user_a=$1 AND user_b=$2', [a, b]);
      await db.query('DELETE FROM location_viewers WHERE (user_id=$1 AND viewer_id=$2) OR (user_id=$2 AND viewer_id=$1)', [a, b]);
      notifyUsers([req.user.id, id], { kind: 'friend', by: req.user.id });
    });
    res.status(201).json({ ok: true });
  });
  // a report is read within 24 hours: the admins get a notification and an e-mail (no name, no content in them)
  function tellAdmins(reason) {
    (async () => {
      const ids = admins().length ? await db.query('SELECT id FROM users WHERE lower(email) = ANY($1)', [admins()]) : [];
      for (const a of ids) push?.sendTo(a.id, { title: '🚩 Balisou : nouveau signalement', body: `Raison : ${reason}. À traiter sous 24 h dans Réglages.`, kind: 'admin_report' })?.catch?.(() => {});
      const to = process.env.SUPPORT_EMAIL || admins()[0];
      if (to) await sendMail(to, 'Nouveau signalement dans Balisou', `<p>Raison : <b>${reason}</b>.</p><p>À traiter sous 24 h : ouvre Balisou, puis Réglages, puis Signalements.</p>`, `Raison : ${reason}. À traiter sous 24 h : ouvre Balisou, puis Réglages, puis Signalements.`);
    })().catch(e => logger.warn?.(`signalement: ${e.message}`));
  }
  app.get('/api/admin/reports', auth, adminOnly, async (req, res) => {
    const rows = await db.query(`SELECT r.*, a.name AS from_name, b.name AS name, b.suspended_at, (SELECT count(*)::int FROM reports x WHERE x.reported=r.reported) AS total
      FROM reports r LEFT JOIN users a ON a.id=r.reporter LEFT JOIN users b ON b.id=r.reported ORDER BY (r.handled_at IS NOT NULL), r.created_at DESC LIMIT 60`);
    res.json({ open: rows.filter(r => !r.handled_at).length, reports: rows.map(r => ({ id: r.id, reason: r.reason, details: r.details, at: iso(r.created_at), from: r.from_name || null, name: r.name || null, total: r.total, suspended: !!r.suspended_at,
      kind: r.kind || null, body: r.body || '', media: !!r.media_id, canRemove: !!(r.message_id || r.story_id), done: r.handled_at ? { at: iso(r.handled_at), action: r.action } : null })) });
  });
  app.get('/api/admin/reports/:id/media', auth, adminOnly, async (req, res) => {
    const [r] = await db.query('SELECT media_id, story_id FROM reports WHERE id=$1', [req.params.id]);
    const [m] = r?.media_id ? await db.query(`SELECT mime, data FROM ${r.story_id ? 'story_media' : 'images'} WHERE id=$1`, [r.media_id]) : [];
    if (!m) fail(404, 'Cette photo n\'existe plus');
    res.setHeader('Content-Type', m.mime); res.setHeader('Cache-Control', 'no-store'); res.end(Buffer.from(m.data));
  });
  app.post('/api/admin/reports/:id', auth, adminOnly, async (req, res) => {
    const action = String(req.body?.action || '');
    if (!['ignore', 'remove', 'suspend', 'restore'].includes(action)) fail(400, 'Requête invalide');
    const [r] = await db.query('SELECT * FROM reports WHERE id=$1', [req.params.id]);
    if (!r) fail(404, 'Signalement introuvable');
    if (action === 'remove' || action === 'suspend') {
      if (r.message_id) { await db.query('DELETE FROM messages WHERE id=$1', [r.message_id]); if (r.media_id) await db.query('DELETE FROM images WHERE id=$1', [r.media_id]); }
      if (r.story_id) { await db.query('DELETE FROM stories WHERE id=$1', [r.story_id]); if (r.media_id) await db.query('DELETE FROM story_media WHERE id=$1', [r.media_id]); }
    }
    if (action === 'suspend') {
      if (r.reported === req.user.id) fail(400, 'Tu ne peux pas suspendre ton propre compte');
      await db.query('UPDATE users SET suspended_at=now(), public_profile=false WHERE id=$1', [r.reported]);
      await db.query('UPDATE stories SET expires_at=now() WHERE user_id=$1 AND expires_at > now()', [r.reported]);
      await db.query('DELETE FROM push_subs WHERE user_id=$1', [r.reported]); await db.query('DELETE FROM native_push WHERE user_id=$1', [r.reported]);
      for (const c of [...(userRoom.get(`u:${r.reported}`) || [])]) c.end(); // the app closes its session at the next request
    }
    if (action === 'restore') await db.query('UPDATE users SET suspended_at=NULL WHERE id=$1', [r.reported]);
    await db.query('UPDATE reports SET handled_at=now(), action=$2 WHERE id=$1', [r.id, action]);
    res.json({ ok: true });
  });

  /* ---------- shared lists (shopping…), for the couple, a circle or two friends ---------- */
  const mapItem = i => ({ id: i.id, text: i.text, by: i.by_user, done: !!i.done_at, doneBy: i.done_by || null, at: iso(i.created_at) });
  const listEvent = async (c, user) => {
    const ev = { kind: 'list', scope: c.conv, by: user.id };
    if (c.kind === 'couple') notify(c.coupleId, ev); else notifyUsers(c.ids, ev);
  };
  app.get('/api/lists', auth, async (req, res) => {
    const c = await convOf(req.user, req.query.scope);
    const rows = await db.query('SELECT * FROM list_items WHERE scope=$1 ORDER BY (done_at IS NOT NULL), created_at', [c.conv]);
    res.json({ items: rows.map(mapItem) });
  });
  app.post('/api/lists', auth, chatLimit, async (req, res) => {
    const c = await convOf(req.user, req.body?.scope);
    const t = text(req.body?.text, 'Article', 1, 80);
    const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM list_items WHERE scope=$1', [c.conv]);
    if (Number(n) >= 200) fail(409, 'Liste pleine : enlève ce qui est déjà pris');
    const [i] = await db.query('INSERT INTO list_items(id,scope,text,by_user) VALUES($1,$2,$3,$4) RETURNING *', [crypto.randomUUID(), c.conv, t, req.user.id]);
    await listEvent(c, req.user);
    res.status(201).json(mapItem(i));
  });
  app.patch('/api/lists/:id', auth, async (req, res) => {
    const [i0] = await db.query('SELECT * FROM list_items WHERE id=$1', [req.params.id]);
    if (!i0) fail(404, 'Article introuvable');
    const c = await convOf(req.user, i0.scope);
    if (typeof req.body?.done !== 'boolean') fail(400, 'Requête invalide');
    const [i] = await db.query(`UPDATE list_items SET done_at=${req.body.done ? 'now()' : 'NULL'}, done_by=$2 WHERE id=$1 RETURNING *`, [i0.id, req.body.done ? req.user.id : null]);
    await listEvent(c, req.user);
    res.json(mapItem(i));
  });
  app.delete('/api/lists/:id', auth, async (req, res) => {
    const [i0] = await db.query('SELECT * FROM list_items WHERE id=$1', [req.params.id]);
    if (!i0) fail(404, 'Article introuvable');
    const c = await convOf(req.user, i0.scope);
    await db.query('DELETE FROM list_items WHERE id=$1', [i0.id]);
    await listEvent(c, req.user);
    res.json({ ok: true });
  });
  app.post('/api/lists/clear', auth, async (req, res) => {
    const c = await convOf(req.user, req.body?.scope);
    const n = (await db.query('DELETE FROM list_items WHERE scope=$1 AND done_at IS NOT NULL RETURNING 1', [c.conv])).length;
    await listEvent(c, req.user);
    res.json({ removed: n });
  });

  /* ---------- polls in a circle: everyone votes, the winner becomes an activity ---------- */
  async function closePoll(p, by) {
    const votes = await db.query('SELECT choice, COUNT(*) AS n FROM poll_votes WHERE poll_id=$1 GROUP BY choice', [p.id]);
    const opts = JSON.parse(p.options);
    let win = 0, best = -1;
    opts.forEach((_, k) => { const n = Number(votes.find(v => Number(v.choice) === k)?.n || 0); if (n > best) { best = n; win = k; } });
    const [x] = await db.query(`UPDATE polls SET status='closed', winner=$2, closed_at=now() WHERE id=$1 AND status='open' RETURNING *`, [p.id, win]);
    if (!x) return null;
    const [a] = await db.query(`INSERT INTO activities(id,by_user,target_kind,target_id,title,emoji,note) VALUES($1,$2,'circle',$3,$4,'📊','Choisi par sondage') RETURNING id`,
      [crypto.randomUUID(), p.by_user || by.id, p.circle_id, `${p.question} : ${opts[win]}`.slice(0, 80)]);
    await db.query('UPDATE polls SET activity_id=$2 WHERE id=$1', [p.id, a.id]);
    if (p.by_user) await db.query(`INSERT INTO activity_rsvps(activity_id,user_id,answer) VALUES($1,$2,'yes') ON CONFLICT DO NOTHING`, [a.id, p.by_user]);
    const [c] = await db.query('SELECT name, emoji FROM circles WHERE id=$1', [p.circle_id]);
    notifyUsers(await circleIds(p.circle_id), { kind: 'poll', id: p.id, by: by.id }, { title: `${c.emoji || '👥'} ${c.name} · sondage terminé`, body: `« ${opts[win]} » l'emporte 🎉 : l'activité est créée` });
    return x;
  }
  app.post('/api/polls', auth, async (req, res) => {
    const cid = String(req.body?.circleId || '');
    const members = await circleIds(cid);
    if (!members.includes(req.user.id)) fail(404, 'Cercle introuvable');
    const question = text(req.body?.question, 'Question', 1, 80);
    const options = Array.isArray(req.body?.options) ? req.body.options.map(o => String(o ?? '').trim()).filter(Boolean) : [];
    if (options.length < 2 || options.length > 6) fail(400, 'Entre 2 et 6 choix');
    if (options.some(o => o.length > 40)) fail(400, 'Choix trop long (40 caractères)');
    if (new Set(options.map(o => o.toLowerCase())).size !== options.length) fail(400, 'Deux choix identiques');
    const [p] = await db.query('INSERT INTO polls(id,circle_id,by_user,question,options) VALUES($1,$2,$3,$4,$5) RETURNING *', [crypto.randomUUID(), cid, req.user.id, question, JSON.stringify(options)]);
    const [c] = await db.query('SELECT name, emoji FROM circles WHERE id=$1', [cid]);
    notifyUsers(members, { kind: 'poll', id: p.id, by: req.user.id }, { title: `${c.emoji || '👥'} ${c.name} · ${req.user.name} lance un sondage 📊`, body: question });
    res.status(201).json({ id: p.id });
  });
  app.post('/api/polls/:id/vote', auth, async (req, res) => {
    const [p] = await db.query('SELECT * FROM polls WHERE id=$1', [req.params.id]);
    const members = p ? await circleIds(p.circle_id) : [];
    if (!p || !members.includes(req.user.id)) fail(404, 'Sondage introuvable');
    if (p.status !== 'open') fail(409, 'Ce sondage est terminé');
    const choice = Number(req.body?.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice >= JSON.parse(p.options).length) fail(400, 'Choix invalide');
    await db.query(`INSERT INTO poll_votes(poll_id,user_id,choice) VALUES($1,$2,$3) ON CONFLICT (poll_id,user_id) DO UPDATE SET choice=EXCLUDED.choice, at=now()`, [p.id, req.user.id, choice]);
    const voted = (await db.query('SELECT user_id FROM poll_votes WHERE poll_id=$1', [p.id])).map(r => r.user_id);
    if (members.every(m => voted.includes(m))) await closePoll(p, req.user); // everyone answered
    else notifyUsers(members, { kind: 'poll', id: p.id, by: req.user.id }, null);
    res.json({ ok: true });
  });
  app.post('/api/polls/:id/close', auth, async (req, res) => {
    const [p] = await db.query('SELECT * FROM polls WHERE id=$1', [req.params.id]);
    const members = p ? await circleIds(p.circle_id) : [];
    if (!p || !members.includes(req.user.id)) fail(404, 'Sondage introuvable');
    if (p.by_user !== req.user.id && (await adminOf(p.circle_id)) !== req.user.id) fail(403, 'Seul·e qui l\'a lancé (ou l\'admin) peut le clôturer');
    if (!(await closePoll(p, req.user))) fail(409, 'Ce sondage est terminé');
    res.json({ ok: true });
  });

  /* ---------- the couple's colour ---------- */
  const ACCENTS = new Set(['rose', 'violet', 'bleu', 'menthe', 'corail', 'or', ...UNLOCKS.filter(u => u.kind === 'accent').map(u => u.key)]);
  app.put('/api/couple/accent', auth, needCouple, async (req, res) => {
    const a = String(req.body?.accent || '');
    if (!ACCENTS.has(a)) fail(400, 'Couleur inconnue');
    if (lockedAccent(a) && !(await ownedOf(req.user.id)).has(lockedAccent(a).id)) fail(403, `Pas encore débloquée : ${lockedAccent(a).how}`);
    await db.query('UPDATE couples SET accent=$2 WHERE id=$1', [req.user.couple_id, a]);
    notify(req.user.couple_id, { kind: 'goal', by: req.user.id });
    res.json({ accent: a });
  });

  /* ---------- people you may know, contacts found, friend requests ---------- */
  // friends of my friends and people of my circles who are not my friends yet (never someone blocked, never my partner)
  async function suggestionsFor(user) {
    const rows = await db.query(`
      WITH mine AS (SELECT CASE WHEN user_a=$1 THEN user_b ELSE user_a END AS id FROM friendships WHERE user_a=$1 OR user_b=$1),
      fof AS (SELECT CASE WHEN f.user_a=m.id THEN f.user_b ELSE f.user_a END AS id, m.id AS via FROM friendships f JOIN mine m ON f.user_a=m.id OR f.user_b=m.id),
      mates AS (SELECT cm2.user_id AS id FROM circle_members cm JOIN circle_members cm2 ON cm2.circle_id=cm.circle_id WHERE cm.user_id=$1),
      cand AS (SELECT id, COUNT(DISTINCT via) AS mutual, false AS mate FROM fof GROUP BY id UNION ALL SELECT id, 0, true FROM mates)
      SELECT u.id, u.name, u.avatar_id, SUM(c.mutual)::int AS mutual, BOOL_OR(c.mate) AS mate FROM cand c JOIN users u ON u.id=c.id
      WHERE c.id<>$1 AND c.id NOT IN (SELECT id FROM mine) AND ($2::text IS NULL OR u.couple_id IS DISTINCT FROM $2)
        AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker=$1 AND b.blocked=c.id) OR (b.blocker=c.id AND b.blocked=$1))
      GROUP BY u.id, u.name, u.avatar_id ORDER BY BOOL_OR(c.mate) DESC, SUM(c.mutual) DESC, u.name LIMIT 12`, [user.id, user.couple_id || null]);
    return rows;
  }
  const reqLimit = limiter({ windowMs: 3600_000, max: 40 });
  async function makeFriends(a, b) {
    const [x, y] = [a, b].sort();
    await db.query('INSERT INTO friendships(user_a,user_b) VALUES($1,$2) ON CONFLICT DO NOTHING', [x, y]);
    await db.query('DELETE FROM friend_requests WHERE (from_user=$1 AND to_user=$2) OR (from_user=$2 AND to_user=$1)', [a, b]);
  }
  app.post('/api/friend-requests', auth, reqLimit, async (req, res) => {
    const id = String(req.body?.userId || '');
    const [u] = await db.query('SELECT id, name, email, couple_id FROM users WHERE id=$1', [id]);
    if (!u || id === req.user.id) fail(404, 'Personne introuvable');
    if (req.user.couple_id && u.couple_id === req.user.couple_id) fail(409, `${u.name} est déjà ton couple 💞`);
    if (await isBlocked(req.user.id, id)) fail(403, 'Impossible d\'ajouter cette personne');
    if (await areFriends(req.user.id, id)) return res.json({ status: 'friends' });
    // allowed for people you may know, or someone whose e-mail is in your contacts
    const back = await db.query('SELECT 1 FROM friend_requests WHERE from_user=$1 AND to_user=$2', [id, req.user.id]);
    const known = back.length || (await suggestionsFor(req.user)).some(s2 => s2.id === id)
      || (typeof req.body?.email === 'string' && req.body.email.trim().toLowerCase() === u.email);
    if (!known) fail(403, 'Envoie-lui plutôt ton lien d\'invitation');
    if (back.length) { // they asked me too: friends at once
      await makeFriends(req.user.id, id);
      notifyUsers([id, req.user.id], { kind: 'friend', by: req.user.id }, { title: `${req.user.name} a accepté ta demande 🎉`, body: 'Vous êtes amis sur Balisou' });
      return res.json({ status: 'friends' });
    }
    const added = await db.query('INSERT INTO friend_requests(from_user,to_user) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [req.user.id, id]);
    if (added.length) notifyUsers([id], { kind: 'friend_request', by: req.user.id }, { title: `${req.user.name} veut t'ajouter sur Balisou 👋`, body: 'Accepte ou refuse dans Mes proches' });
    notifyUsers([req.user.id], { kind: 'friend_request', by: req.user.id });
    res.status(added.length ? 201 : 200).json({ status: 'sent' });
  });
  app.post('/api/friend-requests/:id/:answer', auth, async (req, res) => {
    const { id, answer } = req.params;
    if (answer !== 'accept' && answer !== 'decline') fail(404, 'Route inconnue');
    const [r] = await db.query('DELETE FROM friend_requests WHERE from_user=$1 AND to_user=$2 RETURNING 1', [id, req.user.id]);
    if (!r) fail(404, 'Demande introuvable');
    if (answer === 'accept') {
      if (await isBlocked(req.user.id, id)) fail(403, 'Impossible d\'ajouter cette personne');
      await makeFriends(req.user.id, id);
      notifyUsers([id, req.user.id], { kind: 'friend', by: req.user.id }, { title: `${req.user.name} a accepté ta demande 🎉`, body: 'Vous êtes amis sur Balisou : écris-lui !' });
    } else notifyUsers([req.user.id], { kind: 'friend_request', by: req.user.id });
    res.json({ ok: true });
  });
  app.delete('/api/friend-requests/:id', auth, async (req, res) => {
    await db.query('DELETE FROM friend_requests WHERE from_user=$1 AND to_user=$2', [req.user.id, req.params.id]);
    notifyUsers([req.user.id, req.params.id], { kind: 'friend_request', by: req.user.id });
    res.json({ ok: true });
  });
  // contacts from the phone: which of these e-mails already use Balisou (nothing is stored)
  app.post('/api/contacts/match', auth, limiter({ windowMs: 3600_000, max: 10 }), async (req, res) => {
    const list = Array.isArray(req.body?.emails) ? req.body.emails : [];
    if (list.length > 300) fail(400, '300 contacts maximum à la fois');
    const emails = [...new Set(list.filter(e => typeof e === 'string').map(e => e.trim().toLowerCase()).filter(e => EMAIL.test(e)))];
    if (!emails.length) return res.json({ found: [] });
    const rows = await db.query('SELECT id, name, email, avatar_id FROM users WHERE email = ANY($1) AND id<>$2', [emails, req.user.id]);
    const out = [];
    for (const u of rows) {
      if (await isBlocked(req.user.id, u.id)) continue;
      out.push({ id: u.id, name: u.name, email: u.email, avatarId: null, friend: await areFriends(req.user.id, u.id) });
    }
    res.json({ found: out });
  });

  /* ---------- my own name for a contact ("Lynoush" → "Lyna" on my phone only) ---------- */
  app.put('/api/nicknames/:id', auth, async (req, res) => {
    const id = String(req.params.id);
    const partner = req.user.couple_id ? await partnerOf(db.query, req.user) : null;
    if (id !== partner?.id && !(await relatedIds(req.user.id)).includes(id)) fail(404, 'Contact introuvable');
    const raw = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!raw) {
      await db.query('DELETE FROM nicknames WHERE owner=$1 AND target=$2', [req.user.id, id]);
      notifyUsers([req.user.id], { kind: 'nickname', by: req.user.id });
      return res.json({ name: null });
    }
    const name = text(raw, 'Surnom', 1, 24);
    const [t] = await db.query('SELECT name, gender FROM users WHERE id=$1', [id]);
    await db.query(`INSERT INTO nicknames(owner,target,name) VALUES($1,$2,$3) ON CONFLICT (owner,target) DO UPDATE SET name=EXCLUDED.name, at=now()`, [req.user.id, id, name]);
    notifyUsers([req.user.id], { kind: 'nickname', by: req.user.id });
    // the person renamed is told, with the detail
    notifyUsers([id], { kind: 'nickname', by: req.user.id, name }, { title: 'Nouveau surnom ✏️', body: `${req.user.name} vous a renommé${t.gender === 'f' ? 'e' : ''} en ${name}` });
    res.json({ name });
  });

  /* ---------- circles: a group of friends, with its own chat ---------- */
  const EMOJI = /^\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic})*$/u;
  // people someone may bring into a circle: their friends and their partner
  const reachable = async user => new Set([
    ...(await db.query('SELECT CASE WHEN user_a=$1 THEN user_b ELSE user_a END AS id FROM friendships WHERE user_a=$1 OR user_b=$1', [user.id])).map(r => r.id),
    ...(user.couple_id ? (await db.query('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [user.couple_id, user.id])).map(r => r.id) : []),
  ]);
  const circleIds = async id => (await db.query('SELECT user_id FROM circle_members WHERE circle_id=$1', [id])).map(r => r.user_id);
  app.post('/api/circles', auth, async (req, res) => {
    const name = nameText(req.body?.name, 'Nom du cercle', 40);
    const emoji = req.body?.emoji ? String(req.body.emoji) : null;
    if (emoji && (emoji.length > 16 || !EMOJI.test(emoji))) fail(400, 'Emoji invalide');
    const ids = Array.isArray(req.body?.members) ? [...new Set(req.body.members.map(String))] : [];
    if (!ids.length) fail(400, 'Choisis au moins une personne');
    if (ids.length > 29) fail(400, '30 personnes maximum dans un cercle');
    const ok = await reachable(req.user);
    if (ids.some(id => !ok.has(id))) fail(403, 'Tu ne peux ajouter que tes amis ou ton couple');
    const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM circle_members WHERE user_id=$1', [req.user.id]);
    if (Number(n) >= 20) fail(409, 'Tu es déjà dans 20 cercles');
    const id = crypto.randomUUID();
    await db.tx(async q => {
      await q('INSERT INTO circles(id,name,emoji,created_by) VALUES($1,$2,$3,$4)', [id, name, emoji, req.user.id]);
      for (const uid of [req.user.id, ...ids]) await q('INSERT INTO circle_members(circle_id,user_id,last_read_at) VALUES($1,$2,$3)', [id, uid, uid === req.user.id ? new Date().toISOString() : null]);
    });
    notifyUsers([req.user.id, ...ids], { kind: 'circle', id, by: req.user.id }, { title: `${req.user.name} t'a ajouté·e à « ${name} » ${emoji || '👥'}`, body: 'Un nouveau cercle, avec sa discussion' });
    res.status(201).json({ id, conv: `circle:${id}` });
  });
  app.post('/api/circles/:id/members', auth, async (req, res) => {
    const members = await circleIds(req.params.id);
    if (!members.includes(req.user.id)) fail(404, 'Cercle introuvable');
    const ids = Array.isArray(req.body?.members) ? [...new Set(req.body.members.map(String))].filter(id => !members.includes(id)) : [];
    if (!ids.length) fail(400, 'Personne de nouveau à ajouter');
    if ((await db.query('SELECT 1 FROM circle_bans WHERE circle_id=$1 AND user_id = ANY($2)', [req.params.id, ids])).length) fail(403, 'Une de ces personnes a été bannie de ce cercle');
    if (members.length + ids.length > 30) fail(400, '30 personnes maximum dans un cercle');
    const ok = await reachable(req.user);
    if (ids.some(id => !ok.has(id))) fail(403, 'Tu ne peux ajouter que tes amis ou ton couple');
    for (const uid of ids) await db.query('INSERT INTO circle_members(circle_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.params.id, uid]);
    const [c] = await db.query('SELECT name, emoji FROM circles WHERE id=$1', [req.params.id]);
    notifyUsers([...members, ...ids], { kind: 'circle', id: req.params.id, by: req.user.id }, null);
    notifyUsers(ids, { kind: 'circle', id: req.params.id, by: req.user.id }, { title: `${req.user.name} t'a ajouté·e à « ${c.name} » ${c.emoji || '👥'}`, body: 'Viens dire bonjour !' });
    res.json({ added: ids.length });
  });
  app.patch('/api/circles/:id', auth, async (req, res) => {
    const members = await circleIds(req.params.id);
    if (!members.includes(req.user.id)) fail(404, 'Cercle introuvable');
    const name = nameText(req.body?.name, 'Nom du cercle', 40);
    const emoji = req.body?.emoji ? String(req.body.emoji) : null;
    if (emoji && (emoji.length > 16 || !EMOJI.test(emoji))) fail(400, 'Emoji invalide');
    const [old] = await db.query('SELECT name, emoji FROM circles WHERE id=$1', [req.params.id]);
    await db.query('UPDATE circles SET name=$2, emoji=$3 WHERE id=$1', [req.params.id, name, emoji]);
    notifyUsers(members, { kind: 'circle', id: req.params.id, by: req.user.id },
      old.name !== name ? { title: `${req.user.name} a renommé le cercle ${emoji || '👥'}`, body: `« ${old.name} » s'appelle maintenant « ${name} »` } : null);
    res.json({ ok: true });
  });
  // the circle's admin: whoever created it, or the longest member when they left
  const adminOf = async id => (await db.query(`SELECT cm.user_id FROM circle_members cm JOIN circles c ON c.id=cm.circle_id WHERE cm.circle_id=$1
    ORDER BY (cm.user_id = c.created_by) DESC, cm.joined_at, cm.user_id LIMIT 1`, [id]))[0]?.user_id || null;
  app.post('/api/circles/:id/ban', auth, async (req, res) => {
    const members = await circleIds(req.params.id);
    if (!members.includes(req.user.id)) fail(404, 'Cercle introuvable');
    if ((await adminOf(req.params.id)) !== req.user.id) fail(403, 'Seul·e l\'admin du cercle peut bannir');
    const uid = String(req.body?.userId || '');
    if (uid === req.user.id) fail(400, 'Tu ne peux pas te bannir toi-même : quitte le cercle');
    if (!members.includes(uid)) fail(404, 'Cette personne n\'est pas dans le cercle');
    await db.query('DELETE FROM circle_members WHERE circle_id=$1 AND user_id=$2', [req.params.id, uid]);
    await db.query('INSERT INTO circle_bans(circle_id,user_id,by_user) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [req.params.id, uid, req.user.id]);
    const [c] = await db.query('SELECT name, emoji FROM circles WHERE id=$1', [req.params.id]);
    notifyUsers(members.filter(m => m !== uid), { kind: 'circle', id: req.params.id, by: req.user.id }, null);
    notifyUsers([uid], { kind: 'circle', id: req.params.id, by: req.user.id }, { title: `Tu as été retiré·e du cercle ${c.emoji || '👥'}`, body: `« ${c.name} »` });
    res.json({ ok: true });
  });
  app.delete('/api/circles/:id/ban/:uid', auth, async (req, res) => {
    if ((await adminOf(req.params.id)) !== req.user.id) fail(403, 'Seul·e l\'admin du cercle peut lever un bannissement');
    await db.query('DELETE FROM circle_bans WHERE circle_id=$1 AND user_id=$2', [req.params.id, req.params.uid]);
    notifyUsers([req.user.id], { kind: 'circle', id: req.params.id, by: req.user.id });
    res.json({ ok: true });
  });
  app.post('/api/circles/:id/leave', auth, async (req, res) => {
    const members = await circleIds(req.params.id);
    if (!members.includes(req.user.id)) fail(404, 'Cercle introuvable');
    await db.query('DELETE FROM circle_members WHERE circle_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    if (members.length <= 1) await db.query('DELETE FROM circles WHERE id=$1', [req.params.id]);
    notifyUsers(members, { kind: 'circle', id: req.params.id, by: req.user.id });
    res.json({ ok: true });
  });

  // everything about the people around someone: partner, friends, circles, and every conversation with its unread count
  async function circleFor(user, partner) {
    const friends = await db.query(`SELECT u.id, u.name, u.avatar_id, u.tier, u.seen_at, u.birth_date, u.share_loc, u.loc_lat, u.loc_lng, u.loc_acc, u.loc_heading, u.loc_at, u.driving_at, u.paused_until, u.status_emoji, u.status_text, u.status_until, u.title, u.avatar_look, f.created_at AS since FROM friendships f
      JOIN users u ON u.id = CASE WHEN f.user_a=$1 THEN f.user_b ELSE f.user_a END WHERE (f.user_a=$1 OR f.user_b=$1) ORDER BY u.name`, [user.id]);
    const circles = await db.query(`SELECT c.id, c.name, c.emoji, c.created_at, cm.joined_at, cm.last_read_at FROM circles c JOIN circle_members cm ON cm.circle_id=c.id AND cm.user_id=$1 ORDER BY c.created_at`, [user.id]);
    const members = circles.length ? await db.query(`SELECT cm.circle_id, u.id, u.name, u.avatar_id, u.seen_at, u.birth_date, u.status_emoji, u.status_text, u.status_until, u.title, u.avatar_look FROM circle_members cm JOIN users u ON u.id=cm.user_id WHERE cm.circle_id = ANY($1) ORDER BY cm.joined_at`, [circles.map(c => c.id)]) : [];
    const nicks = new Map((await db.query('SELECT target, name FROM nicknames WHERE owner=$1', [user.id])).map(r => [r.target, r.name]));
    for (const u of [...friends, ...members]) if (nicks.has(u.id) && !u.realName) { u.realName = u.name; u.name = nicks.get(u.id); }
    const person = (u, relation) => ({ id: u.id, name: u.name, ...(u.realName ? { realName: u.realName } : {}), avatarId: u.avatar_id || null, tier: u.tier || 'bronze', relation, online: isOnline(u.id),
      seenAt: seen.has(u.id) ? new Date(seen.get(u.id)).toISOString() : iso(u.seen_at) || null, birthday: u.birth_date ? u.birth_date.slice(5) : null, ...(statusOf(u) ? { status: statusOf(u) } : {}), ...(titleOf(u.title) ? { title: titleOf(u.title).name } : {}), ...(u.share_loc && !pausedNow(u) && isDriving(u) ? { driving: true } : {}), ...(lookOf(u) ? { look: lookOf(u) } : {}) });
    const seesHim = new Set((await db.query('SELECT user_id FROM location_viewers WHERE viewer_id=$1 AND allow', [user.id])).map(r => r.user_id)); // friends who picked me
    for (const f of friends) if (!seesHim.has(f.id)) f.share_loc = false;
    const whereIs = f => (f.share_loc && !pausedNow(f) && f.loc_lat != null && f.loc_at && Date.now() - new Date(f.loc_at).getTime() < LOC_TTL ? { location: mapLoc(f) } : {});
    const friendIds = new Set(friends.map(f => f.id));
    const rel = id => (partner && id === partner.id ? 'couple' : friendIds.has(id) ? 'friend' : 'circle');
    const convs = [];
    if (partner) convs.push({ id: `couple:${user.couple_id}`, kind: 'couple', title: partner.name, with: [partner.id] });
    for (const f of friends) if (!partner || f.id !== partner.id) convs.push({ id: dmId(user.id, f.id), kind: 'dm', title: f.name, with: [f.id] });
    for (const c of circles) convs.push({ id: `circle:${c.id}`, kind: 'circle', title: c.name, emoji: c.emoji || null, with: members.filter(m => m.circle_id === c.id && m.id !== user.id).map(m => m.id), since: iso(c.joined_at) });
    const ids = convs.map(c => c.id);
    if (ids.length) {
      const last = await db.query(`SELECT DISTINCT ON (conv) conv, from_user, body, created_at FROM messages WHERE conv = ANY($1) ORDER BY conv, created_at DESC, id DESC`, [ids]);
      const unread = await db.query(`SELECT conv, COUNT(*) AS n FROM messages WHERE conv = ANY($1) AND conv NOT LIKE 'circle:%' AND from_user<>$2 AND read_at IS NULL GROUP BY conv`, [ids, user.id]);
      const unreadC = await db.query(`SELECT m.conv, COUNT(*) AS n FROM messages m JOIN circle_members cm ON m.conv = 'circle:' || cm.circle_id AND cm.user_id=$1
        WHERE m.from_user<>$1 AND m.created_at > COALESCE(cm.last_read_at, cm.joined_at) GROUP BY m.conv`, [user.id]);
      const L = new Map(last.map(r => [r.conv, { from: r.from_user, body: r.body.length > 90 ? `${r.body.slice(0, 89)}…` : r.body, at: iso(r.created_at) }]));
      const U = new Map([...unread, ...unreadC].map(r => [r.conv, Number(r.n)]));
      const P = new Map((await db.query('SELECT conv, at FROM conv_pins WHERE user_id=$1', [user.id])).map(r => [r.conv, iso(r.at)]));
      for (const c of convs) { c.last = L.get(c.id) || null; c.unread = U.get(c.id) || 0; if (P.has(c.id)) c.pinned = P.get(c.id); }
      const S = await streaksFor(user, convs.filter(c => c.kind === 'dm').map(c => ({ id: c.id, ids: [user.id, c.with[0]] })));
      for (const c of convs) if (S[c.id]?.n > 0 || S[c.id]?.best > 0) c.streak = S[c.id];
    }
    const people = new Map();
    for (const f of friends) if (!partner || f.id !== partner.id) people.set(f.id, person(f, 'friend'));
    for (const m of members) if (m.id !== user.id && !people.has(m.id) && !(partner && m.id === partner.id)) people.set(m.id, person(m, rel(m.id)));
    // how each of my people feels toward me today, and my moods per person
    const day = dayKey(localNow(user.tz));
    const feels = await db.query(`SELECT user_id, target, mood, note FROM feelings WHERE day=$1 AND (user_id=$2 OR target IN ($2, ''))`, [day, user.id]);
    const toward = id => { const r = feels.find(f => f.user_id === id && f.target === user.id) || feels.find(f => f.user_id === id && f.target === ''); return r ? { mood: r.mood, note: r.note } : null; };
    for (const p of people.values()) p.mood = toward(p.id);
    const mine = Object.fromEntries(feels.filter(f => f.user_id === user.id).map(f => [f.target || '*', { mood: f.mood, note: f.note }]));
    const names = Object.fromEntries([...friends, ...members].map(u => [u.id, u.name]).concat(partner ? [[partner.id, partner.name]] : []));
    const matches = (await db.query(`SELECT * FROM mood_matches WHERE day=$1 AND (user_a=$2 OR user_b=$2) ORDER BY created_at`, [day, user.id])).map(m => mapMatch(m, user.id, names));
    // a weekly ranking in each circle: activities that brought people together, yeses, memories (last 7 days)
    const board = {};
    if (circles.length) {
      const ids = circles.map(c => c.id);
      const rows = await db.query(`
        SELECT a.target_id AS cid, a.by_user AS uid, 2 AS pts FROM activities a
          WHERE a.target_kind='circle' AND a.target_id = ANY($1) AND a.status='open' AND a.created_at > now() - interval '7 days'
          AND EXISTS (SELECT 1 FROM activity_rsvps r WHERE r.activity_id=a.id AND r.user_id<>a.by_user AND r.answer='yes')
        UNION ALL SELECT a.target_id, r.user_id, 1 FROM activity_rsvps r JOIN activities a ON a.id=r.activity_id
          WHERE a.target_kind='circle' AND a.target_id = ANY($1) AND a.status='open' AND r.answer='yes' AND r.user_id<>a.by_user AND r.at > now() - interval '7 days'
        UNION ALL SELECT substring(m.scope from 8), m.by_user, 1 FROM memories m WHERE m.scope = ANY($2) AND m.created_at > now() - interval '7 days'`,
      [ids, ids.map(id => `circle:${id}`)]);
      for (const c of circles) {
        const pts = Object.fromEntries(members.filter(m => m.circle_id === c.id).map(m => [m.id, 0]));
        for (const r of rows) if (r.cid === c.id && r.uid in pts) pts[r.uid] += Number(r.pts);
        board[c.id] = Object.entries(pts).map(([id, p]) => ({ id, pts: p })).sort((a, b) => b.pts - a.pts);
      }
    }
    const blocked = await db.query('SELECT u.id, u.name FROM blocks b JOIN users u ON u.id=b.blocked WHERE b.blocker=$1 ORDER BY u.name', [user.id]);
    const incoming = await db.query('SELECT u.id, u.name, u.avatar_id FROM friend_requests r JOIN users u ON u.id=r.from_user WHERE r.to_user=$1 ORDER BY r.created_at DESC', [user.id]);
    const outgoing = (await db.query('SELECT to_user FROM friend_requests WHERE from_user=$1', [user.id])).map(r => r.to_user);
    const suggest = (await suggestionsFor(user)).filter(x => !incoming.some(i => i.id === x.id));
    const hide = new Set(blocked.map(b => b.id));
    const pollRows = circles.length ? await db.query(`SELECT * FROM polls WHERE circle_id = ANY($1) AND (status='open' OR closed_at > now() - interval '7 days') ORDER BY created_at DESC LIMIT 30`, [circles.map(c => c.id)]) : [];
    const pv = pollRows.length ? await db.query('SELECT * FROM poll_votes WHERE poll_id = ANY($1)', [pollRows.map(p => p.id)]) : [];
    const polls = pollRows.map(p => ({ id: p.id, circleId: p.circle_id, by: p.by_user, question: p.question, options: JSON.parse(p.options), status: p.status, winner: p.winner,
      activityId: p.activity_id, at: iso(p.created_at), votes: Object.fromEntries(pv.filter(v => v.poll_id === p.id).map(v => [v.user_id, v.choice])) }));
    const [hm] = await db.query('SELECT home_lat, home_lng FROM users WHERE id=$1', [user.id]);
    return {
      walls: await wallsFor(user), sos: await sosFor(user), zones: await zonesFor(user), notes: await notesFor(user),
      looks: await lookFor([user.id, ...(partner ? [partner.id] : []), ...friends.map(f => f.id)]),
      wishes: await wishesFor(user, partner, friends),
      day, mine, matches, board, polls, trips: await tripsFor(user), home: hm?.home_lat != null ? { lat: hm.home_lat, lng: hm.home_lng } : null,
      blocked: blocked.map(b => ({ id: b.id, name: b.name })),
      requests: incoming.map(u => ({ id: u.id, name: u.name, avatarId: null })), asked: outgoing, // photos stay private until friends
      suggestions: suggest.map(u => ({ id: u.id, name: nicks.get(u.id) || u.name, avatarId: u.mate ? u.avatar_id || null : null, mutual: u.mutual, mate: u.mate })),
      activities: (await activitiesFor(user)).filter(a => !hide.has(a.by)), partnerMood: partner ? toward(partner.id) : null,
      friends: friends.filter(f => !partner || f.id !== partner.id).map(f => ({ ...person(f, 'friend'), ...whereIs(f), mood: toward(f.id) })),
      people: Object.fromEntries(people),
      circles: await Promise.all(circles.map(async c => {
        const admin = await adminOf(c.id);
        return { id: c.id, name: c.name, emoji: c.emoji || null, members: members.filter(m => m.circle_id === c.id).map(m => m.id), admin,
          ...(admin === user.id ? { banned: (await db.query('SELECT u.id, u.name FROM circle_bans b JOIN users u ON u.id=b.user_id WHERE b.circle_id=$1', [c.id])).map(b => ({ id: b.id, name: nicks.get(b.id) || b.name })) } : {}) };
      })),
      convs,
      unread: convs.reduce((n, c) => n + (c.unread || 0), 0),
    };
  }

  /* ---------- services: "je passe au café, je t'en prends un ?" → yes (with the order) or no ---------- */
  const pron = u => (u.gender === 'f' ? 'Elle' : u.gender === 'm' ? 'Il' : 'On');
  app.post('/api/offers', auth, needCouple, async (req, res) => {
    const b = req.body || {};
    const partner = await partnerOf(db.query, req.user);
    if (!partner) fail(409, 'Ton ou ta partenaire doit d\'abord rejoindre le couple');
    const what = text(b.what, 'Ce que tu proposes', 1, 60);
    const note = optText(b.note, 'Petit mot', 120);
    let place = null;
    if (b.place) {
      place = { name: text(b.place.name, 'Lieu', 1, 80), type: optText(b.place.type, 'Type', 20),
        lat: coord(b.place.lat, 'Latitude', 90), lng: coord(b.place.lng, 'Longitude', 180) };
    }
    const [{ n }] = await db.query(`SELECT COUNT(*) AS n FROM offers WHERE couple_id=$1 AND from_user=$2 AND status='pending' AND created_at > now() - interval '${OFFER_TTL_MIN} minutes'`, [req.user.couple_id, req.user.id]);
    if (Number(n) >= 5) fail(409, 'Tu as déjà 5 propositions en attente');
    const menu = place ? cleanMenu(b.place.menu) : null;
    const [o] = await db.query(`INSERT INTO offers(id,couple_id,from_user,to_user,what,note,place_name,place_type,lat,lng,menu) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [crypto.randomUUID(), req.user.couple_id, req.user.id, partner.id, what, note, place?.name || null, place?.type || null, place?.lat ?? null, place?.lng ?? null, menu ? JSON.stringify(menu) : null]);
    const e = offerEmoji(what, place?.type);
    notify(req.user.couple_id, { kind: 'offer', id: o.id, by: req.user.id },
      { title: place ? `Oh ! ${req.user.name} passe ${au(place.name)} ${e}` : `${req.user.name} te rend un service ${e}`,
        body: `${pron(req.user)} te prend ${plainWhat(what)} ? Dis oui ou non 👀${note ? ` · « ${note} »` : ''}` });
    res.status(201).json(mapOffer(o));
  });
  const offerAct = (status, who, from, extra = '') => async (req, res) => {
    const reply = status === 'accepted' ? optText(req.body?.reply, 'Ta commande', 100) : null;
    const fresh = from.length === 1 && from[0] === 'pending' ? ` AND created_at > now() - interval '${OFFER_TTL_MIN} minutes'` : '';
    const [o] = await db.query(`UPDATE offers SET status=$4, ${status === 'bought' ? 'bought_at' : 'decided_at'}=now()${status === 'accepted' ? ', reply=$6' : ''}
      WHERE id=$1 AND couple_id=$2 AND status = ANY($5)${fresh} AND ${who === 'to' ? 'to_user=$3' : who === 'from' ? 'from_user=$3' : '(from_user=$3 OR to_user=$3)'} RETURNING *`,
      status === 'accepted' ? [req.params.id, req.user.couple_id, req.user.id, status, from, reply] : [req.params.id, req.user.couple_id, req.user.id, status, from]);
    if (!o) {
      const [x] = await db.query('SELECT * FROM offers WHERE id=$1 AND couple_id=$2', [req.params.id, req.user.couple_id]);
      if (!x) fail(404, 'Proposition introuvable');
      if (who === 'to' && x.to_user !== req.user.id) fail(403, 'C\'est à l\'autre de répondre');
      if (who === 'from' && x.from_user !== req.user.id) fail(403, 'C\'est à celui ou celle qui propose de le faire');
      fail(409, mapOffer(x).status === 'expired' ? 'Trop tard : la proposition a expiré' : 'Cette proposition a déjà une réponse');
    }
    const what = plainWhat(o.what), e = offerEmoji(o.what, o.place_type);
    const msg = {
      accepted: { title: `${req.user.name} dit oui 🥰`, body: o.reply ? `Sa commande : ${o.reply}` : `Pour ${what} ${e}` },
      declined: { title: `${req.user.name} passe son tour`, body: `Merci quand même pour ${what} 💕` },
      cancelled: { title: `${req.user.name} a annulé`, body: `${o.what}${o.place_name ? ` · ${o.place_name}` : ''}` },
      bought: { title: `${req.user.name} a ta commande ${e}`, body: `${o.reply || o.what} · ${pron(req.user).toLowerCase() === 'on' ? 'ça arrive' : `${pron(req.user).toLowerCase()} arrive`} !` },
    }[status];
    notify(req.user.couple_id, { kind: 'offer', id: o.id, by: req.user.id }, msg);
    res.json(mapOffer(o));
  };
  app.post('/api/offers/:id/accept', auth, needCouple, offerAct('accepted', 'to', ['pending']));
  app.post('/api/offers/:id/decline', auth, needCouple, offerAct('declined', 'to', ['pending']));
  app.post('/api/offers/:id/bought', auth, needCouple, offerAct('bought', 'from', ['accepted']));
  app.post('/api/offers/:id/cancel', auth, needCouple, offerAct('cancelled', 'any', ['pending', 'accepted']));

  /* ---------- dates: one proposes a place and a time, the other accepts or declines ---------- */
  app.post('/api/dates', auth, needCouple, async (req, res) => {
    const b = req.body || {};
    const partner = await partnerOf(db.query, req.user);
    if (!partner) fail(409, 'Ton ou ta partenaire doit d\'abord rejoindre le couple');
    const place = text(b.place, 'Lieu', 1, 80);
    const type = optText(b.type, 'Type', 20);
    const lat = coord(b.lat, 'Latitude', 90), lng = coord(b.lng, 'Longitude', 180);
    const t = Date.parse(b.at);
    if (!Number.isFinite(t)) fail(400, 'Heure invalide');
    if (t < Date.now() - 60_000) fail(400, "L'heure est déjà passée");
    if (t > Date.now() + 60 * 86400_000) fail(400, 'Trop loin (60 jours max)');
    const note = optText(b.note, 'Petit mot', 140);
    const [{ n }] = await db.query(`SELECT COUNT(*) AS n FROM dates WHERE couple_id=$1 AND status='pending'`, [req.user.couple_id]);
    if (Number(n) >= 20) fail(409, 'Trop de rendez-vous en attente');
    const [d] = await db.query(`INSERT INTO dates(id,couple_id,from_user,to_user,place_name,place_type,lat,lng,at,note) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [crypto.randomUUID(), req.user.couple_id, req.user.id, partner.id, place, type, lat, lng, new Date(t).toISOString(), note]);
    const when = new Date(t).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: req.user.tz || 'Europe/Nicosia' });
    notify(req.user.couple_id, { kind: 'date', id: d.id, by: req.user.id }, { title: `${req.user.name} te propose un rendez-vous 💘`, body: `${place} · ${when}` });
    res.status(201).json(mapDate(d));
  });
  const dateAct = (status, who, from) => async (req, res) => {
    const [d] = await db.query(`UPDATE dates SET status=$4, decided_at=now() WHERE id=$1 AND couple_id=$2 AND status = ANY($5)
      AND ${who === 'to' ? 'to_user=$3' : '(from_user=$3 OR to_user=$3)'} RETURNING *`, [req.params.id, req.user.couple_id, req.user.id, status, from]);
    if (!d) {
      const [x] = await db.query('SELECT status, to_user FROM dates WHERE id=$1 AND couple_id=$2', [req.params.id, req.user.couple_id]);
      if (!x) fail(404, 'Rendez-vous introuvable');
      if (who === 'to' && x.to_user !== req.user.id) fail(403, 'C\'est à l\'autre de répondre');
      fail(409, 'Ce rendez-vous a déjà une réponse');
    }
    const msg = { accepted: `${req.user.name} a accepté ✓`, declined: `${req.user.name} ne peut pas`, cancelled: `${req.user.name} a annulé le rendez-vous` }[status];
    notify(req.user.couple_id, { kind: 'date', id: d.id, by: req.user.id }, { title: msg, body: d.place_name });
    res.json(mapDate(d));
  };
  app.post('/api/dates/:id/accept', auth, needCouple, dateAct('accepted', 'to', ['pending']));
  app.post('/api/dates/:id/decline', auth, needCouple, dateAct('declined', 'to', ['pending']));
  app.post('/api/dates/:id/cancel', auth, needCouple, dateAct('cancelled', 'any', ['pending', 'accepted']));

  // either of the two can call a mission off while it is not validated yet; money set aside for it is released
  app.post('/api/missions/:id/cancel', auth, missionPair, async (req, res) => {
    const row = await db.tx(async q => {
      const [m] = await q('SELECT * FROM missions WHERE id=$1 AND pair_id=$2 FOR UPDATE', [req.params.id, req.pair]);
      if (!m) fail(404, 'Mission introuvable');
      if (m.from_user !== req.user.id && m.to_user !== req.user.id) fail(403, 'Action impossible');
      if (m.status === 'validated') fail(409, 'Une mission validée ne peut plus être annulée');
      if (m.status === 'cancelled') fail(409, 'Mission déjà annulée');
      await q(`DELETE FROM wallet_tx WHERE mission_id=$1 AND kind='spend'`, [m.id]);
      await q(`UPDATE wallet_tx SET status='cancelled', decided_at=now() WHERE mission_id=$1 AND status='pending'`, [m.id]);
      const [r] = await q(`UPDATE missions SET status='cancelled', cancelled_by=$2, cancelled_at=now(), spent_cents=NULL WHERE id=$1 RETURNING *`, [m.id, req.user.id]);
      return r;
    });
    notifyPair(req.pair, { kind: 'mission_cancelled', id: row.id, by: req.user.id },
      { title: `${req.user.name} a annulé une mission`, body: row.title });
    res.json(mapMission(row));
  });

  // refusing sends the mission back, and the spending recorded with it goes back into the pot
  app.post('/api/missions/:id/reject', auth, missionPair, transition(
    `WITH m AS (UPDATE missions SET status='open', done_at=NULL, proof_id=NULL, spent_cents=NULL WHERE id=$1 AND pair_id=$2 AND from_user=$3 AND status='done' RETURNING *),
          d AS (DELETE FROM wallet_tx WHERE mission_id IN (SELECT id FROM m) AND kind='spend')
     SELECT * FROM m`,
    'from_user', 'done', 'mission_rejected', 'Seule la personne qui a donné la mission peut la refuser',
    (u, m) => ({ title: `${u.name} n'a pas validé`, body: `${m.title} : encore un effort !` })));

  app.delete('/api/missions/:id', auth, missionPair, async (req, res) => {
    const [row] = await db.query(`WITH c AS (UPDATE wallet_tx SET status='cancelled', decided_at=now() WHERE mission_id=$1 AND by_user=$3 AND status='pending'
        AND EXISTS (SELECT 1 FROM missions WHERE id=$1 AND pair_id=$2 AND from_user=$3 AND status='open'))
      DELETE FROM missions WHERE id=$1 AND pair_id=$2 AND from_user=$3 AND status='open' RETURNING id`,
      [req.params.id, req.pair, req.user.id]);
    if (!row) {
      const [m] = await db.query('SELECT from_user FROM missions WHERE id=$1 AND pair_id=$2', [req.params.id, req.pair]);
      if (!m) fail(404, 'Mission introuvable');
      if (m.from_user !== req.user.id) fail(403, 'Seule la personne qui a donné la mission peut la supprimer');
      fail(409, 'Une mission terminée ne peut plus être supprimée');
    }
    notifyPair(req.pair, { kind: 'mission_deleted', id: row.id, by: req.user.id });
    res.json({ ok: true });
  });

  /* ---------- rewards ---------- */
  // the weather where you are, for the mission ideas (Open-Meteo, no key; cached 20 min per ~10 km)
  const weatherCache = new Map();
  /* ---------- in-app guidance: the road route, turn by turn, in French (OpenStreetMap routing) ---------- */
  const routeCache = new Map();
  const routeLimit = limiter({ windowMs: 60_000, max: 30 });
  app.get('/api/route', auth, routeLimit, async (req, res) => {
    const pt = s => { const [a, b] = String(s || '').split(',').map(Number); return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lng: b } : null; };
    const from = pt(req.query.from), to = pt(req.query.to);
    if (!from || !to) fail(400, 'Position invalide');
    const mode = ['walking', 'cycling', 'driving'].includes(req.query.mode) ? req.query.mode : 'driving';
    if (metres(from.lat, from.lng, to.lat, to.lng) > 1_500_000) fail(400, 'Trop loin pour un guidage');
    const k = `${mode}:${from.lat.toFixed(4)},${from.lng.toFixed(4)}:${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
    const hit = routeCache.get(k);
    if (hit && Date.now() - hit.at < 10 * 60_000) return res.json(hit.r);
    const base = process.env.ROUTER_URL ?? 'https://routing.openstreetmap.de';
    const prof = { driving: 'routed-car', walking: 'routed-foot', cycling: 'routed-bike' }[mode];
    let d;
    try {
      const r = await fetch(`${base}/${prof}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`,
        { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'Balisou/10 (+https://loove.onrender.com)' } });
      d = await r.json();
    } catch { fail(503, 'Le guidage ne répond pas, réessaie dans un instant'); }
    const route = d?.routes?.[0];
    if (!route) fail(404, 'Aucun itinéraire trouvé jusque-là');
    const steps = route.legs.flatMap(l => l.steps).map(s => ({
      text: stepText(s), type: s.maneuver.type, modifier: s.maneuver.modifier || '', name: s.name || '',
      at: s.maneuver.location, distance: Math.round(s.distance), duration: Math.round(s.duration),
    }));
    const out = { mode, distance: Math.round(route.distance), duration: Math.round(route.duration), coords: route.geometry.coordinates, steps };
    if (routeCache.size > 500) routeCache.clear();
    routeCache.set(k, { at: Date.now(), r: out });
    res.json(out);
  });

  app.get('/api/weather', auth, async (req, res) => {
    const lat = Number(req.query.lat), lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) fail(400, 'Position invalide');
    const base = process.env.WEATHER_URL ?? 'https://api.open-meteo.com/v1/forecast';
    if (!base || base === 'off') return res.json({ weather: null });
    const k = `${lat.toFixed(1)},${lng.toFixed(1)}`, hit = weatherCache.get(k);
    if (hit && Date.now() - hit.at < 20 * 60_000) return res.json({ weather: hit.w });
    try {
      const r = await fetch(`${base}?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&current=temperature_2m,weather_code`, { signal: AbortSignal.timeout(3500) });
      const d = await r.json();
      const w = d?.current ? { temp: d.current.temperature_2m, code: d.current.weather_code } : null;
      if (weatherCache.size > 2000) weatherCache.clear();
      weatherCache.set(k, { at: Date.now(), w });
      res.json({ weather: w });
    } catch { res.json({ weather: null }); }
  });


  /* ---------- owned cosmetics (seasons, themes, wheel): kept forever ---------- */
  async function ownedOf(uid) {
    const [u] = await db.query('SELECT owned FROM users WHERE id=$1', [uid]);
    try { return new Set(JSON.parse(u?.owned || '[]')); } catch { return new Set(); }
  }
  async function addOwned(uid, ids) {
    const o = await ownedOf(uid); let ch = false;
    for (const id of ids) if (!o.has(id)) { o.add(id); ch = true; }
    if (ch) await db.query('UPDATE users SET owned=$2 WHERE id=$1', [uid, JSON.stringify([...o])]);
    return o;
  }

  /* ---------- friend streaks: days in a row where both wrote to each other (in the person's time zone) ---------- */
  const pad2 = n => String(n).padStart(2, '0');
  const dayOfTz = (tz, d = new Date()) => { const l = localNow(tz, d); return `${l.getFullYear()}-${pad2(l.getMonth() + 1)}-${pad2(l.getDate())}`; };
  const prevDay = k => { const [y, m, d] = k.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d) - 864e5); return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`; };
  async function streaksFor(user, convs) {
    if (!convs.length) return {};
    const rows = await db.query(`SELECT conv, from_user, date_trunc('hour', created_at) AS h FROM messages WHERE conv = ANY($1) AND created_at > now() - interval '400 days' GROUP BY 1,2,3`, [convs.map(c => c.id)]);
    const days = new Map(); // conv -> day -> users who wrote
    for (const r of rows) {
      const d = dayOfTz(user.tz, new Date(r.h));
      if (!days.has(r.conv)) days.set(r.conv, new Map());
      const m = days.get(r.conv); if (!m.has(d)) m.set(d, new Set()); m.get(d).add(r.from_user);
    }
    const best = new Map((await db.query('SELECT conv, best FROM streak_best WHERE conv = ANY($1)', [convs.map(c => c.id)])).map(r => [r.conv, r.best]));
    const today = dayOfTz(user.tz), out = {};
    for (const c of convs) {
      const m = days.get(c.id) || new Map();
      const both = d => { const u = m.get(d); return !!u && c.ids.every(id => u.has(id)); };
      const done = both(today);
      let n = 0, d = done ? today : prevDay(today);
      while (both(d) && n < 1000) { n++; d = prevDay(d); }
      const b = Math.max(best.get(c.id) || 0, n);
      if (n > (best.get(c.id) || 0)) await db.query('INSERT INTO streak_best(conv, best, a, b) VALUES($1,$2,$3,$4) ON CONFLICT (conv) DO UPDATE SET best=GREATEST(streak_best.best, EXCLUDED.best)', [c.id, n, c.ids[0], c.ids[1]]);
      out[c.id] = { n, done, risk: !done && n > 0, mine: !!m.get(today)?.has(user.id), best: b };
    }
    return out;
  }
  // evenings (20:00–22:59 local): « your streak ends at midnight », once a day per friend, to whoever hasn't written yet
  async function runStreakAlerts(now = new Date()) {
    let sent = 0;
    const pairs = await db.query(`SELECT DISTINCT m.conv FROM messages m WHERE m.conv LIKE 'dm:%' AND m.created_at > now() - interval '3 days'`);
    for (const { conv } of pairs) {
      const ids = conv.slice(3).split(':');
      if (ids.length !== 2) continue;
      const users = await db.query('SELECT id, name, tz FROM users WHERE id = ANY($1)', [ids]);
      if (users.length !== 2) continue;
      for (const u of users) {
        const local = localNow(u.tz, now);
        if (local.getHours() < 20 || local.getHours() > 22) continue;
        const st = (await streaksFor(u, [{ id: conv, ids }]))[conv];
        if (!st || st.n < 3 || st.done || st.mine) continue;
        const other = users.find(x => x.id !== u.id);
        const [first] = await db.query(`INSERT INTO memory_pings(user_id, day, kind) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING day`, [u.id, dayOfTz(u.tz, now), `streak:${conv}`]);
        if (!first) continue;
        notifyUsers([u.id], { kind: 'streak_risk', by: other.id, conv }, { title: `⏳ Ta série de ${st.n} jours avec ${other.name}`, body: 'Elle s\'arrête à minuit : envoie-lui un petit message !', url: `/?chat=1&conv=${encodeURIComponent(conv)}` });
        sent++;
      }
    }
    return sent;
  }
  app.locals.runStreakAlerts = runStreakAlerts;

  /* ---------- themes to unlock by playing ---------- */
  async function unlocksOf(user) {
    const [x] = await db.query(`SELECT (SELECT count(*) FROM missions WHERE to_user=$1 AND status='validated') AS m,
      (SELECT COALESCE(max(best),0) FROM streak_best WHERE a=$1 OR b=$1) AS s`, [user.id]);
    const m = Number(x.m), st = Number(x.s), tier = (await loyaltyOf(user.id)).tier;
    const owned = await ownedOf(user.id), add = [];
    const items = UNLOCKS.map(u => {
      const n = u.need; let have = owned.has(u.id);
      if (!have && !n.wheel && ((n.missions && m >= n.missions) || (n.streak && st >= n.streak) || (n.tier && tierIndex(tier) >= tierIndex(n.tier)))) { have = true; add.push(u.id); }
      const progress = n.missions ? { cur: Math.min(m, n.missions), goal: n.missions } : n.streak ? { cur: Math.min(st, n.streak), goal: n.streak } : null;
      return { ...u, have, progress };
    });
    if (add.length) {
      await addOwned(user.id, add);
      notifyUsers([user.id], { kind: 'unlock', by: null, ids: add }, { title: '🎨 Nouveau thème débloqué !', body: add.map(id => UNLOCKS.find(u => u.id === id).name).join(', ') });
    }
    const look = JSON.parse((await db.query('SELECT look FROM users WHERE id=$1', [user.id]))[0]?.look || '{}');
    return { items, stats: { missions: m, bestStreak: st, tier }, frame: look.frame || null };
  }
  app.get('/api/unlocks', auth, async (req, res) => res.json(await unlocksOf(req.user)));

  /* ---------- the wheel of the day: one spin per day, drawn here ---------- */
  const PTS = { p10: 10, p25: 25, p50: 50 };
  app.get('/api/wheel', auth, async (req, res) => {
    const [r] = await db.query('SELECT * FROM wheel_spins WHERE user_id=$1 AND day=$2', [req.user.id, dayOfTz(req.user.tz)]);
    res.json({ slices: WHEEL, today: r ? { prize: JSON.parse(r.data || '{}'), points: r.points } : null });
  });
  app.post('/api/wheel/spin', auth, async (req, res) => {
    const day = dayOfTz(req.user.tz);
    const [had] = await db.query('SELECT 1 FROM wheel_spins WHERE user_id=$1 AND day=$2', [req.user.id, day]);
    if (had) fail(409, 'Tu as déjà tourné la roue aujourd\'hui : reviens demain !');
    let roll = crypto.randomInt(100), kind = 'p10';
    for (const [k, w] of Object.entries(WHEEL_ODDS)) { if (roll < w) { kind = k; break; } roll -= w; }
    const owned = await ownedOf(req.user.id);
    const prize = { kind };
    if (kind === 'sticker') {
      const left = STICKERS.filter(x => x.rare && !owned.has(`sticker-${x.id}`));
      if (left.length) { const st = left[crypto.randomInt(left.length)]; prize.sticker = { id: st.id, e: st.e, t: st.t }; } else prize.kind = 'p25';
    } else if (kind === 'theme') {
      const left = UNLOCKS.filter(u => u.rare && !owned.has(u.id));
      if (left.length) { const u = left[crypto.randomInt(left.length)]; prize.unlock = { id: u.id, name: u.name, kind: u.kind, key: u.key }; } else prize.kind = 'p50';
    } else if (kind === 'mission') prize.mission = WHEEL_MISSIONS[crypto.randomInt(WHEEL_MISSIONS.length)];
    prize.points = PTS[prize.kind] || 0;
    const slots = WHEEL.map((w, i) => (w.k === prize.kind ? i : -1)).filter(i => i >= 0);
    prize.index = slots[crypto.randomInt(slots.length)];
    const [ins] = await db.query('INSERT INTO wheel_spins(user_id, day, prize, points, data) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING day', [req.user.id, day, prize.kind, prize.points, JSON.stringify(prize)]);
    if (!ins) fail(409, 'Tu as déjà tourné la roue aujourd\'hui : reviens demain !');
    if (prize.sticker) await addOwned(req.user.id, [`sticker-${prize.sticker.id}`]);
    if (prize.unlock) await addOwned(req.user.id, [prize.unlock.id]);
    if (prize.points) loyaltyCache.delete(req.user.id);
    res.json({ prize });
  });

  /* ---------- public profile (by choice, 16 and over): a page to put in a bio, to add me in Balisou ---------- */
  const RESERVED = new Set(['admin', 'loove', 'support', 'aide', 'help', 'api', 'www', 'moderation', 'staff', 'equipe', 'team']);
  const ageOk = u => !u.birth_year || new Date().getFullYear() - u.birth_year >= 16;
  app.get('/api/profile', auth, async (req, res) => {
    const [u] = await db.query('SELECT handle, public_profile, birth_year FROM users WHERE id=$1', [req.user.id]);
    res.json({ handle: u.handle || null, public: !!u.public_profile, canPublic: ageOk(u), url: u.handle ? `/u/${u.handle}` : null });
  });
  app.put('/api/profile', auth, async (req, res) => {
    const b = req.body || {};
    const [u] = await db.query('SELECT handle, public_profile, birth_year FROM users WHERE id=$1', [req.user.id]);
    let handle = u.handle;
    if (b.handle !== undefined) {
      const h = String(b.handle || '').trim().replace(/^@/, '').toLowerCase();
      if (!/^[a-z0-9._]{3,20}$/.test(h) || /^[._]|[._]$|\.\./.test(h)) fail(400, 'Ton pseudo : 3 à 20 lettres, chiffres, points ou tirets bas');
      if (RESERVED.has(h) || h.includes('balisou')) fail(409, 'Ce pseudo est réservé');
      if (isBadName(h)) fail(400, 'Ce nom n\'est pas accepté : choisis-en un autre');
      const [taken] = await db.query('SELECT 1 FROM users WHERE lower(handle)=$1 AND id<>$2', [h, req.user.id]);
      if (taken) fail(409, 'Ce pseudo est déjà pris');
      handle = h;
    }
    let pub = !!u.public_profile;
    if (b.public !== undefined) {
      pub = !!b.public;
      if (pub && !ageOk(u)) fail(403, 'Le profil public est réservé aux 16 ans et plus');
      if (pub && !handle) fail(400, 'Choisis d\'abord ton pseudo');
    }
    try { await db.query('UPDATE users SET handle=$2, public_profile=$3 WHERE id=$1', [req.user.id, handle, pub]); }
    catch { fail(409, 'Ce pseudo est déjà pris'); }
    res.json({ handle, public: pub, canPublic: ageOk(u), url: handle ? `/u/${handle}` : null });
  });
  const profileLimit = limiter({ windowMs: 60_000, max: 60 });
  app.get('/u/:handle', profileLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    const h = String(req.params.handle || '').toLowerCase().slice(0, 30);
    const [u] = await db.query('SELECT * FROM users WHERE lower(handle)=$1 AND public_profile', [h]);
    if (!u || !ageOk(u)) return res.status(404).type('html').send(profileMissing());
    const [x] = await db.query(`SELECT (SELECT count(*) FROM missions WHERE to_user=$1 AND status='validated') AS did,
      (SELECT count(*) FROM missions WHERE from_user=$1 AND to_user<>$1 AND status='validated') AS gave,
      (SELECT COALESCE(max(best),0) FROM streak_best WHERE a=$1 OR b=$1) AS streak`, [u.id]);
    const tier = shows('fidelite') ? TIERS[tierIndex((await loyaltyOf(u.id)).tier)] : null;
    const owned = await ownedOf(u.id);
    const look = JSON.parse(u.look || '{}');
    const badges = UNLOCKS.filter(x2 => owned.has(x2.id)).map(x2 => x2.name);
    // the collector: saga cards by saga, legendaries, prismatics, event cards, travel stamps, sagas completed
    const found = new Set((await db.query(`SELECT piece FROM collection_found WHERE user_id=$1 AND piece LIKE 'f-%'`, [u.id])).map(r => r.piece));
    const [{ prism }] = await db.query('SELECT COALESCE(sum(prism),0)::int AS prism FROM card_inv WHERE user_id=$1', [u.id]);
    const [{ ev }] = await db.query('SELECT count(*)::int AS ev FROM event_cards WHERE user_id=$1', [u.id]);
    const [{ trips }] = await db.query('SELECT count(*)::int AS trips FROM travel_cards WHERE user_id=$1', [u.id]);
    const sagaTitles = (await db.query('SELECT saga FROM saga_rewards WHERE user_id=$1', [u.id])).map(r => TITLES.find(t => t.saga === r.saga)?.name).filter(Boolean);
    const sagas = SERIES.filter(sr => sr.futur).map(sr => ({ icon: sr.icon, name: sr.name, got: sr.items.filter(p => found.has(p.id)).length, total: sr.items.length }));
    const collector = { found: found.size, total: sagas.reduce((n, x) => n + x.total, 0), legend: ALL_PIECES.filter(p => p.futur && p.r === 'legendaire' && found.has(p.id)).length, prism, ev, trips, showEv: shows('evenements'), showTrips: shows('voyages'), tripsTotal: PLACES.length, sagas, titles: sagaTitles };
    res.type('html').send(profilePage({ name: u.name, handle: u.handle, tier, frame: look.frame || null, since: iso(u.created_at), title: titleOf(u.title)?.name || null,
      stats: { did: Number(x.did), gave: Number(x.gave), streak: Number(x.streak) }, badges, collector, add: `/i/${await inviteCode(u)}`, origin: `${req.protocol}://${req.get('host')}`,
      showcase: await Promise.all((u.showcase ? JSON.parse(u.showcase) : []).map(async id => {
        const ec = eventCard(id), pl = placeOf(id), p = ALL_PIECES.find(y => y.id === id) || ec || pl;
        return p ? { id, name: p.name, r: p.r, e: p.e || pl?.icon || EVENTS.find(e2 => e2.id === ec?.event)?.icon || '✨', img: (await artIds()).has(id) ? `/api/card-art/${encodeURIComponent(id)}?v=${art.ver.get(id) || '0'}&s=1` : null } : null;
      })).then(l => l.filter(Boolean)) }));
  });


  // a card shared by someone: its painting in the link preview, and an invitation to start one's own collection
  app.get('/c/:id', profileLimit, async (req, res) => {
    const id = String(req.params.id || '').slice(0, 40);
    const ec = eventCard(id);
    const pl = placeOf(id);
    const p = ALL_PIECES.find(x => x.id === id && !x.secret) || (ec ? { ...ec, e: EVENTS.find(e2 => e2.id === ec.event)?.icon || '✨' } : null) || (pl ? { ...pl, e: pl.icon } : null);
    if (!p) return res.redirect(302, '/');
    const code = String(req.query.i || '').toUpperCase();
    const [u] = /^[A-Z0-9]{6,12}$/.test(code) ? await db.query('SELECT name FROM users WHERE invite_code=$1', [code]) : [];
    const sc = sagaCard(id);
    const origin = `${req.protocol}://${req.get('host')}`;
    const img = (await artIds()).has(id) ? `${origin}/api/card-art/${encodeURIComponent(id)}?v=${art.ver.get(id) || '0'}` : null;
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('html').send(cardPage({ card: { id, name: p.name, e: p.e, r: p.r, ...(sc ? { chapter: sc.chapter, text: sc.text, saga: sc.saga?.name } : ec ? { text: ec.text, saga: `Événement : ${EVENTS.find(e2 => e2.id === ec.event)?.name}` } : pl ? { text: pl.text, saga: `Carnet de voyage : ${pl.city}, ${pl.country}` } : {}) }, by: u?.name || null, art: img, origin, join: u ? `/i/${code}` : '/' }));
  });

  /* ---------- the collection: pieces found by playing, with friends, in love, on holidays, and secrets ---------- */
  const moonFull = d => { const age = ((d.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % 29.530588; return Math.abs(age - 14.765) < 1.1; };
  // opening the app: the moments it marks (in the person's time zone)
  app.post('/api/collection/visit', auth, async (req, res) => {
    const l = localNow(req.user.tz), md = `${pad2(l.getMonth() + 1)}-${pad2(l.getDate())}`, h = l.getHours();
    const marks = [`day:${dayOfTz(req.user.tz)}`];
    if (h < 4) marks.push('nuit');
    if (h >= 5 && h < 7) marks.push('aube');
    if (h === 11 && l.getMinutes() === 11) marks.push('1111');
    if (md === '12-24' || md === '12-25') marks.push('noel');
    if (md === '12-31' || md === '01-01') marks.push('nouvelan');
    if (md === '02-14') marks.push('valentin');
    if (md === '10-31') marks.push('halloween');
    if ([6, 7].includes(l.getMonth())) marks.push('ete');
    if ([0, 1].includes(l.getMonth())) marks.push('hiver');
    if (req.user.birth_date && req.user.birth_date.slice(5) === md) marks.push('anniv');
    if (h >= 18 && moonFull(new Date())) marks.push('pleinelune');
    for (const m of marks) await db.query('INSERT INTO collection_marks(user_id, mark) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.user.id, m]);
    const found = await collectionOf(req.user, true);
    res.json({ fresh: found.fresh });
  });
  async function collectionStats(user) {
    const uid = user.id;
    const q1 = async (sql, args = [uid]) => Number((await db.query(sql, args).catch(() => [{ n: 0 }]))[0]?.n || 0);
    const [done, gave, msgs, voices, stories, friends, spins, pins, quests, notes, cats, trips, circles, dates, thinks, moments, rarewin, pub] = await Promise.all([
      q1(`SELECT count(*) AS n FROM missions WHERE to_user=$1 AND status='validated'`),
      q1(`SELECT count(*) AS n FROM missions WHERE from_user=$1 AND to_user<>$1`),
      q1(`SELECT count(*) AS n FROM messages WHERE from_user=$1`),
      q1(`SELECT count(*) AS n FROM messages WHERE from_user=$1 AND media_kind='voice'`),
      q1(`SELECT count(*) AS n FROM stories WHERE user_id=$1`),
      q1(`SELECT count(*) AS n FROM friendships WHERE user_a=$1 OR user_b=$1`),
      q1(`SELECT count(*) AS n FROM wheel_spins WHERE user_id=$1`),
      q1(`SELECT count(*) AS n FROM messages WHERE pinned_by=$1`),
      q1(`SELECT count(*) AS n FROM missions WHERE to_user=$1 AND status='validated' AND steps IS NOT NULL`),
      q1(`SELECT count(*) AS n FROM geo_notes WHERE to_user=$1 AND opened_at IS NOT NULL`),
      q1(`SELECT count(DISTINCT category) AS n FROM missions WHERE to_user=$1 AND status='validated'`),
      q1(`SELECT count(*) AS n FROM trips WHERE user_id=$1 AND status='arrived'`),
      q1(`SELECT count(*) AS n FROM circle_members WHERE user_id=$1`),
      q1(`SELECT count(*) AS n FROM dates WHERE (from_user=$1 OR to_user=$1) AND status='accepted'`),
      q1(`SELECT count(*) AS n FROM thinks WHERE from_user=$1`),
      q1(`SELECT count(*) AS n FROM moment_shots WHERE user_id=$1`),
      q1(`SELECT count(*) AS n FROM wheel_spins WHERE user_id=$1 AND prize IN ('sticker','theme')`),
      q1(`SELECT count(*) AS n FROM users WHERE id=$1 AND public_profile`),
    ]);
    const streak = await q1(`SELECT COALESCE(max(best),0) AS n FROM streak_best WHERE a=$1 OR b=$1`);
    const [c] = user.couple_id ? await db.query(`SELECT to_char(together_since, 'YYYY-MM-DD') AS s FROM couples WHERE id=$1`, [user.couple_id]) : [];
    const together = c?.s ? Math.floor((Date.now() - Date.parse(c.s)) / 864e5) : -1;
    const marks = new Set((await db.query('SELECT mark FROM collection_marks WHERE user_id=$1', [uid])).map(r => r.mark));
    // days in a row the app was opened, up to today
    let visits = 0, d = dayOfTz(user.tz);
    while (marks.has(`day:${d}`) && visits < 400) { visits++; d = prevDay(d); }
    const owned = await ownedOf(uid);
    const themes = UNLOCKS.filter(u => owned.has(u.id)).length;
    return { done, gave, msgs, voices, stories, friends, spins, pins, quests, notes, cats, trips, circles, dates, thinks, moments, rarewin, public: pub, streak, together, since: c?.s ? 1 : 0, visits, themes, marks };
  }
  // the binder of each person, kept a minute; a change made while it was being computed must not be covered by an old copy
  const colStore = new Map(), colVer = new Map();
  const colCache = {
    get: id => colStore.get(id),
    set: (id, v) => { if ((colVer.get(id) || 0) === v.ver) colStore.set(id, v); },
    delete: id => { colVer.set(id, (colVer.get(id) || 0) + 1); colStore.delete(id); },
    clear: () => colStore.clear(),
    get size() { return colStore.size; },
  };
  const SAGAS_ONLY = true; // the first collections are retired: only the sagas are collected
  async function collectionOf(user, fresh = false) {
    const hit = colCache.get(user.id);
    if (!fresh && hit && Date.now() - hit.at < 60_000) return hit.data;
    const ver0 = colVer.get(user.id) || 0;
    const st = await collectionStats(user);
    const have = new Map((await db.query('SELECT piece, at, seen FROM collection_found WHERE user_id=$1', [user.id])).map(r => [r.piece, r]));
    const fresh2 = [];
    const val = ([k]) => (k.startsWith('mark:') ? (st.marks.has(k.slice(5)) ? 1 : 0) : k === 'since' ? st.since : Number(st[k]) || 0);
    for (const p of ALL_PIECES) {
      if (SAGAS_ONLY || have.has(p.id) || p.limited || p.futur) continue; // the binder holds only the sagas now
      const [k, n] = p.rule;
      const ok = k === 'since' ? st.since > 0 : val(p.rule) >= n;
      if (!ok) continue;
      const [r] = await db.query('INSERT INTO collection_found(user_id, piece) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING at', [user.id, p.id]);
      if (r) { have.set(p.id, { piece: p.id, at: r.at, seen: false }); fresh2.push(p.id); }
    }
    if (fresh2.length) {
      const best = fresh2.map(id => ALL_PIECES.find(p => p.id === id)).sort((a, b) => Object.keys(RARITY).indexOf(b.r) - Object.keys(RARITY).indexOf(a.r))[0];
      notifyUsers([user.id], { kind: 'collect', by: null, ids: fresh2 }, { title: `${best.e} Nouvelle carte : ${best.name}`, body: fresh2.length > 1 ? `Et ${fresh2.length - 1} autre${fresh2.length > 2 ? 's' : ''} dans ta collection !` : `${RARITY[best.r].name} · ton classeur grandit` });
    }
    const total = ALL_PIECES.length;
    const inv = new Map((await db.query('SELECT piece, extra, shiny, prism FROM card_inv WHERE user_id=$1', [user.id])).map(r => [r.piece, r]));
    // collector: the edition number of each saga card (1 = the first person in the world to find it) and how many exist
    const nos = new Map((await db.query(`SELECT piece, no, owners FROM (SELECT piece, user_id, ROW_NUMBER() OVER (PARTITION BY piece ORDER BY at, user_id)::int AS no, COUNT(*) OVER (PARTITION BY piece)::int AS owners
      FROM collection_found WHERE piece LIKE 'f-%') x WHERE user_id=$1`, [user.id])).map(r => [r.piece, r]));
    const local = localNow(user.tz);
    const series = SERIES.map(sr => ({ id: sr.id, name: sr.name, icon: sr.icon, ...(sr.futur ? { futur: true, synopsis: sr.synopsis } : {}), items: sr.items.map(p => {
      const h = have.get(p.id);
      const iv = inv.get(p.id);
      const copies = { ...(iv?.extra ? { extra: iv.extra } : {}), ...(iv?.shiny ? { shiny: iv.shiny } : {}), ...(iv?.prism ? { prism: iv.prism } : {}) };
      if (p.limited) {
        const ev = eventDates(p.limited, local);
        return { id: p.id, name: p.name, e: p.e, r: p.r, how: p.how, have: !!h, at: h ? iso(h.at) : null, isNew: !!h && !h.seen, ...copies,
          limited: { active: ev.active, ...(ev.ends ? { ends: ev.ends.toISOString() } : {}), ...(ev.opens ? { opens: ev.opens.toISOString() } : {}) }, ...(h ? { edition: new Date(h.at).getFullYear() } : {}) };
      }
      if (p.futur) {
        const nb = nos.get(p.id);
        return { id: p.id, name: p.name, e: p.e, r: p.r, how: p.how, have: !!h, futur: true, ...(h ? { at: iso(h.at), ...(h.seen ? {} : { isNew: true }) } : {}), ...(h && nb ? { no: nb.no, owners: nb.owners } : {}), ...copies };
      }
      const [k, n] = p.rule;
      const cur = Math.min(val(p.rule), n);
      if (!h && p.secret) return { id: p.id, r: p.r, secret: true, have: false };
      return { id: p.id, name: p.name, e: p.e, r: p.r, how: p.how, have: !!h, at: h ? iso(h.at) : null, isNew: !!h && !h.seen, ...copies, ...(h || k.startsWith('mark:') || k === 'since' ? {} : { progress: { cur, goal: n } }) };
    }) }));
    const [sc] = await db.query('SELECT showcase FROM users WHERE id=$1', [user.id]);
    const rewards = (await db.query('SELECT saga FROM saga_rewards WHERE user_id=$1', [user.id])).map(r => r.saga);
    const data = { series, found: have.size, total, fresh: fresh2, showcase: sc?.showcase ? JSON.parse(sc.showcase) : [], rewards, rewardCoins: SAGA_REWARD_COINS, me: user.name };
    colCache.set(user.id, { at: Date.now(), data, ver: ver0 });
    if (colCache.size > 3000) colCache.clear();
    return data;
  }
  app.get('/api/collection', auth, async (req, res) => res.json(await collectionOf(req.user, req.query.fresh === '1')));
  /* ---------- the home of the collection: the card of the day, our sagas side by side, what my partner found lately, my companion ---------- */
  app.get('/api/collection/hub', auth, async (req, res) => {
    const sagas = SERIES.filter(sr => sr.futur);
    const foundOf = async uid => new Set((await db.query(`SELECT piece FROM collection_found WHERE user_id=$1 AND piece LIKE 'f-%'`, [uid])).map(r => r.piece));
    const mine = await foundOf(req.user.id);
    const [pa] = req.user.couple_id ? await db.query('SELECT id, name, slot FROM users WHERE couple_id=$1 AND id<>$2 LIMIT 1', [req.user.couple_id, req.user.id]) : [];
    const theirs = pa ? await foundOf(pa.id) : null;
    const recent = pa ? (await db.query(`SELECT piece, at FROM collection_found WHERE user_id=$1 AND piece LIKE 'f-%' ORDER BY at DESC LIMIT 6`, [pa.id]))
      .map(r => { const pc = ALL_PIECES.find(x => x.id === r.piece); return pc ? { id: pc.id, name: pc.name, r: pc.r, e: pc.e, at: iso(r.at), mine: mine.has(pc.id) } : null; }).filter(Boolean) : [];
    // the card of the day: the same for everyone today, among the painted saga cards
    const day = dayOfTz(req.user.tz), painted = await artIds();
    const pool = sagas.flatMap(sr => sr.items).filter(pc => painted.has(pc.id));
    const list = pool.length ? pool : sagas.flatMap(sr => sr.items);
    let h = 0; for (const ch of String(day)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const t = list[h % list.length], ts = sagas.find(sr => sr.items.some(x => x.id === t.id));
    const [b] = await db.query('SELECT 1 FROM boosters WHERE user_id=$1 AND key=$2', [req.user.id, `day:${day}`]);
    const rewards = (await db.query('SELECT saga FROM saga_rewards WHERE user_id=$1', [req.user.id])).map(r => r.saga);
    const [pet] = await db.query('SELECT * FROM pets WHERE owner=$1 ORDER BY active DESC, born LIMIT 1', [req.user.id]);
    res.json({
      today: { id: t.id, name: t.name, r: t.r, e: t.e, have: mine.has(t.id), saga: ts.name, icon: ts.icon },
      booster: !b,
      sagas: sagas.map(sr => ({ id: sr.id, name: sr.name, icon: sr.icon, total: sr.items.length, me: sr.items.filter(x => mine.has(x.id)).length, them: theirs ? sr.items.filter(x => theirs.has(x.id)).length : null, done: rewards.includes(sr.id) })),
      partner: pa ? { name: pa.name, slot: pa.slot } : null, recent,
      pet: pet ? (() => { const v = petView(pet); return { name: v.name, species: v.species, stage: v.stage, mood: v.mood?.name || null, moodId: v.mood?.id || null, asleep: !!v.asleep }; })() : null,
    });
  });
  // the collectors' board: me, my partner and my friends, by saga cards found (legendaries as the tie-break)
  app.get('/api/collectors', auth, async (req, res) => {
    const ids = [...new Set([req.user.id, ...(await friendIdsOf(req.user.id)),
      ...(req.user.couple_id ? (await db.query('SELECT id FROM users WHERE couple_id=$1', [req.user.couple_id])).map(r => r.id) : [])])].slice(0, 200);
    const legend = ALL_PIECES.filter(p => p.futur && p.r === 'legendaire').map(p => p.id);
    const rows = await db.query(`SELECT u.id, u.name, count(f.piece) FILTER (WHERE f.piece LIKE 'f-%')::int AS found, count(f.piece) FILTER (WHERE f.piece = ANY($2))::int AS legend
      FROM users u LEFT JOIN collection_found f ON f.user_id=u.id WHERE u.id = ANY($1) GROUP BY u.id, u.name`, [ids, legend]);
    const blocked = new Set((await Promise.all(rows.map(async r => (r.id !== req.user.id && await isBlocked(req.user.id, r.id) ? r.id : null)))).filter(Boolean));
    const list = rows.filter(r => !blocked.has(r.id)).sort((a, b) => b.found - a.found || b.legend - a.legend || a.name.localeCompare(b.name))
      .map((r, i) => ({ rank: i + 1, id: r.id, name: r.name, found: r.found, legend: r.legend, ...(r.id === req.user.id ? { me: true } : {}) }));
    res.json({ list, total: ALL_PIECES.filter(p => p.futur).length });
  });
  // my showcase: 3 cards of mine, shown on my public profile
  app.put('/api/showcase', auth, async (req, res) => {
    const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(String))].slice(0, 3);
    for (const id of ids) {
      const ok = id.startsWith('e-') ? (await db.query('SELECT 1 FROM event_cards WHERE user_id=$1 AND piece=$2', [req.user.id, id])).length
        : id.startsWith('v-') ? (await db.query('SELECT 1 FROM travel_cards WHERE user_id=$1 AND place=$2', [req.user.id, id])).length
        : (await db.query('SELECT 1 FROM collection_found WHERE user_id=$1 AND piece=$2', [req.user.id, id])).length;
      if (!ok) fail(403, 'Tu ne peux exposer que tes propres cartes');
    }
    await db.query('UPDATE users SET showcase=$2 WHERE id=$1', [req.user.id, JSON.stringify(ids)]);
    colCache.delete(req.user.id);
    res.json({ showcase: ids });
  });
  app.post('/api/collection/seen', auth, async (req, res) => {
    await db.query('UPDATE collection_found SET seen=true WHERE user_id=$1 AND NOT seen', [req.user.id]);
    colCache.delete(req.user.id);
    res.json({ ok: true });
  });

  /* ==================== v15: daily booster, 7-day reward, limited cards, trades, titles ==================== */
  const BASE_PIECES = ALL_PIECES.filter(p => !p.limited && !p.futur);
  const BOOSTER_POOL = ALL_PIECES.filter(p => !p.limited && !p.secret);
  const POOLS = { all: BOOSTER_POOL.filter(p => p.futur), futur: BOOSTER_POOL.filter(p => p.futur) }; // every booster draws from the sagas
  const poolOf = k => POOLS[k] || (POOLS[k] = BOOSTER_POOL.filter(p => p.series === k));
  // the golden hour (once a week, for everybody): legendaries twice as often
  const goldenNow = () => process.env.GOLDEN_FORCE === '1' || goldenAt(evNow()).live;
  const rollRarity = (odds = goldenNow() ? GOLDEN_ODDS : BOOSTER_ODDS) => { let x = crypto.randomInt(100); for (const [r, w] of odds) { if (x < w) return r; x -= w; } return 'commune'; };
  // give a card: the first copy goes in the binder, the next ones are doubles (shiny ones counted too)
  async function giveCard(uid, piece, shiny = false, q = db.query.bind(db), prism = false) {
    const [first] = await q('INSERT INTO collection_found(user_id, piece, seen) VALUES($1,$2,true) ON CONFLICT DO NOTHING RETURNING at', [uid, piece]);
    await q(`INSERT INTO card_inv(user_id, piece, extra, shiny, prism) VALUES($1,$2,$3,$4,$5) ON CONFLICT (user_id, piece) DO UPDATE SET extra=card_inv.extra+EXCLUDED.extra, shiny=card_inv.shiny+EXCLUDED.shiny, prism=card_inv.prism+EXCLUDED.prism`,
      [uid, piece, first ? 0 : 1, shiny ? 1 : 0, prism ? 1 : 0]);
    colCache.delete(uid);
    return !!first;
  }
  function drawCard(minRarity = null, poolKey = 'all') {
    const order = Object.keys(RARITY);
    let r = rollRarity();
    if (minRarity && order.indexOf(r) < order.indexOf(minRarity)) r = minRarity;
    const all = poolOf(poolKey);
    let pool = all.filter(p => p.r === r);
    for (let i = order.indexOf(r) - 1; !pool.length && i >= 0; i--) pool = all.filter(p => p.r === order[i]); // a small series may lack a rarity
    if (!pool.length) pool = all;
    return pool[crypto.randomInt(pool.length)];
  }
  async function openPack(user, key, n = BOOSTER_SIZE, minRarity = null, poolKey = 'all', shinyX = 1) {
    const cards = [];
    for (let i = 0; i < n; i++) {
      const p = drawCard(i === n - 1 ? minRarity : null, poolKey);
      // 1 card in 100 is prismatic (the rarest finish); otherwise sometimes shiny
      const prism = crypto.randomInt(10000) < PRISM_ODDS * 100;
      const shiny = !prism && crypto.randomInt(100) < SHINY_ODDS * shinyX;
      const isNew = await giveCard(user.id, p.id, shiny, undefined, prism);
      // a new saga card: its edition number, shown when it turns over (« 1er au monde ! »)
      const ed = isNew && p.id.startsWith('f-') ? (await db.query('SELECT count(*)::int AS n FROM collection_found WHERE piece=$1', [p.id]))[0] : null;
      cards.push({ id: p.id, name: p.name, e: p.e, r: p.r, series: p.series, shiny, isNew, ...(prism ? { prism: true } : {}), ...(ed ? { no: ed.n } : {}) });
      if (prism) addActivity(user, 'pull', `a tiré une carte prismatique : ${p.name}`, { piece: p.id, icon: '◈' });
      else if (p.r === 'legendaire') addActivity(user, 'pull', `a tiré une légendaire : ${p.name}`, { piece: p.id, icon: p.e });
    }
    await db.query('INSERT INTO boosters(user_id, key, cards) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [user.id, key, JSON.stringify(cards)]);
    return cards;
  }
  app.get('/api/booster', auth, async (req, res) => {
    const day = dayOfTz(req.user.tz);
    const [b] = await db.query('SELECT 1 FROM boosters WHERE user_id=$1 AND key=$2', [req.user.id, `day:${day}`]);
    const [u] = await db.query('SELECT boosters_extra FROM users WHERE id=$1', [req.user.id]);
    const [{ n }] = await db.query('SELECT count(*)::int AS n FROM boosters WHERE user_id=$1', [req.user.id]);
    const g = goldenAt(evNow());
    res.json({ daily: !b, extra: u.boosters_extra, opened: n, odds: goldenNow() ? GOLDEN_ODDS : BOOSTER_ODDS, shiny: SHINY_ODDS, prism: PRISM_ODDS, packs: BOOSTER_PACKS,
      golden: { start: new Date(g.start).toISOString(), end: new Date(g.end).toISOString(), live: goldenNow() }, duo: await duoState(req.user) });
  });
  /* ---------- the duo booster: once a day, when both partners have opened Balisou that day ---------- */
  async function markDuoDay(user) {
    if (!user.couple_id) return;
    const day = dayOfTz(user.tz);
    const [ins] = await db.query('INSERT INTO duo_days(user_id, day) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [user.id, day]);
    if (!ins) return;
    const [p] = await db.query('SELECT id, name, tz FROM users WHERE couple_id=$1 AND id<>$2', [user.couple_id, user.id]);
    if (!p) return;
    const [here] = await db.query('SELECT 1 FROM duo_days WHERE user_id=$1 AND day=$2', [p.id, dayOfTz(p.tz)]);
    // the second one to come: the duo booster is ready for both, tell the partner
    if (here) notifyUsers([p.id], { kind: 'duo-booster', by: user.id }, { title: '💞 Le booster à deux est prêt', body: `${user.name} est passé·e aujourd'hui : ouvrez votre booster à deux !` });
  }
  async function duoState(user) {
    if (!user.couple_id) return null;
    await markDuoDay(user);
    const [p] = await db.query('SELECT id, name, tz FROM users WHERE couple_id=$1 AND id<>$2', [user.couple_id, user.id]);
    if (!p) return null;
    const day = dayOfTz(user.tz);
    const [here] = await db.query('SELECT 1 FROM duo_days WHERE user_id=$1 AND day=$2', [p.id, dayOfTz(p.tz)]);
    const [done] = await db.query('SELECT 1 FROM boosters WHERE user_id=$1 AND key=$2', [user.id, `duo:${day}`]);
    return { partner: p.name, ready: !!here, opened: !!done, n: 4 };
  }
  app.post('/api/booster/duo', auth, async (req, res) => {
    const st = await duoState(req.user);
    if (!st) fail(409, 'Le booster à deux, c\'est pour les couples');
    if (st.opened) fail(409, 'Booster à deux déjà ouvert aujourd\'hui : à demain !');
    if (!st.ready) fail(409, `${st.partner} n'est pas encore passé·e aujourd'hui`);
    const key = `duo:${dayOfTz(req.user.tz)}`;
    const [ins] = await db.query(`INSERT INTO boosters(user_id, key, cards) VALUES($1,$2,'[]') ON CONFLICT DO NOTHING RETURNING key`, [req.user.id, key]);
    if (!ins) fail(409, 'Booster à deux déjà ouvert aujourd\'hui : à demain !');
    await db.query('DELETE FROM boosters WHERE user_id=$1 AND key=$2', [req.user.id, key]);
    res.json({ cards: await openPack(req.user, key, st.n, 'rare') });
  });
  /* ---------- the live feed of my people: the great pulls, the stamps, the sagas completed, the companions ---------- */
  async function addActivity(user, kind, text, { piece = null, icon = null } = {}) {
    try {
      await db.query('INSERT INTO activity(id, user_id, kind, text, piece, icon) VALUES($1,$2,$3,$4,$5,$6)', [crypto.randomUUID(), user.id, kind, text, piece, icon]);
      // live, without a phone notification: the feed and a small banner in the app of my people
      notifyUsers(await peopleOf(user), { kind: 'activity', by: user.id, text: `${user.name} ${text}`, icon });
    } catch (e) { logger.warn?.(`activité : ${e.message}`); }
  }
  app.get('/api/activity', auth, async (req, res) => {
    const ids = [req.user.id, ...(await peopleOf(req.user))].slice(0, 300);
    const rows = await db.query(`SELECT a.id, a.user_id, a.kind, a.text, a.piece, a.icon, a.at, u.name FROM activity a JOIN users u ON u.id=a.user_id
      WHERE a.user_id = ANY($1) AND a.at > now() - interval '14 days' ORDER BY a.at DESC LIMIT 40`, [ids]);
    res.json({ items: rows.map(r => ({ id: r.id, who: { id: r.user_id, name: r.name, me: r.user_id === req.user.id }, kind: r.kind, text: r.text, piece: r.piece, icon: r.icon, at: iso(r.at) })) });
  });

  /* ---------- companions ---------- */
  const petLimit = limiter({ windowMs: 60_000, max: 90 });
  async function spend(user, amount, key) {
    if (!amount) return null;
    await coinsOf(user);
    return db.tx(async q => {
      await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [user.id]);
      const [s2] = await q('SELECT COALESCE(SUM(amount),0) AS n FROM coin_log WHERE user_id=$1', [user.id]);
      if (Number(s2.n) < amount) fail(402, `Il te manque ${amount - Number(s2.n)} pièces`);
      await q('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3)', [user.id, key, -amount]);
      return Number(s2.n) - amount;
    });
  }
  const petView = (p, names = {}) => {
    const sp = speciesOf(p.species), now = petNow(p), mood = moodOf(now);
    const st = Math.min(p.stage, 4), next = STAGES[st + 1];
    return { id: p.id, species: p.species, name: p.name, stage: st, stageName: STAGES[st].name, xp: p.xp, warms: p.warms, hatch: HATCH_WARMS,
      next: st >= 1 && next ? { name: next.name, xp: next.xp, from: STAGES[st].xp } : null, ...now, mood, temper: temperOf(p), active: p.active, born: iso(p.born), owner: p.owner,
      ownerName: names[p.owner] || null, sitter: p.sitter, sitterName: names[p.sitter] || null, sitReq: p.sit_req, sitReqName: names[p.sit_req] || null, sitSince: iso(p.sit_since),
      cool: { play: p.last_play ? Math.max(0, Date.parse(p.last_play) + COOLDOWN.play - Date.now()) : 0, hug: p.last_hug ? Math.max(0, Date.parse(p.last_hug) + COOLDOWN.hug - Date.now()) : 0, feed: p.last_feed ? Math.max(0, Date.parse(p.last_feed) + COOLDOWN.feed - Date.now()) : 0 },
      likes: sp?.likes || [] };
  };
  async function namesFor(rows) {
    const ids = [...new Set(rows.flatMap(p => [p.owner, p.sitter, p.sit_req]).filter(Boolean))];
    return ids.length ? Object.fromEntries((await db.query('SELECT id, name FROM users WHERE id = ANY($1)', [ids])).map(r => [r.id, r.name])) : {};
  }
  app.get('/api/pets', auth, async (req, res) => {
    const mine = await db.query('SELECT * FROM pets WHERE owner=$1 ORDER BY active DESC, born', [req.user.id]);
    const sitting = await db.query('SELECT * FROM pets WHERE sitter=$1 ORDER BY sit_since', [req.user.id]);
    const asked = await db.query('SELECT * FROM pets WHERE sit_req=$1', [req.user.id]);
    const names = await namesFor([...mine, ...sitting, ...asked]);
    const food = Object.fromEntries((await db.query('SELECT food, n FROM pet_food WHERE user_id=$1 AND n>0', [req.user.id])).map(r => [r.food, r.n]));
    res.json({ mine: mine.map(p => petView(p, names)), sitting: sitting.map(p => petView(p, names)), asked: asked.map(p => petView(p, names)),
      species: SPECIES, foods: FOODS, food, stages: STAGES, coins: await coinsOf(req.user) });
  });
  app.post('/api/pets/adopt', auth, petLimit, async (req, res) => {
    const sp = speciesOf(String(req.body?.species || ''));
    if (!sp) fail(404, 'Compagnon introuvable');
    const name = String(req.body?.name || '').trim().slice(0, 18) || sp.name.split(' ')[0];
    const have = await db.query('SELECT species FROM pets WHERE owner=$1', [req.user.id]);
    if (have.some(p => p.species === sp.id)) fail(409, `Tu as déjà un ${sp.name}`);
    if (have.length >= 10) fail(409, '10 compagnons au maximum');
    const id = crypto.randomUUID();
    const coins = await spend(req.user, sp.price, `pet:${id}`);
    await db.query('UPDATE pets SET active=false WHERE owner=$1', [req.user.id]);
    await db.query('INSERT INTO pets(id, owner, species, name, active) VALUES($1,$2,$3,$4,true)', [id, req.user.id, sp.id, name]);
    addActivity(req.user, 'pet', `a adopté un œuf de ${sp.name}`, { icon: sp.icon });
    const [p] = await db.query('SELECT * FROM pets WHERE id=$1', [id]);
    res.status(201).json({ pet: petView(p), coins });
  });
  app.post('/api/food/buy', auth, petLimit, async (req, res) => {
    const f = foodOf(String(req.body?.food || ''));
    if (!f || !f.price) fail(404, 'Nourriture introuvable');
    const n = Math.max(1, Math.min(10, Math.floor(Number(req.body?.n) || 1)));
    const coins = await spend(req.user, f.price * n, `food:${f.id}:${crypto.randomUUID()}`);
    const [r] = await db.query('INSERT INTO pet_food(user_id, food, n) VALUES($1,$2,$3) ON CONFLICT (user_id, food) DO UPDATE SET n=pet_food.n+EXCLUDED.n RETURNING n', [req.user.id, f.id, n]);
    res.json({ food: f.id, n: r.n, coins });
  });
  // the pet: its owner, or the friend looking after it
  async function petFor(user, id) {
    const [p] = await db.query('SELECT * FROM pets WHERE id=$1', [String(id)]);
    if (!p) fail(404, 'Compagnon introuvable');
    if (p.owner !== user.id && p.sitter !== user.id) fail(403, 'Ce compagnon n\'est pas à toi');
    return p;
  }
  app.post('/api/pets/:id/act', auth, petLimit, async (req, res) => {
    const act = String(req.body?.act || '');
    if (!['warm', 'feed', 'play', 'hug', 'nap', 'wake'].includes(act)) fail(400, 'Action inconnue');
    const p = await petFor(req.user, req.params.id), sp = speciesOf(p.species);
    // entrusted to a friend: only the friend looks after it until it comes home
    if (p.sitter && p.sitter !== req.user.id) fail(403, `${p.name} est confié à un proche : fais-le rentrer pour t'en occuper`);
    const now = Date.now(), s = petNow(p, now);
    const out = { act };
    let { sat, joy, nrg } = s, gain = 0, napUntil = s.napUntil, warms = p.warms, stage = p.stage;
    const sets = {};
    if (stage === 0) {
      if (act !== 'warm') fail(409, 'C\'est encore un œuf : réchauffe-le pour qu\'il éclose');
      warms += 1;
      if (warms >= HATCH_WARMS) { stage = 1; out.hatched = true; sat = 70; joy = 85; nrg = 80; }
    } else if (act === 'warm') fail(409, 'Il est déjà né !');
    else if (act === 'nap') {
      if (s.asleep) fail(409, 'Il dort déjà');
      napUntil = new Date(now + 45 * 60e3).toISOString(); out.nap = napUntil;
    } else if (act === 'wake') {
      if (!s.asleep) fail(409, 'Il est déjà réveillé');
      napUntil = null; joy -= 6;
    } else {
      if (s.asleep && act !== 'hug') fail(409, `${p.name} dort : laisse-le se reposer, ou réveille-le`);
      const left = p[`last_${act}`] ? Date.parse(p[`last_${act}`]) + COOLDOWN[act] - now : 0;
      if (left > 0) fail(429, act === 'play' ? `${p.name} reprend son souffle : encore ${Math.ceil(left / 60e3)} min` : act === 'hug' ? 'Encore un petit instant…' : 'Il mâche encore !');
      if (act === 'feed') {
        const f = foodOf(String(req.body?.food || 'biscuit'));
        if (!f) fail(404, 'Nourriture introuvable');
        if (s.sat >= 96) fail(409, `${p.name} n'a plus faim`);
        if (f.price) {
          const [r] = await db.query('UPDATE pet_food SET n=n-1 WHERE user_id=$1 AND food=$2 AND n>0 RETURNING n', [req.user.id, f.id]);
          if (!r) fail(409, `Plus de ${f.name} : achète-en dans la boutique`);
          out.left = r.n;
        }
        const fav = sp.likes.includes(f.id), k = fav ? 1.5 : 1;
        sat += f.sat * k; joy += f.joy * k; nrg += f.nrg; gain = f.xp * k; out.fav = fav; out.food = f.id;
        sets.feeds = p.feeds + 1; sets.last_feed = new Date(now).toISOString();
      } else if (act === 'play') {
        if (s.nrg < PLAY_COST + 4) fail(409, `${p.name} est trop fatigué pour jouer : une sieste ?`);
        joy += 28; nrg -= PLAY_COST; sat -= 6; gain = 14;
        sets.plays = p.plays + 1; sets.last_play = new Date(now).toISOString();
      } else if (act === 'hug') {
        joy += s.asleep ? 4 : 12; gain = s.asleep ? 2 : 6;
        sets.hugs = p.hugs + 1; sets.last_hug = new Date(now).toISOString();
      }
    }
    // growth: depends on how well it is looked after, capped each day
    const day = dayOfTz(req.user.tz);
    let xpToday = p.xp_day === day ? p.xp_today : 0, xp = p.xp;
    if (gain) {
      const g = Math.min(Math.round(gain * careFactor({ sat, joy, nrg })), Math.max(0, XP_DAY - xpToday));
      xp += g; xpToday += g; out.xp = g; if (!g) out.capped = true;
    }
    const want = stageFor(xp);
    // it grows only when it is well looked after at that moment (the next care will do it otherwise)
    if (stage >= 1 && want > stage && careFactor({ sat, joy, nrg }) === 1) { stage = want; out.evolved = STAGES[stage].name; }
    const c = x => Math.max(0, Math.min(100, x));
    // the friend who looks after it earns a few coins for each care
    if (p.sitter === req.user.id && ['feed', 'play', 'hug'].includes(act)) {
      const sd = p.sit_day === day ? p.sit_coins : 0;
      if (sd < SITTER_COINS_DAY) {
        await db.query('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3)', [req.user.id, `sit:${p.id}:${crypto.randomUUID()}`, SITTER_COINS]);
        sets.sit_day = day; sets.sit_coins = sd + SITTER_COINS; out.coins = SITTER_COINS;
      }
    }
    const cols = { sat: c(sat), joy: c(joy), nrg: c(nrg), at: new Date(now).toISOString(), nap_until: napUntil, warms, stage, xp, xp_day: day, xp_today: xpToday, ...sets };
    const keys = Object.keys(cols);
    await db.query(`UPDATE pets SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(', ')} WHERE id=$1`, [p.id, ...keys.map(k => cols[k])]);
    const [np] = await db.query('SELECT * FROM pets WHERE id=$1', [p.id]);
    const [ow] = await db.query('SELECT id, name, couple_id FROM users WHERE id=$1', [p.owner]);
    if (out.hatched) addActivity(ow, 'pet', `a vu éclore ${p.name}, ${sp.name}`, { icon: sp.icon });
    if (out.evolved) addActivity(ow, 'pet', `: ${p.name} est devenu ${out.evolved} !`, { icon: sp.icon });
    // the owner knows how the friend looks after their pet
    if (p.sitter === req.user.id && (out.evolved || out.hatched)) notifyUsers([p.owner], { kind: 'pet', by: req.user.id }, { title: `${sp.icon} ${p.name} grandit chez ${req.user.name}`, body: out.evolved ? `Il est devenu ${out.evolved} !` : 'Il est né !' });
    else if (p.sitter === req.user.id) notifyUsers([p.owner], { kind: 'pet', by: req.user.id });
    else if (p.sitter) notifyUsers([p.sitter], { kind: 'pet', by: req.user.id });
    res.json({ pet: petView(np, await namesFor([np])), ...out });
  });
  app.post('/api/pets/:id/active', auth, async (req, res) => {
    const p = await petFor(req.user, req.params.id);
    if (p.owner !== req.user.id) fail(403, 'Ce compagnon n\'est pas à toi');
    await db.query('UPDATE pets SET active=(id=$2) WHERE owner=$1', [req.user.id, p.id]);
    res.json({ ok: true });
  });
  app.post('/api/pets/:id/rename', auth, async (req, res) => {
    const p = await petFor(req.user, req.params.id);
    if (p.owner !== req.user.id) fail(403, 'Ce compagnon n\'est pas à toi');
    const name = String(req.body?.name || '').trim().slice(0, 18);
    if (!name) fail(400, 'Donne-lui un nom');
    await db.query('UPDATE pets SET name=$2 WHERE id=$1', [p.id, name]);
    res.json({ name });
  });
  // leaving my pet with someone close who accepts; they look after it until it comes back
  app.post('/api/pets/:id/entrust', auth, async (req, res) => {
    const p = await petFor(req.user, req.params.id);
    if (p.owner !== req.user.id) fail(403, 'Ce compagnon n\'est pas à toi');
    if (p.sitter) fail(409, `${p.name} est déjà gardé`);
    const to = String(req.body?.to || '');
    if (!(await peopleOf(req.user)).includes(to)) fail(403, 'Tu ne peux le confier qu\'à tes proches');
    await db.query('UPDATE pets SET sit_req=$2 WHERE id=$1', [p.id, to]);
    const sp = speciesOf(p.species);
    notifyUsers([to], { kind: 'pet', by: req.user.id }, { title: `${sp.icon} ${req.user.name} te confie ${p.name}`, body: 'Acceptes-tu de t\'en occuper pendant son absence ?' });
    res.json({ ok: true });
  });
  app.post('/api/pets/:id/sit/:act', auth, async (req, res) => {
    const [p] = await db.query('SELECT * FROM pets WHERE id=$1 AND sit_req=$2', [String(req.params.id), req.user.id]);
    if (!p) fail(404, 'Demande introuvable');
    const sp = speciesOf(p.species);
    if (req.params.act === 'accept') {
      await db.query('UPDATE pets SET sitter=$2, sit_req=NULL, sit_since=now() WHERE id=$1', [p.id, req.user.id]);
      notifyUsers([p.owner], { kind: 'pet', by: req.user.id }, { title: `${sp.icon} ${req.user.name} garde ${p.name}`, body: 'Il est entre de bonnes mains' });
      addActivity(req.user, 'pet', `garde ${p.name}, le ${sp.name} d'un proche`, { icon: sp.icon });
    } else {
      await db.query('UPDATE pets SET sit_req=NULL WHERE id=$1', [p.id]);
      notifyUsers([p.owner], { kind: 'pet', by: req.user.id }, { title: `${req.user.name} ne peut pas garder ${p.name}`, body: 'Confie-le à quelqu\'un d\'autre' });
    }
    res.json({ ok: true });
  });
  app.post('/api/pets/:id/return', auth, async (req, res) => {
    const p = await petFor(req.user, req.params.id);
    if (!p.sitter && !p.sit_req) fail(409, 'Il est déjà à la maison');
    await db.query('UPDATE pets SET sitter=NULL, sit_req=NULL, sit_since=NULL WHERE id=$1', [p.id]);
    const other = req.user.id === p.owner ? p.sitter : p.owner;
    if (other) notifyUsers([other], { kind: 'pet', by: req.user.id }, { title: `${speciesOf(p.species).icon} ${p.name} est rentré à la maison`, body: req.user.id === p.owner ? 'Merci de l\'avoir gardé !' : `${req.user.name} te le ramène` });
    res.json({ ok: true });
  });

  /* ---------- « Voyages »: go to a real place, get its card (the phone's position must be within its radius) ---------- */
  const travelLimit = limiter({ windowMs: 60_000, max: 30 });
  const posOf = q => { const lat = Number(q.lat), lng = Number(q.lng); return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null; };
  app.get('/api/travel', auth, travelLimit, async (req, res) => {
    const pos = posOf(req.query);
    const mine = new Map((await db.query('SELECT place, at FROM travel_cards WHERE user_id=$1', [req.user.id])).map(r => [r.place, r.at]));
    const places = PLACES.map(p => {
      const d = pos ? Math.round(placeDist(pos, p)) : null;
      return { id: p.id, name: p.name, city: p.city, country: p.country, r: p.r, icon: p.icon, text: p.text, have: mine.has(p.id), ...(mine.has(p.id) ? { at: iso(mine.get(p.id)) } : {}), ...(d != null ? { dist: d, here: d <= p.radius } : {}) };
    });
    res.json({ places, found: mine.size, total: PLACES.length, coins: TRAVEL_COINS });
  });
  app.post('/api/travel/claim', auth, travelLimit, async (req, res) => {
    const p = placeOf(String(req.body?.id || ''));
    if (!p) fail(404, 'Lieu inconnu');
    const pos = posOf(req.body || {});
    if (!pos) fail(400, 'Position introuvable : active la localisation');
    const d = placeDist(pos, p);
    if (d > p.radius) fail(409, `Tu es à ${d >= 10000 ? `${Math.round(d / 1000)} km` : d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d)} m`} : approche-toi de ${p.name}`);
    const [ins] = await db.query('INSERT INTO travel_cards(user_id, place) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING at', [req.user.id, p.id]);
    if (!ins) fail(409, 'Ce tampon est déjà dans ton carnet de voyage');
    const coins = TRAVEL_COINS[p.r] || 20;
    await db.query('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [req.user.id, `travel:${p.id}`, coins]);
    const [{ n }] = await db.query('SELECT count(*)::int AS n FROM travel_cards WHERE place=$1', [p.id]);
    addActivity(req.user, 'travel', `a tamponné ${p.name} (${p.city})`, { piece: p.id, icon: p.icon });
    // who is with me (my partner) is told: a place visited together is a memory
    if (req.user.couple_id) notifyUsers((await db.query('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [req.user.couple_id, req.user.id])).map(r => r.id), { kind: 'collect', by: req.user.id }, { title: `${p.icon} ${req.user.name} a tamponné ${p.name}`, body: `${p.city}, ${p.country} · une carte Voyages de plus` });
    res.json({ card: { id: p.id, name: p.name, r: p.r, e: p.icon, series: 'voyages', isNew: true, no: n, city: p.city, country: p.country, text: p.text }, coins });
  });
  /* ---------- completing a saga: its title, coins and a prismatic copy of its last chapter ---------- */
  app.post('/api/saga/claim', auth, async (req, res) => {
    const sr = SERIES.find(x => x.futur && x.id === String(req.body?.id || ''));
    if (!sr) fail(404, 'Saga introuvable');
    const found = new Set((await db.query('SELECT piece FROM collection_found WHERE user_id=$1 AND piece LIKE $2', [req.user.id, `f-${sr.id}-%`])).map(r => r.piece));
    const left = sr.items.filter(p => !found.has(p.id)).length;
    if (left) fail(409, `Encore ${left} carte${left > 1 ? 's' : ''} pour terminer la saga`);
    const [ins] = await db.query('INSERT INTO saga_rewards(user_id, saga) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [req.user.id, sr.id]);
    if (!ins) fail(409, 'Récompense déjà récupérée');
    await db.query('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [req.user.id, `saga:${sr.id}`, SAGA_REWARD_COINS]);
    const last = sr.items[sr.items.length - 1];
    await giveCard(req.user.id, last.id, false, undefined, true);
    const title = TITLES.find(t => t.saga === sr.id);
    addActivity(req.user, 'saga', `a complété ${sr.name} !`, { piece: last.id, icon: sr.icon });
    res.json({ coins: SAGA_REWARD_COINS, title: title?.name || null, card: { id: last.id, name: last.name, e: last.e, r: last.r, series: sr.id, prism: true, isNew: false } });
  });
  // a booster bought with coins
  app.post('/api/booster/buy', auth, async (req, res) => {
    const pk = boosterPack(String(req.body?.id || ''));
    if (!pk) fail(404, 'Booster introuvable');
    await coinsOf(req.user);
    const key = `pack:${pk.id}:${crypto.randomUUID()}`;
    const left = await db.tx(async q => {
      await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
      const [s] = await q('SELECT COALESCE(SUM(amount),0) AS n FROM coin_log WHERE user_id=$1', [req.user.id]);
      if (Number(s.n) < pk.price) fail(402, `Il te manque ${pk.price - Number(s.n)} pièces`);
      await q('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3)', [req.user.id, `buy:${key}`, -pk.price]);
      return Number(s.n) - pk.price;
    });
    const cards = await openPack(req.user, key, pk.n, pk.min, pk.pool, pk.shiny || 1);
    res.json({ cards, coins: left, pack: pk.id });
  });
  // the golden hour starts: tell everyone seen in the last two weeks, once
  async function tellGolden() {
    const g = goldenAt(evNow());
    if (!g.live) return;
    const [ins] = await db.query('INSERT INTO golden_told(slot) VALUES($1) ON CONFLICT DO NOTHING RETURNING 1', [`w${g.week}`]);
    if (!ins) return;
    const ids = (await db.query(`SELECT id FROM users WHERE seen_at > now() - interval '14 days' LIMIT 5000`)).map(r => r.id);
    if (ids.length) notifyUsers(ids, { kind: 'golden' }, { title: '✨ L\'heure dorée commence', body: 'Pendant une heure, 2 fois plus de légendaires dans tous les boosters' });
    logger.log?.(`heure dorée : ${ids.length} personnes prévenues`);
  }
  /* ---------- 48-hour events: 8 cards that can only be found while the event lasts (never again afterwards) ---------- */
  const evNow = () => Number(process.env.EVENT_NOW_OFFSET_MS || 0) + Date.now();
  async function eventView(user, ev) {
    const mine = new Set((await db.query('SELECT piece FROM event_cards WHERE user_id=$1 AND piece LIKE $2', [user.id, `e-${ev.id}-%`])).map(r => r.piece));
    const nos = new Map((await db.query(`SELECT piece, no, owners FROM (SELECT piece, user_id, ROW_NUMBER() OVER (PARTITION BY piece ORDER BY at, user_id)::int AS no, COUNT(*) OVER (PARTITION BY piece)::int AS owners
      FROM event_cards WHERE piece LIKE $2) x WHERE user_id=$1`, [user.id, `e-${ev.id}-%`])).map(r => [r.piece, r]));
    return { id: ev.id, name: ev.name, icon: ev.icon, color: ev.color, synopsis: ev.synopsis, start: ev.start, end: ev.end,
      cards: ev.cards.map(c => ({ id: c.id, n: c.n, name: c.name, r: c.r, text: c.text, have: mine.has(c.id), ...(nos.get(c.id) ? { no: nos.get(c.id).no, owners: nos.get(c.id).owners } : {}) })), found: mine.size };
  }
  app.get('/api/event', auth, async (req, res) => {
    const now = evNow(), live = liveEvent(now), next = nextEvent(now);
    const day = dayOfTz(req.user.tz);
    const free = live ? !(await db.query('SELECT 1 FROM event_packs WHERE user_id=$1 AND event=$2 AND day=$3', [req.user.id, live.id, day])).length : false;
    // the events gone by: only what was found (the rest can never be found again)
    const past = [];
    for (const ev of EVENTS.filter(e => Date.parse(e.end) <= now)) { const v = await eventView(req.user, ev); if (v.found) past.push({ ...v, cards: v.cards.filter(c => c.have) }); }
    // the next saga: one more chapter shown each week before it comes out (the others stay a secret, even here)
    const teaser = Date.parse(TEASER.release) > now ? { id: TEASER.id, name: TEASER.name, icon: TEASER.icon, color: TEASER.color, release: TEASER.release, synopsis: TEASER.synopsis,
      cards: TEASER.cards.map(c => (Date.parse(c.reveal) <= now ? { id: c.id, name: c.name, r: c.r, text: c.text, shown: true } : { reveal: c.reveal, shown: false })) } : null;
    res.json({ live: live ? { ...(await eventView(req.user, live)), free, price: EVENT_PACK_PRICE } : null, next: next ? { id: next.id, name: next.name, icon: next.icon, color: next.color, synopsis: next.synopsis, start: next.start } : null, past, teaser, now: new Date(now).toISOString() });
  });
  app.post('/api/event/open', auth, async (req, res) => {
    const live = liveEvent(evNow());
    if (!live) fail(409, 'Aucun événement en cours : reviens au prochain !');
    const day = dayOfTz(req.user.tz);
    const [freeOk] = await db.query('INSERT INTO event_packs(user_id, event, day) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1', [req.user.id, live.id, day]);
    let coins = null;
    if (!freeOk) {
      if (!req.body?.pay) fail(409, 'Booster gratuit déjà ouvert aujourd\'hui : un autre coûte des pièces');
      await coinsOf(req.user);
      coins = await db.tx(async q => {
        await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
        const [s2] = await q('SELECT COALESCE(SUM(amount),0) AS n FROM coin_log WHERE user_id=$1', [req.user.id]);
        if (Number(s2.n) < EVENT_PACK_PRICE) fail(402, `Il te manque ${EVENT_PACK_PRICE - Number(s2.n)} pièces`);
        await q('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3)', [req.user.id, `buy:event:${live.id}:${crypto.randomUUID()}`, -EVENT_PACK_PRICE]);
        return Number(s2.n) - EVENT_PACK_PRICE;
      });
    }
    const roll = () => { let x = crypto.randomInt(100); for (const [r, w] of EVENT_ODDS) { if (x < w) return r; x -= w; } return 'rare'; };
    const cards = [];
    let back = 0;
    for (let i = 0; i < 3; i++) {
      const r = roll(), pool = live.cards.filter(c => c.r === r);
      const c = pool[crypto.randomInt(pool.length)];
      const [n] = await db.query('INSERT INTO event_cards(user_id, piece) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [req.user.id, c.id]);
      if (!n) back += 10;
      cards.push({ id: c.id, name: c.name, r: c.r, e: live.icon, series: 'event', event: live.id, isNew: !!n });
    }
    // a double turns into coins: nothing is lost
    if (back) { await db.query('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3)', [req.user.id, `event-double:${crypto.randomUUID()}`, back]); }
    res.json({ cards, back, ...(coins != null ? { coins: coins + back } : {}), event: live.id });
  });
  app.post('/api/booster/open', auth, async (req, res) => {
    const day = dayOfTz(req.user.tz);
    let key = `day:${day}`;
    const [ins] = await db.query(`INSERT INTO boosters(user_id, key, cards) VALUES($1,$2,'[]') ON CONFLICT DO NOTHING RETURNING key`, [req.user.id, key]);
    if (!ins) {
      const [x] = await db.query('UPDATE users SET boosters_extra=boosters_extra-1 WHERE id=$1 AND boosters_extra>0 RETURNING boosters_extra', [req.user.id]);
      if (!x) fail(409, 'Booster du jour déjà ouvert : reviens demain !');
      key = `extra:${Date.now()}:${crypto.randomInt(1e6)}`;
    } else await db.query('DELETE FROM boosters WHERE user_id=$1 AND key=$2', [req.user.id, key]);
    const cards = await openPack(req.user, key);
    res.json({ cards });
  });

  // the 7-day reward
  async function loginState(user) {
    const [u] = await db.query(`SELECT to_char(login_day, 'YYYY-MM-DD') AS d, login_streak, login_best FROM users WHERE id=$1`, [user.id]);
    const today = dayOfTz(user.tz);
    const claimed = u.d === today;
    const cont = u.d === prevDay(today);
    const day = claimed ? ((u.login_streak - 1) % 7) + 1 : cont ? (u.login_streak % 7) + 1 : 1;
    return { day, claimed, streak: claimed || cont ? u.login_streak : 0, best: u.login_best, today };
  }
  app.get('/api/daily', auth, async (req, res) => {
    const st = await loginState(req.user);
    res.json({ ...st, track: LOGIN_TRACK });
  });
  app.post('/api/daily/claim', auth, async (req, res) => {
    const st = await loginState(req.user);
    if (st.claimed) fail(409, 'Déjà récupérée aujourd\'hui : reviens demain !');
    const [ok] = await db.query(`UPDATE users SET login_day=$2::date, login_streak=$3, login_best=GREATEST(login_best,$3) WHERE id=$1 AND (login_day IS NULL OR login_day <> $2::date) RETURNING id`, [req.user.id, st.today, st.streak + 1]);
    if (!ok) fail(409, 'Déjà récupérée aujourd\'hui : reviens demain !');
    const r = LOGIN_TRACK[st.day - 1], won = { day: st.day };
    if (r.coins) { await db.query('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [req.user.id, `login:${st.today}`, r.coins]); won.coins = r.coins; }
    if (r.sticker) {
      const owned = await ownedOf(req.user.id);
      const left = STICKERS.filter(x => x.rare && !owned.has(`sticker-${x.id}`));
      if (left.length) { const x = left[crypto.randomInt(left.length)]; await addOwned(req.user.id, [`sticker-${x.id}`]); won.sticker = { id: x.id, e: x.e, t: x.t }; }
      else { await db.query('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,50) ON CONFLICT DO NOTHING', [req.user.id, `login:${st.today}`]); won.coins = 50; }
    }
    if (r.booster) { await db.query('UPDATE users SET boosters_extra=boosters_extra+1 WHERE id=$1', [req.user.id]); won.booster = 1; }
    if (r.card) won.cards = await openPack(req.user, `chest:${st.today}`, 1, r.card);
    res.json({ won, ...(await loginState(req.user)) });
  });

  // limited cards: claimed once during their 48 hours
  app.post('/api/collection/claim', auth, async (req, res) => {
    const ev = EPHEMERAL.find(x => x.id === String(req.body?.id || ''));
    if (!ev) fail(404, 'Carte introuvable');
    if (!eventActive(ev, localNow(req.user.tz))) fail(409, 'Cette carte éphémère n\'est pas disponible en ce moment');
    const [r] = await db.query('INSERT INTO collection_found(user_id, piece, seen) VALUES($1,$2,true) ON CONFLICT DO NOTHING RETURNING at', [req.user.id, ev.id]);
    if (!r) fail(409, 'Tu l\'as déjà dans ton classeur');
    colCache.delete(req.user.id);
    res.json({ ok: true, card: { id: ev.id, name: ev.name, e: ev.e, r: ev.r, edition: new Date(r.at).getFullYear() } });
  });

  // card trades between friends: a double of mine against a double of theirs
  const dupsOf = async uid => (await db.query('SELECT piece, extra FROM card_inv WHERE user_id=$1 AND extra>0', [uid])).map(r => ({ id: r.piece, n: r.extra }));
  const cardInfo = id => { const p = ALL_PIECES.find(x => x.id === id); return p ? { id, name: p.secret ? p.name : p.name, e: p.e, r: p.r } : null; };
  app.get('/api/trades', auth, async (req, res) => {
    const rows = await db.query(`SELECT t.*, a.name AS from_name, b.name AS to_name FROM card_trades t JOIN users a ON a.id=t.from_user JOIN users b ON b.id=t.to_user
      WHERE (t.from_user=$1 OR t.to_user=$1) AND (t.status='pending' OR t.done_at > now() - interval '7 days') ORDER BY t.at DESC LIMIT 40`, [req.user.id]);
    res.json({ trades: rows.map(t => ({ id: t.id, from: { id: t.from_user, name: t.from_name }, to: { id: t.to_user, name: t.to_name }, give: cardInfo(t.give), want: cardInfo(t.want), status: t.status, at: iso(t.at) })), mine: (await dupsOf(req.user.id)).map(d => ({ ...cardInfo(d.id), n: d.n })) });
  });
  app.get('/api/trades/with/:id', auth, async (req, res) => {
    const o = String(req.params.id);
    if (!(await peopleOf(req.user)).includes(o)) fail(403, 'Tu ne peux échanger qu\'avec tes proches');
    const haveMine = new Set((await db.query('SELECT piece FROM collection_found WHERE user_id=$1', [req.user.id])).map(r => r.piece));
    res.json({ mine: (await dupsOf(req.user.id)).map(d => ({ ...cardInfo(d.id), n: d.n })), theirs: (await dupsOf(o)).map(d => ({ ...cardInfo(d.id), n: d.n, missing: !haveMine.has(d.id) })) });
  });
  // a card I lack: which of my people have it as a double (to propose a trade straight from the card)
  app.get('/api/trades/who/:piece', auth, async (req, res) => {
    const piece = String(req.params.piece);
    if (!cardInfo(piece)) fail(404, 'Carte introuvable');
    const ids = await peopleOf(req.user);
    const rows = ids.length ? await db.query('SELECT u.id, u.name, i.extra FROM card_inv i JOIN users u ON u.id=i.user_id WHERE i.piece=$1 AND i.extra>0 AND i.user_id = ANY($2) ORDER BY i.extra DESC LIMIT 20', [piece, ids]) : [];
    res.json({ who: rows.map(r => ({ id: r.id, name: r.name, n: r.extra })), mine: (await dupsOf(req.user.id)).map(d => ({ ...cardInfo(d.id), n: d.n })) });
  });
  app.post('/api/trades', auth, async (req, res) => {
    const to = String(req.body?.to || ''), give = String(req.body?.give || ''), want = String(req.body?.want || '');
    if (!(await peopleOf(req.user)).includes(to)) fail(403, 'Tu ne peux échanger qu\'avec tes proches');
    if (!cardInfo(give) || !cardInfo(want) || give === want) fail(400, 'Choisis deux cartes différentes');
    const [a] = await db.query('SELECT extra FROM card_inv WHERE user_id=$1 AND piece=$2', [req.user.id, give]);
    if (!a || a.extra < 1) fail(409, 'Tu ne peux proposer qu\'un doublon');
    const [b] = await db.query('SELECT extra FROM card_inv WHERE user_id=$1 AND piece=$2', [to, want]);
    if (!b || b.extra < 1) fail(409, 'Cette personne n\'a plus ce doublon');
    const [{ n }] = await db.query(`SELECT count(*)::int AS n FROM card_trades WHERE from_user=$1 AND status='pending'`, [req.user.id]);
    if (n >= 10) fail(409, '10 propositions en attente au maximum');
    const id = crypto.randomUUID();
    await db.query('INSERT INTO card_trades(id, from_user, to_user, give, want) VALUES($1,$2,$3,$4,$5)', [id, req.user.id, to, give, want]);
    const g = cardInfo(give), w = cardInfo(want);
    notifyUsers([to], { kind: 'trade', by: req.user.id }, { title: `🔁 ${req.user.name} te propose un échange`, body: `${g.e} ${g.name} contre ton ${w.e} ${w.name}` });
    res.status(201).json({ id });
  });
  app.post('/api/trades/:id/:act', auth, async (req, res) => {
    const act = req.params.act;
    if (!['accept', 'decline', 'cancel'].includes(act)) fail(404, 'Action inconnue');
    const [t] = await db.query(`SELECT * FROM card_trades WHERE id=$1 AND status='pending'`, [String(req.params.id)]);
    if (!t) fail(404, 'Échange introuvable ou déjà terminé');
    if (act === 'cancel' ? t.from_user !== req.user.id : t.to_user !== req.user.id) fail(403, 'Ce n\'est pas à toi de décider');
    if (act !== 'accept') {
      await db.query(`UPDATE card_trades SET status=$2, done_at=now() WHERE id=$1`, [t.id, act === 'cancel' ? 'cancelled' : 'declined']);
      if (act === 'decline') notifyUsers([t.from_user], { kind: 'trade', by: req.user.id });
      return res.json({ ok: true });
    }
    await db.tx(async q => {
      const [a] = await q('SELECT extra FROM card_inv WHERE user_id=$1 AND piece=$2 FOR UPDATE', [t.from_user, t.give]);
      const [b] = await q('SELECT extra FROM card_inv WHERE user_id=$1 AND piece=$2 FOR UPDATE', [t.to_user, t.want]);
      if (!a || a.extra < 1 || !b || b.extra < 1) fail(409, 'Un des doublons n\'est plus disponible');
      await q('UPDATE card_inv SET extra=extra-1, shiny=LEAST(shiny, extra) WHERE user_id=$1 AND piece=$2', [t.from_user, t.give]);
      await q('UPDATE card_inv SET extra=extra-1, shiny=LEAST(shiny, extra) WHERE user_id=$1 AND piece=$2', [t.to_user, t.want]);
      await giveCard(t.to_user, t.give, false, q);
      await giveCard(t.from_user, t.want, false, q);
      const [done] = await q(`UPDATE card_trades SET status='done', done_at=now() WHERE id=$1 AND status='pending' RETURNING id`, [t.id]);
      if (!done) fail(409, 'Échange déjà terminé');
    });
    colCache.delete(t.from_user); colCache.delete(t.to_user);
    const g = cardInfo(t.give), w = cardInfo(t.want);
    notifyUsers([t.from_user], { kind: 'trade', by: req.user.id }, { title: `🔁 Échange accepté par ${req.user.name}`, body: `Tu reçois ${w.e} ${w.name}` });
    res.json({ ok: true });
  });

  // titles under one's name
  async function titlesOf(user) {
    const st = await collectionStats(user);
    const found = new Set((await db.query('SELECT piece FROM collection_found WHERE user_id=$1', [user.id])).map(r => r.piece));
    const [{ shiny, prism }] = await db.query('SELECT COALESCE(sum(shiny),0)::int AS shiny, COALESCE(sum(prism),0)::int AS prism FROM card_inv WHERE user_id=$1', [user.id]);
    const sagaDone = new Set((await db.query('SELECT saga FROM saga_rewards WHERE user_id=$1', [user.id])).map(r => r.saga));
    const [{ trades }] = await db.query(`SELECT count(*)::int AS trades FROM card_trades WHERE (from_user=$1 OR to_user=$1) AND status='done'`, [user.id]);
    const [u] = await db.query('SELECT login_best, title, owned FROM users WHERE id=$1', [user.id]);
    const owned = new Set(JSON.parse(u.owned || '[]'));
    const base = BASE_PIECES.filter(p => found.has(p.id)).length, eph = EPHEMERAL.filter(p => found.has(p.id)).length;
    const fx = [...found].filter(id => id.startsWith('f-')).length;
    const fxFull = SERIES.some(sr => sr.futur && sr.items.every(p => found.has(p.id)));
    const ok = { recrue: true, aventurier: st.done >= 25, collectionneur: base >= 24, maitre: base >= BASE_PIECES.length, futuriste: fx >= 100, archiviste: fxFull, chanceux: shiny > 0, negociant: trades >= 3,
      fidele: u.login_best >= 7, chasseur: eph >= 3, nocturne: found.has('hibou'), levetot: found.has('coq'), ami: st.streak >= 30, romantique: st.dates >= 10,
      agent: owned.has('title-agent'), legende: owned.has('title-legend'), prisme: prism > 0 };
    for (const t of TITLES) if (t.saga) ok[t.id] = sagaDone.has(t.saga);
    return { titles: TITLES.map(t => ({ ...t, earned: !!ok[t.id] })), current: u.title && ok[u.title] ? u.title : null };
  }
  app.get('/api/titles', auth, async (req, res) => res.json(await titlesOf(req.user)));
  app.put('/api/title', auth, async (req, res) => {
    const id = req.body?.id ? String(req.body.id) : null;
    if (id) { const t = (await titlesOf(req.user)).titles.find(x => x.id === id); if (!t) fail(404, 'Titre inconnu'); if (!t.earned) fail(403, 'Titre pas encore gagné'); }
    await db.query('UPDATE users SET title=$2 WHERE id=$1', [req.user.id, id]);
    notifyUsers(await peopleOf(req.user), { kind: 'status', by: req.user.id });
    res.json({ current: id });
  });

  /* ---------- v16: my trail on the map, my avatar ---------- */
  app.put('/api/trail', auth, async (req, res) => {
    const id = req.body?.id ? String(req.body.id) : null;
    if (id) { if (!trailOf(id)) fail(404, 'Traînée inconnue'); if (!(await ownedOf(req.user.id)).has(`trail-${id}`)) fail(403, 'Traînée à débloquer dans la boutique'); }
    await db.query('UPDATE users SET trail=$2 WHERE id=$1', [req.user.id, id]);
    notifyUsers(await peopleOf(req.user), { kind: 'status', by: req.user.id });
    res.json({ trail: id });
  });
  app.put('/api/avatar', auth, async (req, res) => {
    const look = cleanLook(req.body?.look, await ownedOf(req.user.id));
    await db.query('UPDATE users SET avatar_look=$2 WHERE id=$1', [req.user.id, JSON.stringify(look)]);
    notifyUsers(await peopleOf(req.user), { kind: 'status', by: req.user.id });
    res.json({ look });
  });

  /* ---------- the season pass: one per season (3 months), 10 tiers, the cosmetics won stay forever ---------- */
  const SEASON_TIERS = [0, 400, 1100, 2000, 3200, 4600, 6300, 8300, 10600, 13200];
  const REWARDS = {
    2: { id: 'frame-neon', kind: 'frame', name: 'Cadre néon rose' },
    3: { id: 'fx-hearts', kind: 'effect', name: 'Victoire : pluie de cœurs' },
    4: { id: 'title-agent', kind: 'title', name: 'Titre : Agent spécial' },
    5: { id: 'frame-gold', kind: 'frame', name: 'Cadre or 24 carats' },
    6: { id: 'fx-fireworks', kind: 'effect', name: 'Victoire : feu d\'artifice' },
    7: { id: 'sound-synth', kind: 'sound', name: 'Son de victoire synthwave' },
    8: { id: 'frame-rainbow', kind: 'frame', name: 'Cadre arc-en-ciel animé' },
    9: { id: 'title-legend', kind: 'title', name: 'Titre : Étoile de la ville' },
    10: { id: 'frame-diamond', kind: 'frame', name: 'Cadre diamant' },
  };
  const ALL_REWARDS = Object.values(REWARDS);
  const SEASON_KEYS = ['hiver', 'printemps', 'ete', 'automne'], SEASON_NAMES = ['Saison d\'hiver', 'Saison du printemps', 'Saison d\'été', 'Saison d\'automne'];
  const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  async function seasonOf(user) {
    // seasons of 3 months: winter (Dec–Feb), spring (Mar–May), summer (Jun–Aug), autumn (Sep–Nov)
    const now = localNow(user.tz), mo = now.getMonth(), q = Math.floor(((mo + 1) % 12) / 3);
    const y = mo === 11 ? now.getFullYear() : q === 0 ? now.getFullYear() - 1 : now.getFullYear(); // the year the season began
    const m0 = q === 0 ? 11 : q * 3 - 1;
    const start = new Date(Date.UTC(y, m0, 1) - 14 * 3600_000).toISOString(); // a little margin for time zones
    const end = new Date(Date.UTC(y, m0 + 3, 1)).toISOString();
    const [x] = await db.query(`SELECT
        (SELECT COUNT(*) FROM missions WHERE to_user=$1 AND status='validated' AND validated_at >= $2) AS did,
        (SELECT COALESCE(SUM(GREATEST(json_array_length(steps::json) - 1, 0)),0) FROM missions WHERE to_user=$1 AND status='validated' AND steps IS NOT NULL AND validated_at >= $2) AS steps,
        (SELECT COUNT(*) FROM missions WHERE to_user=$1 AND status='validated' AND bet AND validated_at >= $2) AS bets,
        (SELECT COUNT(*) FROM missions WHERE from_user=$1 AND status='validated' AND validated_at >= $2) AS gave,
        (SELECT COUNT(*) FROM geo_notes WHERE to_user=$1 AND opened_at >= $2) AS found,
        (SELECT COUNT(*) FROM geo_notes WHERE from_user=$1 AND opened_at >= $2) AS hid,
        (SELECT COUNT(*) FROM (SELECT 1 FROM thinks WHERE from_user=$1 AND at >= $2 GROUP BY to_user, date_trunc('day', at)) t) AS thought`, [user.id, start]);
    const parts = { missions: Number(x.did) * 100, quests: Number(x.steps) * 25, bets: Number(x.bets) * 50, given: Number(x.gave) * 40, notes: Number(x.found) * 60 + Number(x.hid) * 30, hearts: Number(x.thought) * 10 };
    const xp = Object.values(parts).reduce((a, b) => a + b, 0);
    const tier = SEASON_TIERS.filter(t => xp >= t).length;
    // what this season unlocked is kept forever
    const [u] = await db.query('SELECT owned, look FROM users WHERE id=$1', [user.id]);
    const owned = new Set(JSON.parse(u.owned || '[]'));
    let changed = false;
    for (let t = 2; t <= tier; t++) if (REWARDS[t] && !owned.has(REWARDS[t].id)) { owned.add(REWARDS[t].id); changed = true; }
    if (changed) await db.query('UPDATE users SET owned=$2 WHERE id=$1', [user.id, JSON.stringify([...owned])]);
    return { id: `${y}-${SEASON_KEYS[q]}`, name: SEASON_NAMES[q], months: `${MONTHS[m0 % 12]} – ${MONTHS[(m0 + 2) % 12]}`, endsAt: end, xp, tier, parts,
      next: tier < SEASON_TIERS.length ? SEASON_TIERS[tier] : null, prev: SEASON_TIERS[tier - 1],
      tiers: SEASON_TIERS.map((t, i) => ({ n: i + 1, xp: t, reward: REWARDS[i + 1] || null })),
      owned: [...owned], look: JSON.parse(u.look || '{}'), rewards: ALL_REWARDS };
  }
  app.get('/api/season', auth, async (req, res) => res.json(await seasonOf(req.user)));
  app.put('/api/look', auth, async (req, res) => {
    const [u] = await db.query('SELECT owned FROM users WHERE id=$1', [req.user.id]);
    const owned = new Set(JSON.parse(u.owned || '[]'));
    const look = {};
    for (const k of ['frame', 'effect', 'title', 'sound']) {
      const v = req.body?.[k];
      if (v == null || v === '') continue;
      const r = ALL_REWARDS.find(x => x.id === v && x.kind === k) || (k === 'frame' && UNLOCKS.find(x => x.id === v && x.kind === 'frame'));
      if (!r || !owned.has(v)) fail(403, r?.how ? `Pas encore débloqué : ${r.how}` : 'Pas encore gagné : continue la saison !');
      look[k] = v;
    }
    await db.query('UPDATE users SET look=$2 WHERE id=$1', [req.user.id, JSON.stringify(look)]);
    notifyUsers([req.user.id, ...(await relatedIds(req.user.id))], { kind: 'look', by: req.user.id }, null);
    res.json({ look });
  });
  const lookFor = async ids => Object.fromEntries((ids.length ? await db.query('SELECT id, look FROM users WHERE id = ANY($1)', [ids]) : [])
    .map(r => [r.id, JSON.parse(r.look || '{}')]).filter(([, l]) => Object.keys(l).length));

  const planLimit = limiter({ windowMs: 60_000, max: 6 });
  /* ---------- the evening planner: « samedi soir, 60 €, italien + cocktails » → a walk, dinner, a last drink nearby ---------- */
  const PRICE = { PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 };
  async function placesNear(q, lat, lng, radius = 3000) {
    const r = await fetchImpl(`${placesBase}/places:searchText`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': placesKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.shortFormattedAddress,places.rating,places.userRatingCount,places.priceLevel,places.primaryType' },
      body: JSON.stringify({ textQuery: q, maxResultCount: 12, languageCode: 'fr', locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius } } }),
    }).catch(() => null);
    if (!r || !r.ok) return [];
    return ((await r.json()).places || []).filter(p => p.location).map(p => ({
      gid: p.id, name: p.displayName?.text || q, lat: p.location.latitude, lng: p.location.longitude, address: p.shortFormattedAddress || '',
      rating: p.rating ?? null, votes: p.userRatingCount || 0, price: PRICE[p.priceLevel] || null, dist: Math.round(metres(lat, lng, p.location.latitude, p.location.longitude)),
    }));
  }
  const CUISINES = { italien: 'restaurant italien', japonais: 'restaurant japonais sushi', burger: 'burger', libanais: 'restaurant libanais', grec: 'taverne grecque', indien: 'restaurant indien', mexicain: 'restaurant mexicain', pizza: 'pizzeria', fruits_de_mer: 'restaurant fruits de mer', vegetarien: 'restaurant végétarien' };
  const AFTERS = { cocktails: 'bar à cocktails', dessert: 'glacier dessert', cinema: 'cinéma', vin: 'bar à vin', karaoke: 'karaoké' };
  /* the outing assistant: 3 answers (budget, what we feel like, how far) → an activity, somewhere to eat, a last stop */
  const OUT = {
    manger: { act: ['parc promenade', 'marché couvert', 'jardin public'], actT: 'Balade', eat: ['restaurant', 'bistrot', 'restaurant traditionnel'], last: ['glacier dessert', 'pâtisserie salon de thé'], lastT: 'Dessert' },
    boire: { act: ['rooftop bar terrasse', 'bar avec vue'], actT: 'Apéro', eat: ['tapas', 'bar à vin planches'], last: ['bar à cocktails', 'speakeasy'], lastT: 'Cocktails' },
    bouger: { act: ['bowling', 'escape game', 'laser game', 'karting', 'mini golf', 'patinoire'], actT: 'Activité', eat: ['burger', 'pizzeria'], last: ['bar', 'pub'], lastT: 'Un dernier verre' },
    culture: { act: ['musée', 'galerie d\'art', 'théâtre', 'cinéma'], actT: 'Culture', eat: ['restaurant', 'brasserie'], last: ['bar à vin', 'café littéraire'], lastT: 'Un verre' },
    nature: { act: ['point de vue panorama', 'parc', 'plage', 'jardin botanique'], actT: 'Nature', eat: ['café brunch', 'restaurant terrasse'], last: ['glacier', 'salon de thé'], lastT: 'Une douceur' },
  };
  const REACH = { pied: 1500, proche: 5000, voiture: 15000 };
  async function outing(req, res, b) {
    const lat = coord(b.lat, 'Latitude', 90), lng = coord(b.lng, 'Longitude', 180);
    const keys = Object.keys(OUT);
    const mood = OUT[b.mood] ? b.mood : keys[crypto.randomInt(keys.length)];
    const minor = minorOf(req.user);
    const o0 = OUT[minor && mood === 'boire' ? 'manger' : mood], o = minor && /bar|pub|vin|cocktail|speakeasy/.test(o0.last.join(' ')) ? { ...o0, last: ['glacier', 'salon de thé', 'café'], lastT: 'Une douceur' } : o0;
    const radius = REACH[b.reach] || REACH.proche, level = Math.max(1, Math.min(3, Number(b.budget) || 2));
    const shuffle = l => [...l].sort(() => Math.random() - 0.5);
    const score = p => (p.rating || 3.8) * Math.log10(10 + p.votes) - p.dist / (radius * 0.8) - (p.price && p.price > level + (level === 3 ? 1 : 0) ? 9 : 0);
    const best = (l, not = []) => l.filter(p => !not.includes(p.gid)).sort((x, y) => score(y) - score(x))[0] || null;
    const first = async (qs, la, ln, r, not) => { for (const q of shuffle(qs)) { const p = best(await placesNear(q, la, ln, r), not); if (p) return p; } return null; };
    const act = await first(o.act, lat, lng, radius, []);
    if (!act) fail(404, 'Rien trouvé autour : essaie une autre envie ou une plus grande distance');
    const near = Math.min(radius, b.reach === 'voiture' ? 4000 : 1500);
    const eat = await first(o.eat, act.lat, act.lng, near, [act.gid]);
    const last = await first(o.last, (eat || act).lat, (eat || act).lng, 1200, [act.gid, eat?.gid].filter(Boolean));
    const now = localNow(req.user.tz);
    const start = b.when === 'maintenant' ? new Date(Math.ceil((now.getTime() + 30 * 60e3) / (15 * 60e3)) * 15 * 60e3) : null;
    const day = b.when === 'demain' ? 1 : b.when === 'samedi' ? ((6 - now.getDay() + 7) % 7 || 7) : 0;
    const at = (h, add) => { if (start) { const d = new Date(start.getTime() + add * 60e3); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
      const d = new Date(now); d.setDate(d.getDate() + day); d.setHours(Math.floor(h), h % 1 ? 30 : 0, 0, 0); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
    const steps = [{ kind: 'act', title: `${o.actT} : ${act.name}`, time: at(18, 0), place: act }];
    if (eat) steps.push({ kind: 'eat', title: `${mood === 'boire' ? 'À grignoter' : 'À table'} : ${eat.name}`, time: at(19.5, 90), place: eat, price: eat.price });
    if (last) steps.push({ kind: 'last', title: `${o.lastT} : ${last.name}`, time: at(21.5, 210), place: last });
    const euro = ['', '€', '€€', '€€€', '€€€€'];
    res.json({ when: b.when || 'ce soir', mood, budget: level, steps, note: `${['', 'Petit budget', 'Budget moyen', 'On se fait plaisir'][level]}${eat?.price ? ` · repas ${euro[eat.price]}` : ''}` });
  }
  app.post('/api/plan', auth, planLimit, async (req, res) => {
    if (!placesKey) return res.status(404).json({ error: 'Recherche Google non configurée' });
    const b = req.body || {};
    if (b.mood || b.reach) return outing(req, res, b);
    const lat = coord(b.lat, 'Latitude', 90), lng = coord(b.lng, 'Longitude', 180);
    const budget = Math.max(10, Math.min(500, Number(b.budget) || 60)); // for two, in euros
    const maxPrice = budget <= 40 ? 1 : budget <= 80 ? 2 : budget <= 150 ? 3 : 4;
    const likes = Array.isArray(b.likes) ? b.likes.map(String).slice(0, 8) : [];
    const cuisine = likes.find(l => CUISINES[l]) || null, after = likes.find(l => AFTERS[l]) || 'dessert', walk = likes.includes('balade');
    const score = p => (p.rating || 3.8) * Math.log10(10 + p.votes) - p.dist / 2500 - (p.price && p.price > maxPrice ? 9 : 0);
    const best = l => l.filter(p => !p.price || p.price <= maxPrice + 0).sort((x, y) => score(y) - score(x))[0] || l.sort((x, y) => score(y) - score(x))[0] || null;
    const dinner = best(await placesNear(CUISINES[cuisine] || 'restaurant', lat, lng, 4000));
    if (!dinner) fail(404, 'Pas de restaurant trouvé autour : essaie une autre envie');
    const last = best(await placesNear(AFTERS[after], dinner.lat, dinner.lng, 1200));
    const stroll = walk ? best(await placesNear('parc promenade', dinner.lat, dinner.lng, 1500)) : null;
    // times: tonight, tomorrow or Saturday, from 19:00
    const now = localNow(req.user.tz), day = b.when === 'demain' ? 1 : b.when === 'samedi' ? ((6 - now.getDay() + 7) % 7 || 7) : 0;
    const at = h => { const d = new Date(now); d.setDate(d.getDate() + day); d.setHours(h, h % 1 ? 30 : 0, 0, 0); return d.toISOString().slice(0, 16); };
    const steps = [];
    if (stroll) steps.push({ kind: 'balade', title: `Balade : ${stroll.name}`, time: at(19), place: stroll });
    steps.push({ kind: 'diner', title: `Dîner : ${dinner.name}`, time: at(stroll ? 20 : 19.5), place: dinner, price: dinner.price });
    if (last) steps.push({ kind: after, title: `${after === 'cocktails' ? 'Cocktails' : after === 'cinema' ? 'Cinéma' : after === 'vin' ? 'Un verre de vin' : after === 'karaoke' ? 'Karaoké' : 'Dessert'} : ${last.name}`, time: at(22), place: last });
    const euro = ['', '€', '€€', '€€€', '€€€€'];
    res.json({ when: b.when || 'ce soir', budget, steps, note: `${dinner.price ? `Dîner ${euro[dinner.price]}` : 'Prix du dîner inconnu'} · budget ${budget} € pour deux` });
  });

  /* ---------- « Montre-moi » ---------- */
  const MOMENT_WINDOW = 2 * 60_000; // « à l'heure » within 2 minutes
  const convOfPair = (pair, a, b) => (pair.startsWith('f:') ? `dm:${[a, b].sort().join(':')}` : `couple:${pair}`);
  app.put('/api/moments', auth, async (req, res) => {
    const { o, pair } = await pairWith(req.user, String(req.body?.with || ''));
    if (req.body?.on) {
      await db.query('INSERT INTO moment_pairs(pair_id,a,b) VALUES($1,$2,$3) ON CONFLICT (pair_id) DO NOTHING', [pair, req.user.id, o.id]);
      notifyUsers([o.id, req.user.id], { kind: 'moment_on', by: req.user.id }, { title: `📸 ${req.user.name} a lancé « Montre-moi »`, body: 'Une fois par jour, à une heure surprise : 2 minutes pour montrer ce que vous faites' });
      runMoments().catch(() => {});
    } else {
      await db.query('DELETE FROM moment_pairs WHERE pair_id=$1', [pair]);
      notifyUsers([o.id, req.user.id], { kind: 'moment_on', by: req.user.id }, null);
    }
    res.json({ on: !!req.body?.on });
  });
  app.get('/api/moments', auth, async (req, res) => {
    const { o, pair } = await pairWith(req.user, String(req.query.with || ''));
    const [on] = await db.query('SELECT 1 FROM moment_pairs WHERE pair_id=$1', [pair]);
    const rows = await db.query(`SELECT * FROM moments WHERE pair_id=$1 AND sent ORDER BY prompt_at DESC LIMIT 14`, [pair]);
    const shots = rows.length ? await db.query('SELECT * FROM moment_shots WHERE moment_id = ANY($1)', [rows.map(r => r.id)]) : [];
    res.json({ on: !!on, moments: rows.map(m => {
      const mine = shots.find(s => s.moment_id === m.id && s.user_id === req.user.id), theirs = shots.find(s => s.moment_id === m.id && s.user_id === o.id);
      const shot = s => s && { back: s.back_id, front: s.front_id, at: iso(s.at), onTime: new Date(s.at) - new Date(m.prompt_at) <= MOMENT_WINDOW };
      // the other's photos stay hidden until I've shown mine
      return { id: m.id, day: m.day, at: iso(m.prompt_at), mine: shot(mine), theirs: mine ? shot(theirs) : theirs ? { hidden: true, at: iso(theirs.at), onTime: new Date(theirs.at) - new Date(m.prompt_at) <= MOMENT_WINDOW } : null };
    }) });
  });
  app.post('/api/moments/:id/shot', auth, imgLimit, async (req, res) => {
    const [m] = await db.query('SELECT * FROM moments WHERE id=$1 AND sent', [req.params.id]);
    if (!m) fail(404, 'Moment introuvable');
    const [p] = await db.query('SELECT * FROM moment_pairs WHERE pair_id=$1', [m.pair_id]);
    if (!p || (p.a !== req.user.id && p.b !== req.user.id)) fail(404, 'Moment introuvable');
    if (Date.now() - new Date(m.prompt_at).getTime() > 20 * 3600_000) fail(410, 'Ce moment est passé : rendez-vous au prochain');
    const other = p.a === req.user.id ? p.b : p.a, conv = convOfPair(m.pair_id, p.a, p.b);
    const back = await storeMedia(req.user, { kind: 'photo', data: req.body?.back }, conv);
    const front = req.body?.front ? await storeMedia(req.user, { kind: 'photo', data: req.body.front }, conv) : null;
    const [r] = await db.query('INSERT INTO moment_shots(moment_id,user_id,back_id,front_id) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING *', [m.id, req.user.id, back.id, front?.id || null]);
    if (!r) fail(409, 'Tu as déjà montré ce moment');
    const late = Date.now() - new Date(m.prompt_at).getTime() > MOMENT_WINDOW;
    notifyUsers([other, req.user.id], { kind: 'moment_shot', id: m.id, by: req.user.id }, { title: `📸 ${req.user.name} a montré son moment${late ? ' (en retard)' : ''}`, body: 'Montre le tien pour voir le sien !' });
    res.status(201).json({ ok: true, onTime: !late });
  });
  // each day, one surprise time per duo (10:00–21:00 local), then the notification at that time
  async function runMoments() {
    const pairs = await db.query('SELECT mp.*, u.tz FROM moment_pairs mp JOIN users u ON u.id = mp.a');
    for (const p of pairs) {
      const local = localNow(p.tz), day = dayKey(local);
      const [have] = await db.query('SELECT 1 FROM moments WHERE pair_id=$1 AND day=$2', [p.pair_id, day]);
      if (!have) {
        let at;
        if (process.env.MOMENT_AT === 'now') at = new Date();
        else {
          const mins = 10 * 60 + Math.floor(Math.random() * 11 * 60); // between 10:00 and 21:00 local
          const nowMin = local.getHours() * 60 + local.getMinutes();
          if (nowMin > 21 * 60) continue; // too late today: tomorrow
          at = new Date(Date.now() + Math.max(1, mins - nowMin) * 60_000);
        }
        await db.query('INSERT INTO moments(id,pair_id,day,prompt_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING', [crypto.randomUUID(), p.pair_id, day, at.toISOString()]);
      }
    }
    const due = await db.query(`UPDATE moments SET sent=true WHERE NOT sent AND prompt_at <= now() RETURNING *`);
    for (const m of due) {
      const [p] = await db.query('SELECT * FROM moment_pairs WHERE pair_id=$1', [m.pair_id]);
      if (p) notifyUsers([p.a, p.b], { kind: 'moment', id: m.id }, { title: '📸 Montre-moi ! C\'est maintenant', body: '2 minutes pour montrer ce que tu fais' });
    }
  }
  app.locals.runMoments = runMoments;

  /* ---------- « À faire ensemble » ---------- */
  async function pairWith(user, otherId) {
    const o = await canReach(user, otherId);
    if (!o) fail(404, 'Personne introuvable');
    return { o, pair: user.couple_id && o.couple_id === user.couple_id ? user.couple_id : pairId(user.id, o.id) };
  }
  const mapWish = w => ({ id: w.id, pair: w.pair_id, by: w.by_user, title: w.title, lat: w.lat, lng: w.lng, address: w.address, doneAt: iso(w.done_at), doneBy: w.done_by, at: iso(w.created_at) });
  async function wishesFor(user, partner, friends) {
    const pairs = [...(partner && user.couple_id ? [user.couple_id] : []), ...friends.map(f => pairId(user.id, f.id))];
    if (!pairs.length) return [];
    return (await db.query('SELECT * FROM wishes WHERE pair_id = ANY($1) ORDER BY done_at IS NOT NULL, created_at DESC LIMIT 200', [pairs])).map(mapWish);
  }
  const othersOf = (user, pair) => (pair.startsWith('f:') ? pair.slice(2).split(':').filter(id => id !== user.id) : null);
  // music search: with a YouTube key (free, Google Cloud) the results show inside Balisou; without one the app opens YouTube (see music.js)
  const music = createMusic({ db, fetchImpl, logger, onNearLimit: async n => {
    logger.warn?.(`musique : ${n} vraies recherches aujourd'hui`);
    if (!push || !admins().length) return;
    for (const a of await db.query('SELECT id FROM users WHERE lower(email) = ANY($1)', [admins()])) push.sendTo(a.id, { title: '🎵 Balisou : musique', body: `${n} recherches YouTube sur ${SEARCH_MAX} utilisées aujourd'hui`, kind: 'admin_music', id: 'music' }).catch(() => {});
  } });
  app.locals.music = music;
  const musicLimit = limiter({ windowMs: 60_000, max: 30 });
  app.get('/api/music/search', auth, musicLimit, async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 80);
    if (!process.env.YOUTUBE_KEY) return res.json({ available: false, results: [] });
    if (q.length < 2) fail(400, 'Écris un titre ou un artiste');
    try { res.json(await music.search(q, { minor: minorOf(req.user), userId: req.user.id, more: req.query.more === '1' })); }
    catch (e) { logger.warn?.(`musique: ${e.message}`); res.json({ available: false, results: [] }); }
  });
  // free songs that go on playing with the phone locked (Audius)
  app.get('/api/music/free', auth, musicLimit, async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 80), g = String(req.query.g || 'top');
    try { res.json({ results: await music.free({ q: q.length > 1 ? q : '', genre: FREE_GENRES[g] ?? '', minor: minorOf(req.user) }) }); }
    catch (e) { logger.warn?.(`audius: ${e.message}`); fail(503, 'Musique indisponible pour le moment, réessaie dans un instant'); }
  });
  // « Notre playlist »: one music link per duo (a couple or two friends), played inside Balisou
  app.get('/api/playlist', auth, async (req, res) => {
    const { pair } = await pairWith(req.user, String(req.query.with || ''));
    const [r] = await db.query('SELECT * FROM pair_playlists WHERE pair_id=$1', [pair]);
    res.json({ playlist: r ? { url: r.url, by: r.by_user, at: iso(r.at), music: musicOf(r.url) } : null });
  });
  app.put('/api/playlist', auth, async (req, res) => {
    const { o, pair } = await pairWith(req.user, String(req.body?.with || ''));
    const url = String(req.body?.url || '').trim();
    if (!url) { await db.query('DELETE FROM pair_playlists WHERE pair_id=$1', [pair]); return res.json({ playlist: null }); }
    const m = musicOf(url);
    if (!m) fail(400, 'Colle un lien Spotify, Apple Music, Deezer ou YouTube');
    await db.query(`INSERT INTO pair_playlists(pair_id, url, by_user) VALUES($1,$2,$3) ON CONFLICT (pair_id) DO UPDATE SET url=EXCLUDED.url, by_user=EXCLUDED.by_user, at=now()`, [pair, m.url, req.user.id]);
    notifyUsers([o.id], { kind: 'playlist', by: req.user.id }, { title: `🎵 ${req.user.name} a changé votre playlist`, body: `Écoutez-la ensemble dans Balisou (${m.name})` });
    res.json({ playlist: { url: m.url, by: req.user.id, at: new Date().toISOString(), music: m } });
  });
  app.post('/api/wishes', auth, async (req, res) => {
    const b = req.body || {};
    const { o, pair } = await pairWith(req.user, String(b.with || ''));
    const title = text(b.title, 'L\'idée', 2, 80);
    const hasPos = b.lat != null && b.lng != null;
    const [w] = await db.query('INSERT INTO wishes(id,pair_id,by_user,title,lat,lng,address) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
      [crypto.randomUUID(), pair, req.user.id, title, hasPos ? coord(b.lat, 'Latitude', 90) : null, hasPos ? coord(b.lng, 'Longitude', 180) : null, optText(b.address, 'Adresse', 140) || null]);
    notifyUsers([o.id, req.user.id], { kind: 'wish', id: w.id, by: req.user.id }, { title: `📌 ${req.user.name} a ajouté une idée à faire ensemble`, body: title });
    res.status(201).json(mapWish(w));
  });
  async function myWish(user, id) {
    const [w] = await db.query('SELECT * FROM wishes WHERE id=$1', [id]);
    if (!w) fail(404, 'Idée introuvable');
    const mine = w.pair_id === user.couple_id || (w.pair_id.startsWith('f:') && w.pair_id.slice(2).split(':').includes(user.id));
    if (!mine) fail(404, 'Idée introuvable');
    return w;
  }
  app.put('/api/wishes/:id', auth, async (req, res) => {
    const w = await myWish(req.user, req.params.id);
    const done = !!req.body?.done;
    const [r] = await db.query(`UPDATE wishes SET done_at=${done ? 'COALESCE(done_at, now())' : 'NULL'}, done_by=$2 WHERE id=$1 RETURNING *`, [w.id, done ? req.user.id : null]);
    const others = othersOf(req.user, w.pair_id) || [(await partnerOf(db.query, req.user))?.id].filter(Boolean);
    notifyUsers([...others, req.user.id], { kind: 'wish', id: w.id, by: req.user.id }, done && !w.done_at ? { title: `✅ Fait ensemble : ${w.title}`, body: `${req.user.name} l'a coché` } : null);
    res.json(mapWish(r));
  });
  app.delete('/api/wishes/:id', auth, async (req, res) => {
    const w = await myWish(req.user, req.params.id);
    await db.query('DELETE FROM wishes WHERE id=$1', [w.id]);
    const others = othersOf(req.user, w.pair_id) || [(await partnerOf(db.query, req.user))?.id].filter(Boolean);
    notifyUsers([...others, req.user.id], { kind: 'wish', id: w.id, by: req.user.id }, null);
    res.json({ ok: true });
  });

  // « Territoires »: the city coloured by the missions won with a duo; a zone ≈ 550 m (0.005°)
  const CELL = 0.005;
  app.get('/api/territory', auth, async (req, res) => {
    const other = String(req.query.with || '');
    let rows;
    if (other) {
      const o = await canReach(req.user, other);
      if (!o) fail(404, 'Personne introuvable');
      const pair = req.user.couple_id && o.couple_id === req.user.couple_id ? req.user.couple_id : pairId(req.user.id, o.id);
      rows = await db.query(`SELECT to_user, lat, lng, steps, validated_at FROM missions WHERE pair_id=$1 AND status='validated'`, [pair]);
    } else rows = await db.query(`SELECT to_user, lat, lng, steps, validated_at FROM missions WHERE (from_user=$1 OR to_user=$1) AND status='validated'`, [req.user.id]);
    const cells = new Map();
    const add = (lat, lng, by, at) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const cy = Math.floor(lat / CELL), cx = Math.floor(lng / CELL), k = `${cy}:${cx}`;
      const c = cells.get(k) || { lat: cy * CELL, lng: cx * CELL, n: 0, me: 0, them: 0, first: at };
      c.n++; if (by === req.user.id) c.me++; else c.them++;
      if (at && (!c.first || at < c.first)) c.first = at;
      cells.set(k, c);
    };
    for (const r of rows) {
      const pts = r.steps ? JSON.parse(r.steps) : [{ lat: r.lat, lng: r.lng }];
      for (const p of pts) add(Number(p.lat), Number(p.lng), r.to_user, iso(r.validated_at));
    }
    const list = [...cells.values()].sort((a, b) => b.n - a.n);
    res.json({ size: CELL, cells: list, zones: list.length, missions: rows.length, best: list[0] || null });
  });

  // « À mi-chemin »: the point halfway between me and a proche who shares a position; for a friend it's rounded
  // to ~1 km, so the middle never gives away where they are exactly
  app.get('/api/midpoint', auth, async (req, res) => {
    const [o] = await db.query('SELECT id, couple_id, share_loc, loc_lat, loc_lng, loc_at, paused_until FROM users WHERE id=$1', [String(req.query.with || '')]);
    if (!o || o.id === req.user.id) fail(404, 'Personne introuvable');
    const couple = req.user.couple_id && o.couple_id === req.user.couple_id;
    if (!couple && !(await areFriends(req.user.id, o.id))) fail(404, 'Personne introuvable');
    const [me] = await db.query('SELECT loc_lat, loc_lng, loc_at FROM users WHERE id=$1', [req.user.id]);
    const lat = Number(req.query.lat ?? me?.loc_lat), lng = Number(req.query.lng ?? me?.loc_lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return res.json({ mid: null, reason: 'me' });
    const fresh = o.share_loc && !(couple && await locRefused(o.id, req.user.id)) && !pausedNow(o) && o.loc_at && Date.now() - new Date(o.loc_at).getTime() < 6 * 3600_000 && o.loc_lat != null;
    if (!fresh) return res.json({ mid: null, reason: 'them' });
    const r = Math.PI / 180;
    const [la1, lo1, la2, lo2] = [lat * r, lng * r, o.loc_lat * r, o.loc_lng * r];
    const bx = Math.cos(la2) * Math.cos(lo2 - lo1), by = Math.cos(la2) * Math.sin(lo2 - lo1);
    let mlat = Math.atan2(Math.sin(la1) + Math.sin(la2), Math.sqrt((Math.cos(la1) + bx) ** 2 + by ** 2)) / r;
    let mlng = (lo1 + Math.atan2(by, Math.cos(la1) + bx)) / r;
    let km = metres(lat, lng, o.loc_lat, o.loc_lng) / 1000;
    if (!couple) { mlat = Math.round(mlat * 100) / 100; mlng = Math.round(mlng * 100) / 100; km = Math.round(km); }
    res.json({ mid: { lat: mlat, lng: mlng }, km, exact: !!couple });
  });

  // « Pense à toi » 💓: a heartbeat on the other phone (couple partner or friend), a few per minute at most
  const thinkLog = new Map(); // "from:to" -> recent send times
  app.post('/api/think', auth, async (req, res) => {
    const to = String(req.body?.to || '');
    const [o] = await db.query('SELECT id, name, couple_id FROM users WHERE id=$1', [to]);
    if (!o || o.id === req.user.id) fail(404, 'Personne introuvable');
    const couple = req.user.couple_id && o.couple_id === req.user.couple_id;
    if (!couple && !(await areFriends(req.user.id, o.id))) fail(404, 'Personne introuvable');
    if ((await blockedBy(o.id)).has(req.user.id)) fail(404, 'Personne introuvable');
    const k = `${req.user.id}:${o.id}`, t = Date.now();
    const recent = (thinkLog.get(k) || []).filter(x => t - x < 60_000);
    if (recent.length >= 6) fail(429, 'Doucement 😄 Ton cœur est bien arrivé');
    thinkLog.set(k, [...recent, t]);
    db.query('INSERT INTO thinks(id,from_user,to_user) VALUES($1,$2,$3)', [crypto.randomUUID(), req.user.id, o.id]).catch(() => {});
    notifyUsers([o.id], { kind: 'think', by: req.user.id, name: req.user.name, couple: !!couple }, { title: `💓 ${req.user.name} pense à toi`, body: couple ? 'Un petit battement de cœur, juste comme ça' : 'Un petit coucou, juste comme ça' });
    res.json({ ok: true });
  });

  // "Votre semaine": the last 7 days of a duo (couple or friends), for the recap story
  app.get('/api/recap', auth, async (req, res) => {
    const me = req.user, other = String(req.query.with || '');
    const [o] = await db.query('SELECT id, name, couple_id FROM users WHERE id=$1', [other]);
    if (!o || o.id === me.id) fail(404, 'Duo introuvable');
    const couple = me.couple_id && o.couple_id === me.couple_id;
    if (!couple && !(await areFriends(me.id, o.id))) fail(404, 'Duo introuvable');
    const pair = couple ? me.couple_id : pairId(me.id, o.id);
    const conv = couple ? `couple:${me.couple_id}` : `dm:${[me.id, o.id].sort().join(':')}`;
    const day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const since = new Date(day0.getTime() - 6 * 86400_000), prevSince = new Date(since.getTime() - 7 * 86400_000);
    const done = await db.query(`SELECT to_user, points, title, category, validated_at FROM missions WHERE pair_id=$1 AND status='validated' AND validated_at >= $2 ORDER BY points DESC, validated_at DESC`, [pair, since.toISOString()]);
    const [prev] = await db.query(`SELECT count(*)::int AS n FROM missions WHERE pair_id=$1 AND status='validated' AND validated_at >= $2 AND validated_at < $3`, [pair, prevSince.toISOString(), since.toISOString()]);
    const [sent] = await db.query(`SELECT count(*)::int AS n FROM missions WHERE pair_id=$1 AND created_at >= $2`, [pair, since.toISOString()]);
    const [msg] = await db.query(`SELECT count(*)::int AS n, count(*) FILTER (WHERE media_kind='photo')::int AS photos, count(*) FILTER (WHERE media_kind='voice')::int AS voices,
      count(*) FILTER (WHERE from_user=$3)::int AS mine FROM messages WHERE conv=$1 AND created_at >= $2`, [conv, since.toISOString(), me.id]);
    const days = Array.from({ length: 7 }, (_, i) => {
      const a = since.getTime() + i * 86400_000;
      return { at: new Date(a).toISOString(), n: done.filter(m => { const t = new Date(m.validated_at).getTime(); return t >= a && t < a + 86400_000; }).length };
    });
    const cats = done.reduce((acc, m) => ({ ...acc, [m.category]: (acc[m.category] || 0) + 1 }), {});
    const topCategory = Object.entries(cats).sort((x, y) => y[1] - x[1])[0]?.[0] || null;
    const by = id => done.filter(m => m.to_user === id);
    res.json({
      with: { id: o.id, name: o.name }, couple: !!couple, from: since.toISOString(), days,
      done: { me: by(me.id).length, them: by(o.id).length }, points: { me: by(me.id).reduce((t, m) => t + m.points, 0), them: by(o.id).reduce((t, m) => t + m.points, 0) },
      prev: prev.n, sent: sent.n, messages: { total: msg.n, mine: msg.mine, photos: msg.photos, voices: msg.voices },
      best: done[0] ? { title: done[0].title, points: done[0].points, by: done[0].to_user, category: done[0].category } : null, topCategory,
    });
  });

  app.post('/api/rewards', auth, needCouple, async (req, res) => {
    const title = text(req.body?.title, 'Récompense', 2, 60);
    const cost = Number(req.body?.cost);
    if (!Number.isInteger(cost) || cost < 1 || cost > 100) fail(400, 'Prix invalide (1 à 100 points)');
    const [{ n }] = await db.query('SELECT COUNT(*) AS n FROM rewards WHERE couple_id=$1 AND active', [req.user.couple_id]);
    if (Number(n) >= 60) fail(409, 'Trop de récompenses actives');
    const [row] = await db.query('INSERT INTO rewards(id,couple_id,offered_by,title,cost) VALUES($1,$2,$3,$4,$5) RETURNING *',
      [crypto.randomUUID(), req.user.couple_id, req.user.id, title, cost]);
    notify(req.user.couple_id, { kind: 'reward_new', id: row.id, by: req.user.id });
    res.status(201).json(mapReward(row));
  });

  app.delete('/api/rewards/:id', auth, needCouple, async (req, res) => {
    const [row] = await db.query('UPDATE rewards SET active=false WHERE id=$1 AND couple_id=$2 AND offered_by=$3 AND active RETURNING id',
      [req.params.id, req.user.couple_id, req.user.id]);
    if (!row) fail(404, 'Récompense introuvable');
    notify(req.user.couple_id, { kind: 'reward_deleted', id: row.id, by: req.user.id });
    res.json({ ok: true });
  });

  app.post('/api/rewards/:id/buy', auth, needCouple, async (req, res) => {
    const row = await db.tx(async q => {
      await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]); // serialises purchases per buyer
      const [r] = await q('SELECT * FROM rewards WHERE id=$1 AND couple_id=$2 AND active', [req.params.id, req.user.couple_id]);
      if (!r) fail(404, 'Récompense introuvable');
      if (r.offered_by === req.user.id) fail(403, 'Tu ne peux pas débloquer ta propre récompense');
      const { balance } = await balanceOf(q, req.user.id);
      if (balance < r.cost) fail(409, `Il te manque ${money(r.cost - balance)}`);
      const [p] = await q(`INSERT INTO purchases(id,couple_id,reward_id,title,cost,buyer,seller) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [crypto.randomUUID(), req.user.couple_id, r.id, r.title, r.cost, req.user.id, r.offered_by]);
      return p;
    });
    notify(req.user.couple_id, { kind: 'reward_bought', id: row.id, by: req.user.id },
      { title: `${req.user.name} a débloqué une récompense`, body: row.title });
    res.status(201).json(mapPurchase(row));
  });

  app.post('/api/purchases/:id/use', auth, needCouple, async (req, res) => {
    const [row] = await db.query('UPDATE purchases SET used_at=now() WHERE id=$1 AND couple_id=$2 AND seller=$3 AND used_at IS NULL RETURNING *',
      [req.params.id, req.user.couple_id, req.user.id]);
    if (!row) fail(404, 'Bon introuvable ou déjà offert');
    notify(req.user.couple_id, { kind: 'reward_used', id: row.id, by: req.user.id });
    res.json(mapPurchase(row));
  });

  /* ---------- cagnotte ---------- */
  // Real money never moves inside the app: it goes through Revolut / PayPal. So a transfer stays "pending"
  // until the person who RECEIVES the money confirms it arrived; only then does it count.
  //   credit   = I send money to my partner's pot        → my partner confirms
  //   withdraw = I give money from my pot back to partner → my partner confirms (the amount is set aside meanwhile)
  //   spend    = I paid something with my pot            → immediate (bookkeeping only)
  const NOTE = n => (n ? ` · ${n}` : '');
  app.post('/api/wallet/credit', auth, needCouple, async (req, res) => {
    const amount = cents(req.body?.amount, 'Montant'), note = optText(req.body?.note, 'Note', 60);
    const partner = await partnerOf(db.query, req.user);
    if (!partner) fail(409, 'Ton ou ta partenaire doit d\'abord rejoindre le couple');
    const [{ n }] = await db.query(`SELECT COUNT(*) AS n FROM wallet_tx WHERE couple_id=$1 AND status='pending'`, [req.user.couple_id]);
    if (Number(n) >= 30) fail(409, 'Trop de transferts en attente : confirme ou annule les précédents');
    const [r] = await db.query(`INSERT INTO wallet_tx(id,couple_id,owner,by_user,kind,amount_cents,note,status) VALUES($1,$2,$3,$4,'credit',$5,$6,'pending') RETURNING *`,
      [crypto.randomUUID(), req.user.couple_id, partner.id, req.user.id, amount, note]);
    notify(req.user.couple_id, { kind: 'wallet', id: r.id, by: req.user.id });
    res.status(201).json({ tx: mapTx(r) });
  });

  app.post('/api/wallet/withdraw', auth, needCouple, async (req, res) => {
    const amount = cents(req.body?.amount, 'Montant'), note = optText(req.body?.note, 'Note', 60);
    const partner = await partnerOf(db.query, req.user);
    if (!partner) fail(409, 'Ton ou ta partenaire doit d\'abord rejoindre le couple');
    const r = await db.tx(async q => {
      await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
      const pot = await potOf(q, req.user.id);
      if (amount > pot) fail(409, `Ta cagnotte ne contient que ${eur(pot)}`);
      const [x] = await q(`INSERT INTO wallet_tx(id,couple_id,owner,by_user,kind,amount_cents,note,status) VALUES($1,$2,$3,$3,'withdraw',$4,$5,'pending') RETURNING *`,
        [crypto.randomUUID(), req.user.couple_id, req.user.id, amount, note]);
      return x;
    });
    notify(req.user.couple_id, { kind: 'wallet', id: r.id, by: req.user.id });
    res.status(201).json({ tx: mapTx(r) });
  });

  app.post('/api/wallet/spend', auth, needCouple, async (req, res) => {
    const amount = cents(req.body?.amount, 'Montant'), note = optText(req.body?.note, 'Note', 60);
    const proofId = await proofOf(req);
    const out = await db.tx(async q => {
      await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
      const pot = await potOf(q, req.user.id);
      if (amount > pot) fail(409, `Ta cagnotte ne contient que ${eur(pot)}`);
      const [r] = await q(`INSERT INTO wallet_tx(id,couple_id,owner,by_user,kind,amount_cents,note,proof_id) VALUES($1,$2,$3,$3,'spend',$4,$5,$6) RETURNING *`,
        [crypto.randomUUID(), req.user.couple_id, req.user.id, amount, note, proofId]);
      return { tx: mapTx(r), pot: pot - amount };
    });
    notify(req.user.couple_id, { kind: 'wallet', id: out.tx.id, by: req.user.id },
      { title: `${req.user.name} a utilisé sa cagnotte`, body: `${eur(amount)}${NOTE(note)}` });
    res.status(201).json(out);
  });

  // the sender says the money has gone (the receiver is asked to check)
  app.post('/api/wallet/:id/sent', auth, needCouple, async (req, res) => {
    const [r] = await db.query(`UPDATE wallet_tx SET sent_at=now() WHERE id=$1 AND couple_id=$2 AND by_user=$3 AND status='pending' AND kind IN ('credit','withdraw') RETURNING *`,
      [req.params.id, req.user.couple_id, req.user.id]);
    if (!r) await whyNot(req, 'sender');
    notify(req.user.couple_id, { kind: 'wallet', id: r.id, by: req.user.id },
      { title: `${req.user.name} t'a envoyé ${eur(r.amount_cents)}`, body: `Vérifie que tu l'as bien reçu, puis confirme dans Balisou${NOTE(r.note)}` });
    res.json({ tx: mapTx(r) });
  });

  // the receiver confirms (approve) or says nothing arrived (refuse)
  const decide = status => async (req, res) => {
    const r = await db.tx(async q => {
      const [t] = await q(`SELECT * FROM wallet_tx WHERE id=$1 AND couple_id=$2 AND kind IN ('credit','withdraw') FOR UPDATE`, [req.params.id, req.user.couple_id]);
      if (!t) fail(404, 'Transfert introuvable');
      const receiver = t.kind === 'credit' ? t.owner : null;
      const mine = t.kind === 'credit' ? receiver === req.user.id : t.by_user !== req.user.id;
      if (!mine) fail(403, "Seule la personne qui reçoit l'argent peut confirmer");
      if (t.status !== 'pending') fail(409, 'Ce transfert a déjà été traité');
      if (status === 'approved' && t.kind === 'credit') {
        await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [t.owner]);
        if (await potOf(q, t.owner) + t.amount_cents > MAX_POT) fail(409, `Une cagnotte ne peut pas dépasser ${eur(MAX_POT)}`);
      }
      const [u] = await q(`UPDATE wallet_tx SET status=$2, decided_at=now() WHERE id=$1 RETURNING *`, [t.id, status]);
      return u;
    });
    const amt = eur(r.amount_cents);
    notify(req.user.couple_id, { kind: 'wallet', id: r.id, by: req.user.id }, status === 'approved'
      ? { title: `${req.user.name} a bien reçu ${amt} ✓`, body: r.kind === 'credit' ? `C'est dans sa cagnotte${NOTE(r.note)}` : 'Retour d\'argent confirmé' }
      : { title: `${req.user.name} n'a pas reçu ${amt}`, body: `Transfert refusé${NOTE(r.note)} : vérifie ton paiement` });
    res.json({ tx: mapTx(r) });
  };
  app.post('/api/wallet/:id/approve', auth, needCouple, decide('approved'));
  app.post('/api/wallet/:id/refuse', auth, needCouple, decide('refused'));

  // the sender gives up on a transfer that is still waiting
  app.post('/api/wallet/:id/cancel', auth, needCouple, async (req, res) => {
    const [r] = await db.query(`UPDATE wallet_tx SET status='cancelled', decided_at=now() WHERE id=$1 AND couple_id=$2 AND by_user=$3 AND status='pending' RETURNING *`,
      [req.params.id, req.user.couple_id, req.user.id]);
    if (!r) await whyNot(req, 'sender');
    notify(req.user.couple_id, { kind: 'wallet', id: r.id, by: req.user.id });
    res.json({ tx: mapTx(r) });
  });

  async function whyNot(req) {
    const [t] = await db.query('SELECT status, by_user FROM wallet_tx WHERE id=$1 AND couple_id=$2', [req.params.id, req.user.couple_id]);
    if (!t) fail(404, 'Transfert introuvable');
    if (t.by_user !== req.user.id) fail(403, "Seule la personne qui envoie l'argent peut faire ça");
    fail(409, 'Ce transfert a déjà été traité');
  }

  /* ---------- photos of a place (Google Places API, only when a key is configured on the server) ---------- */
  // The key never leaves the server. Answers are kept 24 h so the same café isn't paid for twice.
  const photoCache = new Map();
  const photoLimit = limiter({ windowMs: 60_000, max: 30 });
  // Google's opening hours, kept small: the periods (to tell "open now" on the phone, at any time) and the week as text
  const hoursOf = p => {
    const h = p?.regularOpeningHours;
    if (!h?.periods?.length) return null;
    const pt = x => (x ? { day: x.day, hour: x.hour || 0, minute: x.minute || 0 } : null);
    return { periods: h.periods.slice(0, 28).map(x => ({ open: pt(x.open), close: pt(x.close) })), week: (h.weekdayDescriptions || []).slice(0, 7), utcOffset: p.utcOffsetMinutes ?? null };
  };
  // Google type → the app's icon
  const TYPE_OF = { bar: 'bar', pub: 'bar', night_club: 'bar', wine_bar: 'bar', cafe: 'cafe', coffee_shop: 'cafe', bakery: 'cafe', restaurant: 'restaurant',
    fast_food_restaurant: 'fastfood', pizza_restaurant: 'restaurant', ice_cream_shop: 'icecream', clothing_store: 'clothes', shoe_store: 'clothes',
    supermarket: 'grocery', grocery_store: 'grocery', convenience_store: 'grocery', pharmacy: 'pharmacy', drugstore: 'pharmacy', florist: 'florist', movie_theater: 'cinema' };
  const typeOf = p => TYPE_OF[p.primaryType] || (p.types || []).map(t => TYPE_OF[t]).find(Boolean) || null;

  /* ---------- "je cherche une pharmacie": nearest places on Google, closest first ---------- */
  const searchCache = new Map();
  app.get('/api/places/search', auth, photoLimit, async (req, res) => {
    if (!placesKey) return res.status(404).json({ error: 'Recherche Google non configurée' });
    const q = text(req.query.q, 'Recherche', 2, 60);
    const lat = coord(Number(req.query.lat), 'Latitude', 90), lng = coord(Number(req.query.lng), 'Longitude', 180);
    const key = `${q.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    const hit = searchCache.get(key);
    if (hit && Date.now() - hit.at < 600_000) return res.json(hit.data);
    const r = await fetchImpl(`${placesBase}/places:searchText`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': placesKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.location,places.shortFormattedAddress,places.primaryType,places.types,places.rating,places.regularOpeningHours,places.utcOffsetMinutes' },
      body: JSON.stringify({ textQuery: q, maxResultCount: 10, languageCode: 'fr', rankPreference: 'DISTANCE',
        locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 5000 } } }),
    }).catch(() => null);
    if (!r || !r.ok) { logger.warn?.(`places search: ${r ? r.status : 'réseau'}`); fail(502, 'Recherche indisponible pour le moment'); }
    const places = ((await r.json()).places || [])
      .filter(p => p.location && Number.isFinite(p.location.latitude))
      .map(p => ({ gid: p.id, name: p.displayName?.text || q, lat: p.location.latitude, lng: p.location.longitude, address: p.shortFormattedAddress || '',
        type: typeOf(p), rating: p.rating ?? null, hours: hoursOf(p), dist: Math.round(metres(lat, lng, p.location.latitude, p.location.longitude)) }))
      .sort((a, b) => a.dist - b.dist).slice(0, 8);
    const data = { places };
    if (searchCache.size > 300) searchCache.clear();
    searchCache.set(key, { at: Date.now(), data });
    res.json(data);
  });

  app.get('/api/places/photos', auth, photoLimit, async (req, res) => {
    if (!placesKey) return res.status(404).json({ error: 'Photos Google non configurées' });
    const name = text(req.query.name, 'Nom', 1, 80);
    const lat = coord(Number(req.query.lat), 'Latitude', 90), lng = coord(Number(req.query.lng), 'Longitude', 180);
    const withMenu = req.query.menu === '1'; // restaurants, bars, cafés: what they serve (costs a bit more at Google)
    const key = `${name.toLowerCase()}|${lat.toFixed(4)}|${lng.toFixed(4)}|${withMenu ? 'm' : ''}`;
    const hit = photoCache.get(key);
    if (hit && Date.now() - hit.at < 86_400_000) return res.json(hit.data);
    const G = placesBase;
    const r = await fetchImpl(`${G}/places:searchText`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': placesKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.rating,places.userRatingCount,places.googleMapsUri,places.photos,places.regularOpeningHours,places.utcOffsetMinutes'
          + (withMenu ? `,places.websiteUri,places.priceLevel,places.priceRange,${SERVES.map(x => `places.${x[0]}`).join(',')}` : '') },
      body: JSON.stringify({ textQuery: name, maxResultCount: 1, languageCode: 'fr', locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 250 } } }),
    }).catch(() => null);
    if (!r || !r.ok) { logger.warn?.(`places: ${r ? r.status : 'réseau'}`); fail(502, 'Photos indisponibles pour le moment'); }
    const p = (await r.json()).places?.[0];
    let data = { found: false, photos: [] };
    if (p) {
      const photos = [];
      for (const ph of (p.photos || []).slice(0, 4)) {
        const m = await fetchImpl(`${G}/${ph.name}/media?maxWidthPx=640&skipHttpRedirect=true&key=${encodeURIComponent(placesKey)}`).catch(() => null);
        const j = m && m.ok ? await m.json() : null;
        if (j?.photoUri?.startsWith('https://')) photos.push({ url: j.photoUri, by: (ph.authorAttributions || []).map(a => a.displayName).filter(Boolean).join(', ') });
      }
      data = { found: true, name: p.displayName?.text || name, rating: p.rating ?? null, reviews: p.userRatingCount ?? null, mapsUrl: p.googleMapsUri || null, photos, hours: hoursOf(p), menu: withMenu ? menuOf(p) : null };
    }
    if (photoCache.size > 500) photoCache.clear();
    photoCache.set(key, { at: Date.now(), data });
    res.json(data);
  });

  /* ---------- v17: treasures of prestigious places: in a great hotel or a top restaurant, a rare card (or better) ---------- */
  const LOOT_RADIUS = 120, LOOT_DAY = 3, LOOT_TYPES = ['lodging', 'hotel', 'resort_hotel', 'restaurant', 'fine_dining_restaurant'];
  const LOOT_FIELDS = 'id,displayName,location,primaryType,types,rating,userRatingCount,priceLevel';
  // how prestigious a place is (null: an ordinary one)
  function prestigeOf(p) {
    const types = [p.primaryType, ...(p.types || [])];
    const hotel = types.some(t => ['lodging', 'hotel', 'resort_hotel'].includes(t)), resto = types.some(t => ['restaurant', 'fine_dining_restaurant'].includes(t));
    if (!hotel && !resto) return null;
    const r = p.rating || 0, n = p.userRatingCount || 0, lux = p.priceLevel === 'PRICE_LEVEL_VERY_EXPENSIVE', exp = lux || p.priceLevel === 'PRICE_LEVEL_EXPENSIVE';
    const fine = types.includes('fine_dining_restaurant') || types.includes('resort_hotel');
    if ((lux && r >= 4.3) || (r >= 4.7 && n >= 1500) || (fine && r >= 4.6 && n >= 300)) return { tier: 'prestige', min: 'epique', kind: hotel ? 'hotel' : 'resto' };
    if ((exp && r >= 4.3) || (r >= 4.5 && n >= (hotel ? 500 : 300)) || (fine && r >= 4.4)) return { tier: 'chic', min: 'rare', kind: hotel ? 'hotel' : 'resto' };
    return null;
  }
  const lootCache = new Map();
  async function lootAround(lat, lng) {
    const key = `${lat.toFixed(3)}|${lng.toFixed(3)}`;
    const hit = lootCache.get(key);
    if (hit && Date.now() - hit.at < 15 * 60_000) return hit.places;
    const r = await fetchImpl(`${placesBase}/places:searchNearby`, {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': placesKey, 'X-Goog-FieldMask': LOOT_FIELDS.split(',').map(f => `places.${f}`).join(',') },
      body: JSON.stringify({ includedTypes: LOOT_TYPES, maxResultCount: 20, rankPreference: 'DISTANCE', languageCode: 'fr', locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: 400 } } }),
    }).catch(() => null);
    if (!r || !r.ok) { logger.warn?.(`loot: ${r ? r.status : 'réseau'}`); fail(502, 'Lieux indisponibles pour le moment'); }
    const places = ((await r.json()).places || []).filter(p => p.location).map(p => ({ p, pr: prestigeOf(p) })).filter(x => x.pr)
      .map(({ p, pr }) => ({ gid: p.id, name: p.displayName?.text || 'Lieu d\'exception', lat: p.location.latitude, lng: p.location.longitude, rating: p.rating ?? null, ...pr }));
    if (lootCache.size > 500) lootCache.clear();
    lootCache.set(key, { at: Date.now(), places });
    return places;
  }
  const lootDone = async (uid, gid) => !!(await db.query(`SELECT 1 FROM loot_claims WHERE user_id=$1 AND gid=$2 AND at > now() - interval '30 days'`, [uid, gid]))[0];
  app.get('/api/loot/nearby', auth, photoLimit, async (req, res) => {
    if (!placesKey) return res.json({ available: false, places: [] });
    const lat = coord(Number(req.query.lat), 'Latitude', 90), lng = coord(Number(req.query.lng), 'Longitude', 180);
    const places = await lootAround(lat, lng);
    const [{ n }] = await db.query(`SELECT count(*)::int AS n FROM loot_claims WHERE user_id=$1 AND at > now() - interval '1 day'`, [req.user.id]);
    const out = [];
    for (const x of places) {
      const dist = Math.round(metres(lat, lng, x.lat, x.lng));
      out.push({ ...x, dist, here: dist <= LOOT_RADIUS, done: await lootDone(req.user.id, x.gid) });
    }
    res.json({ available: true, places: out.sort((a, b) => a.dist - b.dist).slice(0, 6), left: Math.max(0, LOOT_DAY - n), radius: LOOT_RADIUS });
  });
  app.post('/api/loot/claim', auth, async (req, res) => {
    if (!placesKey) fail(404, 'Fonction non disponible');
    const gid = text(req.body?.gid, 'Lieu', 4, 300);
    const lat = coord(Number(req.body?.lat), 'Latitude', 90), lng = coord(Number(req.body?.lng), 'Longitude', 180);
    // the place, as Google knows it (never what the phone says)
    const r = await fetchImpl(`${placesBase}/places/${encodeURIComponent(gid)}?languageCode=fr`, { signal: AbortSignal.timeout(10_000), headers: { 'X-Goog-Api-Key': placesKey, 'X-Goog-FieldMask': LOOT_FIELDS } }).catch(() => null);
    if (!r || !r.ok) fail(r?.status === 404 ? 404 : 502, 'Lieu introuvable');
    const p = await r.json(), pr = p.location && prestigeOf(p);
    if (!pr) fail(403, 'Ce lieu ne cache pas de carte');
    if (metres(lat, lng, p.location.latitude, p.location.longitude) > LOOT_RADIUS) fail(403, 'Approche-toi du lieu pour récupérer la carte');
    // the last position the server knows must agree, when it is recent
    const [u] = await db.query('SELECT loc_lat, loc_lng, loc_at FROM users WHERE id=$1', [req.user.id]);
    if (u.loc_at && Date.now() - new Date(u.loc_at).getTime() < 10 * 60_000 && metres(u.loc_lat, u.loc_lng, lat, lng) > 600) fail(403, 'Ta position ne correspond pas');
    if (await lootDone(req.user.id, gid)) fail(409, 'Déjà récupérée ici : reviens dans un mois');
    const [{ n }] = await db.query(`SELECT count(*)::int AS n FROM loot_claims WHERE user_id=$1 AND at > now() - interval '1 day'`, [req.user.id]);
    if (n >= LOOT_DAY) fail(429, `${LOOT_DAY} trésors par jour au maximum : reviens demain`);
    await db.query('INSERT INTO loot_claims(user_id, gid, name, tier) VALUES($1,$2,$3,$4)', [req.user.id, gid, p.displayName?.text || '', pr.tier]);
    const cards = await openPack(req.user, `loot:${gid}:${Date.now()}`, 1, pr.min, 'futur', 2);
    await db.query('UPDATE loot_claims SET card=$3 WHERE user_id=$1 AND gid=$2 AND card IS NULL', [req.user.id, gid, cards[0].id]);
    res.json({ cards, place: { name: p.displayName?.text || '', tier: pr.tier, kind: pr.kind } });
  });

  /* ---------- mood of the day → "mission du cœur" for the other ---------- */
  app.post('/api/mood', auth, async (req, res) => {
    const b = req.body || {};
    if (!Object.hasOwn(MOODS, b.mood)) fail(400, 'Humeur invalide');
    const note = optText(b.note, 'Humeur', 80);
    if (b.mood === 'other' && !note) fail(400, 'Écris ce que tu ressens');
    const day = dayKey(localNow(req.user.tz));
    const partner = req.user.couple_id ? await partnerOf(db.query, req.user) : null;
    // for whom: everyone (''), or one person (my partner or a friend): "content avec Lynoush, triste avec Oujdi"
    const target = b.target ? String(b.target) : '';
    if (target && target !== partner?.id && !(await areFriends(req.user.id, target))) fail(403, 'Tu ne peux choisir ton humeur que pour tes proches');
    await db.query(`INSERT INTO feelings(user_id,target,day,mood,note) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT (user_id,target,day) DO UPDATE SET mood=EXCLUDED.mood, note=EXCLUDED.note, created_at=now()`, [req.user.id, target, day, b.mood, note]);
    const matches = await findMatches(req.user, partner, day);
    if (target && target !== partner?.id) { // a mood for a friend: no couple mission, the friend sees it
      notifyUsers([target, req.user.id], { kind: 'mood', by: req.user.id });
      return res.json({ day, ideas: [], mission: null, matches });
    }
    if (!partner) { notifyUsers(await relatedIds(req.user.id), { kind: 'mood', by: req.user.id }); return res.json({ day, ideas: [], mission: null, matches }); }
    const ideas = heartMissions(b.mood, note, req.user.name);
    let mission = null;
    if (b.send) {
      const pick = Number.isInteger(b.pick) && b.pick >= 0 && b.pick < ideas.length ? b.pick : 0;
      const [{ n }] = await db.query(`SELECT COUNT(*) AS n FROM missions WHERE from_user=$1 AND from_mood IS NOT NULL AND created_at > now() - interval '24 hours'`, [req.user.id]);
      if (Number(n) >= 3) fail(429, 'Déjà 3 missions du cœur aujourd\'hui : repose-toi, c\'est à l\'autre de jouer 😉');
      // where: the phone's position, else the last shared one of either of us
      let lat = b.lat, lng = b.lng;
      if (lat == null || lng == null) {
        const [p] = await db.query(`SELECT loc_lat, loc_lng FROM users WHERE id = ANY($1) AND loc_lat IS NOT NULL ORDER BY (id=$2) DESC, loc_at DESC LIMIT 1`, [await locRefused(partner.id, req.user.id) ? [req.user.id] : [req.user.id, partner.id], req.user.id]);
        const [m] = p ? [] : await db.query('SELECT lat, lng FROM missions WHERE couple_id=$1 ORDER BY created_at DESC LIMIT 1', [req.user.couple_id]);
        lat = p?.loc_lat ?? m?.lat; lng = p?.loc_lng ?? m?.lng;
      }
      if (lat == null || lng == null) fail(409, 'Active ta position pour envoyer la mission');
      lat = coord(lat, 'Latitude', 90); lng = coord(lng, 'Longitude', 180);
      const idea = ideas[pick];
      const feel = b.mood === 'other' ? `« ${note} »` : `${MOODS[b.mood].emoji} ${MOODS[b.mood].label.toLowerCase()}${note ? ` · « ${note} »` : ''}`;
      const [r] = await db.query(`INSERT INTO missions(id,couple_id,from_user,to_user,title,description,category,points,lat,lng,address,from_mood,pair_id)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$2) RETURNING *`,
        [crypto.randomUUID(), req.user.couple_id, req.user.id, partner.id, idea.title, `Mission du cœur 💗 ${req.user.name} se sent ${feel}. ${idea.description}`.slice(0, 280),
          idea.category, POINT, lat, lng, '', b.mood]);
      mission = r;
    }
    await db.query(`INSERT INTO moods(user_id,couple_id,day,mood,note,mission_id) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT (user_id, day) DO UPDATE SET mood=EXCLUDED.mood, note=EXCLUDED.note, mission_id=COALESCE(EXCLUDED.mission_id, moods.mission_id), created_at=now()`,
      [req.user.id, req.user.couple_id, day, b.mood, note, mission?.id || null]);
    const label = b.mood === 'other' ? `✏️ « ${note} »` : `${MOODS[b.mood].emoji} ${MOODS[b.mood].label}`;
    notify(req.user.couple_id, { kind: mission ? 'mission_new' : 'mood', id: mission?.id || null, by: req.user.id },
      mission ? { title: `${req.user.name} : ${label}`, body: `Mission du cœur 💗 ${mission.title}` }
        : { title: `Humeur de ${req.user.name} aujourd'hui`, body: label });
    if (!target) notifyUsers(await relatedIds(req.user.id), { kind: 'mood', by: req.user.id });
    res.json({ day, ideas, mission: mission ? mapMission(mission) : null, matches });
  });

  // what A feels toward B today: the mood chosen for B, else the one for everyone
  const feelingOf = async (a, b, day) => (await db.query(`SELECT mood, note, target FROM feelings WHERE user_id=$1 AND day=$3 AND target IN ($2, '') ORDER BY (target=$2) DESC LIMIT 1`, [a, b, day]))[0] || null;
  // same mood today between me and one of my people → a MATCH, once a day per pair
  async function findMatches(user, partner, day) {
    const friends = (await db.query('SELECT CASE WHEN user_a=$1 THEN user_b ELSE user_a END AS id, (SELECT name FROM users WHERE id = CASE WHEN user_a=$1 THEN user_b ELSE user_a END) AS name FROM friendships WHERE user_a=$1 OR user_b=$1', [user.id]));
    const people = [...(partner ? [{ id: partner.id, name: partner.name, relation: 'couple' }] : []), ...friends.filter(f => f.id !== partner?.id).map(f => ({ ...f, relation: 'friend' }))];
    const out = [];
    for (const p of people) {
      const [mine, theirs] = [await feelingOf(user.id, p.id, day), await feelingOf(p.id, user.id, day)];
      if (!mine || !theirs) continue;
      const k = moodKey(mine.mood, mine.note);
      if (k === 'other' || k !== moodKey(theirs.mood, theirs.note)) continue;
      const [a, b2] = [user.id, p.id].sort();
      const [m] = await db.query(`INSERT INTO mood_matches(id,day,user_a,user_b,mood,relation) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT (day,user_a,user_b) DO NOTHING RETURNING *`,
        [crypto.randomUUID(), day, a, b2, k, p.relation]);
      if (!m) continue;
      out.push(m.id);
      const tMe = matchText(k, p.relation, p.name), tThem = matchText(k, p.relation, user.name);
      notifyUsers([user.id], { kind: 'match', id: m.id, by: p.id });
      notifyUsers([p.id], { kind: 'match', id: m.id, by: user.id }, { title: tThem.title, body: tThem.body });
      void tMe;
    }
    return out;
  }
  const mapMatch = (m, me, names) => {
    const other = m.user_a === me ? m.user_b : m.user_a;
    return { id: m.id, day: m.day, with: other, mood: m.mood, relation: m.relation, ...matchText(m.mood, m.relation, names[other] || ''),
      ideas: matchIdeas(m.mood, m.relation), at: iso(m.created_at) };
  };

  /* ---------- activities: proposed to one person or to a whole circle ---------- */
  async function activityPeople(a) {
    if (a.target_kind === 'circle') return (await db.query('SELECT user_id FROM circle_members WHERE circle_id=$1', [a.target_id])).map(r => r.user_id);
    return [a.by_user, a.target_id];
  }
  app.post('/api/activities', auth, async (req, res) => {
    const b = req.body || {};
    const title = text(b.title, 'Activité', 1, 80);
    const emoji = b.emoji && /^\p{Extended_Pictographic}/u.test(String(b.emoji)) ? String(b.emoji).slice(0, 8) : null;
    const note = optText(b.note, 'Petit mot', 140);
    const kind = b.to?.kind, tid = String(b.to?.id || '');
    let people, label;
    if (kind === 'circle') {
      const rows = await db.query('SELECT cm.user_id, c.name FROM circle_members cm JOIN circles c ON c.id=cm.circle_id WHERE cm.circle_id=$1', [tid]);
      if (!rows.some(r => r.user_id === req.user.id)) fail(404, 'Cercle introuvable');
      people = rows.map(r => r.user_id); label = rows[0].name;
    } else if (kind === 'user') {
      const partner = req.user.couple_id ? await partnerOf(db.query, req.user) : null;
      if (tid !== partner?.id && !(await areFriends(req.user.id, tid))) fail(403, 'Tu ne peux proposer qu\'à tes proches');
      people = [req.user.id, tid]; label = null;
    } else fail(400, 'Choisis à qui proposer l\'activité');
    let at = null;
    if (b.at) { const t = Date.parse(b.at); if (!Number.isFinite(t) || t < Date.now() - 60_000 || t > Date.now() + 90 * 86400_000) fail(400, 'Heure invalide'); at = new Date(t).toISOString(); }
    let place = null;
    if (b.place) place = { name: text(b.place.name, 'Lieu', 1, 80), lat: coord(b.place.lat, 'Latitude', 90), lng: coord(b.place.lng, 'Longitude', 180) };
    const [{ n }] = await db.query(`SELECT COUNT(*) AS n FROM activities WHERE by_user=$1 AND created_at > now() - interval '1 day'`, [req.user.id]);
    if (Number(n) >= 20) fail(429, 'Déjà 20 activités proposées aujourd\'hui');
    const matchId = b.matchId ? String(b.matchId).slice(0, 64) : null;
    const [a] = await db.query(`INSERT INTO activities(id,by_user,target_kind,target_id,title,emoji,note,place_name,lat,lng,at,match_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [crypto.randomUUID(), req.user.id, kind, tid, title, emoji, note, place?.name || null, place?.lat ?? null, place?.lng ?? null, at, matchId]);
    await db.query(`INSERT INTO activity_rsvps(activity_id,user_id,answer) VALUES($1,$2,'yes')`, [a.id, req.user.id]);
    const when = at ? ` · ${new Date(at).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: req.user.tz || 'Europe/Nicosia' })}` : '';
    notifyUsers(people, { kind: 'activity', id: a.id, by: req.user.id },
      { title: label ? `${label} · ${req.user.name} propose ${emoji || '🎉'}` : `${req.user.name} te propose ${emoji || '🎉'}`, body: `${title}${place ? ` · ${place.name}` : ''}${when}` });
    res.status(201).json({ id: a.id });
  });
  app.post('/api/activities/:id/rsvp', auth, async (req, res) => {
    const answer = req.body?.answer;
    if (answer !== 'yes' && answer !== 'no') fail(400, 'Réponse invalide');
    const [a] = await db.query('SELECT * FROM activities WHERE id=$1', [req.params.id]);
    const people = a ? await activityPeople(a) : [];
    if (!a || !people.includes(req.user.id)) fail(404, 'Activité introuvable');
    if (a.status !== 'open') fail(409, 'Cette activité a été annulée');
    if (a.by_user === req.user.id) fail(409, 'C\'est toi qui proposes 😉');
    await db.query(`INSERT INTO activity_rsvps(activity_id,user_id,answer) VALUES($1,$2,$3) ON CONFLICT (activity_id,user_id) DO UPDATE SET answer=EXCLUDED.answer, at=now()`, [a.id, req.user.id, answer]);
    notifyUsers(people, { kind: 'activity', id: a.id, by: req.user.id }, null);
    notifyUsers([a.by_user], { kind: 'activity', id: a.id, by: req.user.id },
      { title: answer === 'yes' ? `${req.user.name} est partant·e ✓` : `${req.user.name} ne peut pas`, body: a.title });
    res.json({ ok: true });
  });
  app.post('/api/activities/:id/cancel', auth, async (req, res) => {
    const [a] = await db.query(`UPDATE activities SET status='cancelled' WHERE id=$1 AND by_user=$2 AND status='open' RETURNING *`, [req.params.id, req.user.id]);
    if (!a) fail(404, 'Activité introuvable');
    notifyUsers(await activityPeople(a), { kind: 'activity', id: a.id, by: req.user.id }, { title: `${req.user.name} a annulé`, body: a.title });
    res.json({ ok: true });
  });
  async function activitiesFor(user) {
    const rows = await db.query(`SELECT a.* FROM activities a WHERE (a.by_user=$1 OR (a.target_kind='user' AND a.target_id=$1)
      OR (a.target_kind='circle' AND a.target_id IN (SELECT circle_id FROM circle_members WHERE user_id=$1)))
      AND a.created_at > now() - interval '14 days' AND (a.at IS NULL OR a.at > now() - interval '6 hours') ORDER BY COALESCE(a.at, a.created_at) LIMIT 40`, [user.id]);
    if (!rows.length) return [];
    const rs = await db.query('SELECT * FROM activity_rsvps WHERE activity_id = ANY($1)', [rows.map(r => r.id)]);
    return rows.map(a => ({ id: a.id, by: a.by_user, to: { kind: a.target_kind, id: a.target_id }, title: a.title, emoji: a.emoji || null, note: a.note,
      place: a.place_name ? { name: a.place_name, lat: a.lat, lng: a.lng } : null, at: iso(a.at), status: a.status, matchId: a.match_id || null, createdAt: iso(a.created_at),
      answers: Object.fromEntries(rs.filter(r => r.activity_id === a.id).map(r => [r.user_id, r.answer])) }));
  }

  /* ---------- couple goal ---------- */
  // the day we got together: the Balisou counter (days together) and the round dates
  app.put('/api/couple/since', auth, needCouple, async (req, res) => {
    const v = req.body?.date;
    if (v == null || v === '') {
      await db.query('UPDATE couples SET together_since=NULL WHERE id=$1', [req.user.couple_id]);
    } else {
      const d = String(v);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || new Date(d) > new Date() || Number(d.slice(0, 4)) < 1940) fail(400, 'Choisis une date passée');
      await db.query('UPDATE couples SET together_since=$1 WHERE id=$2', [d, req.user.couple_id]);
    }
    notify(req.user.couple_id, { kind: 'couple_since', by: req.user.id });
    res.json({ togetherSince: v || null });
  });
  app.patch('/api/couple', auth, needCouple, async (req, res) => {
    const title = optText(req.body?.goalTitle, 'Objectif', 60);
    const target = Number(req.body?.goalTarget);
    if (title && (!Number.isInteger(target) || target < 1 || target > 1000)) fail(400, 'Objectif invalide (1 à 1 000 points)');
    await db.query('UPDATE couples SET goal_title=$1, goal_target=$2 WHERE id=$3', [title || null, title ? target : null, req.user.couple_id]);
    notify(req.user.couple_id, { kind: 'goal', by: req.user.id });
    res.json({ ok: true });
  });

  /* ---------- chat wallpapers: a ready-made theme or a photo from the phone, per conversation or for all ---------- */
  const wallPushAt = new Map();
  const WALLS = new Set(['vice', 'nuit', 'coeurs', 'ocean', 'aurore', 'neon', 'pastel', 'galaxie', 'montagnes', 'motifs', 'plage', 'confettis', ...UNLOCKS.filter(u => u.kind === 'wall').map(u => u.key)]);
  async function wallsFor(user) {
    const rows = await db.query('SELECT conv, wall, dim, image_id FROM chat_walls WHERE user_id=$1', [user.id]);
    return Object.fromEntries(rows.map(r => [r.conv, { wall: r.wall, dim: r.dim, image: r.image_id || null }]));
  }
  async function dropWallImage(uid, imageId) {
    if (!imageId) return;
    const used = await db.query('SELECT 1 FROM chat_walls WHERE image_id=$1 LIMIT 1', [imageId]);
    if (!used.length) await db.query(`DELETE FROM images WHERE id=$1 AND owner=$2 AND kind='wall'`, [imageId, uid]);
  }
  app.put('/api/walls', auth, async (req, res) => {
    const b = req.body || {};
    const conv = String(b.conv || '');
    const c = conv === '*' ? null : await convOf(req.user, conv);
    const wall = String(b.wall || '');
    if (wall !== 'none' && wall !== 'photo' && !WALLS.has(wall)) fail(400, 'Fond inconnu');
    if (lockedWall(wall) && !(await ownedOf(req.user.id)).has(lockedWall(wall).id)) fail(403, `Pas encore débloqué : ${lockedWall(wall).how}`);
    const dim = Math.max(0, Math.min(70, Math.round(Number(b.dim ?? 30)) || 0));
    let imageId = null;
    if (wall === 'photo') {
      imageId = String(b.imageId || '');
      const [img] = await db.query(`SELECT id FROM images WHERE id=$1 AND owner=$2 AND kind='wall'`, [imageId, req.user.id]);
      if (!img) fail(400, 'Photo introuvable');
    }
    // "for both of us": the couple's (or the friend's) conversation gets the same background on the other phone
    const both = !!b.both && c && (c.kind === 'couple' || c.kind === 'dm');
    const who = both ? c.ids : [req.user.id];
    if (both && imageId) await db.query('UPDATE images SET conv=$2 WHERE id=$1', [imageId, c.conv]);
    for (const uid of who) {
      const [old] = await db.query('SELECT image_id FROM chat_walls WHERE user_id=$1 AND conv=$2', [uid, conv]);
      if (wall === 'none') await db.query('DELETE FROM chat_walls WHERE user_id=$1 AND conv=$2', [uid, conv]);
      else await db.query(`INSERT INTO chat_walls(user_id, conv, wall, dim, image_id) VALUES($1,$2,$3,$4,$5)
        ON CONFLICT (user_id, conv) DO UPDATE SET wall=EXCLUDED.wall, dim=EXCLUDED.dim, image_id=EXCLUDED.image_id, updated_at=now()`, [uid, conv, wall, dim, imageId]);
      if (old?.image_id && old.image_id !== imageId) await dropWallImage(old.image_id && (await db.query('SELECT owner FROM images WHERE id=$1', [old.image_id]))[0]?.owner, old.image_id);
    }
    if (both) {
      const other = c.ids.filter(id => id !== req.user.id);
      // trying several themes in a row: one notification on the phone (2 min apart), the rest only refreshes the app
      const k = `${req.user.id}|${c.conv}`, quiet = Date.now() - (wallPushAt.get(k) || 0) < 120_000;
      if (!quiet) wallPushAt.set(k, Date.now());
      notifyUsers([req.user.id, ...other], { kind: 'wall', conv: c.conv, by: req.user.id }, quiet ? null : { title: `${req.user.name} a changé le fond de votre discussion 🎨`, body: wall === 'none' ? 'Fond par défaut' : 'Ouvre la discussion pour le voir' });
    } else notifyUsers([req.user.id], { kind: 'wall', conv, by: req.user.id }, null);
    res.json({ walls: await wallsFor(req.user) });
  });

  /* ---------- images (avatars, photo proofs) ---------- */

  app.post('/api/images', imgLimit, auth, async (req, res) => {
    const kind = req.body?.kind;
    if (kind !== 'avatar' && kind !== 'proof' && kind !== 'wall') fail(400, 'Type de photo invalide');
    if (kind === 'proof' && !req.user.couple_id) fail(409, 'Relie d\'abord ton compte');
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data || ''));
    if (!m) fail(400, 'Photo invalide');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length < 100) fail(400, 'Photo invalide');
    if (buf.length > 1_200_000) fail(413, 'Photo trop lourde');
    const mime = sniff(buf);
    if (!mime) fail(400, 'Format de photo non reconnu');
    const id = crypto.randomUUID();
    // a chat wallpaper stays private (only the person, or the people of the conversation it is shared in)
    await db.query('INSERT INTO images(id, owner, couple_id, mime, data, kind) VALUES($1,$2,$3,$4,$5,$6)', [id, req.user.id, kind === 'wall' ? null : req.user.couple_id, mime, buf, kind]);
    if (kind === 'avatar') {
      const old = req.user.avatar_id;
      await db.query('UPDATE users SET avatar_id=$1 WHERE id=$2', [id, req.user.id]);
      if (old) await db.query('DELETE FROM images WHERE id=$1 AND owner=$2', [old, req.user.id]);
      if (req.user.couple_id) notify(req.user.couple_id, { kind: 'profile', by: req.user.id });
      notifyUsers(await relatedIds(req.user.id), { kind: 'profile', by: req.user.id });
    }
    res.status(201).json({ id });
  });

  app.get('/api/images/:id', auth, async (req, res) => {
    const [img] = await db.query('SELECT owner, couple_id, mime, data, conv FROM images WHERE id=$1', [req.params.id]);
    let inConv = false;
    if (img?.conv) inConv = await convOf(req.user, img.conv).then(() => true, () => false);
    const allowed = img && (img.owner === req.user.id || inConv || (img.couple_id && img.couple_id === req.user.couple_id)
      || (req.user.couple_id && (await db.query('SELECT 1 FROM users WHERE id=$1 AND couple_id=$2 AND avatar_id=$3', [img.owner, req.user.couple_id, req.params.id])).length)
      || ((await db.query('SELECT 1 FROM users WHERE id=$1 AND avatar_id=$2', [img.owner, req.params.id])).length && (await relatedIds(req.user.id)).includes(img.owner)));
    if (!allowed) fail(404, 'Photo introuvable');
    res.setHeader('Content-Type', img.mime);
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.end(Buffer.from(img.data));
  });

  /* ---------- push notifications ---------- */
  app.get('/api/push/key', (req, res) => {
    if (!push) fail(503, 'Notifications indisponibles');
    res.json({ key: push.publicKey });
  });
  app.post('/api/push/subscribe', auth, async (req, res) => {
    if (!push) fail(503, 'Notifications indisponibles');
    const s = req.body || {};
    const endpoint = String(s.endpoint || '');
    if (endpoint.length > 1000 || !push.validEndpoint(endpoint)) fail(400, 'Abonnement invalide');
    const p256dh = String(s.keys?.p256dh || ''), authKey = String(s.keys?.auth || '');
    if (!/^[A-Za-z0-9_-]{40,200}$/.test(p256dh) || !/^[A-Za-z0-9_-]{8,64}$/.test(authKey)) fail(400, 'Abonnement invalide');
    await db.query(`INSERT INTO push_subs(endpoint, user_id, p256dh, auth) VALUES($1,$2,$3,$4)
      ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id, p256dh=EXCLUDED.p256dh, auth=EXCLUDED.auth`, [endpoint, req.user.id, p256dh, authKey]);
    res.status(201).json({ ok: true });
  });
  // the iPhone app: its APNs token (hex) and, for live trips, its token to start a Live Activity
  const hexTok = v => (/^[0-9a-f]{64,200}$/i.test(String(v || '')) ? String(v).toLowerCase() : null);
  app.post('/api/push/native', auth, async (req, res) => {
    const token = hexTok(req.body?.token);
    if (!token) fail(400, 'Jeton invalide');
    await db.query(`INSERT INTO native_push(token,user_id,sandbox,updated_at) VALUES($1,$2,$3,now())
      ON CONFLICT (token) DO UPDATE SET user_id=EXCLUDED.user_id, sandbox=EXCLUDED.sandbox, updated_at=now()`,
    [token, req.user.id, !!req.body?.sandbox]);
    res.status(201).json({ ok: true, apns: !!push?.apns });
  });
  // iOS 17.2+: the token that lets the server start a followed trip on this lock screen
  app.post('/api/push/live-start', auth, async (req, res) => {
    const token = hexTok(req.body?.token);
    if (!token) fail(400, 'Jeton invalide');
    await db.query(`INSERT INTO live_start(user_id,token,sandbox) VALUES($1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET token=EXCLUDED.token, sandbox=EXCLUDED.sandbox`, [req.user.id, token, !!req.body?.sandbox]);
    res.status(201).json({ ok: true });
  });
  app.delete('/api/push/native', auth, async (req, res) => {
    await db.query('DELETE FROM native_push WHERE token=$1 AND user_id=$2', [String(req.body?.token || '').toLowerCase(), req.user.id]);
    res.json({ ok: true });
  });
  app.delete('/api/push/subscribe', auth, async (req, res) => {
    await db.query('DELETE FROM push_subs WHERE endpoint=$1 AND user_id=$2', [String(req.body?.endpoint || ''), req.user.id]);
    res.json({ ok: true });
  });

  /* ---------- deadline reminders (one hour before) ---------- */
  async function runReminders() {
    const due = await db.query(`UPDATE missions SET reminded=true
      WHERE status='open' AND NOT reminded AND due_at IS NOT NULL AND due_at > now() AND due_at <= now() + interval '1 hour'
      RETURNING id, pair_id, to_user, title, mystery, revealed_at, status`);
    for (const m of due) {
      notifyPair(m.pair_id, { kind: 'reminder', id: m.id });
      if (push) push.sendTo(m.to_user, { title: 'Plus qu\'une heure !', body: hidden(m, m.to_user) ? MYSTERY : m.title, kind: 'reminder', id: m.id }).catch(() => {});
    }
    if (shows('montremoi')) await runMoments().catch(e => logger.warn?.(`moments: ${e.message}`));
    await runScheduled().catch(e => logger.warn?.(`programmés: ${e.message}`));
    await sweepStories().catch(e => logger.warn?.(`stories: ${e.message}`));
    // photos seen once: gone for good 10 minutes after being opened
    const gone = await db.query(`SELECT id, media_id FROM messages WHERE once AND opened_at < now() - interval '10 minutes' AND (media_id IS NOT NULL OR body <> '')`).catch(() => []);
    if (gone.length) {
      await db.query(`UPDATE messages SET media_id=NULL, body='' WHERE id = ANY($1)`, [gone.map(g => g.id)]);
      const imgs = gone.map(g => g.media_id).filter(Boolean);
      if (imgs.length) await db.query('DELETE FROM images WHERE id = ANY($1)', [imgs]).catch(() => {});
    }
    // disappearing messages whose time is up: gone, with their photos and voice notes
    const old = await db.query('DELETE FROM messages WHERE expires_at IS NOT NULL AND expires_at < now() RETURNING id, media_id').catch(() => []);
    if (old.length) {
      await db.query('DELETE FROM message_reactions WHERE message_id = ANY($1)', [old.map(o => o.id)]).catch(() => {});
      const imgs = old.map(o => o.media_id).filter(Boolean);
      if (imgs.length) await db.query('DELETE FROM images WHERE id = ANY($1)', [imgs]).catch(() => {});
    }
    // bets not done in time: lost, the points go back
    const lost = await db.query(`UPDATE missions SET status='cancelled', cancelled_at=now(), bet_lost=true
      WHERE status='open' AND bet AND due_at IS NOT NULL AND due_at < now() RETURNING id, pair_id, from_user, to_user, title, points`);
    for (const m of lost) {
      notifyPair(m.pair_id, { kind: 'bet_lost', id: m.id });
      if (push) {
        push.sendTo(m.to_user, { title: `Pari perdu 😬 −${money(m.points)}`, body: m.title, kind: 'bet_lost', id: m.id }).catch(() => {});
        push.sendTo(m.from_user, { title: 'Tu as gagné ton pari 😎', body: `${m.title} n'a pas été faite à temps`, kind: 'bet_lost', id: m.id }).catch(() => {});
      }
    }
    const soon = await db.query(`UPDATE dates SET reminded=true WHERE status='accepted' AND NOT reminded AND at > now() AND at <= now() + interval '1 hour'
      RETURNING id, couple_id, from_user, to_user, place_name`);
    for (const d of soon) {
      notify(d.couple_id, { kind: 'date', id: d.id });
      if (push) for (const u of [d.from_user, d.to_user]) push.sendTo(u, { title: 'Rendez-vous dans moins d\'une heure 💘', body: d.place_name, kind: 'date', id: null }).catch(() => {});
    }
    return due.length + soon.length;
  }
  app.locals.runReminders = runReminders;

  /* ---------- weekly recap: Sunday from 20:00 (couple's time zone), who did the most missions for the other ---------- */
  const zoned = (date, tz) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' })
      .formatToParts(date).map(x => [x.type, x.value]));
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
  };
  // UTC instant of Monday 00:00 (local) of the week containing `now`
  function weekStart(now, tz) {
    const z = zoned(now, tz);
    const offset = Date.UTC(z.y, z.m - 1, z.d, z.h, z.min) - Math.floor(now.getTime() / 60000) * 60000;
    const back = (z.wd + 6) % 7;
    return new Date(Date.UTC(z.y, z.m - 1, z.d - back, 0, 0) - offset);
  }
  async function runWeeklyRecap(now = new Date()) {
    const couples = await db.query(`SELECT c.id, MIN(u.tz) AS tz FROM couples c JOIN users u ON u.couple_id=c.id GROUP BY c.id HAVING COUNT(*)=2`);
    let sent = 0;
    for (const c of couples) {
      const tz = c.tz || 'Europe/Nicosia';
      const z = zoned(now, tz);
      if (z.wd !== 0 || z.h < 20) continue;
      const from = weekStart(now, tz);
      const key = `recap:${c.id}:${from.toISOString().slice(0, 10)}`;
      const [done] = await db.query(`INSERT INTO settings(key,value) VALUES($1,'1') ON CONFLICT (key) DO NOTHING RETURNING key`, [key]);
      if (!done) continue; // already sent this week
      const people = await db.query(`SELECT u.id, u.name, (SELECT COUNT(*) FROM missions m WHERE m.to_user=u.id AND m.status='validated' AND m.validated_at >= $2) AS n
        FROM users u WHERE u.couple_id=$1 ORDER BY u.slot`, [c.id, from]);
      const [a, b] = people.map(p => ({ ...p, n: Number(p.n) }));
      const score = `${a.name} ${a.n} – ${b.n} ${b.name}`;
      const body = a.n === b.n ? (a.n ? `${score} · Égalité, bravo à vous deux !` : 'Aucune mission cette semaine… on s\'y remet ?')
        : `${score} · ${(a.n > b.n ? a : b).name} remporte la semaine 🏆`;
      notify(c.id, { kind: 'recap' });
      if (push) for (const p of people) push.sendTo(p.id, { title: 'Récap de la semaine', body, kind: 'recap', id: null }).catch(() => {});
      sent++;
    }
    return sent;
  }
  app.locals.runWeeklyRecap = runWeeklyRecap;

  // daily challenge: a push at 9:00 (couple's time zone), once a day
  async function runDailyChallenge(now = new Date()) {
    const couples = await db.query(`SELECT c.id, MIN(u.tz) AS tz FROM couples c JOIN users u ON u.couple_id=c.id GROUP BY c.id HAVING COUNT(*)=2`);
    let sent = 0;
    for (const c of couples) {
      const local = localNow(c.tz, now);
      if (local.getHours() < 9) continue;
      const day = dayKey(local);
      const [first] = await db.query(`INSERT INTO settings(key,value) VALUES($1,'1') ON CONFLICT (key) DO NOTHING RETURNING key`, [`daily:${c.id}:${day}`]);
      if (!first) continue;
      if (local.getHours() >= 12) continue; // opened late: no morning push, the card is in the app anyway
      const ch = challengeFor(c.id, day);
      if (push) {
        const people = await db.query('SELECT id FROM users WHERE couple_id=$1', [c.id]);
        for (const p of people) push.sendTo(p.id, { title: 'Défi du jour 🎯', body: `${ch.title} · à envoyer depuis Balisou`, kind: 'challenge', id: null }).catch(() => {});
      }
      sent++;
    }
    return sent;
  }
  app.locals.runDailyChallenge = runDailyChallenge;

  /* ==================== v14 ==================== */
  const minorOf = u => !!u?.birth_year && ageOf(u.birth_year, u.birth_date ? String(u.birth_date).slice(5) : '12-31') < 16;
  const pausedNow = u => !!u?.paused_until && new Date(u.paused_until) > new Date();
  // the avatar as saved (null: never set, the app shows the default one)
  const lookOf = u => { try { return u?.avatar_look ? JSON.parse(u.avatar_look) : null; } catch { return null; } };
  const statusOf = u => (u?.status_until && new Date(u.status_until) > new Date() && (u.status_text || u.status_emoji)
    ? { e: u.status_emoji || '', t: u.status_text || '', until: iso(u.status_until) } : null);
  const token22 = () => crypto.randomBytes(16).toString('base64url');
  const peopleOf = async user => [...new Set([...(user.couple_id ? (await db.query('SELECT id FROM users WHERE couple_id=$1 AND id<>$2', [user.couple_id, user.id])).map(r => r.id) : []), ...(await relatedIds(user.id))])];

  /* ---------- temporary status (« Au resto 🍝 »), ends by itself ---------- */
  app.get('/api/status', auth, async (req, res) => {
    const [u] = await db.query('SELECT status_emoji, status_text, status_until, paused_until FROM users WHERE id=$1', [req.user.id]);
    res.json({ status: statusOf(u), pausedUntil: pausedNow(u) ? iso(u.paused_until) : null, presets: STATUSES, hours: STATUS_HOURS });
  });
  app.put('/api/status', auth, async (req, res) => {
    const b = req.body || {};
    const t = optText(b.t, 'Statut', 30) || '';
    const e = String(b.e || '').slice(0, 8);
    if (!t && !e) fail(400, 'Choisis un statut');
    const hours = STATUS_HOURS.includes(Number(b.hours)) ? Number(b.hours) : 3;
    const [u] = await db.query(`UPDATE users SET status_emoji=$2, status_text=$3, status_until=now() + make_interval(hours => $4::int) WHERE id=$1 RETURNING status_emoji, status_text, status_until`, [req.user.id, e, t, hours]);
    notifyUsers(await peopleOf(req.user), { kind: 'status', by: req.user.id });
    res.json({ status: statusOf(u) });
  });
  app.delete('/api/status', auth, async (req, res) => {
    await db.query('UPDATE users SET status_emoji=NULL, status_text=NULL, status_until=NULL WHERE id=$1', [req.user.id]);
    notifyUsers(await peopleOf(req.user), { kind: 'status', by: req.user.id });
    res.json({ status: null });
  });

  /* ---------- pause mode: hidden from the map for a while (nobody is told why) ---------- */
  app.put('/api/pause', auth, async (req, res) => {
    const h = req.body?.hours;
    let until = null;
    if (h === 'morning') { // until 8:00 tomorrow, the person's time
      const l = localNow(req.user.tz), t = new Date(l.getFullYear(), l.getMonth(), l.getDate() + 1, 8, 0);
      until = new Date(Date.now() + (t - l));
    } else if ([1, 3, 8].includes(Number(h))) until = new Date(Date.now() + Number(h) * 3600_000);
    else if (Number(h) !== 0) fail(400, 'Durée inconnue');
    await db.query('UPDATE users SET paused_until=$2 WHERE id=$1', [req.user.id, until]);
    notifyUsers(await locViewers(req.user), { kind: 'location', by: req.user.id, location: null, paused: !!until });
    notifyUsers(await relatedIds(req.user.id), { kind: 'status', by: req.user.id });
    res.json({ pausedUntil: until ? until.toISOString() : null });
  });

  /* ---------- the Balisou assistant: Claude when a key is set on the server, else the built-in guide ---------- */
  const ASSIST_DAY = Number(process.env.ASSISTANT_DAILY) || 30;
  const assistLimit = limiter({ windowMs: 60_000, max: 12 });
  const LANGS = { fr: 'français', en: 'English', es: 'español', el: 'ελληνικά', ar: 'العربية' };
  const helpText = HELP.map(h => `- ${h.q} ${h.a}`).join('\n');
  app.get('/api/assistant', auth, async (req, res) => {
    const [u] = await db.query('SELECT n FROM assistant_uses WHERE user_id=$1 AND day=$2', [req.user.id, dayOfTz(req.user.tz)]);
    res.json({ ai: !!process.env.ANTHROPIC_API_KEY, left: Math.max(0, ASSIST_DAY - (u?.n || 0)), popular: HELP.slice(0, 6).map(h => h.q) });
  });
  app.post('/api/assistant', auth, assistLimit, async (req, res) => {
    const q = text(req.body?.q, 'Ta question', 2, 500);
    const local = findHelp(q, 3);
    const related = local.map(h => h.q);
    const key = process.env.ANTHROPIC_API_KEY;
    if (key) {
      const day = dayOfTz(req.user.tz);
      const [used] = await db.query(`INSERT INTO assistant_uses(user_id, day, n) VALUES($1,$2,1) ON CONFLICT (user_id, day) DO UPDATE SET n=assistant_uses.n+1 RETURNING n`, [req.user.id, day]);
      if (used.n <= ASSIST_DAY) {
        const hist = (Array.isArray(req.body?.history) ? req.body.history : []).slice(-6)
          .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim())
          .map(m => ({ role: m.role, content: m.text.slice(0, 1200) }));
        while (hist.length && hist[0].role !== 'user') hist.shift();
        const lang = LANGS[req.user.lang] || LANGS.fr;
        const system = `Tu es l'assistant de Balisou, une application pour les couples et les amis : missions à se donner sur une carte, discussions, stories, collection, roue du jour, thèmes, sorties. Tu parles à ${req.user.name}${req.user.couple_id ? ', qui est en couple dans l\'app' : ''}.
Règles :
- Réponds en ${lang}, avec chaleur et clarté, en 5 phrases au plus, sans titre ni tableau.
- Pour tout ce qui concerne Balisou, appuie-toi UNIQUEMENT sur le guide ci-dessous. Si la réponse n'y est pas, dis honnêtement que tu ne sais pas et propose d'écrire au support (Réglages › Aide). N'invente jamais de bouton ni de fonction.
- Tu peux aussi aider sur la vie à deux et entre amis : idées de rendez-vous, de missions, de messages, de surprises. Reste bienveillant, jamais de contenu sexuel, dangereux ou blessant.
- En cas de danger ou de détresse, conseille d'appeler le 112 (ou le 3114 en France pour la détresse) et le bouton SOS de Balisou.
Guide de Balisou :
${helpText}`;
        try {
          const r = await fetchImpl(process.env.ANTHROPIC_URL || 'https://api.anthropic.com/v1/messages', {
            method: 'POST', signal: AbortSignal.timeout(20000),
            headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
            body: JSON.stringify({ model: process.env.ASSISTANT_MODEL || 'claude-haiku-5-5', max_tokens: 600, system, messages: [...hist, { role: 'user', content: q }] }),
          });
          const d = await r.json();
          const answer = r.ok ? (d.content || []).filter(x => x.type === 'text').map(x => x.text).join('\n').trim() : '';
          if (answer) return res.json({ answer, ai: true, related, left: Math.max(0, ASSIST_DAY - used.n) });
          logger.warn?.(`assistant: ${r.status} ${d?.error?.message || ''}`);
        } catch (e) { logger.warn?.(`assistant: ${e.message}`); }
      } else if (!local.length) return res.json({ answer: `Tu as posé tes ${ASSIST_DAY} questions du jour : je suis de retour demain ! En attendant, le guide ci-dessous répond aux questions les plus courantes.`, ai: false, related: HELP.slice(0, 4).map(h => h.q), left: 0 });
    }
    if (local.length && local[0].score >= 2) return res.json({ answer: local[0].a, title: local[0].q, ai: false, related: related.slice(1) });
    res.json({ answer: 'Je n\'ai pas trouvé la réponse dans le guide. Essaie avec d\'autres mots, ou écris au support depuis Réglages › Aide : on te répond vite.', ai: false, related: related.length ? related : HELP.slice(0, 4).map(h => h.q) });
  });

  /* ---------- Balisou coins: won by playing, spent in the shop ---------- */
  async function coinsOf(user) {
    const id = user.id;
    await db.query(`INSERT INTO coin_log(user_id, key, amount) SELECT $1, 'm:' || id, 15 FROM missions WHERE to_user=$1 AND status='validated' ON CONFLICT DO NOTHING`, [id]);
    await db.query(`INSERT INTO coin_log(user_id, key, amount) SELECT $1, 'c:' || piece, 20 FROM collection_found WHERE user_id=$1 AND piece NOT LIKE 'f-%' ON CONFLICT DO NOTHING`, [id]);
    await db.query(`INSERT INTO coin_log(user_id, key, amount) SELECT $1, 'w:' || to_char(day, 'YYYY-MM-DD'), 5 FROM wheel_spins WHERE user_id=$1 ON CONFLICT DO NOTHING`, [id]);
    await db.query(`INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,5) ON CONFLICT DO NOTHING`, [id, `d:${dayOfTz(user.tz)}`]);
    const [s] = await db.query('SELECT COALESCE(SUM(amount),0) AS n FROM coin_log WHERE user_id=$1', [id]);
    return Number(s.n);
  }
  app.get('/api/coins', auth, async (req, res) => {
    const coins = await coinsOf(req.user), owned = await ownedOf(req.user.id);
    res.json({ coins, rules: COIN_RULES, shop: SHOP.map(x => ({ ...x, have: owned.has(x.id) })) });
  });
  app.post('/api/shop/buy', auth, async (req, res) => {
    const item = shopItem(String(req.body?.id || ''));
    if (!item) fail(404, 'Article introuvable');
    await coinsOf(req.user);
    const left = await db.tx(async q => {
      await q('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
      const [u] = await q('SELECT owned FROM users WHERE id=$1', [req.user.id]);
      const owned = new Set(JSON.parse(u.owned || '[]'));
      if (owned.has(item.id)) fail(409, 'Tu l\'as déjà');
      const [s] = await q('SELECT COALESCE(SUM(amount),0) AS n FROM coin_log WHERE user_id=$1', [req.user.id]);
      if (Number(s.n) < item.price) fail(402, `Il te manque ${item.price - Number(s.n)} pièces`);
      await q('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3)', [req.user.id, `buy:${item.id}`, -item.price]);
      owned.add(item.id);
      await q('UPDATE users SET owned=$2 WHERE id=$1', [req.user.id, JSON.stringify([...owned])]);
      return Number(s.n) - item.price;
    });
    res.json({ ok: true, coins: left, item });
  });

  /* ---------- buying coins (Stripe Checkout, web): the coins arrive when Stripe confirms the payment ---------- */
  const STRIPE = () => process.env.STRIPE_SECRET_KEY;
  const stripeApi = async (path, form) => {
    const r = await fetchImpl(`${process.env.STRIPE_API || 'https://api.stripe.com'}/v1/${path}`, {
      method: form ? 'POST' : 'GET', signal: AbortSignal.timeout(15000),
      headers: { authorization: `Bearer ${STRIPE()}`, ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    const d = await r.json();
    if (!r.ok) { logger.warn?.(`stripe: ${r.status} ${d?.error?.message || ''}`); fail(502, 'Le paiement n\'a pas pu démarrer, réessaie dans un instant'); }
    return d;
  };
  // credit an order once (webhook or return to the app, whichever comes first)
  async function creditOrder(id) {
    const [o] = await db.query(`UPDATE coin_orders SET status='paid', paid_at=now() WHERE id=$1 AND status='pending' RETURNING *`, [id]);
    if (!o) return null;
    await db.query('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [o.user_id, `buy-coins:${o.id}`, o.coins + o.bonus]);
    notifyUsers([o.user_id], { kind: 'coins', by: null }, { title: `🪙 +${o.coins + o.bonus} pièces Balisou`, body: 'Merci ! Elles sont dans ta boutique.' });
    return o;
  }
  app.get('/api/coins/packs', auth, async (req, res) => {
    const [{ n }] = await db.query(`SELECT count(*)::int AS n FROM coin_orders WHERE user_id=$1 AND status='paid'`, [req.user.id]);
    res.json({ available: !!STRIPE() && !minorOf(req.user), minor: minorOf(req.user), firstBonus: n === 0, packs: COIN_PACKS.map(p => ({ ...p, label: euros(p.price) })) });
  });
  app.post('/api/coins/checkout', auth, async (req, res) => {
    if (minorOf(req.user)) fail(403, 'Les achats sont réservés aux 16 ans et plus');
    if (!STRIPE()) fail(503, 'L\'achat de pièces arrive très bientôt');
    if (req.body?.consent !== true) fail(400, 'Coche la case pour recevoir tes pièces tout de suite');
    const p = coinPack(String(req.body?.pack || ''));
    if (!p) fail(404, 'Offre introuvable');
    const [{ n }] = await db.query(`SELECT count(*)::int AS n FROM coin_orders WHERE user_id=$1 AND status='paid'`, [req.user.id]);
    const bonus = n === 0 ? p.coins : 0; // the first top-up is doubled
    const origin = process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
    const s2 = await stripeApi('checkout/sessions', {
      mode: 'payment', client_reference_id: req.user.id, locale: ['fr', 'en', 'es', 'el'].includes(req.user.lang) ? req.user.lang : 'auto',
      'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'eur', 'line_items[0][price_data][unit_amount]': String(p.price),
      'line_items[0][price_data][product_data][name]': `${(p.coins + bonus).toLocaleString('fr-FR')} pièces Balisou`,
      'metadata[user]': req.user.id, 'metadata[pack]': p.id,
      success_url: `${origin}/?paid={CHECKOUT_SESSION_ID}`, cancel_url: `${origin}/?paid=cancel`,
    });
    await db.query('INSERT INTO coin_orders(id, user_id, pack, coins, bonus, amount) VALUES($1,$2,$3,$4,$5,$6)', [s2.id, req.user.id, p.id, p.coins, bonus, p.price]);
    res.json({ url: s2.url });
  });
  app.get('/api/coins/order/:id', auth, async (req, res) => {
    const [o] = await db.query('SELECT * FROM coin_orders WHERE id=$1 AND user_id=$2', [String(req.params.id), req.user.id]);
    if (!o) fail(404, 'Commande introuvable');
    if (o.status === 'pending' && STRIPE()) {
      const s2 = await stripeApi(`checkout/sessions/${encodeURIComponent(o.id)}`);
      if (s2.payment_status === 'paid') await creditOrder(o.id);
    }
    const [n] = await db.query('SELECT status, coins, bonus FROM coin_orders WHERE id=$1', [o.id]);
    res.json({ status: n.status, coins: n.coins + n.bonus, total: await coinsOf(req.user) });
  });
  async function stripeWebhook(req, res) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    const sig = String(req.get('stripe-signature') || '');
    const t = /t=(\d+)/.exec(sig)?.[1], v1s = [...sig.matchAll(/v1=([a-f0-9]+)/g)].map(m => m[1]);
    const want = secret && t ? crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex') : '';
    const okSig = want && v1s.some(v => v.length === want.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(want)));
    if (!okSig || Math.abs(Date.now() / 1000 - Number(t)) > 600) return res.status(400).json({ error: 'signature' });
    const ev = JSON.parse(raw);
    if (ev.type === 'checkout.session.completed' && ev.data?.object?.payment_status === 'paid') await creditOrder(ev.data.object.id);
    res.json({ received: true });
  }

  /* ---------- the calendars: Advent (1–24 Dec) and Valentine (1–14 Feb), one box a day ---------- */
  app.get('/api/calendar', auth, async (req, res) => {
    const cal = calendarOf(localNow(req.user.tz));
    if (!cal) return res.json({ cal: null });
    const rows = await db.query('SELECT key, prize FROM calendar_opens WHERE user_id=$1 AND key LIKE $2', [req.user.id, `${cal.kind}-${cal.year}-%`]);
    const got = new Map(rows.map(r => [Number(r.key.split('-').pop()), JSON.parse(r.prize)]));
    res.json({ cal: { ...cal, boxes: Array.from({ length: cal.days }, (_, i) => ({ n: i + 1, opened: got.has(i + 1), prize: got.get(i + 1) || null, missed: i + 1 < cal.today && !got.has(i + 1) })) } });
  });
  app.post('/api/calendar/open', auth, async (req, res) => {
    const cal = calendarOf(localNow(req.user.tz));
    if (!cal) fail(404, 'Pas de calendrier en ce moment');
    const n = cal.today, key = `${cal.kind}-${cal.year}-${n}`, last = n === cal.days;
    const [had] = await db.query('SELECT 1 FROM calendar_opens WHERE user_id=$1 AND key=$2', [req.user.id, key]);
    if (had) fail(409, 'Case déjà ouverte : reviens demain !');
    const owned = await ownedOf(req.user.id);
    const prize = { coins: last ? 100 : n % 6 === 0 ? 50 : [10, 15, 20, 25][crypto.randomInt(4)] };
    if (last || n % 6 === 0 || crypto.randomInt(5) === 0) {
      const st = STICKERS.filter(x => x.rare && !owned.has(`sticker-${x.id}`));
      if (st.length) { const s = st[crypto.randomInt(st.length)]; prize.sticker = { id: s.id, e: s.e, t: s.t }; }
    }
    if (last) {
      const th = UNLOCKS.filter(u => u.rare && !owned.has(u.id));
      if (th.length) { const u = th[crypto.randomInt(th.length)]; prize.unlock = { id: u.id, name: u.name }; }
    }
    const [ins] = await db.query('INSERT INTO calendar_opens(user_id, key, prize) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING key', [req.user.id, key, JSON.stringify(prize)]);
    if (!ins) fail(409, 'Case déjà ouverte : reviens demain !');
    await db.query('INSERT INTO coin_log(user_id, key, amount) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [req.user.id, `cal:${key}`, prize.coins]);
    const add = [...(prize.sticker ? [`sticker-${prize.sticker.id}`] : []), ...(prize.unlock ? [prize.unlock.id] : [])];
    if (add.length) await addOwned(req.user.id, add);
    res.json({ n, prize, coins: await coinsOf(req.user) });
  });

  /* ---------- couple levels: Débutants → Complices → Inséparables → Légendaires ---------- */
  app.get('/api/couple/level', auth, needCouple, async (req, res) => {
    const cid = req.user.couple_id;
    const [x] = await db.query(`SELECT
        (SELECT count(*) FROM missions WHERE couple_id=$1 AND status='validated') AS missions,
        (SELECT count(*) FROM memories WHERE scope=$2) AS photos,
        (SELECT count(*) FROM dates WHERE couple_id=$1 AND status='accepted' AND at < now()) AS dates,
        (SELECT GREATEST(0, (current_date - COALESCE(together_since, created_at::date)))::int FROM couples WHERE id=$1) AS days`, [cid, `couple:${cid}`]);
    const parts = { missions: Number(x.missions) * 20, photos: Number(x.photos) * 10, dates: Number(x.dates) * 25, days: Math.min(Number(x.days) || 0, 3650) };
    const xp = Object.values(parts).reduce((a, b) => a + b, 0);
    res.json({ level: levelOf(xp), parts, levels: LEVELS });
  });

  /* ---------- our important dates (a couple, or two friends): reminded the day before and on the day, every year ---------- */
  const mapPD = d => ({ id: d.id, title: d.title, md: d.md, year: d.year || null, emoji: d.emoji || '', by: d.by_user });
  app.get('/api/our-dates', auth, async (req, res) => {
    const { pair } = await pairWith(req.user, String(req.query.with || ''));
    res.json({ dates: (await db.query('SELECT * FROM pair_dates WHERE pair_id=$1 ORDER BY md', [pair])).map(mapPD) });
  });
  app.post('/api/our-dates', auth, async (req, res) => {
    const b = req.body || {};
    const { o, pair } = await pairWith(req.user, String(b.with || ''));
    const title = text(b.title, 'Le nom de la date', 2, 40);
    const md = String(b.md || '');
    const [mo, da] = md.split('-').map(Number);
    if (!/^\d{2}-\d{2}$/.test(md) || mo < 1 || mo > 12 || da < 1 || da > [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1]) fail(400, 'Date invalide');
    const year = b.year == null || b.year === '' ? null : Number(b.year);
    if (year != null && (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear())) fail(400, 'Année invalide');
    const [{ n }] = await db.query('SELECT count(*)::int AS n FROM pair_dates WHERE pair_id=$1', [pair]);
    if (n >= 50) fail(409, '50 dates au maximum');
    const [d] = await db.query('INSERT INTO pair_dates(id, pair_id, title, md, year, emoji, by_user) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
      [crypto.randomUUID(), pair, title, md, year, String(b.emoji || '').slice(0, 8), req.user.id]);
    notifyUsers([o.id], { kind: 'our_dates', by: req.user.id }, { title: `📅 ${req.user.name} a noté une date`, body: `${d.emoji ? `${d.emoji} ` : ''}${title}` });
    res.status(201).json(mapPD(d));
  });
  app.delete('/api/our-dates/:id', auth, async (req, res) => {
    const [d] = await db.query('SELECT * FROM pair_dates WHERE id=$1', [String(req.params.id)]);
    if (!d) fail(404, 'Date introuvable');
    const others = othersOf(req.user, d.pair_id);
    if (others ? !d.pair_id.split(':').includes(req.user.id) : d.pair_id !== req.user.couple_id) fail(404, 'Date introuvable');
    await db.query('DELETE FROM pair_dates WHERE id=$1', [d.id]);
    res.json({ ok: true });
  });
  async function runOurDates(now = new Date()) {
    let sent = 0;
    for (const d of await db.query('SELECT * FROM pair_dates')) {
      const ids = d.pair_id.startsWith('f:') ? d.pair_id.slice(2).split(':') : (await db.query('SELECT id FROM users WHERE couple_id=$1', [d.pair_id])).map(r => r.id);
      const users = ids.length ? await db.query('SELECT id, tz FROM users WHERE id = ANY($1)', [ids]) : [];
      for (const u of users) {
        const l = localNow(u.tz, now);
        if (l.getHours() < 9) continue;
        const [mo, da] = d.md.split('-').map(Number);
        let t = new Date(l.getFullYear(), mo - 1, da);
        if (t.getMonth() !== mo - 1) t = new Date(l.getFullYear(), 1, 28); // 29 February on other years
        const days = Math.round((t - new Date(l.getFullYear(), l.getMonth(), l.getDate())) / 864e5);
        const stage = days === 1 ? 'j1' : days === 0 ? 'j0' : null;
        if (!stage) continue;
        const [first] = await db.query(`INSERT INTO settings(key,value) VALUES($1,'1') ON CONFLICT (key) DO NOTHING RETURNING key`, [`od:${d.id}:${u.id}:${l.getFullYear()}:${stage}`]);
        if (!first) continue;
        const yrs = d.year ? l.getFullYear() - d.year : null;
        notifyUsers([u.id], { kind: 'our_dates', by: 'loove' }, {
          title: `${d.emoji || '📅'} ${d.title} ${stage === 'j1' ? 'demain' : 'aujourd\'hui'}`,
          body: yrs > 0 ? `${yrs} an${yrs > 1 ? 's' : ''} déjà. Une petite attention ?` : 'Une petite attention pour marquer le coup ?' });
        sent++;
      }
    }
    return sent;
  }
  app.locals.runOurDates = runOurDates;
  /** « Nos dates » put aside: each one becomes a shared, yearly date of « Mes dates », once (deleting it there is final) */
  async function moveOurDates() {
    let moved = 0;
    for (const d of await db.query(`SELECT p.* FROM pair_dates p WHERE NOT EXISTS (SELECT 1 FROM settings s WHERE s.key = 'odm:' || p.id)`)) {
      const ids = d.pair_id.startsWith('f:') ? d.pair_id.slice(2).split(':') : (await db.query('SELECT id FROM users WHERE couple_id=$1', [d.pair_id])).map(r => r.id);
      const users = ids.length ? await db.query('SELECT id, tz FROM users WHERE id = ANY($1)', [ids]) : [];
      const own = users.find(u => u.id === d.by_user) || users[0];
      if (!own) continue;
      const y = d.year || new Date().getFullYear(), day = validDay(`${y}-${d.md}`) ? `${y}-${d.md}` : `${y - (y % 4)}-${d.md}`; // 29 February
      if (!validDay(day)) continue;
      await db.tx(async q => {
        const [first] = await q(`INSERT INTO settings(key,value) VALUES($1,'1') ON CONFLICT (key) DO NOTHING RETURNING key`, [`odm:${d.id}`]);
        if (!first) return;
        await q(`INSERT INTO agenda(id,user_id,title,note,emoji,day,time,tz,repeat,alerts) VALUES($1,$2,$3,'',$4,$5,NULL,$6,'year','d1,d0') ON CONFLICT (id) DO NOTHING`, [`od-${d.id}`, own.id, d.title, d.emoji || '📅', day, own.tz]);
        for (const u of users) if (u.id !== own.id) await q('INSERT INTO agenda_people(event_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [`od-${d.id}`, u.id]);
        moved++;
      });
    }
    if (moved) logger.log?.(`« Nos dates » : ${moved} copiée(s) dans « Mes dates »`);
    return moved;
  }
  app.locals.moveOurDates = moveOurDates;
  if (!shows('nosdates') && !process.env.NODE_TEST_CONTEXT) setTimeout(() => moveOurDates().catch(e => logger.warn?.(`dates: ${e.message}`)), 4000).unref();

  /* ---------- « Mes dates »: appointments with reminders, kept for me or shared (everyone in it is reminded) ---------- */
  const agendaOut = async (rows, viewer) => {
    if (!rows.length) return [];
    const ppl = await db.query('SELECT p.event_id, u.id, u.name FROM agenda_people p JOIN users u ON u.id=p.user_id WHERE p.event_id = ANY($1) ORDER BY u.name', [rows.map(r => r.id)]);
    const owners = new Map((await db.query('SELECT id, name FROM users WHERE id = ANY($1)', [[...new Set(rows.map(r => r.user_id))]])).map(u => [u.id, u.name]));
    const nicks = new Map((await db.query('SELECT target, name FROM nicknames WHERE owner=$1', [viewer.id])).map(r => [r.target, r.name]));
    const now = Date.now();
    return rows.map(r => {
      const ev = { day: r.day, repeat: r.repeat }, today = wallIn(now, r.tz).day;
      let day = nextDay(ev, today);
      if (day && r.time && instant(day, r.time, r.tz) < now - 36e5) day = nextDay(ev, addDays(day, 1)); // started over an hour ago: the next one
      const at = r.time ? new Date(instant(day || r.day, r.time, r.tz)).toISOString() : null;
      return { id: r.id, title: r.title, note: r.note, emoji: r.emoji, day: r.day, time: r.time, tz: r.tz, repeat: r.repeat, alerts: r.alerts ? r.alerts.split(',') : [],
        next: day || r.day, at, past: !day, mine: r.user_id === viewer.id, by: { id: r.user_id, name: nicks.get(r.user_id) || owners.get(r.user_id) || '' },
        people: ppl.filter(p => p.event_id === r.id).map(p => ({ id: p.id, name: nicks.get(p.id) || p.name })) };
    }).sort((a, b) => (a.at || `${a.next}T00:00`).localeCompare(b.at || `${b.next}T00:00`));
  };
  const agendaFor = async user => {
    const mine = await db.query('SELECT * FROM agenda WHERE user_id=$1', [user.id]);
    const shared = await db.query('SELECT a.* FROM agenda a JOIN agenda_people p ON p.event_id=a.id WHERE p.user_id=$1', [user.id]);
    const ok = new Map();
    for (const id of new Set(shared.map(r => r.user_id))) ok.set(id, !!(await canReach(user, id))); // no longer friends: no longer shared
    return agendaOut([...mine, ...shared.filter(r => ok.get(r.user_id))], user);
  };
  const agendaBody = async (user, b) => {
    const title = text(b.title, 'Le nom de la date', 2, 60), note = optText(b.note, 'Note', 300) || '';
    if (!validDay(b.day)) fail(400, 'Date invalide');
    const time = b.time == null || b.time === '' ? null : validTime(b.time) ? b.time : fail(400, 'Heure invalide');
    const repeat = b.repeat || '';
    if (!Object.hasOwn(REPEATS, repeat)) fail(400, 'Répétition inconnue');
    const y = Number(b.day.slice(0, 4)), today = wallIn(Date.now(), user.tz).day;
    if (y < 1900 || y > Number(today.slice(0, 4)) + 20) fail(400, 'Date invalide');
    const alerts = ALERTS.filter(a => Array.isArray(b.alerts) && b.alerts.includes(a.k) && (time || a.days != null)).map(a => a.k).join(',');
    const people = [];
    for (const id of [...new Set((Array.isArray(b.people) ? b.people : []).map(String))].slice(0, 30)) { const o = await canReach(user, id); if (!o) fail(404, 'Personne introuvable'); people.push(o.id); }
    return { title, note, emoji: String(b.emoji || '').slice(0, 8), day: b.day, time, repeat, alerts, people, today };
  };
  const agendaWhen = e => { const day = nextDay(e, wallIn(Date.now(), e.tz).day) || e.day; const [y, m, d] = day.split('-'); return `${d}/${m}/${y}${e.time ? `, ${e.time}` : ''}`; };
  app.get('/api/agenda', auth, async (req, res) => res.json({ dates: await agendaFor(req.user) }));
  app.post('/api/agenda', auth, async (req, res) => {
    const e = await agendaBody(req.user, req.body || {});
    if (!e.repeat && e.day < e.today) fail(400, 'Cette date est déjà passée');
    const [{ n }] = await db.query('SELECT count(*)::int AS n FROM agenda WHERE user_id=$1', [req.user.id]);
    if (n >= 300) fail(409, '300 dates au maximum : supprime les anciennes');
    const id = crypto.randomUUID(), tz = req.user.tz || null;
    await db.tx(async q => {
      await q('INSERT INTO agenda(id,user_id,title,note,emoji,day,time,tz,repeat,alerts) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [id, req.user.id, e.title, e.note, e.emoji, e.day, e.time, tz, e.repeat, e.alerts]);
      for (const p of e.people) await q('INSERT INTO agenda_people(event_id,user_id) VALUES($1,$2)', [id, p]);
    });
    if (e.people.length) notifyUsers(e.people, { kind: 'agenda', id, by: req.user.id }, { title: `📅 ${req.user.name} partage une date avec toi`, body: `${e.title} · ${agendaWhen({ ...e, tz })}` });
    res.status(201).json({ dates: await agendaFor(req.user), id });
  });
  app.put('/api/agenda/:id', auth, async (req, res) => {
    const [old] = await db.query('SELECT * FROM agenda WHERE id=$1 AND user_id=$2', [String(req.params.id), req.user.id]);
    if (!old) fail(404, 'Date introuvable');
    const e = await agendaBody(req.user, req.body || {});
    const moved = old.day !== e.day || (old.time || null) !== e.time || old.repeat !== e.repeat;
    if (moved && !e.repeat && e.day < e.today) fail(400, 'Cette date est déjà passée');
    const tz = moved ? req.user.tz || old.tz : old.tz; // reading it from another country doesn't move it
    const had = new Set((await db.query('SELECT user_id FROM agenda_people WHERE event_id=$1', [old.id])).map(r => r.user_id));
    await db.tx(async q => {
      await q('UPDATE agenda SET title=$2,note=$3,emoji=$4,day=$5,time=$6,tz=$7,repeat=$8,alerts=$9,changed_at=CASE WHEN $10 THEN now() ELSE changed_at END WHERE id=$1',
        [old.id, e.title, e.note, e.emoji, e.day, e.time, tz, e.repeat, e.alerts, moved || old.alerts !== e.alerts]);
      if (moved) await q('DELETE FROM agenda_sent WHERE event_id=$1', [old.id]);
      await q('DELETE FROM agenda_people WHERE event_id=$1 AND NOT (user_id = ANY($2))', [old.id, e.people]);
      for (const p of e.people) await q('INSERT INTO agenda_people(event_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [old.id, p]);
    });
    const added = e.people.filter(p => !had.has(p)), kept = e.people.filter(p => had.has(p)), gone = [...had].filter(p => !e.people.includes(p));
    const body = `${e.title} · ${agendaWhen({ ...e, tz })}`;
    if (added.length) notifyUsers(added, { kind: 'agenda', id: old.id, by: req.user.id }, { title: `📅 ${req.user.name} partage une date avec toi`, body });
    if (kept.length) notifyUsers(kept, { kind: 'agenda', id: old.id, by: req.user.id }, moved ? { title: `📅 ${req.user.name} a déplacé une date`, body } : null);
    if (gone.length) notifyUsers(gone, { kind: 'agenda', id: old.id, by: req.user.id }, null);
    res.json({ dates: await agendaFor(req.user), id: old.id });
  });
  // mine: deleted for everyone; shared with me: only taken off my list
  app.delete('/api/agenda/:id', auth, async (req, res) => {
    const id = String(req.params.id);
    const [own] = await db.query('SELECT * FROM agenda WHERE id=$1 AND user_id=$2', [id, req.user.id]);
    if (own) {
      const ppl = (await db.query('SELECT user_id FROM agenda_people WHERE event_id=$1', [id])).map(r => r.user_id);
      const [left] = await agendaOut([own], req.user);
      await db.query('DELETE FROM agenda WHERE id=$1', [id]);
      if (ppl.length) notifyUsers(ppl, { kind: 'agenda', id, by: req.user.id }, left.past ? null : { title: `📅 ${req.user.name} a annulé une date`, body: `${own.title} · ${agendaWhen(own)}` });
    } else {
      const [p] = await db.query('DELETE FROM agenda_people WHERE event_id=$1 AND user_id=$2 RETURNING event_id', [id, req.user.id]);
      if (!p) fail(404, 'Date introuvable');
      const [ev] = await db.query('SELECT user_id FROM agenda WHERE id=$1', [id]);
      if (ev) notifyUsers([ev.user_id], { kind: 'agenda', id, by: req.user.id }, null);
    }
    res.json({ dates: await agendaFor(req.user) });
  });
  async function runAgenda(now = Date.now()) {
    let sent = 0;
    const low = addDays(wallIn(now, 'UTC').day, -2), high = addDays(wallIn(now, 'UTC').day, 9);
    const rows = await db.query(`SELECT * FROM agenda WHERE alerts <> '' AND day <= $2 AND (repeat <> '' OR day >= $1)`, [low, high]);
    for (const r of rows) {
      const who = await db.query(`SELECT u.id, u.tz, u.couple_id, $2::timestamptz AS since FROM users u WHERE u.id=$1
        UNION ALL SELECT u.id, u.tz, u.couple_id, GREATEST(p.at, $2::timestamptz) FROM agenda_people p JOIN users u ON u.id=p.user_id WHERE p.event_id=$3`, [r.user_id, r.changed_at, r.id]);
      const ev = { day: r.day, time: r.time, tz: r.tz, repeat: r.repeat, alerts: r.alerts.split(',') };
      for (const u of who) {
        const list = dueAlerts(ev, u.tz, now, new Date(u.since).getTime());
        if (!list.length || (u.id !== r.user_id && !(await canReach(u, r.user_id)))) continue;
        for (const due of list) {
          let fresh = 0; // several at once after a pause of the server: one notification
          for (const k of due.keys) fresh += (await db.query('INSERT INTO agenda_sent(event_id,user_id,occ,k) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING k', [r.id, u.id, due.occ, k])).length;
          if (!fresh) continue;
          const title = `${r.emoji || '⏰'} ${r.title}`;
          notifyUsers([u.id], { kind: 'agenda_due', id: r.id, by: 'loove', title, body: due.body }, { title, body: due.body });
          sent++;
        }
      }
    }
    return sent;
  }
  app.locals.runAgenda = runAgenda;

  /* ---------- « petites attentions »: nothing sent to my partner for 5 days → a gentle nudge (11:00–20:00, once every 5 days) ---------- */
  async function runAttention(now = new Date()) {
    let sent = 0;
    const couples = await db.query(`SELECT c.id FROM couples c WHERE c.created_at < now() - interval '5 days' AND (SELECT count(*) FROM users WHERE couple_id=c.id) = 2`);
    for (const c of couples) {
      const members = await db.query('SELECT id, name, tz FROM users WHERE couple_id=$1', [c.id]);
      for (const u of members) {
        const other = members.find(m => m.id !== u.id);
        const l = localNow(u.tz, now);
        if (l.getHours() < 11 || l.getHours() >= 20) continue;
        const [x] = await db.query(`SELECT GREATEST(
            (SELECT max(created_at) FROM messages WHERE conv=$2 AND from_user=$1),
            (SELECT max(created_at) FROM missions WHERE from_user=$1 AND to_user=$3),
            (SELECT max(at) FROM thinks WHERE from_user=$1 AND to_user=$3)) AS last`, [u.id, `couple:${c.id}`, other.id]);
        if (x.last && new Date(x.last) > new Date(now - 5 * 864e5)) continue;
        const [recent] = await db.query(`SELECT 1 FROM memory_pings WHERE user_id=$1 AND kind='attention' AND day > $2::date - 5`, [u.id, dayOfTz(u.tz, now)]);
        if (recent) continue;
        await db.query(`INSERT INTO memory_pings(user_id, day, kind) VALUES($1,$2,'attention') ON CONFLICT DO NOTHING`, [u.id, dayOfTz(u.tz, now)]);
        notifyUsers([u.id], { kind: 'attention', by: other.id }, { title: `💌 Une petite attention pour ${other.name} ?`, body: 'Un mot doux, une mission ou une pensée : ça fait plaisir.', url: '/?chat=1' });
        sent++;
      }
    }
    return sent;
  }
  app.locals.runAttention = runAttention;

  /* ---------- the welcome gift: a newcomer who joins someone gets a rare sticker and a first mission idea ---------- */
  // sponsorship: whoever brings a newcomer gets a booster too (up to 30), and a legendary card at the 3rd and the 10th
  const REF_MAX = 30, REF_LEGEND = [3, 10];
  async function rewardSponsor(byId, newcomer) {
    const [m] = await db.query('INSERT INTO collection_marks(user_id, mark) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [byId, `ref:${newcomer.id}`]);
    if (!m) return null;
    const [{ n }] = await db.query("SELECT count(*)::int AS n FROM collection_marks WHERE user_id=$1 AND mark LIKE 'ref:%'", [byId]);
    if (n > REF_MAX) return null;
    await db.query('UPDATE users SET boosters_extra=boosters_extra+1 WHERE id=$1', [byId]);
    let legend = null;
    if (REF_LEGEND.includes(n)) { const p = drawCard('legendaire', 'futur'); await giveCard(byId, p.id, false); legend = { id: p.id, name: p.name }; }
    notifyUsers([byId], { kind: 'sponsor', by: newcomer.id, n }, legend
      ? { title: `🏆 ${n} amis venus grâce à toi !`, body: `Carte légendaire offerte : ${legend.name}, et un booster en plus` }
      : { title: `🎁 ${newcomer.name} a rejoint Balisou grâce à toi`, body: 'Un booster offert : ouvre-le dans ta collection' });
    return { n, legend };
  }
  async function giveWelcome(user, byName, byId = null) {
    const [u] = await db.query('SELECT welcome, created_at FROM users WHERE id=$1', [user.id]);
    if (!u || u.welcome || Date.now() - new Date(u.created_at) > 3 * 864e5) return null;
    const owned = await ownedOf(user.id);
    const left = STICKERS.filter(x => x.rare && !owned.has(`sticker-${x.id}`));
    const st = left.length ? left[crypto.randomInt(left.length)] : null;
    const gift = { by: byName, booster: 1, sticker: st ? { id: st.id, e: st.e, t: st.t } : null, mission: WHEEL_MISSIONS[crypto.randomInt(WHEEL_MISSIONS.length)], seen: false };
    const [ok] = await db.query('UPDATE users SET welcome=$2 WHERE id=$1 AND welcome IS NULL RETURNING id', [user.id, JSON.stringify(gift)]);
    if (!ok) return null;
    if (st) await addOwned(user.id, [`sticker-${st.id}`]);
    // a first booster for the newcomer, and one for whoever brought them
    await db.query('UPDATE users SET boosters_extra=boosters_extra+1 WHERE id=$1', [user.id]);
    if (byId && byId !== user.id) await rewardSponsor(byId, user).catch(e => logger.warn?.(`parrainage : ${e.message}`));
    return gift;
  }
  app.get('/api/welcome', auth, async (req, res) => {
    const [u] = await db.query('SELECT welcome FROM users WHERE id=$1', [req.user.id]);
    const g = u?.welcome ? JSON.parse(u.welcome) : null;
    res.json({ gift: g && !g.seen ? g : null });
  });
  app.post('/api/welcome/seen', auth, async (req, res) => {
    const [u] = await db.query('SELECT welcome FROM users WHERE id=$1', [req.user.id]);
    if (u?.welcome) await db.query('UPDATE users SET welcome=$2 WHERE id=$1', [req.user.id, JSON.stringify({ ...JSON.parse(u.welcome), seen: true })]);
    res.json({ ok: true });
  });

  /* ---------- « Viens me rejoindre »: my position for 30 minutes, for someone without Balisou ---------- */
  app.post('/api/join-link', auth, async (req, res) => {
    if (minorOf(req.user)) fail(403, 'Le partage de position par lien est réservé aux 16 ans et plus');
    const [u] = await db.query('SELECT loc_lat, loc_at, paused_until FROM users WHERE id=$1', [req.user.id]);
    if (pausedNow(u)) fail(409, 'Tu es en mode pause : réactive ta position d\'abord');
    if (u.loc_lat == null || !u.loc_at || Date.now() - new Date(u.loc_at) > 30 * 60_000) fail(409, 'Active ta position pour partager où tu es');
    const minutes = [15, 30, 60].includes(Number(req.body?.minutes)) ? Number(req.body.minutes) : 30;
    const token = token22(), until = new Date(Date.now() + minutes * 60_000);
    await db.query('DELETE FROM join_links WHERE until < now()');
    await db.query('INSERT INTO join_links(token, user_id, until) VALUES($1,$2,$3)', [token, req.user.id, until]);
    res.status(201).json({ url: `/viens/${token}`, until: until.toISOString() });
  });
  app.delete('/api/join-link', auth, async (req, res) => {
    await db.query('DELETE FROM join_links WHERE user_id=$1', [req.user.id]);
    res.json({ ok: true });
  });
  app.get('/api/public/join/:token', publicLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const [l] = await db.query('SELECT j.until, u.name, u.loc_lat, u.loc_lng, u.loc_at, u.paused_until, u.share_loc FROM join_links j JOIN users u ON u.id=j.user_id WHERE j.token=$1', [String(req.params.token).slice(0, 64)]);
    if (!l || new Date(l.until) < new Date()) return res.status(404).json({ status: 'expired' });
    if (pausedNow(l) || !l.share_loc) return res.json({ status: 'paused', name: l.name });
    res.json({ status: 'active', name: l.name, lat: l.loc_lat, lng: l.loc_lng, at: iso(l.loc_at), until: iso(l.until) });
  });
  app.get('/viens.js', (req, res) => { res.setHeader('Content-Type', 'text/javascript; charset=utf-8'); res.setHeader('Cache-Control', 'public, max-age=300'); res.end(joinScript()); });
  app.get('/viens/:token', (req, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(joinPage()); });

  /* ---------- moving to a new phone: a QR code valid 5 minutes, used once ---------- */
  const transferLimit = limiter({ windowMs: 60_000, max: 10 });
  app.post('/api/transfer', auth, transferLimit, async (req, res) => {
    await db.query('DELETE FROM transfer_tokens WHERE user_id=$1 OR until < now()', [req.user.id]);
    const token = crypto.randomBytes(24).toString('base64url'), until = new Date(Date.now() + 5 * 60_000);
    await db.query('INSERT INTO transfer_tokens(token, user_id, until) VALUES($1,$2,$3)', [crypto.createHash('sha256').update(token).digest('hex'), req.user.id, until]);
    res.status(201).json({ url: `/t/${token}`, until: until.toISOString() });
  });
  app.post('/api/transfer/claim', transferLimit, async (req, res) => {
    const token = String(req.body?.token || '').slice(0, 80);
    const h = crypto.createHash('sha256').update(token).digest('hex');
    const [t] = await db.query('UPDATE transfer_tokens SET used_at=now() WHERE token=$1 AND used_at IS NULL AND until > now() RETURNING user_id', [h]);
    if (!t) fail(410, 'Ce QR code a expiré ou a déjà servi : affiches-en un nouveau sur ton ancien téléphone');
    const [u] = await db.query('SELECT id, name, token_v FROM users WHERE id=$1', [t.user_id]);
    if (!u) fail(410, 'Compte introuvable');
    notifyUsers([u.id], { kind: 'transfer', by: u.id }, { title: '📱 Connexion sur un nouveau téléphone', body: 'Ton compte Balisou vient d\'être ouvert avec ton QR code.' });
    res.json({ token: sign(u), name: u.name });
  });

  /* ---------- mini-games in the chat: tic-tac-toe and rock-paper-scissors ---------- */
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const RPS = { r: 's', p: 'r', s: 'p' }; // what each one beats
  app.post('/api/messages/:id/play', auth, chatLimit, async (req, res) => {
    for (let tries = 0; tries < 3; tries++) {
      const [m] = await db.query('SELECT * FROM messages WHERE id=$1', [String(req.params.id)]);
      if (!m || !m.game) fail(404, 'Partie introuvable');
      const c = await convOf(req.user, m.conv);
      const g = JSON.parse(m.game);
      if (!g.players.includes(req.user.id)) fail(403, 'Tu ne joues pas à cette partie');
      if (g.winner) fail(409, 'La partie est finie');
      const other = g.players.find(p => p !== req.user.id);
      if (g.t === 'ttt') {
        if (g.turn !== req.user.id) fail(409, 'Ce n\'est pas ton tour');
        const cell = Number(req.body?.cell);
        if (!Number.isInteger(cell) || cell < 0 || cell > 8 || g.board[cell]) fail(400, 'Case invalide');
        g.board[cell] = req.user.id;
        const line = LINES.find(l => l.every(i => g.board[i] === req.user.id));
        if (line) { g.winner = req.user.id; g.line = line; } else if (g.board.every(Boolean)) g.winner = 'draw';
        g.turn = other;
      } else {
        const pick = String(req.body?.pick || '');
        if (!RPS[pick]) fail(400, 'Choix invalide');
        if (g.picks[req.user.id]) fail(409, 'Tu as déjà joué');
        g.picks[req.user.id] = pick;
        if (g.players.every(p => g.picks[p])) {
          const [a, b] = g.players, pa = g.picks[a], pb = g.picks[b];
          g.winner = pa === pb ? 'draw' : RPS[pa] === pb ? a : b;
        }
      }
      const [r] = await db.query('UPDATE messages SET game=$2 WHERE id=$1 AND game=$3 RETURNING *', [m.id, JSON.stringify(g), m.game]);
      if (!r) continue; // the other one played at the same moment: try again
      const msg = mapMsg(r);
      const ev = { kind: 'message_game', by: req.user.id, conv: c.conv, id: m.id, message: msg };
      const name = g.t === 'ttt' ? 'Morpion' : 'Pierre-feuille-ciseaux';
      const alert = g.winner ? { title: `🎮 ${name} : ${g.winner === 'draw' ? 'match nul !' : g.winner === req.user.id ? `${req.user.name} a gagné` : 'tu as gagné 🏆'}`, body: 'Une revanche ?' }
        : g.t === 'ttt' ? { title: `🎮 ${req.user.name} a joué`, body: 'À toi de jouer au morpion !' } : { title: `🎮 ${req.user.name} a choisi`, body: 'À toi : pierre, feuille ou ciseaux ?' };
      if (c.kind === 'couple') notify(c.coupleId, ev); else notifyUsers(c.ids, ev);
      notifyUsers([other], { kind: 'game_turn', by: req.user.id, conv: c.conv }, alert);
      return res.json(msg);
    }
    fail(409, 'Réessaie');
  });
  app.put('/api/memories/:id/vault', auth, async (req, res) => {
    const [m] = await db.query('SELECT * FROM memories WHERE id=$1', [String(req.params.id)]);
    if (!m) fail(404, 'Souvenir introuvable');
    await convOf(req.user, m.scope);
    await db.query('UPDATE memories SET vault=$2 WHERE id=$1', [m.id, req.body?.vault === true]);
    res.json({ ok: true, vault: req.body?.vault === true });
  });

  /* ---------- birthdays: one's partner and people are reminded 7 days before, the day before and on the day (from 9 am, their time) ---------- */
  // days together as a couple, and the round ones that deserve a small party
  const daysTogether = (since, local) => { const [y, m, d] = since.split('-').map(Number); return Math.floor((Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) - Date.UTC(y, m - 1, d)) / 864e5); };
  const roundDay = n => (n > 0 && (n % 365 === 0 ? `${n / 365} an${n / 365 > 1 ? 's' : ''}` : (n % 100 === 0 && n <= 1000) || n === 50 || n % 1000 === 0 ? `${n} jours` : null));
  // once a day after 10:00: « Il y a 1 an… » (a story of this day in my Souvenirs), and the couple's round dates
  async function runMemories(now = new Date()) {
    let sent = 0;
    const rows = await db.query(`SELECT DISTINCT s.user_id, u.tz, u.name FROM stories s JOIN users u ON u.id=s.user_id WHERE s.expires_at <= now() AND s.created_at < now() - interval '300 days'`);
    for (const u of rows) {
      const local = localNow(u.tz, now);
      if (local.getHours() < 10) continue;
      const md = `${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
      const mine = (await db.query(`SELECT created_at FROM stories WHERE user_id=$1 AND expires_at <= now() AND created_at < now() - interval '300 days'`, [u.user_id]))
        .map(r => localNow(u.tz, new Date(r.created_at))).filter(d => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === md && d.getFullYear() < local.getFullYear());
      if (!mine.length) continue;
      const day = `${local.getFullYear()}-${md}`;
      const [first] = await db.query(`INSERT INTO memory_pings(user_id, day, kind) VALUES($1,$2,'memory') ON CONFLICT DO NOTHING RETURNING day`, [u.user_id, day]);
      if (!first) continue;
      const years = local.getFullYear() - Math.max(...mine.map(d => d.getFullYear()));
      notifyUsers([u.user_id], { kind: 'souvenir', by: 'loove' }, { title: `📸 Il y a ${years} an${years > 1 ? 's' : ''}…`, body: 'Un souvenir de ce jour t\'attend dans tes stories.' });
      sent++;
    }
    const couples = await db.query(`SELECT c.id, to_char(c.together_since, 'YYYY-MM-DD') AS since, (SELECT tz FROM users WHERE couple_id=c.id LIMIT 1) AS tz FROM couples c WHERE c.together_since IS NOT NULL`);
    for (const c of couples) {
      const local = localNow(c.tz, now);
      if (local.getHours() < 9) continue;
      const n = daysTogether(c.since, local), label = roundDay(n);
      if (!label) continue;
      const [first] = await db.query(`INSERT INTO settings(key,value) VALUES($1,'1') ON CONFLICT (key) DO NOTHING RETURNING key`, [`together:${c.id}:${n}`]);
      if (!first) continue;
      notify(c.id, { kind: 'together', by: 'loove', days: n }, { title: `💞 ${label} ensemble !`, body: 'Une belle date à fêter : offrez-vous un moment rien qu\'à vous.' });
      sent++;
    }
    return sent;
  }
  app.locals.runMemories = runMemories;
  async function runBirthdays(now = new Date()) {
    const users = await db.query('SELECT id, name, couple_id, tz, birth_date FROM users WHERE birth_date IS NOT NULL');
    let sent = 0;
    for (const u of users) {
      const local = localNow(u.tz, now);
      if (local.getHours() < 9) continue;
      const n = daysToBirthday(u.birth_date, local);
      const stage = n === 7 ? 'j7' : n === 1 ? 'j1' : n === 0 ? 'j0' : null;
      if (!stage) continue;
      const year = new Date(local.getFullYear(), local.getMonth(), local.getDate() + n).getFullYear();
      const [first] = await db.query(`INSERT INTO settings(key,value) VALUES($1,'1') ON CONFLICT (key) DO NOTHING RETURNING key`, [`bday:${u.id}:${year}:${stage}`]);
      if (!first) continue;
      const partner = u.couple_id ? await partnerOf(db.query, u) : null;
      const ids = [...new Set([...(partner ? [partner.id] : []), ...(await relatedIds(u.id))])];
      const when = new Date(local.getFullYear(), local.getMonth(), local.getDate() + n).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
      const alert = stage === 'j7' ? { title: `🎂 Anniversaire de ${u.name} dans 7 jours`, body: `${when[0].toUpperCase()}${when.slice(1)}. Une idée de cadeau ou de surprise ?` }
        : stage === 'j1' ? { title: `🎂 Anniversaire de ${u.name} demain`, body: 'Pense à ta surprise et à ton message.' }
          : { title: `🎉 C'est l'anniversaire de ${u.name} aujourd'hui`, body: 'Souhaite-lui dans Balisou.' };
      notifyUsers(ids, { kind: 'birthday', by: u.id, stage }, alert);
      if (stage === 'j0') notifyUsers([u.id], { kind: 'birthday', by: 'loove', stage: 'me' }, { title: `Joyeux anniversaire ${u.name} 🎂`, body: 'Toute l\'équipe Balisou te souhaite une belle journée.' });
      sent++;
    }
    return sent;
  }
  app.locals.runBirthdays = runBirthdays;
  app.locals.weekStart = weekStart;
  const recapTimer = setInterval(() => {
    if (shows('scores')) runWeeklyRecap().catch(e => logger.warn?.(`recap: ${e.message}`));
    if (shows('defi')) runDailyChallenge().catch(e => logger.warn?.(`défi: ${e.message}`));
    runBirthdays().catch(e => logger.warn?.(`anniversaires: ${e.message}`));
    runMemories().catch(e => logger.warn?.(`souvenirs: ${e.message}`));
    if (shows('scores')) runStreakAlerts().catch(e => logger.warn?.(`séries: ${e.message}`));
    (shows('nosdates') ? runOurDates() : moveOurDates()).catch(e => logger.warn?.(`dates: ${e.message}`));
    runAttention().catch(e => logger.warn?.(`attentions: ${e.message}`));
  }, 5 * 60_000);
  recapTimer.unref();
  const remindTimer = setInterval(() => { runAgenda().catch(e => logger.warn?.(`agenda: ${e.message}`)); runReminders().catch(e => logger.warn?.(`reminders: ${e.message}`)); tellGolden().catch(e => logger.warn?.(`heure dorée: ${e.message}`)); }, 60_000);
  remindTimer.unref();
  const tripTimer = setInterval(() => {
    sweepTrips().catch(e => logger.warn?.(`trajets: ${e.message}`));
    sweepSos().catch(e => logger.warn?.(`sos: ${e.message}`));
  }, Number(process.env.TRIP_SWEEP_MS) || 60_000);
  tripTimer.unref();
  const runMusic = () => music.daily().catch(e => logger.warn?.(`musique: ${e.message}`));
  const musicTimer = setInterval(runMusic, 60 * 60_000); musicTimer.unref(); // once per YouTube day (music.js counts)
  if (!process.env.NODE_TEST_CONTEXT) setTimeout(runMusic, 60_000).unref();
  app.locals.stop = () => { clearInterval(musicTimer); clearInterval(remindTimer); clearInterval(recapTimer); clearInterval(tripTimer); };

  /* ---------- demo duo: a secret link logs straight into a ready-made couple (never into real accounts) ---------- */
  const REVIEW_EMAIL = 'demo@balisou.test';
  const demoLimit = limiter({ windowMs: 60_000, max: 10 });
  const sameKey = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  async function ensureDemo() {
    const emails = ['demo-a@duo-missions.test', 'demo-b@duo-missions.test'];
    return db.tx(async q => {
      let users = await q('SELECT id, email, couple_id FROM users WHERE email = ANY($1) FOR UPDATE', [emails]);
      if (users.length < 2) {
        // one of them deleted the account (Apple's reviewers try it): the new one joins the same couple
        let cid = users[0]?.couple_id;
        if (!cid) { cid = crypto.randomUUID(); await q('INSERT INTO couples(id, code) VALUES($1,$2)', [cid, newCode()]); if (users[0]) await q('UPDATE users SET couple_id=$2 WHERE id=$1', [users[0].id, cid]); }
        for (const [i, email] of emails.entries()) {
          if (users.some(u => u.email === email)) continue;
          await q('INSERT INTO users(id,email,name,pass_hash,couple_id,slot,birth_year) VALUES($1,$2,$3,$4,$5,$6,1994)',
            [crypto.randomUUID(), email, i ? 'Léa (test)' : 'Moi', await hashPassword(crypto.randomBytes(24).toString('hex')), cid, i ? 'B' : 'A']);
        }
        users = await q('SELECT id, email, couple_id FROM users WHERE email = ANY($1)', [emails]);
      }
      const a = users.find(u => u.email === emails[0]), b = users.find(u => u.email === emails[1]);
      const [{ n }] = await q('SELECT COUNT(*) AS n FROM missions WHERE couple_id=$1', [a.couple_id]);
      if (Number(n) === 0) { // sample game around Nicosia's old town
        const soon = new Date(Date.now() + 3 * 3600_000).toISOString();
        const M = [
          [b, a, 'Lui apporter un café', 'Un americano glacé, s\'il te plaît. Je suis tellement fatiguée.', 'cafe', 1, 35.1728, 33.3622, 'Rue Ledra', soon],
          [b, a, 'Récupérer son pressing', 'Le ticket est sur le frigo.', 'pressing', 1, 35.1702, 33.3655, 'Rue Onasagorou', null],
          [b, a, 'Rapporter des fleurs', '', 'romance', 1, 35.1747, 33.3601, 'Place Eleftheria', null],
          [b, a, 'Footing de 30 minutes', 'Au parc, avant le dîner.', 'sport', 1, 35.1680, 33.3700, 'Parc municipal', null],
          [a, b, 'Réserver un resto pour samedi', 'Surprends-moi !', 'sortie', 1, 35.1755, 33.3668, 'Laiki Geitonia', null],
        ];
        for (const [from, to, title, desc, cat, pts, lat, lng, addr, due] of M) {
          await q(`INSERT INTO missions(id,couple_id,from_user,to_user,title,description,category,points,lat,lng,address,due_at,pair_id)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$2)`, [crypto.randomUUID(), a.couple_id, from.id, to.id, title, desc, cat, pts, lat, lng, addr, due]);
        }
        for (const [by, title, cost] of [[b, 'Massage de 15 minutes', 4], [b, 'Tu choisis le film ce soir', 2], [a, 'Petit-déjeuner au lit', 6]]) {
          await q('INSERT INTO rewards(id,couple_id,offered_by,title,cost) VALUES($1,$2,$3,$4,$5)', [crypto.randomUUID(), a.couple_id, by.id, title, cost]);
        }
      }
      // a few words from Léa, so that the chat isn't empty
      const conv = `couple:${a.couple_id}`;
      const [{ k }] = await q('SELECT COUNT(*) AS k FROM messages WHERE conv=$1', [conv]);
      if (Number(k) === 0) {
        const say = [[b, 'Coucou ! Tu passes prendre le café en rentrant ?', 50], [a, 'Oui, je pars dans 10 minutes', 46], [b, 'Parfait, je te suis sur la carte 😍', 44]];
        for (const [who, t, min] of say) await q(`INSERT INTO messages(id,couple_id,conv,from_user,body,created_at) VALUES($1,$2,$3,$4,$5, now() - make_interval(mins => $6::int))`, [crypto.randomUUID(), a.couple_id, conv, who.id, t, min]);
      }
      return { a, b };
    });
  }
  app.get('/demo', demoLimit, async (req, res) => {
    if (!demoKey || !sameKey(req.query.key || '', demoKey)) return res.status(404).send('Page introuvable');
    const { a, b } = await ensureDemo();
    const who = req.query.as === 'lea' ? b : a;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    // the app picks the session up from the address, then wipes it from history
    res.redirect(302, `/#login=${encodeURIComponent(sign(who))}`);
  });

  /* ---------- live stream ---------- */
  // the app tells when it goes to the background or comes back (same id as its live connection)
  app.post('/api/presence', auth, async (req, res) => {
    const c = String(req.body?.c || '').slice(0, 40);
    if (!c || typeof req.body?.active !== 'boolean') return res.status(400).json({ error: 'Requête invalide' });
    if (presence.get(req.user.id)?.has(c)) await setPresence(req.user, c, req.body.active);
    res.json({ online: isOnline(req.user.id) });
  });

  app.get('/api/stream', auth, (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    const ukey = `u:${req.user.id}`;
    if (!userRoom.has(ukey)) userRoom.set(ukey, new Set());
    userRoom.get(ukey).add(res);
    const key = req.user.couple_id;
    if (key) { if (!rooms.has(key)) rooms.set(key, new Set()); rooms.get(key).add(res); }
    const connId = String(req.query.c || '').slice(0, 40) || crypto.randomUUID();
    setPresence(req.user, connId, req.query.hidden !== '1').catch(() => {});
    const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
    req.on('close', () => {
      setPresence(req.user, connId, null).catch(() => {});
      clearInterval(ping);
      const us = userRoom.get(ukey);
      if (us) { us.delete(res); if (!us.size) userRoom.delete(ukey); }
      const set = key && rooms.get(key);
      if (set) { set.delete(res); if (!set.size) rooms.delete(key); }
    });
  });

  // public settings for the app: map source and the version being served
  let build = null; // id of the interface being served, so open apps can tell they are out of date
  try { build = JSON.parse(fs.readFileSync(path.join(staticDir || '', 'build.json'), 'utf8')).build; } catch { /* dev or tests */ }
  app.get('/api/config', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    // the Street View key is a browser key (Maps Embed API only, limited to this site): it is meant to be public
    res.json({ map: { provider: 'openfreemap' }, build, streetView: process.env.GOOGLE_EMBED_KEY ? { key: process.env.GOOGLE_EMBED_KEY } : null });
  });

  // errors that happen on a phone end up in the server logs (truncated, no personal data)
  const logLimit = limiter({ windowMs: 60_000, max: 20 });
  app.post('/api/client-log', logLimit, (req, res) => {
    const b = req.body || {};
    const cut = (v, n) => String(v ?? '').slice(0, n);
    logger.warn(`[téléphone] ${JSON.stringify({ where: cut(b.where, 40), message: cut(b.message, 300), stack: cut(b.stack, 900), build: cut(b.build, 40), ua: cut(req.get('user-agent'), 180) })}`);
    let uid = null;
    try { uid = jwt.verify(String(req.get('authorization') || '').replace(/^Bearer /, ''), secret)?.sub || null; } catch { /* anonymous */ }
    recordError({ kind: 'client', place: cut(b.where, 40), message: cut(b.message, 300), stack: cut(b.stack, 1500), build: cut(b.build, 40), ua: cut(req.get('user-agent'), 180), userId: uid });
    res.status(204).end();
  });

  /* ---------- « Ajouter au calendrier »: a one-time link (10 min) to an .ics file the iPhone opens in Calendar.
     The link carries nothing about the person: a random key, kept in memory. ---------- */
  const icsLinks = new Map();
  const icsText = v => String(v ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => `\\${m}`);
  const icsTime = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  function makeIcs({ uid, title, start, minutes, where, lat, lng, note, alarmMin }) {
    const end = new Date(new Date(start).getTime() + minutes * 60_000);
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Balisou//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      `UID:${uid}@loove`, `DTSTAMP:${icsTime(new Date())}`, `DTSTART:${icsTime(start)}`, `DTEND:${icsTime(end)}`, `SUMMARY:${icsText(title)}`,
      ...(where ? [`LOCATION:${icsText(where)}`] : []), ...(lat != null && lng != null ? [`GEO:${(+lat).toFixed(6)};${(+lng).toFixed(6)}`] : []),
      ...(note ? [`DESCRIPTION:${icsText(note)}`] : []),
      ...(alarmMin ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(title)}`, `TRIGGER:-PT${alarmMin}M`, 'END:VALARM'] : []),
      'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }
  app.post('/api/calendar', auth, async (req, res) => {
    const b = req.body || {};
    let ev;
    if (b.kind === 'date') {
      const [d] = await db.query('SELECT * FROM dates WHERE id=$1 AND (from_user=$2 OR to_user=$2)', [String(b.id || ''), req.user.id]);
      if (!d || !d.at) fail(404, 'Rendez-vous introuvable');
      ev = { uid: `date-${d.id}`, title: `💘 ${d.place_name}`, start: d.at, minutes: 120, where: d.place_name, lat: d.lat, lng: d.lng, note: d.note || 'Rendez-vous Balisou', alarmMin: 60 };
    } else if (b.kind === 'mission') {
      const [m] = await db.query('SELECT * FROM missions WHERE id=$1 AND (from_user=$2 OR to_user=$2)', [String(b.id || ''), req.user.id]);
      if (!m || !m.due_at) fail(404, 'Pas de mission à échéance');
      ev = { uid: `mission-${m.id}`, title: `🎯 ${m.title}`, start: new Date(new Date(m.due_at).getTime() - 30 * 60_000), minutes: 30, where: m.address, lat: m.lat, lng: m.lng, note: m.description || 'Mission Balisou', alarmMin: 30 };
    } else fail(400, 'Que faut-il ajouter ?');
    const key = crypto.randomBytes(18).toString('base64url');
    const now = Date.now();
    for (const [k, v] of icsLinks) if (v.exp < now) icsLinks.delete(k);
    icsLinks.set(key, { body: makeIcs(ev), exp: now + 10 * 60_000, name: ev.uid });
    res.json({ url: `/calendrier/${key}.ics` });
  });
  app.get('/calendrier/:key.ics', (req, res) => {
    const it = icsLinks.get(req.params.key);
    if (!it || it.exp < Date.now()) return res.status(404).type('text/plain').send('Lien expiré : rouvre-le depuis Balisou.');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', `inline; filename="${it.name}.ics"`);
    res.type('text/calendar; charset=utf-8').send(it.body);
  });

  // privacy policy and help: public, asked by the App Store
  const legal = page => (req, res) => { res.setHeader('Cache-Control', 'public, max-age=3600'); res.type('html').send(page(process.env.SUPPORT_EMAIL || '')); };
  app.get(['/confidentialite', '/aide'], legal(privacyPage));
  app.get('/privacy', legal(privacyPageEn));
  app.get(['/conditions', '/cgu'], legal(termsPage));
  app.get('/terms', legal(termsPageEn));

  app.get('/api/health', async (req, res) => {
    await db.query('SELECT 1');
    res.json({ ok: true, db: db.kind });
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue' }));

  /* ---------- static client ---------- */
  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir, {
      index: false,
      setHeaders(res, file) {
        if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else res.setHeader('Cache-Control', 'no-cache');
      },
    }));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      // A missing file (e.g. a piece of an older version) must be a real 404: answering with the page instead
      // makes phones store a web page in place of a script, and that file then fails forever.
      if (req.path.startsWith('/assets/') || /\.[a-z0-9]{1,8}$/i.test(req.path)) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(404).type('text/plain').send('Fichier introuvable');
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  /* ---------- errors ---------- */
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Requête invalide' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Requête trop lourde' });
    logger.error(err);
    recordError({ kind: 'server', place: `${req.method} ${String(req.route?.path || req.path).slice(0, 50)}`, message: err?.message || String(err), stack: String(err?.stack || ''), userId: req.user?.id });
    res.status(500).json({ error: 'Erreur serveur, réessaie' });
  });

  return app;
}
