# Pupitre 3.29.18 — lecteur de banques, expression et registres

Base réelle : **3.29.17**, vérifiée comme dernière version disponible avant les modifications. Nouvelle APK Cinematic arm64, **code Android 158**, même paquet et certificat. Installation prévue par-dessus sans désinstaller ; aucune installation physique effectuée ici.

Les huit axes demandés sont traités dans le périmètre décrit ci-dessous. **Ce n’est pas une reproduction universelle de Decent, Kontakt ou SFZ.** Les fichiers sonores importés de la tablette et les rendus de leurs lecteurs d’origine ne sont pas accessibles. Aucune écoute comparative, validation Bluetooth, validation haut-parleurs/casque ni performance matérielle n’est inventée.

## Résultat sur les huit axes

| Axe | Implémentation de cette version | Vérification | Limite restante |
|---|---|---|---|
| Compléter la fidélité au lecteur d’origine | Correction du Q des passe-bas statiques : une valeur déjà en dB ne subit plus une seconde conversion. Les valeurs de courbes ADSR explicites sont conservées dans les nouveaux imports et les courbes non linéaires non reproduites sont signalées. Gains, mappings, micros, IR et effets d’auteur restent conservés. | Fixture : Q demandé 0 dB, ancien chemin 1 dB, nouveau 0 dB. Tests des XML Bowed/Epharus/Strands, SFZ Slinky et Spellsinger réussis. | Courbes non linéaires et DSP des effets non certifiés identiques à Decent ; toutes les fonctions d’un lecteur tiers ne sont pas reproduites. |
| Commandes pendant une note tenue | Attaque, déclin, maintien et release d’amplitude se recalculent à l’âge courant ; l’enveloppe de filtre principale A/D/S/R et sa quantité peuvent évoluer. Le routage MIDI utilise les contrôles déclarés par la banque, y compris CC autres que CC1, au lieu d’ajouter une modulation générique. Volume, vibrato et effets déjà compatibles restent actifs. | Sources et origine temporelle identiques avant/après geste ; continuité d’amplitude au moment du changement ; release à 0,6 s réellement utilisée. Test de l’application avec message CC20 simulé et valeur persistée. | Les filtres supplémentaires de vélocité restent évalués au départ ; enregistrement/relecture d’automations arbitraires CC2/CC20 non ajoutés. CC1 et sa courbe existante sont conservés. |
| Raccords selon les sources | Dans le lecteur Performance, lecture bornée du PCM déjà prêt pour estimer la corrélation ; les deux enveloppes utilisent un même fondu adapté. Aucune rotation de phase ni normalisation du niveau de chaque prise. Fondu court adapté aux notes brèves. Les transitions enregistrées et les étouffements auteur ont leurs chemins distincts. | Fixture corrélée : crête relative ≈1,00000013. Lois de gain/puissance et absence d’amplification des sources opposées vérifiées. Parité C++/Chromium : -145.7 dB RMS relatif. | Estimation bornée, pas une analyse parfaite du timbre. Les raccords du lecteur historique ne sont pas tous réécrits ; un intervalle enregistré absent reste absent. |
| Boucles longues | Recherche de points plus cohérents dans une petite zone stable, effectuée pendant la préparation ; un seul choix pour les deux canaux. Les boucles et lois de fondu déclarées par l’auteur restent prioritaires. Les notes tenues en boucle sustain n’ouvrent plus une continuation artificiellement programmée à 120 s : elles sortent à leur relâchement réel. | Note stéréo de 35 s dans un rendu de 40 s, valeurs finies, niveaux stables, zéro reconstruction synchrone de boucle pendant ce déclenchement préparé. PCM source inchangé. | Test de moteur synthétique ; les cycles d’archet ou respirations de véritables banques importées restent à écouter. Les boucles générées demeurent une approximation identifiée. |
| Couches de vélocité et fondus | Traduction SFZ de xfin/xfout de vélocité, de registre et de CC, avec lois gain/power. Les couches ou micros pilotés initialement à zéro ne sont plus retirés. Le lecteur Performance conserve aussi les couches au-delà de quatre lorsqu’une courbe ou le jeu en direct peut les solliciter, jusqu’à 32. | Balayage des 65 vélocités de la plage testée, deux lois vérifiées ; deux sources à CC1=0 restent présentes puis passent à 0,5/0,5 sans redémarrage. Six couches conservées dans la fixture de sélection. | Au-delà du budget de couches ou d’instructions : erreur explicite. Une grosse banque SFZ utilisant ces comportements est refusée si son budget d’import imposerait d’en retirer des couches ; elle n’est pas allégée silencieusement. |
| Registres insuffisamment couverts et alternatives | Source · qualité analyse les notes, quatre vélocités, les durées disponibles et la distance de transposition. Les notes utilisées dans le projet élargissent la plage examinée ; les sources conservées des pistes gelées sont prises en compte. Alternatives comparables à écouter, sans commande de remplacement automatique. | 157 entrées intégrées analysées ; manifeste et projet inchangés. Le rapport séparé détaille les bandes et suggestions. Prises à hauteur fixe et endpoints de samples pris en compte. | Analyse structurelle, pas un jugement d’écoute. Trois demi-tons et une seconde sont des seuils de revue. L’articulation de départ ne représente pas toutes les articulations possibles. |
| Description interne commune | Description versionnée de la banque et de ses zones : source, mode de lecture, références de zones, enveloppe, boucle, transition et comportement. Les importeurs écrivent un en-tête ; les anciens imports sont adaptés en mémoire. Les lecteurs mapped et Performance et l’analyse de couverture la consomment. | Validation à l’installation/réouverture, réutilisation des mêmes références, zéro copie de PCM par la description. | Les DSP spécialisés et certains chemins historiques restent distincts. Cette version n’annonce pas une réécriture complète de tous les lecteurs. |
| Compatibilité scriptée limitée et contrôlée | Programme de données borné pour les comportements déclaratifs reconnus : gain linéaire/dB, condition de CC au départ de note, fondus de vélocité, de touche et de CC. Les fonctions existantes de keyswitch, RR et tags restent présentes. | Maximum 32 instructions par zone, gain cumulé maximal autorisé 256 ; instructions inconnues, code arbitraire, versions inconnues et tables invalides refusés. Programme conservé après réouverture. | **Aucun interpréteur JavaScript, Lua ou Kontakt/KSP.** Les comportements sont traduits depuis les paramètres compatibles, pas depuis n’importe quel script source. Les presets nécessitant un script tiers non reconnu restent refusés et signalés. |

## Une correction supplémentaire démontrée : les derniers 8 ms

L’ancien emploi d’un maintien programmé dans le futur pouvait supprimer d’un coup une petite portion de queue après une décroissance. Le nouveau lecteur fixe explicitement la valeur attendue au début du fondu final. Sur la fixture constante, le plus grand saut de cette fenêtre passe de **0.001397244 à 0.000003640**, soit environ **384 fois moins**. Avant cette fenêtre, la différence mesurée est nulle. Ce chiffre concerne cette fixture, pas une amélioration universelle de qualité ni un bruit de fond mesuré sur les banques.

Dans la séquence de violon de régression, trois transitions enregistrées restent inchangées ; seules les fenêtres finales de 8 ms des trois tenues de repli reçoivent ce correctif. Les fichiers PCM et les cinq fichiers artistiques protégés ne changent pas. Les assertions historiques qui exigeaient l’ancien rendu ont été mises à jour uniquement pour ces fenêtres corrigées, pour la nouvelle recherche de boucle et pour le minimum de lecteur des nouveaux imports.

## Utilisation

1. Installer l’APK 3.29.18 par-dessus la version Cinematic actuelle, sans désinstaller.
2. Conserver Écoute fidèle activée. Les commandes reconnues et les effets d’auteur ne sont pas neutralisés par ce mode.
3. Pour une banque déjà importée en Decent, les commandes live profitent de leurs liaisons déjà stockées. Un nouvel import est nécessaire si l’ancien format avait perdu une information.
4. **Réimporter les SFZ complets** pour obtenir les fondus et couches de CC perdus par l’ancien importeur. Conserver l’ancien import tant que des projets le référencent ; aucun remplacement ni migration automatique n’est effectué.
5. Ouvrir Sons → Source · qualité pour consulter les registres et écouter les alternatives. Les écoutes utilisent une même vélocité, mais les niveaux propres aux banques peuvent différer.

Les valeurs de CC hors CC1 sont utilisables en direct et mémorisées dans les réglages de l’instrument. Cette livraison ne crée pas un nouvel éditeur d’automation multicontrôleur. Les pistes gelées sont des enregistrements : les dégeler puis recalculer pour entendre les changements du lecteur. La révision des écoutes préparées passe à **32918**, afin qu’une ancienne porteuse ne masque pas les corrections ; les pistes sources sont conservées.

## Tests réellement effectués

- **176 tests unitaires réussis.**
- **68 contrôles navigateur** dans 13 suites, couvrant import/réouverture, commandes live, IR, release, source PCM, réglages et interface.
- Deux graphes du moteur C++ hôte comparés à Chromium : raccord de source **-145.7 dB**, enveloppe modifiée pendant la note puis relâchée **-125.9 dB** RMS relatif. Ce sont des comparaisons entre moteurs Pupitre, pas avec Decent.
- **54 rendus avec de véritables échantillons intégrés** : neuf instruments × deux versions × trois rendus. Trois registres et trois vélocités, tenue, notes liées et accord ; sorties finies et non silencieuses.
- Contrôle de décodage représentatif des 225 jeux intégrés conservé dans la régression de fidélité. Ce n’est pas l’écoute de chaque fichier.
- Test de boucle préparée : stéréo 48 kHz, note de 35 s ; RMS des trois fenêtres de tenue : 0.02073981, 0.02074093, 0.02074101. Pas de reconstruction synchrone observée sur ce déclenchement.
- Messages MIDI injectés dans l’application pour vérifier leur chemin réel ; aucun clavier physique n’est déclaré testé.

Les tests synthétiques servent à isoler le moteur. Bowed, Epharus, Strands, Slinky et Spellsinger : véritables définitions de preset, mais WAV/IR de contrôle lorsque les originaux sont absents. Pas d’écoute subjective de ces banques importées.

## Performances avant/après sur ordinateur

Linux/Chromium, sortie hors ligne à 48 kHz. « Réchauffé » = médiane des deux rendus après le premier. Les versions disposent de leurs propres caches de lecteur, mais le cache disque et la charge de l’hôte ne constituent pas un démarrage physique à froid de tablette.

| Instrument | Premier rendu avant / après, ms | Rendu réchauffé avant / après, ms | Pic avant / après |
|---|---:|---:|---:|
| vln1 | 357.1 / 225.4 | 175.1 / 121.1 | 0.14031 / 0.14031 |
| vc | 884.8 / 425.4 | 146.6 / 176.1 | 0.16234 / 0.16234 |
| fl | 350.6 / 170.1 | 158.3 / 133.7 | 0.23319 / 0.23319 |
| cor | 692.4 / 418.0 | 175.2 / 136.1 | 0.09498 / 0.09498 |
| piano | 1874.3 / 381.6 | 127.7 / 111.5 | 0.16554 / 0.16554 |
| choeur | 141.6 / 176.6 | 125.5 / 110.9 | 0.21054 / 0.21054 |
| pr_violin_solo | 709.5 / 296.3 | 178.7 / 151.7 | 0.09083 / 0.09083 |
| pr_cello_solo | 880.4 / 283.2 | 193.6 / 146.2 | 0.06814 / 0.06814 |
| pr_choir_ah | 638.4 / 416.5 | 340.3 / 342.0 | 0.15239 / 0.15239 |

La série reste courte et certains temps augmentent ; **la non-régression matérielle n’est pas établie**. Ce ne sont ni des mesures de charge audio temps réel, ni des mesures de latence Bluetooth.

La préparation pure d’une boucle stéréo de huit secondes a été mesurée douze fois par version, en alternant l’ordre et en excluant les deux premiers tours : médiane **7.43 ms avant**, **8.66 ms après**. La recherche de raccord ajoute donc un coût mesurable de préparation sur cette fixture. Buffers de boucle : **2078880 / 2048160 octets**. Ce coût est hors callback audio. Le cache des boucles préparées reste borné par son budget existant de 96 Mio.

Le raccord Performance lit au plus 96 positions temporelles/canaux par comparaison du mélange préparé ; le travail dépend aussi du nombre de couches. Il ne décode pas, ne copie pas un fichier et ne recherche pas une phase en parcourant toute la prise au déclenchement. Les programmes de banque n’ajoutent aucune copie de PCM. Le tas JavaScript total, la RAM Android, la chauffe et les sous-alimentations sur la tablette restent à mesurer.

## Préservation et portée

APK : **2860 fichiers audio intégrés, manifeste des sons, DEX, ressources et bibliothèques arm64 identiques à 3.29.17**. Signature v2/v3 et alignement vérifiés. Les cinq fichiers protégés sont inchangés : performance.js, fx-presets.js, fx-studio-catalog.js, performance-catalog.js et daw/ambiances.js.

Les sources exactes, tests, résultats bruts et différence des modules depuis 3.29.17 accompagnent l’APK. Les médias sont exclus de l’archive compacte et récupérables sans conversion depuis **cette APK 3.29.18 exacte** par tools/performance/restore-audio.py ; son empreinte figure dans reports/release-verification.json. Le reçu permet de vérifier la correspondance.

## Ce qui reste à terminer avec les médias et la tablette

- Comparaisons de référence avec les WAV/IR et presets complets : Bowed et variantes, dix presets Epharus, autres presets Strands, variantes Slinky, Spellsinger, Mark et autres imports personnels.
- Reproduction certifiée des courbes non linéaires, des DSP propres aux lecteurs et des comportements de scripts non couverts. Les limitations sont conservées comme telles ; aucune approximation n’est présentée comme une équivalence exacte.
- Jeu physique avec sustain, molette, changements d’articulation et accords, plusieurs banques simultanées, arrêt/reprise, réouverture et 30–60 minutes sur Tab S8 Ultra **8 Go**.
- Haut-parleurs, périphérique filaire lorsqu’il est disponible et Bluetooth ; mesure des incidents et de la latence par chemin. Le délai propre au Bluetooth ne peut pas être supprimé par le lecteur.

Références techniques consultées : [liaisons Decent](https://decentsampler-developers-guide.readthedocs.io/en/latest/appendix-b-the-binding-element.html), [paramètres de groupe](https://decentsampler-developers-guide.readthedocs.io/en/latest/the-groups-element.html), [fondus SFZ](https://sfzformat.com/opcodes/xf_velcurve/), [modulations SFZ](https://sfzformat.com/tutorials/sfz1_modulations/), [Web Audio : Q des filtres](https://www.w3.org/TR/webaudio/).
