# Pupitre Cinematic 3.31.4

Cette révision des sources part de la 3.31.3. Le code de version Android passe de 190 à 191.

## Correctifs vérifiés

- Les lecteurs de banques gardent les points de départ écrits dans le preset, y compris à l’intérieur d’une boucle. Les corrections automatiques des départs gardent leur propre limite. Une prise Mid de Bowed Effigy déclarant un départ à 120 000 trames conserve cette position après la préparation de la boucle.
- Decent Sampler retrouve les valeurs par défaut d’enveloppe de Pupitre lorsque le preset omet ses courbes. Les valeurs explicites restent prioritaires. Un groupe qui déclenche un étouffement normal peut relâcher une zone one-shot. Le relâchement ordinaire de la touche laisse la zone aller à sa fin.
- Le détecteur de silence passe de −55 à −72 dBFS et écarte les zones multi-micros des nouveaux trims. Le fondu de vélocité automatique écarte les banques multi-micros, les couches de moins de 20 valeurs, les jonctions portant une courbe d’auteur et les zones à la limite de leur capacité de commandes.
- Les voix Présence bouclées atteignent zéro par un fondu final en lecture programmée, au raccord et au relâchement. Le passage entre corrélation négative et positive devient continu. Le calcul de corrélation utilise 512 points répartis entre les canaux.
- Le rattrapage des prises non cartographiées va jusqu’à sept demi-tons en l’absence de limite propre à la banque. Les zones d’auteur gardent leur tessiture.
- AutoMix passe à 22,05 kHz. L’analyse suit le tempo réel et mesure les deux canaux séparément. La mise à niveau des pistes pour l’analyse s’applique uniquement au rendu hors ligne.
- « Banque seule » contourne la console maître et le mastering. La voie filtrée des envois de réverbération est restaurée au retour du rendu hors ligne.

## Validation

- 35 tests JavaScript réussis sur 35, dont les cas ajoutés sur Bowed Effigy, les couches de vélocité, le silence à faible niveau, le choix des prises et l’analyse stéréo.
- Suite DSP C++ réussie avec GCC en mode `-O3`, comme dans la CI du projet. En mode `-O2`, le seuil de temps du benchmark de veille a dépassé 15 ms sur cette machine. Le réveil a produit la crête attendue de 0,5.
- Sur le moteur C++ hôte, deux rendus « Banque seule » d’un signal à 100 Hz sont identiques à travers un changement d’égalisation de la console. Le même test avec la console activée montre une différence de 0,03967 RMS.
- Cette validation porte sur les sources, des signaux de test et le moteur compilé sur ordinateur. L’APK Android 3.31.4, l’écoute des échantillons réels de Bowed Effigy et les mesures sur tablette restent à valider.

## Suite prioritaire

1. Comparer les fins de notes et le jeu lié de Bowed Effigy avec Decent Sampler sur le même MIDI, à niveau égal. Examiner d’abord les prises réelles et les changements de couche à la molette.
2. Calibrer les banques de base par registre et par nuance à partir de rendus réels. Introduire les corrections de niveau par banque, après mesure des crêtes d’accords.
3. Mesurer le déclenchement à froid et les interruptions de lecture sur la Tab S8 Ultra. Exploiter ces résultats pour prioriser le préchargement et le streaming des banques lourdes.
