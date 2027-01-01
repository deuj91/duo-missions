// A story image (1080×1920) for a mission done, in Balisou's synthwave look, shared with the phone's share sheet.
const W = 1080, H = 1920;

function wrap(ctx, text, max) {
  const words = String(text).split(/\s+/), lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > max && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

async function loadImg(src) {
  if (!src) return null;
  return new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
}

/** Draws the card; returns a PNG Blob. */
export async function missionCard({ title, doer, giver, points, when, doerPhoto, giverPhoto }) {
  try { await document.fonts?.load?.('700 120px Oswald'); } catch { /* the fallback font is fine */ }
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  // sky
  const sky = x.createLinearGradient(0, 0, 0, H * 0.58);
  sky.addColorStop(0, '#0d0628'); sky.addColorStop(0.6, '#3a0f5c'); sky.addColorStop(1, '#ff3d8b');
  x.fillStyle = sky; x.fillRect(0, 0, W, H);
  // stars
  for (let i = 0; i < 90; i++) { x.globalAlpha = Math.random() * 0.7 + 0.2; x.fillStyle = '#fff'; x.fillRect(Math.random() * W, Math.random() * H * 0.45, 3, 3); }
  x.globalAlpha = 1;
  // striped sun
  const cy = H * 0.58, r = 330;
  x.save(); x.beginPath(); x.arc(W / 2, cy, r, Math.PI, 0); x.clip();
  const sun = x.createLinearGradient(0, cy - r, 0, cy);
  sun.addColorStop(0, '#ffd36e'); sun.addColorStop(0.55, '#ff6b9d'); sun.addColorStop(1, '#ff3d8b');
  x.fillStyle = sun; x.fillRect(W / 2 - r, cy - r, r * 2, r);
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) { const y = cy - 30 - i * 40, h = 6 + i * 2.2; x.fillRect(0, y, W, h); }
  x.restore();
  // ground + grid
  const gnd = x.createLinearGradient(0, cy, 0, H);
  gnd.addColorStop(0, '#1a0738'); gnd.addColorStop(1, '#090418');
  x.fillStyle = gnd; x.fillRect(0, cy, W, H - cy);
  x.strokeStyle = 'rgba(255,61,139,.55)'; x.lineWidth = 3;
  for (let i = 0; i <= 16; i++) { const y = cy + Math.pow(i / 16, 2) * (H - cy); x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
  for (let i = -12; i <= 12; i++) { x.beginPath(); x.moveTo(W / 2 + i * 22, cy); x.lineTo(W / 2 + i * 220, H); x.stroke(); }
  x.shadowColor = '#ff3d8b'; x.shadowBlur = 30; x.fillStyle = '#ff7ab0'; x.fillRect(0, cy - 2, W, 4); x.shadowBlur = 0;

  // brand
  x.textAlign = 'center'; x.fillStyle = '#fff';
  x.font = '700 96px Oswald, "Arial Narrow", sans-serif';
  x.shadowColor = 'rgba(255,61,139,.9)'; x.shadowBlur = 40;
  x.fillText('BALISOU', W / 2, 210); x.shadowBlur = 0;
  x.font = '600 40px system-ui, -apple-system, sans-serif'; x.globalAlpha = 0.85;
  x.fillText('MISSION RÉUSSIE ✓', W / 2, 290); x.globalAlpha = 1;

  // glass card
  const cx = 90, cw = W - 180, top = 360, ch = 700;
  x.save();
  x.fillStyle = 'rgba(15,8,40,.62)'; x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 3;
  x.beginPath(); x.roundRect(cx, top, cw, ch, 60); x.fill(); x.stroke();
  x.restore();
  // faces
  const [dp, gp] = await Promise.all([loadImg(doerPhoto), loadImg(giverPhoto)]);
  const face = (img, name, fx, ring) => {
    x.save(); x.beginPath(); x.arc(fx, top + 150, 95, 0, Math.PI * 2); x.closePath();
    x.fillStyle = ring; x.fill(); x.beginPath(); x.arc(fx, top + 150, 86, 0, Math.PI * 2); x.clip();
    if (img) { const s = Math.max(172 / img.width, 172 / img.height); x.drawImage(img, fx - (img.width * s) / 2, top + 150 - (img.height * s) / 2, img.width * s, img.height * s); }
    else { x.fillStyle = '#2a1458'; x.fillRect(fx - 90, top + 60, 180, 180); x.fillStyle = '#fff'; x.font = '700 90px Oswald, sans-serif'; x.fillText((name || '?').charAt(0).toUpperCase(), fx, top + 182); }
    x.restore();
  };
  face(dp, doer, W / 2 - 120, '#ff3d8b'); face(gp, giver, W / 2 + 120, '#8f6bff');
  x.font = '700 70px Oswald, sans-serif'; x.fillStyle = '#ffd36e'; x.fillText('&', W / 2, top + 175);
  // title
  x.fillStyle = '#fff'; x.font = '700 82px Oswald, "Arial Narrow", sans-serif';
  const lines = wrap(x, `« ${title} »`, cw - 120);
  lines.forEach((l, i) => x.fillText(l, W / 2, top + 360 + i * 96));
  x.font = '500 42px system-ui, -apple-system, sans-serif'; x.globalAlpha = 0.85;
  x.fillText(`${doer} l'a fait pour ${giver}`, W / 2, top + 380 + lines.length * 96); x.globalAlpha = 1;
  // points badge
  const by = top + ch + 90;
  x.save(); const g = x.createLinearGradient(W / 2 - 220, 0, W / 2 + 220, 0); g.addColorStop(0, '#ff3d8b'); g.addColorStop(1, '#7c4dff');
  x.fillStyle = g; x.shadowColor = 'rgba(255,61,139,.8)'; x.shadowBlur = 50;
  x.beginPath(); x.roundRect(W / 2 - 220, by, 440, 130, 65); x.fill(); x.restore();
  x.fillStyle = '#fff'; x.font = '700 72px Oswald, sans-serif'; x.fillText(points ? `+${points} pt${points > 1 ? 's' : ''}` : 'Réussie ✓', W / 2, by + 90);
  if (when) { x.font = '500 36px system-ui, sans-serif'; x.globalAlpha = 0.7; x.fillText(when, W / 2, by + 200); x.globalAlpha = 1; }
  x.font = '600 38px system-ui, sans-serif'; x.globalAlpha = 0.75; x.fillText('loove.onrender.com', W / 2, H - 110); x.globalAlpha = 1;
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}

/** Opens the share sheet with the image (Instagram, TikTok, WhatsApp…), or downloads it where sharing files isn't possible. */
export async function shareMission(data) {
  const blob = await missionCard(data);
  const file = new File([blob], `loove-mission.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Mission réussie sur Balisou' }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'downloaded';
}

/* ---------- a collector card, as a story image: the painting framed by its rarity, its name, its saga, its edition ---------- */
const RAR = { commune: ['COMMUNE', '#c9cde8', ['#e8ebff', '#8a90b8']], rare: ['RARE', '#4fc3ff', ['#bdf0ff', '#1d8fd6']], epique: ['ÉPIQUE', '#c58cff', ['#f0d6ff', '#8b3fe0']], legendaire: ['LÉGENDAIRE', '#ffc23d', ['#fff4c2', '#d89a10']] };
export async function cardStory({ img, name, r, chapter, saga, no, owners, emoji }) {
  try { await document.fonts?.load?.('700 120px Oswald'); } catch { /* the fallback font is fine */ }
  const [label, col, [f1, f2]] = RAR[r] || RAR.commune;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  // a deep sky lit by the card's own colour
  const bg = x.createRadialGradient(W / 2, H * 0.42, 80, W / 2, H * 0.42, H * 0.75);
  bg.addColorStop(0, col + '66'); bg.addColorStop(0.45, '#1a0d3a'); bg.addColorStop(1, '#05040f');
  x.fillStyle = '#05040f'; x.fillRect(0, 0, W, H); x.fillStyle = bg; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 120; i++) { x.globalAlpha = Math.random() * 0.6 + 0.15; x.fillStyle = '#fff'; const s = Math.random() < 0.1 ? 4 : 2; x.fillRect(Math.random() * W, Math.random() * H, s, s); }
  x.globalAlpha = 1;
  // rays behind a rare card
  if (r === 'legendaire' || r === 'epique') {
    x.save(); x.translate(W / 2, H * 0.44); x.globalAlpha = r === 'legendaire' ? 0.22 : 0.14; x.fillStyle = col;
    for (let i = 0; i < 18; i++) { x.rotate((Math.PI * 2) / 18); x.beginPath(); x.moveTo(0, 0); x.lineTo(-40, -1100); x.lineTo(40, -1100); x.fill(); }
    x.restore(); x.globalAlpha = 1;
  }
  x.textAlign = 'center';
  x.fillStyle = '#fff'; x.font = '700 64px Oswald, "Arial Narrow", sans-serif'; x.shadowColor = 'rgba(255,61,139,.9)'; x.shadowBlur = 30;
  x.fillText('BALISOU', W / 2, 150); x.shadowBlur = 0;
  x.font = '600 34px system-ui, -apple-system, sans-serif'; x.globalAlpha = 0.8; x.fillText(no && no <= 10 ? '✦ PREMIÈRE ÉDITION ✦' : 'NOUVELLE CARTE', W / 2, 205); x.globalAlpha = 1;
  // the card
  const cw = 760, ch = Math.round(cw * 1.4), cx = (W - cw) / 2, cy = 260;
  const fr = x.createLinearGradient(cx, cy, cx + cw, cy + ch); fr.addColorStop(0, f1); fr.addColorStop(0.5, f2); fr.addColorStop(1, f1);
  x.save(); x.shadowColor = col; x.shadowBlur = 90; x.fillStyle = fr; x.beginPath(); x.roundRect(cx, cy, cw, ch, 48); x.fill(); x.restore();
  x.save(); x.beginPath(); x.roundRect(cx + 14, cy + 14, cw - 28, ch - 28, 38); x.clip();
  x.fillStyle = '#141634'; x.fillRect(cx, cy, cw, ch);
  const pic = await loadImg(img);
  if (pic) { const s = Math.max((cw - 28) / pic.width, ((ch - 28) * 1.08) / pic.height); x.drawImage(pic, cx + 14 + (cw - 28 - pic.width * s) / 2, cy + 14, pic.width * s, pic.height * s); }
  else { x.font = '300px system-ui, sans-serif'; x.fillText(emoji || '✨', W / 2, cy + ch / 2 + 100); }
  const shade = x.createLinearGradient(0, cy + ch - 330, 0, cy + ch); shade.addColorStop(0, 'rgba(4,4,14,0)'); shade.addColorStop(1, 'rgba(4,4,14,.94)');
  x.fillStyle = shade; x.fillRect(cx, cy + ch - 330, cw, 330);
  if (r === 'legendaire') { const g = x.createLinearGradient(cx, cy, cx + cw, cy + ch); g.addColorStop(0.35, 'rgba(255,230,160,0)'); g.addColorStop(0.5, 'rgba(255,240,200,.28)'); g.addColorStop(0.65, 'rgba(255,230,160,0)'); x.fillStyle = g; x.fillRect(cx, cy, cw, ch); }
  x.restore();
  if (chapter) {
    x.font = '700 34px Oswald, sans-serif'; const t = `CHAPITRE ${chapter}`, tw = x.measureText(t).width + 50;
    x.fillStyle = 'rgba(4,4,12,.62)'; x.beginPath(); x.roundRect(cx + 40, cy + 40, tw, 62, 31); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'left'; x.fillText(t, cx + 65, cy + 83); x.textAlign = 'center';
  }
  x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = '700 78px Oswald, "Arial Narrow", sans-serif';
  wrap(x, name, cw - 100).slice(0, 2).reverse().forEach((l, i) => x.fillText(l, cx + 50, cy + ch - 60 - i * 86));
  x.textAlign = 'center';
  // rarity, saga, edition
  const by = cy + ch + 70;
  x.font = '700 46px Oswald, sans-serif'; const lw = x.measureText(label).width + 80;
  x.strokeStyle = col; x.lineWidth = 4; x.fillStyle = col + '22'; x.beginPath(); x.roundRect(W / 2 - lw / 2, by, lw, 80, 40); x.fill(); x.stroke();
  x.fillStyle = col; x.fillText(label, W / 2, by + 56);
  x.fillStyle = '#fff'; x.font = '600 42px system-ui, -apple-system, sans-serif';
  if (saga) x.fillText(saga, W / 2, by + 150);
  if (no) { x.font = '700 40px Oswald, sans-serif'; x.fillStyle = '#ffd36b'; x.fillText(`EXEMPLAIRE N° ${no}${owners ? ` SUR ${owners}` : ''} DANS LE MONDE`, W / 2, by + (saga ? 215 : 150)); }
  x.font = '600 36px system-ui, sans-serif'; x.fillStyle = '#fff'; x.globalAlpha = 0.78; x.fillText('Trouve-la toi aussi sur loove.onrender.com', W / 2, H - 90); x.globalAlpha = 1;
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}

/** Shares a card: the story image plus its link (the preview shows the painting; the link invites to Balisou). */
export async function shareCollectible(data, link) {
  const blob = await cardStory(data);
  const file = new File([blob], 'loove-carte.png', { type: 'image/png' });
  const text = `${data.no && data.no <= 10 ? 'Première édition ! ' : ''}J'ai trouvé « ${data.name} » sur Balisou ✨`;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `${text} ${link}` }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  if (navigator.share) { try { await navigator.share({ text, url: link }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  try { await navigator.clipboard?.writeText(`${text} ${link}`); } catch { /* not allowed here */ }
  return 'downloaded';
}
