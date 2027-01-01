import { on as shows } from '../../shared/features.js';
import { useEffect, useState } from 'react';
import { feteOf, feteOn, EVENTS } from './theme.js';
import { weatherKind } from '../../shared/ideas.js';

const pick = () => { const f = feteOn() ? (localStorage.getItem('loove_fete_force') || feteOf(new Date())) : null; return f && EVENTS[f] ? f : null; };
const drops = (n, mk) => Array.from({ length: n }, (_, i) => mk(i, { '--x': `${(i * 37) % 100}%`, '--d': `${6 + (i * 13) % 9}s`, '--w': `-${(i * 7) % 9}s`, '--s': `${0.55 + ((i * 11) % 10) / 12}` }));

/** The big day of the moment over the app: snow, gold, hearts, eggs, lanterns, ribbons…; on 31 December, the countdown. */
export default function FeteLayer() {
  const [now, setNow] = useState(() => new Date());
  const [f, setF] = useState(pick);
  const eve = f === 'nouvelan' && now.getMonth() === 11 && now.getDate() === 31;
  useEffect(() => { const t = setInterval(() => { setNow(new Date()); setF(pick()); }, eve ? 1000 : 60_000); return () => clearInterval(t); }, [eve]);
  useEffect(() => { const r = () => { setNow(new Date()); setF(pick()); }; window.addEventListener('dm-fete', r); return () => window.removeEventListener('dm-fete', r); }, []);
  if (!f) return null;
  const e = EVENTS[f];
  const left = eve ? new Date(now.getFullYear() + 1, 0, 1) - now : 0;
  const hh = Math.floor(left / 3600_000), mm = Math.floor(left / 60_000) % 60, ss = Math.floor(left / 1000) % 60;
  const ny = f === 'nouvelan' && now.getMonth() === 0 && now.getDate() === 1 && now.getHours() < 2;
  const n = e.fx === 'snow' ? 24 : e.calm ? 7 : e.fx === 'emoji' ? 12 : 16;
  return (
    <>
      <div className={`fete-fx ${e.fx} ${f}`} aria-hidden="true" data-testid="fete-fx">
        {drops(n, (i, st) => <i key={i} style={st}>{e.fx === 'emoji' ? e.emoji[i % e.emoji.length] : null}</i>)}
      </div>
      {eve && <div className="fete-count" role="timer" aria-label={`${now.getFullYear() + 1} dans ${hh} heures ${mm} minutes`}>🥂 {now.getFullYear() + 1} dans <b>{hh > 0 ? `${hh} h ${String(mm).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`}</b></div>}
      {ny && <div className="fete-count new">🎆 Bonne année {now.getFullYear()} !</div>}
    </>
  );
}

export const wxOn = () => { if (!shows('meteo')) return false; try { return localStorage.getItem('loove_wx') !== 'off'; } catch { return true; } };
export function setWxOn(on) { try { localStorage.setItem('loove_wx', on ? 'on' : 'off'); } catch { /* private mode */ } window.dispatchEvent(new Event('dm-wx')); }

/** Over the map: the colour of the day (pink in October…) and the real weather where you are (rain, snow, storm). */
export function MapSky({ weather }) {
  const [, bump] = useState(0);
  useEffect(() => { const r = () => bump(x => x + 1); window.addEventListener('dm-wx', r); window.addEventListener('dm-fete', r); return () => { window.removeEventListener('dm-wx', r); window.removeEventListener('dm-fete', r); }; }, []);
  const forced = localStorage.getItem('loove_wx_force'); // tests / preview
  const k = wxOn() ? forced || weatherKind(weather?.code) : null;
  const wet = k === 'rain' || k === 'storm', snow = k === 'snow';
  return (
    <>
      <div className="map-tint" aria-hidden="true" />
      {(wet || snow) && (
        <div className={`map-wx ${snow ? 'snow' : 'rain'}${k === 'storm' ? ' storm' : ''}`} aria-hidden="true" data-testid="map-wx">
          {drops(snow ? 34 : 46, (i, st) => <i key={i} style={{ ...st, '--d': snow ? `${5 + (i * 13) % 7}s` : `${0.55 + ((i * 7) % 5) / 10}s` }} />)}
        </div>
      )}
      {(wet || snow) && <span className="map-wx-tag" role="status">{snow ? '❄️ Il neige ici' : k === 'storm' ? '⛈️ Orage ici' : '🌧️ Il pleut ici'}{weather?.temp != null ? ` · ${Math.round(weather.temp)}°` : ''}</span>}
    </>
  );
}
