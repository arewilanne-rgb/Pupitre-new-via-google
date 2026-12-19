# Pupitre 3.24.0 — Ajout d’instruments externes

La mise à jour ajoute un assistant pour les sept instruments demandés. Elle permet d’installer tes propres fichiers, puis de jouer les instruments importés dans Pupitre et de les utiliser dans tes projets. Les banques commerciales ne sont pas incluses.

## Installation de la mise à jour

Installer **Pupitre-Cinematic-3.24.0-test.apk** par-dessus Pupitre Cinematic, **sans désinstaller l’application actuelle**. Le paquet et le certificat sont identiques à la 3.23.3 ; le code de version passe à 86. Les banques, projets et réglages sont conservés.

Ouvrir **Réglages → Banques ajoutées / Ajouter une banque de sons → Instruments externes — Soundiron, Kaivo, Soniccouture**.

| Instrument | Parcours proposé | Ce qu’il faut fournir |
|---|---|---|
| Fountain Wires | Preset Decent Sampler statique | ZIP/DSLibrary avec un DSPRESET et ses WAV |
| Nightmare Violin | Preset Decent Sampler statique | ZIP/DSLibrary avec un DSPRESET et ses WAV |
| Aquaalt | Cartographie WAV/FLAC vérifiable | Sons accessibles d’une articulation et d’un micro |
| Handsome Dan | Cartographie WAV/FLAC vérifiable | Une sélection cohérente de WAV, sans charger toute la banque |
| Weighted Strings | Cartographie WAV/FLAC vérifiable | Sons d’un instrument/articulation/micro, séparés des autres |
| Kaivo | Kit MIDI puis rendu WAV | Instrument sur ordinateur, DAW et rendu personnel autorisé |
| Bowed Gamelan | Kit MIDI puis rendu WAV ; WAV/SFZ si disponibles dans ton édition | Rendu personnel autorisé ou fichiers audio directement accessibles |

Les trois méthodes restent accessibles dans chaque profil. Les liens officiels figurent dans les fiches de l’application.

## Presets et WAV

Sur Android, préparer un ZIP en conservant les dossiers du preset et des sons. Choisir un preset, vérifier le nombre de régions, fichiers et octets ainsi que les limites annoncées, nommer l’instrument puis installer. Le lecteur ne retire automatiquement ni nuances ni prises de cette sélection.

Pour les WAV seuls, le filtre permet de retenir une articulation ou un micro. La table affiche 40 fichiers à la fois. Vérifier la note MIDI, la vélocité et les prises alternées RR. Les noms explicites et la note contenue dans l’en-tête WAV peuvent renseigner les champs. Une note incertaine reste vide ; aucune estimation de hauteur à l’oreille n’est fabriquée. C4=60 ou C3=60 au choix. Des prises ambiguës ou incomplètes empêchent l’installation au lieu de superposer des micros par erreur.

La conversion DSPRESET utilise les valeurs statiques de la cartographie. Les interfaces, effets, modulations, contrôles MIDI et bus du lecteur source ne sont pas reproduits ; cette omission est annoncée avant installation et enregistrée dans **Source · qualité**. Les paramètres audio inconnus sont refusés. Les scripts Kontakt ne sont pas lus. Les SFZ utilisant des déclenchements au relâchement sont refusés dans ce parcours.

## Kaivo et Bowed Gamelan

1. Dans la fiche, régler la plage de notes, l’espacement, les vélocités, le nombre de prises, la tenue et le relâchement.
2. Exporter le kit : fichier MIDI, plan JSON et instructions.
3. Sur ordinateur, charger son propre instrument dans le DAW, importer le MIDI à **60 BPM** et exporter le WAV depuis le début du projet, en conservant le silence initial et toute la durée indiquée.
4. Sur la tablette, choisir séparément le plan JSON du kit et le WAV, puis installer. Un décalage connu peut être compensé.

Le plan valide les limites de chaque prise avant l’installation. Les extraits conservent les trames PCM d’origine, sans normalisation ni changement de fréquence ou de précision. Les nuances enregistrées ne subissent pas une seconde atténuation liée à la vélocité.

**Ce procédé crée un instrument échantillonné d’un son fixe.** Kaivo reste un synthétiseur pour ordinateur : son moteur physique/granulaire et ses modulations interactives ne sont pas transférés. La durée enregistrée est finie ; pas de maintien infini ou de legato spécifique au plugin. La version actuelle de Bowed Gamelan utilise Kontakt Player : les conteneurs protégés ne sont pas ouverts. Les droits restent ceux de tes fichiers ; le kit ne fournit aucun son commercial. Les bruits d’une version de démonstration seraient enregistrés dans le rendu aussi.

## Conservation audio et stabilité

- WAV RIFF PCM8/16/24/32 ou float32, FLAC16/24, mono/stéréo, 8–192 kHz ; les fichiers choisis gardent leurs octets d’origine. Limites : **128 Mio par fichier**, dix minutes par échantillon, 50 000 régions par programme.
- ZIP32/ZIP64, fichiers stockés ou Deflate. Répertoire lu par accès ciblé et sons copiés un par un : pas d’allocation de l’archive entière. Un WebView ancien ne supportant pas Deflate brut demande un ZIP sans compression.
- Espace disponible vérifié ; les erreurs réelles de quota restent traitées. Les fichiers communs sont dédupliqués et les programmes identiques sont reconnus.
- Préparation progressive, publication seulement après validation. Annulation et erreurs ne laissent pas de banque partielle. Un résidu après arrêt brutal est effacé au prochain chargement. L’assistant attend l’arrêt de la lecture pour commencer ses opérations.
- Les imports ne décodent pas tous leurs sons au démarrage. La RAM nécessaire pendant le jeu dépend toujours des programmes réellement utilisés.

La comparaison des APK confirme **2 863 fichiers audio/métadonnées identiques à l’octet près**, les presets et réglages artistiques conservés, aucun fichier existant retiré, ainsi que le bytecode Java et les ressources natives inchangés. Les corrections de stabilité de la 3.23.3 restent présentes. Aucun nettoyage des quatre éléments protégés, ni réduction de polyphonie ou de qualité des sons existants.

## Vérifications exécutées

**80 tests unitaires, 74 scénarios navigateur réussis, 119 modules JavaScript vérifiés.**

| Suite | Scénarios réussis |
|---|---:|
| Nouvel assistant, import et capture | 20 |
| Lecteur Decent existant | 10 |
| Sortie audio et récupération | 8 |
| Effets et presets | 13 |
| Violons | 7 |
| Stabilité | 10 |
| Préparation des samples | 6 |

Contrôles nouveaux : ZIP stocké/Deflate/ZIP64, CRC, chiffrement et chemins invalides ; archive virtuelle éparse de 600 Mio avec lectures bornées ; conversion statique explicite ; conservation WAV24/float32 et FLAC24 ; nuances et RR ; rendu audible dans un projet sauvegardé/relu ; doublons ; interruption, annulation, quota simulé, sérialisation d’imports et récupération après arrêt ; export réel du kit MIDI ; installation par les champs de l’interface ; parcours depuis les réglages et affichage mobile.

Les tests utilisent des **fichiers synthétiques sous Node/Chromium/Linux**. Les vraies banques commerciales n’ont pas été fournies et ne sont pas validées intégralement. La lecture ciblée de 600 Mio est un test fonctionnel, pas un chronométrage réel d’une banque de 23 Go sur Android. Aucun essai physique sur la Tab S8 Ultra ; cette version ne permet pas d’affirmer que les coupures matérielles précédentes ont disparu.

La signature de l’APK, le paquet, la version, le CRC de l’archive, l’alignement et l’identité des **3 024 assets actuels** sont vérifiés. Six sources Java sont rapprochées du bytecode natif réutilisé, sans modification.

APK : **307,877,297 octets**. SHA-256 :

`11696d08274d407b5cfa1bd1395a5884706819c3e2d2e7b25e3edd344b1a0a60`

Les sources compactes contiennent le code, les tests, les rapports actuels et `README-3.24.0.md`. Les sons exacts se restaurent depuis cet APK via `tools/performance/restore-audio.py`, qui vérifie son empreinte avant extraction. Les rapports des anciennes versions restent historiques. Les étapes de compilation, validation et reproduction sont décrites dans ce README.

## Références des éditeurs

- [Fountain Wires](https://soundiron.com/products/fountain-wires)
- [Nightmare Violin](https://soundiron.com/products/nightmare-violin)
- [Aquaalt](https://soundiron.com/products/hopkin-instrumentarium-aquaalt)
- [Handsome Dan](https://soundiron.com/products/hopkin-instrumentarium-handsome-dan)
- [Weighted Strings](https://soundiron.com/products/hopkin-instrumentarium-weighted-strings)
- [Kaivo](https://www.madronalabs.com/products/kaivo)
- [Bowed Gamelan](https://www.soniccouture.com/en/products/p56-bowed-gamelan/)
