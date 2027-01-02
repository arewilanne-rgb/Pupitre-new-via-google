# Pupitre 3.25.1 — Grosses banques Decent Sampler

Cible : **Samsung Galaxy Tab S8 Ultra, 8 Go de RAM**. VersionCode **89**, paquet `fr.pupitre.atelier.cinematic`. Mise à jour avec le même certificat que la 3.25.0, sans migration ni suppression de projets, banques ou réglages.

## Problème confirmé

La 3.25.0 imposait 400 Mio au fichier d’entrée et 390 Mio au total d’échantillons Decent. La décompression ne supprimait donc pas le second plafond. Le scanner Android écartait aussi les archives de banque de plus de 400 Mio. Reproduction avant correction : `reports/decent-large-before.json`, échec du dossier à 390 Mio et refus du ZIP de 600 Mio.

L’auteur annonce Violin Experiments à 484 MB, avec huit articulations et les contrôleurs CC11/CC1 : [fiche de Mark Nowa Taylor](https://nowa22.gumroad.com/l/violin-experiments) et [description officielle Decent Samples](https://www.decentsamples.com/product/violin-experiments-by-mark-nowa-taylor/), consultées le 5 novembre 2026. **L’archive exacte de l’utilisateur n’est pas disponible et n’a pas été testée.** Sa taille seule ne prouve pas sa compatibilité XML/audio.

## Correction réalisée

- `decent-staged.js` : analyse des presets, puis lecture, validation, empreinte et écriture d’un seul son à la fois dans IndexedDB. Aucun ZIP intermédiaire de toute la banque, aucune liste conservant tous ses ArrayBuffers. Tous les presets compatibles restent réunis dans une banque ; les fichiers partagés sont référencés par alias.
- `bank-import.js` : routage des ZIP, DSLibrary et DSPRESET vers cet import avant l’ancien garde de taille. Lecture du répertoire ZIP par tranches via le lecteur existant, sans `arrayBuffer()` de l’archive complète. AIFF PCM reste une conversion sans perte, par fichier.
- `folder-scan.js` : détection des ZIP Decent avant le lecteur d’archives de projet ; résolution des sons sous forme de Blob quand l’interface native le permet. Les échecs ne sont pas mémorisés comme imports réussis.
- `StorageWalker.java`, deux copies synchronisées : une archive Decent reconnue atteint l’importateur sans le plafond global de 400 Mio. Les autres formats gardent leurs limites. Les chemins protégés et le contrôle d’accès restent en place.
- Publication atomique : un import ne devient jouable qu’après validation complète. Annulation ou erreur supprime les écritures provisoires. L’index de contenu évite la réinstallation des mêmes régions importées par ce chemin.

Aucun changement du moteur audio, des effets, de la polyphonie, de la fréquence ou de la précision des sons intégrés. Aucun allègement automatique ajouté au chemin Decent. Les zones désactivées dans le preset source restent traitées comme telles. Les limites historiques SFZ/SF2 ne sont pas supprimées par cette correction.

## Résultats exécutés

Essais Linux/Chromium Web Audio, pas sur Android physique. Tests navigateur exécutés en série après compilation.

| Contrôle | Résultat |
|---|---|
| Dossier DSPRESET, **408 Mio réels**, 51 WAV distincts de 8 Mio | Import réussi, 51 régions conservées, 51 résolutions, au plus une résolution simultanée ; valeur PCM finale contrôlée |
| ZIP sparse de **600 Mio**, import général | Import réussi ; 66 421 octets lus dans le banc, tranche maximale 65 557 octets, WAV conservé exactement |
| Même ZIP via le scan JavaScript | Une banque ajoutée, zéro erreur |
| Deux presets, son partagé | Trois alias, un seul fichier stocké ; boucles, délai en trames, vélocités et prises alternées contrôlés |
| Redémarrage de l’application | Banque et alias relus correctement |
| Fichier absent, XML non pris en charge, annulation | Aucune banque partielle ni entrée provisoire restante |
| Scanner Java sur deux volumes, 6 416 entrées | ZIP Decent 600 Mio admis, ZIP SFZ volumineux refusé, chemins protégés et annulation contrôlés |
| Régressions Decent | **10/10** : lecture polyphonique, vélocité, transposition, délai et attaque, FLAC16/24 exact, projet et export |
| Instruments externes | **23/23** : stockage, CRC, ZIP32/64, copie audio, interface, presets gratuits et captures |
| Tests unitaires existants | **96/96** |
| Syntaxe et imports des modules | **127 modules** vérifiés |

Preuves : `reports/decent-large-after.json`, `reports/decent-tests.json`, `reports/external-tests.json`, `reports/delivery-3.25.1-verification.json`. Le ZIP sparse vérifie le franchissement de l’ancien plafond et l’accès par tranches ; il ne simule pas 600 Mio de WAV distincts. Le test 408 Mio réalise réellement ces écritures dans IndexedDB. Le compteur de résolutions simultanées ne mesure ni le RSS du processus ni toutes les allocations du navigateur.

## APK vérifiée

Compilation complète Java, DEX, ressources et assets ; alignement et signature contrôlés. **2 860 fichiers audio identiques octet par octet** à la 3.25.0. Aucun asset antérieur supprimé ; 3 032 assets du code courant comparés au contenu de l’APK. Ressources compilées inchangées. Le nouveau module est ajouté ; app.js, bank-import.js et folder-scan.js sont les seuls anciens assets modifiés.

Fichier : `Pupitre-Cinematic-3.25.1-test.apk`, **307882004 octets**.
SHA-256 : `69f1885fb93ce4395938906596339478ce4601c29d2fe7e7321900795860b9e5`.
Certificat SHA-256 : `74c6e91a80cf86097a1ceee8f7c81fd9a740cff792d9e9e713881cb804a88a54`.

## Installer et essayer Violin Experiments

1. Installer par-dessus la version actuelle, **sans désinstaller ni effacer les données**.
2. Ouvrir Banques de sons → Instruments externes → **Violin Experiments**.
3. Choisir le ZIP ou DSLibrary original, choisir un preset, lire les avertissements affichés et installer cet instrument.
4. Vérifier plusieurs notes et nuances, puis fermer et rouvrir l’application. Exporter le diagnostic et le message exact en cas d’échec.

Cette fiche existante utilise la conversion statique explicite : effets, modulations, bindings et commande Experimental/CC1 du lecteur Decent ne sont pas reproduits. L’import général utilise le lecteur strict et refuse ces fonctions plutôt que de les effacer silencieusement. La suppression du blocage de taille ne constitue donc pas une prise en charge intégrale du moteur Decent Sampler.

**Limites restantes :** 128 Mio par échantillon ; stockage disponible ; WAV/FLAC pris en charge (AIFF PCM converti sans perte dans l’import général) ; sous-ensemble XML compatible. Les anciennes installations sont conservées, sans réécriture de leurs identifiants. La compatibilité de la banque réelle, le sélecteur Android, la mémoire réelle et les performances de la Tab S8 Ultra restent à vérifier sur l’appareil.

Les sources compactes se restaurent depuis cette APK exacte ; voir `README-3.25.1.md`. Le rapport audio de la 3.25.0 est conservé dans les sources et reste la référence pour les corrections antérieures.
