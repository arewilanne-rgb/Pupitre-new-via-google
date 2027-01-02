# Pupitre 3.25.5 — Mark progressif et compatibilité de découpe SFZ

**Base 3.25.4**, versionCode **93**, cible **Galaxy Tab S8 Ultra, 8 Go de RAM**. APK compilée et vérifiée. Tests sur **Linux/Chromium uniquement** ; aucun appareil Android physique ni émulateur testé.

**Mark : mode progressif implémenté et testé avec tes deux WAV G3 et ton IR réelle. Slinky : SFZ utilisateur reçu et contrôlé ; l’ancien rejet est reproduit avec ce SFZ et des WAV générés, puis les 84 zones sont importées et rouvertes avec succès par la 3.25.5. Les WAV Slinky originaux et la tablette ne sont pas testés.**

## Installation et utilisation de Mark

Installer `Pupitre-Cinematic-3.25.5-test.apk` par-dessus Pupitre Cinematic, sans désinstaller ni effacer les données. Même paquet et certificat. Aucun échantillon embarqué ou ancien instrument supprimé.

1. **Banques de sons → Instruments externes → Violin Experiments → Choisir le ZIP / DSLibrary**. Sélectionner ton archive d’origine, qui contient le DSPRESET, les WAV et le dossier `IRs`.
2. Choisir une articulation portant **« Naturel ↔ Expérimental »**, par exemple **Aggressive Bows**. Le menu propose huit articulations progressives et conserve les seize anciens choix statiques à durée finie.
3. Appuyer sur **Installer cette articulation progressive**, puis choisir le nouvel instrument sur la piste. Les anciennes variantes statiques restent utilisables dans les projets existants ; elles ne sont pas remplacées automatiquement.
4. Dans **Réglages de la piste → Violin Experiments**, régler **Experimental**, **Pièce · convolution**, **Réverbération Mark**, **Filtre Mark (Hz)**. Ces valeurs sont sauvegardées avec la piste. La roue du clavier affiche **Experimental** pour ces programmes.

La roue/CC1 mélange les couches déjà enregistrées : **naturel = 1 − x**, **expérimental = x**, avec les volumes propres des groupes conservés (notamment −4 dB pour l’expérimental Aggressive Bows). Les deux couches restent actives pour qu’un déplacement de roue puisse agir sur une note tenue. CC11 utilise l’expression du bus. L’automation CC1 est prise en compte en lecture et à l’export ; les réglages statiques survivent à la sauvegarde et à la réouverture du projet.

Aucun WAV Mark n’a été ajouté aux sons embarqués de l’APK : le nouvel import lit les fichiers de ton archive. Une articulation progressive requiert ses deux couches et l’IR ; si un fichier manque, l’import est refusé sans publier de banque partielle. L’ensemble des 476 échantillons n’est pas chargé simultanément en RAM.

## Boucles et effets : portée exacte

Le DSPRESET original fourni est reconnu par son empreinte normalisée. La nouvelle interprétation s’applique uniquement à cette révision ; une variante inconnue n’est pas simplifiée silencieusement. Aucune instruction XML ni aucun script de banque n’est exécuté.

- **Cartographie** : huit paires d’articulations, 476 régions, notes et vélocités, volumes, prises alternées, décalages et points de boucle conservés. Les séquences naturel/expérimental sont séparées pour éviter qu’une couche supprime l’autre au choix d’une prise.
- **Boucles** : copie de lecture avec fondu de fin vers le début, puis saut au-delà de la portion déjà fondue. Le PCM source reste inchangé. Les courbes linéaire et puissance constante sont prises en charge. Cache de copies borné à **64 Mio**, en plus des budgets de la 3.25.4.
- **Limite explicite** : quand le fondu demandé dépasse la demi-boucle, il est borné à la demi-boucle. Pour les deux WAV Aggressive Bows G3 : **515 212 trames demandées, 315 674 utilisées** à 48 kHz. Le chevauchement et la période répétée diffèrent donc du lecteur Decent original. Cette différence est annoncée avant installation ; aucune équivalence intégrale de boucle n’est revendiquée.
- **Filtre** : passe-bas, fréquence source 22 kHz et Q 0,7, avec fréquence réglable. Implémentation Web Audio, sans comparaison de phase avec le filtre Decent.
- **Convolution** : utilisation de **`IRs/A Bit Roomy 2.wav`**, l’IR réelle fournie de six secondes. Niveau initial 25 %, issu du contrôle du preset. Le fichier original reste intact ; une copie de calcul de l’IR est rééchantillonnée si le contexte utilise une autre fréquence.
- **Réverbération** : adaptation déterministe Pupitre, niveau initial 7 %, avec queue de deux secondes. Elle ne reproduit pas à l’identique l’algorithme interne de Decent Sampler. Le document et l’écran de réglage l’indiquent.
- **Enveloppe initiale** : attaque 0 s, decay 0,5 s, sustain borné à 1, release 0,5 s, d’après les contrôles du preset reconnu. Les courbes restent celles du lecteur Pupitre.

Les effets sont partagés par bus de piste, au lieu d’être dupliqués pour chaque note ou chaque couche. Leurs queues sont incluses dans la durée d’export par défaut. Le premier appui à froid attend la véritable IR ; une touche relâchée pendant ce chargement ne réapparaît pas ensuite comme une note fantôme. Les changements de piste et rendus libèrent les graphes devenus inutiles.

## Slinky : contrôle du SFZ reçu

Le fichier utilisateur **`Slinky Violin.sfz`** a été reçu, lu sans modification et ajouté aux fixtures de régression : **17 196 octets**, SHA-256 `287cf8113a6d826eea24c2aafeda7c67419b8b6b354a83df10a399cbdbe7deba`.

Il contient **84 régions / 84 chemins WAV**, deux micros **Piezo / Room**, deux couches de vélocité (1–64 et 65–127), une couverture **MIDI 48–93**, une attaque de 40 ms et un relâchement de 2 s. Aucun opcode inconnu ou région abandonnée n’est détecté. Les 276 combinaisons de contrôle note/vélocité sélectionnent chacune les deux micros attendus. Les valeurs de région suivent l’héritage SFZ : une valeur locale remplace celle du groupe.

Les fins sont notamment écrites `end=432000`, alors que la boucle correspondante s’arrête à `loop_end=431999`. Le lecteur SFZ traite la fin comme une borne inclusive. **Si le WAV a 432 000 trames**, l’ancien lecteur demandait donc une fin exclusive de 432 001 trames et rejetait la zone. Les longueurs des WAV originaux ne sont pas disponibles ici ; cette correspondance est une hypothèse explicite du test, pas une mesure de ces fichiers.

Le test a généré **84 WAV stéréo PCM24 / 48 kHz**, chacun avec un nombre de trames égal à la valeur `end` de sa région. Volume logique : **200 591 040 octets**. Ce sont des sons synthétiques de contrôle ; aucune donnée sonore Slinky n’est recréée ni présentée comme l’originale.

Résultats avec le **SFZ exact** :

- Le lecteur antérieur reproduit **« Découpe d’échantillon invalide »**, sans publier de banque partielle.
- La 3.25.5 borne explicitement la fin à la longueur réelle du fichier et signale chaque ajustement. **84 régions conservées, aucun allègement**.
- Les 84 fichiers stockés ont les mêmes empreintes SHA-256 que les WAV générés fournis au lecteur. Les points de boucle, attaques, relâchements, plages et vélocités sont conservés.
- L’import général et le parcours **Instruments externes → Slinky Violin** aboutissent. Le second reconnaît le contenu déjà installé et évite une banque en double.
- Les deux micros sont sélectionnés aux vélocités 64 et 65. Une tenue de 14 s reste audible entre 12 et 13 s, au-delà des 8,5 s des sources de contrôle de la couche douce G3.
- La banque se rouvre avec ses 84 régions et la note la plus haute conserve ses deux micros.

**Aucune modification du moteur n’a été nécessaire après réception de ce SFZ : le correctif est déjà dans l’APK 3.25.5 livrée.** Son empreinte reste identique ; les 3 038 assets courants ont été comparés à ceux de cette APK. Seuls les tests, fixtures, sources compactes et documents de livraison ont été complétés.

Utilisation : avec la **3.25.5**, réimporter le **ZIP Slinky original complet**, contenant le SFZ et `Samples/`. Le SFZ seul ne contient pas les sons. Aucun besoin de renvoyer le gros ZIP ici pour essayer cette correction.

**Limite restante : import/écoute avec les WAV Slinky originaux sur tablette.** Si cela échoue encore, transmettre le nouveau message détaillé : il indique maintenant le chemin, le début, la fin et le nombre réel de trames. Cela permettra de demander seulement le WAV précisément en cause au lieu de toute l’archive. Les quatre autres presets du ZIP Slinky n’ont pas été fournis ni testés ici.

## Tests et mesures réellement effectués

**65 scénarios navigateur réussis**, **102/102 tests unitaires**, **133 modules** vérifiés. Test de ressources hérité relancé : 20 cycles / 320 notes, zéro bus/voix/référence de polyphonie restant à la fin, aucune erreur de page.

| Vérification | Résultat | Données utilisées |
|---|---|---|
| Huit articulations progressives | 476 régions, 58 régions avec fondu, RR et offsets conservés | DSPRESET original complet |
| Import Mark réel | Deux zones G3 + IR, octets stockés identiques ; un programme incomplet est refusé sans installation partielle | Trois WAV originaux fournis, 9 584 642 octets |
| Tenue longue | Son encore présent entre 18 et 19 s, au-delà des enregistrements de 13,64 s | WAV naturel et expérimental G3 |
| Mélange à 50 % | Écart maximal au mélange linéaire théorique **3,92 × 10⁻⁸** | Rendus hors ligne de 21 s, 48 kHz |
| Passage CC1 sur 10 s | Écart maximal au passage théorique **7,44 × 10⁻⁸** | Même paire G3, note tenue |
| Convolution | Différence de rendu mesurée et énergie de queue présente après 3 s ; durée d’export par défaut 11,6 s pour le test d’une note d’1 s | IR originale de 6 s |
| Commandes en direct | Une chaîne partagée, deux gains de couche ; zéro chaîne/gain résiduel après suppression du bus | Clavier Web Audio |
| Appui à froid puis relâchement | Pas de note fantôme ; nouvel appui jouable après préparation | Même banque G3 |
| Interface réelle | Les quatre curseurs modifient le projet ; sérialisation/réouverture contrôlées | Écran Réglages de la piste |
| Anciennes variantes Mark | 16 installations, 476 régions, interface et rendu statique préservés | DSPRESET original, WAV générés pour ces anciens contrôles |
| Decent / instruments externes | 10 + 23 scénarios réussis | Fixtures documentées des suites |
| Cache de la 3.25.4 | 5 scénarios de cache et 4 de rechargement/rendu réussis ; contrôle PCM de violoncelle inchangé | PCM générés et trois sons réels de violoncelles |
| Découpe SFZ générique | Deux voies d’import et erreurs précises validées | WAV/SFZ générés |
| SFZ Slinky reçu | Six scénarios supplémentaires : 84 zones, deux micros, deux nuances, import général/dédié, tenue et réouverture | SFZ utilisateur exact + WAV générés, sans sons originaux |

L’erreur de mélange est une comparaison numérique de rendus logiciels, pas une mesure acoustique sur tablette. La banque complète Mark n’est pas disponible ici : seule sa cartographie complète est analysée ; l’essai avec les vrais sons porte sur la paire G3 et l’IR. Aucune écoute exhaustive de 476 échantillons, mesure de CPU/RAM/batterie Android, latence tactile ni mesure de décrochages matériels n’est revendiquée. La réverbération et le comportement de boucle adaptés ne sont pas comparés à une capture du lecteur Decent.

Synthèse courante : `reports/mark-slinky-3.25.5-summary.json`. Détails : `mark-progressive-3.25.5.json`, `sfz-bounds-3.25.5.json`, `slinky-user-3.25.5.json`, `mark-preservation-3.25.5.json`, `delivery-3.25.5-verification.json`, journaux `*-3.25.5.log`. Les rapports et notices 3.25.4 et antérieurs restent historiques.

## Préservation, compilation et traçabilité

Les **2 863 fichiers audio/métadonnées embarqués**, les identifiants d’instruments, les presets existants et les quatre éléments protégés sont préservés : **libellé HD, secours historiques, Synthèse légère, banques de legato expérimentales**. Les caches de chargement 3.25.4 restent actifs. Aucun projet ni aucune banque existante n’est supprimé. Le nouvel objet de réglages de piste est validé lors de l’import d’un projet.

DEX et ressources natives identiques à la 3.25.4 ; les changements portent sur le lecteur JavaScript et l’interface. Compilation Java complète exécutée avec JDK 17 et SDK/build-tools Android 36. Signature, paquet/version, CRC ZIP, alignement et correspondance des **3 038 assets** avec les sources vérifiés ; six sources Java vérifiées. La voie Gradle/Kotlin n’a pas été relancée.

- APK : `Pupitre-Cinematic-3.25.5-test.apk`, **307 898 863 octets**.
- SHA-256 : `af92009a76908bfd95f98d3974b278c3009d4e9af9b7e9b16104738e89e6d55e`.
- Certificat SHA-256 : `74c6e91a80cf86097a1ceee8f7c81fd9a740cff792d9e9e713881cb804a88a54`.

Sources compactes et instructions dans `README-3.25.5.md`. Les médias embarqués se restaurent depuis cette APK exacte, sans conversion. Les trois fichiers Mark fournis sont inclus comme fixtures personnelles de test avec leurs empreintes ; leurs droits restent ceux de la banque originale, sans autorisation de redistribution publique déduite de cet import.

## Références de format consultées

- [Documentation officielle Decent Sampler — groupes et boucles](https://decentsampler-developers-guide.readthedocs.io/en/latest/the-groups-element.html) : points et longueur de fondu exprimés en trames.
- [Documentation officielle Decent Sampler — effets](https://decentsampler-developers-guide.readthedocs.io/en/latest/the-effects-element.html) : filtre, convolution et réverbération ; les adaptations Pupitre sont distinguées ci-dessus.
- [SFZ Format — end](https://sfzformat.com/opcodes/end/) : borne inclusive et cas `end=-1` inactif. La tolérance de dépassement de fichier est le choix explicite de compatibilité Pupitre.
- [Slinky Violin — page de l’éditeur](https://www.decentsamples.com/product/slinky-violin-free/) : banque et modes proposés ; cette consultation ne constitue pas un essai de ses fichiers.
