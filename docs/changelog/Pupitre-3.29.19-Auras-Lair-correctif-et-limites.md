# Pupitre 3.29.19 — correction de l’import Auras Lair

Base : **3.29.18**, APK Android **code 159**, même paquet Cinematic et même certificat. Le scan fourni depuis la tablette indique un refus sur `001 Clawing The Tomb.dspreset`, au niveau du mélange `amp/AMP_VOLUME`. Le même refus est reproduit avec le lecteur 3.29.18 avant correction.

## Cause et correction

| Constat | Cause | Correction et validation |
|---|---|---|
| Import bloqué | Les bindings se trouvent sous les axes `<x>` et `<y>` d’un `<xyPad>`, non reconnus comme commandes. | Deux commandes de piste **XY · X** et **XY · Y**, valeurs initiales 0,5/0,5 ; aucun preset réécrit dans l’archive originale. Les 21 presets s’importent. |
| Les quatre sons partagent le même groupe | Les tags Ax/Ay/Bx/Cx/Cy/Dx/Dy sont portés par les samples ; le lecteur ne cherchait des cibles de tags que sur les groupes. | Ciblage des véritables samples, tags de groupe hérités, combinaisons de gains group/sample conservées. À mi-course : gain 0,25 pour chaque couche ; aux coins, seule la famille prévue joue. Aucune normalisation compensatoire. |
| Expression MIDI potentiellement décalée | Les indices UI doivent compter aussi les étiquettes. L’étiquette « Version 1 » précède les commandes de cette banque. | CC11 vise Expression ; CC1 vise Dynamics, sans décaler ces commandes vers le pad XY. Test de CC11 : gain d’une couche passée de 1 à 0,3 sur la même note. |
| Contrôleurs non reproduits | Dynamics pilote le wave_shaper Decent. | Limite affichée et CC1 réservé à la banque, afin de ne pas déclencher à sa place une modulation générique Pupitre. Aucune saturation de substitution. |
| Compatibilité Epharus | Son XML antérieur vise CC1 sur une étiquette avec les indices officiels. | L’interprétation historique sans éléments visuels est conservée seulement si l’index officiel ne peut pas régler VALUE et que tous les anciens indices sont réglables. Réparation signalée comme restant à confirmer dans Decent. Les tests Epharus CC1/CC2 et les valeurs par défaut passent. Aucun ancien import migré automatiquement. |

La description officielle de Venus Theory/Jason Graves présente un mélange entre quatre sons et 21 presets. Les sons sont volontairement traités, parfois synthétiques ou distordus : ce caractère enregistré est conservé. L’interdiction d’ajouter une coloration arbitraire ne justifie pas de retirer leur texture originale.

## Ce qui est réellement conservé

- Les FLAC, notes racines, tessitures, accordages, attaques longues, filtres, boucles et fondus déclarés.
- L’expression, l’amplitude et les commandes de filtre compatibles, avec les commandes X/Y actives sur les voix déjà tenues.
- Les six IR originales et leur sélection ; les dosages et l’écho calé sur le tempo.
- Les anciennes banques importées, leurs identifiants, les projets et réglages existants. Aucun remplacement automatique.

**Limite de fidélité : le wave_shaper et sa commande Dynamics ne sont pas reproduits.** Même drive=1 ne prouve pas que le traitement est mathématiquement neutre (l’auteur du lecteur décrit une fonction tanh). La sortie par défaut ne peut donc pas être certifiée identique à Decent. Les algorithmes de filtres, delay stéréo et convolution Pupitre restent ceux du lecteur actuel ; aucune équivalence DSP complète n’est annoncée. L’automation graphique de deux axes n’est pas ajoutée : deux curseurs X/Y sont proposés. Le bouton de temps d’écho conserve sa valeur auteur calée au tempo.

## Vérifications sur ordinateur

- Archive originale : 170 entrées, **21 presets, 137 FLAC**, contrôle CRC complet réussi ; empreinte SHA-256 `e0207fdb73c7abdf45c756d31b4682357048d558f5e25415b46607c96a35f6e2`.
- **176 tests unitaires**, sept scénarios Auras réussis, et cinq suites de régression (Bowed, Epharus, Strands, Slinky, lecteur 3.29.18).
- Import intégral réel : **21 instruments, 314 zones audio**, six options d’IR par preset, réouverture réussie. Durée observée sur l’hôte : **6.06 s** ; ce n’est pas un temps tablette.
- Notes tenues : quatre sources toujours identiques pendant le mouvement X/Y ; passage au coin ≈1/0/0/0 puis expression CC11 ≈0,3/0/0/0. Lissage de 20 ms conservé.
- **21 rendus sur les véritables échantillons**, chacun avec MIDI 36/60/84, vélocités 0,25/0,60/0,95, notes de cinq secondes, 48 kHz stéréo, paramètres initiaux. Rendus finis et audibles ; crête maximale observée **0.589353**, sans dépassement de 1 dans ce scénario. Aucun jugement subjectif d’écoute ni garantie pour tous accords ou positions XY.

| Preset | Zones audio | Pic du rendu | RMS du rendu | Calcul hors ligne, ms |
|---|---:|---:|---:|---:|
| 001 Clawing The Tomb | 8 | 0.216752 | 0.018220 | 2463.0 |
| 002 Ritual | 16 | 0.279415 | 0.020859 | 1652.7 |
| 003 The Offering | 11 | 0.260735 | 0.021337 | 2315.7 |
| 004 Deadlight | 16 | 0.318356 | 0.030443 | 1984.2 |
| 005 Midnight Sermon | 18 | 0.423448 | 0.035913 | 2188.5 |
| 006 Hollow Saints | 19 | 0.589353 | 0.044751 | 2894.8 |
| 007 Bone Choir | 11 | 0.247428 | 0.018186 | 2225.2 |
| 008 Hells Bell | 15 | 0.162510 | 0.011541 | 1941.0 |
| 009 Cage | 12 | 0.242140 | 0.012896 | 1972.3 |
| 010 Wraiths | 20 | 0.313969 | 0.030052 | 1471.6 |
| 011 The Pale Visitor | 17 | 0.408993 | 0.035089 | 2282.7 |
| 012 Black Altar | 20 | 0.470126 | 0.035366 | 1892.1 |
| 013 Coven | 16 | 0.405009 | 0.037263 | 2408.5 |
| 014 Flesh | 19 | 0.280734 | 0.022415 | 1870.7 |
| 015 Bloodletting | 12 | 0.278023 | 0.019658 | 1569.8 |
| 016 Blight | 16 | 0.224550 | 0.016458 | 1940.3 |
| 017 Grimoire | 12 | 0.221109 | 0.015041 | 2390.8 |
| 018 Shrouds | 14 | 0.288236 | 0.016908 | 1923.4 |
| 019 Husk | 14 | 0.252579 | 0.023993 | 1700.0 |
| 020 Sacrificial | 16 | 0.276398 | 0.021957 | 1828.8 |
| 021 It Follows | 12 | 0.193331 | 0.011321 | 2370.0 |

Les temps de calcul hors ligne et les niveaux ci-dessus décrivent ce seul scénario sur ordinateur. La 3.29.18 refusant cet import, il n’existe pas de comparaison sonore avant/après valide de la banque complète. Aucun gain de performance sur tablette n’est revendiqué. Les gains et contrôles des samples utilisent le moteur existant ; aucun décodage ou copie PCM supplémentaire n’est ajouté au déclenchement d’une note.

## Installation et essai tablette

1. Installer l’APK **par-dessus la 3.29.18**, sans désinstaller.
2. Relancer l’import du fichier **VT + JG - Auras Lair.dslibrary complet**, exactement celui fourni. Ne pas importer seulement un dspreset isolé. Aucune conversion manuelle ni nouvelle archive de sons n’est nécessaire.
3. Dans les commandes de l’instrument, tester **XY · X**, **XY · Y** et **Expression · CC11** pendant une tenue. **Dynamics/CC1 reste indisponible**, indiqué dans les limites.
4. Conserver le mode d’écoute fidèle et comparer à gain d’écoute constant. Une baisse vers le centre du mélange linéaire peut être voulue par l’auteur ; aucun gonflement de volume n’a été ajouté.

La révision des rendus préparés passe à 32919. Une piste déjà gelée conserve son audio : la dégeler et la recalculer pour entendre un changement de lecteur. Les fichiers originaux sont conservés. Aucun projet n’est réassigné à cette nouvelle banque.

**Restent non vérifiés :** installation physique, jeu prolongé, chauffe/RAM/sous-alimentations sur Tab S8 Ultra 8 Go, clavier MIDI physique, haut-parleurs, casque filaire et Bluetooth. Le scan fourni prouve le refus rencontré sur la tablette ; les validations de cette correction sont sur Linux/Chromium. Il n’y a pas de capture sonore comparative du lecteur Decent original.

Les sources compactes correspondent à l’APK : médias intégrés récupérables sans conversion depuis cette APK exacte avec `tools/performance/restore-audio.py`, reçu dans `reports/release-verification.json`. Les sons personnels Auras Lair ne sont pas intégrés à l’APK ni redistribués dans l’archive de sources ; utiliser le fichier original fourni. Le test d’intégration demande `AURAS_LIBRARY` pointant vers ce fichier.

Références auteur/format consultées : [auras:lair](https://venustheory.gumroad.com/l/vtlair), [XY Pad Decent](https://www.decentsamples.com/2024/05/29/sample-creators-heres-how-to-use-the-new-xy-pad-ui-control/), [indices UI, note 1](https://decentsampler-developers-guide.readthedocs.io/en/1.21.2/appendix-b-the-binding-element.html), [tags hérités](https://decentsampler-developers-guide.readthedocs.io/en/1.34.0/topic-how-to-control-parameters-using-tags.html), [waveshaper tanh](https://www.decentsamples.com/2022/12/11/for-sample-creators-how-to-use-the-wavefolder-and-waveshaper-effects/).
