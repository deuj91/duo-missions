// A card shared from Balisou: its painting, its name, its saga and an invitation to start one's own collection.
// The link preview (WhatsApp, Instagram, iMessage) shows the painting itself. Plain HTML, no script, no personal data
// other than the first name of the person who shares (the same one the invitation link already shows).
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const RAR = { commune: ['Commune', '#c9cde8'], rare: ['Rare', '#4fc3ff'], epique: ['Épique', '#c58cff'], legendaire: ['Légendaire', '#ffc23d'] };
const STYLE = `
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(120% 80% at 50% 0%,#2a1550 0%,#0b0d24 55%,#070818 100%);color:#eef0ff;font:16px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;display:flex;flex-direction:column;align-items:center}
main{width:100%;max-width:440px;padding:calc(env(safe-area-inset-top) + 26px) 22px 40px;text-align:center}
.who{margin:0 0 14px;color:#c9cde8;font-weight:600}
.card{position:relative;width:min(300px,78vw);aspect-ratio:5/7;margin:0 auto 18px;border-radius:20px;padding:5px;background:var(--fr);box-shadow:0 0 50px color-mix(in srgb,var(--rc) 45%,transparent),0 24px 60px rgba(0,0,0,.5)}
.card .in{position:relative;width:100%;height:100%;border-radius:16px;overflow:hidden;background:#141634;display:grid;place-items:center}
.card img{position:absolute;inset:0;width:100%;height:108%;object-fit:cover;object-position:50% 0}
.card .e{font-size:110px}
.card .ch{position:absolute;top:10px;left:10px;padding:4px 10px;border-radius:99px;background:rgba(4,4,12,.6);font:800 12px/1 -apple-system,sans-serif;letter-spacing:.08em;text-transform:uppercase}
.card .nm{position:absolute;left:0;right:0;bottom:0;padding:40px 14px 12px;text-align:left;background:linear-gradient(transparent,rgba(4,4,14,.92));font:800 24px/1.1 -apple-system,sans-serif}
.card.legendaire::after{content:'';position:absolute;inset:5px;border-radius:16px;background:linear-gradient(115deg,transparent 35%,rgba(255,230,160,.35) 50%,transparent 65%);background-size:260% 100%;animation:foil 4.5s ease-in-out infinite;mix-blend-mode:screen;pointer-events:none}
@keyframes foil{0%{background-position:130% 0}60%,100%{background-position:-130% 0}}
@media (prefers-reduced-motion:reduce){.card.legendaire::after{animation:none}}
.rar{display:inline-block;padding:5px 14px;border-radius:99px;border:1px solid currentColor;font-weight:800;font-size:14px}
h1{margin:10px 0 2px;font-size:28px;letter-spacing:-.02em}.saga{margin:0;color:#ff8ab8;font-weight:700}
.txt{margin:14px auto 22px;max-width:34ch;color:#c9cde8;font-style:italic}
.add{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:56px;border-radius:18px;background:linear-gradient(135deg,#ff3d8b,#7c5cff);color:#fff;font-weight:800;font-size:17px;text-decoration:none;box-shadow:0 12px 30px rgba(255,61,139,.35)}
.gift{margin:12px 0 0;color:#ffd36b;font-weight:700;font-size:14.5px}
.brand{margin-top:30px;display:flex;align-items:center;justify-content:center;gap:8px;color:#c9cde8;text-decoration:none;font-weight:800;letter-spacing:.06em}
.brand svg{width:40px;height:26px}`;
const RINGS_SVG = `<svg viewBox="0 0 44 28" aria-hidden="true"><circle cx="15" cy="14" r="10.5" fill="none" stroke="#ff3d8b" stroke-width="3.4"/><circle cx="29" cy="14" r="10.5" fill="none" stroke="#2ee6ff" stroke-width="3.4"/><path d="M22 5.6a10.5 10.5 0 0 1 0 16.8" fill="none" stroke="#ff3d8b" stroke-width="3.4"/></svg>`;
const FRAMES = { commune: 'linear-gradient(150deg,#e8ebff,#8a90b8)', rare: 'linear-gradient(150deg,#bdf0ff,#1d8fd6 50%,#bdf0ff)', epique: 'linear-gradient(150deg,#f0d6ff,#8b3fe0 50%,#f0d6ff)', legendaire: 'linear-gradient(150deg,#fff4c2,#d89a10 34%,#fff8d8 52%,#a66700 72%,#ffe28a 90%)' };

/** card: { id, name, e, r, chapter?, text?, saga? }, by: first name or null, art: absolute image URL or null */
export function cardPage({ card, by, art, origin, join }) {
  const [rn, rc] = RAR[card.r] || RAR.commune;
  const title = `${card.name} · carte ${rn.toLowerCase()} Balisou`;
  const desc = by ? `${by} a trouvé « ${card.name} »${card.saga ? ` (${card.saga})` : ''}. Commence ta collection sur Balisou : un booster t'attend.` : `« ${card.name} »${card.saga ? `, ${card.saga}` : ''}. Collectionne les cartes Balisou avec tes proches.`;
  const url = `${origin}/c/${encodeURIComponent(card.id)}`;
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="theme-color" content="#0b0d24">
<meta property="og:type" content="website"><meta property="og:site_name" content="Balisou"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}">
${art ? `<meta property="og:image" content="${esc(art)}"><meta property="og:image:width" content="704"><meta property="og:image:height" content="1024"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(art)}">` : ''}
<meta name="robots" content="noindex"><style>${STYLE}</style></head><body><main>
${by ? `<p class="who">${esc(by)} a trouvé cette carte</p>` : ''}
<div class="card ${esc(card.r)}" style="--rc:${rc};--fr:${FRAMES[card.r] || FRAMES.commune}"><div class="in">
${art ? `<img src="${esc(art)}" alt="${esc(card.name)}">` : `<span class="e" aria-hidden="true">${esc(card.e)}</span>`}
${card.chapter ? `<span class="ch">Chapitre ${Number(card.chapter)}</span>` : ''}<span class="nm">${esc(card.name)}</span></div></div>
<span class="rar" style="color:${rc}">${esc(rn)}</span>
<h1>${esc(card.name)}</h1>${card.saga ? `<p class="saga">${esc(card.saga)}</p>` : ''}
${card.text ? `<p class="txt">« ${esc(card.text)} »</p>` : '<p class="txt"></p>'}
<a class="add" href="${esc(join)}">✨ Commencer ma collection</a>
${by ? `<p class="gift">🎁 Un booster offert à ${esc(by)} et à toi quand tu le rejoins</p>` : ''}
<a class="brand" href="/">${RINGS_SVG}BALISOU</a>
</main></body></html>`;
}
