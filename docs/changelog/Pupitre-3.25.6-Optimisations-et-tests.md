# Pupitre Cinematic 3.25.6 test

Installer l’APK en mise à jour de la 3.25.5. Identifiant fr.pupitre.atelier.cinematic, code 94, même certificat de test. Conserver les données de l’application.

Le diagnostic de la précédente version sur tablette rapportait 41 sous-alimentations de sortie WebView. Cette livraison cible le coût du chargement des banques et du traitement des crêtes. La mesure du gain sur tablette reste à effectuer.

- Les WAV PCM entiers utilisent une boucle de conversion spécialisée selon la profondeur du fichier. Les contrôles pour les WAV flottants restent actifs.
- Les canaux stéréo partagent le calcul des coefficients de fondu pour les boucles. La mémoire conserve les échantillons en Float32.
- Après un premier échec de lecture du cache persistant, le chargement complet poursuit la lecture de la source sans répéter cette consultation. Pendant la lecture ou une note active, les nouvelles écritures facultatives de cache sont ignorées. Les écritures déjà commencées peuvent se terminer. Un son chargé uniquement pendant la lecture pourra nécessiter un nouveau décodage au prochain démarrage.
- Le limiteur avec détection inter-échantillons calcule une borne à partir des deux canaux, de son historique et de la somme des valeurs absolues des coefficients de chaque filtre. Si cette borne garantit que le gain demandé vaut un, le processeur évite les interpolations correspondantes. L’historique, le retard et les enveloppes continuent d’évoluer à chaque échantillon.

## Vérifications sur ordinateur

| Essai | 3.25.5 | 3.25.6 |
|---|---:|---:|
| Décodage de Aggressive Bows G3, médiane de 10 passages chronométrés | 9,73 ms | 4,33 ms |
| Décodage de Ex. Aggressive Bows G3 | 8,30 ms | 3,28 ms |
| Décodage de A Bit Roomy 2 | 3,50 ms | 1,38 ms |
| Consultations infructueuses du cache, trois sons de violoncelle à froid | 6 | 3 |
| Limiteur, 2 000 blocs, durée cumulée des appels sur ce scénario | 464 ms | 288 ms |

Les trois WAV réels et les deux formes de fondu testées donnent exactement les mêmes bits Float32 pour chaque canal. Les deux sorties du limiteur et sa réduction de gain concordent sur 256 000 trames avec alternance de niveaux, crêtes, silence, changements de plafond et activation du mode inter-échantillons. Les chronométrages isolent ces fonctions et dépendent de la machine.

104 tests Node réussis et 25 scénarios Chromium réussis pour le cache, les violoncelles, Mark et Slinky. Le rendu de violoncelle utilise la référence 3.25.5 obtenue sous le même Chromium 133. L’ancienne empreinte historique obtenue dans un autre environnement différait déjà sur la version témoin. Les tests Mark utilisent la paire G3 et la réponse de salle fournies. Le test Slinky utilise le SFZ fourni et des sons générés aux dimensions prévues. Les WAV originaux Slinky restent à écouter sur tablette.

Contrôle des deux APK par comparaison du contenu décompressé. Tous les médias, fichiers de polices, ressources et classes natives ont la même empreinte de contenu. Les différences sont limitées au manifeste de version et aux huit fichiers JavaScript indiqués dans reports/356-integrity.json. Signature et alignement vérifiés.

SHA-256 APK : c58d7de810861163af36958afeb0f721e47ac93750207eb819a5d2406863204a

## Essai sur la Tab S8 Ultra

Rejouer le passage qui grésillait sur les haut-parleurs pendant environ 90 secondes, avec les mêmes instruments, effets et volume. Aussitôt après, ouvrir Réglages, Diagnostic audio et mémoire de la tablette, puis exporter le JSON. Vérifier l’écoute et comparer les interruptions rapportées par unité de temps. Les essais de cette livraison ont été effectués sur ordinateur.

## Sources

L’archive de reprise contient les sources de la 3.25.6, les tests et les mesures. Pour rétablir les médias volumineux, extraire les entrées assets/ de l’APK 3.25.6 dans app/src/main/. Les scripts de compilation sont dans tools/cinematic/. Le script release-356.py prend en argument l’APK 3.25.5 vérifiée et utilise BUILD_TOOLS pour signer la mise à jour.
