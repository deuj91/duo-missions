/* What the Loove assistant knows: how each part of the app works. Used as the AI's knowledge (with a key)
   and as a built-in answer finder (without one). Keep answers short, in plain French. */
export const HELP = [
  { q: 'Comment donner une mission ?', k: 'mission donner créer nouvelle envoyer', a: 'Sur la carte, touche le « + » rose, choisis la personne, écris la mission (ou prends une idée), place-la en touchant la carte si besoin, puis « Envoyer la mission ».' },
  { q: 'Comment valider une mission ?', k: 'valider réussir terminer mission faite photo', a: 'Ouvre la mission puis « C\'est fait ». Si elle a un lieu, Loove peut la valider tout seul quand tu y arrives. La personne qui l\'a donnée confirme.' },
  { q: 'Qu\'est-ce qu\'une quête ?', k: 'quête étapes plusieurs parcours', a: 'Une mission en plusieurs étapes sur la carte : chaque étape se débloque quand la précédente est faite. L\'assistant « Idée de sortie » peut en créer une pour vous.' },
  { q: 'Comment publier une story ?', k: 'story stories publier photo vidéo texte', a: 'Touche le rond caméra sur la carte (ou le « + » à côté de ta photo dans les stories), choisis « Photo ou vidéo » ou « Texte », puis qui la voit (tout le monde, ton couple ou tes proches) et « Publier ». Elle reste 24 h.' },
  { q: 'Qui voit mes stories ?', k: 'story proches couple qui voit audience', a: 'Tu choisis à chaque story : « Tout le monde » (tes amis et cercles), « Mon couple » ou « Proches » (une liste que tu choisis, les gens ne savent pas qu\'ils y sont).' },
  { q: 'Où sont mes anciennes stories ?', k: 'souvenirs anciennes stories archives', a: 'Dans « Nous » › « Mes souvenirs » : tes stories photo et texte y restent 2 ans, visibles par toi seul·e. Les vidéos ne sont pas gardées.' },
  { q: 'Comment épingler un message ?', k: 'épingler message haut discussion', a: 'Touche le message puis 📌. Il apparaît en haut de la discussion chez vous deux (3 au maximum). Pour épingler une discussion entière : appui long dessus dans la liste.' },
  { q: 'Comment répondre à un message ?', k: 'répondre citer message glisser', a: 'Glisse le message vers la droite, ou touche-le puis ↩︎. Toucher la citation fait remonter la discussion jusqu\'au message.' },
  { q: 'Comment liker un message ?', k: 'liker coeur double tap réaction', a: 'Touche deux fois rapidement le message : un ❤️ apparaît. Un seul appui ouvre les autres réactions et options.' },
  { q: 'Comment programmer un message ?', k: 'programmer message heure plus tard', a: 'Écris le message, touche « + » puis « Programmer », choisis l\'heure (Dans 1 h, Ce soir, Demain ou une date) et « Programmer ».' },
  { q: 'Comment partager ma position en direct ?', k: 'position direct partager live carte', a: 'Dans une discussion : « + » › « Position », puis 15 min, 1 h ou 8 h. Une mini-carte suit ta position tant que Loove est ouverte. « Arrêter » coupe le partage.' },
  { q: 'Comment me rendre invisible sur la carte ?', k: 'invisible pause cacher position carte fantôme', a: 'Réglages › « Mode pause » (ou le bouton des calques de la carte) : choisis 1 h, 3 h ou jusqu\'à demain. Ta position n\'est plus montrée pendant ce temps.' },
  { q: 'Comment appeler ?', k: 'appel vidéo audio appeler', a: 'Dans une discussion à deux, touche 📞 (audio) ou 🎥 (vidéo) en haut.' },
  { q: 'Qu\'est-ce qu\'une série ?', k: 'série jours flamme streak ami', a: 'Quand toi et un ami vous écrivez chaque jour, une série commence : le logo Loove doré affiche le nombre de jours. Un ⏳ prévient qu\'elle s\'arrête à minuit si personne n\'a écrit.' },
  { q: 'Comment marche le compteur de couple ?', k: 'compteur couple jours ensemble anniversaire', a: 'Dans « Nous », entre la date où vous vous êtes mis ensemble : les anneaux Loove affichent vos jours ensemble, avec une fête à chaque date ronde.' },
  { q: 'Comment marche la roue du jour ?', k: 'roue jour tourner lot', a: 'Dans « Nous » › « La roue du jour » : un tour par jour pour gagner des points, une mission surprise, un sticker rare ou un thème rare.' },
  { q: 'Comment débloquer des thèmes ?', k: 'thèmes couleur cadre fond débloquer', a: 'Dans « Nous » › « Mes thèmes » : chaque couleur, cadre ou fond indique comment le gagner (missions, séries, paliers, roue). Tu peux aussi les acheter avec tes pièces Loove.' },
  { q: 'Que sont les pièces Loove ?', k: 'pièces monnaie coins boutique acheter', a: 'Tu en gagnes en jouant (missions, collection, roue, calendrier, jours actifs). Tu les dépenses dans la boutique de « Mes thèmes » pour des couleurs, cadres, fonds, stickers rares et effets.' },
  { q: 'Qu\'est-ce que la collection ?', k: 'collection pièces collectionner secrets', a: 'L\'onglet « Collection » : 48 pièces en 6 séries, débloquées en jouant, avec tes proches, à certaines dates ou en trouvant des secrets.' },
  { q: 'Comment avoir un profil public ?', k: 'profil public pseudo bio qr', a: 'Dans « Nous » › « Mon profil public » : choisis un pseudo et active-le (16 ans et plus). Tu obtiens un lien et un QR code à mettre dans ta bio.' },
  { q: 'Comment organiser une sortie ?', k: 'sortie idée resto soirée plan', a: 'Dans « Nous » › « Idée de sortie » : réponds à 3 questions (envie, distance, budget), Loove propose une activité, un endroit pour manger et un dernier arrêt, à envoyer comme une quête.' },
  { q: 'Comment écouter de la musique ?', k: 'musique spotify apple deezer youtube playlist', a: 'Colle un lien Spotify, Apple Music, Deezer ou YouTube dans une discussion : il devient un lecteur. Dans « Nous », « Notre playlist » garde votre playlist commune.' },
  { q: 'Comment mettre un statut ?', k: 'statut humeur au resto en sport', a: 'Réglages › « Mon statut » : choisis un statut (Au resto, En sport…) et sa durée. Il s\'efface tout seul.' },
  { q: 'Comment noter nos dates importantes ?', k: 'dates importantes anniversaire rappel carnet', a: 'Dans « Nous » › « Nos dates » : ajoute anniversaires et dates importantes, Loove vous les rappelle la veille et le jour même, chaque année.' },
  { q: 'Comment jouer à un mini-jeu ?', k: 'jeu morpion chifoumi pierre feuille ciseaux jouer', a: 'Dans une discussion : « + » › « Jeux », puis Morpion ou Pierre-feuille-ciseaux. Vous jouez chacun votre tour directement dans la discussion.' },
  { q: 'Comment envoyer un effet plein écran ?', k: 'effet plein écran coeurs confettis feu artifice', a: 'Dans une discussion : « + » › « Effets », puis choisis (cœurs, confettis, feu d\'artifice…). L\'effet remplit l\'écran de l\'autre quand il ouvre la discussion.' },
  { q: 'Comment changer de téléphone ?', k: 'transfert téléphone nouveau compte qr connexion', a: 'Sur l\'ancien téléphone : Réglages › « Transférer mon compte » affiche un QR code valable 5 minutes. Scanne-le avec le nouveau téléphone : tu es connecté·e, tout est là.' },
  { q: 'Comment inviter quelqu\'un ?', k: 'inviter ami lien code ajouter', a: 'Touche le bouton rond « Proches » au centre, puis « Inviter » : envoie le lien ou fais scanner le QR code. La personne arrive directement chez toi dans Loove.' },
  { q: 'Comment ouvrir le coffre-fort ?', k: 'coffre fort photos privées face id code', a: 'Dans l\'album, « Coffre » : il s\'ouvre avec Face ID (ou un code à 4 chiffres sur ce téléphone). Les photos du coffre ne s\'affichent nulle part ailleurs.' },
  { q: 'Comment supprimer mon compte ?', k: 'supprimer compte effacer données', a: 'Réglages › Compte › « Supprimer mon compte ». Tout est effacé pour de bon.' },
  { q: 'Comment changer la langue ?', k: 'langue anglais espagnol grec arabe', a: 'Réglages › Langue : Auto (celle du téléphone), français, anglais, espagnol, grec ou arabe.' },
  { q: 'Comment signaler ou bloquer quelqu\'un ?', k: 'bloquer signaler harcèlement sécurité', a: 'Ouvre son profil ou la discussion › « Bloquer » ou « Signaler ». La personne ne peut plus te contacter ni voir ta position.' },
  { q: 'Que fait le bouton SOS ?', k: 'sos urgence danger alerte', a: 'Il envoie ta position et une alerte à tes contacts de confiance. Appelle aussi le 112 en cas de danger.' },
  { q: 'Pourquoi je ne reçois pas de notifications ?', k: 'notifications push alerte reçois', a: 'Vérifie Réglages › Notifications dans Loove, et dans les réglages du téléphone que Loove a le droit d\'envoyer des notifications.' },
  { q: 'Quelles sont les limites pour les 13–15 ans ?', k: 'âge ado mineur 13 15 contrôle parental', a: 'Pour les 13–15 ans : pas de profil public, pas d\'idées de sortie dans les bars, 100 amis au maximum et la position n\'est jamais partagée en lien public.' },
];
// Built-in answer finder: the entries sharing the most words with the question
export function findHelp(question, n = 3) {
  const words = String(question || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 2);
  const norm = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return HELP.map(h => {
    const hay = norm(`${h.k} ${h.q}`);
    const score = words.reduce((s, w) => s + (hay.includes(w) ? (norm(h.k).split(' ').some(k => k.startsWith(w) || w.startsWith(k)) ? 2 : 1) : 0), 0);
    return { ...h, score };
  }).filter(h => h.score > 0).sort((a, b) => b.score - a.score).slice(0, n);
}
