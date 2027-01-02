# Pupitre 3.25.2 — Ressources audio et stabilité

Cible : **Galaxy Tab S8 Ultra, 8 Go de RAM**. VersionCode **90**, paquet `fr.pupitre.atelier.cinematic`. Base **3.25.1**, la plus récente retrouvée au début de cette reprise. Les 3 032 assets des sources restaurées ont été comparés à son APK avant modification. Aucun retour à la 3.25.0.

## Résultat et portée

Trois rétentions de ressources sont corrigées : références aux voix terminées dans la polyphonie, points de connexion de sidechain des anciennes pistes, et chaîne récursive des prédécesseurs du legato enregistré. Ces défauts sont reproduits sur ordinateur dans le moteur 3.25.1. Leur présence ne prouve pas qu’ils expliquent toutes les coupures entendues sur la tablette. **Aucun essai sur tablette physique ou émulateur Android n’a été effectué.**

## Modifications

- `audio.js` : retire une voix de sa liste de polyphonie lorsque toutes ses sources se terminent, y compris timbales, notes abandonnées et roulements. Chaque voix conserve son propriétaire temporaire : les callbacks d’un export ou d’un ancien contexte ne modifient pas les listes du contexte courant. Aucun changement des seuils de polyphonie.
- Les points de connexion de sidechain inutilisés sont libérés. Une source encore sélectionnée par un compresseur survivant reste disponible, même si sa piste est retirée puis recréée. Ce cas a été testé.
- Le prédécesseur d’une transition enregistrée est utilisé pour programmer le fondu puis sa référence est effacée. Cela empêche de conserver récursivement toute la phrase ; les transitions, enveloppes et données PCM sont conservées.
- Le convolueur d’une salle est désormais inclus dans sa liste de nœuds à déconnecter. Le délai et le fondu de retrait existants sont conservés. Aucun gain CPU spécifique n’est attribué à cette correction.
- Le diagnostic indique 3.25.2 et expose `polyphonyGroups`, `polyphonyReferences` et `sidechainFeeds`. Ces compteurs décrivent les ressources suivies, pas tous les objets natifs ou la RAM totale.

## Mesures sur ordinateur

Linux, Chromium/Web Audio et JVM. Les suites audio sont exécutées successivement, sans ralentissement CPU artificiel pour l’essai prolongé.

| Scénario identique avant/après | 3.25.1 | 3.25.2 |
|---|---:|---:|
| Références de polyphonie après 20 séries, 80 identifiants de piste, 320 notes terminées | 320 | 0 |
| Listes de polyphonie restantes | 80 | 0 |
| Points de connexion de sidechain après retrait des pistes | 80 | 0 |
| Profondeur de chaîne après programmation de 40 notes de violon enregistré | 40 | 1 |
| Transitions enregistrées préparées dans ce scénario | 20 | 20 |

Essai continu : **300.3 secondes**, huit pistes, 64 événements par boucle, **59 changements d’effets**. Horloge du contexte / temps écoulé : **0.9638×**. Échantillons arrivés trop tard : **0** ; événements manqués au-delà du seuil du programmateur : **0** ; voix volées à la limite globale : **0**. L’intervalle maximal entre deux passages du programmateur atteint **1134 ms**. Avec l’écart d’horloge ci-dessus, cela empêche de conclure à une temporisation entièrement régulière dans cet environnement, malgré les compteurs d’événements à zéro. Le rapport brut conserve tous les points d’observation. À l’arrêt : 0 voix, 0 références de polyphonie, 0 bus de piste et 0 points de connexion restants. Le mastering global configuré reste présent.

Pendant cet essai, caches d’échantillons suivis : **24.38–24.38 Mio** ; caches de tenues : **16.07–16.07 Mio**. Ce sont des compteurs de buffers, **pas une mesure RSS ni la consommation réelle d’une Tab S8 Ultra**. L’horloge Web Audio ne mesure pas la vitesse au DAC, les pertes matérielles ou la latence tactile.

Contrôles supplémentaires, conservés intégralement dans les sources :

| Ordre / durée | Horloge 3.25.1 | Horloge 3.25.2 |
|---|---:|---:|
| Avant puis après, 60 s par version | 0.9999× | 0.9398× |
| Avant puis après, 30 s par version | 0.9996× | 0.8671× |
| Après puis avant, 30 s par version | 0.9981× | 1.0000× |

Le contrôle en ordre inverse retrouve une horloge régulière dans les deux versions. **L’irrégularité n’est donc pas constante dans ce banc ; son origine reste indéterminée.** Ces observations ne permettent ni d’attribuer une régression de tempo à la correction ni de valider définitivement la temporisation. Elles s’ajoutent aux 84 scénarios principaux, sans être comptées dans ce total.

## Son, projets et imports

Les rendus de violons natifs avec legato et dans l’aigu ont un écart PCM maximal **nul** face à la 3.25.1. Le scénario de violon enregistré a un écart maximal **9.31e-10**. Le test de convolution déterministe est identique. La chaîne complète avec réverbération présente un maximum de **7.6e-07**, RMS **2.3e-08** ; une variation de rendu à rendu du même ordre est observée sur la même version, et reste divulguée dans le JSON. Il ne s’agit pas d’une comparaison acoustique sur haut-parleurs Samsung.

**2 860 fichiers audio identiques octet par octet**, aucun ancien asset supprimé. Catalogues, presets et modules des violons inchangés. Les quatre éléments protégés restent présents : **libellé HD, secours historiques, Synthèse légère et banques de legato expérimentales**. Aucun réencodage, rééchantillonnage, baisse de précision ou réduction de polyphonie. Aucun changement du stockage ou du format des projets/presets ; les essais de 20 projets, sauvegarde/réouverture et gel/dégel passent.

Imports 3.25.1 conservés : `bank-import.js`, `decent-staged.js`, `folder-scan.js` et scanner natif inchangés. Réexécution réussie du dossier DSPRESET de **408 Mio réels / 51 WAV**, du ZIP sparse de **600 Mio** et du scanner sur **6 416 entrées / deux volumes**. Le ZIP sparse vérifie l’accès par tranches, pas 600 Mio de sons distincts. La banque exacte Mark__Nowa__Taylor_Violin_Experiments_Decent_Sampler n’a pas été fournie : sa compatibilité complète reste non vérifiée. Les limitations XML, effets/bindings Decent et 128 Mio par son restent celles de la 3.25.1.

## Tests et livraison

**96 tests unitaires**, **84 scénarios navigateur réussis**, contrôle de syntaxe/imports de **127 modules** et test JVM du scanner réussi. Détail par suite : `reports/session-3.25.2-summary.json`. Le scénario de changements de projet relève quelques petits retards de programmation, sans événement manqué ; il ne prouve pas une absence de décrochage matériel.

Un premier essai d’instrumentation interne des processeurs audio s’est bloqué et a été interrompu. Il est **non concluant et non compté**. Les sept autres scénarios de sortie passent dans un lancement séparé : horloge normale, défaut d’horloge injecté, récupération bornée, protection de l’enregistrement, expiration, changement de route et réinitialisation. Les anciens rapports du ZIP sont historiques ; seuls les fichiers répertoriés dans la synthèse courante attestent les essais de cette livraison.

Compilation Java/DEX/ressources/assets complète ; signature, CRC ZIP, alignement et correspondance des **3 032 assets** vérifiés. DEX et ressources compilées identiques à la 3.25.1. Même certificat SHA-256 : `74c6e91a80cf86097a1ceee8f7c81fd9a740cff792d9e9e713881cb804a88a54`.

APK : `Pupitre-Cinematic-3.25.2-test.apk`, **307882004 octets**.
SHA-256 : `806bbf88ec6a9241874755a48159e8f8235fdc15eb3e369fcca89b742dde7353`.

Installer **par-dessus sans désinstaller ni effacer les données**. Reprendre le projet problématique pendant cinq à dix minutes, essayer les violons/effets et réouvrir une banque importée. La mise à jour réelle, le sélecteur Android, la RAM, le Bluetooth/Dolby et la sortie des haut-parleurs de la tablette restent à valider sur l’appareil. Un diagnostic 3.25.2 après une coupure permettra de rapprocher le symptôme des nouveaux compteurs. Les sources compactes se restaurent depuis cette APK exacte ; procédure dans `README-3.25.2.md`.
