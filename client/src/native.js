// Inside the iPhone app (Capacitor): the position keeps going to the server when the app is closed,
// like Find My or Waze. In a browser, nothing here runs.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { getToken } from './lib.js';

export const isNative = () => Capacitor.isNativePlatform();
const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');

let watcher = null;
let last = { at: 0, lat: 0, lng: 0 };

/** Start or stop sending the position in the background (only while the person shares it). */
export async function backgroundLocation(on) {
  if (!isNative()) return false;
  if (!on) {
    if (watcher) { await BackgroundGeolocation.removeWatcher({ id: watcher }).catch(() => {}); watcher = null; }
    return false;
  }
  if (watcher) return true;
  watcher = await BackgroundGeolocation.addWatcher({
    backgroundTitle: 'Loove partage ta position',
    backgroundMessage: 'Ton couple te voit sur la carte. Tu peux l\'arrêter dans les réglages de Loove.',
    requestPermissions: true,
    stale: false,
    distanceFilter: 25, // metres
  }, (loc, err) => {
    if (err) {
      if (err.code === 'NOT_AUTHORIZED' && window.confirm('Loove a besoin de ta position « Toujours » pour te suivre appli fermée. Ouvrir les réglages ?')) BackgroundGeolocation.openSettings();
      return;
    }
    if (!loc) return;
    const t = Date.now();
    const moved = Math.hypot((loc.latitude - last.lat) * 111_000, (loc.longitude - last.lng) * 91_000);
    if (t - last.at < 20_000 && moved < 30) return; // same pace as the app in front
    last = { at: t, lat: loc.latitude, lng: loc.longitude };
    const token = getToken();
    if (!token) return;
    fetch('/api/location', {
      method: 'PUT', keepalive: true,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ lat: loc.latitude, lng: loc.longitude, acc: Math.round(loc.accuracy || 50), ...(Number.isFinite(loc.bearing) ? { heading: loc.bearing } : {}) }),
    }).catch(() => {});
  });
  return true;
}

/** iPhone app only: open Loove's page in the phone's Settings (location, notifications…). */
export async function openAppSettings() {
  if (!isNative()) return false;
  try { await BackgroundGeolocation.openSettings(); return true; } catch { return false; }
}
