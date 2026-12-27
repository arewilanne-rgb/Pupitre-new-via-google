# Pupitre 3.25.1 — Import des grosses banques Decent Sampler

Cible : Samsung Galaxy Tab S8 Ultra, **8 Go de RAM**. Paquet `fr.pupitre.atelier.cinematic`, versionCode **89**, même certificat que la 3.25.0. Installer par-dessus sans désinstaller ni effacer les données.

Lire `Pupitre-3.25.1-Import-Decent-et-tests.md` pour les résultats et les limites. Cette livraison conserve toutes les corrections audio 3.25.0 ; leur rapport historique reste inclus dans les sources.

## Reconstruction exacte

Les gros médias sont omis de ce ZIP ; les restaurer depuis l’APK 3.25.1 vérifiée, sans conversion :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.25.1-test.apk
npm test
node --experimental-vm-modules tools/dropouts/check-modules.mjs
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools bash tools/cinematic/build-apk.sh
```

Le SDK doit fournir `platforms/android-36/android.jar` et les build-tools 36 (aapt2, d8, zipalign, apksigner). Java 17 avec module jdk.compiler suffit si javac n’est pas exposé. La compilation native complète a été exécutée pour cette version.

Tests navigateur, en série, avec Playwright dans `CODEX_PRIMARY_RUNTIME_NODE_MODULES` et un Chromium fourni dans `CHROMIUM_PATH` :

```sh
node tests/decent-large.cjs
node tests/decent-browser.cjs
node tests/external-browser.cjs
java com.sun.tools.javac.Main -d build/native-tests app/src/main/java/fr/pupitre/atelier/StorageWalker.java tests/StorageWalkerTest.java
java -cp build/native-tests StorageWalkerTest
```

`--baseline` sur le test decent-large utilise le même scénario pour capturer le refus de la 3.25.0. Le ZIP de 600 Mio est une archive sparse simulée au contenu utile réduit ; le dossier de 408 Mio est réellement généré et écrit dans IndexedDB. Les essais ne constituent pas une mesure de RAM physique Android.

## Utilisation

Pour Violin Experiments : Banques de sons → Instruments externes → Violin Experiments → Choisir le ZIP / DSLibrary. Choisir un preset, lire les fonctions non reproduites affichées, puis Installer cet instrument. Cet assistant propose une cartographie statique explicite ; les effets et bindings du lecteur Decent ne sont pas exécutés.

L’import général et le scan savent aussi copier les banques Decent statiques compatibles de plus de 400 Mio, y compris dans un dossier extrait. Le lecteur strict refuse explicitement les fonctions non prises en charge. La limite de 128 Mio par fichier audio et la disponibilité de stockage restent applicables. Aucun échantillon n’est supprimé pour faire tenir une banque.

L’archive exacte Mark__Nowa__Taylor_Violin_Experiments_Decent_Sampler n’a pas été fournie et n’a pas été validée. Aucun test sur tablette physique ni émulateur Android.
