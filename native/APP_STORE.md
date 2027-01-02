# Balisou sur l'App Store : la marche à suivre

Tout le code est prêt (dossier `ios/`). Il reste les étapes qui demandent ton compte Apple.
Compte environ 1 h la première fois, puis chaque nouvelle version se publie en poussant un tag.

## 1. Compte Apple Developer (99 $/an)
- https://developer.apple.com/programs/enroll/ → s'inscrire en « Individuel » avec ton identifiant Apple.
- La validation prend de quelques heures à 2 jours.

## 2. Les identifiants de l'app (developer.apple.com › Certificates, IDs & Profiles › Identifiers)
1. **App ID** `com.balisou.app`, avec les cases :
   - Push Notifications
   - Sign In with Apple
2. **App ID** `com.balisou.app.widgets` (l'écran verrouillé / Dynamic Island), sans case particulière.

## 3. La clé des notifications (APNs) — sert aussi aux trajets en direct
- **Keys** › **+** › nom « Balisou » › cocher **Apple Push Notifications service (APNs)** ET **Sign In with Apple** (Configure › App ID `com.balisou.app`) › Continue › Register.
  Cette seule clé sert aux notifications et à couper le lien avec Apple quand quelqu'un supprime son compte.
- Télécharge le fichier `AuthKey_XXXXXXXXXX.p8` (une seule fois possible !) et note le **Key ID**.
- Ton **Team ID** est en haut à droite de developer.apple.com (10 caractères).
- Sur Render (service loove › Environment), ajoute :
  - `APNS_KEY_P8` = tout le contenu du fichier .p8 (avec les lignes BEGIN/END)
  - `APNS_KEY_ID` = le Key ID
  - `APNS_TEAM_ID` = le Team ID
  - `APNS_BUNDLE_ID` = `com.balisou.app`
  À coller toi-même dans Render (jamais dans une discussion) : c'est une clé secrète.
- Ajoute aussi `REVIEW_PASSWORD` : un mot de passe d'au moins 10 caractères, inventé pour l'occasion, pour le compte de démo d'Apple.

## 4. L'app dans App Store Connect (https://appstoreconnect.apple.com)
- **Apps** › **+** › Nouvelle app : iOS, nom « Balisou », langue Français, bundle `com.balisou.app`, SKU `balisou`.
- Note l'**Apple ID** de l'app (Infos de l'app, un nombre) → à mettre dans `codemagic.yaml` (`APP_STORE_APPLE_ID`).
- **Utilisateurs et accès** › **Intégrations** › **Clés API App Store Connect** › **+** : nom « Codemagic », accès « Gestionnaire d'apps ».
  Télécharge la clé .p8, note l'**Issuer ID** et le **Key ID**.

## 5. Codemagic (compile sur Mac à ta place, 500 min gratuites/mois)
1. https://codemagic.io › se connecter avec GitHub › ajouter le dépôt `deuj91/duo-missions`.
2. **Teams › Integrations › Developer Portal** › ajouter la clé API de l'étape 4, nom **Balisou ASC**.
3. Il lit `codemagic.yaml` tout seul. Pour lancer une version :
   `git tag ios-1 && git push origin ios-1` (puis ios-2, ios-3…), ou « Start new build » dans Codemagic.
4. 20–30 min plus tard, la version est dans **TestFlight** : installe l'app TestFlight sur ton iPhone et teste.

## 6. La fiche App Store (avant de soumettre)
- **Captures d'écran 6,9"** (1320 × 2868) : à prendre sur un vrai iPhone avec la version TestFlight, pour montrer la vraie carte.
  Cinq écrans suffisent : 1) la carte avec vous deux, 2) une mission, 3) « Je rentre » en cours, 4) une discussion, 5) Mes dates.
  L'appli est réservée à l'iPhone : pas de captures iPad à fournir.
- Catégorie **Réseaux sociaux** (ou Style de vie). Âge : répondre honnêtement au questionnaire (messagerie entre personnes,
  contenus créés par les utilisateurs, position). L'appli accepte les 13 ans et plus.
- URL de confidentialité : `https://loove.onrender.com/privacy` ; assistance : `https://loove.onrender.com/aide` ; conditions : `https://loove.onrender.com/terms`.
- **Confidentialité des données** (les mêmes réponses que `ios/App/App/PrivacyInfo.xcprivacy`) : nom, e-mail, position exacte, messages,
  photos et vidéos, sons, autres contenus, identifiants d'utilisateur et d'appareil, historique de recherche (musique), autres données
  (date de naissance) : liés à la personne, pour le fonctionnement de l'appli. Plantages : non liés. **Aucun suivi publicitaire.**
- **Statut de commerçant (DSA)** : Apple le demande pour l'Europe. Si tu es commerçant, ton adresse, ton téléphone et ton e-mail sont affichés.
- **Connexion pour la revue** : `demo@balisou.test` + le mot de passe mis dans `REVIEW_PASSWORD`.
- **Notes pour la revue** (à coller, en anglais) :

> Demo account: a couple is already set up (partner "Léa"), with missions, a map and a chat.
> Location "Always": used only to share the position with people the user explicitly picked, to follow an "On my way home" trip and to
> confirm a mission on arrival. It can be stopped at any time in Settings.
> Background audio: the "Écran éteint" tab of the music screen plays Audius tracks. YouTube videos stop in the background.
> User content: hold a message > "Signaler" (report); flag button on stories; block from a friend's card; offensive words are hidden;
> terms accepted at sign-up; reports are handled within 24 hours and accounts can be suspended.
> Account deletion: Réglages > Compte > Supprimer mon compte.
> Coins are only earned in the app: nothing is sold on iPhone.
> Native features: background location, Live Activity and Dynamic Island for trips, Face ID lock, haptics, actionable notifications, Sign in with Apple.

### Rester original (à relire avant chaque envoi)
- **Nom** : vérifier le nom à l'INPI, à l'EUIPO et sur TMview avant chaque nouveau pays.
- **Sous-titre** : ne pas écrire « jeu de missions à deux ». Proposition : « Votre ville, votre histoire » (27 caractères).
- **Captures** : montrer d'abord ce qui nous est propre (trajet guidé, duo en direct sur la carte, compagnon à élever,
  sagas de cartes, radio, « Je rentre »). 
- **Textes** : écrits par nous.
- **Mots-clés** : jamais le nom d'une autre appli ou d'un jeu (règle 2.3.7 d'Apple).
- Ne citer aucun jeu vidéo connu, ni dans l'appli, ni sur la fiche.

**Sous-titre** (30 caractères max) : « Carte, missions et proches »
**Mots-clés** (100 max) : `couple,amis,position,carte,trajet,rappel,anniversaire,mission,famille,localisation,duo,chat`

**Description proposée** (à relire, sans les fonctions cachées de `shared/features.js`)
> Vois où sont tes proches, envoie-leur des missions, n'oublie plus vos dates.
>
> Balisou se vit à deux, entre amis ou en famille, sur une vraie carte de ta ville.
>
> • Ta position en direct, seulement avec les personnes que tu choisis
> • Des missions à faire au bon endroit : un café à rapporter, un colis, une surprise. Elles se valident à l'arrivée
> • « Je rentre » : ton trajet se suit jusqu'à l'écran verrouillé
> • Vos dates importantes avec des rappels
> • Messages, vocaux, stories et appels
> • De la musique à écouter ensemble
> • Un compagnon à faire grandir et des cartes illustrées à collectionner
>
> Tu choisis qui te voit, et tu arrêtes quand tu veux. Pas de publicité.

**Phrase à ajouter aux notes pour la revue** : « Cette appli est une création originale. Elle comprend le guidage GPS,
un compagnon virtuel, une collection de cartes, une messagerie, des stories et des appels. »

## Ce que l'app native ajoute au site
| | Site / PWA | App iPhone |
|---|---|---|
| Position envoyée app fermée | non | **oui** (arrière-plan) |
| Notifications | si ajoutée à l'écran d'accueil | **toujours** (APNs) |
| Trajet en direct sur l'écran verrouillé / Dynamic Island | non | **oui** (iOS 16.2+, démarrage auto iOS 17.2+) |
| « Continuer avec Apple » | non | **oui** |
| Battement de cœur « Pense à toi » | vibration (Android) | **retour haptique** |
| Boutons sous les notifications (aussi sur l'**Apple Watch**) : « Renvoyer 💓 », « Oui, je rentre 🏠 », « Valider ✓ », « Répondre ❤️ » | non | **oui** |

## Fichiers
- `ios/App/App/LooveNative.swift` : connexion Apple + trajets en direct (pont vers le JS `client/src/native.js`).
- `ios/App/LooveWidgets/` : l'affichage écran verrouillé / Dynamic Island (`TripLiveActivity.swift`).
- `ios/App/Shared/TripAttributes.swift` : les données d'un trajet, partagées app ↔ widget ↔ serveur.
- `server/apns.js` : envoi des notifications et des mises à jour de trajet à Apple.
- `codemagic.yaml` : la compilation et l'envoi à TestFlight.
