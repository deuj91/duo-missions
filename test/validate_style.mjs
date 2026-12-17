import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import fs from 'node:fs';
const { buildStyle } = await import(new URL('../client/src/mapStyle.js', import.meta.url));
const { PLACE_TYPE_EXPR } = await import(new URL('../client/src/places.js', import.meta.url));
const base = JSON.parse(fs.readFileSync(new URL('./ofm/positron.json', import.meta.url), 'utf8'));
base.glyphs = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
for (const mode of ['day', 'night']) {
  const st = buildStyle(base, mode, { view3d: true });
  st.layers.push({ id: 'places', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 12, filter: ['!=', PLACE_TYPE_EXPR, ''],
    layout: { 'icon-image': ['concat', 'place-', PLACE_TYPE_EXPR], 'icon-size': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 14, 0.7, 16, 0.95, 18, 1.1], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport', 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] } });
  st.layers.push({ id: 'places-label', type: 'symbol', source: 'openmaptiles', 'source-layer': 'poi', minzoom: 16.3, filter: ['all', ['!=', PLACE_TYPE_EXPR, ''], ['has', 'name']],
    layout: { 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-offset': [0, 1.55], 'text-anchor': 'top', 'text-max-width': 8, 'text-optional': true, 'text-padding': 4, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] },
    paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(18,23,58,.92)', 'text-halo-width': 1.6 } });
  const errs = validateStyleMin(st);
  console.log(mode, errs.length ? errs.map(e => e.message) : 'style valide');
  if (errs.length) process.exitCode = 1;
}
