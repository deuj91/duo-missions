import { useState } from 'react';
import { api } from './lib.js';
import { BirthPick, birthOk, YearPick, ageFrom } from './BirthPick.jsx';

/* Accounts made before the year was asked (or with Apple): asked once, private, to check the minimum age. */
export default function YearGate({ me, reload, onLogout }) {
  const [year, setYear] = useState('');
  const [day, setDay] = useState(me.birthDate || '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const min = me.minAge || 13;
  const young = year && birthOk(day) && ageFrom(year, day) < min;
  async function save(e) {
    e.preventDefault();
    if (!birthOk(day) || !year) { setErr('Choisis ta date de naissance complète'); return; }
    setBusy(true); setErr('');
    try {
      if (day !== me.birthDate) await api('PATCH', '/me', { birthDate: day });
      await api('PATCH', '/me', { birthYear: year });
      await reload();
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }
  return (
    <div className="yeargate" role="dialog" aria-modal="true" aria-labelledby="yg-t" data-testid="year-gate">
      <form className="yg-card" onSubmit={save}>
        <span className="yg-ic" aria-hidden="true">🎂</span>
        <h2 id="yg-t">Ta date de naissance</h2>
        <p>Balisou est réservé aux personnes de {min} ans et plus. Ton année reste privée : personne ne la voit, tes proches voient seulement le jour et le mois.</p>
        <div className="birthrow">
          <BirthPick id="yg-birth" required value={day} onChange={setDay} />
          <YearPick id="yg-year" value={year} onChange={setYear} minAge={min} />
        </div>
        {young && <p className="err small" role="alert">Balisou est réservé aux personnes de {min} ans et plus.</p>}
        {err && <p className="err small" role="alert">{err}</p>}
        <button className="btn" type="submit" disabled={busy || !year || !birthOk(day) || young}>Continuer</button>
        <button className="more" type="button" onClick={onLogout}>Me déconnecter</button>
      </form>
    </div>
  );
}
