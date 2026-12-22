// A story image (1080×1920) for a mission done, in Loove's synthwave look, shared with the phone's share sheet.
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
  x.fillText('LOOVE', W / 2, 210); x.shadowBlur = 0;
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
  x.fillStyle = '#fff'; x.font = '700 72px Oswald, sans-serif'; x.fillText(`+${points} pt${points > 1 ? 's' : ''}`, W / 2, by + 90);
  if (when) { x.font = '500 36px system-ui, sans-serif'; x.globalAlpha = 0.7; x.fillText(when, W / 2, by + 200); x.globalAlpha = 1; }
  x.font = '600 38px system-ui, sans-serif'; x.globalAlpha = 0.75; x.fillText('loove.onrender.com', W / 2, H - 110); x.globalAlpha = 1;
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}

/** Opens the share sheet with the image (Instagram, TikTok, WhatsApp…), or downloads it where sharing files isn't possible. */
export async function shareMission(data) {
  const blob = await missionCard(data);
  const file = new File([blob], `loove-mission.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Mission réussie sur Loove' }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'downloaded';
}
