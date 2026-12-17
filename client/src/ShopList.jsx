import { useEffect, useRef, useState } from 'react';
import { api } from './lib.js';

/** A list shared live (shopping…): add, tick, see who took what. For the couple or a circle. */
export default function ShopList({ scope, title, me, names = {}, toast }) {
  const [items, setItems] = useState(null);
  const [text, setText] = useState('');
  const input = useRef(null);
  const load = () => api('GET', `/lists?scope=${encodeURIComponent(scope)}`).then(d => setItems(d.items)).catch(() => setItems([]));
  useEffect(() => {
    load();
    const h = e => { if (e.detail?.scope === scope) load(); };
    window.addEventListener('dm-list', h);
    return () => window.removeEventListener('dm-list', h);
  }, [scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const who = id => (id === me.id ? 'toi' : names[id] || '');
  const add = async e => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText('');
    try { const i = await api('POST', '/lists', { scope, text: t }); setItems(l => [...(l || []).filter(x => !x.done), i, ...(l || []).filter(x => x.done)]); } catch (err) { toast(err.message, '', 'bad'); setText(t); }
    input.current?.focus();
  };
  const tick = async i => {
    setItems(l => l.map(x => (x.id === i.id ? { ...x, done: !x.done, doneBy: me.id } : x)));
    try { await api('PATCH', `/lists/${i.id}`, { done: !i.done }); load(); } catch (err) { toast(err.message, '', 'bad'); load(); }
  };
  const todo = (items || []).filter(i => !i.done), done = (items || []).filter(i => i.done);
  return (
    <div className="shoplist">
      <form className="inline" onSubmit={add}>
        <input ref={input} className="in" maxLength={80} value={text} onChange={e => setText(e.target.value)} placeholder="Ajouter (lait, pain…)" aria-label={`Ajouter à la liste${title ? ` ${title}` : ''}`} enterKeyHint="done" />
        <button className="btn sm" disabled={!text.trim()}>Ajouter</button>
      </form>
      {items == null ? <p className="muted small">Chargement…</p> : !items.length ? <p className="muted small">Liste vide : ajoute ce qu'il faut acheter, l'autre le voit tout de suite 🛒</p> : (
        <ul className="sl-items" aria-label="Liste">
          {[...todo, ...done].map(i => (
            <li key={i.id} className={i.done ? 'done' : ''} data-testid="list-item">
              <label>
                <input type="checkbox" checked={i.done} onChange={() => tick(i)} />
                <span className="pp-tx"><b>{i.text}</b><small>{i.done ? `pris par ${who(i.doneBy)}` : `ajouté par ${who(i.by)}`}</small></span>
              </label>
              <button className="ic sm" onClick={() => api('DELETE', `/lists/${i.id}`).then(load).catch(err => toast(err.message, '', 'bad'))} aria-label={`Retirer ${i.text}`}>×</button>
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && <button className="link" onClick={() => api('POST', '/lists/clear', { scope }).then(load)}>Enlever ce qui est pris ({done.length})</button>}
    </div>
  );
}
