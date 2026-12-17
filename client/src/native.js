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
    backgroundTitle: 'Loove suit ta position',
    backgroundMessage: 'Partage avec tes proches ou trajet en cours : ton arrivée est confirmée par GPS.',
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
    // the battery goes with it (the server ignores it if the person doesn't share it)
    Device.getBatteryInfo().catch(() => null).then(i => fetch('/api/location', {
      method: 'PUT', keepalive: true,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ lat: loc.latitude, lng: loc.longitude, acc: Math.round(loc.accuracy || 50), ...(Number.isFinite(loc.bearing) ? { heading: loc.bearing } : {}),
        ...(Number.isFinite(i?.batteryLevel) && i.batteryLevel >= 0 ? { bat: Math.round(i.batteryLevel * 100), charging: !!i.isCharging } : {}) }),
    })).catch(() => {});
  });
  try { await watcher; } catch { watcher = null; return false; }
  return true;
}

/** iPhone app only: open Loove's page in the phone's Settings (location, notifications…). */
export async function openAppSettings() {
  if (!isNative()) return false;
  try { await BackgroundGeolocation.openSettings(); return true; } catch { return false; }
}
