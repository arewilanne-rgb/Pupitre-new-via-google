# Pupitre Cinematic 3.25.9 test

VersionCode 97. Installer cette APK directement en mise à jour de Pupitre Cinematic. La signature de développement et l’identifiant Android sont conservés.

## Diagnostic de la 3.25.8 sur la tablette

Le rapport du 6 novembre à 01:37 heure française indique 58 sous-alimentations rapportées par la WebView, soit 1,16 seconde cumulée pour 43,8267 secondes audio. La sortie déclarée est le haut-parleur, à 48 kHz. Le mode est automatique et le contexte ne se déclare pas stable. La récupération n’a été déclenchée aucune fois.

Dans la fenêtre récente de 43,21 secondes, aucun événement musical tardif ou manqué ni voix volée n’a été compté. Le maximum atteint 43 voix. Le retard maximal du fil principal est de 171,7 ms. Ces résultats montrent une amélioration du programmateur par rapport au rapport 3.25.6, mais les projets et scénarios ne sont pas contrôlés identiques. La sortie audio continue de mal fonctionner.

Le rapport donne environ 907 Mo de RAM disponible, sans alerte Android de mémoire faible. Le cache source atteint environ 437 Mio, avec 202 sons protégés. La PSS du processus hôte ne représente pas toute la RAM du moteur WebView.

## Détection corrigée

Les rapports de vitesse restent entre les anciennes limites 0,8 et 1,2. Par exemple, plusieurs fenêtres rapportent environ 0,84, puis la vitesse remonte à environ 1,18. La protection précédente pouvait ainsi garder le libellé healthy.

La 3.25.9 demande désormais trois fenêtres consécutives de dérive de même sens supérieure à 5 %, chaque fenêtre durant au moins cinq secondes. Pour les écarts supérieurs à 20 %, deux fenêtres restent suffisantes. Les reprises, changements de contexte et interruptions de mesure conservent leur remise à zéro. Une dérive confirmée utilise la pause avec recréation de sortie de la 3.25.8. Il faut ensuite appuyer sur Lecture pour relancer.

Les couples d’horodatages de sortie rapportés par le navigateur vieillissent anormalement et retournent parfois une heure future. Leur différence brute avec currentTime ne doit pas être interprétée comme une latence acoustique. Le JSON expose maintenant ageMs et reliable. Une paire est marquée exploitable si son âge se situe entre −100 ms et une seconde et son écart brut avec currentTime entre −100 ms et une seconde. Ces seuils constituent un contrôle de cohérence logiciel. Une paire incohérente ne suffit pas à déclencher seule une récupération.

## Profil de la Tab S8 Ultra

Le nom de modèle renvoyé par le pont Android, par exemple « samsung SM-X906B », est reconnu. Les variantes SM-X900 et SM-X906 utilisent en mode automatique le latencyHint playback et une fréquence de sortie demandée de 48 kHz. Le rapport précédent était déjà à 48 kHz. Le changement vise principalement le choix de tampon.

Le mode Rapide reste sélectionnable. Le profil peut augmenter le décalage entre la touche et le son. Les rapports contiennent requestedLatencyHint et deviceProfile ainsi que la fréquence effectivement obtenue. Le volume, les instruments, les effets et la polyphonie gardent leurs réglages.

## Tests effectués sur ordinateur

114 tests Node réussis. Les tests ajoutés vérifient une dérive lente à 0,84 fois la vitesse, la tolérance à une petite variation et les horodatages anciens ou futurs. Le décodeur, les fondus et les traitements audio gardent leurs tests de fidélité précédents.

Les scénarios Chromium vérifient la marche normale, la dérive à 1,8 fois la vitesse, la dérive à 0,84 fois la vitesse, la capture, le changement de sortie, la réinitialisation manuelle, la libération de 120 effets et le choix du profil Tab S8 Ultra avec le nom de modèle complet. Le test de saut d’horloge et de pause avant programmation a également été réexécuté.

La comparaison des APK confirme les mêmes contenus pour tous les sons, les AudioWorklets, le DEX et les ressources natives. Seuls les fichiers indiqués dans reports/359-integrity.json et la version du manifeste changent. Signature et alignement vérifiés.

Aucun essai physique de la 3.25.9 sur la tablette n’a été effectué par l’assistant. Le choix du tampon est une correction ciblée, dont l’effet sur les grésillements doit être mesuré sur appareil.

## Essai sur la tablette

Après installation, fermer puis rouvrir Pupitre. Garder la sortie en mode Automatique. Rejouer le même passage sur les haut-parleurs environ une minute. Noter si le son grésille et si la lecture se met en pause. Exporter ensuite le diagnostic de Pupitre. Dans output, deviceProfile doit valoir tab-s8-ultra et requestedLatencyHint doit valoir playback en mode automatique.

Les sources compactes se complètent avec les entrées assets/ de l’APK 3.25.9, extraites dans app/src/main/. Le script tools/cinematic/release-359.py prend l’APK 3.25.8 comme base vérifiée.
