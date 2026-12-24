"""The look check shared by the visual tests: overlapping siblings, text running out of its box, buttons too small to touch, things off screen."""
CHECK = """(sel) => {
  const bad = [], vw = innerWidth;
  const vis = e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.width > 0 && r.height > 0; };
  const label = e => (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : e.tagName.toLowerCase()) + ' «' + (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 28) + '»';
  const clipped = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowX !== 'visible' || o.overflowY !== 'visible') return true; } return false; };
  const rects = e => getComputedStyle(e).display.startsWith('inline') && !getComputedStyle(e).display.includes('block') && !getComputedStyle(e).display.includes('flex') && !getComputedStyle(e).display.includes('grid') ? [...e.getClientRects()] : [e.getBoundingClientRect()];
  for (const root of document.querySelectorAll(sel)) {
    const all = [root, ...root.querySelectorAll('*')].filter(vis);
    for (const e of all) {
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      if ((r.right > vw + 1 || r.left < -1) && !clipped(e)) bad.push('hors écran: ' + label(e));
      if (s.textOverflow !== 'ellipsis' && !['auto', 'scroll', 'hidden', 'clip'].includes(s.overflowX) && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && e.children.length === 0) bad.push('texte qui déborde: ' + label(e));
      if (['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName) && (r.height < 30 || r.width < 30)) bad.push('trop petit (' + Math.round(r.width) + 'x' + Math.round(r.height) + '): ' + label(e));
      const kids = [...e.children].filter(vis).filter(k => !['absolute', 'fixed'].includes(getComputedStyle(k).position) && !k.matches('svg *') && getComputedStyle(k).animationName === 'none');
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        for (const a of rects(kids[i])) for (const b of rects(kids[j])) {
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 2 && oy > 2) { bad.push('chevauchement: ' + label(kids[i]) + ' / ' + label(kids[j])); i = j = 1e9; }
        }
      }
    }
  }
  return [...new Set(bad)];
}"""
