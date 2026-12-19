# Pupitre 3.23.1 — Chargements et sessions prolongées

Cette version poursuit l’optimisation de la 3.23.0, sans changer les échantillons, presets, paramètres artistiques, fréquences natives, profondeurs PCM ni polyphonie. Même paquet Cinematic et certificat, versionCode 83 : installer par-dessus la version existante, sans désinstallation.

## Corrections et optimisations

- Une file commune limite à deux les chargements d’échantillons concurrents de tous les appelants. Les premières notes et demandes de jeu passent devant les préchargements en attente ; un travail déjà commencé n’est pas interrompu. Une autre file limite à deux les décodages de blocs progressifs. Les deux files sont distinctes pour éviter un interblocage lorsqu’un échantillon attend son premier bloc. Les sondes de convention PCM du décodeur restent des opérations séparées.
- Deux régions pointant vers le même PCM partagent désormais aussi le décodage natif en cours. Les métadonnées de chaque région restent contrôlées après partage : un nombre de trames ou de canaux faux est toujours rejeté ; l’absence historique du nombre de trames reste acceptée.
- Le retrait puis la réinstallation d’une banque ne partagent pas un ancien travail devenu invalide. Un ancien résultat ou échec ne remplace plus une entrée plus récente du cache complet. Un retrait de banque ne génère plus un faux échec de chargement tardif pour cette ancienne génération.
- Le cache de blocs FLAC ne trie plus toutes ses entrées à chaque bloc décodé. Son ordre LRU est entretenu directement ; l’éviction n’est parcourue que lorsque le budget de 32 Mio est dépassé. Les buffers déjà en usage par des sources ne sont pas détruits par l’éviction du cache.
- Les voix progressives utilisent une seule minuterie de service de 40 ms. Chaque voix garde sa propre programmation des blocs et sa protection contre les appels concurrents. Une voix arrêtée libère le service même lorsqu’un décodage attend encore ; le résultat tardif ne redémarre pas la voix. La minuterie s’arrête quand la dernière voix est terminée.
- Les processeurs AudioWorklet Studio retirés reçoivent une demande explicite de terminaison et leurs ports sont fermés. Le traitement normal des signaux est inchangé.
- Le diagnostic affiche les chargements actifs/en attente, la file de décodage des blocs et la minuterie des voix progressives.

Les modifications de la 3.23.0 sont conservées, ainsi que les quatre éléments à préserver, les anciens effets, les 100 presets nommés et les corrections des violons. Aucun nettoyage de ces éléments n’est effectué.

## Tests et limites

Lire `reports/stability-3.23.1-summary.json`. Les nouveaux contrôles utilisent des signaux synthétiques déterministes 16/24 bits : ils vérifient les empreintes PCM natives, les courses de retrait/remplacement de banque, le cache LRU sous pression, les arrêts pendant une lecture lente et les voix progressives. La programmation des blocs, y compris avec transposition, est comparée à la fonction exacte de la 3.23.0 incluse comme référence. L’écart préexistant entre blocs transposés et un unique BufferSource n’est pas attribué à cette version.

Ces tests sont réalisés sous Chromium/Linux et Node ; installation physique, CPU Android, batterie, latence tactile et décrochages matériels sur Tab S8 Ultra restent non mesurés. La limitation de concurrence peut allonger un chargement massif en contrepartie d’une charge plus régulière. Elle ne supprime aucun son demandé. Les plafonds et limites historiques de la 3.23.0 restent applicables.

## Reprise

Restaurer les ressources exactes depuis l’APK livré :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.23.1-test.apk
```

L’empreinte SHA-256 est vérifiée avant extraction. Aucun Java n’a changé : les classes et ressources compilées de la 3.23.0 vérifiée sont réutilisées. `tools/cinematic/repack-frontend.py` attend l’APK et les sources 3.23.0 sous `../inputs-stability/`, met à jour les assets/manifeste puis réaligne et signe. Aucune recompilation Java complète n’a été effectuée ici. La procédure native complète reste dans `tools/cinematic/build-apk.sh` (JDK 17, SDK 36, build-tools 36.0.0).

Nouveaux contrôles reproductibles : `python3 tools/stability/fixtures.py` (NumPy et FFmpeg), `node --test tests/*.mjs`, puis `node tests/stability-browser.cjs`. Les fichiers de test générés restent sous build et ne sont pas installés dans l’application. Playwright est recherché via CODEX_PRIMARY_RUNTIME_NODE_MODULES, Chromium via CHROMIUM_PATH. Les suites effets/violons et l’ancienne comparaison d’optimisation ont également été exécutées ; celle-ci utilise la base 3.22.0 selon les instructions du README-3.23.0.

`python3 tools/stability/preservation.py` et `python3 tools/cinematic/verify-delivery.py` vérifient la livraison. Les anciens documents restent historiques.
