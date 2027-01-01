import { on as shows } from '../../shared/features.js';
// Radio Balisou 📻: a short jingle and a voice-over, like a local radio host,
// that tells what just happened ("Nouvelle mission de Lyna… ça sent les croissants !").
import { sharedAudio, store } from './lib.js';

const KEY = 'loove_radio'; // 'on' | 'off' (default on)
export const radioOn = () => shows('radio') && store.get(KEY) !== 'off' && store.get('dm_sound') !== 'off';
export const setRadio = on => store.set(KEY, on ? 'on' : 'off');

const pick = a => a[Math.floor(Math.random() * a.length)];
const LINES = {
  mission: [
    'Flash spécial sur Radio Balisou : {name} vient de t\'envoyer une mission. {title}. À toi de jouer !',
    'Ici Radio Balisou ! Nouvelle mission de {name} : {title}. Le compteur tourne…',
    'Alerte mission ! {name} compte sur toi : {title}. On dirait que ça sent bon, tout ça.',
  ],
  mystery: ['Radio Balisou, info brûlante : {name} t\'a préparé une mission mystère. Personne ne sait ce qu\'il y a dedans… sauf {name}.'],
  bet: ['Attention, attention ! {name} te lance un pari : {title}. Double ou rien, mon ami. Double ou rien.'],
  done: ['Radio Balisou en direct : {name} dit avoir terminé la mission {title}. À toi de valider !', 'Breaking news : mission {title}, terminée par {name}. Le jury, c\'est toi.'],
  won: ['Et c\'est validé ! Mission réussie, {points} dans la poche. Radio Balisou salue la performance !', 'Et voilà, c\'est dans la boîte ! {points} de plus au compteur. Quelle classe.'],
  think: ['Message du cœur sur Radio Balisou : {name} pense à toi. Voilà, c\'est dit.', 'Petite dédicace en direct : {name} pense fort à toi en ce moment.'],
  nudge: ['Radio Balisou, petit rappel : {name} attend toujours sa mission. Il serait peut-être temps de s\'y mettre…'],
  betLost: ['Aïe aïe aïe… le pari est perdu. Radio Balisou compatit. On se refait la prochaine fois !'],
  home: ['Radio Balisou, info trafic : {name} est en route pour la maison. Prépare l\'accueil !'],
  arrived: ['Et {name} est bien arrivé·e ! Radio Balisou peut dormir tranquille.'],
  level: ['Incroyable ! Tu passes niveau {level}. Radio Balisou est fière de toi.'],
  note: ['Radio Balisou a capté un signal : un mot caché t\'attend tout près d\'ici. Ouvre l\'œil !'],
  step: ['Étape validée ! La suite de la quête vient d\'apparaître sur ta carte.'],
  moment: ['Flash Radio Balisou : c\'est l\'heure du Montre-moi ! Deux minutes, pas une de plus. Go go go !'],
};

function jingle() {
  const a = sharedAudio();
  if (!a) return 0;
  const t0 = a.currentTime + 0.02;
  // a little synthwave sting: a rising arpeggio over a soft pad
  const notes = [[523.25, 0], [659.25, 0.09], [783.99, 0.18], [1046.5, 0.27]];
  for (const [f, at] of notes) {
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sawtooth'; o.frequency.value = f;
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.07, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.32);
    o.connect(lp).connect(g).connect(a.destination); o.start(t0 + at); o.stop(t0 + at + 0.36);
  }
  const pad = a.createOscillator(), pg = a.createGain();
  pad.type = 'triangle'; pad.frequency.value = 261.63;
  pg.gain.setValueAtTime(0.0001, t0); pg.gain.exponentialRampToValueAtTime(0.06, t0 + 0.1); pg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.75);
  pad.connect(pg).connect(a.destination); pad.start(t0); pad.stop(t0 + 0.8);
  return 650;
}

let voice = null;
function frVoice() {
  if (voice) return voice;
  const vs = window.speechSynthesis?.getVoices?.() || [];
  voice = vs.find(v => /fr[-_]FR/i.test(v.lang) && /thomas|amélie|audrey|daniel/i.test(v.name)) || vs.find(v => /^fr/i.test(v.lang)) || null;
  return voice;
}

let last = 0;
/** Plays the jingle then says the line (when the radio is on and the app is in front). Returns the text said. */
export function radio(kind, vars = {}) {
  const lines = LINES[kind];
  if (!lines) return '';
  const text = pick(lines).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  window.dispatchEvent(new CustomEvent('dm-radio', { detail: { kind, text } })); // for the tests and the on-screen ticker
  if (!radioOn() || document.hidden || Date.now() - last < 2500) return text;
  last = Date.now();
  const wait = jingle();
  const s = window.speechSynthesis;
  if (s && typeof SpeechSynthesisUtterance !== 'undefined') {
    setTimeout(() => {
      try {
        s.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'fr-FR'; u.rate = 1.07; u.pitch = 1.05; u.volume = 0.9;
        const v = frVoice(); if (v) u.voice = v;
        s.speak(u);
      } catch { /* no voice: the jingle and the toast are enough */ }
    }, wait);
  }
  return text;
}
