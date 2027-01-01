import { on as shows } from '../../shared/features.js';
import { useEffect, useRef, useState } from 'react';
import { storyPinHtml } from './storyPin.js';
import { friendPinHtml } from './friendPins.js';
// MapLibre 5, "CSP" build: a classic script with its worker as a separate file of the app.
// (MapLibre 6's ES-module build failed to load on iOS 26 Safari: "Importing a module script failed".)
import { batteryLabel } from './battery.js';
import maplibregl from 'maplibre-gl/dist/maplibre-gl-csp.js';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-csp-worker.js?url';
import 'maplibre-gl/dist/maplibre-gl.css';

const { Map: GLMap, Marker, LngLatBounds, setWorkerUrl } = maplibregl;
import { catIcon, COLORS, distanceKm, fmtKm, initial, meMarkerHtml, store } from './lib.js';
import { createFollower } from './navFollow.js';
import { navIconSvg } from './navIcons.js';
import { BASE_STYLE, buildStyle, applyMode, isDark } from './mapStyle.js';
import { createTrails } from './trail.js';
import { prefetchMap } from './offlineMap.js';
import { PLACE_TYPES, placeIcon, addPlacesLayer, placeFrom } from './places.js';

setWorkerUrl(workerUrl); // the map's background worker is one of the app's own files (works with the strict security policy)

const HEART = '<svg width="10" height="10" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z"/></svg>';
const CHECK = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#151a33" stroke-width="4" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ll = p => [p.lng, p.lat];

function pinHtml(m, { color, isNew, selected, km }) {
  const badge = m.status === 'done' ? `<span class="pin-badge ok">${CHECK}</span>` : `<span class="pin-badge heart">${HEART}</span>`;
  const dist = km != null ? `<span class="pin-km">${fmtKm(km)}</span>` : '';
  return `<div class="pin${selected ? ' sel' : ''}${m.status === 'done' || isNew ? ' pulse' : ''}" style="--c:${color}">
    <div class="pin-head">${catIcon(m.category, 18)}</div><div class="pin-tail"></div>${badge}${dist}</div>`;
}
// beyond 5 min the position is the last one known (the app was closed or in the background on that phone)
const STALE = 5 * 60_000;
const ago = iso => {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return min < 1 ? 'à l\'instant' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h`;
};

/** One HTML marker kept alive and only touched when something changed (never a redraw of the whole map). */
function useMarker(mapRef, readyRef) {
  const ref = useRef(null);
  return {
    set(pos, html, opts = {}) {
      const map = mapRef.current;
      if (!map || !readyRef.current) return;
      if (!pos) { ref.current?.marker.remove(); ref.current = null; return; }
      if (!ref.current) {
        const el = document.createElement('div');
        el.className = opts.className || '';
        if (opts.onClick) el.addEventListener('click', e => { e.stopPropagation(); opts.onClick(); });
        if (opts.label) { el.setAttribute('role', 'button'); el.tabIndex = 0; }
        el.innerHTML = html;
        ref.current = { marker: new Marker({ element: el, anchor: opts.anchor || 'center', offset: opts.offset || [0, 0] }).setLngLat(ll(pos)).addTo(map), html, el };
      } else {
        if (ref.current.html !== html) { ref.current.el.innerHTML = html; ref.current.html = html; }
        ref.current.marker.setLngLat(ll(pos));
      }
      if (opts.label) ref.current.el.setAttribute('aria-label', opts.label);
    },
    move(pos) { ref.current?.marker.setLngLat(ll(pos)); },
    clear() { ref.current?.marker.remove(); ref.current = null; },
    el: () => ref.current?.el || null,
  };
}

/**
 * Vector map (MapLibre GL: drawn by the phone's graphics chip, like navigation apps) with mission markers,
 * my position, my partner's position and a GPS-style route line.
 */

export default function MapView({
  missions, slotOf, myPos, heading, mySpeed = null, myAcc = null, partner, partnerPhoto, me: meUser, myPhoto, picking, draftPos, selected, newIds, focus, fit,
  follow, mapStyle, initial: start, onSelect, onPick, onMove, onUserMove, onPartner, onFail,
  showPlaces = true, place = null, onPlace, view3d = true, satellite = false, found = null, myPlaces = null, homePos = null, territory = null,
  navRoute = null, // in-app guidance: the real road route ([lng, lat] points), the camera drives along
  friendsPos = null, // friends who share their live position with me
  storyPins = null, // my people's stories where they were taken: a bubble with their face, a tap opens the story
}) {
  const el = useRef(null);
  const map = useRef(null);
  const ready = useRef(false);
  const cb = useRef({});
  cb.current = { onSelect, onPick, onMove, onUserMove, onPartner, onPlace, picking };
  const pins = useRef(new Map()); // missionId -> { marker, el, html }
  const me = useMarker(map, ready);
  const mate = useMarker(map, ready);
  const draft = useMarker(map, ready);
  const pending = useRef([]);
  const latest = useRef({});
  const trails = useRef(null);
  if (!trails.current) { trails.current = createTrails(); if (typeof window !== 'undefined') window.__looveTrail = trails.current; }
  const drawTrails = () => {
    const m = map.current;
    if (!m || !ready.current || !shows('trainee')) return;
    const { myPos: pos, meUser: mu, partner: pa } = latest.current;
    trails.current.update(m, 'me', pos, mu?.trail);
    trails.current.update(m, 'mate', pa?.location, pa?.trail);
  };
  const satHidden = useRef(null), satText = useRef(null);
  latest.current = { missions, slotOf, myPos, heading, partner, partnerPhoto, meUser, myPhoto, draftPos, selected, newIds, mapStyle, showPlaces, place, view3d, satellite, found, myPlaces, homePos, navRoute, storyPins, friendsPos };
  const PITCH = 45;
  const pitch = () => (latest.current.view3d ? PITCH : 0);

  // run a camera move once the map exists and has a real size; a failed move must never take the app down
  const whenVisible = fn => {
    const m = map.current, c = el.current;
    const run = mm => { try { mm.resize(); fn(mm); } catch (e) { console.warn('map move skipped:', e.message); } };
    if (m && ready.current && c && c.clientWidth > 0 && c.clientHeight > 0) run(m); else pending.current.push(run);
  };
  const flush = () => {
    const m = map.current, c = el.current;
    if (!m || !ready.current || !c || c.clientWidth === 0) return;
    const list = pending.current; pending.current = [];
    for (const fn of list) fn(m);
  };

  /* ---------- drawing helpers (called from effects and once the map is ready) ---------- */
  const drawPins = () => {
    const m = map.current;
    if (!m || !ready.current) return;
    const { missions: ms, slotOf: so, myPos: pos, newIds: ni, selected: sel } = latest.current;
    const keep = new Set();
    for (const x of ms) {
      keep.add(x.id);
      const html = pinHtml(x, { color: COLORS[so(x.toUser)] || '#ccc', isNew: ni.has(x.id), selected: x.id === sel?.id, km: distanceKm(pos, x) });
      let p = pins.current.get(x.id);
      if (!p) {
        const node = document.createElement('div');
        node.className = 'pin-wrap';
        node.setAttribute('role', 'button');
        node.tabIndex = 0;
        node.addEventListener('click', e => { e.stopPropagation(); if (!cb.current.picking) cb.current.onSelect?.(x.id); });
        node.addEventListener('keydown', e => { if (e.key === 'Enter') cb.current.onSelect?.(x.id); });
        node.innerHTML = `<div class="pin-in">${html}</div>`;
        p = { marker: new Marker({ element: node, anchor: 'bottom' }).setLngLat([x.lng, x.lat]).addTo(m), el: node, inner: node.firstChild, html };
        pins.current.set(x.id, p);
      } else if (p.html !== html) { p.inner.innerHTML = html; p.html = html; }
      p.el.setAttribute('aria-label', `Mission : ${x.title}`);
      p.el.style.zIndex = x.id === sel?.id ? 3 : 1;
    }
    for (const [id, p] of pins.current) if (!keep.has(id)) { p.marker.remove(); pins.current.delete(id); }
  };
  // what stands for me: my photo, or a little vehicle seen from above (chosen in the guidance bar)
  const [iconKind, setIconKind] = useState(() => store.get('dm_nav_icon') || 'photo');
  useEffect(() => { const f = e => setIconKind(e.detail || 'photo'); window.addEventListener('dm-navicon', f); return () => window.removeEventListener('dm-navicon', f); }, []);
  const navDisp = useRef(null); // where guidance draws me (glided along the road), or null
  const drawMe = () => {
    const { myPos: raw, heading: h, meUser: u, myPhoto } = latest.current;
    const pos = navDisp.current || raw;
    const color = COLORS[u?.slot] || '#2f8bff';
    const veh = iconRef.current !== 'photo' && raw ? navIconSvg(iconRef.current, color) : null;
    me.set(pos, veh ? `<div class="me-veh">${veh}</div>` : meMarkerHtml({ photo: myPhoto, name: u?.name, color, heading: h }), { className: veh ? 'me-wrap me-wrap-veh' : 'me-wrap' });
    turnBeam();
  };
  const iconRef = useRef(iconKind); iconRef.current = iconKind;
  const vehAngle = useRef(null);
  const turnVehicle = brg => { // the vehicle points the way I go, whatever the map's own rotation (short way round)
    const v = me.el()?.querySelector('.me-veh');
    if (!v || brg == null) return;
    const target = brg - (map.current?.getBearing() || 0), prev = vehAngle.current;
    const a = prev == null ? target : prev + ((((target - prev) % 360) + 540) % 360) - 180;
    vehAngle.current = a; v.style.transform = `rotate(${a.toFixed(1)}deg)`;
  };
  // the beam points where I face, whatever the map's own rotation; the angle keeps turning the short way
  const beamAngle = useRef(null);
  const turnBeam = () => {
    const d = me.el()?.querySelector('.me-dir'), h = latest.current.heading;
    if (!d || h == null) return;
    const target = h - (map.current?.getBearing() || 0), prev = beamAngle.current;
    const a = prev == null ? target : prev + ((((target - prev) % 360) + 540) % 360) - 180;
    beamAngle.current = a;
    d.style.transform = `rotate(${a.toFixed(1)}deg)`;
  };
  const drawMate = () => {
    const { partner: pt, partnerPhoto: photo } = latest.current;
    const loc = pt?.location;
    if (!loc) { mate.clear(); return; }
    const face = photo ? `<img src="${esc(photo)}" alt="">` : `<b>${esc(initial(pt.name))}</b>`;
    const stale = Date.now() - Date.parse(loc.at) > STALE;
    mate.set(loc, `<div class="mate${stale ? ' stale' : ''}" style="--c:${COLORS[pt.slot]}"><div class="mate-face">${face}</div>${loc.driving && !stale ? '<span class="mate-drive">🚗</span>' : ''}<span class="mate-tag">${esc(pt.name)} · ${loc.driving && !stale ? 'au volant · ' : ''}${stale ? 'app fermée · ' : ''}${esc(ago(loc.at))}${pt.battery ? ` · ${esc(batteryLabel(pt.battery))}` : ''}</span></div>`,
      { className: 'mate-wrap', anchor: 'top', offset: [0, -24], onClick: () => cb.current.onPartner?.(), label: `${pt.name}, ${ago(loc.at)}` });
  };
  const drawDraft = () => {
    draft.set(latest.current.draftPos, '<div class="pin draft" style="--c:#ff3d8b"><div class="pin-head">+</div><div class="pin-tail"></div></div>', { className: 'pin-wrap', anchor: 'bottom' });
  };
  const drawPlace = () => {
    const pl = latest.current.place;
    map.current?.getSource('place-sel')?.setData({ type: 'FeatureCollection', features: pl ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [pl.lng, pl.lat] }, properties: { ico: pl.gid && PLACE_TYPES[pl.type] ? `place-${pl.type}` : '' } }] : [] });
  };
  const drawRoute = () => {
    const m = map.current;
    if (!m || !ready.current) return;
    const { myPos: pos, selected: sel, navRoute: nr } = latest.current;
    const nav = nr?.length > 1;
    const coords = nav ? nr : pos && sel && sel.status !== 'validated' ? [ll(pos), [sel.lng, sel.lat]] : [];
    m.getSource('route')?.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} });
    el.current.dataset.route = nav ? 'nav' : coords.length ? '1' : '0'; // lets tests (and debugging) see whether a route is drawn
    animateRoute(coords.length > 0 && !nav);
    try {
      m.setPaintProperty('route-line', 'line-width', nav ? 8 : 5);
      m.setPaintProperty('route-casing', 'line-width', nav ? 13 : 9);
      if (nav) m.setPaintProperty('route-line', 'line-dasharray', [1, 0]);
    } catch { /* map going away */ }
  };
  // marching dashes along the route, GPS style (only while a route is shown and the page is visible)
  const anim = useRef(null);
  const DASHES = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
  const animateRoute = on => {
    clearInterval(anim.current); anim.current = null;
    if (!on) return;
    let i = 0;
    anim.current = setInterval(() => {
      const m = map.current;
      if (!m || !ready.current || !m.getLayer('route-line')) return;
      if (document.hidden || !el.current?.clientWidth) return;
      i = (i + 1) % DASHES.length;
      try { m.setPaintProperty('route-line', 'line-dasharray', DASHES[i]); } catch { /* map going away */ }
    }, 70);
  };

  /* ---------- the map without internet: around me, home and my places ---------- */
  const offline = useRef(null);
  offline.current = () => {
    const l = latest.current;
    const pts = [l.myPos && { lat: l.myPos.lat, lng: l.myPos.lng }, l.homePos && { lat: l.homePos.lat, lng: l.homePos.lng }];
    for (const z of l.myPlaces || []) pts.push({ lat: z.lat, lng: z.lng, small: z.kind !== 'maison' });
    if (map.current && ready.current) prefetchMap(map.current, pts).catch(() => {});
  };
  const posKey = myPos ? `${myPos.lat.toFixed(2)},${myPos.lng.toFixed(2)}` : '';
  useEffect(() => { const t = setTimeout(() => offline.current?.(), 8000); return () => clearTimeout(t); }, [posKey, (myPlaces || []).length]);

  /* ---------- the compass: shown once the map is turned, a tap puts north back up ---------- */
  const touching = useRef(false);
  const needle = useRef(null);
  const turnNeedle = () => {
    const n = needle.current, b = map.current?.getBearing() || 0;
    if (!n) return;
    const on = Math.abs(b) > 1 && !(followRef.current && latest.current.navRoute?.length > 1); // guidance turns the map itself
    n.classList.toggle('on', on);
    n.tabIndex = on ? 0 : -1;
    n.firstChild.style.transform = `rotate(${(-b).toFixed(1)}deg)`;
  };
  const northUp = () => whenVisible(m => m.easeTo({ bearing: 0, pitch: pitch(), duration: 500 }));

  /* ---------- create the map once ---------- */
  useEffect(() => {
    let dead = false;
    let m;
    (async () => {
      let style = BASE_STYLE;
      try {
        const base = await (await fetch(BASE_STYLE)).json();
        style = buildStyle(base, latest.current.mapStyle, { view3d: latest.current.view3d });
      } catch { /* network hiccup: MapLibre loads the plain style itself, colours are applied once it is ready */ }
      if (dead) return;
      try {
      m = new GLMap({
        container: el.current, style, center: [start.lng, start.lat], zoom: (start.zoom || 14) - 1.2, pitch: 0, maxPitch: 60,
        attributionControl: { compact: true }, // free camera: one finger moves, two fingers turn, tilt and zoom (right click + drag with a mouse)
        dragRotate: true, pitchWithRotate: true, touchPitch: true,
        renderWorldCopies: false, fadeDuration: 0, maxZoom: 19, pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        validateStyle: false,
      });
      } catch (e) { onFail?.(e); return; } // no WebGL or engine refused: the app switches to the simple map
      map.current = m;
      el.current._map = m; // handy for tests and debugging
      m.on('load', () => {
        if (dead) return;
        setTimeout(() => { if (!dead) offline.current?.(); }, 6000); // the map without internet: downloaded ahead, once the screen is calm
        if (typeof style === 'string') applyMode(m, latest.current.mapStyle);
        // good addresses around: game-style icons read from the map tiles themselves
        try {
          for (const t of Object.keys(PLACE_TYPES)) if (!m.hasImage(`place-${t}`)) m.addImage(`place-${t}`, placeIcon(t), { pixelRatio: 2 });
          m.addSource('place-sel', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          m.addLayer({ id: 'place-sel', type: 'circle', source: 'place-sel', paint: { 'circle-radius': 21, 'circle-color': 'rgba(255,61,139,.18)', 'circle-stroke-color': '#ff3d8b', 'circle-stroke-width': 3 } });
          // a place found by the search may have no icon on the map yet: draw its own
          m.addLayer({ id: 'place-sel-ico', type: 'symbol', source: 'place-sel', filter: ['!=', ['get', 'ico'], ''], layout: { 'icon-image': ['get', 'ico'], 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
          addPlacesLayer(m, { visible: latest.current.showPlaces && !latest.current.found });
          // search results ("boulangerie"): only them on the map while the search is open
          m.addSource('found', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          m.addLayer({ id: 'found-ico', type: 'symbol', source: 'found', layout: { 'icon-image': ['get', 'ico'], 'icon-size': 1.15, 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport' } });
          if (m.getStyle().glyphs) m.addLayer({ id: 'found-label', type: 'symbol', source: 'found', minzoom: 13.5,
            layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-offset': [0, 1.6], 'text-anchor': 'top', 'text-max-width': 8, 'text-optional': true, 'text-pitch-alignment': 'viewport' },
            paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(18,23,58,.92)', 'text-halo-width': 1.6 } });
          el.current.dataset.places = '0';
        } catch (e) { console.warn('adresses indisponibles :', e.message); }
        m.addSource('route', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [] }, properties: {} } });
        m.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.9 } });
        m.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'butt' }, paint: { 'line-color': '#ff3d8b', 'line-width': 5, 'line-dasharray': DASHES[0] } });
        // short "camera drop" when the map opens, then the 3D tilt
        if (!pending.current.length) m.easeTo({ zoom: start.zoom || 14, pitch: pitch(), duration: 1100, easing: t => 1 - (1 - t) ** 3 });
        else m.jumpTo({ zoom: start.zoom || 14, pitch: pitch() });
        ready.current = true;
        el.current.dataset.ready = '1';
        // map credits (required by the map's licence) stay folded into the small (i) until tapped
        el.current.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        drawPins(); drawMe(); drawMate(); drawDraft(); drawRoute(); drawPlace(); drawFound(); drawMine(); drawStories(); drawFriends(); drawTerritory(); drawTrails();
        if (latest.current.satellite) applySat();
        flush();
      });
      m.on('click', e => {
        if (cb.current.picking) { cb.current.onPick?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }); return; }
        // a finger is wide: look a little around the tap
        const { x, y } = e.point, r = 14;
        const fl = latest.current.found;
        if (fl && m.getLayer('found-ico')) {
          const hit = m.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: ['found-ico'] })[0];
          cb.current.onPlace?.(hit ? fl.find(p => p.id === hit.properties.id) || null : null);
          return;
        }
        if (!m.getLayer('places')) return;
        const f = m.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: ['places'] })[0];
        cb.current.onPlace?.(f ? placeFrom(f) : null);
      });
      m.on('idle', () => {
        if (!el.current || !m.getLayer('places')) return;
        el.current.dataset.places = String(m.getLayoutProperty('places', 'visibility') === 'none' ? 0 : m.queryRenderedFeatures({ layers: ['places'] }).length);
      });
      m.on('moveend', () => { const c = m.getCenter(); cb.current.onMove?.({ lat: c.lat, lng: c.lng, zoom: m.getZoom() }); });
      // the user takes the camera: stop following (« Recentrer » or the arrow gives it back)
      const take = () => { followRef.current = false; cb.current.onUserMove?.(); };
      const guiding = () => latest.current.navRoute?.length > 1;
      m.on('dragstart', take);
      // while guiding, turning, tilting or zooming takes the camera too (elsewhere it can keep following me)
      for (const ev of ['rotatestart', 'pitchstart', 'zoomstart']) m.on(ev, e => { if (e.originalEvent && guiding()) take(); });
      for (const ev of ['wheel', 'dblclick']) m.on(ev, () => { if (guiding()) take(); });
      // a finger on the map: our own camera moves wait, otherwise each one would cancel the gesture before it starts
      const box = m.getCanvasContainer(), hold = () => { touching.current = true; };
      const free = e => { if (!e.touches?.length) touching.current = false; };
      box.addEventListener('touchstart', hold, { passive: true, capture: true });
      box.addEventListener('mousedown', hold, true);
      for (const ev of ['touchend', 'touchcancel', 'mouseup', 'blur']) window.addEventListener(ev, free, { passive: true, capture: true });
      m.on('remove', () => { for (const ev of ['touchend', 'touchcancel', 'mouseup', 'blur']) window.removeEventListener(ev, free, { capture: true }); });
      m.on('rotate', () => { turnBeam(); turnNeedle(); });
      m.on('error', e => console.warn('carte :', e?.error?.message || e?.message || 'erreur de chargement'));
    })();
    const ro = new ResizeObserver(() => { if (map.current && el.current?.clientWidth) { map.current.resize(); flush(); } });
    ro.observe(el.current);
    return () => {
      dead = true; ro.disconnect(); clearInterval(anim.current); trails.current?.stop();
      for (const p of pins.current.values()) p.marker.remove();
      pins.current.clear(); me.clear(); mate.clear(); draft.clear();
      ready.current = false; m?.remove(); map.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- updates: each touches only what changed ---------- */
  useEffect(drawPins, [missions, selected, newIds, slotOf, myPos]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(drawMe, [myPos, heading, myPhoto, meUser?.name, meUser?.slot, iconKind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (iconKind !== 'photo' && navDisp.current == null) turnVehicle(heading); }, [heading, iconKind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(drawMate, [partner, partnerPhoto]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(drawTrails, [myPos, meUser?.trail, partner?.location, partner?.trail]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(drawMate, 60_000); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(drawDraft, [draftPos]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(drawRoute, [myPos, selected, navRoute]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(drawPlace, [place]); // eslint-disable-line react-hooks/exhaustive-deps
  function drawFound() {
    const m = map.current;
    if (!m || !ready.current || !m.getSource('found')) return;
    const fl = latest.current.found;
    m.getSource('found').setData({ type: 'FeatureCollection', features: (fl || []).map(p => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
      properties: { id: p.id, name: p.name, ico: `place-${PLACE_TYPES[p.type] ? p.type : 'other'}` } })) });
    // the usual places (restaurants, pharmacies…) step aside while the results are shown, and come back after
    for (const id of ['places', 'places-label']) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', latest.current.showPlaces && !fl ? 'visible' : 'none');
    if (el.current) { el.current.dataset.found = String(fl ? fl.length : 0); el.current.dataset.placesOn = latest.current.showPlaces && !fl ? '1' : '0'; }
  }
  useEffect(drawFound, [found]); // eslint-disable-line react-hooks/exhaustive-deps
  // my saved places (maison, travail…): a small bubble each, tap = its card
  const mine = useRef(new Map());
  function drawMine() {
    const m = map.current;
    if (!m || !ready.current) return;
    const list = latest.current.myPlaces || []; // the latest list (this also runs from the map's first load)
    const keep = new Set(list.map(z => z.id));
    for (const [id, mk] of mine.current) if (!keep.has(id)) { mk.remove(); mine.current.delete(id); }
    for (const z of list) {
      let mk = mine.current.get(z.id);
      const html = `<div class="myplace" title="${esc(z.name)}"><span>${esc(z.emoji)}</span></div>`;
      if (!mk) {
        const el = document.createElement('div');
        el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', `Mon lieu : ${z.name}`);
        el.addEventListener('click', e => { e.stopPropagation(); if (!cb.current.picking) cb.current.onPlace?.({ id: `z:${z.id}`, type: 'other', name: z.name, lat: z.lat, lng: z.lng, mine: true }); });
        el.innerHTML = html;
        mk = new Marker({ element: el, anchor: 'bottom' }).setLngLat([z.lng, z.lat]).addTo(m);
        mine.current.set(z.id, mk);
      } else { mk.setLngLat([z.lng, z.lat]); mk.getElement().innerHTML = html; }
    }
  }
  useEffect(drawMine, [myPlaces]); // eslint-disable-line react-hooks/exhaustive-deps
  const stories = useRef(new Map());
  function drawStories() {
    const m = map.current;
    if (!m || !ready.current) return;
    const list = latest.current.storyPins || [];
    const keep = new Set(list.map(x => x.id));
    for (const [id, mk] of stories.current) if (!keep.has(id)) { mk.remove(); stories.current.delete(id); }
    for (const x of list) {
      const html = storyPinHtml(x);
      let mk = stories.current.get(x.id);
      if (!mk) {
        const el = document.createElement('div');
        el.className = 'story-pin-wrap'; el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('aria-label', `Story de ${x.name}${x.place ? ` à ${x.place}` : ''}`);
        el.dataset.testid = 'story-pin';
        const go = e => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('dm-story-open', { detail: { userId: x.userId, storyId: x.id } })); };
        el.addEventListener('click', go); el.addEventListener('keydown', e => { if (e.key === 'Enter') go(e); });
        el.innerHTML = html;
        mk = new Marker({ element: el, anchor: 'bottom' }).setLngLat([x.lng, x.lat]).addTo(m);
        stories.current.set(x.id, mk);
      } else { mk.setLngLat([x.lng, x.lat]); if (mk.getElement().innerHTML !== html) mk.getElement().innerHTML = html; }
    }
  }
  useEffect(drawStories, [storyPins]); // eslint-disable-line react-hooks/exhaustive-deps
  // friends who share their position with me: their face, a tap goes to them
  const friendMk = useRef(new Map());
  function drawFriends() {
    const m = map.current;
    if (!m || !ready.current) return;
    const list = latest.current.friendsPos || [], keep = new Set(list.map(f => f.id));
    for (const [id, mk] of friendMk.current) if (!keep.has(id)) { mk.remove(); friendMk.current.delete(id); }
    for (const f of list) {
      const html = friendPinHtml(f);
      let mk = friendMk.current.get(f.id);
      if (!mk) {
        const n = document.createElement('div');
        n.className = 'mate-wrap'; n.setAttribute('role', 'button'); n.tabIndex = 0; n.dataset.testid = 'friend-pin'; n.setAttribute('aria-label', f.name);
        const go = e => { e.stopPropagation(); const at = latest.current.friendsPos?.find(x => x.id === f.id)?.location; if (at) { cb.current.onUserMove?.(); m.easeTo({ center: ll(at), zoom: Math.max(m.getZoom(), 16), duration: 600 }); } };
        n.addEventListener('click', go); n.addEventListener('keydown', e => { if (e.key === 'Enter') go(e); });
        mk = new Marker({ element: n, anchor: 'top', offset: [0, -24] }).setLngLat(ll(f.location)).addTo(m);
        friendMk.current.set(f.id, mk);
      } else mk.setLngLat(ll(f.location));
      if (mk.getElement().dataset.h !== html) { mk.getElement().innerHTML = html; mk.getElement().dataset.h = html; }
    }
  }
  useEffect(() => { drawFriends(); const t = setInterval(drawFriends, 60_000); return () => clearInterval(t); }, [friendsPos]); // eslint-disable-line react-hooks/exhaustive-deps
  // « Territoires »: the zones won together, coloured from violet (1 mission) to pink-gold (many)
  const terrRef = useRef(territory);
  terrRef.current = territory;
  function drawTerritory() {
    const m = map.current;
    if (!m || !ready.current) return;
    const t = terrRef.current;
    const fc = { type: 'FeatureCollection', features: (t?.cells || []).map(c => ({ type: 'Feature', properties: { n: c.n },
      geometry: { type: 'Polygon', coordinates: [[[c.lng, c.lat], [c.lng + t.size, c.lat], [c.lng + t.size, c.lat + t.size], [c.lng, c.lat + t.size], [c.lng, c.lat]]] } })) };
    try {
      if (!m.getSource('terr')) {
        m.addSource('terr', { type: 'geojson', data: fc });
        const before = m.getLayer('route-casing') ? 'route-casing' : undefined;
        m.addLayer({ id: 'terr-fill', type: 'fill', source: 'terr', paint: { 'fill-color': ['interpolate', ['linear'], ['get', 'n'], 1, '#7c4dff', 3, '#ff3d8b', 8, '#ffd36e'], 'fill-opacity': 0.32 } }, before);
        m.addLayer({ id: 'terr-line', type: 'line', source: 'terr', paint: { 'line-color': ['interpolate', ['linear'], ['get', 'n'], 1, '#a98bff', 3, '#ff6fa8', 8, '#ffe39a'], 'line-width': 1.5, 'line-opacity': 0.85 } }, before);
      } else m.getSource('terr').setData(fc);
      el.current.dataset.territory = String(fc.features.length);
    } catch (e) { console.warn('territoires :', e.message); }
  }
  useEffect(drawTerritory, [territory]); // eslint-disable-line react-hooks/exhaustive-deps
  // satellite: real aerial photos under the street names and the game layers
  const applySat = () => {
    const m = map.current;
    if (!m || !ready.current) return;
    const on = latest.current.satellite;
    if (el.current) el.current.dataset.sat = on ? '1' : '0';
    const mine = new Set(['sat', 'place-sel', 'place-sel-ico', 'route-casing', 'route-line', 'places', 'places-label', 'found-ico', 'found-label']);
    if (on && !m.getSource('sat')) {
      m.addSource('sat', { type: 'raster', tileSize: 256, maxzoom: 19, attribution: 'Imagerie © Esri, Maxar, Earthstar Geographics',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'] });
      const firstSymbol = m.getStyle().layers.find(l => l.type === 'symbol' && !mine.has(l.id))?.id;
      m.addLayer({ id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 0 } }, firstSymbol);
    }
    if (m.getLayer('sat')) m.setLayoutProperty('sat', 'visibility', on ? 'visible' : 'none');
    for (const l of m.getStyle().layers) {
      if (mine.has(l.id)) continue;
      if (['fill', 'fill-extrusion', 'line', 'background'].includes(l.type)) {
        if (on) { if (l.layout?.visibility !== 'none') { (satHidden.current ||= new Set()).add(l.id); m.setLayoutProperty(l.id, 'visibility', 'none'); } }
        else if (satHidden.current?.has(l.id)) m.setLayoutProperty(l.id, 'visibility', l.id === 'building-3d' && !latest.current.view3d ? 'none' : 'visible');
      } else if (l.type === 'symbol' && l.paint?.['text-color'] !== undefined) {
        if (on) { (satText.current ||= {})[l.id] ??= [l.paint['text-color'], l.paint['text-halo-color'], l.paint['text-halo-width']];
          m.setPaintProperty(l.id, 'text-color', '#ffffff'); m.setPaintProperty(l.id, 'text-halo-color', 'rgba(0,0,0,.85)'); m.setPaintProperty(l.id, 'text-halo-width', 1.6); }
        else if (satText.current?.[l.id]) { const [c, hc, hw] = satText.current[l.id]; m.setPaintProperty(l.id, 'text-color', c); m.setPaintProperty(l.id, 'text-halo-color', hc ?? null); m.setPaintProperty(l.id, 'text-halo-width', hw ?? null); }
      }
    }
    if (!on) { satHidden.current = null; satText.current = null; }
  };
  useEffect(applySat, [satellite]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (el.current) el.current.dataset.view = view3d ? '3d' : '2d';
    const m = map.current;
    if (!m || !ready.current) return;
    if (m.getLayer('building-3d')) m.setLayoutProperty('building-3d', 'visibility', view3d ? 'visible' : 'none');
    whenVisible(mm => mm.easeTo({ pitch: view3d ? PITCH : 0, duration: 600 }));
  }, [view3d]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    for (const id of ['places', 'places-label']) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', showPlaces && !latest.current.found ? 'visible' : 'none');
  }, [showPlaces]);
  useEffect(() => {
    if (el.current) { el.current.dataset.style = isDark(mapStyle) ? "night" : "day"; el.current.dataset.theme = mapStyle; }
    if (map.current && ready.current) {
      if (latest.current.satellite) { latest.current.satellite = false; applySat(); latest.current.satellite = true; }
      applyMode(map.current, mapStyle);
      if (latest.current.satellite) applySat();
    }
  }, [mapStyle]); // eslint-disable-line react-hooks/exhaustive-deps

  /* follow me: the camera glides along when I move (not for GPS jitter, and not over a framing just made) */
  const followed = useRef(null);
  useEffect(() => {
    if (!follow) { followed.current = null; return; }
    if (!myPos) return;
    if (touching.current) return; // a gesture is under way: next time
    if (navRoute?.length > 1) return; // guidance has its own camera, drawn every frame (below)
    const moved = followed.current ? distanceKm(followed.current, myPos) : Infinity;
    if (followed.current && moved < 0.015) return;
    const first = !followed.current;
    followed.current = myPos;
    if (first && fit) return; // the first fix already framed me with my missions
    whenVisible(m => m.easeTo({ center: ll(myPos), duration: 600 }));
  }, [follow, myPos, !!navRoute]); // eslint-disable-line react-hooks/exhaustive-deps

  /* guidance: I glide along the road between GPS fixes, the map turns with the road and stays close on me */
  const follower = useRef(null);
  if (!follower.current) follower.current = createFollower();
  const followRef = useRef(follow); followRef.current = follow;
  useEffect(turnNeedle, [follow, !!navRoute]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const fo = follower.current;
    if (!(navRoute?.length > 1)) { fo.reset(); navDisp.current = null; drawMe(); return; }
    fo.setRoute(navRoute);
  }, [navRoute]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!(navRoute?.length > 1) || !myPos) return;
    follower.current.fix({ ...myPos, speed: mySpeed, acc: myAcc, heading });
  }, [myPos, !!navRoute]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!(navRoute?.length > 1)) return;
    let raf = 0, prev = performance.now(), dead = false;
    const tick = () => {
      if (dead) return;
      raf = requestAnimationFrame(tick);
      const t = performance.now(), dt = Math.min((t - prev) / 1000, 0.1); prev = t;
      const f = follower.current.frame(dt), m = map.current, c = el.current;
      if (!f || !m || !ready.current || !c?.clientHeight) return;
      navDisp.current = { lat: f.lat, lng: f.lng };
      me.move(navDisp.current); // position only (the drawing is set by drawMe)
      if (followRef.current && !touching.current) {
        try {
          m.jumpTo({ center: [f.lng, f.lat], zoom: f.zoom, pitch: latest.current.view3d ? 58 : 0, bearing: f.bearing ?? m.getBearing(),
            padding: { top: Math.round(c.clientHeight * 0.42), bottom: 30, left: 0, right: 0 } });
        } catch { /* map not ready */ }
      }
      if (iconRef.current !== 'photo') turnVehicle(f.bearing ?? latest.current.heading);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      dead = true; cancelAnimationFrame(raf);
      // guidance over: north up again, and me back in the middle of the screen (guidance draws me lower)
      if (map.current && ready.current) try { map.current.easeTo({ bearing: 0, pitch: pitch(), padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 600 }); } catch { /* map going away */ }
    };
  }, [!!navRoute]); // eslint-disable-line react-hooks/exhaustive-deps

  /* fly to a point */
  useEffect(() => {
    if (!focus) return;
    whenVisible(m => m.flyTo({ center: [focus.lng, focus.lat], zoom: Math.max(m.getZoom(), focus.zoom || 15), duration: 700, essential: true }));
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  /* frame several points (me + my missions, or the whole trip to a mission) */
  useEffect(() => {
    if (!fit || !fit.points.length) return;
    whenVisible(m => {
      const b = new LngLatBounds();
      for (const p of fit.points) b.extend(ll(p));
      const { width, height } = m.getContainer().getBoundingClientRect();
      const padding = fit.trip && height > 520 && width > 260 ? { top: 330, bottom: 60, left: 50, right: 90 }
        : fit.search && height > 520 && width > 260 ? { top: 120, bottom: 270, left: 45, right: 45 } // search bar on top, place card below
          : 60;
      m.fitBounds(b, { padding, maxZoom: 17, duration: 700, pitch: pitch(), bearing: m.getBearing() });
    });
  }, [fit]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { el.current?.classList.toggle('picking', !!picking); }, [picking]);

  return (
    <>
      <div ref={el} className="map" role="application" aria-label="Carte des missions" />
      <button ref={needle} type="button" className="ctl map-north" tabIndex={-1} aria-label="Remettre le nord en haut" data-testid="map-north" onClick={northUp}>
        <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 3l5 12H10z" fill="#ff3d6b" /><path d="M15 27l-5-12h10z" fill="#aeb6d4" /></svg>
      </button>
    </>
  );
}
