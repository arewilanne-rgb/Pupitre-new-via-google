# Pupitre 3.29.12 — « commande trop volumineuse »

Base : sources et APK 3.29.11 (code 151). Livraison : 3.29.12 (code 152), arm64, même certificat et paquet Android. Installer par-dessus sans désinstaller ; aucune réimportation nécessaire pour ce correctif.

## Cause reproduite

Le JNI `pwa_android.cpp` refuse les messages binaires de plus de 16 Mio. L'encodeur JS cumulait les petites copies PCM, courbes et commandes d'une même tâche dans un unique lot sans plafond. Découper les gros sons ne limitait pas cette accumulation de petits sons. Le refus provoquait `enginefailure` et pouvait déclencher le repli vers WebAudio.

Avec 24 petits tampons synthétiques : 23 042 232 octets en un seul envoi dans la 3.29.11, erreur exacte « commande trop volumineuse ». La 3.29.12 envoie 6 lots, maximum 3 840 380 octets. Les tests Chromium reproduisent aussi le refus avec le vrai transport base64 et vérifient l'envoi automatique du dernier lot. Cela confirme le mécanisme ; le projet exact de la tablette n'a pas été fourni pour identifier quels sons l'ont déclenché chez l'utilisateur.

## Correction

Chaque commande réserve sa taille complète avant écriture. Un lot déjà rempli part avant que l'ajout dépasse le budget de 4 Mio. Les limites suivent les commandes du protocole, sans couper un échantillon, une courbe ou un en-tête. Les gros PCM conservent leur découpage existant et leur préparation progressive. Une commande individuelle de courbe exceptionnellement supérieure à 16 Mio est refusée avant écriture ; aucune donnée partielle ne reste dans le lot. Une commande individuelle entre 4 et 16 Mio peut partir seule.

L'ordre et les octets transmis sont conservés. Les petits graphes restent dans un lot ; les grands peuvent traverser plusieurs quanta si Android consomme pendant le transfert. Ce correctif ne garantit donc pas une transaction atomique de tout un grand graphe, ni la disparition de tout grésillement. Le compteur de diagnostic `transfers` inclut `submittedBatches` et `maxBatchBytes`.

Aucun changement aux contrôles, boucles, enveloppes, effets, IR, importeurs ou réglages d'auteur. Seuls `native-audio.js` et les identifiants de version changent en production. Les gains Pressure, le vibrato vivant et les autres nouveautés de la 3.29.11 sont conservés.

## Vérifications

- 156 tests Node réussis, dont 4 nouveaux cas transport : petits PCM cumulés, courbes cumulées, mélange shapers/ondes périodiques, refus d'une commande individuelle hors limite.
- Concaténation des lots identique octet pour octet à l'ancien encodage dans les trois scénarios ; PCM calculé par le moteur C++ hôte identique échantillon par échantillon pour le scénario des petits PCM, avec signal non nul.
- Chromium : vrai pont base64 et microtâche de fin ; 6 cas préparation native, 6 cas contrôles/fidélité sélective 3.29.11, 8 cas fidélité auteur Bowed, 5 cas garde de charge native.
- APK : signature et alignement vérifiés ; 2 860 fichiers audio, manifeste des échantillons, DEX, ressources Android, bibliothèques natives et fichiers artistiques protégés identiques à la 3.29.11. Sources natives inchangées, APK reconstruite avec la procédure de mise à jour des assets vérifiant leurs empreintes.

Tests effectués sur ordinateur Linux, Chromium et C++ hôte. Pas de test sur tablette, Bluetooth, vrais WAV Bowed ni comparaison d'écoute avec Decent Sampler. À vérifier sur la Tab S8 Ultra 8 Go : rouvrir le même projet/clavier, jouer les mêmes notes, confirmer que le moteur reste natif et que l'erreur ne revient pas.

## Reproduire

`node --test tests/*.mjs`

`PWA_RENDER=/chemin/pwa-render node --test tests/native-command-batches-32912.mjs`

`CHROMIUM_PATH=/chemin/chrome-headless-shell node tests/native-command-bridge-32912.cjs`

Les sources omettent les médias intégrés volumineux. Restaurer exactement ceux de l'APK 3.29.12 vérifiée avec `python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.12-natif-test-arm64.apk`. Voir `reports/transport-3.29.12/` pour les preuves de cette version ; les anciens rapports restent historiques.
