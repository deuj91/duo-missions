import { useEffect, useState } from 'react';
import { MOODS, heartMissions } from '../../shared/moods.js';
import { dayKey } from '../../shared/challenges.js';
import { store } from './lib.js';

/** Once a day: "how do you feel?" — and a "mission du cœur" for the other, chosen from the mood. */
export default function MoodBanner({ me, partner, myMood, busy, onSend, onLater }) {
  const today = dayKey();
  const answered = myMood && myMood.day === today;
  const [hidden, setHidden] = useState(() => store.get('dm_mood_later') === `${me.id}:${today}`);
  const [open, setOpen] = useState(false); // re-opened to change today's mood
  const [mood, setMood] = useState(null);
  const [note, setNote] = useState('');
  const [pick, setPick] = useState(0);
  useEffect(() => { setMood(null); setNote(''); setPick(0); }, [today]);
  // the Duo screen can bring it back ("my mood" on my portrait)
  useEffect(() => { const f = () => setOpen(true); window.addEventListener('dm-mood', f); return () => window.removeEventListener('dm-mood', f); }, []);
  if ((answered || hidden || store.get('loove_test_nomood') === '1') && !open) return null; // loove_test_nomood: automated tests of other screens
  const ideas = mood && (mood !== 'other' || note.trim()) ? heartMissions(mood, note.trim(), me.name) : [];
  const idea = ideas[pick % Math.max(1, ideas.length)];
  const done = () => { setOpen(false); setMood(null); setNote(''); setPick(0); };
  return (
    <section className="moodbar" aria-label="Humeur du jour">
      <div className="mood-top">
        <h3>Comment te sens-tu aujourd'hui ?</h3>
        <button className="x" aria-label="Plus tard" onClick={() => { if (open) { done(); return; } store.set('dm_mood_later', `${me.id}:${today}`); setHidden(true); onLater?.(); }}>×</button>
      </div>
      <div className="moods" role="radiogroup" aria-label="Mon humeur">
        {Object.entries(MOODS).map(([k, m]) => (
          <button key={k} role="radio" aria-checked={mood === k} className={`mood${mood === k ? ' on' : ''}`} onClick={() => { setMood(k); setPick(0); }}>
            <span aria-hidden="true">{m.emoji}</span>{m.label}
          </button>
        ))}
      </div>
      {mood === 'other' && (
        <input className="in" maxLength={80} autoFocus placeholder="Dis-moi ce que tu ressens vraiment…" value={note} onChange={e => { setNote(e.target.value); setPick(0); }} aria-label="Mon humeur, en mots" />
      )}
      {idea && (
        <div className="heart">
          <p className="small muted">Mission du cœur pour {partner.name} :</p>
          <p className="heart-title" data-testid="heart-idea">💗 {idea.title}</p>
          <div className="row tight">
            {ideas.length > 1 && <button className="btn ghost sm" onClick={() => setPick(p => p + 1)}>Autre idée</button>}
            <button className="btn sm" disabled={busy} onClick={async () => { if (await onSend({ mood, note: note.trim(), send: true, pick: pick % ideas.length })) done(); }}>Envoyer à {partner.name}</button>
          </div>
          <button className="more" disabled={busy} onClick={async () => { if (await onSend({ mood, note: note.trim(), send: false })) done(); }}>Juste partager mon humeur</button>
        </div>
      )}
    </section>
  );
}
