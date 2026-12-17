import { useEffect, useState } from 'react';
import { ACCENTS, setTheme, themeChoice } from './theme.js';
import { api, store, isIOS, isStandalone, pushStatus, enablePush, disablePush } from './lib.js';
import { Avatar } from './ui.jsx';

export default function Settings({ me, partner, code, busy, onRename, onAvatar, onLogout, onShare, styleChoice, onStyle, toast, onPay, onMe, showPlaces = true, onPlaces, blocked = [], onUnblock, accent, onAccent, extra = null }) {
  const [name, setName] = useState(me.name);
  const [rev, setRev] = useState(me.pay?.revolut || '');
  const [pp, setPp] = useState(me.pay?.paypal || '');
  const payChanged = rev.trim() !== (me.pay?.revolut || '') || pp.trim() !== (me.pay?.paypal || '');
  const [push, setPush] = useState('…');
  const [pBusy, setPBusy] = useState(false);
  const [sound, setSound] = useState(store.get('dm_sound') !== 'off');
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
    const text = `Rejoins-moi sur Loove : ${invite}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Loove', text, url: invite });
      else { await navigator.clipboard.writeText(text); toast('Lien copié', ''); }
    } catch { /* cancelled */ }
  }
  const pushText = {
    on: 'Activées sur ce téléphone', off: 'Désactivées', denied: 'Bloquées dans les réglages du téléphone',
    install: "Installe d'abord l'app sur l'écran d'accueil", unsupported: 'Non disponibles sur ce navigateur', '…': '…',
  }[push] || push;

  return (
    <>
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

      <h4>Recevoir l'argent de la cagnotte</h4>
      <form onSubmit={e => { e.preventDefault(); onPay({ payRevolut: rev.trim(), payPaypal: pp.trim() }); }}>
        <p className="muted small">{partner.name} pourra t'envoyer l'argent en un clic. Mets ton identifiant (revolut.me/<b>toi</b>, paypal.me/<b>toi</b>).</p>
        <label className="f" htmlFor="prev">Revolut</label>
        <input className="in" id="prev" maxLength={60} autoCapitalize="off" autoCorrect="off" placeholder="ton identifiant Revolut" value={rev} onChange={e => setRev(e.target.value)} />
        <label className="f" htmlFor="ppp">PayPal</label>
        <input className="in" id="ppp" maxLength={60} autoCapitalize="off" autoCorrect="off" placeholder="ton identifiant PayPal.me" value={pp} onChange={e => setPp(e.target.value)} />
        <div className="row"><button className="btn" type="submit" disabled={busy || !payChanged}>Enregistrer mes comptes</button></div>
      </form>

      <h4>Carte et position</h4>
      <div className="setting">
        <span><b>Partager ma position avec {partner.name}</b><small>{me.shareLocation ? `${partner.name} te voit en direct quand ton app est ouverte` : 'Ta position reste sur ton téléphone'}</small></span>
        <button className={`btn sm${me.shareLocation ? ' ghost' : ''}`} disabled={busy} onClick={() => onShare(!me.shareLocation)}>{me.shareLocation ? 'Arrêter' : 'Partager'}</button>
      </div>
      <div className="setting">
        <span><b>Prévenir {partner.name} quand je m'installe quelque part</b><small>{!me.shareLocation ? 'Demande le partage de ta position' : me.placeAlerts ? `Après 5 min dans un bar, un resto, un café, une boutique ou un ciné, ${partner.name} reçoit une notif` : 'Désactivé : personne n\'est prévenu'}</small></span>
        <button className={`btn sm${me.placeAlerts ? ' ghost' : ''}`} disabled={busy} data-testid="place-alerts" onClick={() => onMe?.({ placeAlerts: !me.placeAlerts })}>{me.placeAlerts ? 'Désactiver' : 'Activer'}</button>
      </div>
      <fieldset className="fs">
        <legend className="f">Le ton des alertes que tu reçois</legend>
        <div className="opts">
          {[['f', 'Version fille 💅'], ['m', 'Version mec 😎'], ['', 'Neutre']].map(([v, l]) => (
            <label key={v || 'n'}><input type="radio" name="tone" checked={(me.gender || '') === v} disabled={busy} onChange={() => onMe?.({ gender: v || null })} /><span>{l}</span></label>
          ))}
        </div>
      </fieldset>
      <div className="setting">
        <span><b>Position de {partner.name}</b><small>{partner.sharing ? (partner.location ? 'Visible sur ta carte' : 'Partagée, en attente de son téléphone') : `${partner.name} ne la partage pas`}</small></span>
      </div>
      <div className="setting">
        <span><b>Bonnes adresses sur la carte</b><small>Bars, cafés, restos, boutiques autour de toi. Touche une icône pour y créer une mission.</small></span>
        <button className={`btn sm${showPlaces ? ' ghost' : ''}`} onClick={() => onPlaces?.(!showPlaces)}>{showPlaces ? 'Masquer' : 'Afficher'}</button>
      </div>
      <fieldset className="fs">
        <legend className="f">Style de carte</legend>
        <div className="opts">
          {[['auto', 'Auto (jour / nuit)'], ['day', 'Jour'], ['night', 'Nuit']].map(([k, l]) => (
            <label key={k}><input type="radio" name="mapstyle" checked={styleChoice === k} onChange={() => onStyle(k)} /><span>{l}</span></label>
          ))}
        </div>
      </fieldset>

      <h4>Notifications</h4>
      <div className="setting">
        <span><b>Sur l'écran verrouillé</b><small>{pushText}</small></span>
        {(push === 'on' || push === 'off') && <button className={`btn sm${push === 'on' ? ' ghost' : ''}`} disabled={pBusy} onClick={togglePush}>{push === 'on' ? 'Désactiver' : 'Activer'}</button>}
      </div>
      <div className="setting">
        <span><b>Son de mission réussie</b><small>{sound ? 'Activé' : 'Coupé'}</small></span>
        <button className="btn ghost sm" onClick={() => { const v = !sound; setSound(v); store.set('dm_sound', v ? null : 'off'); }}>{sound ? 'Couper' : 'Activer'}</button>
      </div>

      <h4>Votre duo</h4>
      <p className="muted">Connecté·e avec <b>{partner.name}</b> · code <b className="mono">{code}</b></p>
      <p className="muted">Compte : {me.email}</p>
      <div className="row tight"><button className="btn ghost" onClick={share}>Partager le lien de l'app</button></div>

      {isIOS && !isStandalone() && (
        <div className="hint">
          <b>Installe l'app sur ton iPhone</b>
          <p>Dans Safari, touche Partager puis « Sur l'écran d'accueil ». Loove s'ouvrira en plein écran et pourra t'envoyer des notifications.</p>
        </div>
      )}
      {extra}
      <Appearance accent={accent} onAccent={onAccent} />
      <div className="row"><button className="btn ghost" onClick={onLogout}>Se déconnecter</button></div>
      <Danger blocked={blocked} onUnblock={onUnblock} onDeleted={onLogout} toast={toast} />
    </>
  );
}

/* dark / light / auto for me, and the colour of the couple (both of us see it) */
export function Appearance({ accent, onAccent }) {
  const [t, setT] = useState(themeChoice());
  return (
    <section className="appearance" aria-label="Apparence">
      <h3 className="f">Apparence</h3>
      <div className="seg" role="group" aria-label="Thème">
        {[['dark', '🌙 Sombre'], ['light', '☀️ Clair'], ['auto', '🌗 Auto']].map(([k, l]) => (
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
