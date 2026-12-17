// Service worker: installable app, instant start, and lock-screen notifications.
// API calls are never cached: missions always come fresh from the server.
const CACHE = 'duo-missions-v5.4.0';
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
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
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    if (url.pathname.startsWith('/demo')) return; // secret login links always go to the server
    // The app opens from the phone at once if the server is slow (a free server can take a minute to wake up);
    // the fresh page is fetched in the background and used next time.
    e.respondWith((async () => {
      const cached = await caches.match('/');
      // Only our own page is kept or shown over the cached one. A free host shows its own "application loading"
      // page while the server wakes up: never store it, and never prefer it to the app already on the phone.
      const net = fetch(req).then(res => {
        const ours = res.ok && res.headers.get('x-loove') === '1' && /text\/html/.test(res.headers.get('content-type') || '');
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
  const title = d.title || 'Loove';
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
  const url = kind === 'message' ? `/?chat=1${conv ? `&conv=${encodeURIComponent(conv)}` : ''}` : kind === 'place_alert' && place ? `/?pl=${encodeURIComponent(JSON.stringify(place))}`
    : id && (String(kind || '').startsWith('mission') || kind === 'reminder') ? `/?m=${encodeURIComponent(id)}` : '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) {
      if ('focus' in c) { c.postMessage({ type: 'open', id, kind, place, conv }); return c.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
