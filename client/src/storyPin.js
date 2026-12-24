// a story on the map: a round face in the stories' gradient ring (bright when unseen), a small tail to the spot
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function storyPinHtml(x) {
  const face = x.photo ? `<img src="${esc(x.photo)}" alt="">` : `<span>${esc((x.name || '?').trim().charAt(0).toUpperCase())}</span>`;
  return `<div class="story-pin${x.unseen ? ' new' : ''}${x.mine ? ' mine' : ''}"><div class="sp-ring"><div class="sp-face">${face}</div></div><i class="sp-tail"></i>${x.count > 1 ? `<b class="sp-n">${x.count}</b>` : ''}</div>`;
}
