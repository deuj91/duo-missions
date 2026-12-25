import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EFFECTS } from '../../shared/extras.js';
import { EmoteScene, EmoteThumb, hasEmote } from './Emotes.jsx';

const RPS = [['r', '✊', 'Pierre'], ['p', '✋', 'Feuille'], ['s', '✌️', 'Ciseaux']];
const rpsOf = k => RPS.find(x => x[0] === k);

/** A game inside a message: tic-tac-toe (turn by turn) or rock-paper-scissors (both choices revealed together). */
export function GameCard({ m, me, nameOf, onPlay, onRematch }) {
  const g = m.game;
  const [busy, setBusy] = useState(false);
  const play = async x => { if (busy) return; setBusy(true); try { await onPlay(m, x); } finally { setBusy(false); } };
  const other = g.players.find(p => p !== me.id);
  const playing = g.players.includes(me.id);
  const result = !g.winner ? null : g.winner === 'draw' ? 'Match nul' : g.winner === me.id ? 'Tu as gagné 🏆' : `${nameOf(g.winner)} a gagné`;
  if (g.t === 'ttt') {
    const mark = id => (id === g.players[0] ? 'x' : 'o');
    const myTurn = playing && !g.winner && g.turn === me.id;
    return (
      <div className="game ttt" data-testid="game-ttt">
        <div className="game-h"><b>Morpion</b><small>{result || (myTurn ? 'À toi de jouer' : `Au tour de ${nameOf(g.turn)}`)}</small></div>
        <div className="ttt-grid" role="grid" aria-label="Grille du morpion">
          {g.board.map((c, i) => (
            <button key={i} type="button" role="gridcell" className={`ttt-c${c ? ` ${mark(c)}` : ''}${g.line?.includes(i) ? ' win' : ''}`} disabled={!myTurn || !!c || busy}
              onClick={() => play({ cell: i })} aria-label={c ? `Case ${i + 1} : ${c === me.id ? 'toi' : nameOf(c)}` : `Case ${i + 1}, libre`}>
              {c && <span aria-hidden="true" />}
            </button>
          ))}
        </div>
        {g.winner && playing && <button type="button" className="game-again" onClick={() => onRematch('ttt')}>Revanche</button>}
      </div>
    );
  }
  const mine = g.picked.includes(me.id), theirs = g.picked.includes(other);
  return (
    <div className="game rps" data-testid="game-rps">
      <div className="game-h"><b>Pierre-feuille-ciseaux</b><small>{result || (!playing ? 'Partie en cours' : mine ? `En attente de ${nameOf(other)}…` : theirs ? `${nameOf(other)} a choisi : à toi !` : 'À toi de choisir')}</small></div>
      {g.winner ? (
        <div className="rps-duel" aria-label="Résultat">
          {g.players.map(p => <span key={p} className={g.winner === p ? 'win' : ''}><i aria-hidden="true">{rpsOf(g.picks[p])[1]}</i><small>{p === me.id ? 'Toi' : <span data-noi18n>{nameOf(p)}</span>}</small><small>{rpsOf(g.picks[p])[2]}</small></span>)}
        </div>
      ) : playing && !mine ? (
        <div className="rps-pick">{RPS.map(([k, e, l]) => <button key={k} type="button" disabled={busy} onClick={() => play({ pick: k })} aria-label={l}><i aria-hidden="true">{e}</i><small>{l}</small></button>)}</div>
      ) : <div className="rps-wait" aria-hidden="true"><i>✊</i><i>✋</i><i>✌️</i></div>}
      {g.winner && playing && <button type="button" className="game-again" onClick={() => onRematch('rps')}>Revanche</button>}
    </div>
  );
}

/** The « Jeux » and « Effets » choices, under the message box. */
export function FunPicker({ kind, owned = [], onGame, onEffect, onClose }) {
  return (
    <div className="live-pick fun-pick" role="group" aria-label={kind === 'game' ? 'Choisir un jeu' : 'Choisir un effet'} data-testid={`pick-${kind}`}>
      <div className="sched-top"><b>{kind === 'game' ? '🎮 Jouer ensemble' : '✨ Emotes et effets'}</b><button type="button" className="chat-replyx" onClick={onClose} aria-label="Annuler">✕</button></div>
      {kind === 'game' ? (
        <div className="fun-grid">
          <button type="button" onClick={() => onGame('ttt')}><i className="fg-ttt" aria-hidden="true" /><b>Morpion</b><small>Chacun son tour</small></button>
          <button type="button" onClick={() => onGame('rps')}><i aria-hidden="true">✊✋✌️</i><b>Pierre-feuille-ciseaux</b><small>Révélé quand vous avez joué</small></button>
        </div>
      ) : (<>
        {[['Emotes animées', EFFECTS.filter(f => f.emote)], ['Effets', EFFECTS.filter(f => !f.emote)]].map(([title, list]) => (
          <div key={title}>
            <h5 className="fun-sub">{title}</h5>
            <div className="fun-grid fx">
              {list.map(f => {
                const locked = f.price && !owned.includes(`burst-${f.id}`);
                return (
                  <button key={f.id} type="button" className={locked ? 'locked' : ''} onClick={() => (locked ? window.dispatchEvent(new Event('dm-shop-open')) : onEffect(f.id))} data-testid={`fx-${f.id}`}
                    aria-label={locked ? `${f.t}, à débloquer dans la boutique (${f.price} pièces)` : f.t}>
                    {f.emote ? <EmoteThumb id={f.id} /> : <i aria-hidden="true">{f.e}</i>}<b>{f.t}</b>{locked && <small>🔒 {f.price} pièces</small>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <p>L'effet remplit l'écran quand la personne ouvre la discussion.</p>
      </>)}
    </div>
  );
}

/* ---------- full-screen effects ---------- */
const played = new Set();
export function playEffect(id, key) {
  if (key) { if (played.has(key)) return; played.add(key); }
  window.dispatchEvent(new CustomEvent('dm-effect', { detail: id }));
}
const GLYPHS = { hearts: ['💖', '💗', '💕', '❤️'], confetti: null, kiss: ['💋', '😘', '💋'], fireworks: null, stars: null };
export function EffectLayer() {
  const [fx, setFx] = useState(null); // { id, k }
  const cv = useRef(null);
  useEffect(() => {
    const on = e => setFx({ id: e.detail, k: Date.now() });
    window.addEventListener('dm-effect', on);
    return () => window.removeEventListener('dm-effect', on);
  }, []);
  useEffect(() => {
    if (!fx) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const end = setTimeout(() => setFx(null), reduce ? 1200 : 3600);
    if (GLYPHS[fx.id] || hasEmote(fx.id) || reduce || !cv.current) return () => clearTimeout(end);
    // confetti, fireworks and shooting stars are drawn on a canvas
    const c = cv.current, x = c.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
    const cols = ['#ff3d8b', '#7c5cff', '#2ee6ff', '#ffd23f', '#19d38a', '#ffffff'];
    let parts = [], raf = 0, t0 = performance.now();
    const rnd = (a, b) => a + Math.random() * (b - a);
    if (fx.id === 'confetti') for (let i = 0; i < 160; i++) parts.push({ x: rnd(0, W), y: rnd(-H, 0), vx: rnd(-1, 1) * dpr, vy: rnd(2, 5) * dpr, r: rnd(0, 6.3), vr: rnd(-.2, .2), w: rnd(6, 11) * dpr, h: rnd(3, 6) * dpr, c: cols[i % cols.length] });
    const burst = (bx, by) => { const col = cols[Math.floor(rnd(0, 5))]; for (let i = 0; i < 70; i++) { const a = rnd(0, 6.3), v = rnd(1.5, 6) * dpr; parts.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: col, fw: true }); } };
    let next = 0;
    const draw = now => {
      const t = now - t0;
      x.clearRect(0, 0, W, H);
      if (fx.id === 'fireworks' && t > next && t < 2600) { burst(rnd(W * .2, W * .8), rnd(H * .15, H * .5)); next = t + rnd(250, 500); }
      if (fx.id === 'stars' && t < 2800 && Math.random() < .25) parts.push({ x: rnd(W * .2, W * 1.1), y: rnd(-H * .1, H * .4), vx: -rnd(9, 15) * dpr, vy: rnd(4, 7) * dpr, life: 1, star: true });
      parts = parts.filter(p => p.y < H + 40 && p.x > -200 && (p.life == null || p.life > 0));
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy;
        if (p.fw) { p.vy += .05 * dpr; p.vx *= .985; p.vy *= .985; p.life -= .012; x.globalAlpha = Math.max(0, p.life); x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, 2.2 * dpr, 0, 6.3); x.fill(); }
        else if (p.star) { p.life -= .02; x.globalAlpha = Math.max(0, p.life); const g = x.createLinearGradient(p.x, p.y, p.x - p.vx * 8, p.y - p.vy * 8); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.strokeStyle = g; x.lineWidth = 2.5 * dpr; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * 8, p.y - p.vy * 8); x.stroke(); }
        else { p.r += p.vr; x.globalAlpha = 1; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); }
      }
      x.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { clearTimeout(end); cancelAnimationFrame(raf); };
  }, [fx]);
  if (!fx) return null;
  const g = GLYPHS[fx.id];
  if (hasEmote(fx.id)) return createPortal(<div className="fx-layer fx-emote" key={fx.k} aria-hidden="true" data-testid="fx-layer" onClick={() => setFx(null)}><EmoteScene id={fx.id} /></div>, document.body);
  return createPortal(
    <div className={`fx-layer fx-${fx.id}`} key={fx.k} aria-hidden="true" data-testid="fx-layer" onClick={() => setFx(null)}>
      {g ? Array.from({ length: 26 }, (_, i) => <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.16}s`, fontSize: `${22 + ((i * 13) % 26)}px` }}>{g[i % g.length]}</span>)
        : <canvas ref={cv} />}
    </div>, document.body);
}
