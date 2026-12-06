# Omni-MediKit

**Omni-MediKit** (v1.5.0) est une application de suivi de traitement médical, sous forme de
PWA (Progressive Web App) fonctionnant à **100 % hors ligne**, installable sur
tablette et smartphone. Aucun backend, aucun serveur, aucune IA intégrée : toutes
les données restent localement sur l'appareil de l'utilisateur, dans IndexedDB.

## Voir l'application

Dépôt : https://github.com/FerrusDantioch/omni-medikit

Pour l'utiliser hors ligne, ouvre une première fois la page de l'application
hébergée (GitHub Pages), puis installe-la depuis le menu du navigateur
(« Ajouter à l'écran d'accueil »). Après cette première installation, tout
fonctionne sans aucune connexion.

## Fonctionnalités

- **Profils** : plusieurs personnes suivies (prénom, date de naissance
  éventuelle, note libre), et mode « duo » pour afficher côte à côte le suivi de
  deux personnes sur la même page.
- **Traitements médicamenteux** : date de début, date de fin calculée ou saisie,
  fréquence (quotidienne, X fois par jour, jours précis de la semaine) avec
  créneaux optionnels **Matin / Midi / Soir** pour un suivi séparé dans la vue
  « Aujourd'hui », option « traitement à vie » ; suivi des prises avec historique
  consultable ; visibilité immédiate des médicaments du jour, en cours, bientôt
  terminés et à vie.
- **Vaccins** : nom du vaccin, date de dernière injection, date de prochain
  rappel éventuelle.
- **Contacts médicaux** : médecins et professionnels de santé, globaux ou par
  personne (nom, spécialité, téléphone, adresse).
- **Urgences** : numéros d'urgence français pré-remplis (SAMU 15, Police 17,
  Pompiers 18, 112 européen, 114 sourds et malentendants, centre antipoison) avec
  appel direct en un clic via les liens `tel:`, et contact d'urgence configurable
  par personne (appel direct ou SMS pré-rédigé modifiable, via `tel:` / `sms:`).
- **Thèmes** : trois thèmes sélectionnables dans les réglages — « thème
  omni-systeme » (par défaut, inspiré du portfolio
  [omni-systeme](https://ferrusdantioch.github.io/omni-systeme/), couleur
  principale violet nuit), « sombre » et « clair ». Le choix est mémorisé
  localement et s'applique instantanément.
- **Export / import JSON (option chiffrée AES-GCM)** : sauvegarde manuelle complète des données, avec protection optionnelle par mot de passe (`AES-GCM` 256 bits, clé dérivée par `PBKDF2-SHA256`, 210 000 itérations). L'import
  valide chaque enregistrement avant de remplacer quoi que ce soit, et peut aussi
  se faire en ouvrant un fichier `.json` directement depuis le gestionnaire de
  fichiers de l'appareil (`file_handlers`). Un texte partagé vers l'application
  (`share_target`) pré-remplit le formulaire « Nouveau traitement ».
- **Mise à jour manuelle** : un bandeau « Mettre à jour » apparaît sur l'accueil
  quand une nouvelle version a été téléchargée, et un bouton « Mettre à jour »
  dans les réglages permet de chercher une mise à jour à tout moment. Rien ne
  change sans que l'utilisateur touche le bouton ; les données restent telles
  quelles.
- **Allergies en champ dédié** (plus « traitement en cas de crise allergique ») :
  affiché en évidence sur l'accueil, dans Urgences, à l'impression, et même sur
  l'écran de verrouillage via le bouton « Urgence : infos essentielles (sans
  code) » (allergies, crise, traitements à vie, contact d'urgence, en lecture
  seule).
- **Constantes** : tension, poids, température, glycémie par personne, avec
  courbes SVG d'évolution (dès 2 mesures pour un profil) et historique imprimable.
- **Stock de médicaments** : quantité initiale décomptée à chaque prise, alerte
  « stock bas ».
- **Observance** : pourcentage de prises effectuées sur 7 jours (accueil) et
  30 jours (profils).
- **Rappels de prises et de vaccins** : heure de rappel facultative par
  traitement, date de rappel des vaccins, notifications (avec autorisation du
  navigateur) quand l'application est ouverte ou en arrière-plan récent.
- **Snapshots automatiques** : un snapshot des données est gardé chaque jour
  (et avant chaque import/suppression) dans IndexedDB, les 5 plus récents sont
  conservés et restaurables depuis les réglages.
- **Fiche PDF** : bouton « Fiche PDF » dans les réglages — récapitulatif complet
  (allergies, traitements, vaccins, constantes, contacts) imprimable / enregistrable
  en PDF pour le médecin. Les onglets Traitements/Contacts/Constantes ont aussi un
  bouton « Imprimer ».
- **Taille de texte** réglable (normal / grand / très grand), persistante.
- **Données de démonstration** : ajout/suppression d'un profil exemple.
- **Transfert vers un autre appareil par QR code** (100 % hors ligne) : export
  multi-images QR compressé (gzip si disponible, blocs de 500 caractères, QR 280 px)
  + scan via `BarcodeDetector` ; la librairie QR embarquée est
  [qrcodejs](https://github.com/davidshimjs/qrcodejs) (MIT, licence dans
  `js/vendor/LICENSE-qrcodejs.txt`).
- **Verrouillage optionnel durci** par code à 4–6 chiffres à l'ouverture et après
  5 minutes en arrière-plan (`PBKDF2-SHA256` avec sel aléatoire et 210 000 itérations,
  comparaison en temps constant, migration transparente des anciens empreintes SHA-256,
  et temporisation anti-force-brute après 3 essais).
- **Recherche** dans les traitements et les contacts, **impression** de la vue
  active (liste des traitements à montrer au médecin), **raccourcis** du
  manifest (« Aujourd'hui », « Urgences »), navigation par ancre
  (`./#urgences`, etc.).

## Technique

- HTML / CSS / JS vanilla, un seul dossier autonome, aucun build, aucune
  dépendance serveur, **zéro dépendance réseau externe** (polices locales `Oxanium`,
  `Literata` et `JetBrains Mono` embarquées dans `fonts/`, aucune police Google Fonts
  ni CDN tiers) et **CSP stricte** dans `index.html` (script d'initialisation de
  thème externalisé dans `js/theme-init.js`, aucun `style=` inline).
- `manifest.json` (`"id": "/omni-medikit/"`, `"version": "1.5.0"`) + service worker
  durci (`sw.js`), stratégie **offline-first** isolée via `caches.open(CACHE)`
  (pré-cache de la coquille applicative dont les polices `.woff2`, vérification du
  cache exact avant le fallback `navigate` vers `index.html`, réponse HTTP `503`
  hors ligne pour les ressources non mises en cache, portée limitée à
  `self.registration.scope`).
- Persistance : **IndexedDB** (profils, traitements, prises, vaccins, contacts,
  réglages dont le thème), avec index (`byProfile`, `byTreatment`, `byDate`),
  dates gérées en local.
- **CI** : `.github/workflows/tests.yml` vérifie à chaque push la syntaxe JS de tous
  les scripts (dont `js/theme-init.js` et `tools/e2e/e2e.mjs`), la validité du
  manifeste (`id`, `version`, icônes), les tests unitaires (`tools/test-logique.js`),
  le test de rendu (`tools/test-ui.js`), la fraîcheur des icônes (`make-icons.js`),
  plus une suite navigateur Playwright (`tools/e2e/e2e.mjs`) : zéro requête
  externe, zéro violation CSP, service worker actif, cache exact avant `navigate`,
  fallback `503` hors ligne, QR code, thèmes persistants.
- Thèmes implémentés par **variables CSS** (`data-theme` sur `<html>`).
- **Versionnement** : la version (`1.5.0`) figure dans le champ `version` de
  `manifest.json`, dans la constante `VERSION` de `sw.js` (nom du cache
  `omni-medikit-<version>`) et dans `VERSION_APP` de `js/app.js` — à incrémenter
  à chaque publication pour que le bouton « Mettre à jour » fonctionne.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Page unique de l'application (structure, CSP stricte et vues) |
| `css/style.css` | Styles, `@font-face` locaux, graphiques SVG et thèmes (variables CSS) |
| `fonts/` | Polices embarquées (`oxanium.woff2`, `literata.woff2`, `jetbrains-mono.woff2`, `POLICES-OFL.txt`) |
| `js/theme-init.js` | Initialisation synchrone du thème et de la taille de texte (anti-FOUC) |
| `js/db.js` | Couche IndexedDB |
| `js/logique.js` | Logique pure (dates, fréquences, statuts) |
| `js/app.js` | Interface, navigation, formulaires, crypto PBKDF2/AES-GCM, SVG, QR, export/import |
| `manifest.json` | Manifeste PWA (`id: "/omni-medikit/"`, v1.5.0, icônes dont maskable) |
| `sw.js` | Service worker durci, cache isolé offline-first et fallback `503` |
| `icons/` | Icônes de l'application (PNG dont maskable + `apple-touch-icon.png` + SVG + ICO) |
| `.gitattributes` | Normalisation des fins de ligne LF et marquage binaire des icônes |
| `LICENSE` | Licence du code (`CC BY-NC-ND 4.0`) |

## Droits et licence

- **Auteur** : Ferrus Dantioch
- **Licence** : **Creative Commons Attribution - Pas d'Utilisation Commerciale - Pas de Modification 4.0 International (`CC BY-NC-ND 4.0` / `Attribution-NonCommercial-NoDerivatives 4.0 International`)** — © 2026 Ferrus Dantioch ([résumé en français](https://creativecommons.org/licenses/by-nc-nd/4.0/deed.fr)).
  En français : l'œuvre peut être partagée à condition d'en attribuer la paternité à **Ferrus Dantioch**, sans utilisation commerciale et sans modification ni création d'œuvres dérivées sans autorisation.
- **Texte complet** : voir le fichier [LICENSE](LICENSE), aligné sur les autres dépôts [omni-systeme](https://github.com/FerrusDantioch/omni-systeme).
- **Contact** : `omni-systeme.choking513@passmail.net`

Omni-MediKit a été développée par **Ferrus Dantioch** avec l'aide de l'IA.
Découvrir les autres projets de l'auteur : https://ferrusdantioch.github.io/omni-systeme/
