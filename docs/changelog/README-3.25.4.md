# Pupitre 3.25.4 — Sources et vérification

Lire `Pupitre-3.25.4-Chargements-et-tests.md` et `reports/reload-3.25.4-summary.json`. Cible Galaxy Tab S8 Ultra **8 Go**. VersionCode **92**, même paquet et certificat que la 3.25.3. Cette livraison finalise le cache natif commencé dans le checkpoint 3.25.4. Boucles/effets/mélange CC1 Mark et correction Slinky ne sont pas inclus.

Le ZIP compact conserve les sources, tests et rapports. Les médias embarqués se restaurent sans conversion depuis l’APK 3.25.4 exacte, dont l’empreinte est vérifiée :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.25.4-test.apk
npm test
node --experimental-vm-modules tools/dropouts/check-modules.mjs
# Playwright disponible dans CODEX_PRIMARY_RUNTIME_NODE_MODULES ; définir CHROMIUM_PATH.
node tests/reload-browser.cjs --baseline
node tests/reload-browser.cjs
node tests/pcm-store-browser.cjs
node tests/decent-browser.cjs
node tests/external-browser.cjs
node tests/violin-experiments-browser.cjs
node tests/session-resources.cjs
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools bash tools/cinematic/build-apk.sh
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools python3 tools/cinematic/verify-delivery.py
```

JDK 17 avec compilateur, plateforme Android 36 et build-tools 36. `ANDROID_SDK_ROOT/platforms/android-36/android.jar` doit exister. La voie Java du script a été compilée ici ; la voie Gradle/Kotlin n’a pas été exécutée.

`tests/fixtures/reload/cellos.zip` contient trois échantillons représentatifs réels CC0 des violoncelles natifs, issus de VSCO 2 CE / Versilian Studios. `tests/fixtures/reload/{samples,audio}.js` vient de l’APK 3.25.3 et permet le contrôle avant/après. Les anciennes fixtures externes absentes restent nécessaires aux suites historiques qui les utilisent ; ne pas présenter toutes les anciennes suites comme relancées.

Les résultats sont sur Linux/Chromium uniquement. Installation, écoute, latence, mémoire du processus et coupures sur tablette restent à valider. Les appellations VC/Arco/Arco simple de la tablette ne sont pas associées ici à un fichier diagnostic précis.
