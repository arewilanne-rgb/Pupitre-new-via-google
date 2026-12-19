# Pupitre 3.23.3 — Horloge et sortie audio

Cette version poursuit la correction des coupures à partir du diagnostic 3.23.2 transmis le 4 novembre 2026. Elle conserve la qualité et les réglages audio existants. L’efficacité physique sur la tablette reste à confirmer.

## Ce que montre ton rapport

L’historique contient 224 observations sur 55.9 secondes, avec un pic de 72 voix. Aucun sample en retard, événement manqué, échec de chargement ni bloc FLAC en retard n’est relevé. Aucune préparation de sample n’est active dans cet historique. Le retard maximal du fil principal observé est de 13.4 ms. Le maximum de 353 ms du programmateur est cumulatif et ne permet pas de situer ce retard dans cette dernière minute.

En revanche, l’horloge audio avance de 64.41 secondes pendant 55.90 secondes réelles. Dans les 4.78 dernières secondes observées, elle progresse de 8.52 secondes, soit environ **1.78×**. C’est une anomalie temporelle importante. Le rapport précédent n’avait pas d’identifiant explicite de contexte ni d’indicateur de visibilité ; l’analyse suppose ici un même contexte courant et une page visible. La 3.23.3 trace les identifiants et suspend la comparaison en arrière-plan.

Ces données ne prouvent pas une cause matérielle unique, une surcharge CPU, ni une responsabilité précise du Bluetooth. La sortie est déclarée Bluetooth/stable, à 48 kHz, avec 245 ms de latence annoncée ; cette valeur n’est pas une mesure physique. Les 62 banques installées ne sont pas toutes chargées en RAM. Les compteurs de salles, zones et résonateurs sont cumulatifs et ne prouvent pas autant d’instances simultanées.

## Changements livrés

- Observation de l’horloge sur des fenêtres d’au moins cinq secondes, avec deux fenêtres anormales consécutives dans le même sens avant intervention. Les fluctuations ordinaires, suspensions, changements de contexte, périodes masquées et longues attentes du fil principal ne sont pas traités comme une dérive persistante.
- Au plus **une tentative de resynchronisation douce par contexte**, par suspension/reprise du même moteur et courts fondus de sortie. La partition, ses événements, le tempo, les effets et les samples sont conservés. Une courte pause peut être audible. La procédure ne s’exécute pas pendant un enregistrement et ne force pas la reprise après passage en arrière-plan. Si l’anomalie persiste, elle ne multiplie pas les pauses.
- Bouton **Diagnostic de la tablette → Réinitialiser la sortie audio (arrête la lecture)** : contexte neuf, samples en cache conservés. Il faut relancer la lecture après cette opération. La réinitialisation est refusée pendant un enregistrement.
- Renouvellement de la sortie lors d’un changement de route en mode stable : immédiat au repos, différé jusqu’à l’arrêt si la lecture est en cours.
- Libération explicite des processeurs des effets historiques retirés : ordre de terminaison, fermeture des ports et déconnexion. Les niveleurs, transitoires, transposeurs et résonateurs acceptent cet arrêt. Le garde-fou remplacé à l’initialisation est libéré aussi.
- Diagnostic enrichi : identité du WebView, identifiant de contexte, état et ratio de l’horloge, tentative de récupération, horodatage de sortie et compteurs de décrochage du navigateur si disponibles. API absente = mesure indisponible ; aucun zéro fictif n’est fabriqué. Les compteurs du navigateur restent distincts des décrochages matériels.

Aucune réduction des samples, de leur fréquence/profondeur, des effets, des presets, des réglages artistiques ou de la polyphonie. Aucun nettoyage des quatre éléments protégés.

## Vérifications exécutées

- **71 tests unitaires réussis** : observation temporelle, interruptions, remplacement de contexte, états de récupération, conversion des API en secondes et terminaison idempotente.
- Les six processeurs actifs sont comparés à la 3.23.2 sur 120 blocs stéréo chacun : **chaque échantillon Float32 reste identique**. Ils retournent ensuite explicitement faux après l’ordre de terminaison.
- **44 scénarios navigateur réussis, sans erreur JavaScript** : 8 de sortie/récupération, 13 d’effets et presets, 7 de violons, 10 de stabilité/FLAC et 6 de préparation/historique.
- 120 effets historiques créés puis retirés : 120 terminaisons et 120 ports fermés, même avec deux appels d’arrêt par effet.
- Vérification dans de vrais processeurs audio instrumentés : les six messages de terminaison sont reçus malgré la fermeture du port émetteur ; chaque processeur exécute sa terminaison. Cette instrumentation appartient uniquement aux tests.
- Horloge normale : aucune récupération. Horloge artificiellement accélérée ×1,8 : une seule suspension/reprise, même contexte, lecture et tempo conservés. La persistance du défaut simulé ne crée pas de boucle de récupération.
- Enregistrement en cours avec la même anomalie simulée : aucune suspension automatique, réinitialisation manuelle refusée, capture conservée.
- Demande de suspension artificiellement bloquée : délai dépassé enregistré, verrou de récupération libéré, aucune boucle de tentative, réinitialisation manuelle toujours accessible. Les demandes de suspension/reprise ont chacune une échéance de 1,2 seconde.
- Changement de route stable : contexte renouvelé au repos, lecture préservée jusqu’à l’arrêt lorsque le changement survient pendant celle-ci.
- Bouton réel du diagnostic : sortie recréée, lecture arrêtée, cache PCM et réglages conservés.
- Les 135 choix d’effets, A/B, sauvegarde/rechargement des presets, sidechain, ducking, limiteur et les corrections des violons passent toujours leurs scénarios.
- Boucles préparées par Worker et phrases natives tenues/liées : mêmes analyses et PCM que les références. Les tests de 32 voix progressives, d’arrêt pendant un décodage lent et de cache FLAC passent. L’écart historique entre FLAC segmenté transposé et BufferSource unique n’est pas présenté comme corrigé.
- **112 modules JavaScript** : syntaxe et imports relatifs valides.
- **2863 fichiers audio/métadonnées inchangés octet pour octet** ; aucun fichier audio ajouté ni supprimé. Presets, paramètres artistiques, classes et ressources natives conservés.
- APK : signature, certificat, paquet, versionCode 85, CRC, alignement et correspondance des 3017 assets avec les sources vérifiés. Les six sources Java sont comparées à la base vérifiée ; aucune recompilation Java complète n’est revendiquée.

## Limites et utilisation

Le défaut de pilote ou de moteur WebView n’a pas été reproduit physiquement. La dérive est injectée dans les essais pour vérifier le comportement du logiciel ; ces essais ne prouvent pas que suspension/reprise corrigera le problème sur la Tab S8 Ultra. Cette version apporte une tentative de récupération bornée et une réinitialisation accessible, sans promettre la disparition de toutes les coupures. Les limites historiques du moteur restent applicables.

Installer **Pupitre-Cinematic-3.23.3-test.apk par-dessus Cinematic, sans désinstaller**. Si la sortie reste altérée, utiliser le bouton de réinitialisation du diagnostic puis relancer la lecture. Un nouveau diagnostic indiquera si l’horloge s’est régularisée et si le WebView expose des compteurs de décrochage.

Le ZIP contient les sources, licences, tests et rapports. L’audio est restaurable à l’identique depuis l’APK, après vérification de son empreinte par `tools/performance/restore-audio.py`. Lire `README-3.23.3.md`. Les rapports des suites explicitement citées ci-dessus sont réexécutés ; les autres documents des anciennes versions restent historiques.

Les API optionnelles suivent les sources primaires [Web Audio 1.1 — AudioPlaybackStats](https://www.w3.org/TR/2026/WD-webaudio-1.1-20260922/#AudioPlaybackStats) et [tests Chromium de l’ancienne API en millisecondes](https://chromium.googlesource.com/chromium/src/+/46ad5479ba8c6529d1e9a3cdbb38fd6a22997c96/third_party/blink/web_tests/webaudio/AudioContext/audiocontext-playoutstats.html).

SHA-256 APK : `d122cc66496c005e6e79b879a1fcf4152e3219c84e6a9c2d7134a25d78fea8bd`.
