# Pupitre Cinematic 3.27.0 — moteur natif Android

APK ARM64 : `Pupitre-Cinematic-3.27.0-natif-test-arm64.apk` ; paquet `fr.pupitre.atelier.cinematic`, code 132. Base web 3.26.32. Le travail Low Whistle a été retiré à la demande de l’utilisateur.

## Utilisation

Installer par-dessus Pupitre Cinematic. La signature est la même ; aucune désinstallation ni effacement des projets n’est requis. Le moteur natif est demandé par défaut si aucun choix contraire n’a été enregistré. Dans Réglages → Moteur natif (test), « Natif Android » permet de le reprendre, « WebAudio » de revenir au moteur précédent. Le Diagnostic contient `nativeGraph`, `nativeStats`, la charge, le tampon, les sous-exécutions et les retards de convolution.

Le contexte natif remplace le contexte audio en direct. Les voix, automations, bus, filtres, panoramiques, saturations, compresseurs, échos et convolutions sont rendus en C++ dans Oboe, par quanta de 128 trames. Un adaptateur conserve les échantillons entre les rappels matériels de tailles différentes. Exporter et Préparer gardent OfflineAudioContext. Le chemin natif utilise les équivalents sans AudioWorklet du mode « Fil natif » de la base ; les worklets du mode Standard ne sont pas portés.

Une erreur du flux ou des commandes, dix sous-exécutions sur une fenêtre de cinq secondes, trois retards de convolution, une horloge arrêtée ou une saturation de la file de libération déclenchent le repli. La lecture est arrêtée et WebAudio est rétabli ; elle n’est pas rejouée automatiquement. Si un enregistrement est en cours, la prise reste récupérable jusqu’à son arrêt par l’utilisateur, puis le moteur est recréé.

## Vérifications réalisées sur ordinateur

- 119 tests unitaires : réussis.
- 7 scénarios d’intégration simulant le pont Android : démarrage, erreur de commandes, erreur de flux, sous-exécutions répétées, capture conservée, convolution en retard et flux sain avec horloge/capture stéréo. Réussis.
- 48/48 comparaisons avec Chromium 151 à 48 kHz dans leurs seuils sur l’exécution finale. Le vrai graphe audio.js (synthèse, bus, finition, garde-fou) atteint environ −75 dB d’écart, pour un seuil de −55 dB. Le delay à plusieurs branches de Chromium peut changer d’ordre de calcul entre rendus : les anciennes mesures de cette variabilité sont conservées dans reports/native-reprise. Ce résultat n’est pas une garantie d’identité binaire pour tous les graphes.
- Adaptateur de flux : échantillons identiques à 44,1/48/96 kHz avec des rappels de 192, 240, 1, 127, 256 et 511 trames, sous AddressSanitizer et UndefinedBehaviorSanitizer. LeakSanitizer n’a pas été exécuté (indisponible dans l’environnement).
- APK signé, CRC ZIP, assets des sources et alignement ZIP 16 Ko vérifiés. Les trois bibliothèques sont des ELF AArch64 à segments alignés sur 16 Ko. Pont natif présent dans le DEX. Les 2 863 entrées de sons et métadonnées sont identiques à l’APK de départ.

Aucun essai d’exécution sur appareil ou émulateur Android. Charge, sous-exécutions, RAM, Bluetooth et qualité à l’écoute restent à mesurer sur la Tab S8 Ultra 8 Go. Le banc ancien à grand nombre de voix ne constitue pas une mesure de cette APK complète.

## Construire cette APK

Cette livraison utilise la coque Java, pas la coque Kotlin Gradle historique. Utiliser `tools/native-engine/build-android.py` avec JDK 17+, NDK r28c, SDK platform 36/build-tools 36.0.0 et Oboe 1.9.3 AAR. Les sons complets sont repris d’une APK Cinematic existante car ils ne sont pas tous dans les sources compactes.

```sh
python3 tools/native-engine/build-android.py --base Pupitre-Cinematic-3.26.30.apk --sdk /chemin/sdk --ndk /chemin/android-ndk-r28c --oboe /chemin/oboe-1.9.3.aar
```

Le script construit le C++, compile la coque Java et le DEX, reprend les sons de l’APK de base, signe avec la clé de test Cinematic existante puis vérifie l’archive. Ne pas prendre `assembleDebug` de la coque Kotlin pour reproduire cette APK native.
