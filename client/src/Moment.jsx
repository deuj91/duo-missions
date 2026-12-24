import { useEffect, useRef, useState } from 'react';
import { api, compressImage, loadImage } from './lib.js';

const WINDOW = 120; // seconds « à l'heure »

function Img({ id, alt, className }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let live = true; if (id) loadImage(id).then(u => live && setUrl(u)).catch(() => {}); return () => { live = false; }; }, [id]);
  return url ? <img className={className} src={url} alt={alt} /> : <span className={`${className} ph`} aria-label={alt} />;
}

/** « Montre-moi » in Nous: on/off for this duo, today's moment (the countdown, then the two photos), the last days. */
export default function MomentCard({ me, duo, toast }) {
  const [d, setD] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [back, setBack] = useState(null);
  const backIn = useRef(null), frontIn = useRef(null);
  const load = () => api('GET', `/moments?with=${encodeURIComponent(duo.id)}`).then(setD).catch(() => setD(false));
  useEffect(() => { load(); }, [duo.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const r = () => load();
    window.addEventListener('dm-moment', r);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => { window.removeEventListener('dm-moment', r); clearInterval(t); };
  }, [duo.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return null;
  const today = d.moments[0] && Date.now() - new Date(d.moments[0].at).getTime() < 20 * 3600_000 ? d.moments[0] : null;
  const left = today ? WINDOW - Math.floor((now - new Date(today.at).getTime()) / 1000) : 0;

  async function toggle() {
    try { await api('PUT', '/moments', { with: duo.id, on: !d.on }); load(); toast?.(d.on ? '« Montre-moi » arrêté' : '« Montre-moi » lancé 📸', d.on ? '' : 'Vous serez prévenus en même temps, à une heure surprise'); }
    catch (e) { toast?.(e.message, '', 'bad'); }
  }
  async function pickBack(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setBack(await compressImage(f, 1280));
    setTimeout(() => frontIn.current?.click(), 250); // then the selfie
  }
  async function pickFront(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    await post(back, f ? await compressImage(f, 900) : null);
  }
  async function post(b, f) {
    if (!b) return;
    setBusy(true);
    try { const r = await api('POST', `/moments/${today.id}/shot`, { back: b, ...(f ? { front: f } : {}) }); toast?.(r.onTime ? 'Moment montré ⚡ à l\'heure !' : 'Moment montré', ''); setBack(null); load(); }
    catch (e) { toast?.(e.message, '', 'bad'); }
    setBusy(false);
  }

  return (
    <section className="moment glass" data-testid="moment" aria-label="Montre-moi">
      <div className="mo-top">
        <div><b>📸 Montre-moi</b><small>{d.on ? 'Une fois par jour, à une heure surprise' : `Un moment par jour avec ${duo.name}, en même temps`}</small></div>
        <button className={`btn sm${d.on ? ' ghost' : ''}`} onClick={toggle} aria-pressed={d.on}>{d.on ? 'Arrêter' : 'Lancer'}</button>
      </div>
      {today && (
        <div className="mo-today">
          {!today.mine ? (<>
            <p className={`mo-timer${left > 0 ? ' live' : ''}`}>{left > 0 ? <>⚡ C'est maintenant · <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b></> : 'Le moment d\'aujourd\'hui : il est encore temps (en retard)'}</p>
            <input ref={backIn} type="file" accept="image/*" capture="environment" hidden onChange={pickBack} aria-label="Photo de ce que je vois" />
            <input ref={frontIn} type="file" accept="image/*" capture="user" hidden onChange={pickFront} aria-label="Mon selfie" />
            {back
              ? <div className="row"><button className="btn" disabled={busy} onClick={() => frontIn.current?.click()}>Ajouter mon selfie</button><button className="btn ghost" disabled={busy} onClick={() => post(back, null)}>Envoyer sans</button></div>
              : <button className="btn wide" disabled={busy} onClick={() => backIn.current?.click()} data-testid="moment-shoot">Montrer mon moment</button>}
            {today.theirs?.hidden && <p className="muted small">{duo.name} a déjà montré le sien{today.theirs.onTime ? ' ⚡' : ''} : montre le tien pour le voir !</p>}
          </>) : (
            <div className="mo-pair">
              {[[me, today.mine, 'Toi'], [duo, today.theirs, duo.name]].map(([p, s, n]) => (
                <figure key={p.id} className="mo-shot">
                  {s && !s.hidden ? (<><Img id={s.back} alt={`Le moment de ${n}`} className="mo-back" />{s.front && <Img id={s.front} alt={`Selfie de ${n}`} className="mo-front" />}</>)
                    : <span className="mo-back ph wait">⏳</span>}
                  <figcaption>{n}{s?.at && !s.hidden ? ` · ${new Date(s.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}${s.onTime ? ' ⚡' : ''}` : ' · pas encore'}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
      )}
      {d.on && !today && <p className="muted small">Le prochain moment arrive à une heure surprise. Tenez-vous prêts 😏</p>}
    </section>
  );
}
