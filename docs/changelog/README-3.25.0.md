# Pupitre 3.25.0 — Réduction des travaux bloquants

Cible : **Samsung Galaxy Tab S8 Ultra, 8 Go de RAM**. VersionCode 88, paquet `fr.pupitre.atelier.cinematic`, certificat identique à la 3.24.1. Installer par-dessus, sans désinstaller ni effacer les données.

Lire `Pupitre-3.25.0-Stabilite-et-tests.md` et `reports/saturation-3.25.0-summary.json` : corrections, mesures avant/après et limites. Les anciens README/rapports sont historiques. Aucun nettoyage des quatre éléments protégés ; sons, presets, réglages artistiques et plafonds de voix préservés.

Corrections : préparation asynchrone des réponses de salle avec worker/repli coopératif exact ; indexation des zones, keyswitches et identifiants ; abandon des préchargements obsolètes avec demandes partagées ; libération des bus d’écoute après les notes et les queues d’inserts. Diagnostic v4 avec mesures récentes distinctes des compteurs cumulatifs.

## Sources et reconstruction

L’archive de sources reste sous 30 Mo. Les fichiers audio intégrés sont dans l’APK ; les restaurer exactement, sans conversion, avec :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.25.0-test.apk
npm test
node --experimental-vm-modules tools/dropouts/check-modules.mjs
```

Le SHA-256 exact de l’APK est vérifié avant extraction, dans `reports/delivery-3.25.0-verification.json`. `EXCLUS-3.25.0.json` liste les médias/builds omis de l’archive, sans suppression dans l’application.

Cette livraison réutilise le code Java et les ressources Android compilées de la 3.24.1, vérifiés contre leurs sources. Elle remplace les assets, met à jour le manifeste binaire, aligne l’APK et la signe avec la même clé. Commandes exécutées :

```sh
BUILD_TOOLS=/chemin/build-tools python3 tools/cinematic/repack-frontend.py
ANDROID_SDK_ROOT=/chemin/sdk BUILD_TOOLS=/chemin/build-tools python3 tools/cinematic/verify-delivery.py
python3 tools/stability/preservation.py
python3 tools/stability/package-sources.py
```

Le reconditionnement attend l’APK et les sources ZIP 3.24.1 sous `../pupitre-3.24.1/build/`, comme indiqué dans le script. Pour reconstruire complètement Java et ressources à partir des sources restaurées : Java, SDK Android 36, aapt2/d8/zipalign/apksigner et `tools/cinematic/build-apk.sh`. Cette compilation native complète n’a pas été relancée ici. Le projet Gradle historique porte un autre identifiant d’application ; la procédure Cinematic produit le paquet attendu pour cette mise à jour.

Tests navigateur : Node, Playwright via `CODEX_PRIMARY_RUNTIME_NODE_MODULES`, Chromium via `CHROMIUM_PATH`. Générer les fixtures avec `python3 tools/stability/fixtures.py` (NumPy/ffmpeg) et `python3 tools/external/make-fixtures.py`. Les tests avant/après demandent les sources restaurées 3.24.1 dans le dossier voisin. Exécuter les essais audio **en série**, sans compilation ou benchmark parallèle.

```sh
node tests/saturation-benchmark.cjs --baseline
node tests/saturation-benchmark.cjs
node tests/saturation-projects.cjs
node tests/saturation-browser.cjs --endurance
```

## Vérification sur la tablette

1. Installer la mise à jour sans désinstaller. Vérifier la version et la présence des projets, banques, presets et réglages personnels.
2. Rejouer le même passage problématique à froid, puis après préparation ; conserver instruments, effets et sortie pour comparer. Tester accords denses, notes rapides, violons liés et aigus.
3. Pendant 10 à 15 minutes, changer projets, instruments, presets et effets, modifier un réglage en lecture, arrêter/reprendre et passer en arrière-plan. Laisser sonner les fins de notes et de réverbération.
4. Tester séparément haut-parleurs, casque et Bluetooth. Si un incident survient, exporter Réglages → Diagnostic audio **pendant l’incident**, puis après arrêt, en notant projet, passage, sortie et geste déclencheur.

Essais Linux/Chromium uniquement, aucun test physique ni émulateur Android. Le seuil de capacité réel de la Tab S8 Ultra reste à mesurer. Le gel réversible existant est une solution explicite pour un projet trop chargé ; aucun gel, changement de tampon, réduction de polyphonie ou mode dégradé silencieux n’a été ajouté.
