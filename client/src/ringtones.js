/* Balisou's ringtones: short original melodies synthesised by the phone (nothing to download).
   The one chosen (bought in the shop) plays for incoming calls; its first notes chime for the duo's messages. */
import { RINGTONES } from '../../shared/rewards.js';

// [frequency, start (s), length (s)] for each note, and the sound's colour
const N = (m) => 440 * 2 ** ((m - 69) / 12);
const MELODY = {
  loove: { type: 'sine', notes: [[N(79), 0, 0.18], [N(83), 0.22, 0.18], [N(79), 0.44, 0.18], [N(83), 0.66, 0.18]] },
  cristal: { type: 'triangle', notes: [[N(88), 0, 0.5], [N(91), 0.12, 0.5], [N(95), 0.24, 0.6], [N(100), 0.36, 0.8]], decay: true },
  bulles: { type: 'sine', notes: [[N(72), 0, 0.09], [N(79), 0.1, 0.09], [N(84), 0.2, 0.09], [N(76), 0.36, 0.09], [N(83), 0.46, 0.09], [N(88), 0.56, 0.12]], glide: true },
  synth: { type: 'sawtooth', notes: [[N(57), 0, 0.22], [N(64), 0.24, 0.22], [N(69), 0.48, 0.22], [N(72), 0.72, 0.4]], soft: true },
  arcade: { type: 'square', notes: [[N(76), 0, 0.08], [N(79), 0.09, 0.08], [N(84), 0.18, 0.08], [N(88), 0.27, 0.08], [N(91), 0.36, 0.2]], soft: true },
  harpe: { type: 'triangle', notes: [[N(67), 0, 0.7], [N(71), 0.1, 0.7], [N(74), 0.2, 0.7], [N(79), 0.3, 0.7], [N(83), 0.4, 0.9]], decay: true },
};
let shared = null;
const ctx = () => { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; if (!shared || shared.state === 'closed') shared = new AC(); shared.resume?.(); return shared; };

/** Plays one round of a ringtone (or only its first notes for a message) on an audio context. */
export function playMelody(id, { c = ctx(), notes = 99, vol = 0.12 } = {}) {
  const m = MELODY[id] || MELODY.loove;
  if (!c) return 0;
  const t = c.currentTime + 0.02;
  let end = 0;
  for (const [f, t0, d] of m.notes.slice(0, notes)) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = m.type; o.frequency.setValueAtTime(f, t + t0);
    if (m.glide) o.frequency.exponentialRampToValueAtTime(f * 1.5, t + t0 + d);
    const v = m.soft ? vol * 0.45 : vol;
    g.gain.setValueAtTime(0, t + t0); g.gain.linearRampToValueAtTime(v, t + t0 + 0.015);
    g.gain[m.decay ? 'exponentialRampToValueAtTime' : 'linearRampToValueAtTime'](m.decay ? 0.0001 : 0, t + t0 + d);
    o.connect(g).connect(c.destination); o.start(t + t0); o.stop(t + t0 + d + 0.05);
    end = Math.max(end, t0 + d);
  }
  return end;
}

/** The ringtone chosen on this phone (only one that is owned, else Balisou's). */
export function myRing(owned = window.__looveWho?.owned || []) {
  let id = 'loove';
  try { id = localStorage.getItem('loove_ring') || 'loove'; } catch { /* private mode */ }
  const r = RINGTONES.find(x => x.id === id);
  return r && (!r.price || owned.includes(`ring-${r.id}`)) ? r.id : 'loove';
}
export function setMyRing(id) { try { localStorage.setItem('loove_ring', id); } catch { /* private mode */ } }
/** A short chime for a message from the duo (when the app is open), if sounds are on. */
export function chime() {
  try { if (localStorage.getItem('loove_chime') === 'off') return; } catch { /* private mode */ }
  try { playMelody(myRing(), { notes: 3, vol: 0.06 }); } catch { /* no sound */ }
}
