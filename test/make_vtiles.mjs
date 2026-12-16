// Builds stand-in vector tiles (OpenMapTiles schema, like OpenFreeMap) of a made-up district of Nicosia,
// so the browser tests draw the map exactly as the phone does. Output: test/vtiles/{z}/{x}/{y}.pbf
// Run: node test/make_vtiles.mjs
import fs from 'node:fs';
import path from 'node:path';
import geojsonvt from 'geojson-vt';
import vtpbf from 'vt-pbf';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), 'vtiles');
const W = 33.330, E = 33.400, S = 35.150, N = 35.200;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const F = (geometry, properties = {}) => ({ type: 'Feature', geometry, properties });
const rect = (x0, y0, x1, y1) => ({ type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
const line = pts => ({ type: 'LineString', coordinates: pts });

const layers = { poi: [], landuse: [], park: [], landcover: [], water: [], waterway: [], building: [], transportation: [], transportation_name: [] };
layers.landuse.push(F(rect(W, S, E, N), { class: 'residential' }));
// streets every ~200 m, avenues every ~1 km, a ring road
const xs = [], ys = [];
for (let x = W + 0.001; x < E; x += 0.0022) xs.push(x);
for (let y = S + 0.001; y < N; y += 0.0018) ys.push(y);
xs.forEach((x, i) => layers.transportation.push(F(line([[x, S], [x, N]]), { class: i % 5 === 2 ? 'primary' : 'minor' })));
ys.forEach((y, i) => layers.transportation.push(F(line([[W, y], [E, y]]), { class: i % 5 === 2 ? 'secondary' : 'minor' })));
layers.transportation.push(F(line([[W, S + 0.004], [E, N - 0.006]]), { class: 'motorway' }));
layers.transportation.push(F(line([[W + 0.01, N], [E - 0.02, S]]), { class: 'path' }));
xs.forEach((x, i) => { if (i % 5 === 2) layers.transportation_name.push(F(line([[x, S], [x, N]]), { name: 'Avenue Makarios', class: 'primary' })); });
// river + lake
const river = [[W, 35.162], [33.345, 35.165], [33.36, 35.161], [33.375, 35.166], [E, 35.163]];
layers.waterway.push(F(line(river), { class: 'river' }));
layers.water.push(F({ type: 'Polygon', coordinates: [[...river.map(([x, y]) => [x, y + 0.0012]), ...river.slice().reverse().map(([x, y]) => [x, y - 0.0012]), [river[0][0], river[0][1] + 0.0012]]] }, { class: 'river' }));
layers.water.push(F(rect(33.383, 35.186, 33.391, 35.192), { class: 'lake' }));
// parks and a wood
layers.park.push(F(rect(33.352, 35.176, 33.360, 35.183), { class: 'park' }));
layers.park.push(F(rect(33.366, 35.170, 33.371, 35.174), { class: 'park' }));
layers.landcover.push(F(rect(33.335, 35.188, 33.344, 35.196), { class: 'wood' }));
// buildings inside blocks
for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
  for (let k = 0; k < 4; k++) {
    const bx = xs[i] + 0.0003 + rnd() * 0.0013, by = ys[j] + 0.0003 + rnd() * 0.001;
    layers.building.push(F(rect(bx, by, bx + 0.0002 + rnd() * 0.0004, by + 0.0002 + rnd() * 0.0003), { render_height: Math.round(6 + rnd() * rnd() * 60), render_min_height: 0 }));
  }
}

// good addresses (OpenMapTiles "poi" layer): what the app turns into bar / café / shop icons
for (const [cls, subclass, name, lng, lat, rank] of [
  ['bar', 'bar', 'Bar Le Néon', 33.3655, 35.1735, 5], ['bar', 'pub', 'The Old Pub', 33.3612, 35.1712, 12], ['bar', 'nightclub', 'Club Ledra', 33.3690, 35.1760, 20],
  ['cafe', 'cafe', 'Café Kalimera', 33.3628, 35.1745, 6], ['restaurant', 'restaurant', 'Taverna Nicosia', 33.3670, 35.1708, 8],
  ['fast_food', 'fast_food', 'Souvlaki Express', 33.3600, 35.1760, 15], ['ice_cream', 'ice_cream', 'Gelato Blu', 33.3705, 35.1725, 18],
  ['clothing_store', 'clothes', 'Zara Ledra', 33.3640, 35.1695, 4], ['grocery', 'supermarket', 'Alphamega', 33.3585, 35.1690, 9],
  ['pharmacy', 'pharmacy', 'Pharmacie Ledra', 33.3720, 35.1748, 14], ['shop', 'florist', 'Fleurs de Chypre', 33.3622, 35.1770, 16],
  ['cinema', 'cinema', 'K-Cineplex', 33.3740, 35.1700, 10], ['bank', 'bank', 'Banque (non affichée)', 33.3660, 35.1720, 3],
]) layers.poi.push(F({ type: 'Point', coordinates: [lng, lat] }, { class: cls, subclass, name, 'name:latin': name, rank }));

const tilers = Object.fromEntries(Object.entries(layers).map(([k, f]) => [k, geojsonvt({ type: 'FeatureCollection', features: f }, { maxZoom: 14, indexMaxZoom: 14, tolerance: 1, extent: 4096, buffer: 64 })]));
const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);
let n = 0;
for (let z = 10; z <= 14; z++) {
  for (let x = lon2x(W, z); x <= lon2x(E, z); x++) for (let y = lat2y(N, z); y <= lat2y(S, z); y++) {
    const t = {};
    for (const [k, tiler] of Object.entries(tilers)) { const tile = tiler.getTile(z, x, y); if (tile) t[k] = tile; }
    if (!Object.keys(t).length) continue;
    fs.mkdirSync(path.join(OUT, String(z), String(x)), { recursive: true });
    fs.writeFileSync(path.join(OUT, String(z), String(x), `${y}.pbf`), vtpbf.fromGeojsonVt(t, { version: 2 }));
    n++;
  }
}
console.log(`${n} tuiles vectorielles écrites dans ${OUT}`);
