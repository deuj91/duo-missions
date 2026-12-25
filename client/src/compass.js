/* The phone's compass: which way I'm facing (degrees from north), smoothed, for the light beam of my position.
   iPhone asks permission once (on a first tap on the map); elsewhere it just works. No compass: null. */
import { useEffect, useState } from 'react';

let asked = false;
/** On iPhone, the compass needs a yes, asked during a tap. */
export function askCompass() {
  if (asked) return;
  asked = true;
  const D = window.DeviceOrientationEvent;
  if (D && typeof D.requestPermission === 'function') D.requestPermission().then(r => { if (r === 'granted') window.dispatchEvent(new Event('dm-compass')); }).catch(() => {});
}

export function useCompass() {
  const [deg, setDeg] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { const on = () => setTick(t => t + 1); window.addEventListener('dm-compass', on); return () => window.removeEventListener('dm-compass', on); }, []);
  useEffect(() => {
    let sx = null, sy = null, shown = null, last = 0;
    const on = e => {
      let h = null;
      if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) h = e.webkitCompassHeading; // iPhone: already from north
      else if ((e.absolute || e.type === 'deviceorientationabsolute') && typeof e.alpha === 'number') h = 360 - e.alpha;
      if (h == null || !Number.isFinite(h)) return;
      h = (h + (window.screen?.orientation?.angle || 0)) % 360; // phone held sideways
      // smooth on the circle (no jump between 359° and 0°)
      const r = h * Math.PI / 180, k = 0.25;
      sx = sx == null ? Math.cos(r) : sx + (Math.cos(r) - sx) * k;
      sy = sy == null ? Math.sin(r) : sy + (Math.sin(r) - sy) * k;
      const s = (Math.atan2(sy, sx) * 180 / Math.PI + 360) % 360;
      const now = performance.now();
      const diff = shown == null ? 999 : Math.abs(((s - shown + 540) % 360) - 180);
      if (diff >= 3 && now - last > 100) { shown = s; last = now; setDeg(Math.round(s)); }
    };
    const ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(ev, on);
    return () => window.removeEventListener(ev, on);
  }, [tick]);
  return deg;
}
