# Pupitre Cinematic 3.12.0 — Ensembles vocaux et legato vocal

Installer l’APK 3.12.0 par-dessus Pupitre Cinematic 3.11.x, sans désinstaller. Même paquet et même certificat de test ; versionCode 52. Les banques et projets existants sont conservés. L’application Pupitre originale reste un autre paquet.

Télécharger `Pupitre-Cinematic-Choeurs-Legato-Vocal-FLAC.zip` (5,74 Mo) sans le décompresser, puis Réglages → Banques de sons → Importer ZIP ou SF2. La recherche globale peut aussi retrouver cette nouvelle banque après autorisation. Elle s’installe indépendamment des banques orchestrales précédentes et reste utilisable hors ligne. Une copie renommée est reconnue comme doublon.

## Ce qui est ajouté

Six ensembles vocaux sont assemblés à partir de prises humaines solistes indépendantes. Ils ne sont pas présentés comme un grand chœur capté ensemble. Deux solos proposent des transitions de secondes réellement chantées, extraites de gammes continues : ce n’est pas un simple fondu de deux tenues. **Le legato enregistré des cordes n’est pas inclus.**

Dans CINEMATIC → Choir :

| Patch | Tessiture jouable, MIDI | Origine des voix |
|---|---:|---|
| Ensemble féminin Ah · aigu | 69–80 | 2 chanteuses, prises séparées |
| Ensemble féminin Ou · aigu | 69–80 | 2 chanteuses, prises séparées |
| Ensemble masculin Ah · ténors | 57–68 | 3 chanteurs, prises séparées |
| Ensemble masculin Ou · ténors | 57–68 | 3 chanteurs, prises séparées |
| Ensemble masculin Ah · grave | 45–51 | 3 chanteurs, prises séparées |
| Ensemble féminin Ah · médium | 57–63 | 2 chanteuses, prises séparées |
| Solo féminin · legato vocal enregistré | 60–79 | Une interprète ; secondes disponibles dans la matrice |
| Solo masculin · legato vocal enregistré | 48–67 | Un interprète ; secondes disponibles dans la matrice |

C4 correspond à MIDI60. Ah et Ou correspondent aux voyelles réellement présentes ; aucune syllabe supplémentaire n’est inventée.

## Jouer le legato

Choisir l’un des deux solos. Le jeu lié est automatique pour les notes adjacentes ou chevauchantes d’une même piste. Au clavier, enfoncer la nouvelle touche avant de relâcher l’ancienne. Au piano-roll, laisser les notes se toucher ou se chevaucher légèrement. L’articulation **Legato vocal enregistré** est sauvegardable par note ; **Attaques séparées** désactive les transitions. Les accords simultanés gardent des attaques ordinaires.

Seules les secondes ascendantes/descendantes disponibles sont utilisées, avec une transposition maximale de deux demi-tons. Une première note, un intervalle absent ou une liaison interrompue emploie une tenue ordinaire. La liste exacte des couples natifs et prises est visible dans **Source · qualité → Intervalles enregistrés disponibles**. Le diagnostic distingue les transitions programmées des intervalles hors couverture.

La transition commence avec environ 75 ms de contexte acoustique précédant le changement de hauteur. Cette anticipation contenue dans la prise est un choix de jeu, pas une mesure de latence Android. Lorsque possible, la note d’arrivée rejoint une tenue séparée du même interprète par un fondu court ; ce raccord n’est pas ce qui constitue le legato enregistré. Le raccord est omis s’il exigerait une transposition de la tenue supérieure à trois demi-tons.

## Qualité et limites

112 fichiers audio distincts, 382 zones de lecture, dont 54 extraits de transitions chantées. Source native : PCM mono 44,1 kHz / 16 bits. Stockage FLAC segmenté sans perte ; ces patches utilisent le lecteur de zones chargé intégralement. Les voix sont réparties dans la stéréo à la lecture. Les données sonores physiques représentent environ 5,23 Mo avant surcoûts du stockage ; les références identiques sont partagées.

Les prises sont finies et ne sont pas bouclées artificiellement. La durée varie selon la note et la prise, de quelques dixièmes de seconde à quelques secondes ; une note tenue plus longtemps ne crée pas de prolongation acoustique. Les tessitures sont volontairement limitées. Des nuances différentes sont enregistrées sur certaines notes ; la couverture n’est pas uniforme et certaines tenues de secours réutilisent une autre nuance. La vélocité et l’expression règlent aussi le gain. Les pianissimos peuvent être très discrets : les prises ne sont pas normalisées pour les rendre artificiellement plus fortes.

Les extraits conservent leurs entiers PCM d’origine. Des enveloppes de lecture, un accordage fixe par zone, le panoramique et un court fondu de fin de 8 ms sont appliqués sans réécrire les échantillons. Il n’y a ni compression avec perte, ni rééchantillonnage lors du stockage. Web Audio réalise l’adaptation à la fréquence de sortie et les transpositions pendant la lecture. Un export 24 bits/Float32 ou 96 kHz ne transforme pas une source 16 bits / 44,1 kHz en nouvel enregistrement haute résolution.

## Licence et crédits

VocalSet est publié sous CC BY 4.0. L’attribution doit être conservée lors du partage des œuvres utilisant ces sons. Les crédits sont incorporés dans les WAV du mixage et des pistes séparées, exportables en texte depuis la feuille Export WAV, et inclus dans les projets portables. Les nouvelles pistes gelées conservent également ces crédits après suppression de la banque.

VocalSet: A Singing Voice Dataset — Julia Wilkins, Prem Seetharaman, Alison Wahl, Bryan Pardo (2018). https://doi.org/10.5281/zenodo.1193957 — CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . Adaptation Pupitre : extraits PCM contigus, cartographie, accordage fixe à la lecture et assemblage de voix solistes. Aucun soutien des auteurs n’est revendiqué.

## Validation

APK Java compilé et vérifié. 12 cas d’intégration vocale, 13 cas de régression ciblée et 9 tests unitaires réussis. Les 112 extraits sont comparés au PCM source, puis au décodage de production. Des essais logiciels de 8/16/32/64 pistes de l’ensemble féminin à deux voix par note ont été exécutés, avec une limite de 128 voix explicitement configurée. Cela ne certifie pas 64 pistes de tout instrument ou arrangement sur tablette.

Aucun appareil Android physique ni validation d’écoute humaine n’était disponible. Installation, latence tactile, décrochages matériels, sortie DAC et écoute sur Galaxy Tab S8 Ultra restent à vérifier. Les fichiers de contrôle sont fournis sans mastering ni normalisation.

## Compilation et reproduction

Le projet conserve la procédure Java autonome : JDK17, Android SDK platform36 et build-tools36.0.0. Depuis la racine :

```bash
export ANDROID_SDK_ROOT=/chemin/android-sdk
export BUILD_TOOLS="$ANDROID_SDK_ROOT/build-tools/36.0.0"
bash tools/cinematic/build-apk.sh
```

Sortie : `build/cinematic/Pupitre-Cinematic-3.12.0-test.apk`. La clé commune de test est conservée pour les mises à jour ; ce n’est pas une signature de publication Play Store. Le parcours Gradle/Kotlin n’a pas été compilé ici.

Pour reproduire la banque, Python avec numpy/scipy et FFmpeg : `python tools/cinematic/vocalset-source.py` puis `python tools/cinematic/vocalset-bank.py`. Le premier script télécharge uniquement 84 entrées WAV de l’archive officielle avec contrôle CRC et empreintes. L’archive source de 2,1 Go n’est pas téléchargée intégralement et son MD5 global n’est donc pas revendiqué comme vérifié. L’analyse de hauteur travaille à fréquence réduite ; les fichiers audio livrés gardent leurs frames natives.

Tests : `node --test tests/unit.mjs tests/expansion-unit.mjs tests/recorded-legato-unit.mjs` ; `node tests/vocal-browser.cjs`. Installer Playwright et définir `CHROMIUM_PATH`. Le ZIP vocal doit se trouver dans `Vocal-Banks/`. Le rapport détaille le sous-ensemble de régression exécuté ; les journaux de 3.11 restent historiques.
