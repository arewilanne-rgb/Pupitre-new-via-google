# Pupitre Cinematic 3.27.1 — correction de la désynchronisation immédiate

APK ARM64 : `Pupitre-Cinematic-3.27.1-natif-test-arm64.apk`, paquet `fr.pupitre.atelier.cinematic`, code 133. Installer par-dessus la 3.27.0 sans désinstaller. Même certificat de signature. Les projets, sons, imports et préréglages sont conservés.

Le signalement utilisateur concerne un arrêt immédiat avec le message « sortie audio désynchronisée » sur la 3.27.0. Sur ordinateur, le transport de production reproduit exactement ce message avec un appel Android retardé de 650 ms, ou un blocage de l’interface de 1,2 s, alors que les deux horloges avancent normalement. Cela identifie des défauts réels dans la détection ; aucun diagnostic de la tablette n’a été fourni pour confirmer lequel s’est produit sur cet appareil.

## Correctif

- Le moteur publie ensemble son compteur de trames rendues et un instant monotone natif. La surveillance compare cette paire, sans mélanger un instant pris avant un appel synchrone Java avec un compteur lu après cet appel.
- `currentTime` suit les échantillons effectivement calculés. L’extrapolation artificielle de 40 ms dans la WebView est retirée ; le compteur initial du moteur est pris en compte dès sa création.
- Une interruption de l’interface ne déclenche plus à elle seule un diagnostic de dérive quand l’horloge audio a avancé normalement. Les cycles entièrement périmés sont sautés directement, sans rejouer leurs notes ni parcourir toutes leurs automations.
- Les vrais sauts en avant ou en arrière sont encore arrêtés avant la programmation. Un compteur natif figé déclenche toujours le repli vers WebAudio. Suspension/reprise et protections existantes restent actives.

## Vérifications sur ordinateur

10 scénarios avec le vrai transport JavaScript et un pont Android simulé : horloge échantillonnée, attente avant lecture native, attente au retour, blocage de l’interface, grand intervalle sans programmation, rappels irréguliers de 192 trames adaptés en quanta de 128, moteur figé, saut avant, saut arrière, suspension/reprise. Tous réussis ; les rapports avant/après conservent la reproduction du défaut. Les cas sains exercent chacun 60 secondes de programmation en temps simulé, sans arrêt ni recul de l’horloge. Le grand intervalle est un test de complexité du rattrapage, pas un essai d’endurance de huit heures.

119 tests unitaires et 7 scénarios d’intégration/repli réussis. 48/48 comparaisons audio avec Chromium dans leurs seuils, dont le graphe réel Pupitre (environ −75 dB d’écart, seuil −55 dB). Aucun traitement DSP C++ n’est modifié par rapport à la 3.27.0. Les 2 863 entrées de sons de l’APK de base sont identiques. Signature, CRC, correspondance des assets, DEX et alignement des bibliothèques ARM64 sur 16 Ko vérifiés.

Cette APK n’a pas été exécutée ici sur une tablette ou un émulateur Android. Il reste à vérifier la sortie réelle sur la Tab S8 Ultra 8 Go et le casque Bluetooth. Les simulations ne constituent pas une mesure de charge ou de latence de cet appareil.

## Recompilation et reprise

Lire `README-NATIF-3.27.0.md` pour l’architecture et les limites. Construire la coque Java native avec `tools/native-engine/build-android.py`, JDK 17+, NDK r28c, SDK platform 36/build-tools 36.0.0, Oboe 1.9.3 AAR et une APK Cinematic contenant les sons. La coque Kotlin/Gradle historique ne construit pas cette variante. Les bibliothèques recompilées sont aussi dans `native-prebuilt/arm64-v8a/`.

Rapports de cette correction : `reports/native-3.27.1/`. Nouveau test reproductible : `tests/native-clock-browser.cjs`, avec `CHROMIUM_PATH` et l’installation Playwright de l’environnement.
