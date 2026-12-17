// "Bonnes adresses": bars, cafés, restaurants, shops… drawn as game-style icons on the vector map.
// They come from the same map tiles as the streets (OpenStreetMap data via OpenFreeMap): nothing extra to download,
// no key, and they follow the user wherever they are. Places that matter most (OSM "rank") win when icons collide.

const STROKE = 'stroke';
export const PLACE_TYPES = {
  bar: { label: 'Bar', color: '#a855f7', mission: 'sortie', title: n => `Boire un verre au ${n}`, path: 'M5 4h14l-7 8zM12 12v7M8 20h8M15.5 4 18 1.5', mode: STROKE },
  cafe: { label: 'Café', color: '#c2783c', mission: 'cafe', title: n => `Me ramener un café de ${n}`, path: 'M4 9h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2.5M8 3.5v2.5M12 3.5v2.5', mode: STROKE },
  restaurant: { label: 'Restaurant', color: '#f26b2a', mission: 'sortie', title: n => `Réserver une table au ${n}`, path: 'M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2.2 1-3.5 4-3.5 8H17', mode: STROKE },
  fastfood: { label: 'Snack', color: '#e8a10c', mission: 'surprise', title: n => `Me ramener à manger de ${n}`, path: 'M4 11a8 6 0 0 1 16 0zM3.5 14h17M5 17h14v1a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z', mode: STROKE },
  icecream: { label: 'Glacier', color: '#ec4899', mission: 'surprise', title: n => `Une glace de chez ${n}`, path: 'M7.5 10a4.5 4.5 0 0 1 9 0zM7 10l5 11 5-11', mode: STROKE },
  clothes: { label: 'Vêtements', color: '#0ea5e9', mission: 'courses', title: n => `M'acheter un pull chez ${n}`, path: 'M8.5 3.5 3 6.5l2 4.5 3-1.2V20.5h8V9.8l3 1.2 2-4.5-5.5-3a3.5 3.5 0 0 1-7 0z', mode: STROKE },
  grocery: { label: 'Supermarché', color: '#22a55b', mission: 'courses', title: n => `Faire les courses à ${n}`, path: 'M2.5 4h2.5l2.2 11h11l2-8H6M9 19.5h.01M17 19.5h.01', mode: STROKE },
  pharmacy: { label: 'Pharmacie', color: '#16a34a', mission: 'courses', title: n => `Passer à la ${n}`, path: 'M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z', mode: 'fill' },
  florist: { label: 'Fleuriste', color: '#e11d74', mission: 'romance', title: n => `M'offrir des fleurs de ${n}`, path: 'M12 13v8M12 21c-3 0-5-2-5-4 2.5 0 5 1.5 5 4zM12 3a2.5 2.5 0 0 1 2.4 3.2 2.5 2.5 0 1 1-1.3 4.6 2.5 2.5 0 1 1-2.2 0 2.5 2.5 0 1 1-1.3-4.6A2.5 2.5 0 0 1 12 3z', mode: STROKE },
  other: { label: 'Lieu', color: '#475569', mission: 'courses', title: n => `Passer à ${n}`, path: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', mode: STROKE },
  cinema: { label: 'Cinéma', color: '#6366f1', mission: 'sortie', title: n => `Une séance au ${n}`, path: 'M3.5 9h17v11h-17zM3.5 9l15.5-4.5.9 3M8 9l2.5-4M13.5 7.5l2.5-3.5', mode: STROKE },
};

// OpenMapTiles "poi" layer → one of the types above ('' = not shown)
const sub = ['coalesce', ['get', 'subclass'], ''];
const cls = ['coalesce', ['get', 'class'], ''];
export const PLACE_TYPE_EXPR = ['case',
  ['in', sub, ['literal', ['bar', 'pub', 'biergarten', 'nightclub']]], 'bar',
  ['==', cls, 'bar'], 'bar',
  ['==', cls, 'cafe'], 'cafe',
  ['==', cls, 'restaurant'], 'restaurant',
  ['==', cls, 'fast_food'], 'fastfood',
  ['==', cls, 'ice_cream'], 'icecream',
  ['in', sub, ['literal', ['clothes', 'shoes', 'boutique', 'fashion']]], 'clothes',
  ['==', cls, 'clothing_store'], 'clothes',
  ['in', sub, ['literal', ['supermarket', 'convenience', 'greengrocer']]], 'grocery',
  ['==', cls, 'grocery'], 'grocery',
  ['in', sub, ['literal', ['pharmacy', 'chemist']]], 'pharmacy',
  ['==', cls, 'pharmacy'], 'pharmacy',
  ['==', sub, 'florist'], 'florist',
  ['==', cls, 'florist'], 'florist',
  ['==', sub, 'cinema'], 'cinema',
  ['==', cls, 'cinema'], 'cinema',
  '',
];

/** Round game "blip": coloured disc, white ring, white pictogram. Drawn once per type on a canvas. */
export function placeIcon(type, ratio = 2) {
  const t = PLACE_TYPES[type];
  if (!t) return null;
  const S = 34 * ratio, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const mid = S / 2;
  g.beginPath(); g.arc(mid, mid + ratio * 0.8, mid - ratio, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill(); // soft shadow
  g.beginPath(); g.arc(mid, mid, mid - 2 * ratio, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
  g.beginPath(); g.arc(mid, mid, mid - 4 * ratio, 0, Math.PI * 2); g.fillStyle = t.color; g.fill();
  const k = (S * 0.52) / 24;
  g.save();
  g.translate(mid - 12 * k, mid - 12 * k); g.scale(k, k);
  const p = new Path2D(t.path);
  if (t.mode === 'fill') { g.fillStyle = '#fff'; g.fill(p); } else {
    g.strokeStyle = '#fff'; g.lineWidth = 2.3; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(p);
  }
  g.restore();
  return g.getImageData(0, 0, S, S);
}

/** The icons layer, placed under my route and my markers. */
export function addPlacesLayer(map, { visible = true, before } = {}) {
  const src = map.getSource('openmaptiles') ? 'openmaptiles' : Object.keys(map.getStyle().sources).find(k => map.getStyle().sources[k].type === 'vector');
  if (!src || map.getLayer('places')) return false;
  map.addLayer({
    id: 'places', type: 'symbol', source: src, 'source-layer': 'poi', minzoom: 12,
    filter: ['!=', PLACE_TYPE_EXPR, ''],
    layout: {
      visibility: visible ? 'visible' : 'none',
      'icon-image': ['concat', 'place-', PLACE_TYPE_EXPR],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 14, 0.7, 16, 0.95, 18, 1.1],
      // icons never vanish: no hiding when they touch a street name or another icon
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-pitch-alignment': 'viewport',
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
  }, before);
  if (map.getStyle().glyphs) {
    map.addLayer({
      id: 'places-label', type: 'symbol', source: src, 'source-layer': 'poi', minzoom: 16.3,
      filter: ['all', ['!=', PLACE_TYPE_EXPR, ''], ['has', 'name']],
      layout: {
        visibility: visible ? 'visible' : 'none',
        'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']],
        'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-offset': [0, 1.55], 'text-anchor': 'top',
        'text-max-width': 8, 'text-optional': true, 'text-padding': 4, 'text-pitch-alignment': 'viewport',
        'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
      },
      paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(18,23,58,.92)', 'text-halo-width': 1.6 },
    }, before);
  }
  return true;
}

/** Turns a clicked map feature into a place the app can show. */
export function placeFrom(f) {
  const p = f.properties || {};
  const t = guessType(p);
  const [lng, lat] = f.geometry.coordinates;
  const name = p['name:latin'] || p.name || p['name:en'] || '';
  return { id: `${lng.toFixed(6)},${lat.toFixed(6)}`, type: t, name, lat, lng };
}
function guessType(p) {
  const s = p.subclass || '', c = p.class || '';
  if (['bar', 'pub', 'biergarten', 'nightclub'].includes(s) || c === 'bar') return 'bar';
  if (c === 'fast_food') return 'fastfood';
  if (c === 'ice_cream') return 'icecream';
  if (['clothes', 'shoes', 'boutique', 'fashion'].includes(s) || c === 'clothing_store') return 'clothes';
  if (['supermarket', 'convenience', 'greengrocer'].includes(s) || c === 'grocery') return 'grocery';
  if (['pharmacy', 'chemist'].includes(s) || c === 'pharmacy') return 'pharmacy';
  if (s === 'florist' || c === 'florist') return 'florist';
  if (s === 'cinema' || c === 'cinema') return 'cinema';
  return PLACE_TYPES[c] ? c : 'restaurant';
}

// Google's page for the place (reviews, opening hours, photos), searched by name + street/town
export const googleUrl = (pl, where = '') => `https://www.google.com/search?q=${encodeURIComponent([pl.name || PLACE_TYPES[pl.type]?.label || '', where].filter(Boolean).join(' ') || `${pl.lat},${pl.lng}`)}`;
export const googleImagesUrl = (pl, where = '') => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent([pl.name || PLACE_TYPES[pl.type]?.label || '', where].filter(Boolean).join(' '))}`;
export const googleMapsUrl = (pl, where = '') => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([pl.name, where].filter(Boolean).join(' ') || `${pl.lat},${pl.lng}`)}`;

/* ---------- backup map (no vector tiles): the same places, asked to OpenStreetMap's Overpass service ---------- */
const iconUrls = {};
export function placeIconUrl(type) {
  if (iconUrls[type]) return iconUrls[type];
  const img = placeIcon(type);
  if (!img) return '';
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  c.getContext('2d').putImageData(img, 0, 0);
  return (iconUrls[type] = c.toDataURL('image/png'));
}
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const AMENITY = 'bar|pub|biergarten|nightclub|cafe|restaurant|fast_food|ice_cream|pharmacy|cinema';
const SHOP = 'clothes|shoes|boutique|fashion|supermarket|convenience|greengrocer|florist|chemist';
const AS_CLASS = { clothes: 'clothing_store', shoes: 'clothing_store', boutique: 'clothing_store', fashion: 'clothing_store', supermarket: 'grocery', convenience: 'grocery', greengrocer: 'grocery', chemist: 'pharmacy' };
const seen = new Map(); // bbox key → places (kept for the session)
/** Places with a name inside the box [south, west, north, east] (rounded so small moves reuse the last answer). */
export async function fetchPlaces([s, w, n, e], signal) {
  const r3 = x => Math.round(x * 200) / 200;
  const box = [r3(s) - 0.005, r3(w) - 0.005, r3(n) + 0.005, r3(e) + 0.005].map(x => x.toFixed(3));
  const key = box.join(',');
  if (seen.has(key)) return seen.get(key);
  const q = `[out:json][timeout:15];(node["amenity"~"^(${AMENITY})$"]["name"](${key});node["shop"~"^(${SHOP})$"]["name"](${key}););out 150;`;
  const res = await fetch(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: q }), signal });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  const j = await res.json();
  const out = (j.elements || []).map(el => {
    const t = el.tags || {};
    const sub = t.amenity || t.shop || '';
    const f = { properties: { class: AS_CLASS[sub] || sub, subclass: sub, name: t.name }, geometry: { coordinates: [el.lon, el.lat] } };
    return placeFrom(f);
  });
  if (seen.size > 40) seen.clear();
  seen.set(key, out);
  return out;
}

/* ---------- free photos around a place (Wikimedia Commons, no key): used when Google photos aren't set up ---------- */
const commonsCache = new Map();
const stripTags = h => String(h || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
/** Up to 6 photos taken within ~120 m of the place: { url, by, license, page }. */
export async function nearbyPhotos({ lat, lng }, signal) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (commonsCache.has(key)) return commonsCache.get(key);
  const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch'
    + `&ggscoord=${lat}%7C${lng}&ggsradius=250&ggslimit=20&ggsnamespace=6&prop=imageinfo&iiprop=url%7Cmime%7Cextmetadata&iiurlwidth=640`;
  const r = await fetch(u, { signal });
  if (!r.ok) throw new Error(`Commons ${r.status}`);
  const pages = Object.values((await r.json()).query?.pages || {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const out = [];
  for (const p of pages) {
    const ii = p.imageinfo?.[0];
    if (!ii || !/^image\/(jpeg|png|webp)$/.test(ii.mime) || !ii.thumburl?.startsWith('https://upload.wikimedia.org/')) continue;
    if (/\b(map|carte|plan|logo|diagram|flag|coat of arms)\b/i.test(p.title)) continue;
    const md = ii.extmetadata || {};
    out.push({ url: ii.thumburl, by: stripTags(md.Artist?.value).slice(0, 60), license: stripTags(md.LicenseShortName?.value), page: ii.descriptionurl });
    if (out.length >= 6) break;
  }
  if (commonsCache.size > 200) commonsCache.clear();
  commonsCache.set(key, out);
  return out;
}
