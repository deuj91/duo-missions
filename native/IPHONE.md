# Balisou sur iPhone (appli native)

L'appli native est une coquille Capacitor autour de Balisou : elle affiche le site en ligne
(`https://loove.onrender.com`), donc chaque mise à jour du site arrive aussi dans l'appli,
sans repasser par l'App Store. Elle ajoute ce qu'un site ne peut pas faire : **la position envoyée
même quand l'appli est fermée** (comme Localiser ou Waze).

## Ce qu'il faut
- Un Mac avec Xcode (ou un service de compilation en ligne qui a des Mac, par exemple Codemagic).
- Un compte Apple Developer (99 $/an) pour TestFlight et l'App Store.

> **Le projet iPhone est maintenant prêt dans `ios/`** (widget écran verrouillé, notifications Apple, connexion Apple compris).
> Pour publier sans Mac, suis **`native/APP_STORE.md`** (Codemagic + TestFlight). La suite de ce fichier sert si tu as un Mac.

## Fabriquer le projet iPhone (sur le Mac, une fois)
```bash
git clone https://github.com/deuj91/duo-missions && cd duo-missions
npm install
npm run build
npx cap sync ios   # le dossier ios/ existe déjà
npx cap open ios   # ouvre Xcode
```

## Réglages dans Xcode
1. **Signing & Capabilities** → choisir l'équipe Apple Developer.
2. **+ Capability** → **Background Modes** → cocher **Location updates**.
3. **+ Capability** → **Push Notifications** (pour plus tard).
4. Dans **Info.plist**, ajouter les phrases montrées à l'utilisateur :
   - `NSLocationWhenInUseUsageDescription` : « Balisou affiche ta position sur la carte de ton couple et valide les missions à ton arrivée. »
   - `NSLocationAlwaysAndWhenInUseUsageDescription` : « Pour que ton couple te voie même quand Balisou est fermée, comme avec Localiser. Tu peux l'arrêter à tout moment dans les réglages de Balisou. »
   - `NSMicrophoneUsageDescription` : « Pour enregistrer des messages vocaux. »
   - `NSCameraUsageDescription` / `NSPhotoLibraryUsageDescription` : « Pour envoyer des photos et ajouter des souvenirs. »
5. Lancer sur l'iPhone branché (▶), puis **Product → Archive** pour TestFlight.

## Pour la validation Apple
Apple demande pourquoi l'appli utilise la position « Toujours ». Réponse à donner :
partage de position entre deux personnes d'un couple qui l'ont choisi, visible seulement par le
partenaire, désactivable dans les réglages, avec un message permanent quand le partage est actif.

## Comment ça marche dans le code
- `capacitor.config.json` : l'appli charge le site en ligne.
- `client/src/native.js` : dans l'appli seulement, un suivi en arrière-plan
  (`@capacitor-community/background-geolocation`) envoie la position à `/api/location`
  toutes les 20 s ou tous les 30 m, tant que « Partager ma position » est activé.
