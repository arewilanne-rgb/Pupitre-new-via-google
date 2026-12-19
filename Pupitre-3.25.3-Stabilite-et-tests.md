# Pupitre 3.25.3 — Violin Experiments : compatibilité statique vérifiée

**Base 3.25.2**, versionCode **91**, Galaxy Tab S8 Ultra **8 Go**. Paquet et signature de test conservés. Cette version ajoute un mode statique explicite ; **elle ne reproduit pas encore les boucles avec fondu, les effets Decent ni le mélange progressif CC1**. Ces fonctions sont techniquement réalisables dans Pupitre, mais leur réalisation et leur validation complète nécessitent la banque utilisateur avec WAV et IR. Aucune équivalence sonore intégrale n’est annoncée.

## Diagnostic sur le vrai preset

Le fichier fourni fait **83 347 octets**, comporte **476 échantillons, 16 groupes et huit articulations**. Chaque articulation possède une couche naturelle et une couche expérimentale enregistrée. Le menu Decent active les groupes par tags ; le bouton Experimental (CC1) applique les courbes `naturel = 1 − x` et `expérimental = x`. CC11 pilote le volume. Le lecteur strict bloque sur `effects`. L’ancien import dédié, même après retrait explicite des effets, bloque ensuite sur `loopCrossfade`. Ces deux échecs ont été reproduits à partir de ce fichier exact.

Retirer seulement l’interface ne suffit donc pas : toutes les articulations/couches pourraient être jouées ensemble et les boucles seraient mal interprétées. Les effets déclarés sont un lowpass, une convolution avec `IRs/A Bit Roomy 2.wav` et une réverbération. Les enregistrements WAV et les IR ne sont pas contenus dans le DSPRESET et n’ont pas été reçus.

## Ce qui fonctionne dans cette livraison

Un nouveau menu propose **16 variantes séparées**, huit articulations × Naturel / Expérimental enregistré. L’utilisateur doit choisir une variante avant l’installation ; le bouton est masqué en l’absence de choix. Le nom importé distingue l’articulation, la couche et la durée finie. Un changement de variante qui échoue invalide la sélection précédente.

Seules les régions du groupe choisi sont copiées. Notes, nuances, volumes, prises alternées et décalages sont conservés ; tous les WAV de ce groupe sont gardés, sans réduction ni normalisation. Les deux couches ne sont pas mélangées arbitrairement. Le mode n’est activé que pour l’empreinte normalisée du preset réellement fourni ; les révisions inconnues ne sont pas converties silencieusement.

**Différences acceptées explicitement dans l’écran avant installation :** lecture à durée finie des WAV, arrêt au relâchement ou à la fin du son ; les 58 régions bouclées des variantes concernées perdent leur maintien infini dans ce mode ; effets Decent, interface, CC1 et CC11 du preset non exécutés. La couche « Expérimental enregistré » utilise ses propres WAV ; elle ne signifie pas que le contrôleur progressif Experimental est reproduit. Le rendu peut donc différer du lecteur Decent original.

Le scan général reste strict et indique le chemin de cet import dédié. Il n’installe aucune conversion approximative en arrière-plan. Le rapport de scan annonce désormais la bonne version, au lieu du libellé figé 3.19.0.

## Essais réalisés sur ordinateur

**Linux / Chromium Web Audio uniquement. Aucun test sur tablette physique ni émulateur Android.**

| Contrôle | Résultat |
|---|---|
| XML original | Échecs strict `effects` et ancien dédié `loopCrossfade` reproduits |
| Analyse des 16 variantes | 476 régions et chemins conservés au total, un seul groupe par variante |
| Installations avec WAV générés distincts | 16 variantes, 476 régions, une lecture de fichier simultanée au maximum |
| Conservation des fichiers générés | Comparaison exacte des octets après stockage, aucune conversion |
| Redémarrage | 16 banques relues, 16 noms distincts |
| Projet / lecture synthétique de contrôle | Pizzicato expérimental : décalage 2 500 trames et gain 10 dB conservés, projet sauvegardé/réouvert, rendu fini non silencieux |
| Interface réelle | Choix obligatoire, avertissements, import par sélecteur ZIP, installation, échec d’un fichier manquant : ancienne sélection désactivée |
| Fichier différent du preset reconnu | Pas de conversion automatique |
| Régressions Decent | 10/10 |
| Instruments externes | 23/23 |
| Grosses banques Decent | 6/6, dont dossier réel 408 Mio / 51 WAV et ZIP sparse 600 Mio |
| Tests unitaires | 96/96 |
| Syntaxe et imports | 128 modules |

Soit **45 scénarios navigateur** de cette livraison. Le dossier 408 Mio réalise réellement les écritures ; le ZIP sparse de 600 Mio vérifie l’accès par tranches, pas 600 Mio d’audio distinct. Le test du preset Mark utilise les vraies cartographies mais des WAV générés : il ne valide ni les sons réels, ni leurs durées, ni les performances de la banque d’origine sur Android. Le rendu d’une seule sélection Pizzicato de contrôle est testé ; il ne constitue pas une écoute exhaustive de 476 sons.

## Préservation et APK

Moteur `audio.js`, DEX, ressources compilées et **2 863 fichiers audio/métadonnées embarqués identiques** à la 3.25.2. Aucun ancien asset supprimé. Les corrections de ralentissements et de libération des ressources, les anciens violons et presets, les quatre éléments protégés (libellé HD, secours historiques, Synthèse légère, banques de legato expérimentales), les formats de projets et leur stockage restent inchangés. Aucune promesse de stabilité matérielle supplémentaire n’est tirée de ces essais d’import.

Compilation native complète, signature, CRC ZIP, alignement et correspondance des **3 033 assets** vérifiés. APK : `Pupitre-Cinematic-3.25.3-test.apk`, **307886188 octets**. SHA-256 : `ace13394100cea1e9ec1935003cd5b8d38450a4427a719823bf6b1c7bab7ce21`. Certificat : `74c6e91a80cf86097a1ceee8f7c81fd9a740cff792d9e9e713881cb804a88a54`.

## Utilisation et suite fidèle

Installer par-dessus sans désinstaller ni effacer les données. Ouvrir **Banques de sons → Instruments externes → Violin Experiments → Choisir le ZIP / DSLibrary d’origine → choisir une variante statique → Installer cette variante statique**. Le DSPRESET seul ne permet pas d’installer les sons.

Pour conserver les boucles avec fondu, ajouter les effets et le mélange progressif, il faut la banque complète avec les WAV, les dossiers `IRs` et le DSPRESET, en conservant les chemins. Le mélange et les boucles peuvent être implémentés ; la convolution peut utiliser l’IR source. L’équivalence exacte du filtre et de la réverbération, le comportement des contrôles et le coût temps réel devront être comparés et mesurés avant de les déclarer fidèles. **Slinky n’est pas corrigé ici : son SFZ n’a pas encore été fourni.**

Sources compactes : restauration des médias depuis cette APK exacte, sans conversion ; voir `README-3.25.3.md`. Les rapports 3.25.2 et antérieurs sont historiques. Le fichier `reports/mark-3.25.3-summary.json` répertorie les essais courants.
