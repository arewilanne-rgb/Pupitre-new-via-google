# Pupitre Cinematic 3.27.3 — coupures du flux natif

APK ARM64, paquet `fr.pupitre.atelier.cinematic`, code 135. Base sources et APK 3.27.2, même signature. Installer par-dessus sans désinstaller. Aucun ajout de banque ou de préréglage.

## Signalement et constat dans le code

L’utilisateur reçoit maintenant le motif « Coupures répétées du flux natif ». Il s’agit du seuil de sous-exécutions de la sortie, et non du garde-fou de convolution. Aucun rapport de cette exécution sur tablette n’est disponible : ni le tampon réel ni la charge de son rappel ne sont connus.

La 3.27.2 ouvrait systématiquement une sortie LowLatency/Exclusive, même quand Pupitre demandait 100 ou 170 ms pour Automatique/Stable. Elle ne réservait pas de capacité à l’ouverture, puis demandait une taille sans vérifier le résultat ni exposer la capacité. Une taille ne peut dépasser la capacité effectivement accordée. Ce défaut de configuration est corrigé ; il ne prouve pas à lui seul la cause matérielle de toutes les coupures sur cet appareil.

## Modification

- Une demande d’au moins 40 ms choisit désormais un flux Shared/None, adapté à la priorité de stabilité de ces modes. Faible latence conserve LowLatency/Exclusive. La fréquence, les canaux stéréo et le format flottant sont conservés ; aucune taille fixe de rappel n’est imposée.
- La capacité est demandée avant l’ouverture : jusqu’à 300 ms pour Automatique/Stable et 120 ms pour Faible latence, en trames au taux demandé (48 kHz par défaut pour dimensionner cette demande si le taux est non spécifié). La taille initiale est ensuite calculée au taux et à la rafale réellement obtenus. Le système garde la décision sur la capacité réelle.
- En présence de nouveaux décrochages, le fil de contrôle JNI demande un agrandissement d’au moins une rafale, 20 ms ou 25 % de la taille courante, selon le plus grand. La demande reste bornée par la capacité réelle et le plafond du profil. Il n’y a ni fermeture du flux, ni remise à zéro de l’horloge, ni changement des échantillons pour cet agrandissement.
- Un agrandissement réellement obtenu ouvre 1,5 s de remplissage pendant lesquelles le compteur brut reste visible mais ne déclenche pas immédiatement le repli. Au plus huit agrandissements et huit secondes de récupération sont autorisés. Un agrandissement refusé, ignoré ou une capacité atteinte n’ouvrent pas une attente illimitée. Si les coupures continuent ensuite, les protections de la 3.27.2 restent actives. Les erreurs fatales, l’horloge figée et les surcharges persistantes de convolution restent surveillées pendant la récupération.
- Diagnostic et historique des pannes conservent taille demandée, taille obtenue, capacité, plafond, nombre d’agrandissements, erreurs de réglage, API/modes réels, nombre de rappels dont le calcul a dépassé leur durée audio et pic de cette charge. Ce sont des mesures du rappel et du flux, pas un pourcentage CPU système ni une mesure acoustique.

Le compromis est un retard de sortie potentiellement plus grand, jusqu’aux plafonds ci-dessus pour le tampon applicatif ; la latence physique totale peut être différente, notamment en Bluetooth. Les coefficients, échantillons, presets et traitements DSP ne sont pas modifiés.

## Vérifications sur ordinateur

- Test C++ de politique de tampon sous AddressSanitizer et UndefinedBehaviorSanitizer : 27 combinaisons taux/rafale/mode (44,1/48/96 kHz ; 192/240/960 trames ; 16/100/170 ms), limites de capacité, récupération finie, refus de réglage, compteurs indisponibles/remis à zéro et délai entre agrandissements : réussis. LeakSanitizer désactivé, non vérifié.
- 5 scénarios de pont simulé : récupération réussie, capacité épuisée, réglage refusé, erreur fatale pendant récupération, convolution en surcharge pendant récupération. La version 3.27.2 interrompt la récupération réussie à 750 ms ; la nouvelle reste native dans ce cas. Les quatre pannes réelles restent détectées. Ce banc simule la télémétrie d’un agrandissement, il ne mesure pas la réponse d’un périphérique Android.
- 124 tests unitaires, 10 scénarios d’horloge, 7 scénarios de repli et 7 scénarios d’intégration : réussis.
- Adaptateur audio : échantillons identiques au rendu direct à 44,1/48/96 kHz, avec rappels mêlant 1/127/192/240/256/511/960/1024/2048/4096/4410 trames. Les algorithmes du dossier `pwa/` sont identiques à ceux de la 3.27.2 ; ses 48 comparaisons Chromium restent des résultats historiques, non réexécutés pour cette livraison.
- APK compilée contre Oboe 1.9.3/NDK r28c, signature et alignement ZIP/ELF 16 Ko, DEX, CRC ZIP et assets vérifiés. Les 2 863 entrées de sons et métadonnées sont identiques à l’APK 3.27.2.

Aucune exécution de cette APK sur tablette ou émulateur Android ici. Le bon fonctionnement réel sur la Tab S8 Ultra 8 Go et les Buds Air 5 Pro reste à vérifier. En cas de nouvelle coupure, exporter Diagnostic après l’arrêt : les valeurs précédant le repli sont désormais conservées, même quand WebAudio a remplacé le contexte.

## Reprise

Lire `README-NATIF-3.27.0.md` pour la construction de la coque Java native. Utiliser `tools/native-engine/build-android.py`, pas la coque Kotlin/Gradle historique. Les bibliothèques compilées sont dans `native-prebuilt/arm64-v8a/` ; rapports dans `reports/native-3.27.3/`. Politique portable dans `app/src/main/cpp/pwa_output_buffer.h` et son test `tools/native-engine/output-buffer-test.cpp`. Régression navigateur : `tests/native-buffer-recovery-browser.cjs`.

Références des API consultées : [guide AAudio, capacité et ajustement du tampon](https://developer.android.com/ndk/guides/audio/aaudio/aaudio), [documentation Oboe](https://google.github.io/oboe/classoboe_1_1_audio_stream.html) et en-têtes officiels de l’AAR Oboe 1.9.3. Une capacité demandée n’est pas une garantie de la capacité finale accordée.
