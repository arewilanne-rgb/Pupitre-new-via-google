# Pupitre Cinematic 3.29.0 — banques, expression et stabilité

Livraison du 11 novembre 2026. Appareil cible : Galaxy Tab S8 Ultra, **8 Go de RAM**.

**APK produite et contrôlée sur ordinateur. Aucun essai sur la tablette physique n’a été effectué. Le réalisme préféré reste à juger à l’écoute.**

## Installation et premiers essais

1. Installer `Pupitre-Cinematic-3.29.0-natif-test-arm64.apk` par-dessus Pupitre Cinematic 3.28.1, sans désinstaller l’application.
2. Ouvrir un projet connu, vérifier ses instruments, presets et réglages.
3. Dans le choix d’instrument, ouvrir **À revoir — qualité sonore**, puis **Source · qualité**. Les instruments restent jouables ; le bouton **Conserver dans la sélection** les remet dans la sélection principale. L’avis et la note personnelle sont mémorisés. Aucun remplacement de piste n’est automatique.
4. Ouvrir **Prises acoustiques** pour comparer dix instruments à prises natives déjà présents dans l’application : violon, violoncelles, violoncelle Karoryfer, flûte, cor, piano, grosse caisse et chœurs assemblés. Il ne s’agit pas de nouveaux enregistrements téléchargés.
5. Sur Spellsinger, reprendre le projet qui bloquait, lancer la lecture, changer plusieurs fois de notes/sons, puis réessayer après quelques minutes. Si le blocage persiste, exporter un nouveau diagnostic.
6. Pour l’expression, tester un long crescendo avec le violoncelle Karoryfer et la molette en mode Nuance. Comparer aussi un jeu fixe et un passage polyphonique ; les grandes variations à quatre couches peuvent demander plus de calcul.

## Ce qui a changé

### Cache des boucles fondues

La réserve séparée de 64 Mio pouvait jeter les grandes copies préparées, puis les refaire à la note suivante. La version 3.29.0 prépare le fondu pendant le chargement et conserve **le tampon préparé à la place du tampon brut dans le cache de l’échantillon**. Les lectures Web Audio et natives réutilisent le même tampon. Les recherches entre zones sont faibles : elles ne maintiennent pas une deuxième réserve de PCM en mémoire.

- Le fichier d’origine n’est jamais modifié.
- Des réglages de boucle différents gardent des tampons distincts ; des réglages identiques peuvent partager la préparation.
- La libération d’un échantillon reste gérée par le cache ordinaire. Une préparation peut donc encore être nécessaire après une véritable éviction ou un rechargement ; ce n’est pas une promesse de conservation illimitée.
- Le budget ordinaire des échantillons et les plafonds de voix n’ont pas été augmentés.
- Le calcul des fondus est identique à l’échantillon près sur les fixtures vérifiées, dont les trois WAV/IR réels de Mark.

**Mesure sur ordinateur, fixture synthétique :** dix tampons stéréo de 32 Mio, parcourus trois fois. Ancien fonctionnement : au moins 30 préparations, 28 évictions de la réserve, environ 1338 ms de travail cumulé. Nouveau : 10 préparations initiales, puis **0 nouvelle préparation** durant les trois parcours. Les temps précis figurent dans `loop-cache-benchmark.json`. Ce sont des compteurs de tampons et des temps de ce banc ; ce ne sont pas des mesures de RAM ni de latence Android.

Le pont natif simulé réutilise le tampon préparé : un transfert préparé et **zéro transfert synchrone supplémentaire** pour dix répétitions. Six scénarios complémentaires vérifient la préparation, les interruptions et l’égalité du PCM dans le cœur C++ compilé pour l’ordinateur.

### Expression avec quatre nuances enregistrées

Les banques à quatre couches pouvaient rester limitées aux deux couches choisies au début d’une note, même lorsque le crescendo traversait tout le registre dynamique. Les notes longues pilotées par une large courbe de dynamique ou par CC1 peuvent maintenant parcourir les quatre nuances réellement disponibles. Les notes fixes conservent leur sélection historique ; piano, frappes et articulations courtes gardent leur comportement.

Le détail est limité aux banques natives à quatre couches, sans étendre sans limite le nombre de couches des banques plus lourdes. Aucune nuance ni transition legato n’a été inventée. Les courbes restent déterministes. Les aigus des violons historiques testés restent identiques à leur référence.

### Instruments à revoir et comparaison

Le sélecteur dispose d’une catégorie séparée, d’un badge sur les résultats retrouvés par recherche et d’une fiche expliquant cause, limite restante, source, licence et alternative disponible. Les anciennes études retirées du choix redeviennent identifiables et écoutables. Une phrase courte et un essai de trois notes tenues sont proposés.

Le classement est réversible et indépendant du son des projets. Un avis personnel permet de conserver ou mettre à part un instrument ; il survit au rechargement. Les identifiants et chemins des sons sont conservés. Les synthèses volontaires ne sont pas jugées mauvaises du seul fait de leur caractère synthétique.

## Audit des sources disponibles

- **157 instruments** inventoriés dans le catalogue fourni.
- **225 jeux d’échantillons**, **1876 fichiers historiques sondés**, **982 fichiers natifs distincts vérifiés par SHA-256**.
- Aucun fichier manquant ni différence d’empreinte détecté dans ce périmètre.
- **34 instruments à revoir** au classement initial : 10 anciennes études/ensembles limités et 24 jeux historiques destinés à imiter des instruments acoustiques. Les autres sont marqués à écouter, pas déclarés excellents.

Les limites historiques sont concrètes : sources mono compressées de quelques secondes, peu ou pas de nuances enregistrées, étendue réduite ou prises trop courtes pour les longues lignes. Une égalisation ou une réverbération ne recrée pas les enregistrements absents. Cette livraison conserve ces sons et met en avant les prises acoustiques disponibles ; elle ne prétend pas transformer toutes les banques historiques en banques professionnelles.

Les imports personnels installés uniquement sur la tablette ne figurent pas dans l’APK. Le preset SFZ de Slinky, le DSPRESET de Mark et trois vrais WAV/IR de Mark sont disponibles dans les fixtures. Les fichiers complets de ces banques et les enregistrements complets de Spellsinger n’ont pas été trouvés dans les pièces accessibles. Les imports et effets sont testés avec les éléments disponibles ; l’ensemble de ces banques ne peut pas être certifié à l’écoute ici.

### Instruments mis à part au départ

| Instrument | Famille | Cause et limite |
|---|---|---|
| Violons I | cordes | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Violons II | cordes | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Altos | cordes | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Contrebasses | cordes | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Hautbois | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Clarinette | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Basson | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Piccolo | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Cor anglais | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Clarinette basse | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Contrebasson | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Trompettes | cuivres | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Trombones | cuivres | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Tuba | cuivres | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Chœur | voix | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Flûte alto | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Flûte à bec | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Saxophone soprano | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Saxophone alto | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Saxophone ténor | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Saxophone baryton | bois | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Bugle | cuivres | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Euphonium | cuivres | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Cimbasso | cuivres | Sources opus, mono, de 2,7 s environ ; pas de nuances ni de transitions enregistrées dans ce jeu. |
| Présence · Ensemble féminin Ah · aigu | voix | Ancien ensemble vocal à tessiture étroite, conservé pour les morceaux existants. |
| Présence · Ensemble féminin Ou · aigu | voix | Ancien ensemble vocal à tessiture étroite, conservé pour les morceaux existants. |
| Présence · Ensemble masculin Ah · ténors | voix | Ancien ensemble vocal à tessiture étroite, conservé pour les morceaux existants. |
| Présence · Ensemble masculin Ou · ténors | voix | Ancien ensemble vocal à tessiture étroite, conservé pour les morceaux existants. |
| Présence · Ensemble masculin Ah · grave | voix | Ancien ensemble vocal à tessiture étroite, conservé pour les morceaux existants. |
| Présence · Ensemble féminin Ah · médium | voix | Ancien ensemble vocal à tessiture étroite, conservé pour les morceaux existants. |
| Présence · Solo féminin · legato vocal enregistré | voix | Étude à tessiture étroite et prises finies, parfois inférieures à une seconde. Ne convient pas aux longues mélodies dans tout le registre. |
| Présence · Solo masculin · legato vocal enregistré | voix | Étude à tessiture étroite et prises finies, parfois inférieures à une seconde. Ne convient pas aux longues mélodies dans tout le registre. |
| Présence · Violon solo · transitions enregistrées | cordes | Étude à tessiture étroite et prises finies, parfois inférieures à une seconde. Ne convient pas aux longues mélodies dans tout le registre. |
| Présence · Violoncelle solo aigu · transitions enregistrées | cordes | Étude à tessiture étroite et prises finies, parfois inférieures à une seconde. Ne convient pas aux longues mélodies dans tout le registre. |

L’inventaire des 157 instruments et l’audit des 225 jeux sont inclus dans les sources : `reports/quality-3.29.0/instrument-inventory.json` et `source-audit.json`. Les appréciations esthétiques restent ouvertes à ton avis.

## Comparaison audio fournie

`Pupitre-3.29.0-Comparaison-avant-apres.mp3` contient :

- 0 à 9,2 s : lecture de référence 3.28.1 ;
- 9,2 à 10,2 s : silence ;
- 10,2 à 19,4 s : nouvelle lecture 3.29.0.

Ce sont les mêmes deux notes longues du violoncelle Karoryfer, mêmes vélocités et mêmes courbes. Le premier crescendo monte puis le second redescend. Il n’y a ni réverbération ajoutée ni mastering. Seul un gain constant rapproche le volume perçu : **−22,99 LUFS avant / −23,00 LUFS après**, sans écrêtage ; crêtes vraies respectives −14,62 et −14,87 dBTP. Aucun compresseur ni limiteur ne masque les différences. Les deux WAV stéréo 44,1 kHz / 24 bits sont dans `ecoutes/3.29.0/` de l’archive des sources. Les rendus bruts et les mesures peuvent être régénérés par les scripts fournis.

Cette comparaison illustre la correction du parcours des nuances ; ce n’est pas une nouvelle prise de violoncelle. La préférence de timbre doit être confirmée à l’écoute.

## Vérifications sur ordinateur

- 134 vérifications de la commande de tests Node, sans échec ni test ignoré ; quatre nouveaux tests ciblent boucles, partage entre zones, nuances et classement réversible.
- 13 suites de régression terminées : préparation et récupération natives, graphe, gestionnaire de banques, Decent tolérant et statique, Mark progressif, Slinky, chœurs, scènes Spellsinger, violons, voix Présence et bornes SFZ.
- Sept scénarios de réglages de banque : gain mesuré, réverbérations, classement et interface.
- Cinq scénarios d’interface/persistance et de pont natif dans le nouveau banc ; rendus avant/après sans valeur non finie.
- Référence des aigus : 12 combinaisons note/variante, différence maximale nulle dans le test conservé. Aucun bruit d’archet, de souffle ou de marteau ajouté aux enregistrements acoustiques testés.
- Portrait 450 × 900 et paysage 1280 × 800 inspectés ; aucun débordement horizontal détecté en portrait.

Les rapports détaillent les conditions et résultats. Les mesures CPU, sorties Bluetooth, température, mémoire système et sous-exécutions sur la Tab S8 Ultra restent à réaliser sur l’appareil.

## APK, préservation et reconstruction

- Version réelle du manifeste : **3.29.0-natif-test**, code **140**.
- Paquet : `fr.pupitre.atelier.cinematic` ; même certificat de test que l’APK native de base.
- **2860 fichiers audio identiques octet par octet** à la base. Manifeste des échantillons identique aux sources 3.28.1.
- Presets historiques/Studio, paramètres artistiques de `performance.js`, catalogue Présence et ambiances contrôlés identiques aux sources 3.28.1.
- DEX, ressources et bibliothèques ARM64 conservés et contrôlés identiques à la base native. Les changements de lecture se trouvent dans les modules JavaScript embarqués. Le cœur C++ a été recompilé pour les tests sur ordinateur, pas pour créer de nouvelles bibliothèques ARM64.
- SHA-256 de l’APK : `7de64f7070056207b12313be31b3458930d14262f6c9749fb1d24f244cad1227`.

L’APK est assemblée par `tools/cinematic/release-328x.py`, qui vérifie les sources natives, reprend les bibliothèques déjà compilées, remplace les assets, met à jour le manifeste binaire, aligne puis signe. Le Gradle historique concerne un autre identifiant de paquet ; il ne constitue pas la procédure de livraison Cinematic utilisée ici.

L’archive de sources reste compacte : les médias de l’application se restaurent depuis **l’APK 3.29.0 correspondante**, vérifiée par empreinte, avec `python3 tools/performance/restore-audio.py /chemin/vers/Pupitre-Cinematic-3.29.0-natif-test-arm64.apk`. Les scripts d’audit, de tests, de comparaison et les rapports sont fournis. La réutilisation de l’APK livrée comme base permet de reconstruire les assets de cette version sans redemander les banques audio.
