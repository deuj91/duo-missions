import { useEffect, useRef, useState } from 'react';
import { friendPinHtml } from './friendPins.js';
import { storyPinHtml } from './storyPin.js';
import { batteryLabel } from './battery.js';
import { fetchPlaces, placeIconUrl, PLACE_TYPES } from './places.js';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { catIcon, COLORS, distanceKm, fmtKm, initial, meMarkerHtml } from './lib.js';

// Two tile sources. OpenStreetMap needs no key (default). CARTO is prettier (separate labels) and needs a free key.
const OSM_ATTRIB = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const CARTO_ATTRIB = `${OSM_ATTRIB} &copy; <a href="https://carto.com/attributions">CARTO</a>`;
function styleFor(provider, mode, key) {
  if (provider === 'carto' && key) {
    const k = `?key=${encodeURIComponent(key)}`;
    const C = 'https://{s}.basemaps.cartocdn.com';
    return mode === 'night'
      ? { base: `${C}/dark_nolabels/{z}/{x}/{y}{r}.png${k}`, labels: `${C}/dark_only_labels/{z}/{x}/{y}{r}.png${k}`, tint: '#4a45b8', blend: 'overlay', bg: '#1a1d38', attrib: CARTO_ATTRIB, sub: 'abcd', zoom: 20 }
      : { base: `${C}/rastertiles/voyager_nolabels/{z}/{x}/{y}{r}.png${k}`, labels: `${C}/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png${k}`, tint: '#c8d9fb', blend: 'multiply', bg: '#b9cbef', attrib: CARTO_ATTRIB, sub: 'abcd', zoom: 20 };
  }
  const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  return mode === 'night'
    // night: the day map inverted into a dark one, then tinted violet
    ? { base: OSM, invert: true, tint: '#4a45b8', blend: 'overlay', bg: '#1a1d38', attrib: OSM_ATTRIB, zoom: 19 }
    : { base: OSM, tint: '#d6e2fb', blend: 'multiply', bg: '#b9cbef', attrib: OSM_ATTRIB, zoom: 19 };
}

const HEART = '<svg width="10" height="10" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z"/></svg>';
const CHECK = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#151a33" stroke-width="4" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function pinHtml(m, { color, isNew, selected, km }) {
  const badge = m.status === 'done' ? `<span class="pin-badge ok">${CHECK}</span>` : `<span class="pin-badge heart">${HEART}</span>`;
  const dist = km != null ? `<span class="pin-km">${fmtKm(km)}</span>` : '';
  return `<div class="pin${selected ? ' sel' : ''}${m.status === 'done' || isNew ? ' pulse' : ''}" style="--c:${color}">
    <div class="pin-head">${catIcon(m.category, 18)}</div><div class="pin-tail"></div>${badge}${dist}</div>`;
}
const ago = iso => {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return min < 1 ? 'à l\'instant' : min < 60 ? `il y a ${min} min` : `il y a ${Math.floor(min / 60)} h`;
};

/**
 * Real map (OpenStreetMap / CARTO) with mission markers, my position, my partner's position and a route line.
 * Leaflet is driven imperatively; React only passes data in.
 */
export default function MapView({
  missions, slotOf, myPos, accuracy, heading, partner, partnerPhoto, me: meUser, myPhoto, picking, draftPos, selected, newIds, focus, fit,
  follow, mapStyle, tiles, satellite = false, initial: start, onSelect, onPick, onMove, onUserMove, onPartner,
  showPlaces = true, place = null, onPlace, found = null, myPlaces = null, territory = null, navRoute = null, storyPins = null, friendsPos = null,
}) {
  const el = useRef(null);
  const map = useRef(null);
  const layers = useRef({});
  const cb = useRef({});
  cb.current = { onSelect, onPick, onMove, onUserMove, onPartner, onPlace, picking, showPlaces: showPlaces && !found };
  const pending = useRef(null); // a camera move asked while the map was hidden (size 0)
  // run a camera move once the map has a real size; a failed move must never take the app down
  const safe = fn => m => {
    try { m.invalidateSize(false); fn(m); } catch (e) { console.warn('map move skipped:', e.message); }
  };
  const whenVisible = fn => {
    const m = map.current;
    if (!m) return;
    const c = m.getContainer();
    if (c.clientWidth > 0 && c.clientHeight > 0) safe(fn)(m); else pending.current = safe(fn);
  };

  /* create the map once */
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false, attributionControl: true, worldCopyJump: true, zoomSnap: 0.5 })
      .setView([start.lat, start.lng], start.zoom || 14);
    m.attributionControl.setPrefix(false);
    // credits folded into a small (i), opened by a tap
    const ac = m.attributionControl.getContainer();
    ac.classList.add('folded');
    ac.setAttribute('role', 'button'); ac.setAttribute('tabindex', '0'); ac.setAttribute('aria-label', 'Crédits de la carte');
    L.DomEvent.on(ac, 'click', e => { if (e.target.tagName !== 'A') ac.classList.toggle('folded'); });
    const tint = m.createPane('tint');
    tint.style.zIndex = 250; tint.style.pointerEvents = 'none';
    const labels = m.createPane('labels');
    labels.style.zIndex = 300; labels.style.pointerEvents = 'none';
    m.createPane('route').style.zIndex = 420;
    layers.current.pins = L.layerGroup().addTo(m);
    layers.current.me = L.layerGroup().addTo(m);
    layers.current.partner = L.layerGroup().addTo(m);
    layers.current.draft = L.layerGroup().addTo(m);
    layers.current.route = L.layerGroup().addTo(m);
    m.createPane('places').style.zIndex = 410;
    layers.current.places = L.layerGroup().addTo(m);
    m.on('click', e => {
      if (cb.current.picking) cb.current.onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng });
      else cb.current.onPlace?.(null);
    });
    m.on('moveend', () => { const c = m.getCenter(); cb.current.onMove?.({ lat: c.lat, lng: c.lng, zoom: m.getZoom() }); loadPlaces(); });
    m.on('dragstart', () => cb.current.onUserMove?.()); // the user takes the camera: stop following
    map.current = m;
    const ro = new ResizeObserver(() => {
      if (!el.current || el.current.clientWidth === 0) return;
      m.invalidateSize();
      const fn = pending.current;
      pending.current = null;
      if (fn) fn(m);
    });
    ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* good addresses: tappable icons, fetched for the area on screen */
  const placesReq = useRef(null);
  const placesTimer = useRef(null);
  const loadPlaces = () => {
    clearTimeout(placesTimer.current);
    placesTimer.current = setTimeout(async () => {
      const m = map.current, g = layers.current.places;
      if (!m || !g || !el.current) return;
      if (!cb.current.showPlaces || m.getZoom() < 14) { g.clearLayers(); el.current.dataset.places = '0'; return; }
      placesReq.current?.abort();
      const ac = new AbortController(); placesReq.current = ac;
      const b = m.getBounds();
      try {
        const list = await fetchPlaces([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()], ac.signal);
        if (ac.signal.aborted || !map.current) return;
        g.clearLayers();
        for (const p of list) {
          const icon = L.icon({ iconUrl: placeIconUrl(p.type), iconSize: [30, 30], iconAnchor: [15, 15], className: 'lplace' });
          L.marker([p.lat, p.lng], { icon, pane: 'places', title: `${p.name} (${PLACE_TYPES[p.type]?.label || ''})`, keyboard: true })
            .on('click', ev => { L.DomEvent.stopPropagation(ev); if (!cb.current.picking) cb.current.onPlace?.(p); })
            .addTo(g);
        }
        el.current.dataset.places = String(list.length);
      } catch (e) { if (e.name !== 'AbortError') console.warn('adresses indisponibles :', e.message); }
    }, 600);
  };
  useEffect(() => { loadPlaces(); }, [showPlaces, !!found]); // eslint-disable-line react-hooks/exhaustive-deps
  // search results ("boulangerie"): only them while the search is open; the usual places come back when it closes
  const foundGroup = useRef(null);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!foundGroup.current) foundGroup.current = L.layerGroup().addTo(m);
    const g = foundGroup.current;
    g.clearLayers();
    for (const p of found || []) {
      const icon = L.icon({ iconUrl: placeIconUrl(PLACE_TYPES[p.type] ? p.type : 'other'), iconSize: [34, 34], iconAnchor: [17, 17], className: 'lplace lfound' });
      L.marker([p.lat, p.lng], { icon, title: p.name, keyboard: true, zIndexOffset: 500 })
        .on('click', ev => { L.DomEvent.stopPropagation(ev); if (!cb.current.picking) cb.current.onPlace?.(p); })
        .addTo(g);
    }
    if (el.current) el.current.dataset.found = String(found ? found.length : 0);
  }, [found]);
  // my saved places (maison, travail…)
  const mineGroup = useRef(null);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!mineGroup.current) mineGroup.current = L.layerGroup().addTo(m);
    mineGroup.current.clearLayers();
    for (const z of myPlaces || []) {
      const icon = L.divIcon({ className: 'myplace-wrap', html: `<div class="myplace"><span>${esc(z.emoji)}</span></div>`, iconSize: [34, 40], iconAnchor: [17, 40] });
      L.marker([z.lat, z.lng], { icon, title: z.name, keyboard: true, zIndexOffset: 400 })
        .on('click', ev => { L.DomEvent.stopPropagation(ev); if (!cb.current.picking) cb.current.onPlace?.({ id: `z:${z.id}`, type: 'other', name: z.name, lat: z.lat, lng: z.lng, mine: true }); })
        .addTo(mineGroup.current);
    }
  }, [myPlaces]);
  // my people's stories where they were taken
  const storyGroup = useRef(null);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!storyGroup.current) storyGroup.current = L.layerGroup().addTo(m);
    storyGroup.current.clearLayers();
    for (const x of storyPins || []) {
      const icon = L.divIcon({ className: 'story-pin-wrap', html: storyPinHtml(x), iconSize: [46, 56], iconAnchor: [23, 56] });
      L.marker([x.lat, x.lng], { icon, title: `Story de ${x.name}`, keyboard: true, zIndexOffset: 450 })
        .on('click', ev => { L.DomEvent.stopPropagation(ev); window.dispatchEvent(new CustomEvent('dm-story-open', { detail: { userId: x.userId, storyId: x.id } })); })
        .addTo(storyGroup.current);
    }
  }, [storyPins]);
  // « Territoires »
  const terrGroup = useRef(null);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!terrGroup.current) terrGroup.current = L.layerGroup().addTo(m);
    terrGroup.current.clearLayers();
    for (const c of territory?.cells || []) {
      const col = c.n >= 8 ? '#ffd36e' : c.n >= 3 ? '#ff3d8b' : '#7c4dff';
      L.rectangle([[c.lat, c.lng], [c.lat + territory.size, c.lng + territory.size]], { color: col, weight: 1.5, fillColor: col, fillOpacity: 0.3, interactive: false }).addTo(terrGroup.current);
    }
    if (el.current) el.current.dataset.territory = String((territory?.cells || []).length);
  }, [territory]);
  useEffect(() => () => { clearTimeout(placesTimer.current); placesReq.current?.abort(); }, []);
  // the tapped place gets a pink ring
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layers.current.sel?.remove(); layers.current.sel = null;
    if (place) {
      const g = L.layerGroup().addTo(m);
      L.circleMarker([place.lat, place.lng], { radius: 20, color: '#ff3d8b', weight: 3, fillColor: '#ff3d8b', fillOpacity: 0.15, pane: 'places', interactive: false }).addTo(g);
      // a place found by the search may have no icon on the map yet
      if (place.gid && PLACE_TYPES[place.type]) L.marker([place.lat, place.lng], { icon: L.icon({ iconUrl: placeIconUrl(place.type), iconSize: [30, 30], iconAnchor: [15, 15], className: 'lplace' }), pane: 'places', interactive: false }).addTo(g);
      layers.current.sel = g;
    }
  }, [place]);

  /* day / night style, on the tile source the server chose */
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const st0 = styleFor(tiles?.provider, mapStyle, tiles?.key);
    // satellite: aerial photos, with the street names of the dark style on top
    const st = satellite ? { ...st0, base: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', sub: null,
      attrib: 'Imagerie © Esri, Maxar, Earthstar Geographics', invert: false, tint: 'transparent', blend: 'normal', bg: '#1b2a1b',
      labels: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}' } : st0;
    for (const k of ['base', 'labels', 'tint']) { layers.current[k]?.remove(); layers.current[k] = null; }
    layers.current.base = L.tileLayer(st.base, {
      maxZoom: st.zoom, maxNativeZoom: 19, attribution: st.attrib, className: `tiles-base${st.invert ? ' tiles-invert' : ''}`,
      ...(st.sub ? { subdomains: st.sub } : {}), crossOrigin: false,
    }).addTo(m);
    m.getPane('tint').style.mixBlendMode = st.blend;
    layers.current.tint = L.rectangle([[-85, -540], [85, 540]], { pane: 'tint', renderer: L.svg({ pane: 'tint' }), stroke: false, fillColor: st.tint, fillOpacity: 1, interactive: false }).addTo(m);
    if (st.labels) layers.current.labels = L.tileLayer(st.labels, { subdomains: st.sub, maxZoom: st.zoom, pane: 'labels', className: 'tiles-labels' }).addTo(m);
    el.current.style.background = st.bg;
    el.current.dataset.style = mapStyle;
    el.current.dataset.tiles = 'osm';
    el.current.dataset.engine = 'lite';
    el.current.dataset.ready = '1';
    el.current.dataset.sat = satellite ? '1' : '0';
  }, [mapStyle, tiles, satellite]);

  /* mission markers */
  useEffect(() => {
    const g = layers.current.pins;
    if (!g) return;
    g.clearLayers();
    for (const ms of missions) {
      const color = COLORS[slotOf(ms.toUser)] || '#ccc';
      const icon = L.divIcon({
        className: 'pin-wrap',
        html: pinHtml(ms, { color, isNew: newIds.has(ms.id), selected: ms.id === selected?.id, km: distanceKm(myPos, ms) }),
        iconSize: [44, 54], iconAnchor: [22, 52],
      });
      L.marker([ms.lat, ms.lng], { icon, keyboard: true, title: ms.title, zIndexOffset: ms.id === selected?.id ? 1000 : 0, riseOnHover: true })
        .on('click', ev => { L.DomEvent.stopPropagation(ev); if (!cb.current.picking) cb.current.onSelect?.(ms.id); })
        .addTo(g);
    }
  }, [missions, selected, newIds, slotOf, myPos]);

  /* my position: a dot, or an arrow pointing where I walk */
  useEffect(() => {
    const g = layers.current.me;
    if (!g) return;
    g.clearLayers();
    if (!myPos) return;
    if (accuracy && accuracy < 2000) L.circle([myPos.lat, myPos.lng], { radius: accuracy, color: '#4fb3ff', weight: 1, fillOpacity: 0.1, interactive: false }).addTo(g);
    const html = meMarkerHtml({ photo: myPhoto, name: meUser?.name, color: COLORS[meUser?.slot] || '#2f8bff', heading, turn: true });
    L.marker([myPos.lat, myPos.lng], {
      icon: L.divIcon({ className: 'me-wrap', html, iconSize: [54, 54], iconAnchor: [27, 27] }), interactive: false, keyboard: false, zIndexOffset: 500,
    }).addTo(g);
  }, [myPos, accuracy, heading, myPhoto, meUser?.name, meUser?.slot]);

  /* partner's live position (redrawn every minute so the age stays right) */
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick(x => x + 1), 60_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const g = layers.current.partner;
    if (!g) return;
    g.clearLayers();
    const loc = partner?.location;
    if (!loc) return;
    const face = partnerPhoto ? `<img src="${esc(partnerPhoto)}" alt="">` : `<b>${esc(initial(partner.name))}</b>`;
    L.marker([loc.lat, loc.lng], {
      icon: L.divIcon({
        className: 'mate-wrap', iconSize: [48, 64], iconAnchor: [24, 24],
        html: `<div class="mate${Date.now() - Date.parse(loc.at) > 5 * 60_000 ? ' stale' : ''}" style="--c:${COLORS[partner.slot]}"><div class="mate-face">${face}</div>${loc.driving ? '<span class="mate-drive">🚗</span>' : ''}<span class="mate-tag">${esc(partner.name)} · ${loc.driving ? 'au volant · ' : ''}${Date.now() - Date.parse(loc.at) > 5 * 60_000 ? 'app fermée · ' : ''}${esc(ago(loc.at))}${partner.battery ? ` · ${esc(batteryLabel(partner.battery))}` : ''}</span></div>`,
      }),
      title: `${partner.name}, ${ago(loc.at)}`, keyboard: true, zIndexOffset: 400,
    }).on('click', ev => { L.DomEvent.stopPropagation(ev); cb.current.onPartner?.(); }).addTo(g);
  }, [partner, partnerPhoto, tick]);

  /* friends who share their position with me */
  const friendGroup = useRef(null);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!friendGroup.current) friendGroup.current = L.layerGroup().addTo(m);
    friendGroup.current.clearLayers();
    for (const f of friendsPos || []) {
      L.marker([f.location.lat, f.location.lng], { icon: L.divIcon({ className: 'mate-wrap', iconSize: [48, 64], iconAnchor: [24, 24], html: friendPinHtml(f) }), title: f.name, keyboard: true, zIndexOffset: 390 })
        .on('click', ev => { L.DomEvent.stopPropagation(ev); cb.current.onUserMove?.(); m.setView([f.location.lat, f.location.lng], Math.max(m.getZoom(), 16)); }).addTo(friendGroup.current);
    }
  }, [friendsPos, tick]);

  /* draft marker while creating */
  useEffect(() => {
    const g = layers.current.draft;
    if (!g) return;
    g.clearLayers();
    if (!draftPos) return;
    L.marker([draftPos.lat, draftPos.lng], {
      icon: L.divIcon({ className: 'pin-wrap', html: '<div class="pin draft" style="--c:#ff3d8b"><div class="pin-head">+</div><div class="pin-tail"></div></div>', iconSize: [44, 54], iconAnchor: [22, 52] }),
      interactive: false,
    }).addTo(g);
  }, [draftPos]);

  /* GPS-style dashed line from me to the open mission */
  useEffect(() => {
    const g = layers.current.route;
    if (!g) return;
    g.clearLayers();
    el.current.dataset.route = navRoute?.length > 1 ? 'nav' : '0';
    if (navRoute?.length > 1) { // in-app guidance: the real road, solid and thick
      const pts = navRoute.map(([lng, lat]) => [lat, lng]);
      L.polyline(pts, { pane: 'route', color: '#ffffff', weight: 13, opacity: 0.9, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(g);
      L.polyline(pts, { pane: 'route', color: getComputedStyle(document.documentElement).getPropertyValue('--map-tint').trim() || '#ff3d8b', weight: 8, lineCap: 'round', lineJoin: 'round', interactive: false, className: 'route-nav' }).addTo(g);
      return;
    }
    if (!myPos || !selected || selected.status === 'validated') return;
    const pts = [[myPos.lat, myPos.lng], [selected.lat, selected.lng]];
    L.polyline(pts, { pane: 'route', color: '#ffffff', weight: 9, opacity: 0.9, lineCap: 'round', interactive: false, className: 'route-casing' }).addTo(g);
    L.polyline(pts, { pane: 'route', color: '#ff3d8b', weight: 5, dashArray: '2 12', lineCap: 'round', interactive: false, className: 'route-line' }).addTo(g);
  }, [myPos, selected, navRoute]);

  /* follow me: the camera glides along when I move (not for GPS jitter, and not over a framing just made) */
  const followed = useRef(null);
  useEffect(() => {
    if (!follow) { followed.current = null; return; }
    if (!myPos) return;
    const moved = followed.current ? distanceKm(followed.current, myPos) : Infinity;
    if (followed.current && moved < 0.015) return;
    const first = !followed.current;
    followed.current = myPos;
    if (first && fit) return; // the first fix already framed me with my missions
    if (navRoute?.length > 1) { whenVisible(m => m.setView([myPos.lat, myPos.lng], Math.max(m.getZoom(), 17), { animate: true, duration: 0.8 })); return; }
    whenVisible(m => m.panTo([myPos.lat, myPos.lng], { animate: true, duration: 0.8 }));
  }, [follow, myPos, !!navRoute]); // eslint-disable-line react-hooks/exhaustive-deps

  /* fly to a point */
  useEffect(() => {
    if (!focus) return;
    whenVisible(m => {
      const z = Math.max(m.getZoom(), focus.zoom || 15);
      if (m.getSize().x > 0) m.flyTo([focus.lat, focus.lng], z, { duration: 0.6 }); else m.setView([focus.lat, focus.lng], z);
    });
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  /* frame several points (me + my missions) */
  useEffect(() => {
    if (!fit || !fit.points.length) return;
    const b = L.latLngBounds(fit.points.map(p => [p.lat, p.lng]));
    // a trip preview leaves room for the mission card on top and the buttons on the right
    whenVisible(m => {
      const size = m.getSize();
      // the trip preview leaves room for the card on top and the buttons on the right, when the screen allows it
      const pad = fit.trip && size.y > 520 && size.x > 260 ? { paddingTopLeft: [50, 330], paddingBottomRight: [90, 60] }
        : fit.search && size.y > 520 && size.x > 260 ? { paddingTopLeft: [45, 120], paddingBottomRight: [45, 270] } : { padding: [50, 50] };
      const z = m.getBoundsZoom(b, false, L.point((pad.padding?.[0] || 70) * 2, (pad.padding?.[1] || 390)));
      if (!Number.isFinite(z) || size.x <= 0 || size.y <= 0) { m.setView(b.getCenter(), 15); return; }
      m.flyToBounds(b, { ...pad, maxZoom: 17, duration: 0.6 });
    });
  }, [fit]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { el.current?.classList.toggle('picking', !!picking); }, [picking]);

  return <div ref={el} className="map" role="application" aria-label="Carte des missions" />;
}
