# Pupitre 3.25.3 — Violin Experiments, compatibilité statique

Cible : Galaxy Tab S8 Ultra **8 Go**. Base 3.25.2, versionCode **91**, paquet et certificat inchangés. Lire `Pupitre-3.25.3-Import-Mark-et-tests.md` pour la portée et les résultats. La reproduction complète des boucles avec fondu, effets Decent et mélange progressif CC1 reste à développer et vérifier avec les WAV et IR d’origine.

## Utiliser cette version statique

Installer par-dessus, sans désinstaller ni effacer les données. Banques de sons → Instruments externes → Violin Experiments → Choisir le ZIP / DSLibrary original contenant le preset et ses WAV → choisir une variante dans le nouveau menu → lire les limites → Installer cette variante statique.

Le DSPRESET seul ne contient aucun son. Le scan général reste strict et indique ce chemin dédié. Les 16 choix correspondent à huit articulations, chacune Naturel / Expérimental enregistré. Les WAV de la sélection sont conservés, avec les nuances, RR et décalages ; le moteur lit chaque son à durée finie. Boucles avec fondu, effets, CC1 et CC11 du preset ne sont pas exécutés. Il ne s’agit pas d’un portage intégral du lecteur Decent. Le mode n’est activé que pour l’empreinte du preset réellement fourni ; une révision inconnue n’est pas simplifiée automatiquement.

## Reconstruire et vérifier

Les médias sont omis du ZIP de sources et restaurables depuis l’APK exacte :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.25.3-test.apk
npm test
node --experimental-vm-modules tools/dropouts/check-modules.mjs
node tests/violin-experiments-browser.cjs
node tests/decent-browser.cjs
node tests/external-browser.cjs
node tests/decent-large.cjs
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools bash tools/cinematic/build-apk.sh
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools python3 tools/cinematic/verify-delivery.py
```

Tests navigateur : Playwright dans `CODEX_PRIMARY_RUNTIME_NODE_MODULES`, Chromium dans `CHROMIUM_PATH`. Tests en série. Java 17 avec jdk.compiler, plateforme Android 36 et build-tools Android 36 pour compiler. Le format/stockage des projets et presets, les quatre éléments protégés et le moteur audio 3.25.2 sont conservés. Aucun test sur tablette physique ; le XML utilisateur a été testé avec des WAV générés, pas avec les enregistrements de la banque complète. Les anciens rapports du ZIP sont historiques.
