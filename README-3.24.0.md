# Pupitre 3.24.0 — Instruments externes

Installer `Pupitre-Cinematic-3.24.0-test.apk` par-dessus Pupitre Cinematic, sans désinstaller. Paquet `fr.pupitre.atelier.cinematic`, versionCode **86**, même certificat que la 3.23.3. Les banques, projets et réglages existants restent conservés.

Dans **Réglages → Banques ajoutées / Ajouter une banque de sons → Instruments externes**, sept profils donnent accès aux méthodes adaptées : Fountain Wires, Nightmare Violin, Kaivo, Aquaalt, Handsome Dan, Weighted Strings et Bowed Gamelan. Les noms désignent des sources personnelles possibles ; aucun produit commercial ni échantillon de ces éditeurs n’est fourni.

## Ajouter une banque

- **Fountain Wires / Nightmare Violin** : ZIP ou DSLibrary contenant le preset DSPRESET et les fichiers audio avec leurs dossiers relatifs. Choisir un preset, lire le bilan, puis installer. SFZ également accepté. Les commandes, effets, modulations et bus du lecteur d’origine ne sont pas exécutés ; leur omission est annoncée avant l’installation et reste consultable dans Source · qualité. Les paramètres audio inconnus ne sont pas devinés : le preset est refusé.
- **Aquaalt / Handsome Dan / Weighted Strings** : sélectionner les WAV accessibles d’une articulation et d’un micro, dans un ZIP sur Android. Filtrer le chemin, analyser, puis vérifier les notes MIDI, vélocités et prises RR. C4=60 ou C3=60 au choix. Les noms explicites et l’en-tête WAV peuvent fournir la note ; une note incertaine reste vide. Des doublons de micro/articulation ou prises ambiguës bloquent l’installation. La table affiche 40 lignes par page.
- **Kaivo / Bowed Gamelan** : exporter le kit MIDI, charger son propre instrument dans un DAW sur ordinateur, importer le MIDI à 60 BPM, exporter un WAV depuis le début du projet, puis choisir séparément le plan JSON et le WAV dans Pupitre. Le kit contient le MIDI, le plan et les instructions. Note grave/aiguë, espacement, vélocités, prises, tenue et relâchement sont réglables. Un décalage connu peut être compensé. Un WAV trop court ou un plan incohérent est refusé avant installation.

Kaivo reste un synthétiseur pour ordinateur. Pupitre n’exécute pas ses plugins, son moteur granulaire/physique, ni ses modulations. Le rendu échantillonné contient un son fixe, des nuances et prises enregistrées, avec une durée finie ; aucun legato spécial ou maintien infini n’est inventé. La version actuelle de Bowed Gamelan utilise Kontakt Player : un NKI/NKX protégé n’est pas ouvert. Si une autre édition fournit des WAV/SFZ accessibles, les deux autres méthodes restent disponibles.

Les WAV sont conservés à leur fréquence et précision d’origine ; le découpage des captures conserve les trames PCM sans normalisation. WAV RIFF PCM8/16/24/32 ou float32 et FLAC16/24, mono/stéréo, 8–192 kHz. Limites : 128 Mio par fichier audio, dix minutes par échantillon, 50 000 régions par programme. Le lecteur ZIP accepte ZIP32/ZIP64, stockage et Deflate, avec lecture ciblée du répertoire et d’un fichier à la fois. L’archive complète n’est pas chargée en RAM. Pas de réduction automatique des couches ou prises dans ce nouveau parcours. Un WebView ne supportant pas `deflate-raw` demande un ZIP sans compression. Les banques très volumineuses restent limitées par le stockage réel de la tablette et le coût de lecture de leurs programmes.

L’import attend l’arrêt de la lecture. Les fichiers sont stockés progressivement ; la banque n’apparaît qu’après validation finale. Une erreur ou annulation efface la préparation incomplète ; un arrêt brutal est récupéré au prochain chargement. Les contenus identiques sont reconnus et les fichiers communs utilisent des alias. Aucun décodage de tous les instruments importés n’est lancé au démarrage.

## Validation

**80 tests unitaires et 74 scénarios navigateur** : 20 pour les nouveaux instruments, 10 pour le lecteur Decent existant, 8 pour la sortie audio, 13 pour les effets, 7 pour les violons, 10 pour la stabilité et 6 pour la préparation audio. Syntaxe/imports relatifs : **119 modules**. Sources de test synthétiques ; les banques commerciales et une tablette Android physique ne sont pas disponibles pour cette validation.

Le test d’archive volumineuse utilise un fichier virtuel épars de 600 Mio : répertoire et sample lus sans allocation de l’archive entière. Cela ne mesure pas le temps d’import d’un vrai téléchargement de 23 Go sur Android. Les essais de capture vérifient les événements MIDI et comparent les trames PCM de chaque extrait. Les imports sont rejoués après rechargement et rendent un signal audible dans un projet sauvegardé/relu. Annulation, interruption, quota simulé, imports concurrents et résidus après arrêt sont couverts.

La comparaison avec l’APK 3.23.3 vérifie les **2 863 fichiers audio/métadonnées à l’octet près**, les presets et paramètres artistiques, le bytecode Java et les ressources natives. Aucun fichier existant n’est retiré. Les améliorations de stabilité et de récupération de sortie restent présentes ; cette livraison ne prouve pas la disparition physique des coupures signalées sur la Tab S8 Ultra.

Les rapports courants sont `reports/external-3.24.0-summary.json`, `reports/external-tests.json`, `reports/unit-3.24.0.log`, `reports/external-preservation.json`, `reports/delivery-3.24.0-verification.json`, ainsi que les six suites navigateur réexécutées. Les autres rapports/README sont historiques. Aucun nettoyage des quatre éléments protégés.

## Reproduire

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.24.0-test.apk
npm test
python3 tools/external/make-fixtures.py
python3 tools/stability/fixtures.py
node tests/external-browser.cjs
node tests/decent-browser.cjs
node tests/output-browser.cjs
node tests/effects-browser.cjs
node tests/violin-fixes-browser.cjs
node tests/stability-browser.cjs
node tests/dropouts-browser.cjs
node --experimental-vm-modules tools/dropouts/check-modules.mjs
```

Définir `CHROMIUM_PATH` et, si nécessaire, `CODEX_PRIMARY_RUNTIME_NODE_MODULES` pour Playwright. Fixtures de stabilité : NumPy et FFmpeg. Les sources compactes omettent le binaire audio et les archives de banques : restaurer les sons exacts depuis cet APK, avec vérification de son SHA-256, sans conversion.

Le reconditionnement `tools/cinematic/repack-frontend.py` utilise les sources et l’APK vérifiés 3.23.3 dans `../inputs-instruments/`. Définir `BUILD_TOOLS` vers les outils Android. Seuls les assets et la version du manifeste binaire changent ; la signature et l’alignement sont refaits. `verify-delivery.py` et `tools/stability/preservation.py` contrôlent ensuite le résultat. Le chemin Gradle demeure disponible dans le projet mais n’a pas servi à cette compilation.
