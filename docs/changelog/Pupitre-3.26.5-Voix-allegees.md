# Pupitre Cinematic 3.26.5 test

VersionCode 103. Installer par-dessus la 3.26.4.

## Moins de calcul par note, son identique

Mesure avec les vrais sons de l'APK (2 863 échantillons) en lecture temps réel (Chromium Linux) : ≈ 1 point de
processeur par voix, contre 0,2 avec des sons de test. Le coût vient surtout des voix « Réalisme & émotion »
(`performance-voice.js`) : chaque couche de nuance avait ses propres gains, vibrato et filtres de résonance.
Microtest de 48 voix : simple 9 %, avec gains de courbe 12 %, avec 3 filtres de résonance 20 %, chaîne complète 36 %,
deux couches 56 %.

Changements, tous sans effet sur le son :

- une couche de nuance dont le poids reste exactement nul toute la note n'est pas créée (note de la partition ou de
  l'export ; les notes jouées au clavier gardent toutes leurs couches pour la roue de modulation) ;
- le vibrato d'une note (mêmes réglages pour toutes ses couches) vient d'un seul oscillateur ;
- les résonances du piano (filtres linéaires) sont partagées par les couches d'une note ;
- un gain qui vaut 1 du début à la fin n'est pas créé ; l'ordre des multiplications restantes est inchangé.

Vérification : `tests/performance-voice-3265-browser.cjs` compare la 3.26.4 (`tests/fixtures/performance-voice-3264.js`)
et la 3.26.5 sur 9 cas (cordes, piano, chœur, staccato, pizzicato, percussion ; 1 à 3 couches ; crescendo) : écart
maximal 9,7·10⁻⁷ (arrondi des flottants, −120 dB), nœuds par note 137 → 85 au total (jusqu'à −65 % sur une note
tenue à 3 couches). Lecture temps réel des modèles Néo-classique et Féerie (3 essais alternés) : 76,4 → 73,1 % et
77,0 → 75,0 % d'un cœur. Le gain dépend du nombre de notes tenues à plusieurs couches.

Ce qui reste coûteux et qui ne peut pas baisser sans changer le son : le nombre de voix simultanées, les salles
d'ambiance (convolution), les résonances et le vibrato eux-mêmes. Pour un morceau lourd : Préparer (rendu identique
à l'export, ≈ 3 % du processeur en lecture) et Sortie audio « Stable » (plus de marge, même son).
