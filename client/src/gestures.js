// Closing by sliding the finger, like iOS: a full-screen panel (a conversation, the list of conversations)
// follows the finger to the right and closes past a third of the screen or with a quick flick;
// a bottom sheet follows the finger down from its top (or when its content is scrolled to the top).
import { useEffect, useRef } from 'react';

const NO_DRAG = 'input, textarea, select, [contenteditable], .no-swipe, .chat-react, .cf-res, input[type=range]';

/**
 * @param ref   the panel
 * @param onClose called once the panel has slid away
 * @param opts.axis 'x' (slide right, full-screen panels) or 'y' (slide down, sheets)
 * @param opts.enabled
 */
export function useSwipeClose(ref, onClose, { axis = 'x', enabled = true } = {}) {
  const cb = useRef(onClose);
  cb.current = onClose; // a new function each render must not restart a drag in progress
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return undefined;
    let s = null; // { x, y, t, dragging, scroller }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const size = () => (axis === 'x' ? el.offsetWidth : el.offsetHeight) || 1;
    const scrollerOf = t => { for (let n = t; n && n !== el.parentNode; n = n.parentNode) if (n.scrollHeight > n.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n; return null; };
    const set = d => { el.style.transform = axis === 'x' ? `translate3d(${d}px,0,0)` : `translate3d(0,${d}px,0)`; el.style.opacity = String(axis === 'x' ? 1 - Math.min(0.35, d / size() * 0.5) : 1); };
    const reset = (animate = true) => {
      el.style.transition = animate && !reduce ? 'transform .32s cubic-bezier(.2,.9,.25,1), opacity .32s' : '';
      el.style.transform = ''; el.style.opacity = '';
      setTimeout(() => { el.style.transition = ''; }, 340);
    };

    const down = e => {
      if (e.touches?.length > 1 || e.target.closest(NO_DRAG) || window.getSelection?.()?.toString()) return;
      const p = e.touches ? e.touches[0] : e;
      if (axis === 'x' && e.target.closest('.msg') && p.clientX > 30) return; // sliding a message = answering it; the edge still closes
      s = { x: p.clientX, y: p.clientY, t: performance.now(), dragging: false, scroller: axis === 'y' ? scrollerOf(e.target) : null };
    };
    const move = e => {
      if (!s) return;
      const p = e.touches ? e.touches[0] : e;
      const dx = p.clientX - s.x, dy = p.clientY - s.y;
      if (!s.dragging) {
        const along = axis === 'x' ? dx : dy, across = axis === 'x' ? Math.abs(dy) : Math.abs(dx);
        if (along < -6 || across > 14) { s = null; return; } // the other way: a scroll, a swipe on a message…
        if (along > 10 && along > across * 1.4) {
          if (axis === 'y' && s.scroller && s.scroller.scrollTop > 0) { s = null; return; } // scrolling the content up
          s.dragging = true; el.style.transition = ''; el.classList.add('dragging');
        } else return;
      }
      if (e.cancelable) e.preventDefault();
      set(Math.max(0, axis === 'x' ? dx : dy));
    };
    const up = e => {
      if (!s) return;
      const was = s; s = null;
      if (!was.dragging) return;
      el.classList.remove('dragging');
      const p = e.changedTouches ? e.changedTouches[0] : e;
      const d = Math.max(0, axis === 'x' ? p.clientX - was.x : p.clientY - was.y);
      const v = d / Math.max(1, performance.now() - was.t); // px / ms
      if (d > size() * 0.33 || (v > 0.55 && d > 40)) {
        el.style.transition = reduce ? '' : 'transform .22s cubic-bezier(.3,.7,.4,1), opacity .22s';
        set(size());
        setTimeout(() => { cb.current?.(); el.style.transition = ''; el.style.transform = ''; el.style.opacity = ''; }, reduce ? 0 : 210);
      } else reset();
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', up);
    el.addEventListener('touchcancel', () => { if (s?.dragging) reset(); s = null; el.classList.remove('dragging'); });
    // mouse / trackpad (desktop, tests)
    const mdown = e => { if (e.button === 0 && e.pointerType === 'mouse') down(e); };
    el.addEventListener('pointerdown', mdown);
    const mmove = e => { if (e.pointerType === 'mouse') move(e); };
    const mup = e => { if (e.pointerType === 'mouse') up(e); };
    window.addEventListener('pointermove', mmove);
    window.addEventListener('pointerup', mup);
    return () => {
      el.removeEventListener('touchstart', down); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', up);
      el.removeEventListener('pointerdown', mdown); window.removeEventListener('pointermove', mmove); window.removeEventListener('pointerup', mup);
    };
  }, [ref, axis, enabled]);
}

/** A ref to put on a bottom sheet: it closes when slid down. */
export function useSwipeRef(onClose, axis = 'y') {
  const ref = useRef(null);
  useSwipeClose(ref, onClose, { axis });
  return ref;
}
