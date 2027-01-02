import { say } from './i18n.js';
import { PushNudge } from './Welcome.jsx';
import { CalendarRow, ShopRow } from './Extras.jsx';
import { useBgNow } from './bgMusic.js';
import LocationWho from './LocationWho.jsx';
import { useFriendsPos } from './friendPins.js';
import { on as shows } from '../../shared/features.js';
import { PlaylistCard } from './Music.jsx';
import Hub from './Hub.jsx';
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Collection from './Collection.jsx';
import { useStoryMaker, useStories } from './Stories.jsx';
import { later } from './lazy.jsx';
import MomentCard from './Moment.jsx';
import { pairKey } from './wishKey.js';
const Wishes = later(() => import('./Wishes.jsx'));
const Planner = later(() => import('./Planner.jsx'));
import SeasonCard from './Season.jsx';
import { radio } from './radio.js';
const NoteCompose = later(() => import('./Notes.jsx'), 'NoteCompose');
const NoteView = later(() => import('./Notes.jsx'), 'NoteView');
const Midpoint = later(() => import('./Midpoint.jsx'));
import { missionCategory, splitMission } from '../../shared/missionText.js';
import { dayKey } from '../../shared/challenges.js';
const WeekRecap = later(() => import('./Recap.jsx'));
// The map engine is the heaviest part: it loads in parallel so the rest of the app shows at once.
// Vector map (smooth, in the app's own colours) when the phone can; otherwise, or if it fails, the simple image map.
const retry = load => () => load().catch(() => new Promise(r => setTimeout(r, 800)).then(load));
const MapView = lazy(retry(() => import('./MapView.jsx')));
const LiteMapView = lazy(retry(() => import('./LiteMapView.jsx')));

class MapBoundary extends Component {
  constructor(p) { super(p); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { this.props.onError(error); }
  render() { return this.state.failed ? null : this.props.children; }
}
import { useDuo, DuoPicker, FriendDuo, NoDuo } from './DuoPick.jsx';
const LevelUp = later(() => import('./LevelUp.jsx'));
import MissionsView from './MissionsView.jsx';
import MissionCard from './MissionCard.jsx';
const CreateMission = later(() => import('./CreateMission.jsx'));
import DuoView from './DuoView.jsx';
import { useCompass, askCompass } from './compass.js';
import { MapThemesSheet } from './Rewards.jsx';
const Shop = later(() => import('./Shop.jsx'));
import BriefView from './BriefView.jsx';
import ProgressView from './ProgressView.jsx';
const Settings = later(() => import('./Settings.jsx'));
import PlaceCard from './PlaceCard.jsx';
import MoodBanner from './MoodBanner.jsx';
import { useSwipeTabs } from './swipe.js';
const MapSearch = later(() => import('./MapSearch.jsx'));
const StreetView = later(() => import('./StreetView.jsx'));
import { backgroundLocation } from './native.js';
import LocationFix from './LocationFix.jsx';
import { TripBar, useTripKeepAlive } from './Trip.jsx';
import { setAccent } from './theme.js';
import { readBattery } from './battery.js';
import { SosBars, SosSettings } from './Sos.jsx';
import { DeliverySettings } from './Delivery.jsx';
import { OfferPrompt } from './Offers.jsx';
import { PeopleDrawer } from './Circle.jsx';
import { PLACE_TYPES } from './places.js';
import { Sheet, Confirm, Lightbox, Avatar, useAvatar } from './ui.jsx';
import { MapSky } from './Fete.jsx';
import { EventHome, ActivityFeed } from './Engage.jsx';
const Companion = later(() => import('./Companion.jsx'));
const Navigate = later(() => import('./Navigate.jsx'));
import { api, store, distanceKm, REWARD_IDEAS, reverseGeocode, money, compressImage, statsFor, ACHIEVEMENTS, fanfare, reportError, canUseVectorMap, weekStartLocal, weekScore, recapLine, rankOf } from './lib.js';

const DEFAULT_VIEW = { lat: 48.8566, lng: 2.3522, zoom: 12 };
const ADDR_WAIT = 'Recherche de l\'adresse…';

/** The first minute explains why before the phone asks; « plus tard » is respected until « Activer » */
const geoHeld = id => store.get('loove_test_nowelcome') !== '1' && (!store.get(`loove_welcome_${id}`) || store.get('loove_geo_later') === '1');
function useGeo(myId) {
  const [g, setG] = useState({ pos: null, acc: null, heading: null, err: '' });
  const [try_, setTry] = useState(0); // asking again restarts the watch (after allowing it in the settings)
  const retry = useCallback(() => setTry(n => n + 1), []);
  useEffect(() => { window.addEventListener('dm-welcomed', retry); return () => window.removeEventListener('dm-welcomed', retry); }, [retry]);
  useEffect(() => {
    if (geoHeld(myId)) { setG(x => ({ ...x, later: true })); return; }
    if (!('geolocation' in navigator)) { setG(x => ({ ...x, err: 'La géolocalisation n\'est pas disponible sur cet appareil.' })); return; }
    const id = navigator.geolocation.watchPosition(
      p => setG(prev => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        // ignore jitter under 5 m so the map does not redraw for nothing
        const moving = Number.isFinite(p.coords.heading) && (p.coords.speed || 0) > 0.6;
        const heading = moving ? p.coords.heading : null;
        // when moving, every fix counts (guidance glides between them); standing still, under 5 m is jitter
        const still = (p.coords.speed || 0) < 0.6;
        if (prev.pos && still && distanceKm(prev.pos, pos) < 0.005 && Math.abs((prev.acc || 0) - p.coords.accuracy) < 5 && (heading == null) === (prev.heading == null)) return prev;
        window.__looveHere = { ...pos, at: Date.now() }; // for a story's place, without asking the phone again
        return { pos, acc: p.coords.accuracy, heading, speed: Number.isFinite(p.coords.speed) ? p.coords.speed : null, at: Date.now(), err: '', denied: false, later: false };
      }),
      e => setG(x => ({ ...x, later: false, denied: e.code === 1, err: e.code === 1 ? 'Localisation refusée : autorise-la dans les réglages pour voir ta position et les distances.' : 'Position introuvable pour le moment.' })),
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [try_, myId]);
  return { ...g, retry };
}

const NAV_ICONS = {
  map: '<path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
  missions: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>',
  duo: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  collection: '<path d="M6 3h12l3 5-9 13L3 8z"/><path d="M3 8h18M9 3 7.5 8 12 21M15 3l1.5 5L12 21"/>',
  pet: '<ellipse cx="12" cy="16" rx="4.6" ry="3.8"/><circle cx="5.8" cy="10.6" r="2"/><circle cx="9.4" cy="6.6" r="2.1"/><circle cx="14.6" cy="6.6" r="2.1"/><circle cx="18.2" cy="10.6" r="2"/>',
};
const FIRST = ['Me rapporter un café ☕', 'Passer prendre du pain 🥖', 'Me faire une surprise 🎁'];
/** An empty map says what to do first: invite, then a first mission almost ready. */
function StartCard({ duo, geo, onGeo, onInvite, onIdea }) {
  return (
    <div className="empty start" data-testid="start-card">
      {duo ? (<>
        <b>{`Ta première mission pour ${duo.name}`}</b>
        <div className="st-ideas">{FIRST.map(t => <button key={t} type="button" onClick={() => onIdea(say(t))}>{t}</button>)}</div>
      </>) : (<>
        <b>Il manque quelqu'un</b>
        <p>Invite un proche : vous vous verrez sur la carte et vous enverrez des missions.</p>
        <button type="button" className="btn wide" onClick={onInvite} data-testid="start-invite">Inviter un proche</button>
      </>)}
      {geo.later && !geo.denied && <button type="button" className="link st-geo" onClick={onGeo}>📍 Activer ma position</button>}
    </div>
  );
}
const NOBODY = { id: '', name: 'ton duo', slot: 'B' };
const emptyDraft = () => ({ title: '', description: '', category: null, pos: null, address: '' }); // category: guessed from the words when sent

export default function Main({ state: raw, reload, logout, fb }) {
  // cancelled missions are gone from the game (they stay in the data so the other phone can say so)
  const state = useMemo(() => ({ ...raw, missions: raw.missions.filter(m => m.status !== 'cancelled') }), [raw]);
  const { me, missions, rewards, purchases, balances } = state;
  // my couple (may be none: the app works the same with friends only, or alone)
  const couplePartner = state.partner || null;
  const partner = couplePartner || NOBODY;
  const { toast, banner } = fb;
  const story = useStoryMaker(toast); // « + Story » right on the map
  // my people's stories that have a place: one bubble per person on the map (the latest one, with how many)
  const [storyList] = useStories();
  const storyPins = useMemo(() => (storyList || []).flatMap(g => {
    const withPlace = g.stories.filter(x => x.place);
    if (!withPlace.length) return [];
    const last = withPlace[withPlace.length - 1];
    return [{ id: last.id, userId: g.user.id, name: g.user.id === state.me.id ? 'Toi' : g.user.name, lat: last.place.lat, lng: last.place.lng, place: last.place.name, unseen: g.stories.some(x => !x.seen), mine: g.user.id === state.me.id, count: withPlace.length }];
  }), [storyList, state.me.id]);
  // everyone I can play with: my couple and my friends (names and colours of missions)
  const peopleById = useMemo(() => {
    const m = {};
    for (const f of state.circle?.friends || []) m[f.id] = f;
    for (const [id, p] of Object.entries(state.circle?.people || {})) m[id] ||= { id, ...p };
    if (couplePartner) m[couplePartner.id] = couplePartner;
    return m;
  }, [state.circle, couplePartner]);
  const who = useCallback(id => (id === me.id ? me : peopleById[id] || null), [me, peopleById]);
  const slotOf = useCallback(id => (id === me.id ? me.slot : peopleById[id]?.slot || 'B'), [me.id, me.slot, peopleById]);
  const nameOf = id => (id === me.id ? me.name : peopleById[id]?.name || 'ton proche');
  // my duo of the moment (my couple by default, or a friend), chosen from the title
  const { duo, people: duoPeople, choose: chooseDuo, isCouple } = useDuo(state);
  const bal = id => balances[id] || { earned: 0, spent: 0, balance: 0 };
  // a new level: the padlock breaks (once per level, remembered on this phone)
  const myRank = rankOf(bal(me.id).earned);
  const [levelUp, setLevelUp] = useState(null);
  useEffect(() => {
    const k = `loove_level_${me.id}`, seen = Number(store.get(k) || 0);
    if (shows('scores') && seen && myRank.level > seen) setLevelUp(myRank);
    if (myRank.level !== seen) store.set(k, String(myRank.level));
  }, [myRank.level, me.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Brief and Progrès now live in « Nous »
  const [tab, setTab] = useState(() => { const t = store.get('dm_tab'); return t === 'brief' || t === 'progress' ? 'duo' : ['map', 'missions', 'duo', 'collection', 'pet'].includes(t) ? t : 'map'; });
  const [sheet, setSheet] = useState(null); // 'create' | 'settings' | null
  const filter = 'all'; // every mission on the map
  const [selected, setSelected] = useState(null);
  const [focus, setFocus] = useState(null);
  const [draft, setDraft] = useState(null);
  const [picking, setPicking] = useState(false);
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [place, setPlace] = useState(null); // a good address tapped on the map
  const [searching, setSearching] = useState(false); // "je cherche une pharmacie"
  const [showPlaces, setShowPlaces] = useState(() => store.get('dm_places') !== 'off');
  const [found, setFound] = useState(null); // search results shown alone on the map
  // the new shell (bottom tab bar): the "Mes proches" button docks into it
  useEffect(() => { document.documentElement.dataset.shell = '1'; return () => { delete document.documentElement.dataset.shell; }; }, []);
  const [view3d, setView3d] = useState(() => store.get('dm_view') !== '2d');
  const [satellite, setSatellite] = useState(() => store.get('dm_sat') === '1'); // real aerial photos
  const [svPick, setSvPick] = useState(false); // next tap on the map opens Street View there
  // choosing a place for a form (home, a favourite place, a destination) right on this map
  const [pointPick, setPointPick] = useState(null); // { label, done, cancel, pos?, name? }
  useEffect(() => {
    const h = e => {
      e.detail.handled = true;
      setSvPick(false); setPicking(false); setSelected(null); setPlace(null); setFollow(false); setTab('map');
      setPointPick({ ...e.detail });
      if (e.detail.start) setFocus({ lat: e.detail.start.lat, lng: e.detail.start.lng, zoom: 17, k: Date.now() });
    };
    window.addEventListener('dm-pick-point', h);
    return () => window.removeEventListener('dm-pick-point', h);
  }, []);
  useEffect(() => {
    // the menus stay open underneath (nothing typed is lost), just hidden while the map is used
    if (pointPick) document.documentElement.dataset.pointpick = '1'; else delete document.documentElement.dataset.pointpick;
    return () => { delete document.documentElement.dataset.pointpick; };
  }, [!!pointPick]); // eslint-disable-line react-hooks/exhaustive-deps
  // the street under the pin, to be sure it's the right spot
  useEffect(() => {
    const pos = pointPick?.pos;
    if (!pos) return undefined;
    let live = true;
    fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=fr&lat=${pos.lat}&lon=${pos.lng}`)
      .then(r => (r.ok ? r.json() : null)).then(d => {
        const a = d?.address; if (!live || !a) return;
        const name = [[a.house_number, a.road].filter(Boolean).join(' '), a.city || a.town || a.village || a.suburb].filter(Boolean).join(', ');
        if (name) setPointPick(pp => (pp && pp.pos === pos ? { ...pp, name } : pp));
      }).catch(() => {});
    return () => { live = false; };
  }, [pointPick?.pos]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sv, setSv] = useState(null); // { pos, name }
  const [now, setNow] = useState(Date.now());
  const [follow, setFollow] = useState(true);
  const [engine, setEngine] = useState(() => {
    let lite = false;
    try { lite = sessionStorage.getItem('dm_map_lite') === __BUILD_ID__; } catch { /* private mode */ }
    return canUseVectorMap() && !lite ? 'gl' : 'lite'; // a new version always gets a fresh try
  });
  const mapFailed = useCallback(async err => {
    // what did the phone really receive for the map file? (sent with the report, to fix the cause)
    let got = '';
    try {
      const entry = performance.getEntriesByType('resource').map(e => e.name).reverse().find(n => /\/assets\/MapView-[^/]*\.js$/.test(n));
      if (entry) {
        const r = await fetch(entry, { cache: 'no-store' });
        got = ` | réseau: ${r.status} ${r.headers.get('content-type')} ${(await r.text()).slice(0, 40).replace(/\s+/g, ' ')}`;
        const viaSw = await caches?.match(entry);
        if (viaSw) got += ` | cache: ${viaSw.status} ${viaSw.headers.get('content-type')}`;
      }
    } catch { /* diagnostics only */ }
    reportError('carte vectorielle', { message: `${err?.message || err}${got}`, stack: err?.stack });
    // first failure in this session: forget every cached file and reload once, the fresh copy usually works
    let tried = false;
    try { tried = sessionStorage.getItem('dm_map_reloaded') === __BUILD_ID__; } catch { /* private mode */ }
    if (!tried) {
      try { sessionStorage.setItem('dm_map_reloaded', __BUILD_ID__); } catch { /* private mode */ }
      try { navigator.serviceWorker?.controller?.postMessage({ type: 'purge' }); const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch { /* no cache API */ }
      setTimeout(() => location.reload(), 300);
      return;
    }
    try { sessionStorage.setItem('dm_map_lite', __BUILD_ID__); } catch { /* private mode */ }
    setEngine('lite');
  }, []);
  const Engine = engine === 'gl' ? MapView : LiteMapView;
  const [styleChoice, setStyleChoice] = useState(() => store.get('dm_mapstyle') || 'auto');
  const hour = new Date(now).getHours();
  const mapStyle = styleChoice === 'auto' ? (hour >= 19 || hour < 7 ? 'night' : 'day') : styleChoice;
  // a map theme bought in the shop (only on the vector map), chosen in « Personnaliser » or the layers menu
  const [mapTheme, setMapTheme] = useState(() => store.get('dm_maptheme') || '');
  useEffect(() => { const on = e => setMapTheme(e.detail || ''); window.addEventListener('dm-maptheme', on); return () => window.removeEventListener('dm-maptheme', on); }, []);
  const [themesOpen, setThemesOpen] = useState(false);
  const themeOn = !!mapTheme && (me.owned || []).includes(`maptheme-${mapTheme}`);
  const cycleStyle = () => { const n = { auto: 'day', day: 'night', night: 'auto' }[styleChoice]; setStyleChoice(n); store.set('dm_mapstyle', n); toast(`Carte : ${{ auto: 'automatique (jour / nuit)', day: 'jour', night: 'nuit' }[n]}`, ''); };
  const partnerPhoto = useAvatar(partner.avatarId);
  const myPhoto = useAvatar(me.avatarId);
  const geo = useGeo(me.id);
  const askGeo = () => { store.set('loove_geo_later', null); geo.retry(); };
  const compass = useCompass(); // where I face (the phone's compass); else the direction I'm moving in

  useEffect(() => { store.set('dm_tab', tab); }, [tab]);
  // phone's time zone, so the Sunday-evening recap arrives at the right local time
  useEffect(() => {
    let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* old phone */ }
    if (tz && store.get('dm_tz') !== `${me.id}:${tz}`) api('PATCH', '/me', { tz }).then(() => store.set('dm_tz', `${me.id}:${tz}`), () => {});
  }, [me.id]);
  // « À faire ensemble »
  const wishes = state.circle?.wishes || [];
  const [wishOpen, setWishOpen] = useState(null); // { picked?, focus? }
  const [wishPick, setWishPick] = useState(false);
  useEffect(() => { const o = e => setWishOpen({ focus: e.detail || null }); window.addEventListener('dm-wishes', o); return () => window.removeEventListener('dm-wishes', o); }, []);
  const wishPair = duo ? pairKey(me, duo, couplePartner, state.couple?.id) : null;
  // « Mots cachés » on the map
  const notes = state.circle?.notes || [];
  const [noteNew, setNoteNew] = useState(null); // { picked? }
  const [noteOpen, setNoteOpen] = useState(null); // note id
  const [notePick, setNotePick] = useState(false);
  useEffect(() => { const o = () => setNoteNew({}); window.addEventListener('dm-note-new', o); const v = e => setNoteOpen(e.detail); window.addEventListener('dm-note-open', v);
    return () => { window.removeEventListener('dm-note-new', o); window.removeEventListener('dm-note-open', v); }; }, []);
  const mapMarks = useMemo(() => [
    ...(state.circle?.zones?.mine || []),
    ...notes.filter(n => n.to === me.id && !n.openedAt).map(n => ({ id: `note-${n.id}`, emoji: '💌', name: n.hint ? `Mot caché : ${n.hint}` : 'Mot caché', lat: n.zone.lat, lng: n.zone.lng, kind: 'note' })),
    ...(shows('envies') ? wishes : []).filter(w => w.lat != null && w.pair === wishPair).map(w => ({ id: `wish-${w.id}`, emoji: w.doneAt ? '✅' : '📌', name: w.title, lat: w.lat, lng: w.lng, kind: 'wish' })),
  ], [state.circle?.zones?.mine, notes, me.id, wishes, wishPair]); // eslint-disable-line react-hooks/exhaustive-deps
  // « Territoires » shown on the map
  const [terr, setTerr] = useState(null); // { data, title }
  useEffect(() => {
    const on = e => {
      const d = e.detail; setTerr(d); setTab('map'); setFollow(false);
      const cs = d.data.cells;
      if (cs.length) {
        const lat = [Math.min(...cs.map(c => c.lat)), Math.max(...cs.map(c => c.lat)) + d.data.size], lng = [Math.min(...cs.map(c => c.lng)), Math.max(...cs.map(c => c.lng)) + d.data.size];
        setFocus({ lat: (lat[0] + lat[1]) / 2, lng: (lng[0] + lng[1]) / 2, zoom: Math.max(11, Math.min(15, 15 - Math.log2(Math.max(lat[1] - lat[0], lng[1] - lng[0]) / 0.01))), k: Date.now() });
      }
    };
    window.addEventListener('dm-territory', on);
    return () => window.removeEventListener('dm-territory', on);
  }, []);
  // the evening planner
  const [planOpen, setPlanOpen] = useState(false);
  useEffect(() => { const o = () => setPlanOpen(true); window.addEventListener('dm-plan', o); return () => window.removeEventListener('dm-plan', o); }, []);
  const planQuest = async plan => {
    const [first, ...rest] = plan.steps;
    const due = new Date(new Date(plan.steps.at(-1).time).getTime() + 2 * 3600_000).toISOString();
    await api('POST', '/missions', { to: duo.id, title: first.title.slice(0, 60), category: 'sortie', description: `${plan.note} · rendez-vous à ${first.time.slice(11, 16)}`,
      lat: first.place.lat, lng: first.place.lng, address: first.place.address, dueAt: Date.parse(due) > Date.now() + 600_000 ? due : null,
      steps: rest.map(s => ({ title: s.title.slice(0, 60), lat: s.place.lat, lng: s.place.lng, address: s.place.address })) });
    setPlanOpen(false); await reload(); toast(`Sortie envoyée à ${duo.name} 🗺️`, `${plan.steps.length} étapes, à découvrir une par une`);
  };
  const planShare = async plan => {
    const body = `✨ Programme ${plan.when} :\n${plan.steps.map(s => `${s.time.slice(11, 16)} · ${s.title}${s.place.address ? ` (${s.place.address})` : ''}`).join('\n')}\n${plan.note}`;
    try { await api('POST', '/messages', { conv: duo.id === couplePartner?.id ? undefined : `dm:${[me.id, duo.id].sort().join(':')}`, body }); setPlanOpen(false); toast(`Programme envoyé à ${duo.name} 💬`, ''); }
    catch (e) { toast(e.message, '', 'bad'); }
  };
  useEffect(() => { const g = e => setTab(e.detail); window.addEventListener('dm-go-tab', g); return () => window.removeEventListener('dm-go-tab', g); }, []);
  // « À mi-chemin »
  // in-app guidance (instead of Waze): where to, and the road drawn on the map
  const [navTo, setNavTo] = useState(null);
  const [navRoute, setNavRoute] = useState(null);
  useEffect(() => {
    const go = e => {
      const t = e.detail;
      if (!Number.isFinite(t?.lat) || !Number.isFinite(t?.lng)) return;
      setSelected(null); setPlace(null); setSheet(null); setTab('map'); setFollow(true);
      setNavRoute(null); setNavTo({ ...t, k: Date.now() });
    };
    window.addEventListener('dm-navigate', go);
    return () => window.removeEventListener('dm-navigate', go);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [midOpen, setMidOpen] = useState(false);
  useEffect(() => { const o = () => setMidOpen(true); window.addEventListener('dm-midpoint', o); return () => window.removeEventListener('dm-midpoint', o); }, []);
  // the weather here
  const [weather, setWeather] = useState(null);
  const wxAt = useRef(0);
  useEffect(() => {
    if (!shows('meteo') || !geo.pos || Date.now() - wxAt.current < 20 * 60_000) return;
    wxAt.current = Date.now();
    api('GET', `/weather?lat=${geo.pos.lat.toFixed(2)}&lng=${geo.pos.lng.toFixed(2)}`).then(d => setWeather(d.weather)).catch(() => { wxAt.current = 0; });
  }, [geo.pos]);
  // « Tu rentres ? »: leaving work in the evening, one tap shares the trip home
  const [homeAsk, setHomeAsk] = useState(null); // { who: [{id, name}] }
  useEffect(() => {
    const ask = e => {
      const who = e.detail?.who;
      if (who) setHomeAsk({ who });
      else api('GET', '/trips/ask').then(d => d.home && setHomeAsk({ who: d.who })).catch(() => {});
    };
    window.addEventListener('dm-ask-home', ask);
    const goNow = () => api('GET', '/trips/ask').then(d => { if (d.who?.length) { setHomeAsk({ who: d.who }); setTimeout(() => document.querySelector('[data-testid=home-ask] .btn')?.click(), 50); } else ask({}); }).catch(() => {});
    window.addEventListener('dm-go-home', goNow);
    if (window.__looveHome) { window.__looveHome = false; ask({}); }
    return () => { window.removeEventListener('dm-ask-home', ask); window.removeEventListener('dm-go-home', goNow); };
  }, []);
  const goHome = async () => {
    const who = homeAsk?.who || [];
    setHomeAsk(null);
    if (!who.length) { window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'trip' } })); return; }
    await act(() => api('POST', '/trips', { dest: 'home', mode: 'car', people: who.map(p => p.id), circles: [], ...(geo.pos ? { from: { lat: geo.pos.lat, lng: geo.pos.lng } } : {}) }),
      () => toast('Bon retour 🏠', `${who.map(p => p.name).join(', ')} ${who.length > 1 ? 'suivent' : 'suit'} ton trajet`));
  };
  // « Votre semaine » asked by a notification: go to « Nous », the story opens there
  useEffect(() => {
    const go = () => { setTab('duo'); setTimeout(() => window.dispatchEvent(new CustomEvent('dm-recap')), 350); };
    if (window.__looveRecap) setTab('duo');
    window.addEventListener('dm-recap-open', go);
    return () => window.removeEventListener('dm-recap-open', go);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // first opening of a new week: last week's recap, once
  useEffect(() => {
    const wk = weekStartLocal();
    const key = `${me.id}:${new Date(wk).toISOString().slice(0, 10)}`;
    const seenWk = store.get('dm_recap');
    if (seenWk === key) return;
    store.set('dm_recap', key);
    if (!seenWk) return; // first time ever on this phone: nothing to recap yet
    if (!couplePartner || !shows('scores')) return;
    const last = weekScore(missions, [me.id, partner.id], wk - 7 * 86400_000, wk);
    if (last[me.id] || last[partner.id]) banner('Récap de la semaine', recapLine(me, partner, last));
  }, [me.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const [initialView] = useState(() => {
    const saved = store.json('dm_view', null);
    if (saved && Number.isFinite(saved.lat)) return saved;
    const m = missions[0];
    return m ? { lat: m.lat, lng: m.lng, zoom: 14 } : DEFAULT_VIEW;
  });
  const onMove = useCallback(v => store.set('dm_view', JSON.stringify(v)), []);

  /* "new mission" markers, remembered per device */
  const seenKey = `dm_seen_${me.id}`;
  const [seen, setSeen] = useState(() => new Set(store.json(seenKey, [])));
  const markSeen = useCallback(id => {
    setSeen(s => {
      if (s.has(id)) return s;
      const n = new Set(s); n.add(id);
      store.set(seenKey, JSON.stringify([...n].slice(-500)));
      return n;
    });
  }, [seenKey]);
  const newIds = useMemo(() => new Set(missions.filter(m => m.toUser === me.id && m.status === 'open' && !seen.has(m.id)).map(m => m.id)), [missions, seen, me.id]);
  const visible = useMemo(() => missions.filter(m => m.status !== 'validated'
    && (filter === 'all' || (filter === 'me' && m.toUser === me.id) || (filter === 'gave' && m.fromUser === me.id))), [missions, filter, me.id]);
  const todo = missions.filter(m => newIds.has(m.id) || (m.fromUser === me.id && m.status === 'done')).length;

  /* first GPS fix: frame me and my open missions nearby */
  const centred = useRef(false);
  const [fit, setFit] = useState(null);
  useEffect(() => {
    if (!geo.pos || centred.current) return;
    centred.current = true;
    if (selected) return;
    const near = missions.filter(m => m.status !== 'validated' && (m.toUser === me.id || m.status === 'done') && distanceKm(geo.pos, m) < 15);
    if (near.length) setFit({ points: [geo.pos, ...near], k: Date.now() });
    else setFocus({ ...geo.pos, zoom: 15, k: Date.now() });
  }, [geo.pos, selected, missions, me.id]);

  /* achievements: celebrate the ones unlocked since last time */
  const myStats = useMemo(() => statsFor(me.id, missions, purchases), [me.id, missions, purchases]);
  useEffect(() => {
    const key = `dm_ach_${me.id}`;
    const before = store.json(key, null);
    store.set(key, JSON.stringify(myStats.unlocked));
    if (!before || !shows('scores')) return; // first run on this phone: no fireworks for old achievements
    for (const id of myStats.unlocked.filter(x => !before.includes(x))) {
      const a = ACHIEVEMENTS.find(x => x.id === id);
      toast(`Succès débloqué : ${a.title}`, a.desc, '', () => { setTab('duo'); setTimeout(() => window.dispatchEvent(new CustomEvent('dm-fold', { detail: 'progress' })), 80); });
    }
  }, [myStats, me.id, toast]);

  /* share my position with my partner (only if I turned it on): on a move of 30 m, or every 20 s at most */
  // a refused or failed send is retried a few seconds later; a heartbeat every minute keeps "il y a x min" honest
  const sent = useRef({ at: 0, pos: null });
  const [beat, setBeat] = useState(0);
  // a trip in progress ("je rentre") also sends the position, even when the map sharing is off
  const myTrip = (state.circle?.trips || []).some(t => t.by === me.id && t.status === 'active');
  // an SOS of mine also sends the position, often (the people alerted follow it live)
  const onSos = (state.circle?.sos || []).some(x => x.by === me.id && x.status === 'active');
  const onTrip = myTrip || onSos;
  const sending = me.shareLocation || onTrip;
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') setBeat(b => b + 1); }, onTrip ? 20_000 : 60_000);
    // back in the app: send the position at once (it pauses while the app is in the background)
    const back = () => { if (document.visibilityState === 'visible') { sent.current = { at: 0, pos: null }; setBeat(b => b + 1); } };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [sending, onTrip]);
  useEffect(() => {
    if (!sending || !geo.pos) return;
    const t = Date.now(), last = sent.current;
    if (last.pos && t - last.at < (onTrip ? 8000 : 20_000) && distanceKm(last.pos, geo.pos) < 0.03) return;
    sent.current = { at: t, pos: geo.pos };
    let retry;
    const again = () => { sent.current = { at: 0, pos: null }; retry = setTimeout(() => setBeat(b => b + 1), 5000); };
    const pos = { lat: geo.pos.lat, lng: geo.pos.lng, acc: geo.acc, heading: geo.heading };
    (me.shareBattery !== false ? readBattery() : Promise.resolve(null))
      .then(b => api('PUT', '/location', { ...pos, ...(b || {}) }))
      .then(r => { if (!r.stored && r.reason === 'too_soon') again(); })
      .catch(again);
    return () => clearTimeout(retry);
  }, [geo.pos, geo.acc, geo.heading, sending, beat]);
  const [locWho, setLocWho] = useState(false);
  useEffect(() => { const o = () => setLocWho(true); window.addEventListener('dm-loc-who', o); return () => window.removeEventListener('dm-loc-who', o); }, []);
  const setSharing = on => act(() => api('PATCH', '/me', { shareLocation: on }), () => {
    sent.current = { at: 0, pos: null };
    toast(on ? 'Position partagée' : 'Position masquée', on ? 'Seulement avec les personnes que tu choisis' : 'Plus personne ne te voit sur la carte');
    if (on && !(me.locationWith || []).length) setLocWho(true); // nobody picked yet: choose now
  });
  // opened from a reminder's notification, the app being closed
  useEffect(() => { if (window.__looveAgenda) { window.__looveAgenda = false; window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'agenda' } })); } }, []);
  // the friends who share their position with me: a face each on the map
  const friendsPos = useFriendsPos(state.circle?.friends);
  // the location must stay on: asked again at every opening until it is
  const [askShare, setAskShare] = useState(true);
  const closeAskShare = () => setAskShare(false);
  // iPhone app only: keep sending the position when Balisou is closed (nothing happens in a browser)
  useEffect(() => { backgroundLocation(!!me.shareLocation || onTrip).catch(() => {}); }, [me.shareLocation, onTrip]);
  useTripKeepAlive(onTrip, !!me.shareLocation);

  /* arriving at one of my missions */
  const arrived = useRef(new Set());
  const wasFar = useRef(new Map()); // mission id -> was I away from it at the last position?
  useEffect(() => {
    if (!geo.pos) return;
    const radius = Math.max(0.06, Math.min((geo.acc || 0) / 1000, 0.15));
    for (const m of missions) {
      if (m.toUser !== me.id || m.status !== 'open') continue;
      const d = distanceKm(geo.pos, m);
      const cameFromAway = wasFar.current.get(m.id) === true;
      wasFar.current.set(m.id, d > radius * 1.5);
      if (arrived.current.has(m.id) || m.challengeDay) continue; // a daily challenge has no real place to reach
      if (d <= radius) {
        // "won on arrival" needs a real arrival: being away, then here (not a mission set up where I already stand)
        if (m.autoDone && !cameFromAway) continue;
        arrived.current.add(m.id);
        try { navigator.vibrate?.([80, 60, 80]); } catch { /* no vibration */ }
        if (m.autoDone && (geo.acc == null || geo.acc < 150)) {
          // "done when I get there": won at once, game-style
          // the "mission passed" banner comes with the refreshed state (App)
          api('POST', `/missions/${m.id}/arrive`).then(() => { if (selected === m.id) setSelected(null); reload(); }, e => toast(e.message, '', 'bad'));
        } else toast('Tu es arrivé·e sur place !', m.title, '', () => window.dispatchEvent(new CustomEvent('dm-open', { detail: m.id })));
      }
    }
  }, [geo.pos, geo.acc, missions, me.id, toast]); // eslint-disable-line react-hooks/exhaustive-deps

  const sel = missions.find(m => m.id === selected) || null;
  const [fresh, setFresh] = useState(null);
  const select = id => { setPlace(null); setFresh(newIds.has(id) ? id : null); setSelected(id); };
  useEffect(() => { if (selected && !sel) setSelected(null); }, [selected, sel]);
  useEffect(() => { if (sel) markSeen(sel.id); }, [sel, markSeen]);

  /* every write goes through here: errors become a toast, success reloads the state */
  const act = async (fn, after) => {
    if (busy) return false;
    setBusy(true);
    try { const r = await fn(); await reload(); after?.(r); return true; } catch (e) { toast(e.message, '', 'bad'); return false; } finally { setBusy(false); }
  };
  const myPot = state.wallet?.pots?.[me.id] || 0;
  // services: "je passe au café, je t'en prends un ?"
  const sendOffer = b => act(() => api('POST', '/offers', b), () => { toast('Proposition envoyée ☕', `${partner.name} va répondre`); setPlace(null); });
  const offerAct = (o, a, body) => (a === 'cancel'
    ? (setAsk({ text: `Annuler « ${o.what} » ? ${partner.name} sera prévenu·e.`, yes: 'Annuler', no: 'Garder', onYes: () => act(() => api('POST', `/offers/${o.id}/cancel`), () => toast('Proposition annulée', o.what)) }), false)
    : act(() => api('POST', `/offers/${o.id}/${a}`, body || {}), () => {
      if (a === 'accept') toast(`${partner.name} est prévenu·e 🥰`, body?.reply ? `Ta commande : ${body.reply}` : o.what);
      else if (a === 'decline') toast('Réponse envoyée', `${partner.name} est prévenu·e`);
      else if (a === 'bought') toast(`${partner.name} sait que c'est acheté 🎁`, o.reply || o.what);
    }));

  // open a mission on the map: frame the whole trip (me → mission) below the card, like a GPS preview
  const openMission = m => {
    setSheet(null); setPicking(false); setTab('map'); select(m.id);
    if (geo.pos && m.status !== 'validated' && distanceKm(geo.pos, m) < 20) setFit({ points: [geo.pos, m], k: Date.now(), trip: true });
    else setFocus({ lat: m.lat, lng: m.lng, zoom: 16, k: Date.now() });
  };
  const openRef = useRef(null);
  useEffect(() => {
    const h = e => {
      const t = e.detail?.trip;
      const pos = t?.pos || (partner && e.detail?.id === partner.id ? partner.location : null);
      setSheet(null); setSelected(null); setPlace(null); setFollow(false); setTab('map');
      if (pos) setFocus({ lat: pos.lat, lng: pos.lng, zoom: 15, k: Date.now() });
    };
    window.addEventListener('dm-focus-user', h);
    return () => window.removeEventListener('dm-focus-user', h);
  }, [partner]);
  openRef.current = ({ id, kind, place }) => {
    const m = missions.find(x => x.id === id);
    if (kind === 'place_alert' && place && Number.isFinite(place.lat)) {
      const type = { bar: 'bar', restaurant: 'restaurant', cafe: 'cafe', shopping: 'clothes', cinema: 'cinema' }[place.kind] || 'bar';
      setSheet(null); setPicking(false); setSelected(null); setFollow(false); setTab('map');
      setPlace({ id: `${place.lng.toFixed(6)},${place.lat.toFixed(6)}`, type, name: place.name, lat: place.lat, lng: place.lng });
      setFocus({ lat: place.lat, lng: place.lng, zoom: 17, k: Date.now() });
    } else if (kind === 'story_place' && place && Number.isFinite(place.lat)) { // tapped in a story: where it was taken
      setSheet(null); setPicking(false); setSelected(null); setFollow(false); setTab('map');
      setPlace({ id: `story:${place.lng.toFixed(5)},${place.lat.toFixed(5)}`, type: 'other', name: place.name, lat: place.lat, lng: place.lng, story: true });
      setFocus({ lat: place.lat, lng: place.lng, zoom: 17, k: Date.now() });
    } else if (m) openMission(m);
    else if (String(kind || '').startsWith('reward')) { setSheet(null); setTab('duo'); }
    else if (kind === 'sponsor' || kind === 'collect' || kind === 'duo-booster' || kind === 'golden') { setSheet(null); setSelected(null); setTab('collection'); }
    else if (kind === 'pet') { setSheet(null); setSelected(null); setTab('pet'); }
  };
  useEffect(() => {
    const h = e => openRef.current?.(typeof e.detail === 'string' ? { id: e.detail } : e.detail || {});
    const b = () => { setSelected(null); setSheet(null); setTab('duo'); };
    const c = () => { setSelected(null); setSheet(null); };
    window.addEventListener('dm-brief', b);
    window.addEventListener('dm-open', h);
    window.addEventListener('dm-chat', c);
    return () => { window.removeEventListener('dm-open', h); window.removeEventListener('dm-brief', b); window.removeEventListener('dm-chat', c); };
  }, []);

  const startCreate = () => { setSelected(null); setDraft(d => ({ ...(d || emptyDraft()), to: d?.to || duo?.id || null })); setTab('map'); setSheet('create'); };
  const closeSheet = useCallback(() => setSheet(null), []);
  // the « Nouvelle mission » form keeps its place while a spot is chosen on the map, and comes back right there
  const createScroll = useRef(null);
  const createSheet = () => document.querySelector('.sheet[aria-label="Nouvelle mission"]');
  const keepCreateScroll = () => { createScroll.current = createSheet()?.scrollTop ?? null; };
  useEffect(() => {
    if (sheet !== 'create' || createScroll.current == null) return undefined;
    const y = createScroll.current; createScroll.current = null;
    const put = () => { const el = createSheet(); if (el) el.scrollTop = y; };
    put(); const r = requestAnimationFrame(put); const t = setTimeout(put, 120); // after the sheet's own reset and its opening
    return () => { cancelAnimationFrame(r); clearTimeout(t); };
  }, [sheet]);
  const pickOnMap = () => { keepCreateScroll(); setPicking(true); setSheet(null); setTab('map'); };
  // a mission from somewhere else (the wheel of the day…): the « Nouvelle mission » form, already filled in
  useEffect(() => {
    const h = e => { const m = e.detail || {}; setSelected(null); setDraft({ ...emptyDraft(), to: duo?.id || null, title: String(m.title || '').slice(0, 60), description: m.description || '', category: m.category || 'surprise' }); setTab('map'); setSheet('create'); };
    window.addEventListener('dm-create-draft', h);
    return () => window.removeEventListener('dm-create-draft', h);
  }, [duo?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const placeDraft = async (pos, address) => {
    setDraft(d => ({ ...(d || emptyDraft()), pos, address: address ?? ADDR_WAIT }));
    if (address == null) {
      const a = await reverseGeocode(pos);
      setDraft(d => (d && d.pos === pos ? { ...d, address: a || 'Point choisi sur la carte' } : d));
    }
  };
  const uploadAvatar = file => act(async () => {
    const data = await compressImage(file, 640, 400_000);
    await api('POST', '/images', { kind: 'avatar', data });
  }, () => toast('Photo de profil mise à jour', ''));

  const tabs = [['map', 'Carte'], ['missions', 'Missions'], ['pet', 'Compagnon'], ['collection', 'Collection'], ['duo', 'Nous']];
  // pieces of the collection found and not yet looked at: a badge on the tab
  const [colNew, setColNew] = useState(0);
  useEffect(() => { const n = e => setColNew(c => Math.max(c, e.detail?.n || 0)); const z = () => setColNew(0); window.addEventListener('dm-collect', n); window.addEventListener('dm-collect-seen', z); return () => { window.removeEventListener('dm-collect', n); window.removeEventListener('dm-collect-seen', z); }; }, []);
  const tabsRef = useRef(null);
  // music: a panel opened from the top bar; it stays mounted (and playing) once opened
  const [musicOpen, setMusicOpen] = useState(false);
  const [musicMounted, setMusicMounted] = useState(false);
  const [musicNow, setMusicNow] = useState(null);
  const bgNow = useBgNow();
  const anyMusic = musicNow || bgNow;
  const [layers, setLayers] = useState(false);
  // my duo of the moment (my couple by default, or a friend), chosen from the title
  const [, bumpDuo] = useState(0);
  const duoConv = duo && !isCouple ? (state.circle?.convs || []).find(v => v.kind === 'dm' && v.with?.includes(duo.id)) : null;
  useEffect(() => { if (tab !== 'map' || sel || place) setLayers(false); }, [tab, sel, place]);
  const viewsRef = useRef(null);
  useSwipeTabs(viewsRef, { order: tabs.map(t => t[0]).filter(k => k !== 'duo'), tab, setTab: k => { setPicking(false); setTab(k); }, enabled: !sheet && !picking && !photo });
  useEffect(() => { tabsRef.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }, [tab]);

  return (
    <div className="app shell">
      <header className="tabbar">
        <nav className="tabs" role="tablist" aria-label="Sections" ref={tabsRef}>
          {tabs.filter(([k]) => k !== 'duo').map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={k === 'duo' ? 'duo-tab nav-duo' : `nav-${k}`} onClick={() => { setPicking(false); setTab(k); }}>
              <svg className="nav-ic" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: NAV_ICONS[k] }} />
              <span className="nav-l">{l}</span>{k === 'missions' && todo > 0 && <span className="badge">{todo}</span>}{k === 'collection' && colNew > 0 && <span className="badge" aria-label={`${colNew} nouvelle(s) pièce(s)`}>{colNew}</span>}
            </button>
          ))}
        </nav>
        <button className="duo-title" onClick={() => setSheet('duo')} aria-haspopup="dialog" aria-label={duo ? `Mon duo du moment : ${me.name} & ${duo.name}. Changer de duo` : 'Choisir mon duo'}>
          <span className="dt-faces" aria-hidden="true" key={duo?.id || 'me'}><Avatar user={me} size={28} />{duo && <Avatar user={duo} size={28} />}</span>
          <span className="dt-name">{duo ? `${me.name} & ${duo.name}` : me.name}</span>
          <svg className="dt-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
        {(
          <button className="chatbtn" aria-label={`Messages${state.chat?.unread ? `, ${state.chat.unread} non lu${state.chat.unread > 1 ? 's' : ''}` : ''}`} onClick={() => window.dispatchEvent(new CustomEvent('dm-chat', duoConv ? { detail: { conv: duoConv.id } } : undefined))}>
            <svg className="nav-ic" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z" /></svg>
            <span className="nav-l">Messages</span>
            {state.chat?.unread > 0 && <span className="badge" data-testid="chat-unread">{state.chat.unread > 9 ? '9+' : state.chat.unread}</span>}
          </button>
        )}
        <button className={`musicbtn${anyMusic ? ' playing' : ''}`} aria-label={anyMusic ? `Musique : ${anyMusic.title || 'en cours'}` : 'Musique'} aria-expanded={musicOpen} onClick={() => { setMusicOpen(v => !v); setMusicMounted(true); }} data-testid="music-btn">
          {anyMusic ? <span className="mb-bars" aria-hidden="true"><i /><i /><i /><i /></span>
            : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></svg>}
        </button>
        <button className="gear" aria-label="Réglages" onClick={() => setSheet('settings')}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
        </button>
      </header>

      {shows('humeur') && couplePartner && <MoodBanner me={me} partner={partner} myMood={state.moods?.[me.id]} busy={busy}
        onSend={b => act(() => api('POST', '/mood', { ...b, ...(b.send && geo.pos ? { lat: geo.pos.lat, lng: geo.pos.lng } : {}) }),
          r => toast(r?.mission ? `Mission du cœur envoyée à ${partner.name} 💗` : 'Humeur partagée', r?.mission ? r.mission.title : `${partner.name} est prévenu·e`))} />}
      {shows('services') && couplePartner && <OfferPrompt offers={state.offers} me={me} partner={partner} busy={busy} onAct={offerAct} />}
      {locWho && <LocationWho sharing={!!me.shareLocation} onShare={setSharing} busy={busy} toast={toast} onChanged={reload} onClose={() => setLocWho(false)} />}
      {geo.denied && <LocationFix onRetry={geo.retry} />}
      <PushNudge me={me} />
      {themesOpen && <MapThemesSheet owned={new Set(me.owned || [])} onClose={() => setThemesOpen(false)} />}
      {!shows('jeudansnous') && <ShopRow host />}
      <SosBars state={state} reload={reload} toast={toast} />
      <TripBar state={state} reload={reload} toast={toast} />
      {musicMounted && (
        <section className={`music-panel${musicOpen ? ' on' : ''}`} aria-label="Musique" aria-hidden={!musicOpen} data-testid="music-panel">
          <header className="mp-h"><b>Musique</b><small>{bgNow ? 'Continue même écran éteint' : musicNow ? 'Continue de jouer quand tu fermes' : 'Écoute ici, gratuitement'}</small><button type="button" className="xbtn" onClick={() => setMusicOpen(false)} aria-label="Réduire la musique">×</button></header>
          <PlaylistCard duo={duo} conv={duoConv?.id || (isCouple && state.couple?.id ? `couple:${state.couple.id}` : null)} toast={toast} onNow={setMusicNow} />
        </section>
      )}
      <main className="views" ref={viewsRef}>
        <section className={`view mapview${tab === 'map' ? '' : ' off'}`} aria-hidden={tab !== 'map'} onPointerUp={askCompass}>
          <MapBoundary key={engine} onError={mapFailed}>
          <Suspense fallback={<div className="map" aria-label="Chargement de la carte" />}>
          <Engine
            tiles={{ provider: 'osm' }} onFail={mapFailed}
            missions={visible} slotOf={slotOf} myPos={geo.pos} heading={compass ?? geo.heading} mySpeed={geo.speed} myAcc={geo.acc}
            partner={partner} partnerPhoto={partnerPhoto} me={me} myPhoto={myPhoto} mapStyle={engine === 'gl' && themeOn ? mapTheme : mapStyle}
            follow={(follow && !sel && !picking) || (!!navTo && follow)} navRoute={navTo ? navRoute : null}
            picking={picking || svPick || !!pointPick || notePick || wishPick} satellite={satellite} draftPos={pointPick ? pointPick.pos || null : (sheet === 'create' || picking) && draft?.pos ? draft.pos : place?.story ? { lat: place.lat, lng: place.lng } : null}
            selected={sel} newIds={newIds} focus={focus} fit={fit} initial={initialView}
            onSelect={select}
            onUserMove={() => setFollow(false)}
            onPartner={() => partner.location && (setFollow(false), setFocus({ ...partner.location, zoom: 16, k: Date.now() }))}
            onPick={pos => {
              if (pointPick) { setPointPick(pp => ({ ...pp, pos: { lat: +pos.lat.toFixed(6), lng: +pos.lng.toFixed(6) }, name: null })); return; }
              if (svPick) { setSvPick(false); setSv({ pos }); return; }
              if (wishPick) { setWishPick(false); const pk = { lat: pos.lat, lng: pos.lng, address: '' }; setWishOpen({ picked: pk }); reverseGeocode(pos).then(a => a && setWishOpen(w => (w?.picked === pk ? { ...w, picked: { ...pk, address: a } } : w))); return; }
              if (notePick) { setNotePick(false); setNoteNew({ picked: { lat: pos.lat, lng: pos.lng } }); return; }
              setPicking(false); placeDraft(pos); setSheet('create');
            }}
            onMove={onMove}
            showPlaces={showPlaces} place={!sel && !picking ? place : null} view3d={view3d} found={searching && !picking ? found : null} myPlaces={mapMarks} storyPins={tab === 'map' && !picking ? storyPins : null} friendsPos={friendsPos} territory={terr?.data || null} homePos={state.circle?.home || null}
            onPlace={p => { if (p?.id?.startsWith('z:note-')) { setNoteOpen(p.id.slice(7)); return; } if (p?.id?.startsWith('z:wish-')) { setWishOpen({ focus: p.id.slice(7) }); return; } if (p?.id?.startsWith('z:step-')) { select(p.id.slice(7).split(':')[0]); return; } setPlace(p); if (p) { setSelected(null); setFollow(false); } }}
          />
          </Suspense>
          </MapBoundary>
          <MapSky weather={weather} />
          {navTo && tab === 'map' && (
            <Navigate key={navTo.k} target={navTo} pos={geo.pos} accuracy={geo.accuracy} following={follow}
              onRoute={setNavRoute} onRecenter={() => setFollow(true)} onClose={() => { setNavTo(null); setNavRoute(null); }} />
          )}
          {searching && !picking && (
            <MapSearch near={geo.pos} picked={place?.id} myPlaces={state.circle?.zones?.mine || []} onClose={() => { setSearching(false); setFound(null); if (place?.gid) setPlace(null); }}
              onResults={list => {
                setFound(list);
                // show all of them (and me), not only the nearest
                if (list?.length) { setFollow(false); setFit({ points: [...(geo.pos ? [geo.pos] : []), ...list.slice(0, 8)], k: Date.now(), search: true }); }
              }}
              onPick={(p, o) => { setSelected(null); setFollow(false); setPlace(p); if (!o?.auto) setFocus({ lat: p.lat, lng: p.lng, zoom: 16.5, k: Date.now() }); }} />
          )}
          {!picking && !searching && !pointPick && !svPick && (
            <button className="ctl find searchpill" aria-pressed={false} aria-label="Rechercher un lieu autour de moi" onClick={() => { setSearching(true); setSelected(null); setLayers(false); }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
              <span>Rechercher un lieu, une adresse…</span>
            </button>
          )}
          {pointPick && (
            <div className="pickbar pointpick" role="status" aria-label="Choisir un point sur la carte">
              {pointPick.pos ? <span className="pp-pick">📍 {pointPick.name || 'Point choisi'}</span> : <span>Touche la carte à l'endroit de {pointPick.label} 📍</span>}
              <span className="pp-pick-btns">
                <button onClick={() => { pointPick.cancel?.(); setPointPick(null); }}>Annuler</button>
                {pointPick.pos && <button className="ok" onClick={() => { pointPick.done({ ...pointPick.pos, name: pointPick.name || 'Point choisi sur la carte' }); setPointPick(null); }}>Valider ce point</button>}
              </span>
            </div>
          )}
          {svPick && (
            <div className="pickbar" role="status">
              Touche la carte là où tu veux voir la rue 👀
              <button onClick={() => setSvPick(false)}>Annuler</button>
            </div>
          )}
          {terr && tab === 'map' && !picking && (
            <div className="terr-bar" role="status" data-testid="territory-bar">
              <span>🗺️ <b>{terr.title}</b> · {terr.data.zones} zone{terr.data.zones > 1 ? 's' : ''} conquise{terr.data.zones > 1 ? 's' : ''}</span>
              <button onClick={() => setTerr(null)} aria-label="Masquer les territoires">×</button>
            </div>
          )}
          {wishPick && (
            <div className="pickbar" role="status">
              Touche la carte pour placer votre idée
              <button onClick={() => { setWishPick(false); setWishOpen({}); }}>Annuler</button>
            </div>
          )}
          {notePick && (
            <div className="pickbar" role="status">
              Touche la carte pour cacher ton mot
              <button onClick={() => { setNotePick(false); setNoteNew(n => n || {}); }}>Annuler</button>
            </div>
          )}
          {picking && (
            <div className="pickbar" role="status">
              Touche la carte pour placer la mission
              <button onClick={() => { setPicking(false); setSheet('create'); }}>Annuler</button>
            </div>
          )}
          {sel && !picking && (
            <MissionCard
              m={sel} me={me} nameOf={nameOf} myPos={geo.pos} isNew={fresh === sel.id} busy={busy} now={now} toast={toast}
              personOf={who}
              onStep={() => { if (!geo.pos) { toast('Active ta position', 'Pour valider l\'étape sur place', 'bad'); return; } act(() => api('POST', `/missions/${sel.id}/step`, { lat: geo.pos.lat, lng: geo.pos.lng, acc: geo.acc || 0 }), r => { fanfare(); if (r?.status === 'done') toast('Quête terminée 🏁', `${nameOf(sel.fromUser)} va valider`); else { toast('Étape validée ✓', `Prochaine : ${r?.steps?.[r.stepIdx]?.title || ''}`); radio('step'); } }); }}
              onReveal={() => act(() => api('POST', `/missions/${sel.id}/reveal`), r => { fanfare(); toast('Mission découverte 🎁', r?.title || ''); })}
              onNudge={() => act(() => api('POST', `/missions/${sel.id}/nudge`), () => toast('Relance envoyée 👀', `${nameOf(sel.toUser)} a reçu une notification`))}
              onReplay={m => {
                setSelected(null);
                setDraft({ ...emptyDraft(), title: m.title, description: m.description || '', category: m.category, pos: { lat: m.lat, lng: m.lng }, address: m.address || 'Même lieu que la dernière fois' });
                setSheet('create');
              }}
              onClose={() => setSelected(null)}
              onPhoto={setPhoto}
              myPot={myPot}
              onDone={(shot, spentCents) => act(async () => {
                let proofId = null;
                if (shot) proofId = (await api('POST', '/images', { kind: 'proof', data: shot })).id;
                return api('POST', `/missions/${sel.id}/done`, { ...(proofId ? { proofId } : {}), ...(spentCents ? { spentCents } : {}) });
              }, () => toast('Envoyée pour validation', `${nameOf(sel.fromUser)} doit confirmer`))}
              budgetTx={state.wallet?.tx?.find(t => t.missionId === sel.id && t.kind === 'credit' && t.status !== 'cancelled')}
              onValidate={() => act(() => api('POST', `/missions/${sel.id}/validate`), r => { setSelected(null); banner('Mission réussie !', `${shows('scores') ? `${nameOf(sel.toUser)} gagne ${money(sel.points)}` : sel.title}${r?.next ? ' · la prochaine est prévue' : ''}`); fanfare(); })}
              onStopRepeat={() => act(() => api('POST', `/missions/${sel.id}/stop-repeat`), () => toast('Répétition arrêtée', 'Cette mission ne reviendra plus'))}
              onReact={r => act(() => (r ? api('PUT', `/missions/${sel.id}/reaction`, r) : api('DELETE', `/missions/${sel.id}/reaction`)))}
              onReject={() => act(() => api('POST', `/missions/${sel.id}/reject`), () => toast('Mission renvoyée', `${nameOf(sel.toUser)} doit la refaire`))}
              onCancel={() => setAsk({ text: `Annuler « ${sel.title} » ? ${nameOf(sel.fromUser === me.id ? sel.toUser : sel.fromUser)} sera prévenu·e.${sel.budget ? ' Le budget encore en attente est annulé.' : ''}`, yes: 'Annuler la mission', no: 'Garder',
                onYes: () => act(() => api('POST', `/missions/${sel.id}/cancel`), () => { setSelected(null); toast('Mission annulée', sel.title); }) })}
            />
          )}
          {place && !sel && !picking && (
            <PlaceCard place={place} myPos={geo.pos} partner={partner} onClose={() => setPlace(null)} busy={busy} toast={toast}
              onDate={d => act(() => api('POST', '/dates', d), () => { toast('Proposition envoyée 💘', `${partner.name} va répondre`); setPlace(null); })}
              onOffer={sendOffer}
              onStreet={pl => setSv({ pos: { lat: pl.lat, lng: pl.lng }, name: pl.name })}
              saved={(state.circle?.zones?.mine || []).some(z => Math.abs(z.lat - place.lat) < 0.0003 && Math.abs(z.lng - place.lng) < 0.0003)}
              onSave={pl => act(() => api('POST', '/zones', { kind: 'autre', name: String(pl.name || 'Mon lieu').slice(0, 30), lat: pl.lat, lng: pl.lng, people: [], arrive: true, leave: false }),
                () => toast('Ajouté à mes lieux ⭐', `${pl.name || 'Ce lieu'} · retrouve-le dans Proches › Mes lieux`))}
              onMission={pl => {
                const t = PLACE_TYPES[pl.type] || PLACE_TYPES.restaurant;
                if (!duo) { setPlace(null); window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'invite' } })); return; }
                setDraft({ ...emptyDraft(), to: duo.id, title: pl.name ? t.title(pl.name).slice(0, 60) : '', category: t.mission, pos: { lat: pl.lat, lng: pl.lng }, address: pl.name || t.label });
                setPlace(null); setSelected(null); setSheet('create');
              }} />
          )}
          {!missions.length && !picking && !sel && !place && !navTo && !(askShare && duo && !geo.later && !me.shareLocation && !geo.denied) && (
            <StartCard duo={duo} geo={geo} onGeo={askGeo} onInvite={() => window.dispatchEvent(new CustomEvent('dm-onboard', { detail: 'people' }))}
              onIdea={title => { setSelected(null); setDraft({ ...emptyDraft(), to: duo.id, title }); setSheet('create'); }} />
          )}
          {geo.err && !geo.denied && !picking && !sel && !place && <div className="geoerr">{geo.err}</div>}
          <div className="mapctl">
            {!sel && !place && !picking && <button className="ctl story-btn" onClick={story.open} aria-label="Publier une story" data-testid="home-story">
              <span className="sb-ring" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" /><circle cx="12" cy="12.4" r="3.4" /></svg></span>
              <b aria-hidden="true">+</b>
            </button>}
            {story.input}
            <button className={`ctl layers${layers ? ' on' : ''}`} aria-expanded={layers} aria-controls="layers-pop" aria-label="Calques de la carte"
              onClick={() => setLayers(v => !v)}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></svg>
            </button>
            {layers && (
              <div className="layers-pop" id="layers-pop" role="group" aria-label="Calques de la carte">
                <button className={`lp sat${satellite ? ' on' : ''}`} aria-pressed={satellite} aria-label={satellite ? 'Vue satellite (revenir au plan)' : 'Vue satellite'}
                  onClick={() => { const v = !satellite; setSatellite(v); store.set('dm_sat', v ? '1' : null); }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m13 7 4-4 4 4-4 4zM3 17l4-4 4 4-4 4zM9.5 9.5l5 5M15 19a4 4 0 0 0 4-4M15 22a7 7 0 0 0 7-7" /></svg>
                  <span>Satellite</span>
                </button>
                {engine === 'gl' && (
                  <button className={`lp ctl v3d${view3d ? ' on' : ''}`} aria-pressed={view3d} aria-label={view3d ? 'Vue 3D (passer en 2D)' : 'Vue 2D (passer en 3D)'}
                    onClick={() => { const v = !view3d; setView3d(v); store.set('dm_view', v ? '3d' : '2d'); }}>
                    <b aria-hidden="true">{view3d ? '3D' : '2D'}</b><span>Relief</span>
                  </button>
                )}
                <button className={`lp ctl${styleChoice !== 'auto' ? ' on' : ''}`} aria-label={`Style de carte : ${{ auto: 'automatique', day: 'jour', night: 'nuit' }[styleChoice]}`} onClick={cycleStyle}>
                  {styleChoice === 'auto'
                    ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18z" fill="currentColor" /><circle cx="12" cy="12" r="9" /></svg>
                    : mapStyle === 'night'
                      ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z" /></svg>
                      : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>}
                  <span>{{ auto: 'Auto', day: 'Jour', night: 'Nuit' }[styleChoice]}</span>
                </button>
                {engine === 'gl' && (
                  <button className={`lp ctl${themeOn ? ' on' : ''}`} aria-label="Thème de la carte" onClick={() => { setThemesOpen(true); setLayers(false); }} data-testid="map-themes">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z" /><circle cx="7.5" cy="11" r="1.2" /><circle cx="10.5" cy="7" r="1.2" /><circle cx="15" cy="7.5" r="1.2" /></svg>
                    <span>Thème</span>
                  </button>
                )}
                <button className={`lp places${showPlaces ? ' on' : ''}`} aria-pressed={!showPlaces} aria-label={showPlaces ? 'Masquer les lieux (restaurants, pharmacies…)' : 'Afficher les lieux'}
                  onClick={() => { const v = !showPlaces; setShowPlaces(v); store.set('dm_places', v ? 'on' : 'off'); if (!v) setPlace(null); }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 21s-6-5.4-6-10.5a6 6 0 0 1 12 0C18 15.6 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.2" />{!showPlaces && <path d="M4 4l16 16" />}
                  </svg>
                  <span>Lieux</span>
                </button>
                <button className="lp" aria-label="Choisir qui voit ma position" onClick={() => { setLayers(false); setLocWho(true); }} data-testid="layers-who">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.8" /></svg>
                  <span>Qui me voit</span>
                </button>
                <button className={`lp svbtn${svPick ? ' on' : ''}`} aria-pressed={svPick} aria-label="Vue de la rue (Street View) : touche la carte"
                  onClick={() => { setSelected(null); setPlace(null); setSvPick(v => !v); setLayers(false); }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="5" r="2.4" /><path d="M9.5 21v-6l-1.5-1v-4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4l-1.5 1v6" /></svg>
                  <span>Rue</span>
                </button>
              </div>
            )}
            {partner.location && (
              <button className="ctl mate-btn" aria-label={`Voir ${partner.name} sur la carte`}
                onClick={() => { setFollow(false); setSelected(null); setFocus({ ...partner.location, zoom: 16, k: Date.now() }); }}>
                <Avatar user={partner} size={34} />
              </button>
            )}
            <button className={`ctl locate${follow ? ' on' : ''}`} aria-pressed={follow} aria-label={follow ? 'La carte te suit' : 'Me suivre sur la carte'} disabled={!geo.pos}
              onClick={() => { if (!geo.pos) return; setSelected(null); setFollow(true); setFocus({ ...geo.pos, zoom: 16, k: Date.now() }); }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill={follow ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z" /></svg>
            </button>
          </div>
          {askShare && duo && !geo.later && !me.shareLocation && !geo.denied && !picking && !sel && !place && (
            <div className="askshare" role="dialog" aria-label="Partager ta position">
              <b>📍 Active ta position</b>
              <p>Balisou a besoin de ta localisation : {couplePartner && (me.locationWith || []).includes(couplePartner.id) ? `${couplePartner.name} te voit` : 'les proches que tu choisis te voient'} en direct sur la carte, les missions se valident à l'arrivée et les alertes de lieux marchent.</p>
              <div className="row tight">
                <button className="btn ghost sm" onClick={closeAskShare}>Plus tard</button>
                <button className="btn sm" onClick={() => { closeAskShare(); setSharing(true); }}>Activer</button>
              </div>
            </div>
          )}
          {!duo
            ? <button className="fab add" aria-label="Inviter un proche" onClick={() => window.dispatchEvent(new CustomEvent('dm-onboard', { detail: 'people' }))}>+</button>
            : <button className="fab add" aria-label="Nouvelle mission" onClick={startCreate}>+</button>}
          {story.sheet}
        </section>

        {tab === 'duo' && !isCouple && duo && (
          <FriendDuo state={state} duo={duo} now={now} season={<SeasonCard toast={toast} onChanged={reload} />} recap={<>{shows('jeudansnous') && <Hub me={me} onGo={setTab} />}<EventHome onGo={() => setTab('collection')} />{shows('jeudansnous') && <ActivityFeed />}{shows('scores') && <WeekRecap me={me} duo={duo} onCreate={startCreate} />}{shows('montremoi') && <MomentCard me={me} duo={duo} toast={toast} />}</>} onCouple={couplePartner ? () => { chooseDuo(partner.id); bumpDuo(n => n + 1); toast(`Duo : ${me.name} & ${partner.name}`, 'Ton couple'); } : null} />
        )}
        {tab === 'duo' && !duo && <NoDuo me={me} />}
        {tab === 'duo' && isCouple && couplePartner && (
          <DuoView recap={<>{shows('jeudansnous') && <Hub me={me} onGo={setTab} />}<EventHome onGo={() => setTab('collection')} />{shows('jeudansnous') && <ActivityFeed />}{shows('scores') && <WeekRecap me={me} duo={partner} onCreate={startCreate} />}{shows('montremoi') && <MomentCard me={me} duo={partner} toast={toast} />}</>} season={<SeasonCard toast={toast} onChanged={reload} />} state={state} busy={busy} onAvatar={uploadAvatar} now={now} onGo={setTab} toast={toast}
            onBirth={birthDate => act(() => api('PATCH', '/me', { birthDate }), () => toast('Date de naissance enregistrée 🎂', 'Tes proches seront prévenus avant ton anniversaire'))}
            brief={<BriefView embedded toast={toast} missions={missions} me={me} partner={partner} who={who} newIds={newIds} myPos={geo.pos} now={now} onOpen={openMission} onCreate={startCreate}
              busy={busy} challenge={state.challenge} dates={state.dates || []} onMissions={() => setTab('missions')}
              offers={state.offers || []} onOffer={offerAct} onNewOffer={sendOffer}
              onChallenge={how => act(() => api('POST', '/challenge', { action: how, ...(geo.pos ? { lat: geo.pos.lat, lng: geo.pos.lng } : {}) }), m => {
                if (how === 'take') { toast('Défi relevé 💪', `Fais-le, puis « C'est fait » : ${partner.name} validera`); if (m?.id) openMission(m); } else toast('Défi envoyé 🎯', `${partner.name} l'a dans ses missions`);
              })}
              onDate={(d, a) => (a === 'cancel'
                ? setAsk({ text: `Annuler le rendez-vous « ${d.place} » ? ${partner.name} sera prévenu·e.`, yes: 'Annuler le rendez-vous', no: 'Garder', onYes: () => act(() => api('POST', `/dates/${d.id}/cancel`), () => toast('Rendez-vous annulé', d.place)) })
                : act(() => api('POST', `/dates/${d.id}/${a}`), () => (a === 'accept' ? (banner('Rendez-vous accepté 💘', d.place), fanfare()) : toast('Réponse envoyée', `${partner.name} est prévenu·e`))))} />}
            progress={<ProgressView embedded state={state} now={now} onReplay={() => setLevelUp(myRank)} />}
            onGoal={(goalTitle, goalTarget) => act(() => api('PATCH', '/couple', { goalTitle, goalTarget }), () => toast(goalTitle ? 'Objectif enregistré' : 'Objectif retiré', goalTitle))}>
            <Shop
              me={me} partner={partner} rewards={rewards} purchases={purchases} balance={bal(me.id).balance} busy={busy}
              onBuy={r => act(() => api('POST', `/rewards/${r.id}/buy`), () => { banner('Récompense débloquée !', r.title); fanfare(); })}
              onUse={p => act(() => api('POST', `/purchases/${p.id}/use`))}
              onAdd={(title, cost) => act(() => api('POST', '/rewards', { title, cost }))}
              onIdeas={() => act(async () => { for (const [t, c] of REWARD_IDEAS) await api('POST', '/rewards', { title: t, cost: c }); })}
              onRemove={r => act(() => api('DELETE', `/rewards/${r.id}`))}
            />
          </DuoView>
        )}
        {tab === 'collection' && <section className="view collview" aria-label="Collection">{!shows('jeudansnous') && <CalendarRow />}<Collection /></section>}
        {tab === 'pet' && <section className="view petview" aria-label="Compagnon"><Companion /></section>}
        {tab === 'missions' && <MissionsView missions={raw.missions} me={me} partner={partner} who={who} newIds={newIds} myPos={geo.pos} now={now} onOpen={openMission} onCreate={duo ? startCreate : () => window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'invite' } }))} />}
      </main>

      {noteNew && duo && (
        <NoteCompose duo={duo} me={me} myPos={geo.pos} picked={noteNew.picked} notes={notes} names={nameOf} toast={toast}
          onPickMap={() => { setNoteNew(null); setNotePick(true); setTab('map'); }}
          onClose={() => setNoteNew(null)} onDone={() => { setNoteNew(null); reload(); toast(`Mot caché pour ${duo.name} 💌`, 'Il ne s\'ouvrira que sur place'); }} />
      )}
      {noteOpen && notes.find(n => n.id === noteOpen) && (
        <NoteView note={notes.find(n => n.id === noteOpen)} me={me} myPos={geo.pos} acc={geo.acc} names={nameOf}
          onClose={() => setNoteOpen(null)} onOpened={() => { fanfare(); reload(); }} />
      )}
      {planOpen && duo && <Planner duo={duo} myPos={geo.pos} toast={toast} onClose={() => setPlanOpen(false)} onQuest={planQuest} onShare={planShare} />}
      {wishOpen && duo && (
        <Wishes me={me} duo={duo} pair={wishPair} wishes={wishes} myPos={geo.pos} picked={wishOpen.picked} focus={wishOpen.focus} names={nameOf} toast={toast}
          onPickMap={() => { setWishOpen(null); setWishPick(true); setTab('map'); }} onClose={() => setWishOpen(null)} onChanged={reload}
          onMission={w => { setWishOpen(null); startCreate(); setDraft(d => ({ ...d, title: w.title.slice(0, 60), category: 'sortie', ...(w.lat != null ? { pos: { lat: w.lat, lng: w.lng }, address: w.address || 'Point choisi sur la carte' } : {}) })); }} />
      )}
      {midOpen && duo && (
        <Midpoint me={me} myPos={geo.pos} duo={{ ...duo, couple: duo.id === couplePartner?.id }} onClose={() => setMidOpen(false)}
          onShow={p => { setMidOpen(false); setTab('map'); setFollow(false); setFocus({ lat: p.lat, lng: p.lng, zoom: 15, k: Date.now() }); }}
          onSent={p => { setMidOpen(false); toast(`Proposé à ${duo.name} 📍`, p.name); }} />
      )}
      {homeAsk && (
        <div className="homeask glass" role="dialog" aria-label="Tu rentres ?" data-testid="home-ask">
          <span className="ha-ic" aria-hidden="true">🏠</span>
          <div className="ha-txt">
            <b>Tu rentres ?</b>
            <small>{homeAsk.who.length ? `Préviens ${homeAsk.who.map(p => p.name).join(', ')} : ton trajet est suivi jusqu'à la maison` : 'Partage ton trajet avec tes proches'}</small>
          </div>
          <div className="ha-act">
            <button className="btn sm" disabled={busy} onClick={goHome}>{homeAsk.who.length ? 'Oui, je rentre' : 'Choisir qui prévenir'}</button>
            <button className="btn ghost sm" onClick={() => setHomeAsk(null)}>Pas maintenant</button>
          </div>
        </div>
      )}
      {levelUp && <LevelUp rank={levelUp} name={me.name} onClose={() => setLevelUp(null)} />}
      <Sheet open={sheet === 'create'} onClose={closeSheet} title="Nouvelle mission">
        {draft && (
          <CreateMission
            draft={draft} setDraft={setDraft} partner={who(draft.to) || duo || partner} people={duoPeople} geo={geo} busy={busy}
            onPickMap={pickOnMap} onPlace={placeDraft}
            onSubmit={() => act(
              () => {
                const what = [draft.title, draft.description].filter(Boolean).join('\n');
                return api('POST', '/missions', { ...splitMission(what), category: draft.category || missionCategory(what),
                  lat: draft.pos.lat, lng: draft.pos.lng, address: draft.address === ADDR_WAIT ? '' : draft.address, to: draft.to || duo?.id || null });
              },
              m => { toast(`Mission envoyée à ${nameOf(m.toUser)}`, m.title); setDraft(null); setSheet(null); setTab('map'); setFocus({ lat: m.lat, lng: m.lng, zoom: 16, k: Date.now() }); },
            )}
          />
        )}
      </Sheet>


      <Sheet open={sheet === 'duo'} onClose={closeSheet} title="Mon duo du moment">
        <DuoPicker people={duoPeople} duo={duo} onChoose={id => { chooseDuo(id); bumpDuo(n => n + 1); setSheet(null); const p = duoPeople.find(x => x.id === id); if (p) toast(`Duo : ${me.name} & ${p.name}`, p.relation === 'couple' ? 'Ton couple' : 'Messages, « Je rentre » et activités choisis d\'avance'); }}
          onInvite={() => { setSheet(null); window.dispatchEvent(new CustomEvent('dm-people', { detail: { pane: 'invite' } })); }} />
      </Sheet>
      <Sheet open={sheet === 'settings'} onClose={closeSheet} title="Réglages">
        <Settings me={me} partner={partner} couple={!!couplePartner} code={state.couple?.code || ''} busy={busy} toast={toast} onAvatar={uploadAvatar}
          accent={state.couple?.accent || store.get('loove_accent') || 'rose'} onAccent={a => { setAccent(a); if (state.couple) act(() => api('PUT', '/couple/accent', { accent: a }), () => {}); else store.set('loove_accent', a); }}
          blocked={state.circle?.blocked || []} onUnblock={b => act(() => api('DELETE', `/blocks/${b.id}`), () => toast(`${b.name} débloqué·e`, ''))}
          onShare={setSharing} onMe={(p, msg) => act(() => api('PATCH', '/me', p), () => msg && toast(...msg))}
          onRename={name => act(() => api('PATCH', '/me', { name }), () => toast('Prénom enregistré', ''))}
          onPay={p => act(() => api('PATCH', '/me', p), () => toast('Moyens de paiement enregistrés', ''))}
          extra={<SosSettings state={state} toast={toast} onMe={reload} />}
          apps={shows('livraison') ? <DeliverySettings /> : null}
          onLogout={() => setAsk({ text: 'Te déconnecter de Balisou sur ce téléphone ?', yes: 'Me déconnecter', onYes: logout })} onDeleted={logout} />
      </Sheet>

      <Confirm ask={ask} onClose={() => setAsk(null)} />
      <PeopleDrawer state={state} reload={reload} toast={toast} />
      {sv && <StreetView pos={sv.pos} name={sv.name} onClose={() => setSv(null)} />}
      <Lightbox url={photo} onClose={() => setPhoto(null)} />
    </div>
  );
}
