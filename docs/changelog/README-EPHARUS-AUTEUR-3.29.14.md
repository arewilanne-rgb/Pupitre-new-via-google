# Epharus — vérification auteur et correctifs Pupitre 3.29.14

Base : sources et APK 3.29.13. Version livrée : 3.29.14, code 154, arm64, même paquet et certificat Android. Les correctifs Bowed, Strands et le transport natif de la 3.29.12 restent conservés.

## Périmètre réel de la vérification

L'utilisateur indique qu'Epharus est déjà installé dans son Pupitre. Nous pouvons vérifier le lecteur et la traduction à partir du XML original disponible dans les sources, `tests/fixtures/epharus-001.dspreset`. Nous n'avons pas accès au stockage ni aux réglages des pistes de sa tablette. La recherche des fichiers disponibles n'a pas fourni la banque Epharus complète : **un seul preset source original est audité sur les dix annoncés par l'auteur**. Aucun WAV original ni rendu audio de référence Decent Sampler n'est disponible.

Les essais de lecture utilisent des WAV synthétiques et des IR de test, avec les réglages et les liaisons du XML source. Les essais de sélection utilisent aussi les 42 zones et les décalages du vrai XML. Il ne s'agit pas d'une comparaison d'écoute certifiant une équivalence avec Decent Sampler.

## Réglages du preset source conservés

| Élément | Auteur / XML original | Pupitre après correction |
| --- | --- | --- |
| Cartographie | 42 zones, deux groupes dyn1/dyn2 ; racines MIDI 12, 18, 24, 30, 36, 42, 48, couverture 12–72 | Conservée ; aucune zone retirée, aucune transposition ajoutée |
| Départs des prises | Trois positions : 0, 35 000 et 15 000 trames ; `seqMode="random"` dans chaque groupe | Aléatoire conservé, séquences distinctes par couche et zone ; pas de répétition immédiate pour trois positions |
| Mélange CC1 | Position initiale 0 ; dyn1 = 1−x, dyn2 = x | Valeur et loi linéaire conservées, aussi pendant la note |
| Attaque amplitude | 3,799999952 s | Conservée, sans rendre artificiellement le preset instantané |
| Déclin / maintien | 9,300000191 s / 0,620000005 | Conservés |
| Relâchement amplitude | 3,268000126 s | Conservé |
| Filtre de chaque couche | Lowpass, fréquence initiale ≈1 035 Hz, résonance Q ≈1,31 | Valeurs conservées, réglages CC2 et résonance actifs pendant la tenue |
| Position initiale CC2 | ≈0,49, via la table non linéaire de l'auteur | Conservée |
| Enveloppe de filtre | A=5,1 s ; D=7,6745 s ; S=0,320000023 ; R=3,7315 s ; quantité=0,75 | Valeurs conservées ; déplacer CC2 ne relance pas l'enveloppe ; un relâchement anticipé est pris en compte |
| Écho | ≈0,396 s, feedback 0,3, dosage ≈0,196 | Conservé ; temps en secondes, sans conversion imposée en rythme musical |
| Réverbération | IR/Andromeda.wav ; mix≈0,196 | Conservée ; six choix auteur traduits depuis la 3.29.13 si la banque est réimportée complète |
| Choix d'IR | Tape Echo, Andromeda, Hall, Plate, Room, Spring | Ordre et choix Andromeda de départ conservés |

Les petites différences entre les décimales du XML et les valeurs normalisées affichées viennent du codage Float32 et de la normalisation des boutons, déjà présents avant ce patch. Elles ne justifient pas de modifier les temps artistiques.

## Trois écarts corrigés

### Mélange CC1 pendant la tenue

La conservation d'une couche pilotée mais à gain nul était réservée aux instruments à bus de micros. Epharus n'a pas ces bus : la couche dyn2, à zéro au départ, pouvait être abandonnée. La molette ne pouvait donc pas la faire entrer pendant une note déjà tenue.

Les couches importées ayant une liaison de gain sont désormais maintenues vivantes même sans bus de micros. Un GainNode par couche suit la loi déjà importée ; la source et son curseur ne redémarrent pas. À CC1=0,5 les deux gains valent 0,5 : aucun fondu à puissance constante n'est inventé. Cela concerne également les autres banques compatibles à couches pilotées sans bus. Pour Epharus, le test passe d'une source jouée à deux sources par note ; c'est un coût nécessaire au mélange pendant la tenue, pas une optimisation CPU.

### CC2 / résonance pendant la tenue

Les changements de position de filtre et de résonance agissent désormais sur les filtres des voix existantes. Les automations futures de fréquence sont recalculées à l'âge courant de la note, sans rejouer son attaque. Une transition de 20 ms limite les sauts du geste. Lors d'un relâchement anticipé, la phase de release du filtre commence à ce moment.

Le patch conserve la programmation initiale lorsque rien ne bouge. Les commandes d'attaque/déclin/maintien/quantité de l'enveloppe de filtre restent échantillonnées au départ de la note ; ce travail ne certifie pas leur modification continue pendant une tenue. Les courbes d'enveloppe sont celles du moteur Pupitre ; elles ne sont pas certifiées identiques au DSP propriétaire de Decent. La borne fréquentielle actuelle de 0,45×Fs et les autres conventions du filtre restent inchangées.

### Prises aléatoires

La conversion systématique de `random` en `round_robin` est supprimée. Le lecteur conserve `random` et `true_random` et distingue leurs comportements : `random` évite de rejouer immédiatement la position précédente quand il y en a plus de deux ; `true_random` permet les répétitions. Le séquencement cyclique des banques SFZ et Decent ordinaires reste inchangé. Les nouvelles métadonnées sont vérifiées à la réouverture et nécessitent la version 3.29.14.

La sélection utilise le générateur aléatoire JavaScript : elle ne prétend pas produire la même suite de tirages que le moteur Decent. La non-répétition est testée pour des notes répétées dans une même zone ; le moteur Decent de référence n'a pas été mesuré sur les changements de zone.

## Banque déjà installée et usage d'Origine

Installer l'APK par-dessus, sans désinstaller. Les corrections de lecture CC1 et CC2 profitent aux imports existants qui contiennent déjà ces liaisons de commandes. **Réimporter Epharus complet avec ses WAV et ses IR pour obtenir les prises aléatoires restaurées et, si l'import est ancien, les six choix de réverbération.** Ne pas supprimer l'ancien import avant d'avoir vérifié les projets qui le référencent. Aucune migration automatique des projets ou des banques installées n'est ajoutée.

Choisir **Origine** pour retrouver les positions sauvegardées du preset auteur. Les six presets créatifs Pupitre — Brume lente, Ouverture totale, Sombre fermé, Résonant, Pulsation courte, Seconde couche — sont des propositions Pupitre ; ils ne constituent pas les dix presets d'origine de Venus Theory. Ils ne sont pas modifiés par cette livraison. Les traitements personnels de piste et le traitement de sortie peuvent encore colorer l'écoute ; leur état actuel sur la tablette n'a pas été inspecté.

Pour terminer l'audit des dix presets exacts de l'utilisateur, fournir leurs dix `.dspreset` suffit pour comparer la programmation. Les WAV ne sont pas nécessaires à cette comparaison de réglages ; une validation sonore complète nécessiterait en plus les médias et une référence Decent.

## Preuves et essais

- 164 tests Node réussis, dont quatre nouveaux : séquences aléatoires, phase d'enveloppe de filtre, retargeting sans action sur les gestes non concernés, validation des métadonnées.
- Sept scénarios Chromium dédiés Epharus réussis : 42 zones et réglages préservés ; import de deux couches/6 IR de test ; défaut CC1 de la 3.29.13 reproduit puis corrigé ; CC2 et Q sur sources existantes ; comparaison par défaut ; sélection réelle des prises aléatoires sur 30 notes ; réouverture des métadonnées.
- Comparaison du rendu par défaut entre le code 3.29.13 et le nouveau code, sur WAV/IR synthétiques : différence maximale nulle dans ce scénario. L'attaque d'origine de 3,8 s n'est pas raccourcie. Le moteur de référence partage les modules et données installées, avec seul son audio.js 3.29.13 figé ; ses imports ont seulement été redirigés vers les modules communs pour ne pas créer un second registre d'instruments.
- Comparaison Chromium / C++ hôte des changements de filtre, de résonance et du relâchement anticipé : indicateur RMS relatif −120 dB et écart de crête 3,43e−7 sur un signal synthétique. Ce n'est pas une mesure du flux Android/Oboe.
- Régressions : six scénarios Strands, huit scénarios fidélité Bowed, six scénarios Pressure/Vibrato/CC1 et conservation des réglages ; dix-huit scénarios importeur Decent général ; huit scénarios de tolérance XML. Tous réussis.
- APK : version 3.29.14 / code 154, signature v2/v3 et alignement vérifiés. 2 860 fichiers audio intégrés, manifeste des sons, DEX, ressources Android, bibliothèques natives et fichiers artistiques protégés identiques à la 3.29.13. Les fichiers de transfert natif, boucles, vibrato, filtres supplémentaires Strands, bus Bowed, effets de banque, SFZ et presets créatifs sont préservés octet pour octet.

Aucun test physique sur Galaxy Tab S8 Ultra 8 Go, Bluetooth ou haut-parleurs de la tablette. Aucun WAV original Epharus ni capture de référence Decent. Les rapports détaillés sont dans `reports/epharus-3.29.14/`. Les anciens rapports restent des preuves historiques de leurs versions.

## Références et reprise

- Source auteur disponible : `tests/fixtures/epharus-001.dspreset`, conservée sans modification.
- Présentation auteur : https://venustheory.gumroad.com/l/epharus — dix presets annoncés, banque Decent Sampler et IR dédiées.
- Documentation officielle des modes de sélection : https://decentsampler-developers-guide.readthedocs.io/en/1.11.18/the-groups-element.html
- Vérifications dédiées : `tests/epharus-author-32914-browser.cjs`, `tests/epharus-filter-32914-native.cjs`, `tests/epharus-sequence-32914-unit.mjs`.
- Restaurer les médias intégrés depuis cette APK exacte : `python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.14-natif-test-arm64.apk`. Les médias sont exclus du ZIP compact et leur empreinte attendue figure dans `reports/release-verification.json`.
