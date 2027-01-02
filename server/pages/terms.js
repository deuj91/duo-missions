// Public page: terms of use (asked by the App Store, rule 1.2; accepted when signing up), in French and in English.
import { shell, contactOf } from './shell.js';
export function termsPage(contact) {
  const mail = contactOf(contact, 'l’adresse de contact indiquée sur la fiche de l’app');
  return shell({ lang: 'fr', title: 'Conditions d’utilisation', back: 'Retour à Balisou', body: `<h1>Balisou</h1><p class="muted">Conditions d’utilisation · 2 janvier 2027 · <a href="/terms">English</a> · <a href="/confidentialite">Confidentialité</a></p>
<p>En créant un compte, tu acceptes ces règles.</p>
<h2>Qui peut l’utiliser</h2>
<p>Balisou est réservé aux personnes de 13 ans et plus. Si tu es mineur, demande l’accord d’un parent. Un compte par personne, avec de vraies informations.</p>
<h2>Tolérance zéro</h2>
<p>Aucun contenu choquant ni comportement abusif n’est toléré. Il est interdit d’envoyer, de publier ou de demander :</p>
<ul>
<li>du harcèlement, des menaces, de la haine ou des insultes envers une personne ou un groupe ;</li>
<li>du contenu sexuel non voulu, et tout contenu sexuel qui concerne un mineur ;</li>
<li>de la violence, des appels au suicide ou à se faire du mal ;</li>
<li>des arnaques, du spam, ou un faux profil ;</li>
<li>la position, des photos ou des informations de quelqu’un sans son accord.</li>
</ul>
<p>Balisou ne doit jamais servir à surveiller quelqu’un contre sa volonté. Chacun choisit avec qui il partage sa position et peut arrêter quand il veut.</p>
<h2>Signaler et bloquer</h2>
<p>Dans une discussion, garde le doigt sur un message puis « Signaler ». Sur une story, touche le drapeau. Sur la fiche d’un ami, tu peux le signaler ou le bloquer. Nous traitons les signalements sous 24 heures. Nous pouvons retirer un contenu et suspendre ou supprimer le compte de la personne qui l’a envoyé. Si tu penses que c’est une erreur, écris-nous.</p>
<h2>Ce que tu publies</h2>
<p>Tes messages, photos et stories restent à toi. Tu nous permets seulement de les garder et de les montrer aux personnes que tu as choisies, pour faire marcher l’appli.</p>
<h2>Les pièces et les cartes</h2>
<p>Les pièces, cartes et décors de Balisou se gagnent en utilisant l’appli. Ils n’ont aucune valeur en argent et ne peuvent pas être revendus ni échangés contre de l’argent.</p>
<h2>Position, guidage et SOS</h2>
<p>La position et le guidage dépendent du GPS, du réseau et de la batterie : ils peuvent se tromper. Respecte le code de la route et ne touche pas ton téléphone en conduisant. <b>Le SOS prévient tes proches, pas les secours.</b> En cas de danger, appelle le 112.</p>
<h2>Le service</h2>
<p>Nous faisons de notre mieux pour que Balisou marche tout le temps, sans pouvoir le garantir. Des fonctions peuvent changer ou s’arrêter. Rien ici ne retire les droits que la loi te donne en tant que consommateur.</p>
<h2>Arrêter</h2>
<p>Tu peux supprimer ton compte à tout moment : Réglages › Compte › Supprimer mon compte.</p>
<h2>Changements et contact</h2>
<p>Si ces règles changent de façon importante, nous te préviendrons dans l’appli. Une question : ${mail}.</p>` });
}
export function termsPageEn(contact) {
  const mail = contactOf(contact, 'the contact address on the app’s page');
  return shell({ lang: 'en', title: 'Terms of use', back: 'Back to Balisou', body: `<h1>Balisou</h1><p class="muted">Terms of use · 2 January 2027 · <a href="/conditions">Français</a> · <a href="/privacy">Privacy</a></p>
<p>By creating an account, you accept these rules.</p>
<h2>Who can use it</h2>
<p>Balisou is for people aged 13 and over. If you are a minor, ask a parent. One account per person, with true information.</p>
<h2>Zero tolerance</h2>
<p>There is no tolerance for objectionable content or abusive users. You may not send, publish or ask for:</p>
<ul>
<li>harassment, threats, hate or insults towards a person or a group;</li>
<li>unwanted sexual content, and any sexual content involving a minor;</li>
<li>violence, or encouraging suicide or self-harm;</li>
<li>scams, spam or a fake profile;</li>
<li>someone’s location, photos or information without their consent.</li>
</ul>
<p>Balisou must never be used to watch someone against their will. Everyone chooses who sees their location and can stop at any time.</p>
<h2>Report and block</h2>
<p>In a chat, hold a message then “Report”. On a story, tap the flag. On a friend’s card, you can report or block them. We act on reports within 24 hours. We can remove content and suspend or delete the account of the person who sent it. If you think this is a mistake, write to us.</p>
<h2>What you publish</h2>
<p>Your messages, photos and stories stay yours. You only allow us to store them and show them to the people you chose, to make the app work.</p>
<h2>Coins and cards</h2>
<p>Balisou coins, cards and decorations are earned by using the app. They have no money value and cannot be sold or exchanged for money.</p>
<h2>Location, guidance and SOS</h2>
<p>Location and guidance depend on GPS, network and battery, and can be wrong. Follow traffic laws and never handle your phone while driving. <b>SOS alerts your people, not the emergency services.</b> In danger, call 112 or your local emergency number.</p>
<h2>The service</h2>
<p>We do our best to keep Balisou working, without being able to guarantee it. Features may change or stop. Nothing here removes the rights the law gives you as a consumer.</p>
<h2>Leaving</h2>
<p>You can delete your account at any time: Settings › Account › Delete my account.</p>
<h2>Changes and contact</h2>
<p>If these rules change in an important way, we will tell you in the app. A question: ${mail}.</p>` });
}
