// Public page: privacy policy and help (asked by the App Store, linked from the app). Plain HTML, no script.
export function privacyPage(contact) {
  const mail = contact ? `<a href="mailto:${contact}">${contact}</a>` : 'l’adresse de contact indiquée sur la fiche de l’app';
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Balisou · Confidentialité et aide</title><meta name="theme-color" content="#090c22">
<style>
body{margin:0;background:#090c22;color:#e9ebff;font:16px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif}
main{max-width:720px;margin:0 auto;padding:40px 22px 80px}
h1{font-size:34px;letter-spacing:-.02em;margin:0 0 4px;background:linear-gradient(180deg,#fff,#ff8ab8);-webkit-background-clip:text;background-clip:text;color:transparent}
h2{font-size:20px;margin:34px 0 8px;color:#fff}p,li{color:#c9cde8}a{color:#ff8ab8}.muted{color:#8f95c0;font-size:14px}
ul{padding-left:20px}li{margin:4px 0}
.back{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top) + 12px) 18px 12px;background:rgba(9,12,34,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid rgba(255,255,255,.08)}
.back a{display:inline-flex;align-items:center;gap:6px;padding:9px 16px;border-radius:99px;background:linear-gradient(135deg,#ff3d8b,#c040e0);color:#fff;text-decoration:none;font-weight:700;font-size:15px}
</style></head><body><nav class="back"><a href="/">‹ Retour à Balisou</a></nav><main>
<h1>Balisou</h1><p class="muted">Confidentialité et aide · mise à jour le 31 décembre 2026</p>
<h2>Ce que Balisou enregistre</h2>
<ul>
<li><b>Ton compte</b> : prénom, adresse e-mail, mot de passe (chiffré, jamais lisible), date de naissance, photo de profil si tu en ajoutes une.</li>
<li><b>Ce que tu crées</b> : missions, messages, vocaux, photos, souvenirs, listes, rendez-vous, lieux enregistrés (maison, travail…), points et cagnotte.</li>
<li><b>Ta position</b>, seulement si tu choisis de la partager : la dernière position connue, pour l’afficher à ton couple et à tes proches, valider les missions à l’arrivée, suivre un trajet « Je rentre » et un SOS. Tu peux arrêter le partage à tout moment dans Réglages.</li>
<li><b>Le niveau de batterie</b>, si tu l’autorises, pendant un trajet ou un SOS.</li>
</ul>
<h2>Qui le voit</h2>
<p>Seulement les personnes que tu as choisies : ton couple, tes amis et tes cercles. Tes proches voient le jour et le mois de ton anniversaire, jamais l’année. Balisou ne vend pas tes données, n’affiche pas de publicité et ne partage rien avec des annonceurs.</p>
<h2>Services utilisés</h2>
<p>L’hébergement (Render, en Europe), les fonds de carte (OpenFreeMap, OpenStreetMap, Esri pour la vue satellite), la recherche de lieux (Google Places et OpenStreetMap, sans ton identité), la musique (voir plus bas) et les notifications de ton téléphone (Apple ou Google).</p>
<h2>Musique</h2>
<p>La recherche et la lecture de clips utilisent les <b>services API YouTube</b>. En écoutant de la musique dans Balisou, tu acceptes les <a href="https://www.youtube.com/t/terms">Conditions d’utilisation de YouTube</a> ; les <a href="https://policies.google.com/privacy">Règles de confidentialité de Google</a> s’appliquent aussi. Balisou envoie seulement les mots cherchés, sans ton identité ni ton compte. Quand un lecteur s’ouvre, YouTube, Spotify, Apple Music ou Deezer reçoit, comme sur leur site, l’adresse internet de ton téléphone et peut utiliser des cookies.</p>
<p>Les titres et noms d’artistes trouvés sur YouTube sont gardés 30 jours au plus. Les mots cherchés peuvent aussi passer par Wikidata et Brave Search, toujours sans ton identité. La musique « en arrière-plan » vient d’Audius (artistes indépendants, <a href="https://audius.org/open-music-license.pdf">Open Music License</a>) : le son arrive directement de leurs serveurs, qui voient l’adresse internet de ton téléphone.</p>
<h2>Supprimer ton compte</h2>
<p>Dans l’app : Réglages › Compte › Supprimer mon compte. Tes messages, photos, souvenirs, missions, points et ta position sont effacés pour de bon.</p>
<h2>Aide et contact</h2>
<p>Une question, un souci ou une demande sur tes données : écris-nous à ${mail}.</p>
<p class="muted">Balisou est réservé aux personnes de 13 ans et plus. L’année de naissance demandée à l’inscription sert uniquement à le vérifier : elle n’est montrée à personne.</p>
<p><a href="/">‹ Retour à Balisou</a></p>
</main></body></html>`;
}
