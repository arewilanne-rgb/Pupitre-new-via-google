# Pupitre 3.24.1 — Gratuité explicite et quatre fiches d’import

Installer l’APK Cinematic 3.24.1 par-dessus l’actuel, sans désinstaller. Même paquet/certificat, versionCode87. Ouvrir Réglages → Banques → Instruments externes — gratuits et payants.

Quatre fiches gratuites sont ajoutées : Slinky Violin, Violin Experiments, Marxophone, Box Violin Harmonics. Les sept anciens profils payants restent accessibles dans une section repliée. Une liste de vingt offres gratuites figure dans l’application et dans `Pupitre-3.24.1-Instruments-gratuits-et-tests.md`.

Les fichiers des éditeurs ne sont pas fournis : leur site demande une adresse e-mail. Aucun formulaire n’a été soumis ni abonnement créé. Télécharger ses ZIP originaux, puis les importer ; Box Violin Harmonics exige la version SFZ. Les échantillons ne sont pas remplacés par des approximations, et un profil seul ne devient pas un instrument jouable. Les vrais presets ne sont pas encore validés ; seuls les parcours avec fixtures synthétiques le sont. Les limites statiques de la 3.24.0 restent applicables.

80 tests unitaires, 41 scénarios navigateur (23 import/UI, 10 Decent, 8 sortie) et 120 modules JS. Les rapports actuels sont `reports/free-instruments-3.24.1-summary.json`, `reports/external-tests.json`, `reports/decent-tests.json`, `reports/output-browser.json`, `reports/unit-3.24.1.log`, `reports/modules-3.24.1.log`, `reports/free-instruments-preservation.json` et `reports/delivery-3.24.1-verification.json`. Les autres rapports/README sont historiques. Aucun test physique Android ni résultat matériel revendiqué.

Les 2863 fichiers audio/métadonnées, le moteur, les presets, les réglages artistiques et les parties natives restent identiques à la 3.24.0. Aucun nettoyage des quatre éléments protégés.

## Reproduire

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.24.1-test.apk
npm test
python3 tools/external/make-fixtures.py
node tests/external-browser.cjs
node tests/decent-browser.cjs
node tests/output-browser.cjs
node --experimental-vm-modules tools/dropouts/check-modules.mjs
```

Playwright via `CODEX_PRIMARY_RUNTIME_NODE_MODULES`, navigateur via `CHROMIUM_PATH`. Les fixtures des trois suites courantes sont incluses sous forme de sources/JSON ou réutilisent les probes restaurées depuis l’APK. Aucun sample d’éditeur n’est requis pour ces tests.

Le build exécuté reconditionne les assets en gardant le bytecode et les ressources vérifiés de la 3.24.0. Il attend les fichiers d’origine dans `../pupitre-3.24.0/build/` (`cinematic/Pupitre-Cinematic-3.24.0-test.apk` et `Pupitre-3.24.0-Sources-IA.zip`). Définir `BUILD_TOOLS` vers les outils Android et `ANDROID_SDK_ROOT` pour la vérification. La clé de test existante est réutilisée.

```sh
python3 tools/cinematic/repack-frontend.py
python3 tools/cinematic/verify-delivery.py
python3 tools/stability/preservation.py
node tools/external/document-free-catalog.mjs
python3 tools/stability/package-sources.py
```

`document-free-catalog.mjs` vérifie les rapports courants et produit le guide avec les vingt liens. La restauration des sons exige le SHA256 exact de cet APK, sans conversion. Le chemin Gradle est conservé mais n’a pas servi à ce build.
