import { useState } from 'react';
import { api } from './lib.js';
import { sagaCard } from '../../shared/sagas.js';
import { hasPhoto, photoUrl } from './cardPhoto.js';

// sharing a card: the story image + a link whose preview shows the painting and which invites to Balisou (a booster for both)
let myCode = null;
export async function shareCardOf(p) {
  if (!myCode) myCode = await api('GET', '/invite').then(d => d.code).catch(() => null);
  const { shareCollectible } = await import('./shareCard.js');
  const sc = sagaCard(p.id);
  const link = `${location.origin}/c/${encodeURIComponent(p.id)}${myCode ? `?i=${myCode}` : ''}`;
  return shareCollectible({ img: hasPhoto(p.id) ? photoUrl(p.id, true) : null, name: p.name, r: p.r, chapter: sc?.chapter, saga: sc?.saga?.name, no: p.no, owners: p.owners, emoji: p.e }, link);
}

export function ShareBtn({ p, small = false }) {
  const [st, setSt] = useState('');
  return (
    <button type="button" className={`btn ghost share-card${small ? ' small' : ''}`} data-testid="share-card" disabled={st === 'busy'}
      onClick={async () => { setSt('busy'); const r = await shareCardOf(p).catch(() => 'error'); setSt(r === 'shared' ? 'done' : r === 'downloaded' ? 'saved' : ''); }}>
      {st === 'done' ? 'Partagée ✓' : st === 'saved' ? 'Image enregistrée, lien copié ✓' : st === 'busy' ? 'Préparation…' : '📤 Partager ma carte'}
    </button>
  );
}

