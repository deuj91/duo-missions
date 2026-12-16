# Duo Missions — V4

Une application de couple façon jeu en monde ouvert. Chacun donne à l'autre des missions du quotidien, posées sur la **vraie carte de votre ville**. Une mission réussie rapporte de l'argent du jeu ($), à dépenser dans la boutique de récompenses offertes par l'autre.

## Ce que fait l'app

| | |
|---|---|
| **Écran du duo** | Vos deux portraits façon sélection de personnages (avec vos photos), rangs, barre **Complicité (x/4)**, argent et objectif commun |
| **Carte** | Plan OpenStreetMap redessiné en bleu (noms de rues nets), **mode nuit** néon et mode **auto** selon l'heure, balises par catégorie avec cœur et distance (« 1,04 km »), argent en haut à droite |
| **Suivi GPS** | La carte **te suit toute seule** pendant que tu marches (flèche dans ta direction). Si tu la déplaces du doigt, elle s'arrête ; le bouton flèche la remet en suivi |
| **Ton duo en direct** | Si l'autre partage sa position (au choix, désactivable), sa photo apparaît et bouge sur ta carte (« Léa · il y a 2 min ») |
| **Trajet et arrivée** | Ouvrir une mission montre le trajet en pointillés de toi jusqu'au lieu ; en arrivant sur place, alerte « Tu es arrivé·e ! » |
| **Missions** | Titre, message, catégorie, récompense de $100 à $2,500, **échéance** (1 h, 3 h, ce soir, demain ou date précise), lieu en touchant la carte, avec « Ma position » ou en cherchant une adresse |
| **Fiche mission** | « + ♥ Léa appréciera ça », adresse, distance, compte à rebours, bouton **Itinéraire** (Plans / Google Maps) |
| **Preuve en photo** | « C'est fait ! » avec photo facultative, que l'autre voit en grand avant de valider |
| **Validation** | Bandeau **Mission réussie !** avec fanfare (son original) et vibration, ou « Pas encore » |
| **Brief** | Toutes les missions : à valider, les tiennes (triées par échéance), celles données, journal |
| **Progression** | 5 rangs (Recrue → Légende), compteurs, séries de jours, **12 succès** à débloquer |
| **Objectif du duo** | Un rêve commun (« Week-end à Rome », $5,000) qui avance avec chaque mission réussie |
| **Boutique** | Chacun propose ses récompenses, l'autre les débloque avec son argent, puis on marque « Offert » |
| **Notifications** | En direct dans l'app, et **sur l'écran verrouillé** (iPhone : app installée sur l'écran d'accueil, iOS 16.4 ou plus). Rappel automatique 1 h avant une échéance |
| **Mises à jour** | Quand tu déploies une nouvelle version, l'app installée propose « Nouvelle version disponible — toucher pour recharger » |
| **Comptes** | Email + mot de passe, duo relié par un code ou un **lien d'invitation**. Plusieurs couples peuvent utiliser la même app, chacun voit seulement ses données |

## Mise en ligne (environ 20 minutes, gratuit)

Trois comptes gratuits : **GitHub** (pour le code), **Neon** (pour la base de données) et **Render** (pour héberger l'app).

1. **GitHub** : crée un dépôt **privé** `duo-missions`, puis « uploading an existing file » et glisse **le contenu** du dossier.
2. **Neon** (neon.com) : crée un projet, puis copie la *connection string* (`postgresql://…`) dans **Connect**.
3. **Render** (render.com, connexion avec GitHub) : **New → Blueprint**, choisis le dépôt. Colle la connection string Neon dans `DATABASE_URL`. `JWT_SECRET` est généré tout seul. Lance le déploiement.
4. **Sur vos deux iPhone** : ouvre l'adresse `https://duo-missions-xxxx.onrender.com` dans **Safari**, puis Partager → **Sur l'écran d'accueil**. Ouvre l'app depuis l'icône, crée ton compte, puis « Créer notre couple » et envoie le lien d'invitation. Dans ⚙ Réglages, active **Notifications**.

Les clés des notifications sont créées toutes seules au premier démarrage et gardées dans la base. Pour les fixer toi-même : variables `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:ton@email`).

**Offre gratuite de Render :** le serveur s'endort après 15 minutes sans visite et met environ une minute à se réveiller. Pendant son sommeil, les rappels d'échéance attendent le réveil. L'offre *Starter* (7 $/mois) le garde éveillé. Vos données restent chez Neon dans tous les cas.

**Mise à jour depuis la V2 ou la V3 :** remplace les fichiers du dépôt et redéploie. La base existante est complétée automatiquement, sans perte de données (les montants V2 s'affichent désormais en $).

**À savoir sur la position :** sur iPhone, une app web ne peut utiliser le GPS que lorsqu'elle est ouverte à l'écran. Le suivi et le partage de position s'arrêtent donc quand l'app est en arrière-plan ou que le téléphone est verrouillé, et reprennent à la réouverture. Le partage est désactivé par défaut et chacun l'active pour lui-même.

## Lancer sur un ordinateur

```bash
npm install
npm run build && npm start        # http://localhost:3000 (base embarquée dans ./data, aucune install)
npm run dev                       # API (:3000)   +   npm run dev:client   # interface (:5173)
```

## Tests

```bash
npm test                                  # 20 séries : API complète + règles du jeu (base embarquée)
TEST_DATABASE_URL=postgres://… npm test   # la même chose sur un vrai PostgreSQL
npm run build
python3 test/e2e.py                       # 2 téléphones jouent une partie complète, GPS en mouvement : 22 étapes + audit d'accessibilité
python3 test/edge.py                      # GPS refusé, écran 320 px, réseau coupé, mode développeur
python3 test/push_sw.py                   # notification de l'écran verrouillé + détection d'une nouvelle version
python3 test/map_preview.py               # captures de la carte jour / nuit (test/screens)
```
Les tests navigateur demandent Playwright (`pip install playwright && playwright install chromium`). `openssl` sert à créer un certificat de test local.

## Architecture

```
server/   Node 22 + Express 5 — API REST, comptes (scrypt + JWT), synchro en direct (SSE), Web Push (VAPID)
          db.js : PostgreSQL via DATABASE_URL, sinon PGlite (PostgreSQL embarqué) ; migrations automatiques
client/   React 19 + Leaflet (tuiles OpenStreetMap / CARTO), Nominatim, PWA (manifest + service worker)
test/     api.test.js, lib.test.js (node:test) · e2e.py, edge.py, push_sw.py (Playwright)
```

Sécurité :
- Mots de passe hachés (scrypt), connexions limitées en cas de tentatives répétées.
- Chaque donnée et chaque photo est limitée au duo ; photos vérifiées (vrai fichier image, 1,2 Mo max, réduites sur le téléphone).
- Actions contrôlées côté serveur : seul le receveur termine une mission, seul le donneur la valide.
- Achats en transaction : le solde ne devient jamais négatif, même avec deux achats simultanés.
- Notifications envoyées uniquement aux services officiels d'Apple, Google, Mozilla et Microsoft.
- Position partagée seulement sur accord, visible uniquement par le partenaire, effacée dès qu'on arrête.
- En-têtes de sécurité, dont la CSP.

## Pistes pour la suite

Missions récurrentes · Mot de passe oublié par email · Défis à deux (missions communes) · Version App Store / Play Store

Carte : © OpenStreetMap contributors, © CARTO. Recherche d'adresse : Nominatim. Ces services gratuits conviennent à un usage personnel. Pour un lancement grand public, prévoir un fournisseur avec clé (MapTiler, Stadia…).
