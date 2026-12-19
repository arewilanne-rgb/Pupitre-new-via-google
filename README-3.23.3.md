# Pupitre 3.23.3 — Horloge et récupération de sortie

Installer `Pupitre-Cinematic-3.23.3-test.apk` par-dessus Cinematic, sans désinstaller. Même paquet et certificat, versionCode 85. Les banques, projets et réglages restent conservés.

## Changements

Le diagnostic 3.23.2 reçu montre une anomalie de l’horloge audio : sur la fin de l’historique, son avancée approche 1,78 fois le temps écoulé, tandis que le retard du fil principal reste faible. Cela signale un problème de cohérence temporelle ; le rapport ne permet pas d’identifier sa cause exacte ni de prouver un défaut Bluetooth ou une surcharge matérielle.

Un observateur compare les horloges par fenêtres d’au moins cinq secondes. Deux fenêtres consécutives dans le même sens, au-delà de +20 % ou sous −20 %, déclenchent au plus une tentative de resynchronisation par contexte audio. Une attente prolongée du fil principal, un changement de contexte, une suspension ou un passage en arrière-plan interrompent la comparaison. Les identifiants de contexte et les résultats de récupération sont conservés dans l’historique.

La tentative utilise un court fondu de sortie, une suspension/reprise du même contexte et un fondu de retour. Elle conserve la partition, ses événements, les effets et les buffers ; elle peut provoquer une courte pause audible. Elle ne se déclenche pas pendant un enregistrement et ne reprend pas un contexte mis en pause par le passage en arrière-plan. Une dérive persistante ne déclenche pas une boucle de pauses. Chaque demande de suspension/reprise a un délai maximal de 1,2 seconde ; un échec est signalé et laisse la réinitialisation manuelle accessible. Cette procédure est une tentative de récupération, pas une garantie de corriger le pilote ou le moteur WebView.

Le panneau **Diagnostic de la tablette** propose **Réinitialiser la sortie audio (arrête la lecture)**. Ce bouton recrée le contexte et garde les samples en cache ; il faut ensuite relancer la lecture. Il refuse la réinitialisation pendant un enregistrement. Un changement de route en mode stable recrée la sortie au repos ; si la lecture est active, ce renouvellement attend l’arrêt.

Les effets historiques retirés demandent maintenant aussi la terminaison de leurs processeurs AudioWorklet et ferment leurs ports. Niveleur, transitoires, transposeur et résonateur acceptent cet arrêt, comme les limiteurs/contrôleurs Studio. Le calcul des six processeurs actifs reste identique à la 3.23.2. Le garde-fou remplacé lors de l’initialisation est également libéré explicitement.

Le diagnostic ajoute l’identité du WebView, les horodatages de sortie et, si l’API est exposée, les compteurs de décrochage de lecture du navigateur. Les API moderne et historique ont des unités différentes ; les valeurs sont converties en secondes. Une API absente est signalée comme indisponible, sans compteurs fictifs. Ces compteurs ne sont pas une mesure directe des décrochages du matériel.

## Vérifications

71 tests unitaires et 44 scénarios navigateur réussissent : 8 de sortie/récupération, 13 d’effets, 7 de violons, 10 de stabilité, 6 de préparation des samples. Les 112 modules JavaScript passent le contrôle de syntaxe et des imports relatifs. Les 2863 fichiers audio/métadonnées, presets et réglages artistiques sont conservés à l’identique ; aucun élément protégé n’est nettoyé.

Consulter `reports/output-3.23.3-summary.json`, `reports/output-browser.json`, `reports/output-diagnostic-analysis.json`, `reports/output-preservation.json` et `reports/delivery-3.23.3-verification.json`. Les rapports d’effets, de violons, de stabilité et de préparation ont été réexécutés ; les autres rapports et README des versions précédentes restent historiques.

Les essais sont réalisés sous Node/Chromium/Linux, avec injection contrôlée d’une dérive pour vérifier les garde-fous. Aucun pilote Bluetooth Android défaillant n’a été reproduit physiquement. L’efficacité acoustique sur la Tab S8 Ultra reste à confirmer. Aucun sample, fréquence, profondeur, preset, EQ ou plafond de polyphonie n’est réduit par cette version. Les limites historiques du moteur restent applicables.

## Reproduction

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.23.3-test.apk
npm test
python3 tools/stability/fixtures.py
node tests/output-browser.cjs
node tests/effects-browser.cjs
node tests/violin-fixes-browser.cjs
node tests/stability-browser.cjs
node tests/dropouts-browser.cjs
node --experimental-vm-modules tools/dropouts/check-modules.mjs
```

Le script de restauration vérifie le SHA-256 de l’APK avant extraction. Playwright est recherché via `CODEX_PRIMARY_RUNTIME_NODE_MODULES`, Chromium via `CHROMIUM_PATH`. Les fixtures nécessitent NumPy et FFmpeg. Le script optionnel `node tools/output/analyze-diagnostic.mjs diagnostic.json` produit une synthèse sans copier le contenu musical du diagnostic.

Aucun Java n’a changé. La reconstruction incrémentale réutilise les classes/ressources de la 3.23.2 vérifiée et attend ses APK/sources sous `../inputs-clock/`. Définir `BUILD_TOOLS` puis lancer `tools/cinematic/repack-frontend.py`. Définir aussi `ANDROID_SDK_ROOT` pour `tools/cinematic/verify-delivery.py`. `tools/stability/preservation.py` vérifie la conservation exacte de l’audio et des paramètres artistiques. La compilation native complète n’est pas revendiquée ; sa procédure reste dans `tools/cinematic/build-apk.sh`.

Sources primaires pour les API optionnelles : [Web Audio API 1.1, AudioPlaybackStats](https://www.w3.org/TR/2026/WD-webaudio-1.1-20260922/#AudioPlaybackStats) et [tests Chromium de l’ancienne API en millisecondes](https://chromium.googlesource.com/chromium/src/+/46ad5479ba8c6529d1e9a3cdbb38fd6a22997c96/third_party/blink/web_tests/webaudio/AudioContext/audiocontext-playoutstats.html).
