// Vector map (OpenFreeMap "Positron" layout, free, no key) recoloured in the game's palette.
// Day = light blue city, white streets, green parks. Night = deep blue with neon avenues.
// Switching day/night only changes colours: nothing is downloaded again.

export const BASE_STYLE = 'https://tiles.openfreemap.org/styles/positron';

const PALETTE = {
  day: {
    bg: '#c4d5f4', residential: '#bccdef', park: '#94d397', wood: '#9fd8a0', water: '#4ba3e3', building: '#b2c5ec', buildingLine: '#a1b6e2',
    path: '#e6eeff', minor: '#ffffff', majorCasing: '#97acd8', major: '#ffffff', motorwayCasing: '#d9a441', motorway: '#ffe39a',
    subtle: '#e9f0ff', rail: '#8fa0c8', boundary: '#7d8fc0', text: '#25305c', halo: '#ffffff', place: '#1d2447', aeroway: '#b3c4ea',
    tower: '#aebfea',
  },
  night: {
    bg: '#12173a', residential: '#161c46', park: '#14392f', wood: '#163f33', water: '#0a2a5c', building: '#1e2656', buildingLine: '#29336e',
    path: '#252e66', minor: '#323d80', majorCasing: '#20285c', major: '#4a58b0', motorwayCasing: '#0d5a73', motorway: '#3fd6ff', // cyan neon: the pink stays for my route
    subtle: '#2a336e', rail: '#3a4482', boundary: '#5a66a8', text: '#dde3ff', halo: '#12173a', place: '#f1f3ff', aeroway: '#1c2352',
    tower: '#2b3678',
  },
};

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
      if (id.endsWith('-glow')) return { 'line-color': c.motorway, 'line-opacity': mode === 'night' ? 0.45 : 0 };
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
    case 'fill-extrusion': return { 'fill-extrusion-color': c.tower };
    case 'symbol':
      if (!layer.paint || !('text-color' in layer.paint)) return null;
      return id.startsWith('label_') ? { 'text-color': c.place, 'text-halo-color': c.halo } : { 'text-color': c.text, 'text-halo-color': c.halo };
    default: return null;
  }
}

// Layers that only add weight for a two-person city game (road shields, country-scale relief)
const DROP = /^(highway-shield|road_shield|label_country|label_state)/;

/** The base style, lightened and recoloured, ready for MapLibre. */
export function buildStyle(base, mode, { view3d = true } = {}) {
  const style = { ...base, layers: [] };
  for (const l of base.layers) {
    if (DROP.test(l.id) || l.source === 'ne2_shaded') continue;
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
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.6, ['coalesce', ['get', 'render_height'], 9]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.88,
        },
      });
    }
  }
  // the relief raster is never shown: do not even declare it
  if (style.sources?.ne2_shaded) { const { ne2_shaded, ...rest } = style.sources; style.sources = rest; } // eslint-disable-line no-unused-vars
  return style;
}

/** Day ↔ night on a live map, colours only. */
export function applyMode(map, mode) {
  for (const l of map.getStyle().layers) {
    const p = paintFor(l, mode);
    if (!p) continue;
    for (const [k, v] of Object.entries(p)) {
      try { map.setPaintProperty(l.id, k, v); } catch { /* layer without that property */ }
    }
  }
}
