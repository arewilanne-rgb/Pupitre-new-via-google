# Pupitre 3.25.4 — Réutiliser les sons préparés

VersionCode **92**, base livrée **3.25.3** et reprise du checkpoint **3.25.4** non validé. Cible : **Galaxy Tab S8 Ultra, 8 Go de RAM**.

Installer `Pupitre-Cinematic-3.25.4-test.apk` **par-dessus Pupitre Cinematic, sans désinstaller ni effacer ses données**. Même paquet et même certificat de test. Les banques déjà installées ne nécessitent pas de réimportation. Le premier chargement d’un son prépare le cache ; il peut donc encore demander du temps.

## Diagnostic et correction

La 3.25.3 supprimait tous les tampons complets après les rendus/exports. Leur réutilisation reposait ensuite sur des références faibles, que le navigateur peut libérer. Un nouvel assemblage de tous les blocs devenait alors nécessaire, même avec une banque déjà installée. L’ouverture du clavier ou de l’éditeur appelle de nouveau la préparation ; cet appel seul ne signifie pas que le son est retéléchargé.

Le checkpoint avait commencé un cache PCM sur disque, mais excluait les anciennes régions sans `frames`. C’est notamment le cas des violoncelles natifs testés. Il abandonnait aussi une écriture dès qu’une autre était active et consultait le cache trop tard pour éviter certaines lectures de source.

La 3.25.4 finalise ce travail :

- Conservation des tampons complets récemment utilisés, avec une limite de **128 Mio** dans le budget PCM existant de **384 Mio**. Les règles historiques concernant les sons épinglés par un morceau restent applicables ; 384 Mio n’est pas une limite de RAM totale de l’application.
- Cache PCM persistant optionnel de **128 Mio**, propre à ces données jetables. Il accepte les régions natives sans nombre de trames lorsque leur empreinte, leur fréquence et leurs canaux sont connus. Aucune métadonnée de banque n’est réécrite.
- À la réouverture, consultation de ce cache avant la lecture/décompression de la source complète. Vérification de la longueur, des canaux, de la fréquence et de l’intégrité des bits Float32.
- Écritures sérialisées et dédupliquées ; file d’attente bornée à **32 Mio**, entrée limitée à **32 Mio**. Une file pleine peut laisser un son à préparer de nouveau plus tard. Les anciens sons sont évincés selon leur utilisation récente.
- En cas de cache absent, corrompu, saturé ou indisponible, retour au chargement normal. Les fichiers originaux, projets et presets ne sont jamais supprimés par ce cache.

Cette correction cible les chargements de sons natifs et les reconstructions après rendu. Elle ne supprime pas toute préparation au démarrage : les limites de cache, les très gros sons, les banques historiques sans empreinte exploitable et les calculs de boucles/effets peuvent encore nécessiter du travail. Les libellés exacts « VC / Arco / Arco simple » de l’installation personnelle n’ont pas été associés à un diagnostic précis ; leur parcours sur la tablette reste à contrôler.

## Mesures et tests réellement effectués

**Linux / Chromium Web Audio uniquement. Aucun essai sur tablette physique ni émulateur Android.** Comparaison avec les fichiers `samples.js` et `audio.js` extraits de l’APK 3.25.3 exacte.

Trois sons tenus réels de `Pupitre-Cinematic-Violoncelles-FLAC.zip`, stéréo 44,1 kHz / 24 bits, régions historiques sans `frames`. Le test utilise un petit pack contenant uniquement ces trois sons : il ne prétend pas tester les 155 régions de la banque complète.

| Contrôle | Avant | Après |
|---|---:|---:|
| Tampons complets conservés après libération de fin de rendu | 0/3 | 3/3 |
| Nouveaux assemblages après collecte mémoire puis cinq séries de préparation | 3 | 0 |
| Blocs FLAC décodés après rechargement de la page | 30 | 0 |
| Préparation des trois sons après rechargement, un passage sur ordinateur | 164,8 ms | 114,7 ms |
| Bits PCM et rendu audio comparables | Référence | Identiques |

Les temps incluent les contrôles d’intégrité et la mesure dans le navigateur. Il s’agit de passages uniques de bureau, pas d’un benchmark Android ni d’une promesse sur le temps de démarrage de toute l’application. Le redémarrage testé est un rechargement de page avec IndexedDB conservé, sans mémoire JavaScript de la page précédente ; le recyclage du processus Android n’a pas été testé.

Le rendu de contrôle, sans effets ni variation, est non silencieux et possède exactement la même empreinte Float32 avant/après : `45de6415f3e46bcac3a01a8fd666902f6e520f3ae6b67f984b633d7c6181933b`. Les trois PCM sources ont aussi été comparés bit à bit. Ce contrôle ciblé ne remplace pas une écoute sur tablette.

**48 scénarios navigateur réussis** : réutilisation/redémarrage/rendu (4), cache (5), imports Decent (10), instruments externes (23), Violin Experiments statique (6). Les tests du cache couvrent les écritures simultanées, les doublons, l’intégrité corrompue, le stockage indisponible, la saturation de file et l’éviction effective au plafond de 128 Mio. Les sons utilisés pour les tests d’import Mark sont générés, avec le vrai DSPRESET ; ce ne sont pas les enregistrements complets Mark.

**96/96 tests unitaires**, **129 modules** vérifiés. Test de ressources : **20 cycles, 320 notes**, zéro bus/voix/référence de polyphonie restant à la fin, aucune erreur de page. Ces compteurs logiciels ne mesurent pas tous les nœuds natifs ni les décrochages matériels.

Rapports courants : `reports/reload-3.25.4-summary.json`, `reload-before.json`, `reload-after.json`, `pcm-store-3.25.4.json`, journaux `*-3.25.4.log`, `delivery-3.25.4-verification.json`. Les rapports plus anciens conservent leur portée historique.

## Préservation et APK

**2 863 fichiers audio/métadonnées embarqués identiques** à la 3.25.3 ; aucun asset supprimé. `audio.js`, `instruments.js`, DEX et ressources natives compilées identiques. Les quatre éléments protégés sont conservés : **libellé HD, secours historiques, Synthèse légère, banques de legato expérimentales**. Aucun changement des formats ou du stockage des projets et presets. La nouvelle mémoire PCM est distincte des banques et ne change ni leur résolution ni leurs réglages sonores.

Compilation native complète, signature, paquet/version, CRC ZIP, alignement et correspondance des **3 034 assets** avec les sources vérifiés. Six sources Java vérifiées.

- APK : `Pupitre-Cinematic-3.25.4-test.apk`, **307 886 268 octets**.
- SHA-256 : `324cd76e61cb01e9a157915f45801ad9ed7c701eff80002a93d2bb34fa2fe046`.
- Certificat SHA-256 : `74c6e91a80cf86097a1ceee8f7c81fd9a740cff792d9e9e713881cb804a88a54`.

## Vérification sur la tablette et suite conservée

Après installation sans désinstallation : ouvrir le même projet, jouer les sons VC/Arco/Arco simple, fermer puis rouvrir leur clavier/éditeur, faire un export court, revenir au clavier, puis fermer et relancer l’application. Comparer la première préparation à la suivante. Le cache devient utile après une première utilisation réussie ; aucun remplissage intégral des banques n’est lancé.

Les imports statiques de Mark et les correctifs de taille sont conservés. **Boucles avec fondu, effets Decent et mélange progressif CC1 de Mark ne sont pas inclus dans cette livraison.** Les trois WAV/IR déjà fournis restent disponibles pour poursuivre ce chantier ; il n’est pas nécessaire de les transmettre de nouveau. La banque complète n’est pas disponible ici pour une validation exhaustive.

**Slinky reste en attente de reproduction sur son SFZ réel** ; aucune correction de son erreur « Découpe d’échantillon invalide » n’est revendiquée ici.

Sources compactes : restaurer les médias sans conversion depuis cette APK exacte avant de recompiler, voir `README-3.25.4.md`.
