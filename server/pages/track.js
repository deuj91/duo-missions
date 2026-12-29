// Public page of a shared trip (« lien de suivi »): someone without Balisou follows the trip in a browser for 2 hours.
// No outside script (the site's CSP): a tiny map made of OpenStreetMap tiles, refreshed every 10 s.
export const trackPage = () => `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex">
<title>Balisou · Trajet en direct</title><meta name="theme-color" content="#0b0620">
<style>
*{box-sizing:border-box}body{margin:0;background:#0b0620;color:#f3eeff;font:16px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif}
header{padding:calc(16px + env(safe-area-inset-top)) 18px 10px;display:flex;align-items:center;gap:10px}
.logo{font-weight:800;letter-spacing:.14em;background:linear-gradient(135deg,#ff3d8b,#7c4dff);-webkit-background-clip:text;background-clip:text;color:transparent;font-size:20px}
.live{margin-left:auto;font-size:12px;font-weight:700;padding:4px 10px;border-radius:99px;background:#ff3d8b22;color:#ff8ab8}
.live::before{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:#ff3d8b;margin-right:6px;animation:p 1.4s infinite}
@keyframes p{50%{opacity:.25}}
#map{position:relative;height:56vh;margin:0 12px;border-radius:22px;overflow:hidden;background:#1a1240}
#map img{position:absolute;width:256px;height:256px;filter:saturate(.7) brightness(.85)}
.pin{position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#ff3d8b;border:3px solid #fff;box-shadow:0 0 0 8px #ff3d8b44,0 4px 12px #0008;transition:left 1s,top 1s}
.dest{position:absolute;margin:-30px 0 0 -14px;font-size:26px}
.card{margin:14px 12px;padding:16px 18px;border-radius:22px;background:#1a1240;border:1px solid #ffffff1a}
.card h1{font-size:22px;margin:0 0 4px}.big{font-size:34px;font-weight:800;color:#ff8ab8}.muted{color:#a9a3c9;font-size:14px}
.bar{height:8px;border-radius:8px;background:#ffffff1a;overflow:hidden;margin:12px 0 6px}.bar i{display:block;height:100%;background:linear-gradient(90deg,#ff3d8b,#7c4dff);transition:width 1s}
a.btn{display:block;text-align:center;margin:12px;padding:14px;border-radius:16px;background:linear-gradient(135deg,#ff3d8b,#7c4dff);color:#fff;font-weight:700;text-decoration:none}
.att{position:absolute;right:6px;bottom:4px;font-size:10px;color:#fff9;background:#0006;padding:1px 5px;border-radius:4px}
</style></head><body>
<header><span class="logo">BALISOU</span><span class="live" id="live">En direct</span></header>
<div id="map"><span class="att">© OpenStreetMap</span></div>
<div class="card"><h1 id="t">Chargement…</h1><div class="big" id="eta"></div><div class="bar"><i id="bar" style="width:5%"></i></div><div class="muted" id="sub"></div></div>
<a class="btn" id="maps" href="#" target="_blank" rel="noopener" hidden>Ouvrir dans Plans</a>
<p class="muted" style="text-align:center;padding:0 20px 30px">Lien partagé depuis Balisou, valable 2 heures. La position s'arrête à l'arrivée.</p>
<script src="/suivi.js"></script></body></html>`;

export const trackScript = () => `(() => {
  const token = location.pathname.split('/').pop();
  const $ = id => document.getElementById(id), map = $('map');
  const Z = 15, T = 256;
  const px = (lat, lng) => { const n = 2 ** Z, x = (lng + 180) / 360 * n * T, r = lat * Math.PI / 180, y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n * T; return [x, y]; };
  let first = 0;
  function draw(d) {
    const W = map.clientWidth, H = map.clientHeight, [cx, cy] = px(d.lat, d.lng);
    const ox = cx - W / 2, oy = cy - H / 2;
    map.querySelectorAll('img,.pin,.dest').forEach(e => e.remove());
    for (let tx = Math.floor(ox / T); tx <= Math.floor((ox + W) / T); tx++) for (let ty = Math.floor(oy / T); ty <= Math.floor((oy + H) / T); ty++) {
      const i = new Image(); i.alt = ''; i.src = 'https://tile.openstreetmap.org/' + Z + '/' + tx + '/' + ty + '.png';
      i.style.left = (tx * T - ox) + 'px'; i.style.top = (ty * T - oy) + 'px'; map.prepend(i);
    }
    const p = document.createElement('span'); p.className = 'pin'; p.style.left = W / 2 + 'px'; p.style.top = H / 2 + 'px'; map.appendChild(p);
    const [dx, dy] = px(d.dest.lat, d.dest.lng);
    if (Math.abs(dx - cx) < W / 2 && Math.abs(dy - cy) < H / 2) { const e = document.createElement('span'); e.className = 'dest'; e.textContent = d.dest.name === 'Maison' ? '🏠' : '📍'; e.style.left = (dx - ox) + 'px'; e.style.top = (dy - oy) + 'px'; map.appendChild(e); }
  }
  async function tick() {
    try {
      const r = await fetch('/api/public/trip/' + encodeURIComponent(token)), d = await r.json();
      if (!r.ok || d.status !== 'active') {
        $('live').textContent = 'Terminé'; $('live').style.animation = 'none';
        $('t').textContent = d.status === 'arrived' ? (d.name + ' est bien arrivé·e ✓') : d.status === 'expired' ? 'Ce lien a expiré' : 'Ce trajet est terminé';
        $('eta').textContent = d.status === 'arrived' ? '🏁' : ''; $('sub').textContent = d.status === 'arrived' ? 'Le partage de position s\\'est arrêté.' : '';
        $('bar').style.width = d.status === 'arrived' ? '100%' : '0';
        return;
      }
      $('t').textContent = d.name + (d.dest.name === 'Maison' ? ' rentre à la maison 🏠' : ' va à ' + d.dest.name);
      const min = d.etaAt ? Math.max(0, Math.round((new Date(d.etaAt) - Date.now()) / 60000)) : null;
      $('eta').textContent = min == null ? '' : min < 1 ? 'Presque arrivé·e' : 'Arrivée dans ' + min + ' min';
      const km = d.distM != null ? (d.distM < 1000 ? d.distM + ' m' : (d.distM / 1000).toFixed(1).replace('.', ',') + ' km') : '';
      const ago = d.at ? Math.round((Date.now() - new Date(d.at)) / 1000) : null;
      $('sub').textContent = [km && km + ' restants', ago != null && (ago < 60 ? 'position à l\\'instant' : 'position il y a ' + Math.round(ago / 60) + ' min')].filter(Boolean).join(' · ');
      if (!first) first = d.distM || 1;
      $('bar').style.width = Math.max(5, Math.min(97, 100 - (d.distM || 0) / first * 100)) + '%';
      $('maps').hidden = false; $('maps').href = 'https://maps.apple.com/?ll=' + d.lat + ',' + d.lng + '&q=' + encodeURIComponent(d.name);
      draw(d);
    } catch (e) { $('sub').textContent = 'Connexion perdue, nouvelle tentative…'; }
    setTimeout(tick, 10000);
  }
  tick();
})();`;
