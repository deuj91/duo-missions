import { useMemo, useState } from 'react';
import { Avatar } from './ui.jsx';
import { COLORS, CATEGORIES, IDEAS, catIcon, searchPlaces, duePresets, parseEuros, eur } from './lib.js';
import { useDictation, MicButton } from './ui.jsx';

const toLocalInput = d => {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function CreateMission({ draft, setDraft, partner, people = [], geo, busy, onPickMap, onPlace, onSubmit, ideas = null, onPickStep }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState('');
  const presets = useMemo(() => duePresets(new Date()), []);
  // speak the mission: the first sentence becomes the title (if empty), the rest the message
  const dict = useDictation(t => setDraft(d => {
    const txt = t.charAt(0).toUpperCase() + t.slice(1);
    if (!d.title.trim()) {
      if (txt.length <= 60) return { ...d, title: txt };
      const cut = txt.lastIndexOf(' ', 58);
      return { ...d, title: txt.slice(0, cut > 20 ? cut : 58), description: (d.description ? `${d.description} ` : '') + txt.slice(cut > 20 ? cut + 1 : 58) };
    }
    return { ...d, description: `${d.description ? `${d.description} ` : ''}${txt}`.slice(0, 280) };
  }));
  const set = (k, v) => setDraft(d => ({ ...d, [k]: v }));
  const dueOk = !draft.due || Date.parse(draft.due) > Date.now();
  const qSteps = draft.quest ? draft.steps || [] : [];
  const questOk = !draft.quest || (qSteps.length >= 1 && qSteps.every(s => s.title?.trim().length >= 2 && s.pos));
  const ready = draft.title.trim().length >= 2 && draft.pos && dueOk && questOk;
  const setSteps = fn => setDraft(d => ({ ...d, steps: fn(d.steps || []) }));

  async function search(e) {
    e.preventDefault();
    if (q.trim().length < 3) return;
    setSearching(true); setErr('');
    try {
      const r = await searchPlaces(q.trim(), geo.pos || draft.pos);
      setResults(r);
      if (!r.length) setErr('Aucun résultat, essaie une autre adresse.');
    } catch { setErr('Recherche indisponible pour le moment.'); } finally { setSearching(false); }
  }

  const extras = !!(draft.recur || draft.autoDone || draft.bet || (draft.dueKey && draft.dueKey !== 'none'));
  return (
    <form className="create" onSubmit={e => { e.preventDefault(); if (ready) onSubmit(); }}>
      {people.length > 1 ? (
        <div className="forwho" role="radiogroup" aria-label="Pour qui ?">
          <span className="f">Pour qui ?</span>
          <div className="fw-list">
            {people.map(p => (
              <button key={p.id} type="button" role="radio" aria-checked={partner.id === p.id} className={`fw${partner.id === p.id ? ' on' : ''}`} onClick={() => setDraft(d => ({ ...d, to: p.id }))}>
                <Avatar user={p} size={30} /><span>{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <p className="muted">Pour <b style={{ color: COLORS[partner.slot] || '#b98cff' }}>{partner.name}</b> · <span className="cash">+1 point</span> si elle est réussie</p>

      <section className="cstep" aria-label="Quoi ?">
        <h3 className="cs-t"><i aria-hidden="true">1</i>Quoi ?</h3>
      {ideas?.length ? (
        <div className="smart" aria-label="Idées pour maintenant" data-testid="smart-ideas">
          <p className="smart-h"><span aria-hidden="true">✨</span> Idées pour maintenant</p>
          <div className="smart-list">
            {ideas.map(x => (
              <button type="button" key={x.title} className={`smart-idea${draft.title === x.title ? ' on' : ''}`} onClick={() => setDraft(d => ({ ...d, title: x.title, category: x.category }))}>
                <span className="si-ic" dangerouslySetInnerHTML={{ __html: catIcon(x.category, 18, 'currentColor') }} />
                <span className="si-t"><b>{x.title}</b><small>{x.why}</small></span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="ideas" aria-label="Idées de missions">
          {IDEAS.map(([t, c]) => (
            <button type="button" key={t} className="idea" onClick={() => setDraft(d => ({ ...d, title: t, category: c }))}>
              <span dangerouslySetInnerHTML={{ __html: catIcon(c, 16, 'currentColor') }} />{t}
            </button>
          ))}
        </div>
      )}

      <label className="f" htmlFor="mt">Mission</label>
      <div className="withmic">
        <input className="in" id="mt" maxLength={60} required placeholder="Lui apporter un café" value={draft.title} onChange={e => set('title', e.target.value)} />
        <MicButton dict={dict} label="Dicter la mission" />
      </div>
      {dict?.on && <p className="small listening"><span className="dotpulse" /> Je t'écoute… parle normalement</p>}
      {dict?.err && <p className="err small">{dict.err}</p>}
      <label className="f" htmlFor="md">Message (facultatif)</label>
      <textarea className="in" id="md" maxLength={280} placeholder="Un americano glacé, s'il te plaît. Je suis tellement fatiguée." value={draft.description} onChange={e => set('description', e.target.value)} />

      <fieldset className="fs">
        <legend className="f">Catégorie</legend>
        <div className="opts">
          {Object.entries(CATEGORIES).map(([k, c]) => (
            <label key={k}><input type="radio" name="cat" checked={draft.category === k} onChange={() => set('category', k)} />
              <span><i dangerouslySetInnerHTML={{ __html: catIcon(k, 16, 'currentColor') }} />{c.label}</span></label>
          ))}
        </div>
      </fieldset>

      </section>

      <section className={`cstep${draft.pos ? ' done' : ''}`} aria-label="Où ?">
        <h3 className="cs-t"><i aria-hidden="true">2</i>Où ?</h3>
      <div className={`place${draft.pos ? ' set' : ''}`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></svg>
        <span>{draft.pos ? (draft.address || 'Point choisi sur la carte') : 'Choisis où se passe la mission'}</span>
      </div>
      <div className="row tight">
        <button type="button" className="btn ghost" onClick={onPickMap}>Toucher la carte</button>
        <button type="button" className="btn ghost" disabled={!geo.pos} onClick={() => onPlace(geo.pos)}>Ma position</button>
      </div>
      <div className="inline" style={{ marginTop: 10 }}>
        <input className="in" type="search" placeholder="Ou cherche une adresse, un lieu…" value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') search(e); }} aria-label="Chercher une adresse" />
        <button type="button" className="btn ghost" onClick={search} disabled={searching || q.trim().length < 3}>{searching ? '…' : 'Chercher'}</button>
      </div>
      {err && <p className="muted">{err}</p>}
      {results?.length > 0 && (
        <div className="results">
          {results.map((r, i) => (
            <button type="button" key={i} className="result" onClick={() => { onPlace({ lat: r.lat, lng: r.lng }, r.label); setResults(null); setQ(''); }}>
              <b>{r.label}</b><small>{r.detail}</small>
            </button>
          ))}
        </div>
      )}

      </section>

      <label className={`check quest-t${draft.quest ? ' on' : ''}`}>
        <input type="checkbox" checked={!!draft.quest} onChange={e => setDraft(d => ({ ...d, quest: e.target.checked, recur: e.target.checked ? '' : d.recur, autoDone: e.target.checked ? false : d.autoDone, steps: e.target.checked && !(d.steps || []).length ? [{ title: '', pos: null, address: '' }] : d.steps }))} />
        <span><b>🗺️ Quête en plusieurs étapes</b><small>Comme une chasse au trésor : chaque étape se dévoile quand {partner.name} arrive à la précédente. 1 point par étape.</small></span>
      </label>
      {draft.quest && (
        <ol className="quest-edit" data-testid="quest-edit">
          <li><span className="q-dot">1</span><span className="q-tx"><b>{draft.title.trim() || 'Le titre de la mission'}</b><small>{draft.pos ? draft.address || 'Le lieu de la mission' : 'Choisis le lieu de la mission plus haut'}</small></span></li>
          {qSteps.map((s, i) => (
            <li key={i}>
              <span className="q-dot">{i + 2}</span>
              <span className="q-tx">
                <input className="in" aria-label={`Étape ${i + 2}`} maxLength={60} placeholder={i === qSteps.length - 1 ? 'Étape finale : la surprise 🎬' : 'Ce qu\'il faut faire ici'} value={s.title}
                  onChange={e => setSteps(l => l.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} />
                <button type="button" className={`btn sm ${s.pos ? 'ghost' : ''}`} onClick={() => onPickStep?.(i)}>{s.pos ? `📍 ${s.address || 'Lieu choisi'}` : '📍 Choisir le lieu'}</button>
              </span>
              <button type="button" className="x sm" aria-label={`Retirer l'étape ${i + 2}`} onClick={() => setSteps(l => l.filter((_, k) => k !== i))}>×</button>
            </li>
          ))}
          {qSteps.length < 4 && <li><button type="button" className="btn ghost sm" onClick={() => setSteps(l => [...l, { title: '', pos: null, address: '' }])}>+ Ajouter une étape</button></li>}
        </ol>
      )}
      <label className={`check mystery${draft.mystery ? ' on' : ''}`}>
        <input type="checkbox" checked={!!draft.mystery} onChange={e => set('mystery', e.target.checked)} />
        <span><b>🎁 Mission mystère</b><small>{partner.name} voit seulement « Mission mystère » et le lieu, jusqu'à l'ouvrir. Tu sauras quand c'est fait.</small></span>
      </label>
      <details className="cstep more-opts" open={extras || undefined}>
        <summary className="cs-t"><i aria-hidden="true">3</i>Plus d'options<small>échéance, répétition</small></summary>
      <fieldset className="fs">
        <legend className="f">Répéter</legend>
        <div className="opts">
          {[['', 'Une fois'], ['daily', 'Chaque jour'], ['weekly', 'Chaque semaine']].map(([v, l]) => (
            <label key={v || 'once'}><input type="radio" name="recur" checked={(draft.recur || '') === v} onChange={() => set('recur', v)} /><span>{l}</span></label>
          ))}
        </div>
        {draft.recur && <p className="muted small">Quand elle sera réussie, la suivante se créera toute seule ({draft.recur === 'daily' ? 'le lendemain' : 'la semaine d\'après'}).</p>}
      </fieldset>

      <label className="check">
        <input type="checkbox" checked={!!draft.autoDone} onChange={e => set('autoDone', e.target.checked)} />
        <span><b>Réussie dès l'arrivée sur place</b><small>La mission se valide toute seule quand {partner.name} arrive à l'adresse (position activée).</small></span>
      </label>

      <fieldset className="fs">
        <legend className="f">Échéance</legend>
        <div className="opts">
          {presets.map(([k, label, date]) => (
            <label key={k}><input type="radio" name="due" checked={(draft.dueKey || 'none') === k}
              onChange={() => setDraft(d => ({ ...d, dueKey: k, due: date ? date.toISOString() : null }))} /><span>{label}</span></label>
          ))}
          <label><input type="radio" name="due" checked={draft.dueKey === 'custom'}
            onChange={() => setDraft(d => ({ ...d, dueKey: 'custom', due: new Date(Date.now() + 2 * 3600_000).toISOString() }))} /><span>Choisir…</span></label>
        </div>
        {draft.dueKey === 'custom' && (
          <input className="in" type="datetime-local" aria-label="Date et heure limite" style={{ marginTop: 8 }}
            min={toLocalInput(new Date())} value={draft.due ? toLocalInput(new Date(draft.due)) : ''}
            onChange={e => set('due', e.target.value ? new Date(e.target.value).toISOString() : null)} />
        )}
        {!dueOk && <p className="err">Cette heure est déjà passée.</p>}
      </fieldset>

      <label className={`check bet${draft.bet ? ' on' : ''}${!draft.due || draft.recur ? ' off' : ''}`}>
        <input type="checkbox" disabled={!draft.due || !!draft.recur} checked={!!draft.bet && !!draft.due && !draft.recur} onChange={e => set('bet', e.target.checked)} />
        <span><b>🎲 Pari double ou rien</b><small>{!draft.due ? 'Choisis d\'abord une échéance.' : draft.recur ? 'Pas de pari sur une mission qui se répète.' : `Réussie à temps : ${partner.name} gagne le double. Sinon, ${partner.name === 'ton duo' ? 'il' : partner.name} perd les points de la mission.`}</small></span>
      </label>

      </details>

      <div className="row send"><button className="btn" type="submit" disabled={!ready || busy}>Envoyer la mission à {partner.name}</button></div>
      {!draft.pos && <p className="muted center">Il manque le lieu de la mission.</p>}
    </form>
  );
}
