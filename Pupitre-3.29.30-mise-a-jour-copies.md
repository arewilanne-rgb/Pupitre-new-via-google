# Pupitre 3.29.30 — Mise à jour d'une banque réimportée

Base exacte : 3.29.29 (code 170). Assets seulement. APK : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

## Le cas
En 3.29.27, la fiche « Fidélité à l'auteur » demandait de **réimporter** la banque. Ce réimport créait une seconde copie, qui
avait la fiche, alors que les pistes et le réglage ouvert restaient sur l'ancienne. En 3.29.28 et 3.29.29, la mise à jour de
l'ancienne copie était ensuite refusée en silence (« Même contenu déjà installé », à cause de la copie récente) : redémarrage,
mais aucun changement.

## Correctif
- `packs.js installStagedBank` : une mise à jour (`replace`) n'est plus bloquée par une autre copie de la même banque.
- `decent-staged.js` : quand plusieurs copies ont les mêmes presets, le scan et l'import mettent d'abord à jour la copie lue par
  un ancien lecteur.
- Les deux copies restent installées, car un autre projet peut utiliser la plus récente. Le bloc « Banques probablement en
  double » du gestionnaire indique laquelle sert aux pistes ; l'autre peut être retirée.

## Test
`bank-duplicate-32930-browser` reproduit le parcours avec les vraies versions :
1. Erhu importé par les sources 3.29.26 ;
2. réimporté par les sources 3.29.27, ce qui crée la seconde copie ;
3. mis à jour par l'appli actuelle.

Avec l'ancien code, l'étape 3 échoue (`updated: false`). Avec le correctif, la copie des pistes garde ses identifiants et
reçoit sa fiche, 77 sons sur 77 sont vérifiés, et l'Erhu reste audible.

Les tests bank-update-32928 et bank-legacy-32928 passent, ainsi que les 211 tests unitaires. Aucun essai sur tablette.
