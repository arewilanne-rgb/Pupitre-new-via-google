# Pupitre Cinematic 3.20.1 — Timbre et expression

Priorité : corriger les attaques soufflées, préserver le caractère des violons aigus et améliorer l’interprétation des banques natives.

Installer `Pupitre-Cinematic-3.20.1-test.apk` par-dessus la version précédente, sans désinstallation. Même paquet Cinematic, même certificat de test, versionCode 79.

Dans **Paramètres → Réalisme & émotion · Présence**, **Caractère d’origine** est désormais le choix par défaut des Violons I/II (Ensemble, Chambre, Solo). **Prises natives** reste un choix explicite. Les instruments « Présence · … » du catalogue jouent toujours leurs prises natives. Les autres réglages historiques sont conservés.

Les bruits synthétiques d’archet, de souffle et de mécanique ne sont plus superposés automatiquement aux prises acoustiques dans Naturel et Cinéma. Les bruits présents dans les enregistrements eux-mêmes sont conservés. Le mode Original et Synthèse légère restent disponibles.

Le jeu lié des cordes ne fait plus glisser automatiquement la hauteur entre chaque note ; le Portamento reste explicite. La dynamique enregistrée est moins aplanie.

Les maintiens natifs analysent l’énergie réelle de chaque prise avant de choisir les boucles et les décalages de départ. Les gestes fortepiano/sforzando/accent/marcato sont calculés dans le moteur pour les notes natives tenues. Ce ne sont pas de nouveaux enregistrements de ces articulations.

## Restaurer les sons et reconstruire

Cette archive compacte contient le code, les licences, les tests et les rapports. Pour restaurer les ressources audio depuis l’APK livré :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.20.1-test.apk
```

Le SHA-256 de l’APK est vérifié. Aucun réencodage n’est effectué.

Compilation vérifiée : Android SDK platform 36, build-tools 36.0.0, Java 17. Lancer `ANDROID_SDK_ROOT=/chemin/sdk bash tools/cinematic/build-apk.sh`. Si javac est absent, `ECJ_JAR=/chemin/ecj-3.39.0.jar` active le compilateur Eclipse. Utiliser `tools/cinematic/verify-delivery.py` pour contrôler l’APK contre ses sources. Le chemin Gradle alternatif est conservé mais n’est pas la compilation vérifiée de cette livraison.

Tests : `node --test tests/*.mjs`, puis `node tests/presence-browser.cjs` et `node tests/violin-fixes-browser.cjs` avec Playwright et CHROMIUM_PATH. Le module Playwright est attendu sous CODEX_PRIMARY_RUNTIME_NODE_MODULES.

La clef incluse est la clef de test historique ; elle conserve la compatibilité de mise à jour. Aucun test physique sur tablette n’a été réalisé ici.

Les documents 3.20.0 et plus anciens sont conservés comme historique ; ce README est prioritaire pour la livraison 3.20.1.
