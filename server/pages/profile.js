import { on as shows } from '../../shared/features.js';
// Public profile (only when its owner turned it on, 16 and over): a page to put in a bio. First name, @pseudo,
// loyalty tier, a few numbers and the themes won. No photo, no position, no age. Plain HTML, no script.
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const RINGS = {
  'frame-neon': 'conic-gradient(#ff3d8b,#ff8ab8,#ff3d8b)', 'frame-gold': 'conic-gradient(#ffcf5a,#a8741a,#ffcf5a)',
  'frame-rainbow': 'conic-gradient(#ff3d8b,#ffd36e,#2fd47a,#2fd4ff,#7c4dff,#ff3d8b)', 'frame-diamond': 'conic-gradient(#dff6ff,#7fd8ff,#ffffff,#7fd8ff,#dff6ff)',
  'frame-aurora': 'conic-gradient(#2ee6ff,#19d38a,#7c5cff,#2ee6ff)', 'frame-fire': 'conic-gradient(#ff2d2d,#ff9a3d,#ffd36e,#ff2d2d)',
  'frame-galaxy': 'conic-gradient(#1a1033,#7c5cff,#ff3d8b,#2ee6ff,#1a1033)', 'frame-ice': 'conic-gradient(#e6fbff,#6fe3ff,#b8c7ff,#e6fbff)',
};
const STYLE = `
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(120% 80% at 50% 0%,#2a1550 0%,#0b0d24 55%,#070818 100%);color:#eef0ff;font:16px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;display:flex;flex-direction:column;align-items:center}
main{width:100%;max-width:440px;padding:calc(env(safe-area-inset-top) + 34px) 22px 40px;text-align:center}
.av{width:124px;height:124px;margin:0 auto 16px;border-radius:50%;padding:5px;box-shadow:0 0 40px rgba(255,61,139,.35)}
.av span{display:grid;place-items:center;width:100%;height:100%;border-radius:50%;border:4px solid #0b0d24;background:linear-gradient(135deg,#ff3d8b,#7c5cff);font:800 52px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;color:#fff}
h1{margin:0;font-size:30px;letter-spacing:-.02em}.ttl{margin:2px 0 0;color:#ffd23f;font-weight:700;font-size:14px}.at{margin:2px 0 12px;color:#ff8ab8;font-weight:700}
.tier{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:99px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);font-weight:700;font-size:14px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:22px 0}
.stats div{padding:14px 6px;border-radius:18px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}
.stats b{display:block;font-size:24px;letter-spacing:-.02em}.stats small{color:#a9aed6;font-size:12.5px;line-height:1.25;display:block;margin-top:2px}
.badges{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:0 0 24px}.badges span{padding:5px 11px;border-radius:99px;background:rgba(124,92,255,.18);border:1px solid rgba(124,92,255,.4);font-size:13px;font-weight:600}
.add{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:54px;border-radius:18px;background:linear-gradient(135deg,#ff3d8b,#7c5cff);color:#fff;font-weight:800;font-size:17px;text-decoration:none;box-shadow:0 12px 30px rgba(255,61,139,.35)}
.since{margin:14px 0 0;color:#8f95c0;font-size:13.5px}
.brand{margin-top:34px;display:flex;align-items:center;justify-content:center;gap:8px;color:#c9cde8;text-decoration:none;font-weight:800;letter-spacing:.06em}
.brand svg{width:40px;height:26px}
.sc-h{margin:6px 0 10px;font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:#ffd36b}
.sc{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 22px}.sc-c{display:grid;gap:6px;color:#eef0ff;text-decoration:none;font-size:12.5px;font-weight:700}
.sc-i{position:relative;aspect-ratio:5/7;border-radius:12px;overflow:hidden;background:#161a3c;border:2px solid #8a90b8;display:grid;place-items:center}.sc-i img{position:absolute;inset:0;width:100%;height:108%;object-fit:cover;object-position:50% 0}.sc-i i{font-style:normal;font-size:40px}
.sc-c.rare .sc-i{border-color:#4fc3ff}.sc-c.epique .sc-i{border-color:#c58cff}.sc-c.legendaire .sc-i{border-color:#ffc23d;box-shadow:0 0 18px rgba(255,194,61,.5)}
.col{margin:0 0 22px;padding:18px 16px 16px;border-radius:22px;background:linear-gradient(160deg,rgba(124,92,255,.16),rgba(255,61,139,.08));border:1px solid rgba(255,255,255,.12);text-align:left}
.col-h{display:flex;align-items:center;gap:14px;margin-bottom:14px}.col-ring{flex:none;width:72px;height:72px;border-radius:50%;display:grid;place-items:center}.col-ring b{display:grid;place-items:center;width:58px;height:58px;border-radius:50%;background:#12122e;font-size:18px;letter-spacing:-.02em}
.col-h h2{margin:0;font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#c5b6ff}.col-h p{margin:2px 0 0;font-size:21px;font-weight:800;letter-spacing:-.02em}.col-h small{color:#a9aed6;font-size:13px}
.col-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(70px,1fr));gap:6px;margin-bottom:14px}.col-k div{padding:9px 4px;border-radius:14px;background:rgba(0,0,0,.22);text-align:center}.col-k b{display:block;font-size:19px}.col-k small{display:block;font-size:11px;color:#a9aed6;line-height:1.2}
.col-s{display:grid;gap:7px}.col-s div{display:grid;grid-template-columns:22px 1fr auto;align-items:center;gap:8px;font-size:13px}.col-s i{font-style:normal}.col-s span{position:relative;height:6px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}.col-s span u{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,#7c5cff,#ff3d8b)}.col-s div.full span u{background:linear-gradient(90deg,#ffd36b,#ffb020)}.col-s em{font-style:normal;color:#a9aed6;font-size:12px;font-variant-numeric:tabular-nums}
.col-t{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.col-t span{padding:4px 10px;border-radius:99px;background:rgba(255,211,107,.14);border:1px solid rgba(255,211,107,.4);color:#ffd36b;font-size:12.5px;font-weight:700}
.miss h1{font-size:24px;margin-top:40px}.miss p{color:#a9aed6}`;
const RINGS_SVG = `<svg viewBox="0 0 44 28" aria-hidden="true"><circle cx="15" cy="14" r="10.5" fill="none" stroke="#ff3d8b" stroke-width="3.4"/><circle cx="29" cy="14" r="10.5" fill="none" stroke="#2ee6ff" stroke-width="3.4"/><path d="M22 5.6a10.5 10.5 0 0 1 0 16.8" fill="none" stroke="#ff3d8b" stroke-width="3.4"/></svg>`;
const head = (title, desc, url, img = null) => `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="theme-color" content="#0b0d24">
<meta property="og:type" content="profile"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">${url ? `<meta property="og:url" content="${esc(url)}">` : ''}${img ? `<meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="robots" content="noindex"><style>${STYLE}</style></head><body>`;

function collectorBlock(c) {
  if (!c || !c.found && !c.trips && !c.ev) return '';
  const pct = c.total ? Math.round((c.found / c.total) * 100) : 0;
  return `<section class="col" aria-label="Collectionneur"><div class="col-h"><span class="col-ring" style="background:conic-gradient(#ff3d8b ${pct * 3.6}deg,rgba(255,255,255,.1) 0)"><b>${pct}%</b></span><div><h2>Collectionneur</h2><p>${c.found} <small>cartes sur ${c.total}</small></p></div></div>
<div class="col-k"><div><b>${c.legend}</b><small>légendaires</small></div><div><b>${c.prism}</b><small>prismatiques</small></div>${c.showEv ? `<div><b>${c.ev}</b><small>d'événements</small></div>` : ''}${c.showTrips ? `<div><b>${c.trips}</b><small>voyages</small></div>` : ''}</div>
<div class="col-s">${c.sagas.map(s => `<div class="${s.got === s.total ? 'full' : ''}"><i>${esc(s.icon)}</i><span><u style="width:${Math.round((s.got / s.total) * 100)}%"></u></span><em>${s.got}/${s.total}</em></div>`).join('')}</div>
${c.titles.length ? `<div class="col-t">${c.titles.map(t => `<span>🏅 ${esc(t)}</span>`).join('')}</div>` : ''}</section>`;
}

export function profilePage({ name, handle, tier, frame, since, stats, badges, add, origin, title: badge = null, showcase = [], collector = null }) {
  const d = since ? new Date(since) : null;
  const title = `${name} (@${handle}) sur Balisou`;
  const desc = collector?.found ? `${name} collectionne ${collector.found} cartes sur Balisou (${collector.legend} légendaires). Ajoute-le·la et jouez ensemble.` : `${name} ${tier ? `est ${tier.icon} ${tier.name} sur Balisou : ` : 'est sur Balisou : '}${stats.did} missions réussies. Ajoute-le·la et jouez ensemble dans votre ville.`;
  const img = showcase.find(c => c.img)?.img;
  return `${head(title, desc, `${origin}/u/${handle}`, img ? `${origin}${img.replace('&s=1', '')}` : null)}<main>
<div class="av" style="background:${RINGS[frame] || 'conic-gradient(#ff3d8b,#7c5cff,#2ee6ff,#ff3d8b)'}"><span>${esc((name || '?').trim().charAt(0).toUpperCase())}</span></div>
<h1>${esc(name)}</h1>${badge && shows('scores') ? `<p class="ttl">« ${esc(badge)} »</p>` : ''}<p class="at">@${esc(handle)}</p>
${tier ? `<span class="tier">${tier.icon} ${esc(tier.name)}</span>` : ''}
<div class="stats"><div><b>${stats.did}</b><small>missions réussies</small></div><div><b>${stats.gave}</b><small>missions données</small></div>${shows('scores') ? `<div><b>${stats.streak}</b><small>jours de meilleure série</small></div>` : ''}</div>
${collectorBlock(collector)}${showcase.length ? `<h2 class="sc-h">Sa vitrine</h2><div class="sc">${showcase.map(c => `<a class="sc-c ${esc(c.r)}" href="/c/${encodeURIComponent(c.id)}"><span class="sc-i">${c.img ? `<img src="${esc(c.img)}" alt="">` : `<i>${esc(c.e)}</i>`}</span><b>${esc(c.name)}</b></a>`).join('')}</div>` : ''}
${badges.length ? `<div class="badges" aria-label="Thèmes gagnés">${badges.map(b => `<span>🎨 ${esc(b)}</span>`).join('')}</div>` : ''}
<a class="add" href="${esc(add)}">💌 Ajouter ${esc(name)} sur Balisou</a>
${d ? `<p class="since">Sur Balisou depuis ${MONTHS[d.getMonth()]} ${d.getFullYear()}</p>` : ''}
<a class="brand" href="/">${RINGS_SVG}BALISOU</a>
</main></body></html>`;
}

export function profileMissing() {
  return `${head('Profil introuvable · Balisou', 'Ce profil Balisou n\'existe pas ou n\'est pas public.')}<main class="miss">
<h1>Profil introuvable</h1><p>Ce profil n'existe pas, ou son propriétaire ne l'a pas rendu public.</p>
<a class="add" href="/">Découvrir Balisou</a><a class="brand" href="/">${RINGS_SVG}BALISOU</a></main></body></html>`;
}
