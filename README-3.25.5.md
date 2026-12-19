# Pupitre 3.25.5 — Reprise et reconstruction

Lire `Pupitre-3.25.5-Mark-Slinky-et-tests.md` et `reports/mark-slinky-3.25.5-summary.json`. Base 3.25.4 ; cible Tab S8 Ultra **8 Go** ; versionCode **93**. Même paquet et certificat de test.

Mark : huit articulations progressives pour le DSPRESET exact reconnu, boucles en fondu bornées explicitement à la demi-boucle, filtre, IR originale, réverbération adaptée Pupitre, CC1/CC11, réglages et automation. Seize anciens choix statiques conservés. Trois WAV utilisateur réels servent aux tests sonores ; la banque complète n’est pas présente.

Slinky : le SFZ utilisateur exact est maintenant dans `tests/fixtures/Slinky-Violin-user.sfz`. 84 zones importées sans réduction via les deux parcours, ancien rejet reproduit, boucles et réouverture vérifiées avec des WAV générés aux longueurs déclarées. **Les WAV originaux ne sont pas disponibles ; ne pas présenter ces essais comme une écoute Slinky réelle.** Le moteur et l’APK 3.25.5 restent inchangés ; la réception du SFZ complète seulement tests et documentation.

Les tests sont Linux/Chromium uniquement. Aucun appareil ou émulateur Android. Les quatre éléments protégés, projets et sons historiques sont conservés.

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.25.5-test.apk
npm test
node --experimental-vm-modules tools/dropouts/check-modules.mjs
# Définir CHROMIUM_PATH ; Playwright dans CODEX_PRIMARY_RUNTIME_NODE_MODULES.
node tests/mark-progressive-browser.cjs
node tests/sfz-bounds-browser.cjs
node tests/slinky-user-browser.cjs
node tests/violin-experiments-browser.cjs
node tests/decent-browser.cjs
node tests/external-browser.cjs
node tests/pcm-store-browser.cjs
node tests/reload-browser.cjs --baseline
node tests/reload-browser.cjs
node tests/session-resources.cjs
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools bash tools/cinematic/build-apk.sh
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools python3 tools/cinematic/verify-delivery.py
```

Prérequis : JDK 17 avec compilateur, `ANDROID_SDK_ROOT/platforms/android-36/android.jar`, build-tools Android 36. La voie Java du script a été exécutée ; la voie Gradle/Kotlin n’a pas été vérifiée dans cette livraison.

Les trois WAV Mark de `tests/fixtures/mark` sont des fichiers personnels fournis par l’utilisateur, avec leurs empreintes dans SOURCES.json. Ne pas en déduire un droit de distribution publique. Les autres fixtures et rapports historiques gardent leurs limites documentées. Le pack de test des violoncelles contient seulement trois régions réelles, pas la banque complète.
