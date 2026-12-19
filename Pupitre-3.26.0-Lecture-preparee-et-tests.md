# Pupitre Cinematic 3.26.0 test

Installer en mise à jour de la 3.25.9, versionCode 98, même identifiant et même certificat.

## Ce que montre le dernier essai

Le rapport 3.25.9 confirme deux pauses pour dérive, puis un troisième contexte. Les relevés conservés de chaque contexte montent respectivement à 16, 6 et 9 interruptions signalées par le navigateur. Ces compteurs repartent à zéro après recréation. Le dernier relevé utilise le Bluetooth. Le précédent rapport 3.25.8 utilisait les haut-parleurs. Ils ne constituent pas un comparatif contrôlé.

Pendant la fenêtre du dernier contexte, le fil principal a un retard maximal de huit millisecondes. Il reste 1,15 Go de RAM système disponible, sans alerte Android de mémoire faible. Le graphe conserve cinq salles, cinq racks d’ambiance et quatre racks de mastering. Le rapport rend une surcharge du traitement audio plausible, sans mesurer directement le temps CPU de chaque effet.

## Lecture préparée

Le bouton Préparer est ajouté près de Lecture dans la barre du studio. Il utilise le rendu de pistes déjà présent dans Pupitre pour calculer chaque piste MIDI avec ses effets avant l’écoute. Les flux directs et les retours d’effets sont conservés séparément en fichiers WAV Float32. Le mastering reste appliqué au mixage pendant la lecture.

Les pistes d’origine et leurs réglages sont stockés dans le champ freeze.original. Le rendu est publié dans le morceau en une seule mise à jour après réussite de toutes les pistes et du contrôle mémoire. Une annulation ou une modification du morceau pendant le travail empêche cette publication. L’action d’annulation habituelle peut revenir au morceau antérieur. Chaque piste peut également être dégelée depuis ses réglages.

La préparation utilise du temps de calcul et du stockage supplémentaire. Des médias internes générés avant une annulation ou une erreur peuvent rester stockés sans être référencés par le morceau. Les données de l’utilisateur sont conservées.

Pour préserver les comportements pris en charge, cette préparation complète demande un tempo fixe, une boucle de transport désactivée et des effets de piste indépendants. Un effet qui utilise une autre piste comme source empêche la préparation complète. Le projet préparé doit rester sous la limite existante de 192 Mio de médias décodés. Si cette limite est dépassée, les pistes d’origine restent en place et le gel individuel dans leurs réglages permet de préparer une partie du morceau.

La durée du morceau est étendue aux queues de rendu pour conserver les fins de notes et de réverbération.

## Dérive de sortie

Une dérive progressive seule affiche désormais un avertissement, sans arrêter puis recréer automatiquement le moteur en boucle. La pause de protection reste active pour une discontinuité importante de l’horloge et les interruptions prolongées du programmateur. Le profil de sortie stable de la Tab S8 Ultra et la sortie 48 kHz sont conservés.

## Vérifications sur ordinateur

114 tests Node et 14 scénarios navigateur réussis.

Le scénario à deux pistes de piano, avec panoramiques et deux inserts de réverbération, compare le rendu original au rendu préparé à 48 kHz. L’écart RMS relatif final est de 0,0000033203, soit environ 0,000332 %. Le seuil du test est de 0,00001. La comparaison initiale à fréquences différentes ne satisfaisait pas ce seuil. Les vérifications finales emploient le profil 48 kHz de la tablette. La conservation complète des queues est également vérifiée.

La lecture préparée du test utilise deux bus et quatre voix audio, zéro insert de piste, zéro rack d’ambiance et zéro salle active. Le score ne contient plus de notes MIDI à synthétiser. Les deux pistes d’origine sont récupérées exactement par dégel. Les essais vérifient aussi l’annulation et la préparation depuis le bouton réel du studio.

L’essai historique de gel individuel conserve un écart RMS relatif d’environ 0,0000000723. Le rendu utilise Float32 ; une identité bit à bit de tous les mixages préparés n’est pas revendiquée.

Les huit scénarios de sortie vérifient notamment qu’une dérive persistante à 1,8 ou 0,84 fois la vitesse continue d’être signalée sans pause automatique par ce seul critère, et que le profil matériel reste sélectionné. Le test du saut abrupt de cinq secondes continue de provoquer la pause avant le parcours des événements anciens.

Comparaison des APK entrée par entrée, alignement et signature vérifiés. Tous les médias embarqués, AudioWorklets, ressources natives et classes DEX sont identiques à la 3.25.9. Les modifications concernent les fichiers JavaScript répertoriés dans reports/3260-integrity.json et la version du manifeste.

Aucun essai physique de la 3.26.0 sur tablette n’a été effectué par l’assistant. L’absence de grésillement sur ce projet et le temps de préparation restent à mesurer sur l’appareil.

## Essai demandé sur la Tab S8 Ultra

1. Installer la mise à jour, sauvegarder le projet et désactiver Boucle.
2. Toucher Préparer près de Lecture, puis attendre le message de fin.
3. Toucher Lecture et écouter le même passage sur les haut-parleurs.
4. Exporter le diagnostic de Pupitre et préciser le résultat à l’écoute.

Pour modifier de nouveau les notes d’une piste préparée, ouvrir ses réglages et choisir Dégeler. Un changement de tempo invalide les rendus selon le mécanisme existant de Pupitre.

Les sources compactes se complètent avec les entrées assets/ de l’APK 3.26.0 extraites dans app/src/main/. Le script tools/cinematic/release-3260.py utilise l’APK 3.25.9 comme base vérifiée.
