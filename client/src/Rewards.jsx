import { on as shows } from '../../shared/features.js';
/* « Personnaliser »: my avatar, my trail on the map, my ringtone, my map theme (all bought in the shop,
   some free). And the « Notre duo » card with the two avatars. */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from './lib.js';
import { Sheet } from './ui.jsx';
import { Avatar3D, DuoStage } from './Avatar3D.jsx';
import { AV_SKIN, AV_HAIR, AV_HAIR_COLOR, AV_TOP, AV_TOP_COLOR, AV_ACC, AV_DEFAULT, TRAILS, RINGTONES, MAP_THEMES } from '../../shared/rewards.js';
import { playMelody, myRing, setMyRing } from './ringtones.js';
import { ThemesSheet } from './Themes.jsx';

const toast = (t, b = '', k = '') => window.dispatchEvent(new CustomEvent('dm-toast', { detail: { t, b, k } }));
const reload = () => window.dispatchEvent(new Event('dm-reload'));
const openShop = () => window.dispatchEvent(new Event('dm-shop-open'));
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } } };

/* ---------- the avatar editor ---------- */
const PARTS = [
  ['hair', 'Coiffure', AV_HAIR], ['hairColor', 'Couleur des cheveux', AV_HAIR_COLOR], ['top', 'Tenue', AV_TOP],
  ['topColor', 'Couleur de la tenue', AV_TOP_COLOR], ['acc', 'Accessoire', AV_ACC], ['skin', 'Teint', AV_SKIN],
];
function AvatarEditor({ me, onClose }) {
  const owned = new Set(me.owned || []);
  const [look, setLook] = useState({ ...AV_DEFAULT, ...(me.look || {}) });
  const [tab, setTab] = useState('hair');
  const [busy, setBusy] = useState(false);
  const part = PARTS.find(p => p[0] === tab);
  async function save() {
    setBusy(true);
    try { await api('PUT', '/avatar', { look }); toast('✨ Avatar enregistré', 'Tes proches le voient dans « Nous »'); reload(); onClose(); }
    catch (e) { toast(e.message, '', 'bad'); } finally { setBusy(false); }
  }
  return createPortal(
    <Sheet open title="Mon avatar" onClose={onClose}>
      <div className="av-edit" data-testid="avatar-editor">
        <div className="av-preview"><div className="ds-floor" aria-hidden="true" /><Avatar3D look={look} size={150} wave label="Aperçu de ton avatar" /></div>
        <div className="av-tabs" role="tablist" aria-label="Partie de l'avatar">
          {PARTS.map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}
        </div>
        <div className={`av-opts ${typeof part[2][0] === 'string' ? 'colors' : ''}`} role="radiogroup" aria-label={part[1]} data-testid="avatar-opts">
          {part[2].map((o, i) => {
            const isColor = typeof o === 'string', val = isColor ? i : o.id, on = look[tab] === val;
            const locked = !isColor && o.price && !owned.has(`outfit-${o.id}`);
            return (
              <button key={isColor ? o : o.id} type="button" role="radio" aria-checked={on} className={`av-opt${on ? ' on' : ''}${locked ? ' locked' : ''}`}
                onClick={() => (locked ? (toast(`🔒 ${o.t}`, `${o.price} pièces dans la boutique`), openShop()) : setLook(l => ({ ...l, [tab]: val })))}
                aria-label={isColor ? `${part[1]} ${i + 1}` : locked ? `${o.t}, ${o.price} pièces dans la boutique` : o.t} style={isColor ? { '--c': o } : undefined}>
                {isColor ? <i aria-hidden="true" /> : <><span className="av-mini" aria-hidden="true"><Avatar3D look={{ ...look, [tab]: o.id }} size={46} still /></span><small>{o.t}</small>{locked && <b className="av-price"><span className="coin sm" aria-hidden="true" />{o.price}</b>}</>}
              </button>
            );
          })}
        </div>
        <button className="btn" disabled={busy} onClick={save} data-testid="avatar-save">Enregistrer</button>
      </div>
    </Sheet>, document.body);
}

/** « Notre duo »: the two avatars on their stage, in « Nous ». */
export function AvatarCard(props) { return shows('personnage') ? <AvatarCardOn {...props} /> : null; }
function AvatarCardOn({ me, partner }) {
  const [edit, setEdit] = useState(false);
  return (
    <section className="nowcard avatar-card" aria-label="Vos avatars">
      <div className="ac-h"><h3>{partner ? 'Notre duo' : 'Mon avatar'}</h3>{!me.look && <small>Crée ton personnage</small>}</div>
      <DuoStage me={me} partner={partner} onEdit={() => setEdit(true)} />
      {edit && <AvatarEditor me={me} onClose={() => setEdit(false)} />}
    </section>
  );
}

/* ---------- trails, ringtones, map themes ---------- */
function Choices({ title, hint, items, current, owned, prefix, onPick, render, testid }) {
  return (
    <section className="pz-sec" data-testid={testid}>
      <h4>{title}</h4>{hint && <p className="muted small">{hint}</p>}
      <div className="pz-row" role="radiogroup" aria-label={title}>
        {items.map(x => {
          const locked = x.price && !owned.has(`${prefix}-${x.id}`);
          const on = current === x.id;
          return (
            <button key={x.id || 'none'} type="button" role="radio" aria-checked={on} className={`pz-it${on ? ' on' : ''}${locked ? ' locked' : ''}`}
              onClick={() => (locked ? openShop() : onPick(x.id))} aria-label={locked ? `${x.t}, ${x.price} pièces dans la boutique` : x.t}>
              {render(x)}<b>{x.t}</b>{locked ? <small><span className="coin sm" aria-hidden="true" />{x.price}</small> : on ? <small>Choisi</small> : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
export const TrailSwatch = ({ t }) => <span className={`pz-sw trail${t.dots ? ` dots-${t.dots}` : ''}`} style={{ '--g': `linear-gradient(90deg, transparent, ${(t.c || ['#888']).join(', ')})` }} aria-hidden="true" />;
export const ThemeSwatch = ({ id }) => <span className={`pz-sw map mt-${id || 'classic'}`} aria-hidden="true"><i /><i /><i /></span>;

export function MapThemes({ owned, onPicked }) {
  const [cur, setCur] = useState(() => store.get('dm_maptheme') || '');
  const pick = id => { store.set('dm_maptheme', id || null); setCur(id); window.dispatchEvent(new CustomEvent('dm-maptheme', { detail: id })); onPicked?.(id); };
  return <Choices title="Thème de la carte" hint="Rien que pour toi : la ville prend une autre ambiance." items={[{ id: '', t: 'Classique' }, ...MAP_THEMES]} current={cur} owned={owned} prefix="maptheme" onPick={pick} testid="pz-maptheme" render={x => <ThemeSwatch id={x.id} />} />;
}

/** The map themes, from the map's layers menu. */
export function MapThemesSheet({ owned, onClose }) {
  return createPortal(
    <Sheet open title="Thème de la carte" onClose={onClose}>
      <div className="pz" data-testid="map-themes-sheet"><MapThemes owned={owned} onPicked={() => setTimeout(onClose, 250)} /></div>
    </Sheet>, document.body);
}

function PersonalizeSheet({ me, onClose, hasCouple, startThemes = false }) {
  const owned = new Set(me.owned || []);
  const [trail, setTrail] = useState(me.trail || '');
  const [ring, setRing] = useState(() => myRing(me.owned || []));
  const [chimeOn, setChimeOn] = useState(() => store.get('loove_chime') !== 'off');
  const [edit, setEdit] = useState(false);
  const [themes, setThemes] = useState(startThemes);
  async function pickTrail(id) {
    try { await api('PUT', '/trail', { id: id || null }); setTrail(id); toast(id ? '✨ Traînée activée' : 'Traînée retirée', id ? 'Tes proches la voient derrière toi sur la carte' : ''); reload(); }
    catch (e) { toast(e.message, '', 'bad'); }
  }
  return createPortal(
    <Sheet open title="Personnaliser" onClose={onClose}>
      <div className="pz" data-testid="personalize">
        {shows('personnage') && <section className="pz-sec pz-av">
          <span className="pz-avbox" aria-hidden="true"><Avatar3D look={me.look} size={64} still /></span>
          <span className="pz-avtx"><b>Mon avatar</b><small>Coiffure, tenue, accessoires : il apparaît dans « Nous »</small></span>
          <button type="button" className="btn sm" onClick={() => setEdit(true)} data-testid="pz-avatar">Modifier</button>
        </section>}
        <section className="pz-sec pz-av">
          <span className="pz-avbox app" aria-hidden="true"><i /><i /><i /></span>
          <span className="pz-avtx"><b>Couleurs, cadres et fonds</b><small>L'accent de l'appli, le cadre de ton portrait, le fond de la carte « Nous »</small></span>
          <button type="button" className="btn ghost sm" onClick={() => setThemes(true)} data-testid="themes-row">Ouvrir</button>
        </section>
        {shows('trainee') && <Choices title="Traînée sur la carte" hint="Une trace lumineuse derrière toi quand tu te déplaces, qui s'efface au fil de tes pas. Tes proches la voient." items={[{ id: '', t: 'Aucune' }, ...TRAILS]} current={trail} owned={owned} prefix="trail" onPick={pickTrail} testid="pz-trail" render={x => <TrailSwatch t={x} />} />}
        <Choices title="Sonnerie" hint="Pour les appels de tes proches et les messages de ton duo." items={RINGTONES} current={ring} owned={owned} prefix="ring" testid="pz-ring"
          onPick={id => { setMyRing(id); setRing(id); playMelody(id); }} render={() => <span className="pz-sw ring" aria-hidden="true">♪</span>} />
        <label className="pz-toggle"><input type="checkbox" checked={chimeOn} onChange={e => { setChimeOn(e.target.checked); store.set('loove_chime', e.target.checked ? null : 'off'); }} /><span>Petit son quand ton duo t'écrit (appli ouverte)</span></label>
        <MapThemes owned={owned} onPicked={id => toast(id ? '🗺️ Nouveau thème de carte' : 'Carte classique', '')} />
        <p className="muted small pz-more">{shows('effets') ? 'Les cadres de story se choisissent en publiant une story, les emotes animées dans « Effets » d\'une discussion.' : 'Les cadres de story se choisissent en publiant une story.'}</p>
        <button type="button" className="btn ghost" onClick={openShop}>Voir la boutique</button>
      </div>
      {edit && <AvatarEditor me={me} onClose={() => setEdit(false)} />}
      {themes && <ThemesSheet hasCouple={hasCouple} onClose={() => setThemes(false)} />}
    </Sheet>, document.body);
}

/** The « Personnaliser » tile, in « Nous » (it also holds the app's colours, frames and walls). */
export function PersonalizeRow({ me, hasCouple = false }) {
  const [open, setOpen] = useState(null); // null | 'main' | 'themes'
  useEffect(() => { const o = () => setOpen('themes'); window.addEventListener('dm-themes-open', o); return () => window.removeEventListener('dm-themes-open', o); }, []);
  return <>
    <button type="button" className="souv-row" onClick={() => setOpen('main')} data-testid="personalize-row"><span aria-hidden="true">🎨</span><b>Personnaliser</b><small>{shows('personnage') ? 'Avatar, couleurs, traînée, sonnerie, carte' : 'Couleurs, cadres, sonnerie, carte'}</small><i aria-hidden="true">›</i></button>
    {open && <PersonalizeSheet me={me} hasCouple={hasCouple} startThemes={open === 'themes'} onClose={() => setOpen(null)} />}
  </>;
}
