// Public page: privacy policy and help (asked by the App Store, linked from the app), in French and in English.
import { shell, contactOf } from './shell.js';
export function privacyPage(contact) {
  const mail = contactOf(contact, 'l’adresse de contact indiquée sur la fiche de l’app');
  return shell({ lang: 'fr', title: 'Confidentialité et aide', back: 'Retour à Balisou', body: `<h1>Balisou</h1><p class="muted">Confidentialité et aide · mise à jour le 2 janvier 2027 · <a href="/privacy">English</a> · <a href="/conditions">Conditions d’utilisation</a></p>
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
<p>Les e-mails (mot de passe oublié) partent avec Brevo, les GIF viennent de GIPHY. Avec « Continuer avec Apple », Apple nous donne ton nom et ton e-mail (ou une adresse masquée, à ton choix). Quand l’appli plante, le message d’erreur est gardé pour la réparer, sans ton nom.</p>
<h2>Signalements</h2>
<p>Quand quelqu’un signale un message ou une story, une copie de ce contenu et la raison sont envoyées à l’équipe de Balisou pour décider quoi faire. Elles sont effacées avec le compte de la personne signalée. En dehors d’un signalement, personne dans l’équipe ne lit tes messages.</p>
<h2>Combien de temps</h2>
<p>Tes données restent tant que ton compte existe. Les messages éphémères et les stories disparaissent à la fin de leur durée (tes stories restent dans tes Souvenirs). Tu peux demander une copie de tes données, une correction ou un effacement à l’adresse ci-dessous. Les sauvegardes de l’hébergeur s’effacent ensuite en quelques jours.</p>
<h2>Musique</h2>
<p>La recherche et la lecture de clips utilisent les <b>services API YouTube</b>. En écoutant de la musique dans Balisou, tu acceptes les <a href="https://www.youtube.com/t/terms">Conditions d’utilisation de YouTube</a> ; les <a href="https://policies.google.com/privacy">Règles de confidentialité de Google</a> s’appliquent aussi. Balisou envoie seulement les mots cherchés, sans ton identité ni ton compte. Quand un lecteur s’ouvre, YouTube, Spotify, Apple Music ou Deezer reçoit, comme sur leur site, l’adresse internet de ton téléphone et peut utiliser des cookies.</p>
<p>Les titres et noms d’artistes trouvés sur YouTube sont gardés 30 jours au plus. Les mots cherchés peuvent aussi passer par Wikidata et Brave Search, toujours sans ton identité. La musique « en arrière-plan » vient d’Audius (artistes indépendants, <a href="https://audius.org/open-music-license.pdf">Open Music License</a>) : le son arrive directement de leurs serveurs, qui voient l’adresse internet de ton téléphone.</p>
<h2>Supprimer ton compte</h2>
<p>Dans l’app : Réglages › Compte › Supprimer mon compte. Tes messages, photos, souvenirs, missions, points et ta position sont effacés pour de bon. Avec « Continuer avec Apple », le lien avec ton compte Apple est aussi coupé.</p>
<h2>Aide et contact</h2>
<p>Une question, un souci ou une demande sur tes données : écris-nous à ${mail}.</p>
<p class="muted">Balisou est réservé aux personnes de 13 ans et plus. L’année de naissance demandée à l’inscription sert uniquement à le vérifier : elle n’est montrée à personne.</p>` });
}
export function privacyPageEn(contact) {
  const mail = contactOf(contact, 'the contact address on the app’s page');
  return shell({ lang: 'en', title: 'Privacy and help', back: 'Back to Balisou', body: `<h1>Balisou</h1><p class="muted">Privacy and help · updated 2 January 2027 · <a href="/confidentialite">Français</a> · <a href="/terms">Terms of use</a></p>
<h2>What Balisou stores</h2>
<ul>
<li><b>Your account</b>: first name, e-mail address, password (hashed, never readable), date of birth, profile photo if you add one.</li>
<li><b>What you create</b>: missions, messages, voice notes, photos, memories, lists, dates, saved places (home, work…).</li>
<li><b>Your location</b>, only if you choose to share it: the last known position, shown to your partner and the people you picked, to confirm a mission on arrival, follow an “On my way home” trip or an SOS. You can stop sharing at any time in Settings.</li>
<li><b>Battery level</b>, if you allow it, during a trip or an SOS.</li>
</ul>
<h2>Who sees it</h2>
<p>Only the people you chose: your partner, your friends and your circles. They see the day and month of your birthday, never the year. Balisou does not sell your data, shows no ads and shares nothing with advertisers.</p>
<h2>Services used</h2>
<p>Hosting (Render, in Europe), maps (OpenFreeMap, OpenStreetMap, Esri for satellite), place search (Google Places and OpenStreetMap, without your identity), e-mails (Brevo), GIFs (GIPHY), notifications (Apple or Google). With “Continue with Apple”, Apple gives us your name and e-mail, or a hidden address if you prefer. When the app crashes, the error message is kept to fix it, without your name.</p>
<h2>Reports</h2>
<p>When someone reports a message or a story, a copy of it and the reason are sent to the Balisou team. They are deleted with the reported person’s account. Apart from reports, nobody in the team reads your messages.</p>
<h2>How long</h2>
<p>Your data is kept while your account exists. Disappearing messages and stories go at the end of their time (your own stories stay in your Memories). You can ask for a copy, a correction or a deletion at the address below. The host’s backups expire a few days later.</p>
<h2>Music</h2>
<p>Search and playback of clips use <b>YouTube API Services</b>. By listening to music in Balisou you accept the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>; the <a href="https://policies.google.com/privacy">Google Privacy Policy</a> also applies. Balisou only sends the words searched, without your identity. When a player opens, YouTube, Spotify, Apple Music or Deezer receives your phone’s internet address, as on their own site, and may use cookies. Titles found on YouTube are kept 30 days at most. Searches may also use Wikidata and Brave Search. Background music comes from Audius (independent artists).</p>
<h2>Delete your account</h2>
<p>In the app: Settings › Account › Delete my account. Your messages, photos, memories, missions and location are erased for good. With “Continue with Apple”, the link with your Apple account is removed too.</p>
<h2>Help and contact</h2>
<p>A question, a problem or a request about your data: write to ${mail}.</p>
<p class="muted">Balisou is for people aged 13 and over. The year of birth is only used to check it and is shown to nobody.</p>` });
}
