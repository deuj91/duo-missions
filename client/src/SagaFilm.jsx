import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CardArt } from './cardArt.jsx';
import { futurOf } from '../../shared/futur.js';

/* The film of a completed saga: every chapter in turn, its painting slowly travelled through (a « Ken Burns » camera),
   its title and its line of story, then « Fin ». A tap goes on, a tap on the left goes back, holding pauses. */
const MS = 3400;
const MOVES = ['kb-in', 'kb-out', 'kb-left', 'kb-right', 'kb-up'];

export default function SagaFilm({ s, onClose }) {
  const items = s.items;
  const [i, setI] = useState(-1); // -1: the title, items.length: the end
  const [paused, setPaused] = useState(false);
  const hold = useRef(0);
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (paused || i >= items.length) return undefined;
    const t = setTimeout(() => setI(x => x + 1), i < 0 ? 2600 : MS);
    return () => clearTimeout(t);
  }, [i, paused, items.length]);
  useEffect(() => { const k = e => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') setI(x => Math.min(items.length, x + 1)); if (e.key === 'ArrowLeft') setI(x => Math.max(-1, x - 1)); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [items.length, onClose]);
  const tap = e => {
    e.stopPropagation(); // the story sheet behind must not close
    if (Date.now() - hold.current > 350 && hold.current) { hold.current = 0; return; } // it was a long press (pause)
    const x = e.clientX / window.innerWidth;
    setI(v => (x < 0.3 ? Math.max(-1, v - 1) : Math.min(items.length, v + 1)));
  };
  const p = items[i];
  const f = p ? futurOf(p.id) : null;
  return createPortal(
    <div className={`saga-film s-${s.id}${reduce ? ' still' : ''}`} role="dialog" aria-modal="true" aria-label={`Le film : ${s.name}`} data-testid="saga-film"
      onPointerDown={() => { hold.current = Date.now(); setPaused(true); }} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)} onClick={tap}>
      <div className="sf-bars" aria-hidden="true">{items.map((x, k) => <i key={x.id} className={k < i ? 'done' : k === i ? 'on' : ''} style={k === i ? { animationDuration: `${MS}ms`, animationPlayState: paused ? 'paused' : 'running' } : undefined} />)}</div>
      <button type="button" className="sf-x" onClick={e => { e.stopPropagation(); onClose(); }} aria-label="Fermer le film">✕</button>
      {i < 0 && (
        <div className="sf-title" key="title">
          <span className="sf-ic" aria-hidden="true">{s.icon}</span>
          <h2>{s.name}</h2>
          <p>{s.synopsis}</p>
        </div>
      )}
      {p && (
        <div className="sf-scene" key={p.id}>
          <div className={`sf-art ${MOVES[i % MOVES.length]}`} style={{ animationDuration: `${MS + 800}ms` }}><CardArt id={p.id} big still /></div>
          <div className="sf-cap">
            <small>{`Chapitre ${f?.chapter}`}</small>
            <b>{p.name}</b>
            <span>{f?.text}</span>
          </div>
        </div>
      )}
      {i >= items.length && (
        <div className="sf-title sf-end" key="end">
          <span className="sf-ic" aria-hidden="true">{s.icon}</span>
          <h2>Fin</h2>
          <p>{`Tu as reconstitué les ${items.length} chapitres de « ${s.name} ».`}</p>
          <button type="button" className="btn" onClick={e => { e.stopPropagation(); setI(-1); }} data-testid="film-replay">Revoir le film</button>
          <button type="button" className="btn ghost" onClick={e => { e.stopPropagation(); onClose(); }}>Fermer</button>
        </div>
      )}
    </div>, document.body);
}
