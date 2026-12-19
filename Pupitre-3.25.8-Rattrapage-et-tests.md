# Pupitre Cinematic 3.25.8 test

Cette version traite la dérive de l’horloge et le rattrapage signalés après la 3.25.7. Installer en mise à jour, versionCode 96, même identifiant et même certificat de test.

## Constat et correction

La récupération précédente suspendait puis reprenait le même AudioContext pendant que le transport continuait à conserver sa programmation. Le diagnostic fourni avait déjà montré une dérive et une récupération dans ce contexte.

Un test contrôlé injecte un saut de cinq secondes de l’horloge audio. La 3.25.7 parcourt alors les 80 événements devenus anciens. Dans le même scénario, la 3.25.8 interrompt le transport avant ce parcours et remplace le contexte audio. Le test reproduit un défaut de programmation. Il ne prouve pas que le même saut se produit dans la tablette ni quelle couche Android provoque les symptômes entendus.

Le transport surveille les variations des deux horloges avant de programmer les notes. Un écart supérieur à 0,5 seconde, un recul de l’horloge audio ou une interruption du programmateur supérieure à une seconde provoque la récupération. Une dérive persistante détectée sur deux fenêtres de cinq secondes utilise la même récupération.

La récupération invalide aussi les demandes asynchrones de lecture et les préchargements du studio. Elle libère les notes et recrée la sortie. **La lecture reste en pause. Appuyer sur Lecture pour relancer depuis le curseur du studio.** Cette pause peut également survenir lorsqu’une opération monopolise le fil principal pendant plus d’une seconde. Aucune reprise automatique n’est programmée.

La capture audio en cours garde son comportement existant. La récupération automatique est exclue pendant cette capture et le rendu hors ligne. Le rapport JSON contient maintenant output.recoveries, avec la raison, l’ancien et le nouveau contexte.

## Chargement WAV

Le worker WAV de la 3.25.7 cesse d’être utilisé par le chargement courant. Les WAV sont convertis par petits blocs de 16 384 trames avec une possibilité de rendre la main entre les blocs. Les conversions numériques, la fréquence et les canaux suivent le même décodeur. Lorsque scheduler.yield est disponible, il est utilisé. Sinon le navigateur reprend le travail via une minuterie. Ce repli peut allonger les chargements à froid. Il vise à laisser passer les tâches de lecture et d’interface.

Les composants de la 3.25.7 qui améliorent l’indexation, le diagnostic compact et la libération des protections d’export sont conservés.

## Validation sur ordinateur

- 111 tests Node réussis, dont les contrôles de dérive et de conversion coopérative.
- 26 scénarios Chromium réussis pour le saut d’horloge, une dérive persistante à 1,8 fois la vitesse, l’horloge normale, la capture, les changements de sortie, les ressources, Mark, les violoncelles et Slinky.
- L’injection de dérive à 1,8 fois la vitesse provoque une seule pause et un nouveau contexte. Le test compte zéro appel suspend pour cette récupération. Les réglages d’effets concordent après l’opération.
- Les trois WAV réels de Mark et de la salle donnent exactement les mêmes bits Float32 pour chaque canal en conversion directe et coopérative. Le test vérifie aussi que le décodeur coopératif rend la main entre ses blocs.
- Le rendu de référence du violoncelle conserve son empreinte dans le même Chromium 133. Les tests Mark valident les fondus, le mélange continu, les contrôleurs et la convolution. Les tests Slinky utilisent le SFZ fourni et des WAV générés aux dimensions prévues.
- Comparaison des APK entrée par entrée, signature et alignement vérifiés. Les médias, les effets AudioWorklet, les ressources natives et le DEX concordent exactement avec la 3.25.7. Les changements de contenu sont répertoriés dans reports/358-integrity.json.

Le dernier diagnostic de la tablette concerne la 3.25.6. Aucun essai physique sur la tablette avec la 3.25.8 n’a été effectué par l’assistant. La réduction des grésillements et le comportement de la sortie Samsung restent à vérifier.

## Essai demandé

Rejouer le passage problématique sur les haut-parleurs. Si le message de désynchronisation apparaît, noter le moment et appuyer sur Lecture pour reprendre. Exporter ensuite le diagnostic de Pupitre. Il permettra de distinguer les pauses de protection, les interruptions signalées par la WebView et les retards de programmation.

Les sources compactes se complètent avec les entrées assets/ de l’APK 3.25.8 extraites dans app/src/main/. Le script tools/cinematic/release-358.py utilise l’APK 3.25.7 vérifiée comme base.
