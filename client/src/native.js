// Inside the iPhone app (Capacitor): the position keeps going to the server when the app is closed,
// like Find My or Waze. In a browser, nothing here runs.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { getToken } from './lib.js';

export const isNative = () => Capacitor.isNativePlatform();
const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

let watcher = null;
let last = { at: 0, lat: 0, lng: 0 };

/** Start or stop sending the position in the background (while the person shares it, or during a trip). */
export async function backgroundLocation(on) {
  if (!isNative()) return false;
  if (!on) {
    // forget it at once: a "start" that comes right after must not see a watcher that is being removed
    if (watcher) { const w = watcher; watcher = null; const id = await w.catch(() => null); if (id) await BackgroundGeolocation.removeWatcher({ id }).catch(() => {}); }
    return false;
  }
  if (watcher) return true;
  watcher = BackgroundGeolocation.addWatcher({
    backgroundTitle: 'Balisou suit ta position',
    backgroundMessage: 'Partage avec tes proches ou trajet en cours : ton arrivée est confirmée par GPS.',
    requestPermissions: true,
    stale: false,
    distanceFilter: 25, // metres
  }, (loc, err) => {
    if (err) {
      if (err.code === 'NOT_AUTHORIZED' && window.confirm('Balisou a besoin de ta position « Toujours » pour te suivre appli fermée. Ouvrir les réglages ?')) BackgroundGeolocation.openSettings();
      return;
    }
    if (!loc) return;
    const t = Date.now();
    const moved = Math.hypot((loc.latitude - last.lat) * 111_000, (loc.longitude - last.lng) * 91_000);
    if (t - last.at < 20_000 && moved < 30) return; // same pace as the app in front
    last = { at: t, lat: loc.latitude, lng: loc.longitude };
    const token = getToken();
    if (!token) return;
    // the battery goes with it (the server ignores it if the person doesn't share it)
    Device.getBatteryInfo().catch(() => null).then(i => fetch('/api/location', {
      method: 'PUT', keepalive: true,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ lat: loc.latitude, lng: loc.longitude, acc: Math.round(loc.accuracy || 50), ...(Number.isFinite(loc.bearing) ? { heading: loc.bearing } : {}), ...(Number.isFinite(loc.speed) && loc.speed >= 0 ? { speed: loc.speed } : {}),
        ...(Number.isFinite(i?.batteryLevel) && i.batteryLevel >= 0 ? { bat: Math.round(i.batteryLevel * 100), charging: !!i.isCharging } : {}) }),
    })).catch(() => {});
  });
  try { await watcher; } catch { watcher = null; return false; }
  return true;
}

/** iPhone app only: open Balisou's page in the phone's Settings (location, notifications…). */
export async function openAppSettings() {
  if (!isNative()) return false;
  try { await BackgroundGeolocation.openSettings(); return true; } catch { return false; }
}

/* ---------- the iPhone app's own features (Balisou's Swift bridge: ios/App/App/LooveNative.swift) ---------- */
const LooveNative = registerPlugin('LooveNative');
const PushNotifications = registerPlugin('PushNotifications');
const Haptics = registerPlugin('Haptics');

let nativeEnv = null;
async function env() {
  if (!nativeEnv) nativeEnv = await LooveNative.env().catch(() => ({ sandbox: false }));
  return nativeEnv;
}
const authed = (method, path, body) => fetch(path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${getToken()}` }, body: JSON.stringify(body) }).catch(() => null);

/** After sign-in: the session for the native side, notifications (APNs), and the live trips on the lock screen. */
let nativeReady = false;
export async function startNative() {
  if (!isNative() || nativeReady || !getToken()) return;
  nativeReady = true;
  const { sandbox } = await env();
  LooveNative.setSession({ token: getToken(), base: location.origin }).catch(() => {});
  // notifications through Apple (the web ones don't exist inside an app)
  try {
    PushNotifications.addListener('registration', t => authed('POST', '/api/push/native', { token: t.value, sandbox }));
    PushNotifications.addListener('pushNotificationActionPerformed', a => {
      const d = a?.notification?.data || {};
      const act = a?.actionId;
      // a button under the notification (iPhone or Apple Watch)
      if (act === 'THINK_BACK' && d.by) { authed('POST', '/api/think', { to: d.by }); return; }
      if (act === 'GO_HOME') { window.dispatchEvent(new CustomEvent('dm-go-home')); return; }
      if (act === 'VALIDATE' && d.id) { authed('POST', `/api/missions/${d.id}/validate`, {}); return; }
      if (act === 'REPLY_HEART' && d.conv) { authed('POST', '/api/messages', { conv: d.conv, body: '❤️' }); return; }
      window.dispatchEvent(new CustomEvent('dm-notif-open', { detail: { type: 'open', kind: d.kind, id: d.id, conv: d.conv, place: d.place } }));
    });
    const p = await PushNotifications.checkPermissions();
    const ok = p.receive === 'granted' || (p.receive === 'prompt' && (await PushNotifications.requestPermissions()).receive === 'granted');
    if (ok) await PushNotifications.register();
  } catch { /* no notifications: the app still works */ }
  LooveNative.addListener('screenshot', () => window.dispatchEvent(new Event('dm-screenshot'))).catch?.(() => {});
  // Live Activities: the token that lets the server start a trip on this lock screen (iOS 17.2+)
  try {
    LooveNative.addListener('startToken', t => authed('POST', '/api/push/live-start', { token: t.token, sandbox: t.sandbox }));
    await LooveNative.watchLiveActivities();
  } catch { /* older iPhone */ }
}
/** Signing out: the native side forgets the session. */
export function stopNative() { if (isNative()) { nativeReady = false; LooveNative.setSession({ token: '', base: location.origin }).catch(() => {}); } }

/** iOS 16.2 → 17.1 (no push to start): the app starts the followed trip on the lock screen itself when it sees it. */
export async function showTripLive(trip, who) {
  if (!isNative()) return;
  const s = await LooveNative.liveSupported().catch(() => ({ supported: false }));
  if (!s.supported || s.pushToStart) return; // with push-to-start, the server already did it
  LooveNative.startTrip({ tripId: trip.id, who, dest: trip.dest?.name || '', etaAt: trip.etaAt ? new Date(trip.etaAt).getTime() / 1000 : 0, distM: trip.dist ?? -1 }).catch(() => {});
}

/** « Continuer avec Apple » (iPhone app only). Resolves { identityToken, name } or null when cancelled. */
export async function appleSignIn() {
  try { return await LooveNative.signInWithApple(); } catch (e) { if (e?.code === 'CANCELLED' || /cancel/i.test(e?.message || '')) return null; throw e; }
}

/** A heartbeat in the hand (« Pense à toi »). */
export function heartbeat() {
  if (!isNative()) return false;
  Haptics.impact({ style: 'HEAVY' }).then(() => new Promise(r => setTimeout(r, 140))).then(() => Haptics.impact({ style: 'MEDIUM' })).catch(() => {});
  setTimeout(() => Haptics.impact({ style: 'HEAVY' }).then(() => new Promise(r => setTimeout(r, 140))).then(() => Haptics.impact({ style: 'MEDIUM' })).catch(() => {}), 650);
  return true;
}

/** Face ID / Touch ID (iPhone app). */
export async function faceIdAvailable() {
  if (!isNative()) return false;
  try { return !!(await LooveNative.biometryAvailable()).available; } catch { return false; }
}
export async function faceIdCheck() {
  try { return !!(await LooveNative.biometry({ reason: 'Déverrouiller Balisou' })).ok; } catch { return false; }
}
