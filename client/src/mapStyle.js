// Vector map (OpenFreeMap "Positron" layout, free, no key) recoloured in the game's palette.
// Day = light blue city, white streets, green parks. Night = deep blue with neon avenues.
// Switching day/night only changes colours: nothing is downloaded again.

export const BASE_STYLE = 'https://tiles.openfreemap.org/styles/positron';

const PALETTE = {
  day: {
    bg: '#c4d5f4', residential: '#bccdef', park: '#94d397', wood: '#9fd8a0', water: '#4ba3e3', building: '#b2c5ec', buildingLine: '#a1b6e2',
    path: '#e6eeff', minor: '#ffffff', majorCasing: '#97acd8', major: '#ffffff', motorwayCasing: '#d9a441', motorway: '#ffe39a',
    subtle: '#e9f0ff', rail: '#8fa0c8', boundary: '#7d8fc0', text: '#25305c', halo: '#ffffff', place: '#1d2447', aeroway: '#b3c4ea',
    tower: '#b4c5ee', towerLow: '#a7badf', towerHigh: '#dfe6fb', light: 0.32,
  },
  night: {
    bg: '#12173a', residential: '#161c46', park: '#174a3a', wood: '#184c3c', water: '#0b3170', building: '#1e2656', buildingLine: '#29336e',
    path: '#252e66', minor: '#34408a', majorCasing: '#1b2150', major: '#5868c8', motorwayCasing: '#0d5a73', motorway: '#3fd6ff', // cyan neon: the pink stays for my route
    subtle: '#2a336e', rail: '#3a4482', boundary: '#5a66a8', text: '#dde3ff', halo: '#12173a', place: '#f1f3ff', aeroway: '#1c2352',
    tower: '#2c387e', towerLow: '#222b66', towerHigh: '#6a55c8', light: 0.42,
  },
  // the themes bought in the shop
  neon: { // a cyberpunk city: black streets lit pink and cyan
    bg: '#07060f', residential: '#0c0a1a', park: '#0a2a24', wood: '#0b2e27', water: '#081a3a', building: '#140f2a', buildingLine: '#ff2ea6',
    path: '#2a1650', minor: '#3a1e6e', majorCasing: '#ff2ea6', major: '#ff5fc0', motorwayCasing: '#00a8c8', motorway: '#2ee6ff',
    subtle: '#22134a', rail: '#7c5cff', boundary: '#ff2ea6', text: '#ffd6f0', halo: '#07060f', place: '#ffffff', aeroway: '#160f30',
    tower: '#2a1650', towerLow: '#160f30', towerHigh: '#ff2ea6', light: 0.5, glow: 0.7,
  },
  etoiles: { // a deep violet night with golden avenues
    bg: '#0b0820', residential: '#120d2e', park: '#16243a', wood: '#172a3e', water: '#0d1240', building: '#1c1540', buildingLine: '#2a2160',
    path: '#241b52', minor: '#2f2468', majorCasing: '#1a1440', major: '#8f7ae8', motorwayCasing: '#5a3d00', motorway: '#ffd75e',
    subtle: '#251c56', rail: '#4a3d8a', boundary: '#8f7ae8', text: '#efe8ff', halo: '#0b0820', place: '#fff6d8', aeroway: '#17113a',
    tower: '#2a2066', towerLow: '#1e1750', towerHigh: '#b8a6ff', light: 0.45, glow: 0.45,
  },
  retro: { // an old paper map: sepia, ochre roads
    bg: '#efe2c4', residential: '#e8d8b4', park: '#c8d49a', wood: '#bccb8c', water: '#9cc3c2', building: '#dcc79e', buildingLine: '#c4ab7c',
    path: '#f6ecd4', minor: '#fbf3df', majorCasing: '#b08a50', major: '#f4dca4', motorwayCasing: '#9a5a2a', motorway: '#e8a860',
    subtle: '#f2e6c8', rail: '#8a6a44', boundary: '#8a6a44', text: '#4a3218', halo: '#f6ecd4', place: '#3a2410', aeroway: '#dccaa2',
    tower: '#d8c294', towerLow: '#cdb486', towerHigh: '#efe0bc', light: 0.3,
  },
  hiver: { // a city under the snow: white, ice blue water
    bg: '#eef4fb', residential: '#e6eef8', park: '#dfeef0', wood: '#d6e9ec', water: '#7fc4ee', building: '#ffffff', buildingLine: '#c8d6ea',
    path: '#f7faff', minor: '#ffffff', majorCasing: '#a8bdd8', major: '#ffffff', motorwayCasing: '#6aa8d8', motorway: '#d6efff',
    subtle: '#f2f7fd', rail: '#9fb2cc', boundary: '#8fa6c6', text: '#24406a', halo: '#ffffff', place: '#16305a', aeroway: '#e4ecf6',
    tower: '#f2f6fc', towerLow: '#e3ebf6', towerHigh: '#ffffff', light: 0.28,
  },
};
/** Themes with a dark ground (the app's night look around the map). */
export const isDark = mode => ['night', 'neon', 'etoiles'].includes(mode);

/** Colours for one layer of the base style, or null to leave it alone. */
export function paintFor(layer, mode) {
  const c = PALETTE[mode] || PALETTE.day;
  const id = layer.id;
  switch (layer.type) {
    case 'background': return { 'background-color': c.bg };
    case 'fill':
      if (id === 'water') return { 'fill-color': c.water };
      if (id === 'park') return { 'fill-color': c.park };
      if (id.startsWith('landcover_wood')) return { 'fill-color': c.wood };
      if (id.startsWith('landcover')) return { 'fill-color': c.residential };
      if (id === 'landuse_residential') return { 'fill-color': c.residential };
      if (id === 'building') return { 'fill-color': c.building, 'fill-outline-color': c.buildingLine };
      if (id.startsWith('aeroway')) return { 'fill-color': c.aeroway };
      if (id.startsWith('road_area')) return { 'fill-color': c.minor };
      return null;
    case 'line':
      if (id.endsWith('-glow')) return { 'line-color': c.motorway, 'line-opacity': c.glow ?? (mode === 'night' ? 0.45 : 0) };
      if (id === 'waterway') return { 'line-color': c.water };
      if (id === 'highway_path') return { 'line-color': c.path };
      if (id === 'highway_minor' || id === 'road_pier') return { 'line-color': c.minor };
      if (/major_casing$/.test(id)) return { 'line-color': c.majorCasing };
      if (/major_inner$/.test(id)) return { 'line-color': c.major };
      if (/(major|motorway)_subtle$/.test(id)) return { 'line-color': c.subtle };
      if (/motorway.*casing$/.test(id)) return { 'line-color': c.motorwayCasing };
      if (/motorway.*inner$/.test(id)) return { 'line-color': c.motorway };
      if (id.startsWith('railway')) return { 'line-color': c.rail };
      if (id.startsWith('boundary')) return { 'line-color': c.boundary };
      if (id.startsWith('aeroway')) return { 'line-color': c.aeroway };
      return null;
    // the taller the building, the lighter its colour (purple neon tops at night): depth at a glance
    case 'fill-extrusion': return { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 9], 0, c.towerLow, 14, c.tower, 60, c.towerHigh] };
    case 'symbol':
      if (id.startsWith('highway-name')) return { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 2, 'text-halo-blur': 0.3 };
      if (!layer.paint || !('text-color' in layer.paint)) return null;
      return id.startsWith('label_') ? { 'text-color': c.place, 'text-halo-color': c.halo } : { 'text-color': c.text, 'text-halo-color': c.halo };
    default: return null;
  }
}

// Layers that only add weight for a two-person city game (road shields, country-scale relief)
const DROP = /^(highway-shield|road_shield|label_country|label_state)/;

/** The base style, lightened and recoloured, ready for MapLibre. */
export const lightFor = mode => {
  const c = PALETTE[mode] || PALETTE.day;
  return { anchor: 'viewport', color: '#ffffff', intensity: c.light, position: [1.2, 210, 40] };
};
// Street names: they stand up facing you even when the map is tilted, grow as you zoom in, and keep only the
// Latin spelling (shorter, readable at a glance). Sizes in px per zoom level.
const STREET_SIZE = {
  'highway-name-major': [12, 11, 14, 12.5, 16, 15, 18, 19, 20, 24],
  'highway-name-minor': [15, 11.5, 16, 13, 18, 17, 20, 22],
  'highway-name-path': [15.5, 10.5, 18, 14, 20, 18],
};
function streetLabel(l) {
  const stops = STREET_SIZE[l.id];
  if (!stops) return l;
  return {
    ...l,
    layout: {
      ...l.layout,
      'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name_en'], ['get', 'name']],
      'text-font': [l.id === 'highway-name-path' ? 'Noto Sans Regular' : 'Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], ...stops],
      'text-pitch-alignment': 'viewport',
      'text-rotation-alignment': 'map',
      'text-letter-spacing': 0.03,
      'text-max-angle': 35,
      'symbol-spacing': 320,
    },
  };
}
export function buildStyle(base, mode, { view3d = true } = {}) {
  const style = { ...base, layers: [] };
  for (const raw of base.layers) {
    if (DROP.test(raw.id) || raw.source === 'ne2_shaded') continue;
    const l = streetLabel(raw);
    const p = paintFor(l, mode);
    if (l.type === 'line' && /motorway.*inner$/.test(l.id) && !l.id.includes('tunnel')) {
      // a soft neon halo under the big roads, like the in-game night map (hidden by day)
      const glow = { id: `${l.id}-glow`, type: 'line', source: l.source, 'source-layer': l['source-layer'], filter: l.filter, minzoom: l.minzoom, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: {} };
      glow.paint = { ...paintFor(glow, mode), 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 8, 3, 12, 8, 16, 26, 19, 60], 'line-blur': ['interpolate', ['linear'], ['zoom'], 8, 3, 16, 14, 19, 30] };
      if (!glow.filter) delete glow.filter;
      if (glow.minzoom == null) delete glow.minzoom;
      style.layers.push(glow);
    }
    style.layers.push(p ? { ...l, paint: { ...(l.paint || {}), ...p } } : l);
    if (l.id === 'building') {
      // buildings rise from the ground as you zoom in (shown in 3D view)
      style.layers.push({
        id: 'building-3d', type: 'fill-extrusion', source: l.source, 'source-layer': 'building', minzoom: 14.5,
        layout: { visibility: view3d ? 'visible' : 'none' },
        paint: {
          ...paintFor({ type: 'fill-extrusion' }, mode),
          // capped so a tower in front never hides the street (rises smoothly as you zoom in)
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.6, ['min', ['coalesce', ['get', 'render_height'], 9], 45]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.9,
          'fill-extrusion-vertical-gradient': true,
        },
      });
    }
  }
  // the relief raster is never shown: do not even declare it
  if (style.sources?.ne2_shaded) { const { ne2_shaded, ...rest } = style.sources; style.sources = rest; } // eslint-disable-line no-unused-vars
  style.light = lightFor(mode);
  return style;
}

/** Day ↔ night on a live map, colours only. */
export function applyMode(map, mode) {
  try { map.setLight(lightFor(mode)); } catch { /* older engine */ }
  for (const l of map.getStyle().layers) {
    const p = paintFor(l, mode);
    if (!p) continue;
    for (const [k, v] of Object.entries(p)) {
      try { map.setPaintProperty(l.id, k, v); } catch { /* layer without that property */ }
    }
  }
}
