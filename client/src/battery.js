// The phone's battery, shared with the position when the person allows it.
// iPhone app: read by the Device plugin. Browsers: the Battery API where it exists (Chrome, Android). Safari gives nothing.
import { Device } from '@capacitor/device';
import { isNative } from './native.js';

let web = null;
/** { bat: 0-100, charging } or null when the phone doesn't say */
export async function readBattery() {
  try {
    if (isNative()) {
      const i = await Device.getBatteryInfo();
      if (Number.isFinite(i?.batteryLevel) && i.batteryLevel >= 0) return { bat: Math.round(i.batteryLevel * 100), charging: !!i.isCharging };
      return null;
    }
    if (typeof navigator !== 'undefined' && navigator.getBattery) {
      web = web || await navigator.getBattery();
      if (Number.isFinite(web.level)) return { bat: Math.round(web.level * 100), charging: !!web.charging };
    }
  } catch { /* not available */ }
  return null;
}
/** "🔋 40 %", "🪫 12 %", "⚡ 80 %" */
export const batteryLabel = b => (b && Number.isFinite(b.level) ? `${b.charging ? '⚡' : b.level <= 15 ? '🪫' : '🔋'} ${b.level} %` : '');
