# Pupitre Cinematic 3.26.7 test

VersionCode 105. Installer par-dessus la 3.26.6.

## Ce que montre le diagnostic 3.26.6 de la tablette (6 nov., 17:40)

Bluetooth, mode Stable, tampon de 170 ms obtenu (171 ms), lecture légère active (324 fins de notes coupées).
Fil de l'interface sain (retard max 10 ms, aucune note en retard). Pourtant : 36 interruptions pour 6,1 s cumulées sur
40 s de son (contexte 3), 65 pour 11,1 s sur 76 s (contexte 2). Dans l'historique, l'horloge audio tombe à 74–79 % du
temps réel dès que 15 à 32 voix sonnent, et redevient normale (99–101 %) sous 10 voix. Le moteur a donc besoin
d'environ 130 % du temps réel avec seulement 20 à 30 voix, sur un projet modeste (9 pistes, 2 salles). Sur l'ordinateur
de test, la même charge tient en ≈ 50 % d'un cœur. La mesure de charge de la 3.26.2 (moyenne 51 %, pointe 88 %) sous-
estime : elle ne voit pas le temps pendant lequel le fil audio n'a pas tourné du tout. Le fil qui calcule le son
manque de processeur (cœur lent, chauffe, ou priorité du fil AudioWorklet de la WebView Chrome 156).

Le stockage de Pupitre atteint 7,1 Go (IndexedDB) : rendus de Préparer abandonnés avant la 3.26.4. Utiliser
« Vérifier la vitesse de la tablette » puis « Supprimer les sons inutilisés ».

## Changements

- Réglages › Fil de calcul du son : Standard / Natif (tablette) (`settings.dspEngine`, `setNativeDsp`). Natif : aucun
  AudioWorklet dans la lecture en direct, Chrome calcule alors le son dans son fil audio natif. Équivalents natifs :
  garde-fou et limiteurs → compresseur WebAudio, niveleur de finition → gain fixe, résonance accordée absente. Export
  et Préparer gardent les AudioWorklets.
- Lecture légère automatique déclenchée aussi par l'horloge audio : moins de 92 % du temps réel pendant la lecture.
- Diagnostic : fil de calcul et vitesse du moteur mesurée par l'horloge audio.

Tests : `tests/light-3266-browser.cjs` 5/5 (dont : aucun AudioWorklet en direct en mode natif, AudioWorklets
présents pour le rendu hors ligne). Essai demandé : même morceau, Standard puis Natif, comparer « vitesse du moteur »
et les interruptions dans le Diagnostic.
