import { on as shows } from '../../shared/features.js';
import { useEffect, useState } from 'react';
import { LockSetting } from './Lock.jsx';
import { langChoice, setLang, LANGS } from './i18n.js';
import { wxOn, setWxOn } from './Fete.jsx';
import { feteOn, feteOf, setFeteOn, FETES } from './theme.js';
import { radio, radioOn, setRadio } from './radio.js';
import { BirthPick, birthOk } from './BirthPick.jsx';
import { ACCENTS, setTheme, themeChoice } from './theme.js';
import { api, store, isIOS, isStandalone, pushStatus, enablePush, disablePush } from './lib.js';
import { Avatar } from './ui.jsx';
import { StatusSetting, PauseSetting, JoinLinkSetting, TransferSetting } from './Extras.jsx';

export default function Settings({ me, partner, code, busy, onRename, onAvatar, onLogout, onDeleted, onShare, styleChoice, onStyle, toast, onPay, onMe, showPlaces = true, onPlaces, blocked = [], onUnblock, accent, onAccent, extra = null, apps = null, couple = true }) {
  const [name, setName] = useState(me.name);
  const [rev, setRev] = useState(me.pay?.revolut || '');
  const [pp, setPp] = useState(me.pay?.paypal || '');
  const payChanged = rev.trim() !== (me.pay?.revolut || '') || pp.trim() !== (me.pay?.paypal || '');
  const [push, setPush] = useState('…');
  const [pBusy, setPBusy] = useState(false);
  useEffect(() => { pushStatus().then(setPush).catch(() => setPush('unsupported')); }, []);
  const invite = `${location.origin}/?code=${code}`;

  async function togglePush() {
    setPBusy(true);
    try {
      if (push === 'on') { await disablePush(); toast('Notifications désactivées', ''); } else { await enablePush(); toast('Notifications activées', `Tu seras prévenu·e même téléphone verrouillé`); }
      setPush(await pushStatus());
    } catch (e) { toast(e.message, '', 'bad'); } finally { setPBusy(false); }
  }
  async function share() {
    const text = `Rejoins-moi sur Balisou : ${invite}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Balisou', text, url: invite });
      else { await navigator.clipboard.writeText(text); toast('Lien copié', ''); }
    } catch { /* cancelled */ }
  }
  const pushText = {
    on: 'Activées sur ce téléphone', off: 'Désactivées', denied: 'Bloquées dans les réglages du téléphone',
    install: "Installe d'abord l'app sur l'écran d'accueil", unsupported: 'Non disponibles sur ce navigateur', '…': '…',
  }[push] || push;

  const [birth, setBirth] = useState(me.birthDate || '');
  return (
    <>
      <section className="setgroup" aria-label="Profil">
        <h3 className="sg-t">Profil</h3>
        <div className="me-row">
          <Avatar user={me} size={64} />
          <label className="btn ghost sm filebtn">
            {me.avatarId ? 'Changer ma photo' : 'Ajouter ma photo'}
            <input type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onAvatar(f); }} />
          </label>
        </div>
        <form onSubmit={e => { e.preventDefault(); if (name.trim()) onRename(name.trim()); }}>
          <label className="f" htmlFor="pn">Ton prénom</label>
          <div className="inline">
            <input className="in" id="pn" maxLength={24} value={name} onChange={e => setName(e.target.value)} />
            <button className="btn" type="submit" disabled={busy || !name.trim() || name.trim() === me.name}>Enregistrer</button>
          </div>
        </form>
        <StatusSetting />
        <form onSubmit={e => { e.preventDefault(); if (birthOk(birth)) onMe?.({ birthDate: birth }, ['Anniversaire enregistré 🎂', 'Tes proches seront prévenus avant ton anniversaire']); }}>
          <label className="f" htmlFor="pbirth">Mon anniversaire</label>
          <div className="inline">
            <BirthPick id="pbirth" value={birth} onChange={setBirth} />
            <button className="btn" type="submit" disabled={busy || !birthOk(birth) || birth === me.birthDate}>Enregistrer ma date</button>
          </div>
        </form>
      </section>

      <section className="setgroup" aria-label="Partage et sécurité">
        <h3 className="sg-t">Partage et sécurité</h3>
        <div className="setting">
          <span><b>Partager ma position en direct</b><small>{me.shareLocation ? 'Seulement avec les personnes que tu choisis' : 'Ta position reste sur ton téléphone'}</small></span>
          <button className={`btn sm${me.shareLocation ? ' ghost' : ''}`} disabled={busy} onClick={() => onShare(!me.shareLocation)}>{me.shareLocation ? 'Arrêter' : 'Partager'}</button>
        </div>
        <div className="setting">
          <span><b>Qui voit ma position</b><small>{(me.locationWith || []).length === 0 ? 'Personne pour l\'instant' : (me.locationWith || []).length === 1 ? '1 personne' : `${me.locationWith.length} personnes`}</small></span>
          <button className="btn sm ghost" data-testid="loc-who-open" onClick={() => window.dispatchEvent(new Event('dm-loc-who'))}>Choisir</button>
        </div>
        <div className="setting">
          <span><b>Prévenir {couple ? partner.name : 'mes proches'} quand je m'installe quelque part</b><small>{!me.shareLocation ? 'Demande le partage de ta position' : me.placeAlerts ? 'Après 5 min dans un bar, un resto, un café ou une boutique' : 'Désactivé : personne n\'est prévenu'}</small></span>
          <button className={`btn sm${me.placeAlerts ? ' ghost' : ''}`} disabled={busy} data-testid="place-alerts" onClick={() => onMe?.({ placeAlerts: !me.placeAlerts })}>{me.placeAlerts ? 'Désactiver' : 'Activer'}</button>
        </div>
        <PauseSetting couple={couple} />
        <JoinLinkSetting me={me} />
        {extra}
      </section>

      <section className="setgroup" aria-label="Notifications">
        <h3 className="sg-t">Notifications</h3>
        <div className="setting">
          <span><b>Sur l'écran verrouillé</b><small>{pushText}</small></span>
          {(push === 'on' || push === 'off') && <button className={`btn sm${push === 'on' ? ' ghost' : ''}`} disabled={pBusy} onClick={togglePush}>{push === 'on' ? 'Désactiver' : 'Activer'}</button>}
        </div>
        <LockSetting toast={toast} />
        {shows('radio') && <RadioSetting />}
        {shows('fetes') && <FeteSetting />}
        {shows('meteo') && <WxSetting />}
        <LangSetting />
        {isIOS && !isStandalone() && (
          <div className="hint">
            <b>Installe l'app sur ton iPhone</b>
            <p>Dans Safari : Partager, puis « Sur l'écran d'accueil ». Balisou s'ouvre alors en plein écran et peut t'envoyer des notifications.</p>
          </div>
        )}
      </section>

      {apps && (
        <section className="setgroup" aria-label="Applis préférées">
          <h3 className="sg-t">Applis préférées</h3>
          {apps}
        </section>
      )}

      <section className="setgroup" aria-label="Apparence et couleur">
        <Appearance accent={accent} onAccent={onAccent} />
      </section>

      {me.admin && <Health toast={toast} />}

      <section className="setgroup" aria-label="Compte">
        <h3 className="sg-t">Compte</h3>
        {couple ? <p className="muted">En couple avec <b>{partner.name}</b> · code <b className="mono">{code}</b></p>
          : <button className="btn ghost" onClick={() => window.dispatchEvent(new Event('dm-pair'))}>Former mon couple</button>}
        <p className="muted">{me.email}</p>
        <TransferSetting />
        <div className="setting">
          {shows('assistant') ? <span><b>🤖 Aide et assistant</b><small>Une question sur Balisou ? L'assistant te répond tout de suite.</small></span>
            : <span><b>❓ Aide</b><small>Comment marche chaque partie de Balisou.</small></span>}
          <button className="btn sm" onClick={() => window.dispatchEvent(new Event('dm-assistant-open'))} data-testid="assistant-open">{shows('assistant') ? 'Demander' : 'Ouvrir'}</button>
        </div>
        <div className="row tight">
          <button className="btn ghost" onClick={share}>Partager le lien de l'app</button>
          <button className="btn ghost" onClick={onLogout}>Se déconnecter</button>
        </div>
        <Danger blocked={blocked} onUnblock={onUnblock} onDeleted={onDeleted || onLogout} toast={toast} />
        <p className="small"><a className="link" href="/confidentialite" target="_blank" rel="noopener">Confidentialité et aide</a></p>
      </section>
    </>
  );
}

/* festive themes: on by default, at the right dates */
function FeteSetting() {
  const [on, setOn] = useState(feteOn());
  const f = feteOf();
  return (
    <div className="setting">
      <span><b>🎉 Fêtes et grands jours</b><small>Noël, Pâques, Ramadan, Diwali, Octobre rose, 14 juillet… l'app et la carte changent de couleurs toutes seules{f ? ` (en ce moment : ${FETES[f]})` : ''}.</small></span>
      <button className={`btn sm${on ? ' ghost' : ''}`} aria-pressed={on} onClick={() => { setFeteOn(!on); setOn(!on); }}>{on ? 'Couper' : 'Allumer'}</button>
    </div>
  );
}

/* rain and snow on the map, from the real weather where you are */
function WxSetting() {
  const [on, setOn] = useState(wxOn());
  return (
    <div className="setting">
      <span><b>🌧️ Météo sur la carte</b><small>Pluie et neige sur la carte selon la météo là où tu es.</small></span>
      <button className={`btn sm${on ? ' ghost' : ''}`} aria-pressed={on} onClick={() => { setWxOn(!on); setOn(!on); }}>{on ? 'Couper' : 'Allumer'}</button>
    </div>
  );
}

/* the app's language: automatic (the phone's), French or English */
function LangSetting() {
  const cur = langChoice();
  return (
    <div className="setting">
      <span><b>🌍 Langue</b><small>Automatique suit la langue de ton téléphone.</small></span>
      <select className="in sm" value={cur} onChange={e => setLang(e.target.value)} aria-label="Langue" data-noi18n>
        <option value="auto">🌍 Auto</option>
        {Object.entries(LANGS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
      </select>
    </div>
  );
}

/* Radio Balisou: the jingle and the voice-over that tell what happens */
function RadioSetting() {
  const [on, setOn] = useState(radioOn());
  return (
    <div className="setting">
      <span><b>📻 Radio Balisou</b><small>Un jingle et une voix-off façon radio de jeu vidéo annoncent les missions, les « Pense à toi » et les victoires, quand l'app est ouverte.</small></span>
      <button className={`btn sm${on ? ' ghost' : ''}`} aria-pressed={on} onClick={() => { setRadio(!on); setOn(!on); if (!on) setTimeout(() => radio('won', { points: '3 pts' }), 50); }}>{on ? 'Couper' : 'Allumer'}</button>
    </div>
  );
}

/* « Santé de l'app » (admins only): who uses Balisou, and every crash seen, grouped */
function Health({ toast }) {
  const [h, setH] = useState(null);
  const [open, setOpen] = useState(null);
  const load = () => api('GET', '/admin/health').then(setH).catch(e => toast?.(e.message, '', 'bad'));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ago = d => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
  return (
    <section className="setgroup health" aria-label="Santé de l'app" data-testid="health">
      <h3 className="sg-t">Santé de l'app</h3>
      {!h ? <p className="muted">Chargement…</p> : (<>
        <div className="hl-kpis">
          <span><b>{h.users.users}</b><small>inscrits</small></span>
          <span><b>{h.users.day}</b><small>actifs 24 h</small></span>
          <span><b>{h.users.week}</b><small>actifs 7 j</small></span>
          <span><b>{h.missions.week}</b><small>missions 7 j</small></span>
        </div>
        <p className="muted small">{h.errors.length ? `${h.errors.length} bug${h.errors.length > 1 ? 's' : ''} noté${h.errors.length > 1 ? 's' : ''} · tu reçois une notification au 1er, 10e et 100e` : 'Aucun bug noté 🎉 Tu recevras une notification au premier.'}</p>
        <ul className="hl-errs">
          {h.errors.map(e => (
            <li key={e.fp} className={open === e.fp ? 'open' : ''}>
              <button className="hl-row" onClick={() => setOpen(o => (o === e.fp ? null : e.fp))} aria-expanded={open === e.fp}>
                <span className={`hl-kind ${e.kind}`}>{e.kind === 'server' ? 'Serveur' : 'Téléphone'}</span>
                <span className="hl-msg"><b>{e.message}</b><small>{e.place} · {e.count}× · {e.users} pers. · {ago(e.lastAt)}</small></span>
              </button>
              {open === e.fp && (
                <div className="hl-more">
                  <pre>{e.stack || 'Pas de détail'}</pre>
                  <p className="muted small">{e.ua}{e.build ? ` · version ${e.build}` : ''} · vu la 1re fois {ago(e.firstAt)}</p>
                  <button className="btn ghost sm" onClick={() => api('DELETE', `/admin/errors/${e.fp}`).then(load)}>Marquer comme réglé</button>
                </div>
              )}
            </li>
          ))}
        </ul>
        <p className="muted small">Base de données : sauvegarde continue par Render, restaurable à la seconde près sur les 3 derniers jours (tableau de bord Render › base › Recovery).</p>
      </>)}
    </section>
  );
}

/* dark / light / auto for me, and the colour of the couple (both of us see it) */
export function Appearance({ accent, onAccent }) {
  const [t, setT] = useState(themeChoice());
  return (
    <section className="appearance" aria-label="Apparence">
      <h3 className="sg-t">Apparence</h3>
      <div className="seg" role="group" aria-label="Thème">
        {[['dark', 'Sombre'], ['light', 'Clair'], ['auto', 'Auto']].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={t === k} onClick={() => { setTheme(k); setT(k); }}>{l}</button>
        ))}
      </div>
      {onAccent && <>
        <p className="f">Couleur du couple <small className="muted">(vous la voyez tous les deux)</small></p>
        <div className="swatches" role="radiogroup" aria-label="Couleur du couple">
          {ACCENTS.map(([k, l, hex]) => (
            <button key={k} type="button" role="radio" aria-checked={(accent || 'rose') === k} aria-label={l} title={l} style={{ '--sw': hex }} onClick={() => onAccent(k)} />
          ))}
        </div>
      </>}
    </section>
  );
}

/* people I blocked, and deleting my account */
export function Danger({ blocked, onUnblock, onDeleted, toast }) {
  const [del, setDel] = useState(false);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (<>
    {blocked.length > 0 && (
      <section className="setsec">
        <h3 className="f">Personnes bloquées</h3>
        <ul className="blocked">{blocked.map(b => (
          <li key={b.id}><span>{b.name}</span><button className="btn sm ghost" onClick={() => onUnblock(b)}>Débloquer</button></li>
        ))}</ul>
      </section>
    )}
    <section className="setsec danger">
      {!del ? <button className="link bad" onClick={() => setDel(true)}>Supprimer mon compte</button> : (
        <form onSubmit={async e => {
          e.preventDefault(); setErr(''); setBusy(true);
          try { await api('DELETE', '/me', { password: pw }); toast('Compte supprimé', 'À bientôt peut-être 👋'); onDeleted(); } catch (e2) { setErr(e2.message); setBusy(false); }
        }}>
          <p className="state"><b>Supprimer ton compte ?</b> Tes messages, photos, souvenirs, missions et points sont effacés pour de bon. Ton couple et tes amis gardent leur compte.</p>
          <label className="f" htmlFor="delpw">Ton mot de passe pour confirmer</label>
          <input className="in" id="delpw" type="password" autoComplete="current-password" required value={pw} onChange={e => setPw(e.target.value)} />
          {err && <p className="err" role="alert">{err}</p>}
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => { setDel(false); setPw(''); setErr(''); }}>Annuler</button>
            <button className="btn bad" type="submit" disabled={busy || !pw}>Supprimer définitivement</button>
          </div>
        </form>
      )}
    </section>
  </>);
}
