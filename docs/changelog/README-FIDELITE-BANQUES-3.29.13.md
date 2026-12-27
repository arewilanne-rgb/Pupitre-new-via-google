# Pupitre 3.29.13 — fidélité VT Strands et contrôle Slinky Violin

Base réelle : sources et APK 3.29.12 ; code Android 153, arm64, même paquet et certificat. Les correctifs Bowed et le plafonnement des lots natifs de la 3.29.12 sont conservés. Les fichiers sonores intégrés ne changent pas.

## Installation et banques déjà installées

Installer l'APK par-dessus la version actuelle, sans désinstaller. **Réimporter la banque complète VT Strands** avec ses WAV et ses six IR pour bénéficier des nouvelles métadonnées ; un ancien import ne contient pas les cinq IR supplémentaires ni la description du second filtre. Cette livraison ne réécrit pas les anciens imports et ne remplace pas les instruments dans les projets existants. Choisir ensuite l'instrument du nouvel import ; les anciens imports restent disponibles pour les projets existants. Slinky et Bowed n'ont pas besoin de réimportation pour ces changements.

## Résultat par banque

| Banque / source disponible | Écart établi | Correction ou conservation |
| --- | --- | --- |
| VT Strands — XML original `strands-ensemble.dspreset`, huit zones | Le menu des six IR n'était traduit que pour les banques à bus. Strands n'a pas ces bus ; son menu était ignoré. | Traduction des menus IR simples au niveau instrument, y compris la notation `position`. Les six IR sont importées, sélectionnables et persistées. Le fichier IR écrit dans l'effet définit l'état initial : Plate, mix 0,229999989. |
| VT Strands — filtre de vélocité | Le second `lowpass_1pl` était remplacé par un biquad lorsque la modulation était active et omis autrement. | Filtre supplémentaire réellement à un pôle, maintenu aussi sans modulation. La liaison de vélocité reste sur l'effet ciblé ; l'ordre des filtres de groupe est conservé. |
| VT Strands — résonance | Le Q linéaire 0,5 de l'auteur pouvait devenir 0 dB, soit Q=1, faute de conserver sa valeur linéaire hors des banques à bus. | Conservation de `filterLinearQ` et conversion en dB attendus par WebAudio. Le filtre principal conserve Q=0,5. |
| VT Strands — enveloppe / écho | L'attaque de 4,9 s, le relâchement de 1,5 s et l'écho en noires étaient déjà traduits. | Valeurs préservées. Index musical 13 = une noire ; écho initial nul. Pas de raccourcissement artificiel de l'attaque. |
| Slinky Violin — SFZ fourni, 84 zones | Aucun nouvel écart établi dans ce fichier. | Deux micros Piezo/Room, deux couches de vélocité, notes 48–93, gains, accordages, boucles, attaque 0,04 s et relâchement 2 s conservés. Aucun filtre, effet ou fondu ajouté à la banque. |
| Bowed Effigy | Banque dont le son a été validé par l'utilisateur. | Routage, contrôles, IR, boucles et presets conservés ; régressions de fidélité réussies. |

## Portée technique

Le lecteur Decent conserve les filtres supplémentaires dans `extraFilters`. Un filtre à un pôle utilise un IIR du premier ordre, calculé par transformation bilinéaire ; les filtres résonants restent des biquads. Un cutoff nul devient un gain nul, afin de ne pas créer un IIR à coefficients directs tous nuls. Les métadonnées supplémentaires sont vérifiées à l'installation et à la réouverture. Les imports qui les utilisent exigent Pupitre 3.29.13.

Ce rendu respecte la catégorie de filtre documentée et ses réglages. Il n'est pas certifié identique au DSP interne de Decent Sampler : pas de capture audio de référence Decent dans cet audit. Le filtre de vélocité est calculé à l'ouverture de la note ; ce travail ne rend pas tous les contrôles de filtre actifs pendant une tenue. Le contrôle du temps d'écho musical reste fixé à la valeur sauvegardée du preset, recalculée au tempo du morceau. Les courbes d'enveloppe Pupitre ne sont pas certifiées identiques à celles de Decent.

Les nouvelles IR sont préservées en mode économie comme les IR Bowed ; les choix explicites de salle partagée ou de coupure de réverbération restent respectés. Une IR sélectionnable absente fait échouer l'import visiblement, sans publier de banque partielle.

## Vérifications réellement effectuées

- 160 tests Node réussis, dont quatre sur les filtres supplémentaires. Stabilité des pôles, gain continu unitaire et -3 dB à la coupure à 44,1/48/96 kHz ; ordre des étages ; validation des métadonnées et cutoff nul.
- Six scénarios Chromium Strands : omissions de la 3.29.12 reproduites ; valeurs/cartographie conservées ; import des six IR avec WAV synthétique ; six rendus de salles distincts ; réponse analytique du filtre ; refus d'une IR manquante et réouverture des métadonnées. Le test des salles compare aussi les traînes de longueur différente en les complétant de zéros ; toutes les différences sont finies et non nulles.
- Réponse du filtre à 6,6 kHz pour une coupure 1,1 kHz : gain mesuré 0,154559386, attendu 0,154559392. Ancien substitut deux pôles : 0,024467329. Cela vérifie un changement de pente réel, pas simplement une étiquette.
- Parité C++ hôte / Chromium du nouveau premier ordre, trois coupures 33/1100/22000 Hz : écart RMS relatif d'environ -147 dB, crête 1,86e-9 sur le signal synthétique testé.
- Six scénarios Slinky avec le vrai SFZ et des WAV synthétiques : 84 fichiers vérifiés par empreintes, 276 cas de sélection notes/vélocités, boucle audible à 12–13 s pendant une tenue de 14 s, réouverture sans réimportation.
- Huit scénarios fidélité Bowed et six scénarios Pressure/Vibrato/CC1 / conservation des réglages réussis. Comparaison statique Bowed avec la référence 3.29.10 : écart maximal 9,313e-10 ; pas une promesse de bit-exactitude, les mêmes arrondis Float32 existaient avant cette livraison.
- Importeur Decent général et tolérance XML vérifiés ; les rapports bruts sont dans `reports/banks-3.29.13/`.
- APK : signature v2/v3 et alignement vérifiés. 2 860 fichiers audio intégrés, manifeste des sons, DEX, ressources Android, bibliothèques natives et fichiers artistiques protégés identiques à la 3.29.12. Aucun changement Java/C++ : reconstruction via la procédure d'assets avec contrôle des empreintes natives.

**Limites** : ordinateur Linux, Chromium et moteur C++ hôte uniquement. Aucun essai Galaxy Tab S8 Ultra, Bluetooth, WAV originaux Strands/Slinky/Bowed ni comparaison d'écoute avec Decent Sampler. Pour Strands, seul le XML Ensemble présent dans les sources est vérifié contre un preset original ; les onze presets complets ne sont pas disponibles ici. Aucune promesse d'équivalence sonore complète ou de performance tablette mesurée.

## Sources de référence

- XML Strands original : `tests/fixtures/strands-ensemble.dspreset`.
- SFZ Slinky fourni : `tests/fixtures/Slinky-Violin-user.sfz`.
- Documentation officielle Decent : https://decentsampler-developers-guide.readthedocs.io/en/stable/the-effects-element.html — distinction filtre résonant / `lowpass_1pl` et rôle du mix de convolution.
- Ressource auteur Strands : https://venustheory.gumroad.com/l/strands
- Référence de calcul IIR premier ordre : https://github.com/juce-framework/JUCE/blob/master/modules/juce_dsp/processors/juce_IIRFilter.cpp — la conformité à cette famille de filtre ne prouve pas l'identité au moteur Decent.

## Reprise des sources

Les médias intégrés sont exclus du ZIP compact. Les restaurer depuis cette APK précise : `python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.13-natif-test-arm64.apk`. Le reçu de livraison contient l'empreinte attendue. Lire ensuite les scripts `tests/strands-author-32913-browser.cjs`, `tests/strands-onepole-32913-native.cjs`, `tests/mapped-extra-filters-32913-unit.mjs` et les rapports actuels ; les anciens rapports sont historiques.
