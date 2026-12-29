// « Viens me rejoindre »: someone without Balisou sees where I am, for 30 minutes, in a browser. Same look as the trip page.
import { trackPage } from './track.js';

export const joinPage = () => trackPage()
  .replace('Balisou · Trajet en direct', 'Balisou · Viens me rejoindre')
  .replace('<script src="/suivi.js">', '<script src="/viens.js">')
  .replace('Ouvrir dans Plans', 'M\'y rendre avec Plans')
  .replace('Lien partagé depuis Balisou, valable 2 heures. La position s\'arrête à l\'arrivée.', 'Lien partagé depuis Balisou, valable 30 minutes. La position n\'est plus montrée ensuite.')
  .replace('</p>', '</p><p class="muted" style="text-align:center;padding:0 20px 30px"><a href="/" style="color:#ff8ab8">Découvrir Balisou</a></p>');

export const joinScript = () => `(() => {
  const token = location.pathname.split('/').pop();
  const $ = id => document.getElementById(id), map = $('map');
  const Z = 16, T = 256;
  const px = (lat, lng) => { const n = 2 ** Z, x = (lng + 180) / 360 * n * T, r = lat * Math.PI / 180, y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n * T; return [x, y]; };
  function draw(d) {
    const W = map.clientWidth, H = map.clientHeight, [cx, cy] = px(d.lat, d.lng), ox = cx - W / 2, oy = cy - H / 2;
    map.querySelectorAll('img,.pin').forEach(e => e.remove());
    for (let tx = Math.floor(ox / T); tx <= Math.floor((ox + W) / T); tx++) for (let ty = Math.floor(oy / T); ty <= Math.floor((oy + H) / T); ty++) {
      const i = new Image(); i.alt = ''; i.src = 'https://tile.openstreetmap.org/' + Z + '/' + tx + '/' + ty + '.png';
      i.style.left = (tx * T - ox) + 'px'; i.style.top = (ty * T - oy) + 'px'; map.prepend(i);
    }
    const p = document.createElement('span'); p.className = 'pin'; p.style.left = W / 2 + 'px'; p.style.top = H / 2 + 'px'; map.appendChild(p);
  }
  async function tick() {
    try {
      const r = await fetch('/api/public/join/' + encodeURIComponent(token)), d = await r.json();
      if (!r.ok || d.status !== 'active') {
        $('live').textContent = 'Terminé'; $('live').style.animation = 'none';
        $('t').textContent = d.status === 'paused' ? (d.name + ' a mis sa position en pause') : 'Ce lien a expiré';
        $('eta').textContent = ''; $('sub').textContent = 'La position n\\'est plus partagée.'; $('bar').style.width = '0'; $('maps').hidden = true;
        return;
      }
      $('t').textContent = d.name + ' t\\'attend ici';
      const left = Math.max(0, Math.round((new Date(d.until) - Date.now()) / 60000));
      $('eta').textContent = left < 1 ? 'Moins d\\'une minute' : 'Encore ' + left + ' min';
      const ago = d.at ? Math.round((Date.now() - new Date(d.at)) / 1000) : null;
      $('sub').textContent = ago == null ? '' : ago < 60 ? 'Position à l\\'instant' : 'Position il y a ' + Math.round(ago / 60) + ' min';
      $('bar').style.width = Math.max(4, Math.min(100, left / 30 * 100)) + '%';
      $('maps').hidden = false; $('maps').href = 'https://maps.apple.com/?daddr=' + d.lat + ',' + d.lng + '&q=' + encodeURIComponent(d.name);
      draw(d);
    } catch (e) { $('sub').textContent = 'Connexion perdue, nouvelle tentative…'; }
    setTimeout(tick, 10000);
  }
  tick();
})();`;
