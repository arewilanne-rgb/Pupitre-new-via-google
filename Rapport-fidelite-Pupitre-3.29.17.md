# Pupitre 3.29.17 — restitution fidèle et audit

Version de correction construite à partir de la **3.29.16 réelle**, code Android **157**. Recherche des versions et des banques effectuée le 14 novembre 2026. Aucune version plus récente que 3.29.16 n’a été retrouvée avant ce travail. Les modules JavaScript de cette base ont été comparés à son APK : aucun écart. Les changements de l’autre assistant déjà intégrés dans cette base sont conservés.

**Ce travail ne certifie pas le rendu de toutes les banques sur tablette.** Il apporte des corrections démontrées du moteur, contrôle les médias intégrés disponibles et vérifie les presets originaux disponibles. Les WAV importés Bowed/Epharus/Strands/Slinky/Spellsinger, leurs références Decent et la tablette ne sont pas accessibles ici. Aucune écoute subjective ou validation matérielle n’est revendiquée.

## Installer et conserver ses projets

Installer `Pupitre-Cinematic-3.29.17-natif-test-arm64.apk` par-dessus la version Cinematic actuelle, **sans désinstaller**. Même paquet et même certificat que 3.29.16 ; code de version augmenté. La signature v2/v3 et l’alignement sont vérifiés. L’installation sur l’appareil reste à vérifier.

Laisser **Réglages → Écoute fidèle des instruments → Activée**. Aucun projet, preset personnel, import, réglage MIDI ou fichier audio utilisateur n’est réécrit. Le choix d’écoute fidèle modifie le rendu global de manière réversible ; le désactiver restaure les chemins créatifs conservés. L’ancienne égalisation destructrice au décodage est supprimée définitivement : des métadonnées historiques `tg/tf/tl` ne peuvent pas la réactiver. Si un ancien mix compensait cette coloration, corriger son EQ explicitement après comparaison.

Les effets d’auteur, les effets de piste/master choisis, les ambiances choisies et les articulations explicites restent actifs. La protection finale n’est pas renforcée pour cacher les défauts. Les cinq fichiers artistiques protégés restent identiques à la base.

## Corrections et preuves

| Problème | Cause confirmée | Correction | Fidélité / résultat vérifié |
|---|---|---|---|
| Timbre modifié même en écoute fidèle | `bakeTone` réécrivait le PCM après décodage : shelf jusqu’à ±4,5 dB, gain compensatoire, EQ −2 dB à 1,6 kHz sur certains pupitres. Aucune provenance auteur de ces corrections. | Suppression de cette fonction, de ses coefficients, de ses boucles de calcul et de son appel. Diagnostic historique conservé à zéro. | 66 jeux concernés selon le manifeste. Sur un véritable alto VSCO, écart PCM maximal 0.044432 avant, **0 après**, sur 12 000 trames comparées avant la zone de boucle. Buffer réutilisé à chaud. Pas une preuve de supériorité subjective. |
| Vibrato, désaccordage et variations de gain ajoutés automatiquement | LFO et variations déterministes des lecteurs Performance et ancien, indépendants des prises. | Contournés en écoute fidèle. Vibrato demandé explicitement et commandes MIDI conservés. | Source Performance de contrôle : un oscillateur automatique par voix devient zéro ; articulation vibrato explicite crée encore son oscillateur. |
| Résonances de piano, filtre de cordes et renforcement des impacts imposés | Résonateurs et passe-haut créés dans le lecteur Performance, multiplicateur de gain pour les frappes. | Contournés en écoute fidèle ; lecture originale sans ces ajouts. | Fixture piano : trois filtres de résonance deviennent zéro ; fixture cordes : un passe-haut devient zéro. Aucun enregistrement de release supprimé. |
| Chorus automatique des pupitres | Deux copies mono retardées, quatre oscillateurs et mélange additionnel créés sur la piste. | Contourné en écoute fidèle, sans toucher aux chorus explicitement placés dans un rack. | Quatre oscillateurs avant, zéro après ; rack chorus utilisateur toujours présent ; désactivation de fidélité rétablit le chemin conservé. |
| Salle et EQ de distance appliqués sans choix de piste | Placement automatique par famille. | En écoute fidèle, seuls les placements provenant d’une ambiance explicite restent actifs. | Absence de zones automatiques et présence de zones avec profondeur explicitement choisie vérifiées. |
| Compensation globale des aigus, même pour des sources ne nécessitant pas la même correction | Shelf master jusqu’à +6,25 dB, commun au mélange. Ce correcteur d’interpolation peut être pertinent dans un cas donné, pas comme correction universelle des banques. | Contourné en écoute fidèle ; réglage conservé pour le chemin créatif. | Rendu complet d’une note réelle avec/sans le réglage : différence en 3.29.16, différence exactement nulle en écoute fidèle 3.29.17. |
| Grave artificiellement renforcé, filtre de vélocité et attaque ralentie dans le lecteur historique | Gain ×1,45 dans le grave des cordes, filtre ajouté suivant la vélocité, jusqu’à 120 ms de rampe supplémentaire. | Contournés en écoute fidèle ; variantes de timbre et gestes explicites conservés. | Code ciblé et matrice de rendus réels vérifiés. Ne signifie pas que toutes les attaques enregistrées sont rapides. |
| Réduction silencieuse de couches / remplacement de salles sous charge | Lecture légère automatique. | Aucune activation automatique en écoute fidèle ; le mode léger explicite reste disponible. Racks personnels et IR d’auteur ne sont plus remplacés en écoute fidèle. | Contrôles de mode, racks et IR réussis. Compromis : une session trop lourde exige Préparer/Figer ou un choix explicite ; l’absence de coupure sur tablette n’est pas démontrée. |

Les ajustements d’accordage déjà documentés, les gains de mélange, les mappings, les boucles préparées et les enveloppes de sécurité restent présents. Le mode fidèle ne prétend pas transformer le lecteur historique en moteur de référence de chaque auteur. Les articulations non enregistrées restent des approximations identifiées.

## Tableau des banques demandées

| Banque | Matériel disponible / intention | Problème et cause | Correction / conservation | Validation et limite |
|---|---|---|---|---|
| Bowed Effigy, Ensemble, Ensemble Transposed, Quartet, Swarm, Lunacy, Phase Plant, Pigments, Digitalis | Neuf XML originaux ; micros proches M/S et room, couches, rebows, modes auteur et douze IR. | Anciennes omissions de modes/IR et fins raccourcies déjà corrigées ; ces corrections sont réauditées. Legato de conception scriptée, pas une collection d’intervalles acoustiques inventée. | Modes, offsets, enveloppes, CC1, IR et Air préservés. Fins liées reste sans salle supplémentaire imposée. | Huit contrôles fidélité, cinq fins de notes et quatre clavier/presets passent. Audio de contrôle uniquement. Drift/Wow/Flutter actifs non reproduits ; égalité DSP Decent non certifiée. |
| Epharus | XML 001 : 42 zones, deux couches, CC1, filtre/enveloppe CC2, six IR traduites. L’auteur revendique des textures électroniques traitées. | Les attaques lentes et la coloration de la prise ne sont pas des erreurs en soi. Les corrections de couche silencieuse pilotable, CC2 et séquences aléatoires doivent rester actives. | Toutes conservées, aucune tentative de rendre Epharus artificiellement acoustique. | Sept contrôles auteur passent. Un preset disponible sur dix ; WAV/IR absents. |
| Strands | XML Ensemble : huit zones, attaque ~4,9 s, release 1,5 s, filtres dont un pôle, six IR. | Les réglages lents sont voulus ; remplacement du filtre ou omission des IR serait une erreur du lecteur. | Traductions précédentes conservées, pas de filtre/attaque arbitrairement accéléré. | Six contrôles auteur passent. Autres presets et WAV absents ; pas d’équivalence complète au DSP Decent. |
| Slinky Violin | SFZ fourni : 84 zones, deux micros, deux couches, tessiture 48–93. | Son métallique/résonant intentionnel ; impossible de déduire les cinq variantes du seul SFZ de base. | Accordages, gains, boucles, attaque 0,04 s et release 2 s préservés. | Six contrôles, dont 276 sélections, passent avec WAV de contrôle. Les fichiers originaux restent nécessaires pour l’écoute. |
| Spellsinger | XML : six groupes, 46 zones ; voix distantes d’église, drones, boucles et phrases. | La réverbération enregistrée et les inflexions font partie du son. | Preset source et traitements d’auteur conservés ; scènes Pupitre restent des choix explicites. | Contrôle import/scènes, conservation de l’effet personnel et retour Origine réussis. Audio original absent. |
| Violons/altos historiques VSCO et MusyngKite | Échantillons réels intégrés ; parfois mono/avec perte, peu de couches et pas de vraies transitions. | EQ gravée dans les buffers et embellissements automatiques du lecteur ; limites de prises distinctes. | EQ supprimée, colorations automatiques contournées. | Contrôle PCM réel, décodage représentatif et rendus de notes. Les prises limitées restent signalées. |
| Cordes, piano, flûte, cor et voix Présence | Zones et échantillons sans perte intégrés. | Vibrato, résonances, filtre et variations automatiques pouvaient s’ajouter aux prises. | Mode fidèle réduit les ajouts ; couches enregistrées et round robins authentiques conservés. | Matrice de rendus réels ; parité C++/Chromium sur fixture du chemin modifié. Pas d’écoute de référence de l’auteur. |
| Autres jeux intégrés et imports génériques | 225 jeux intégrés, 157 entrées catalogue ; imports tablette non accessibles. | Aucun défaut spécifique n’est inventé pour justifier une modification. | Corrections communes du lecteur ; pas de transformation uniforme des fichiers sources. | Un son réel décodé par jeu ; inventaire séparé détaillé. Ce contrôle ne couvre pas toutes les notes/articulations. |

## Mesures avant / après

Ordinateur Linux et Chromium headless 131, à 48 kHz. Pour chacun des neuf instruments : 16 événements couvrant trois registres × trois vélocités, une tenue de quatre secondes, trois notes liées/portamento et un accord. Trois rendus de 12 secondes par version ; tableau = médiane des **deux rendus après le premier**. Les deux versions disposent de leur propre cache de lecteur dans le même navigateur. Cache disque/OS et charge de l’hôte influencent les temps. Aucun gain constant d’écoute n’est appliqué à ces mesures brutes ; aucune conclusion de qualité fondée sur le volume.

| Instrument | 3.29.16, ms | 3.29.17, ms | Pic avant / après |
|---|---:|---:|---|
| vln1 | 111.9 | 146.3 | 0.1406 / 0.1403 |
| vc | 199.9 | 182.8 | 0.1673 / 0.1623 |
| fl | 181.4 | 159.6 | 0.2285 / 0.2332 |
| cor | 161.4 | 208.6 | 0.0942 / 0.0950 |
| piano | 247.4 | 144.3 | 0.1685 / 0.1655 |
| choeur | 126.4 | 119.7 | 0.1902 / 0.2105 |
| pr_violin_solo | 233.4 | 159.7 | 0.0827 / 0.0908 |
| pr_cello_solo | 195.6 | 150.4 | 0.0678 / 0.0681 |
| pr_choir_ah | 348.2 | 400.8 | 0.1478 / 0.1524 |

Ces temps sont des durées de rendu hors ligne, **pas une mesure de charge temps réel ou de latence tablette**. Certains instruments présentent une hausse dans cette courte série ; elle ne démontre ni une régression durable ni son absence. Le total des médianes vaut 1805.6 ms avant et 1672.3 ms après. Les résultats détaillés incluent tous les premiers rendus, crêtes, RMS, différences entre trames et tailles des caches. Un maximum de différence entre trames n’est pas à lui seul un détecteur de clic.

La suppression des EQ calculées sur le PCM et des nœuds automatiques réduit un travail identifié. Aucun décodage supplémentaire ni traitement audio coûteux n’a été ajouté. Fréquences, canaux, échantillons, couches et articulations intégrés ne sont pas réduits. Le cache PCM reste borné par ses limites existantes ; les tailles mesurées sont celles des buffers suivis, **pas la RAM totale du processus**. Le premier rendu n’équivaut pas forcément à un premier chargement après redémarrage de tablette.

## Tests effectués et couverture restante

- 164 tests unitaires réussis ; 52 contrôles navigateur de régression dans dix suites, plus six nouveaux contrôles et un test natif de parité.
- 225 jeux : un échantillon réel représentatif par jeu, décodage non silencieux et fini. **Pas 2 860 écoutes individuelles.**
- 54 rendus réels, soit neuf scénarios par version × trois répétitions ; toutes les sorties sont finies et non silencieuses. Les crêtes données sont des crêtes d’échantillons, pas des mesures de true peak.
- Moteur C++ compilé sur ordinateur : raccord du lecteur modifié comparé à Chromium, écart RMS relatif **−140,2 dB**, crête d’écart 3,35e−8, sur une fixture synthétique. Ce test ne prouve pas l’équivalence à Decent.
- XML/SFZ auteur : mappings, IR, couches pilotées, contrôles pendant la tenue, fins naturelles, arrêt manuel, réimportation/réouverture et refus atomique d’un import incomplet vérifiés selon les suites citées.
- Clavier Bowed : préchauffage borné et zéro copie synchrone du PCM au déclenchement pour le buffer préchauffé testé. Le tout premier chargement à froid d’une banque complète peut encore attendre sa préparation.
- Interface : démarrage, bascule d’écoute fidèle, persistance après rechargement ; effets personnels et retour Origine préservés.

**Non vérifié :** jeu physique avec sustain et molette sur tous les instruments, toutes les combinaisons de pistes, session prolongée sur 8 Go, sous-alimentations matérielles, latence effective, toutes les articulations, export d’un grand projet utilisateur, lecture sur haut-parleurs/prise filaire/Bluetooth de la Tab S8 Ultra. Aucun appareil ni casque de l’utilisateur n’est connecté ici. Les trois sorties ne sont pas déclarées validées. Bluetooth conserve son délai propre.

## Rendus préparés, gel et anciens projets

La révision de restitution passe de 32916 à **32917** dans la signature des écoutes préparées. Une ancienne porteuse ne doit plus masquer les changements ; les pistes sources restent conservées. Le cache d’accompagnement mémoire disparaît au redémarrage et utilise le nouveau contexte de signature. **Les pistes déjà gelées manuellement sont des enregistrements** : elles ne sont pas remplacées ; dégeler puis recalculer pour bénéficier du nouveau lecteur. L’application ne réimporte pas silencieusement les banques installées.

Les anciens imports Bowed/Strands/Epharus peuvent nécessiter un nouvel import complet pour obtenir les métadonnées et les choix d’IR manquant dans leur ancien format. Conserver les anciens imports tant que des projets les référencent. Cette livraison n’invente pas des métadonnées absentes du stockage utilisateur.

## Ce qui reste insuffisant

`Instruments-a-revoir-Pupitre-3.29.17.md` détaille les **34 entrées** déjà signalées : sources historiques limitées, petites tessitures, transitions incomplètes ou prises trop courtes. Elles restent accessibles. Il distingue ces limites des banques dont le rendu n’a simplement pas pu être évalué faute de médias originaux.

Pour terminer la validation : sur la Tab S8 Ultra 8 Go, comparer les mêmes notes et le même projet à gain d’écoute constant, d’abord sans effets personnels puis avec eux, sur chaque sortie disponible. Vérifier première note après redémarrage, sustain, CC1, dernière note, arrêt/reprise, morceau multipiste, réouverture et au moins 30 minutes de jeu. Relever Diagnostic avant/après et fournir les médias ou quelques rendus Decent identifiés pour les banques importées. Aucun réglage de buffer ne peut supprimer la latence intrinsèque Bluetooth.

## Sources et reproductibilité

Les sources exactes, fixtures, rapports bruts, empreintes et outils de vérification sont dans l’archive 3.29.17. Les 2 860 fichiers audio intégrés restent octet pour octet identiques à la 3.29.16 et sont récupérables depuis **cette APK 3.29.17 précise** avec `tools/performance/restore-audio.py`. DEX, ressources et trois bibliothèques arm64 restent identiques. Les modules natifs n’ont pas été modifiés.

Références auteur consultées, sans prétendre avoir écouté leurs démonstrations : [Bowed Effigy](https://www.pianobook.co.uk/packs/bowed-effigy-primal-strings/), [Epharus](https://venustheory.gumroad.com/l/epharus), [Strands](https://venustheory.gumroad.com/l/strands), [Slinky](https://www.decentsamples.com/product/slinky-violin-free/), [Spellsinger](https://www.pianobook.co.uk/packs/the-spellsinger/). L’inventaire des paramètres réellement disponibles et leurs empreintes reste distinct des descriptions commerciales.
