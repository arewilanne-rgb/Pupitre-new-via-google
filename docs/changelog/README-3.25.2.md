# Pupitre 3.25.2 — Libération des ressources audio

Base exacte : **3.25.1**, versionCode 89. Nouvelle versionCode **90**, paquet `fr.pupitre.atelier.cinematic`. Cible : Samsung Galaxy Tab S8 Ultra **8 Go**. Lire `Pupitre-3.25.2-Stabilite-et-tests.md` et `reports/session-3.25.2-summary.json` pour les mesures et leurs limites.

Installer l’APK par-dessus la version précédente, sans désinstaller ni effacer les données. Même certificat de test : aucune migration du stockage des projets, des banques ou des presets. La conservation des données sur une tablette physique reste à confirmer sur cet appareil.

## Reconstruire

Ce ZIP contient les sources Java/Kotlin/JavaScript, ressources, tests, rapports et la clé de signature de test héritée. Les 2 860 médias audio sont dans l’APK et doivent être restaurés sans conversion :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.25.2-test.apk
npm test
node --experimental-vm-modules tools/dropouts/check-modules.mjs
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools bash tools/cinematic/build-apk.sh
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools python3 tools/cinematic/verify-delivery.py
```

Java 17 avec `jdk.compiler`, plateforme Android 36 et build-tools Android 36 nécessaires. La compilation native complète a été exécutée dans cette livraison. Le script refuse une autre APK lors de la restauration grâce à son SHA-256 dans le rapport de livraison.

## Refaire les essais navigateur

Playwright doit être accessible dans `CODEX_PRIMARY_RUNTIME_NODE_MODULES`; définir `CHROMIUM_PATH` vers Chromium. Exécuter les suites l’une après l’autre pour éviter de biaiser les temps et l’horloge :

```sh
node tests/session-resources.cjs --baseline
node tests/session-resources.cjs
node tests/session-ownership.cjs --baseline
node tests/session-ownership.cjs
node tests/session-audio.cjs --quick
node tests/saturation-projects.cjs
node tests/output-browser.cjs --skip-processor-probe
node tests/violin-fixes-browser.cjs
node tests/effects-browser.cjs
node tests/decent-large.cjs
node tests/decent-browser.cjs
node tests/external-browser.cjs
node tests/session-endurance.cjs
PUPITRE_ENDURANCE_MS=60000 node tests/session-endurance.cjs --baseline
PUPITRE_ENDURANCE_MS=60000 node tests/session-endurance.cjs
```

Le fichier `tests/fixtures/session/audio-3.25.1.js` est la copie exacte du moteur de l’APK 3.25.1 vérifiée. Les essais avant/après le servent avec ses dépendances restées identiques. Aucun besoin de repartir d’une 3.25.0. Les autres anciens rapports et tests sont historiques ; leur présence ne signifie pas qu’ils ont tous été réexécutés pour la 3.25.2. Le rapport brut `decent-large-after.json` garde l’ancien libellé de version du banc, mais les essais `current-decent-large.log` sont exécutés sur les sources 3.25.2.

## Sur la tablette

Reprendre un projet connu avec violons et effets, jouer au moins cinq minutes, changer quelques presets et projets, puis vérifier l’import et la réouverture d’une banque Decent. Exporter le diagnostic après le symptôme si une coupure réapparaît. Le nouveau diagnostic annonce bien 3.25.2 et expose les références de polyphonie et les points de connexion de sidechain. Aucun résultat de ce protocole sur la tablette n’est revendiqué ici.
