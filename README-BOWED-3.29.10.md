# Pupitre 3.29.10 — revue et intégration des corrections de Claude

Base réelle : APK et sources 3.29.9 livrées dans cette conversation. La mission de comparaison des autres banques a été interrompue à la demande de l’utilisateur ; cette livraison applique le patch transmis par Claude, après revue et corrections. Android code 150. Nom de version du manifeste : 3.29.10-natiftest (suffixe adapté au pool binaire). Même paquet et certificat que la 3.29.9.

## Verdict

Les trois idées sont pertinentes, mais le patch ne devait pas être intégré sans adaptation. La réduction des boucles a été conservée. Le marquage des voix relâchées a été conservé. Le recalage des couches a été corrigé pour ne pas avancer dans un échantillon à cause d’un délai volontaire du preset et pour garder le bon curseur lors du passage à la queue d’une boucle sustain.

Le fichier source reçu de Claude est conservé sous forme de patch dans reports/review-claude-3.29.10/claude-original.patch. Les résultats présents dans ce dossier sont ceux exécutés ici ; les annonces du fichier reçu ne sont pas prises comme des mesures nouvelles sans contrôle.

## 1. Tampons préparés réduits : conservé et vérifié

Pour les boucles continues avec fondu, seules les trames jouables sont conservées dans le tampon préparé, avec une marge de 128 trames après la fin de boucle. La réduction n’est faite que si elle économise plus de 10 %. Le début de lecture est inclus dans l’identité de cache ; les coordonnées de boucle, de lecture et de diagnostic sont réexprimées relativement à la première trame gardée.

Les WAV originaux restent intacts. Leur lecture/décodage initial reste complet : ce correctif réduit la copie préparée, sa place dans le cache PCM et la quantité à transmettre au moteur natif. Il ne prouve ni une division par six de la latence totale ni une division par six de toute la RAM de l’application. Les statistiques trimmedBytes sont cumulatives, pas un pic de mémoire résidente.

| Géométrie synthétique utilisant les réglages fournis | PCM complet | PCM préparé réduit | Rapport |
|---|---:|---:|---:|
| Bowed, 645 377 trames, départ 120 000 | 5 163 016 octets | 855 520 octets | 6,03 |
| Bowed, 575 202 trames, départ 12 000 | 4 601 616 octets | 1 092 528 octets | 4,21 |
| Bowed, 553 702 trames, départ 0 | 4 429 616 octets | 1 089 104 octets | 4,07 |

Dix configurations ont été rendues avant/après dans Chromium ET dans le moteur C++ hôte : trois géométries avec trois vitesses (0,5 ; 1 ; transposition de cinq demi-tons), puis une source 96 kHz vers une sortie 48 kHz. Les vingt comparaisons sont identiques bit à bit. Les signaux sont synthétiques : ce résultat porte sur le fonctionnement du découpage, pas sur une écoute des fichiers originaux Bowed. Les cinq tests Node fournis par Claude passent aussi.

Les boucles sans fondu, les boucles sustain et les cas où le départ est après la boucle ne sont pas raccourcis par ce chemin. Les trois géométries ne représentent pas toutes les zones de la banque ; le rapport six n’est pas un gain universel.

## 2. Recalage des couches : corrigé avant intégration

Le patch original prenait l’instant réel de départ de la source comme référence commune. Un sampleDelay volontaire de 200 ms était ainsi interprété comme un retard et faisait également avancer le contenu audio de 200 ms. Reproduction sauvegardée dans playback-before.json : délais [0 ; 0,2], offsets [0 ; 0,2], caughtUp=1.

La référence commune exclut maintenant sampleDelay. Le même scénario conserve les délais [0 ; 0,2], les offsets [0 ; 0] et caughtUp=0. Une couche réellement retardée par une lecture simulée est recalée ; si elle porte aussi un délai volontaire, seul le retard de chargement est pris en compte pour le curseur PCM.

Pour loop_sustain, le curseur de la queue au relâchement utilise aussi la position recalée. Le test contrôle l’égalité de cette position entre les couches. Il a également révélé une erreur existante : stop() était appelé sur la source principale avant start(). Cet appel prématuré a été retiré ; l’arrêt reste programmé après le démarrage, au même instant de relâchement.

Limite : il s’agit d’un recalage du curseur PCM. L’attaque d’enveloppe, la phase du vibrato et les automations ne sont pas toutes reconstituées à l’âge de la couche sœur. Le patch n’est donc pas présenté comme une synchronisation complète du moteur ni comme une preuve de fidélité parfaite au moteur Decent.

## 3. Voix relâchées : conservé

liveRelease pose désormais noteOff à l’instant de relâchement. Cela permet à la politique de vol de voix existante d’identifier ces voix comme déjà relâchées plutôt que comme touches encore tenues. Le test contrôle que seule la voix relâchée change de statut. Il ne mesure pas un gain CPU ni ne garantit l’absence de coupure lorsque les plafonds de voix sont dépassés.

## Vérifications exécutées ici

- 151 tests Node : zéro échec. Les médias omis de l’archive compacte ont d’abord été restaurés depuis l’APK 3.29.9 vérifiée, ce qui permet aussi d’exécuter performance-unit.
- 10 configurations de rendu, comparées avant/après dans deux moteurs : 20 comparaisons identiques bit à bit.
- 5 scénarios de revue du recalage : délai volontaire, couche froide, couche froide avec délai volontaire, queue sustain, statut de relâchement.
- 6 scénarios clavier issus du test de Claude, exécutés à chaud puis avec lectures lentes simulées : zéro voix restante dans les 12 cas. Les délais simulés sont désormais déterministes et le test échoue réellement en cas de voix restante ou d’erreur de page.
- Le banc des six scénarios utilise huit sources synthétiques dédupliquées et une estimation de quota simulée ample pour isoler le cycle de vie des notes. Ce n’est pas un essai de capacité de stockage ni un import complet des WAV originaux.
- 8 scénarios de fidélité Bowed, 17 régressions Bowed, 6 Slinky, 6 de préparation native : réussis. La régression Slinky porte sur son SFZ et des sons synthétiques, pas sur une nouvelle étude de fidélité de Slinky.
- APK : version, paquet, certificat, signature v2/v3 et alignement vérifiés. Les 2 860 sons intégrés, le manifeste audio, les ressources Android, le DEX et les bibliothèques natives restent identiques à la 3.29.9.

Les preuves détaillées sont dans reports/review-claude-3.29.10 et reports/bowed-3.29.10. Les fixtures XML Bowed et leurs réglages d’import restent identiques à la version que l’utilisateur vient de juger bonne. Les améliorations 3.29.8 et les fichiers de la base utilisateur sont préservés.

## Installation et limites

Installer l’APK par-dessus la 3.29.9, sans désinstaller. Les banques existantes bénéficient de ces correctifs de lecture au prochain chargement : aucun nouvel import n’est nécessaire pour ce patch. Le choix entre Legato auteur et Polyphonique auteur reste celui de l’utilisateur.

Aucun essai physique de cette 3.29.10 sur Galaxy Tab S8 Ultra, aucun nouveau relevé Bluetooth, aucun WAV original Bowed disponible ici. Les autres limites de fidélité et de surcharge documentées dans l’audit 3.29.9 demeurent. La réduction mesurée des tampons est prouvée sur les cas de contrôle ; le gain réel de latence, de mémoire totale et de stabilité doit encore être mesuré sur la tablette.

## Reproduction et sources

- `node --test tests/*.mjs`
- CHROMIUM_PATH vers Chromium headless : tests/claude-review-playback-browser.cjs, tests/bowed-stuck-repro-32910-browser.cjs (SCEN=cold-slow pour le second passage).
- CHROMIUM_PATH et PWA_RENDER vers le renderer C++ hôte : tests/claude-review-pcm-browser.cjs.
- APK : UBER_SIGNER vers uber-apk-signer, puis tools/cinematic/release-328x.py avec l’APK 3.29.9 comme base. Les sources natives ne sont pas modifiées.
- Médias du ZIP compact : `python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.10-natif-test-arm64.apk`. Le reçu courant vérifie l’empreinte de cette APK.

Référence technique consultée pour les boucles et les coordonnées d’échantillons : spécification W3C Web Audio, https://www.w3.org/TR/webaudio-1.0/#looping-AudioBufferSourceNode. Les résultats chiffrés ci-dessus proviennent des tests livrés.
