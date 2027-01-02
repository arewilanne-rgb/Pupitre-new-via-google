# Pupitre Cinematic 3.19.1

Sources de reprise issues de la 3.19.0 fournie. Les améliorations concernent la copie des pistes/sections, trois variantes de niveau des ambiances, la détection de version des packs et la livraison reproductible. État exact : `REPRISE-IA.md` et `reports/integration-3.19.1.md`.

## Utilisation

Les réglages d'ambiance sont dans la feuille Ambiance de chaque piste : preset, intensité 0–150 %, A/B. Pour varier une ambiance dans le morceau, modifier une section et choisir ses réglages par piste. Les variantes de jeu gardent leur identité ; une ambiance est un traitement DSP et ne constitue pas un nouvel enregistrement d'instrument.

Pour examiner l'interface sur ordinateur :

```sh
cd app/src/main/assets/www
python3 -m http.server 8000
```

Ouvrir `http://localhost:8000`. Certaines fonctions natives (scan Android, MIDI natif, fichiers partagés) exigent l'APK.

## Compilation de l'APK Cinematic exécutée pour cette livraison

Dépendances externes : JDK 17, SDK Android platform 36, build-tools 36.0.0, Python 3, outils `zip`. Adapter les chemins à l'installation locale :

```sh
export JAVA_HOME=/chemin/jdk-17
export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_SDK_ROOT=/chemin/android-sdk
export BUILD_TOOLS="$ANDROID_SDK_ROOT/build-tools/36.0.0"
bash tools/cinematic/build-apk.sh
python3 tools/cinematic/verify-delivery.py
```

Sortie : `build/cinematic/Pupitre-Cinematic-3.19.1-test.apk`, paquet `fr.pupitre.atelier.cinematic`, versionCode 77. Signature de test volontairement publique : SHA256 `74c6e91a80cf86097a1ceee8f7c81fd9a740cff792d9e9e713881cb804a88a54`. Le script vérifie signature, CRC et alignement avant de publier le fichier. Le vérificateur compare tous les assets au projet courant. L'installation sur tablette n'a pas été exécutée dans cet environnement.

Pour conserver les données lors d'une mise à jour, le paquet et la signature doivent correspondre à la version déjà installée ; conserver les sauvegardes utilisateur. La chaîne Gradle historique (`./gradlew assembleDebug`, JDK17, AGP8.9.1/Gradle8.11.1) utilise le paquet `fr.pupitre.atelier` : elle n'a pas été compilée ici et n'est pas interchangeable avec l'APK Cinematic. Le keystore public fourni sert uniquement aux versions d'essai, pas à une publication de production.

## Tests reproductibles

`npm test` utilise Node.js et ses tests intégrés. Les tests navigateur nécessitent Playwright et Chromium ; définir `CHROMIUM_PATH` et, si Playwright n'est pas installé dans le projet, `CODEX_PRIMARY_RUNTIME_NODE_MODULES`.

```sh
npm test
node tests/legato-browser.cjs
node tests/v316-browser.cjs
node tests/track-copy-browser.cjs
node tests/ambiance-browser.cjs
```

La dernière suite est longue. Filtres facultatifs : `ONLY` (expression régulière de nom de test), `INSTRUMENTS` (virgules), `TEMPLATES` (virgules), `REPORT_FILE` (nom JSON dans reports). Les seuils restent identiques. Exemple : `ONLY=cost REPORT_FILE=cout-local.json node tests/ambiance-browser.cjs`. Mesurer le coût seul, sans autre rendu concurrent. Recharger entre séries limite la mémoire accumulée par Chromium sans interface ; le script le fait entre les longues séries.

## Écoutes et sources compactes

```sh
node tools/ambiances/fin-de-livraison/ecoute.cjs build/ecoutes-wav
bash tools/ambiances/fin-de-livraison/ecoute-zip.sh build/ecoutes-wav
python3 tools/cinematic/package-sources.py
```

Les écoutes sont WAV/FLAC 44,1 kHz, 24 bits, stéréo. La conversion FLAC est vérifiée PCM identique, sans normalisation ou changement de fréquence. La référence « salle commune » et l'ambiance complète utilisent le même moteur actuel ; ce n'est pas une capture comparative d'anciens APK. ffmpeg/ffprobe sont nécessaires pour la conversion et les mesures. Le dossier d'écoute fournit les niveaux crête/RMS et les empreintes des fichiers.

Le ZIP de sources est strictement inférieur à 30 000 000 octets. Tous les sons intégrés restent identiques ; médias externes et rapports historiques volumineux sont exclus et inventoriés. Les scripts ne téléchargent ni ne redistribuent une banque propriétaire. Licences intégrées : `samples/LICENCE.txt`, manifests et rapports licences conservés.
