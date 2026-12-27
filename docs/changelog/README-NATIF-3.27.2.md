# Pupitre Cinematic 3.27.2 — replis du moteur natif

APK ARM64, paquet `fr.pupitre.atelier.cinematic`, code 134, même certificat que la 3.27.1. Installer par-dessus, sans désinstaller. Base : sources et APK 3.27.1. Aucun ajout de banque ou de préréglage.

## Problème reproduit et correction

L’utilisateur signale une notification d’arrêt du moteur natif suivie d’un retour au moteur normal. L’ancienne notification n’affichait pas la cause. Aucun rapport de cet appareil n’est disponible : la cause exacte de cet arrêt particulier reste donc à confirmer.

Des défauts réels sont reproduits avec le pont Android simulé : un unique groupe de retards de convolution, trois retards très espacés, un groupe de sous-exécutions au démarrage ou des incidents agrégés pendant une longue absence de mesure suffisaient à provoquer le repli. `convolutionLate` est un compteur cumulatif des noyaux encore présents ; son seuil brut de trois ne mesurait pas une surcharge persistante.

La nouvelle surveillance conserve les compteurs bruts dans le diagnostic mais cherche de nouveaux incidents dans trois intervalles consécutifs d’au moins 250 ms. Elle demande au moins trois retards de convolution, ou dix sous-exécutions dans la fenêtre récente de deux secondes. Un intervalle sans nouvel incident rompt la série. Une absence de mesure supérieure à une seconde ne permet pas d’inventer une série d’incidents. Un compteur remis à zéro reprend une référence fraîche. Les erreurs de flux et de commandes, l’horloge arrêtée, les pertes de réponse du pont et la saturation de la file de libération restent des causes de repli.

Le calcul des longues réverbérations est réparti sur deux fils de fond. Chaque palier garde le même fil et sa même file FIFO pendant toute sa vie : l’historique FFT n’est jamais calculé en parallèle avec lui-même. Les blocs, coefficients, canaux, normalisations et traitements sonores restent identiques. Le rappel audio ne prend aucun nouveau verrou et ne crée pas ces fils : ils sont préparés pendant la construction des noyaux.

Le motif précis de l’arrêt apparaît dans la notification. Les huit derniers arrêts et les compteurs associés sont conservés localement, restent disponibles après le remplacement du contexte par WebAudio et après un redémarrage de l’application. Diagnostic affiche le moteur réellement actif et le dernier motif ; l’export inclut l’historique et la bonne version 3.27.2.

## Vérifications sur ordinateur

- 7 scénarios de repli avant/après : incidents isolés/espacés, convolution persistante, sous-exécutions isolées/persistantes, absence de mesure, erreur Android. Après correction, les quatre cas transitoires restent natifs et les trois pannes persistantes/fatales se replient. Le motif et les compteurs sont retrouvés après rechargement de la page.
- 124 tests unitaires, 7 scénarios d’intégration et 10 scénarios d’horloge/transport : réussis.
- 48/48 comparaisons audio Chromium dans leurs seuils ; vrai graphe Pupitre : environ −75 dB d’écart, seuil −55 dB.
- Nouveau test C++ asynchrone : deux convolutions stéréo, réponses de 96 000 trames, 1 400 quanta à 48 kHz cadencés en temps réel sur ordinateur. Échantillons identiques au rendu synchrone, aucun bloc tardif pendant cette exécution. Arrêt de douze moteurs avec travaux soumis : réussi. AddressSanitizer et UndefinedBehaviorSanitizer actifs. LeakSanitizer désactivé, non vérifié.
- Compilation ARM64, signature identique, DEX, CRC ZIP, correspondance des assets, alignement ZIP/ELF 16 Ko vérifiés. Les 2 863 entrées de sons et métadonnées sont identiques à la 3.27.1.

Aucune exécution de cette APK sur tablette ou émulateur Android ici. L’amélioration de charge, les sous-exécutions et le maintien réel du moteur natif sur la Tab S8 Ultra 8 Go ne sont pas mesurés par ces simulations. Si le repli persiste, le nouveau motif visible et le rapport Diagnostic permettront de distinguer la surcharge, une fermeture du flux Android et une erreur de commandes.

## Construire et reprendre

Procédure Java native : `tools/native-engine/build-android.py` avec une APK Cinematic contenant les sons, JDK 17+, NDK r28c, SDK platform 36/build-tools 36.0.0 et Oboe 1.9.3 AAR. La coque Kotlin/Gradle historique ne construit pas cette variante. Voir aussi `README-NATIF-3.27.0.md` pour l’architecture et `README-NATIF-3.27.1.md` pour les horloges.

Rapports : `reports/native-3.27.2/`. Régressions : `tests/native-fallback-browser.cjs`, `tests/native-output-health-unit.mjs`. Test parallèle : `tools/native-engine/convolver-async-test.cpp`. Les bibliothèques ARM64 à jour sont dans `native-prebuilt/arm64-v8a/`.
