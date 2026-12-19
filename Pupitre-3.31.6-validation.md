# Pupitre 3.31.6

Les quatre points restés ouverts en 3.31.5 sont intégrés dans les sources. La configuration Android passe au code de version 193.

| Correctif | Comportement |
| --- | --- |
| Streaming disque | Pour les zones WAV et FLAC compatibles d’une banque importée d’au moins 100 Mo, le moteur Android précharge 55 ms d’attaque et lit la suite en arrière-plan. Le pont copie le fichier par petits blocs dans le cache privé et vérifie son empreinte avant de l’ouvrir. Les départs décalés et les boucles explicites ont leurs propres petites fenêtres de lecture. Le fondu de boucle correspond au fondu du lecteur PCM. Les traitements qui ont besoin de toute la prise, notamment certains bouclages inférés, le legato enregistré et l’export, gardent le décodage complet. Le premier chargement peut prendre le temps de constituer le cache. |
| Résonance sympathique | Sur piano, harpe et guitare, elle s’ouvre avec trois hauteurs distinctes tenues ou avec la pédale forte. Plusieurs couches ou micros sur une même note comptent pour une seule touche. Les résonateurs sont accordés sur la fondamentale du grave tenu et renforcent la quinte, l’octave et leurs harmoniques. Le retour comporte deux réflexions courtes et suit le niveau de la piste. |
| Ouverture arrière | Les premières réflexions de la zone arrière de St Paul’s gagnent 13 % de signal latéral en mode expressif, avec un filtre du grave latéral à 170 Hz. Le centre reste au même niveau. |
| Gabarits des imports | Les nouvelles cartographies SFZ, SF2 et Decent signalent quels paramètres ADSR sont écrits. En mode expressif, le moteur complète les paramètres libres selon la famille et adapte le filtre de vélocité lorsqu’il n’y a pas de filtre auteur. Les anciens imports conservent leurs valeurs d’enveloppe faute de distinction entre les valeurs écrites et les valeurs par défaut. Le mode fidèle conserve les réglages auteur. |

Un correctif supplémentaire rétablit l’ordre d’initialisation de la classification lors du décodage. Une zone nouvellement lue pouvait auparavant échouer avant l’inférence de boucle et la détection de silence.

## Validation sur ordinateur

- 46 tests JavaScript réussis, dont les tests de chargement disque, de gabarits et de résonance.
- Le code Java du pont et du cache a été compilé avec des substituts locaux aux classes Android. Le test du cache a vérifié la copie, la réutilisation, le rejet d’une empreinte erronée et le nettoyage des fichiers partiels.
- Le rendu DSP du traitement stéréo donne un rapport latéral de 1,1300 avec un écart au centre inférieur à 0,000001. Le rendu « Banque seule » reste identique avec ou sans les réglages de console.
- Les tests C++ du lecteur WAV et FLAC, du départ décalé, du fondu et du passage RAM → disque passent. Pour l’essai FLAC, la réponse St Paul’s embarquée a servi de source de test à la place de la prise Kawai absente.
- Le contrôle de durée au repos dépasse le seuil de 15 ms sur cet hôte. Avec un même processeur logique, la 3.31.5 mesure environ 18,7 à 19,0 ms et la 3.31.6 environ 20,9 à 22,7 ms. Ces chiffres restent des mesures de l’hôte x86-64. Le seuil du test livré est conservé. Un passage de diagnostic, exécuté sur une copie de la suite avec la durée affichée et le seuil de temps seul rendu non bloquant, a validé tous les autres contrôles C++.

## Construction Android

Gradle reconstruit le moteur ARM64 à partir des sources avec CMake, le NDK et Oboe. Le dossier `native-prebuilt` inclus dans l’archive contient les binaires historiques de la 3.31.5. Le build standard de la 3.31.6 utilise la bibliothèque compilée depuis les sources.

Le téléchargement de Gradle 8.11.1 est bloqué par l’accès réseau de cet environnement. Aucun APK signé ni binaire ARM64 3.31.6 n’a pu être généré. L’écoute de Bowed Effigie et des banques Présence sur la Tab S8 Ultra reste à valider avec les échantillons réels.
