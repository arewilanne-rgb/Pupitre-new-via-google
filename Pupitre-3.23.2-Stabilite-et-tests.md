# Pupitre 3.23.2 — Préparation des notes et coupures audio

Cette version répond aux craquements/coupures encore signalés avec la 3.23.1. Elle corrige des sources de charge confirmées dans le code, sans revendiquer une cause matérielle unique ni une validation physique sur la tablette.

## Diagnostic reçu

Le rapport du 3 novembre 2026 concerne une Samsung SM-X906B : 62 banques installées, environ 377 Mio de samples décodés, 32 Mio de blocs FLAC, sortie Bluetooth en mode stable avec un retard annoncé de 245 ms. Il était capturé au repos, sans voix ni flux progressif actif, sans événement manqué ni erreur de bloc relevée. Il ne mesure ni la charge du fil audio, ni les décrochages matériels, et ne permet pas d’attribuer les craquements au Bluetooth. La quantité installée sur disque n’est pas assimilée à de l’audio entièrement chargé en RAM. Aucune banque n’a été supprimée.

## Corrections livrées

- Analyse et préparation des boucles des samples natifs dans un Worker, avec une préparation à la fois, partage des demandes portant sur le même buffer et priorité au jeu. Les sons de la première phrase sont préparés au préchargement ; le chemin déjà préparé reste direct. Une touche relâchée pendant l’attente ne redémarre pas tardivement.
- Cache distinct des copies de boucles limité à 96 Mio. Les originaux sont conservés ; l’éviction laisse finir les voix en cours et permet une reconstruction exacte. Ce budget exclut les buffers encore utilisés par des voix et les autres allocations du moteur : il ne plafonne pas la mémoire totale du processus.
- Contrôleurs Studio allégés sous leur seuil d’action : logarithmes et puissances évités quand ils ne modifient pas la réduction demandée. Détecteurs, relâchements et fréquence de contrôle conservés.
- Historique roulant des 60 dernières secondes d’activité audio dans les diagnostics, sans besoin d’avoir ouvert le panneau pendant le problème. Échantillonnage toutes les 250 ms pendant l’activité, arrêté au repos ; tâches longues relevées si le navigateur les expose. Aucune mesure de CPU audio ou de décrochage matériel n’est inventée.

Les échantillons, leurs formats natifs, les réglages artistiques, les effets/presets et la polyphonie sont préservés. Les quatre éléments protégés ne font l’objet d’aucun nettoyage.

## Contrôles exécutés

- 65 tests unitaires réussis, dont comparaison exacte des analyses et des boucles à la 3.23.1, sources originales intactes, partage des préparations et évictions sous pression du cache.
- Comparaison des contrôleurs Studio sur 10 800 blocs, trois modes, peak/RMS, silence, seuil, knee, relâchement et changements de paramètres : mêmes sorties Float32 et mêmes états internes.
- 36 scénarios navigateur réussis, sans erreur JavaScript : 6 de préparation/historique, 13 d’effets et presets, 7 de violons, 10 de stabilité/FLAC.
- Worker réel à 44,1 et 48 kHz, stéréo : analyse et chaque échantillon des boucles identiques à la référence ; PCM original non détaché. Six demandes concurrentes partagent leur résultat.
- Phrases natives avec tenue longue, crossfade de couches, legato et portamento : écart maximal nul dans les comparaisons directes à la 3.23.1.
- Notes réelles préchargées : aucun nouveau calcul de boucle synchrone ni nouveau travail Worker pendant ces notes chaudes ; raccord lié conservé. Une note froide immédiatement relâchée ne subsiste pas.
- Les 135 choix d’effets, sauvegarde/rechargement de presets, A/B, ducking, sidechain et limiteur passent leurs scénarios. Aigus historiques et absence de souffle ajouté restent vérifiés.
- Lecture de 32 voix progressives : une minuterie, aucune erreur/bloc tardif dans ce scénario, aucun reste après arrêt. L’écart préexistant entre FLAC segmenté transposé et un BufferSource unique reste documenté ; il n’est pas présenté comme corrigé.
- Historique disponible après arrêt et arrêt de sa minuterie au repos. Repli sans Worker vérifié.
- 110 modules JavaScript : syntaxe et imports relatifs valides.
- 2863 fichiers audio/métadonnées et les presets/réglages artistiques inchangés octet pour octet. Aucune entrée existante de l’APK supprimée.
- APK signé, CRC et alignement contrôlés ; paquet/certificat conservés, versionCode 84 ; les 3015 assets correspondent aux sources. Classes et ressources natives identiques à la 3.23.1. Aucune compilation Java complète n’est revendiquée.

## Mesures synthétiques et limites

Dans le dernier essai Chromium avec ralentissement CPU émulé ×6, 16 sons stéréo de 12 secondes préparés à froid : le plus gros intervalle de la minuterie d’interface passe de 909 ms à 174 ms. Le temps total de préparation passe de 909 ms à 1563 ms : le gain recherché est de rendre le fil principal disponible, pas de promettre un chargement total plus rapide. Ces temps dépendent de la charge du système et ne sont pas des mesures sur Android.

Dans le benchmark Node/VM de 16 contrôleurs Studio pendant une seconde de signal sous le seuil, les logarithmes passent de 768 000 à zéro par mode. Les contrôleurs de compression/ducking évitent aussi les puissances par échantillon quand leur réduction est exactement nulle. Ces économies ne décrivent pas la charge d’un mix complet ; les sorties sont comparées séparément pour leur exactitude.

Le premier chargement peut être plus long. Une copie évincée peut nécessiter une nouvelle préparation. Sans Worker utilisable, le repli garde les mêmes calculs sur le fil principal. Une surcharge du fil audio, du système ou de la liaison Bluetooth peut toujours provoquer des coupures. Installation, écoute, CPU, batterie et décrochages réels sur la tablette n’ont pas été vérifiés physiquement. Les limites antérieures du moteur et du limiteur interpolé restent applicables.

## Installation

Installer **Pupitre-Cinematic-3.23.2-test.apk par-dessus Cinematic, sans désinstaller**. Après une coupure, arrêter puis exporter le diagnostic rapidement pour conserver l’historique des dernières 60 secondes.

Le ZIP contient les sources, licences, tests et rapports. L’audio est restaurable à l’identique depuis l’APK livré, après vérification SHA-256, avec `tools/performance/restore-audio.py`. Lire `README-3.23.2.md` ; les documents des versions précédentes restent historiques.

SHA-256 APK : `d0e0ce18b504e8e3f9c7d108410e3d73619ef7452a05bd1a41fe28994740a14b`.
