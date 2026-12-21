import { useMemo, useState } from 'react';
import { COLORS, CATEGORIES, IDEAS, catIcon, searchPlaces, duePresets, parseEuros, eur } from './lib.js';
import { useDictation, MicButton } from './ui.jsx';

const toLocalInput = d => {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export default function CreateMission({ draft, setDraft, partner, geo, busy, onPickMap, onPlace, onSubmit }) {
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
  const budgetOk = !String(draft.budget || '').trim() || parseEuros(draft.budget) != null;
  const ready = draft.title.trim().length >= 2 && draft.pos && dueOk && budgetOk;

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

  const extras = !!(draft.recur || draft.autoDone || (draft.dueKey && draft.dueKey !== 'none') || draft.budget);
  return (
    <form className="create" onSubmit={e => { e.preventDefault(); if (ready) onSubmit(); }}>
      <p className="muted">Pour <b style={{ color: COLORS[partner.slot] }}>{partner.name}</b> · <span className="cash">+1 point</span> si elle est réussie</p>

      <section className="cstep" aria-label="Quoi ?">
        <h3 className="cs-t"><i aria-hidden="true">1</i>Quoi ?</h3>
      <div className="ideas" aria-label="Idées de missions">
        {IDEAS.map(([t, c]) => (
          <button type="button" key={t} className="idea" onClick={() => setDraft(d => ({ ...d, title: t, category: c }))}>
            <span dangerouslySetInnerHTML={{ __html: catIcon(c, 16, 'currentColor') }} />{t}
          </button>
        ))}
      </div>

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

      <details className="cstep more-opts" open={extras || undefined}>
        <summary className="cs-t"><i aria-hidden="true">3</i>Plus d'options<small>échéance, répétition, budget</small></summary>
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

      <label className="f" htmlFor="mb">Budget à lui confier (facultatif)</label>
      <div className="amount">
        <input className="in" id="mb" inputMode="decimal" autoComplete="off" placeholder="ex. 60" value={draft.budget || ''} onChange={e => set('budget', e.target.value)} />
        <span aria-hidden="true">€</span>
      </div>
      {!budgetOk ? <p className="err">Montant invalide (ex. 45,90 — 10 000 € max).</p>
        : <p className="muted small">{parseEuros(draft.budget) ? `${eur(parseEuros(draft.budget))} iront dans la cagnotte de ${partner.name} pour payer l'achat.` : 'Pour un achat : la somme va dans sa cagnotte dès l\'envoi.'}</p>}

      </details>

      <div className="row send"><button className="btn" type="submit" disabled={!ready || busy}>Envoyer la mission à {partner.name}</button></div>
      {!draft.pos && <p className="muted center">Il manque le lieu de la mission.</p>}
    </form>
  );
}
