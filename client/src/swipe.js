import { useEffect, useRef } from 'react';

// Swipe left / right to go from one tab to the next. The page follows the finger, blurs and fades as it moves,
// then slides out; the next one slides in from the other side.
// On the map, only a swipe that starts at the very edge of the screen changes tab (elsewhere the finger moves the map).
const EDGE = 26;
const NO_SWIPE = 'input, textarea, select, [contenteditable], .sheet, .confirm, .gzoom, .moods, .gstrip, .emojis, .opts, .ideas, .navapps, .paybtns, [data-noswipe]';

function scrollsSideways(el, stop) {
  for (let n = el; n && n !== stop; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 4) {
      const o = getComputedStyle(n).overflowX;
      if (o === 'auto' || o === 'scroll') return true;
    }
  }
  return false;
}

export function useSwipeTabs(ref, { order, tab, setTab, enabled = true }) {
  const st = useRef({ tab, order, enabled, setTab });
  st.current = { tab, order, enabled, setTab };
  const anim = useRef(null);

  // the page we arrive on slides in from the side we came from
  const lastDir = useRef(0);
  useEffect(() => {
    const dir = lastDir.current;
    lastDir.current = 0;
    const box = ref.current;
    if (!dir || !box) return;
    const v = box.querySelector(':scope > .view:not(.off)');
    if (!v) return;
    v.classList.remove('swipe-in-l', 'swipe-in-r');
    void v.offsetWidth;
    v.classList.add(dir > 0 ? 'swipe-in-r' : 'swipe-in-l');
    const t = setTimeout(() => v.classList.remove('swipe-in-l', 'swipe-in-r'), 400);
    return () => clearTimeout(t);
  }, [tab, ref]);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let g = null; // gesture in progress

    const page = () => box.querySelector(':scope > .view:not(.off)');
    const paint = (v, dx, w) => {
      const k = Math.min(1, Math.abs(dx) / w);
      v.style.transform = `translate3d(${dx}px,0,0)`;
      v.style.filter = reduced ? '' : `blur(${(k * 7).toFixed(2)}px)`;
      v.style.opacity = String(1 - k * 0.45);
    };
    const clear = v => { v.style.transition = ''; v.style.transform = ''; v.style.filter = ''; v.style.opacity = ''; v.style.willChange = ''; };

    const start = e => {
      const s = st.current;
      if (!s.enabled || e.touches.length !== 1 || anim.current) return;
      const t = e.touches[0], target = e.target;
      if (target.closest?.(NO_SWIPE) || scrollsSideways(target, box)) return;
      const w = box.clientWidth;
      const onMap = s.tab === 'map';
      const edge = t.clientX < EDGE || t.clientX > w - EDGE;
      if (onMap && !edge) return;
      if (onMap) e.stopPropagation(); // the map must not pan for an edge swipe
      g = { x: t.clientX, y: t.clientY, t: e.timeStamp, dx: 0, lock: null, v: null, w, last: [] };
    };
    const move = e => {
      if (!g) return;
      const t = e.touches[0];
      const dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (g.lock == null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        g.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
        if (g.lock === 'y') { g = null; return; }
        g.v = page();
        if (!g.v) { g = null; return; }
        g.v.style.willChange = 'transform, filter, opacity';
        g.v.style.transition = 'none';
      }
      e.preventDefault();
      const { order: o, tab: cur } = st.current;
      const i = o.indexOf(cur);
      const blocked = (dx > 0 && i === 0) || (dx < 0 && i === o.length - 1);
      g.dx = blocked ? dx / 4 : dx; // resistance at the ends
      g.last.push([e.timeStamp, t.clientX]);
      if (g.last.length > 5) g.last.shift();
      paint(g.v, g.dx, g.w);
    };
    const end = () => {
      if (!g) return;
      const cur = g; g = null;
      if (!cur.v) return;
      const { order: o, tab: tb, setTab: go } = st.current;
      const i = o.indexOf(tb);
      const [t0, x0] = cur.last[0] || [0, 0], [t1, x1] = cur.last[cur.last.length - 1] || [1, 0];
      const vel = (x1 - x0) / Math.max(1, t1 - t0); // px per ms
      const dir = cur.dx < 0 ? 1 : -1; // 1 = next tab
      const next = o[i + dir];
      const far = Math.abs(cur.dx) > cur.w * 0.22 || (Math.abs(vel) > 0.45 && Math.sign(vel) === -dir);
      const v = cur.v;
      v.style.transition = 'transform .2s cubic-bezier(.2,.7,.3,1), filter .2s, opacity .2s';
      if (next && far) {
        paint(v, -dir * cur.w, cur.w);
        anim.current = setTimeout(() => {
          anim.current = null;
          clear(v);
          lastDir.current = dir;
          go(next);
          try { navigator.vibrate?.(8); } catch { /* no vibration */ }
        }, 190);
      } else {
        paint(v, 0, cur.w);
        anim.current = setTimeout(() => { anim.current = null; clear(v); }, 210);
      }
    };
    const cancel = () => { if (g?.v) clear(g.v); g = null; };

    box.addEventListener('touchstart', start, { capture: true, passive: true });
    box.addEventListener('touchmove', move, { capture: true, passive: false });
    box.addEventListener('touchend', end, { capture: true });
    box.addEventListener('touchcancel', cancel, { capture: true });
    return () => {
      box.removeEventListener('touchstart', start, { capture: true });
      box.removeEventListener('touchmove', move, { capture: true });
      box.removeEventListener('touchend', end, { capture: true });
      box.removeEventListener('touchcancel', cancel, { capture: true });
      clearTimeout(anim.current); anim.current = null;
    };
  }, [ref]);
}
