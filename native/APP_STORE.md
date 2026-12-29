# Balisou sur l'App Store : la marche à suivre

Tout le code est prêt (dossier `ios/`). Il reste les étapes qui demandent ton compte Apple.
Compte environ 1 h la première fois, puis chaque nouvelle version se publie en poussant un tag.

## 1. Compte Apple Developer (99 $/an)
- https://developer.apple.com/programs/enroll/ → s'inscrire en « Individuel » avec ton identifiant Apple.
- La validation prend de quelques heures à 2 jours.

## 2. Les identifiants de l'app (developer.apple.com › Certificates, IDs & Profiles › Identifiers)
1. **App ID** `com.loove.app`, avec les cases :
   - Push Notifications
   - Sign In with Apple
2. **App ID** `com.loove.app.widgets` (l'écran verrouillé / Dynamic Island), sans case particulière.

## 3. La clé des notifications (APNs) — sert aussi aux trajets en direct
- **Keys** › **+** › nom « Balisou APNs » › cocher **Apple Push Notifications service (APNs)** › Continue › Register.
- Télécharge le fichier `AuthKey_XXXXXXXXXX.p8` (une seule fois possible !) et note le **Key ID**.
- Ton **Team ID** est en haut à droite de developer.apple.com (10 caractères).
- Sur Render (service loove › Environment), ajoute :
  - `APNS_KEY_P8` = tout le contenu du fichier .p8 (avec les lignes BEGIN/END)
  - `APNS_KEY_ID` = le Key ID
  - `APNS_TEAM_ID` = le Team ID
  - `APNS_BUNDLE_ID` = `com.loove.app`
  (Claude peut le faire pour toi avec le connecteur Render : donne-lui juste ces valeurs.)

## 4. L'app dans App Store Connect (https://appstoreconnect.apple.com)
- **Apps** › **+** › Nouvelle app : iOS, nom « Balisou », langue Français, bundle `com.loove.app`, SKU `loove`.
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
- Captures d'écran 6,9" (iPhone 16 Pro Max) : Claude peut les générer.
- Description, mots-clés, catégorie **Style de vie** (ou Réseaux sociaux), âge **16+**.
- URL de confidentialité : `https://loove.onrender.com/confidentialite` ; URL d'assistance : `https://loove.onrender.com/aide`.
- **Confidentialité des données** : position (liée à l'utilisateur, pour les fonctionnalités de l'app),
  e-mail, nom, photos, contenu des messages. Aucun suivi publicitaire.
- **Notes pour la revue** (localisation « Toujours ») :
  « Balisou partage la position uniquement avec les proches choisis par l'utilisateur (couple, amis), pour suivre
  un trajet « Je rentre » et valider une mission à l'arrivée. Le partage se désactive dans Réglages. »
  Donne aussi un compte de démo (e-mail + mot de passe) avec un duo déjà formé.

### Rester original (à relire avant chaque envoi)
- **Nom** : vérifier le nom à l'INPI, à l'EUIPO et sur TMview avant chaque nouveau pays.
- **Sous-titre** : ne pas écrire « jeu de missions à deux ». Proposition : « Votre ville, votre histoire » (27 caractères).
- **Captures** : montrer d'abord ce qui nous est propre (trajet guidé, duo en direct sur la carte, compagnon à élever,
  sagas de cartes, radio, « Je rentre »). 
- **Textes** : écrits par nous.
- **Mots-clés** : jamais le nom d'une autre appli ou d'un jeu (règle 2.3.7 d'Apple).
- Ne citer aucun jeu vidéo connu, ni dans l'appli, ni sur la fiche.

**Description proposée**
> Et si votre ville devenait votre terrain de jeu à deux ?
>
> Posez une surprise au coin de la rue, suivez le trajet jusqu'au bon endroit et retrouvez-vous en direct sur la carte.
> Chaque moment partagé fait avancer votre rêve commun : un week-end, un resto, un grand voyage.
>
> • Une vraie carte de votre ville, de jour comme de nuit
> • Le guidage jusqu'au lieu, et « Je rentre » pour prévenir l'autre
> • Un compagnon à adopter et à faire grandir ensemble
> • Dix sagas de cartes illustrées à collectionner et à échanger
> • Messages, stories et appels, rien que pour vous et vos proches
>
> Tu choisis avec qui tu partages ta position, et tu arrêtes quand tu veux. Pas de publicité.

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
