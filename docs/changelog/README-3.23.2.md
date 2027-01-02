# Pupitre 3.23.2 — Préparation des notes et craquements

Installer `Pupitre-Cinematic-3.23.2-test.apk` par-dessus Cinematic, sans désinstaller. Même paquet et certificat ; versionCode 84. Les banques et projets restent dans les données de l’application.

## Ce qui change

Les analyses des samples natifs et les copies de leurs boucles de tenue étaient encore déclenchées sur le fil principal lors de certaines premières notes. Elles passent dans un Worker, avec une file commune d’une préparation à la fois, partage des demandes concurrentes et priorité aux demandes de jeu. Le préchargement prépare aussi ces boucles avant de lancer la première phrase. Les notes déjà préparées démarrent directement ; une note relâchée, un contexte remplacé ou une banque remplacée pendant l’attente ne se relance pas.

Les copies de boucles, auparavant conservées dans un WeakMap sans budget explicite, ont un cache LRU de 96 Mio. Une éviction ne touche pas au buffer déjà utilisé par une voix ; la copie peut être reconstruite à l’identique. Ce budget ne comprend pas les buffers conservés par des voix, les originaux, les transferts temporaires, les réverbérations ou les autres caches. Il ne constitue pas une limite de RAM totale. Le diagnostic les affiche séparément du cache des samples.

Les contrôleurs Studio évitent les logarithmes inutiles quand leur détecteur est sous la zone d’action. Leur détecteur et leur relâchement continuent d’évoluer normalement. La sortie et les états sont identiques à la 3.23.1 dans les comparaisons automatisées, sans réduction de résolution ni de fréquence de contrôle.

Un historique borné aux 60 dernières secondes de lecture accompagne le diagnostic, même si son panneau était fermé. Il contient voix, retards du fil principal, compteurs de programmation, file de préparation et cache de boucles. Il ne contient ni PCM ni partition et ne mesure pas les décrochages matériels. Son échantillonnage s’arrête au repos.

Les 2863 fichiers audio/métadonnées embarqués, les presets, les paramètres artistiques, la polyphonie et les quatre éléments protégés sont conservés. Aucun nettoyage de banque n’est effectué.

## Vérifications et limites

65 tests unitaires et 36 scénarios navigateur passent : 6 de cette version, 13 d’effets/presets, 7 de violons et 10 de stabilité. Voir `reports/dropouts-browser.json`, `reports/dropouts-control-benchmark.json`, `reports/dropouts-preservation.json` et `reports/delivery-3.23.2-verification.json`. Les autres rapports sont historiques sauf les suites explicitement réexécutées ci-dessus. Les 110 modules JavaScript passent le contrôle de syntaxe et des imports relatifs.

Les benchmarks sont synthétiques sous Node/Chromium/Linux ; leurs temps varient avec la charge. Le Worker réduit le blocage du fil principal, sans promettre un temps total de préparation plus court. Le premier chargement peut être plus long, et une copie évincée peut demander une nouvelle préparation. Sur un WebView sans Worker utilisable, un repli conserve les mêmes calculs sur le fil principal. Les CPU audio, décrochages matériels, Bluetooth et performances physiques de la tablette restent à vérifier : cette mise à jour ne garantit pas la disparition de toute coupure. Le diagnostic fourni était au repos et ne permettait pas d’identifier une cause unique.

Les limites historiques du moteur, du FLAC segmenté transposé et du limiteur interpolé restent applicables. Aucun Java n’a changé : les classes/resources compilées de la 3.23.1 vérifiée sont réutilisées. Aucune compilation Java complète n’est revendiquée.

## Reproduire

Restaurer l’audio exact depuis l’APK livré, après vérification de son empreinte :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.23.2-test.apk
npm test
python3 tools/stability/fixtures.py
node tests/dropouts-browser.cjs
node tests/effects-browser.cjs
node tests/violin-fixes-browser.cjs
node tests/stability-browser.cjs
node tools/dropouts/benchmark-control.mjs
node --experimental-vm-modules tools/dropouts/check-modules.mjs
```

Pour les scénarios navigateur, Playwright est recherché via `CODEX_PRIMARY_RUNTIME_NODE_MODULES` et Chromium via `CHROMIUM_PATH`. Les fixtures nécessitent NumPy et FFmpeg.

Pour une reconstruction incrémentale, placer les APK et sources 3.23.1 sous `../inputs-diagnostic/`, définir `BUILD_TOOLS`, puis lancer `tools/cinematic/repack-frontend.py`. Les sources Java sont comparées à cette base avant réutilisation. Définir aussi `ANDROID_SDK_ROOT` pour `tools/cinematic/verify-delivery.py`. `tools/stability/preservation.py` compare le résultat à la 3.23.1. La construction native complète reste documentée dans `tools/cinematic/build-apk.sh`.
