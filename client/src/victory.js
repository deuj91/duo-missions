// The victory effect and sound worn (seasons), played when one of my missions is won.
import { sharedAudio, store } from './lib.js';
import { hearts } from './Think.jsx';

export function victoryFx(effect, sound) {
  if (effect === 'fx-hearts') hearts(innerWidth / 2, innerHeight * 0.55, 22);
  if (effect === 'fx-fireworks') fireworks();
  if (sound === 'sound-synth') synth();
}

function fireworks() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = document.createElement('div');
  box.className = 'fireworks-fx'; box.setAttribute('aria-hidden', 'true');
  const bursts = reduce ? 1 : 4;
  for (let b = 0; b < bursts; b++) {
    const cx = 15 + Math.random() * 70, cy = 15 + Math.random() * 40, col = ['#ff3d8b', '#ffd36e', '#7c4dff', '#2fd4ff'][b % 4];
    for (let i = 0; i < 18; i++) {
      const s = document.createElement('i'), a = (i / 18) * Math.PI * 2, r = 70 + Math.random() * 50;
      s.style.cssText = `left:${cx}%;top:${cy}%;--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r}px;background:${col};box-shadow:0 0 10px ${col};animation-delay:${b * 0.35}s`;
      box.appendChild(s);
    }
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3200);
}

function synth() {
  const a = sharedAudio();
  if (!a || store.get('dm_sound') === 'off') return;
  const t0 = a.currentTime + 0.05;
  [[440, 0], [554.37, 0.12], [659.25, 0.24], [880, 0.36], [1108.7, 0.5]].forEach(([f, at]) => {
    const o = a.createOscillator(), g = a.createGain(), lp = a.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 3000;
    g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.08, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.45);
    o.connect(lp).connect(g).connect(a.destination); o.start(t0 + at); o.stop(t0 + at + 0.5);
  });
}
