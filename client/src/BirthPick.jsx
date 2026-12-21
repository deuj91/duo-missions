import { MONTHS, signOf } from './zodiac.js';

/** a birthday: day + month only (the year is never asked). value / onChange: "MM-DD" or "" */
export function BirthPick({ id, value, onChange, required = false, describedBy }) {
  const m = /^(\d{2})-(\d{2})$/.exec(value || '');
  const mo = m ? +m[1] : 0, da = m ? +m[2] : 0;
  const days = mo ? new Date(2000, mo, 0).getDate() : 31;
  const set = (nm, nd) => onChange(nm && nd ? `${String(nm).padStart(2, '0')}-${String(Math.min(nd, new Date(2000, nm, 0).getDate())).padStart(2, '0')}` : (nm || nd) ? `${nm ? String(nm).padStart(2, '0') : '00'}-${nd ? String(nd).padStart(2, '0') : '00'}` : '');
  const sign = mo && da ? signOf(value) : null;
  return (
    <div className="birthpick">
      <select className="in" id={id} aria-label="Jour de naissance" required={required} aria-describedby={describedBy} value={da || ''} onChange={e => set(mo, +e.target.value)}>
        <option value="">Jour</option>
        {Array.from({ length: days }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
      </select>
      <select className="in" aria-label="Mois de naissance" required={required} value={mo || ''} onChange={e => set(+e.target.value, da)}>
        <option value="">Mois</option>
        {MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
      </select>
      {sign && <span className="bp-sign" aria-label={`Signe : ${sign.name}`}><b aria-hidden="true">{sign.sym}</b>{sign.name}</span>}
    </div>
  );
}
export const birthOk = v => /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v || '');
