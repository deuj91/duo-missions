// Service worker: installable app, instant start, and lock-screen notifications.
// API calls come fresh from the server; a few read-only ones (the binder, the sagas, the events, my state) are
// also kept, per account, so the app can still be opened and the collection looked at without internet.
const CACHE = 'duo-missions-v21.0.0';
// the card paintings: their address changes when a card is painted again, so a copy on the phone is always right
const ART_CACHE = 'loove-art-1';
const ART_MAX = 1500;
// the map, kept on the phone so it still shows without internet (kept across app updates, trimmed when it grows)
const MAP_CACHE = 'loove-map-1';
const MAP_MAX = 6000;
const MAP_HOSTS = new Set(['tiles.openfreemap.org', 'server.arcgisonline.com']);
// the answers kept for offline use (always asked to the network first; the phone's copy only when it fails)
const API_CACHE = 'loove-api-1';
const OFFLINE_API = /^\/api\/(state|collection|collectors|event|card-art|titles|travel|booster|daily|trades|coins|profile)$/;
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== MAP_CACHE && k !== ART_CACHE && k !== API_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function looksRight(url, res) {
  const type = res.headers.get('content-type') || '';
  if (/\.m?js$/.test(url.pathname)) return /javascript/.test(type);
  if (/\.css$/.test(url.pathname)) return /css/.test(type);
  return !/text\/html/.test(type) || url.pathname === '/';
}

// the app can ask to forget cached files (used when a piece of the app failed to load)
self.addEventListener('message', e => {
  if (e.data?.type === 'purge') e.waitUntil(caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))));
  if (e.data?.type === 'forget-api') e.waitUntil(caches.delete(API_CACHE)); // signed out: nothing personal stays on the phone
});

/* ---------- the map without internet ----------
   Tiles, fonts and icons have versioned or fixed addresses: taken from the phone first (fast, and works offline).
   The style and the tile index change from time to time: asked to the network first, the phone's copy if it fails
   or takes more than 4 s (weak signal). Only real answers are kept (never an error or an opaque response). */
let mapPuts = 0;
async function keepMap(req, res) {
  if (!res || !res.ok || res.type === 'opaque') return;
  const c = await caches.open(MAP_CACHE);
  await c.put(req, res);
  if (++mapPuts % 100 === 0) { // trim the oldest when the phone keeps too much
    const keys = await c.keys();
    if (keys.length > MAP_MAX) await Promise.all(keys.slice(0, keys.length - MAP_MAX).map(k => c.delete(k)));
  }
}
function mapFetch(e, url) {
  const req = e.request;
  const fixed = /\.(pbf|mvt|png|jpe?g|webp)$/i.test(url.pathname) || /\/fonts\/|\/sprites?\//.test(url.pathname) || url.hostname === 'server.arcgisonline.com';
  if (fixed) {
    return caches.match(req, { cacheName: MAP_CACHE }).then(hit => hit || fetch(req).then(res => {
      e.waitUntil(keepMap(req, res.clone()).catch(() => {}));
      return res;
    }));
  }
  const net = fetch(req).then(res => { e.waitUntil(keepMap(req, res.clone()).catch(() => {})); return res; });
  return Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))])
    .catch(() => caches.match(req, { cacheName: MAP_CACHE }).then(hit => hit || net));
}

// a painting: from the phone at once when it is there, else from the server (then kept)
let artCount = 0;
async function artFetch(e, req) {
  const c = await caches.open(ART_CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    e.waitUntil(c.put(req, res.clone()).then(async () => {
      if (++artCount % 100) return;
      const keys = await c.keys();
      for (const k of keys.slice(0, Math.max(0, keys.length - ART_MAX))) await c.delete(k);
    }).catch(() => {}));
  }
  return res;
}

// one copy per account: the key carries a short fingerprint of the sign-in (never the token itself)
async function whoKey(req) {
  const auth = req.headers.get('authorization') || '';
  if (!auth) return 'anon';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(auth));
  return [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function apiFetch(e, req, url) {
  const key = `${url.origin}${url.pathname}?${url.searchParams.toString()}&__who=${await whoKey(req)}`;
  try {
    const res = await fetch(req);
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(API_CACHE).then(c => c.put(key, copy)).catch(() => {})); }
    return res;
  } catch (err) {
    const hit = await caches.match(key, { cacheName: API_CACHE });
    if (!hit) throw err;
    // tell the app this is the last saved copy (it shows « hors ligne »)
    const h = new Headers(hit.headers); h.set('x-loove-offline', '1');
    return new Response(await hit.blob(), { status: 200, headers: h });
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'GET' && url.origin === self.location.origin && OFFLINE_API.test(url.pathname)) { e.respondWith(apiFetch(e, req, url)); return; }
  if (req.method === 'GET' && MAP_HOSTS.has(url.hostname)) { e.respondWith(mapFetch(e, url)); return; }
  if (req.method === 'GET' && url.origin === self.location.origin && url.pathname.startsWith('/api/card-art/') && url.searchParams.has('v')) { e.respondWith(artFetch(e, req)); return; }
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    if (/^\/(demo|suivi|confidentialite|aide|privacy|calendrier)/.test(url.pathname)) return; // server pages (login links, shared trips, privacy)
    // The app opens from the phone at once if the server is slow (a free server can take a minute to wake up);
    // the fresh page is fetched in the background and used next time.
    e.respondWith((async () => {
      const cached = await caches.match('/');
      // Only our own page is kept or shown over the cached one. A free host shows its own "application loading"
      // page while the server wakes up: never store it, and never prefer it to the app already on the phone.
      const net = fetch(req).then(res => {
        const ours = res.ok && (res.headers.get('x-balisou') || res.headers.get('x-loove')) === '1' && /text\/html/.test(res.headers.get('content-type') || '');
        if (ours) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('/', copy)); return res; }
        if (cached) throw new Error('not our page');
        return res;
      });
      if (!cached) return net.catch(() => Response.error());
      e.waitUntil(net.catch(() => {}));
      return Promise.race([net.catch(() => cached), new Promise(r => setTimeout(() => r(cached), 1500))]);
    })());
    return;
  }
  if (url.pathname.startsWith('/assets/') || SHELL.includes(url.pathname)) {
    e.respondWith(
      caches.match(req).then(hit => (hit && looksRight(url, hit) ? hit : fetch(req).then(res => {
        // keep only the real thing: never a web page stored in place of a script or a style sheet
        if (res.ok && looksRight(url, res)) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }))),
    );
  }
});

/* ---------- lock-screen notifications ---------- */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const title = d.title || 'Balisou';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: d.kind === 'place_alert' ? 'place' : d.kind === 'message' ? 'chat' : d.id ? `m-${d.id}` : d.kind || 'duo',
    renotify: true,
    ...(d.kind === 'sos' ? { requireInteraction: true, vibrate: [500, 200, 500, 200, 500, 200, 900] } : {}),
    data: { id: d.id || null, kind: d.kind || null, place: d.place || null, conv: d.conv || null },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { id, kind, place, conv } = e.notification.data || {};
  const url = kind === 'think' ? '/' : kind === 'recap' ? '/?recap=1' : kind === 'ask_home' ? '/?home=1' : kind === 'agenda' || kind === 'agenda_due' ? '/?agenda=1' : kind === 'message' ? `/?chat=1${conv ? `&conv=${encodeURIComponent(conv)}` : ''}` : kind === 'place_alert' && place ? `/?pl=${encodeURIComponent(JSON.stringify(place))}`
    : id && (String(kind || '').startsWith('mission') || kind === 'reminder') ? `/?m=${encodeURIComponent(id)}` : '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) {
      if ('focus' in c) { c.postMessage({ type: 'open', id, kind, place, conv }); return c.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
