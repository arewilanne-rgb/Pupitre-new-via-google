# Pupitre 3.25.0 — Stabilité audio : corrections et vérifications

Cible : **Samsung Galaxy Tab S8 Ultra, 8 Go de RAM**, sans hypothèse de 12 Go. APK Cinematic versionCode 88, sources correspondantes, mesures et procédure de vérification. Les causes ci-dessous sont reproduites dans le moteur réel en navigateur. Leur contribution précise aux coupures entendues sur votre tablette reste à confirmer : **aucun essai physique ni émulateur Android n’a été effectué**.

## Version de départ et moteur

Dernière livraison retrouvée : **3.24.1**, versionCode 87. APK SHA-256 `2077de319ce563ef12dc0df09da769fd924d060af06605dbac81867129b7b0e0` ; sources ZIP SHA-256 `1ad90dc6a969822c7fd36f1151e7a85a0323b0393e30678c415a62564f516f18`. Les sources archivées des assets ont été comparées aux mêmes entrées de l’APK ; CRC et empreintes contrôlés. L’arbre de référence est conservé séparément, sans modification. Preuve : `reports/saturation-baseline-provenance.json`.

Pupitre utilise Web Audio dans une WebView Android : modules JavaScript, buffers échantillonnés, lecteurs FLAC segmentés, convolutions, AudioWorklets et rendu OfflineAudioContext. Le Java enveloppe l’application et l’accès aux fichiers. Il ne s’agit pas d’un hôte natif universel VST.

Les optimisations précédentes restent présentes : caches/ordonnancement 3.23.0, décodages partagés et destruction de worklets 3.23.1, préparation des tenues 3.23.2, suivi/récupération d’horloge 3.23.3, imports 3.24.0 et catalogue 3.24.1. Une réinitialisation de sortie n’est pas présentée comme une correction de la charge de calcul.

Le diagnostic utilisateur disponible date du 4 novembre 2026 et concerne la **3.23.2**. Son analyse archivée (`output-diagnostic-analysis.json`) observe 224 points, 72 voix au pic, 13,4 ms de retard UI maximal dans la fenêtre, aucun événement manqué ni erreur de bloc signalé dans cette capture. L’horloge audio avance toutefois plus vite que le temps réel par moments : ratio final sur environ cinq secondes de 1,783×. Ce constat ne donne ni cause matérielle ni nombre de décrochages du périphérique. Le maximum de programmateur de 353,4 ms était cumulatif, pas un pic prouvé dans cette même fenêtre. D’où de nouveaux scénarios ciblés au lieu d’une conclusion tirée du seul ancien rapport.

## Reproduction avant/après

Linux/Chromium, mêmes fichiers et scénarios, essais audio exécutés en série. Le banc applique un ralentissement CDP ×6 au fil principal. **Les workers peuvent ne pas subir le même ralentissement : ce banc mesure surtout la disponibilité de l’interface, pas un pourcentage de CPU gagné sur Android.** Il ne reproduit ni la RAM disponible ni la chauffe de la tablette.

| Mesure, scénario identique | 3.24.1 avant | 3.25.0 après |
|---|---:|---:|
| 128 sélections + keyswitches, médiane (15 lots ; banque de 20 000 zones) | 372.6 ms | 4.6 ms |
| Même mesure, p95 / maximum | 439.9 / 491.6 ms | 8.7 / 50.1 ms |
| Enregistrement initial de la banque, une observation | 0.9 ms | 99.7 ms |
| Première recherche, une observation | 4.5 ms | 7.6 ms |
| Timer UI pendant quatre salles métalliques froides, médiane / p95 | 5.1 / 335.1 ms | 5.0 / 7.5 ms |
| Même timer UI, p99 / maximum | 335.1 / 574.4 ms | 15.4 / 20.2 ms |
| Préparation par salle, médiane / maximum (quatre salles) | 281.0 / 573.1 ms | 144.0 / 225.1 ms |
| Fichiers lus pour un préchargement abandonné, 30 prévus | 30 | 2 |
| Bus d’écoute restant après 16 notes terminées ; zéro voix dans les deux versions | 16 | 0 |

Il s’agit de statistiques descriptives d’une exécution comparée, pas d’une garantie de latence. Le banc utilise `floor((n−1)×p)` pour ses percentiles ; le diagnostic utilise le rang `ceil(n×p)−1`. Quatre salles ne suffisent pas à estimer un percentile de population, d’où médiane et maximum pour leur durée. Le timer nominal de 5 ms reste inclus dans les intervalles affichés ; son nombre d’observations diffère entre versions parce que le fil principal est libéré plus souvent.

L’indexation **augmente le coût initial d’enregistrement de banque**, déplacé hors du déclenchement des notes. Les 15 lots incluent la constitution initiale de candidats et le JIT. Les deux versions sélectionnent exactement 300 000 références de zones. Le nombre de lectures abandonnées est mesuré après annulation à 25 ms ; on ne le transforme pas en latence physique.

## Causes confirmées et corrections

| Cause / fichiers | Preuve et expérience | Correction |
|---|---|---|
| Calcul des réponses de salle sur le fil principal : `fx.js`, `audio.js`, `daw/engine.js` | Quatre réponses métalliques froides bloquent le timer UI de l’ancienne version ; comparaison PCM des générateurs | Algorithmes inchangés dans `room-ir-data.js`, worker `room-ir-worker.js`, client `room-ir-client.js`. Un calcul actif, partage des demandes identiques, transfert des tableaux calculés. Préparation avant raccordement des salles, garde de génération contre les réglages périmés. Repli coopératif exact sans worker. |
| Parcours de toute une banque au déclenchement : `samples.js` | Banque synthétique 20 000 zones, 15 lots de 128 notes ; sélection vérifiée sur ordre, recouvrements, articulations, vélocités et RR | `region-index.js` prépare identifiants, articulations, keyswitches et arbre d’intervalles à l’enregistrement. Candidats en cache LRU : 131 072 références et 256 clés au maximum par banque. Aucun changement des prises ou des couches choisies. |
| Préchargements obsolètes poursuivis : `samples.js`, `audio.js`, `daw/engine.js`, `audio-jobs.js` | 30 lectures avant contre deux après annulation. Douze sélections rapides : quatre lectures, huit travaux obsolètes évités et demande de premier plan préservée | Annulation par préparation/écoute, arrêt des producteurs, vérification de toutes les demandes partagées avant lecture. Pins de la partition séparés de l’écoute temporaire. Une lecture déjà commencée peut finir sans annuler un son encore demandé. |
| Bus d’écoute anonymes oubliés : `audio.js` | Après 16 notes réellement terminées, 16 bus restent avant contre zéro après | Libération à partir des bus réels et paramètres de piste ; attente des voix principales/auxiliaires et des queues d’inserts. Une minuterie de retrait par bus, annulée à la réutilisation/changement de contexte. `effect-tail.js` reprend les estimations de queue existantes à l’export. Les envois vers les salles partagées continuent leur queue. |

Un petit cache d’états de pistes gelées du DAW conservait aussi les identifiants des anciens projets. `daw/engine.js` retire désormais les entrées des pistes absentes. Les 20 changements de projet vérifient que ce cache reste à quatre entrées pour quatre pistes. Son coût CPU n’est pas établi ; il n’est pas présenté comme la cause principale des coupures.

La copie finale d’une réponse dans un AudioBuffer reste nécessaire. Les workers évitent le calcul long sur le fil d’interface et transfèrent leurs tableaux ; ils ne convertissent pas les samples. Aucun plafond de voix ou paramètre sonore n’a été abaissé pour obtenir ces résultats.

## Audit du reste de la chaîne

| Zone inspectée | Preuve disponible | Expérience / point restant |
|---|---|---|
| Décodages, lectures concurrentes, doublons (`samples.js`, `stream-samples.js`) | Six alias natifs partagent un seul décodage et le même buffer ; au plus deux chargements/décodages actifs | Tests FLAC16/24, alias, remplacement pendant lecture et CRC. Des banques personnelles non fournies peuvent révéler d’autres cas. |
| Boucles et transitions (`performance-buffer.js`, `performance-voice.js`, `recorded-legato.js`) | Préparation des tenues déjà déportée ; aucune nouvelle boucle synchrone pendant les notes chaudes testées | Rendus legato/aigus, seize tenues froides et accord natif. La sélection spécialisée du legato enregistré est conservée ; son coût n’est pas assimilé au banc des banques mappées. |
| Processeurs après retrait (`fxrack.js`, `fx-studio.js`, `dsp-dispose.js`) | 90 effets Studio retirés : 90 messages dispose et ports fermés ; autre test de 120 effets retirés, six processeurs réels contrôlés | Tests de cycle de vie et décompte des racks suivis ; aucune API générale ne donne toutes les connexions natives internes. |
| Caches et gros buffers | Budgets existants préservés : 384 Mio d’échantillons, 96 Mio de tenues, 32 Mio de blocs ; réponses et index limités | Les sons épinglés peuvent dépasser le budget d’échantillons, avec `overBudget` visible. Ces budgets ne bornent pas toute la mémoire native/RSS Android. |
| Files de travaux | Deux échantillons, deux blocs, une tenue et une réponse de salle actifs au maximum ; deux travaux soumis à la fois par producteur | Les producteurs abandonnés s’arrêtent. La classe générique n’a pas de plafond absolu de longueur pour toutes les demandes utiles ; cette limite reste explicite. Aucune note utile n’est rejetée silencieusement. |
| UI, sauvegardes, analyses (`state.js`, `diagnostics.js`, `playback-health.js`) | Regroupement/idle de sauvegarde existant conservé ; sérialisation et écriture locale chronométrées ; suivi UI à 250 ms | Modifications pendant lecture, sauvegarde/réouverture et export testés. Le coût d’un gros projet personnel indisponible n’est pas déterminé. |
| Sorties et reprises (`audio-clock-health.js`, `audio.js`, Java) | Horloge normale, dérive injectée ×1,8, timeout de reprise, route et réparation manuelle testés | Reprise Android, Bluetooth, veille et chauffe à tester physiquement. Le mécanisme de récupération existant n’est pas une preuve de résolution matérielle. |
| Démarrage à froid | Préparations de banque et salle mesurées ; timings dédiés | La première réverbération commune et certains chemins compatibles/offline restent synchrones. Leur suppression complète n’est pas revendiquée. |

## Mesures disponibles dans le diagnostic v4

Au plus 48 catégories et 256 durées par catégorie : `cumulative` distingue nombre/erreurs/somme/maximum de session ; `recent` donne fenêtre de 60 secondes, nombre retenu, médiane, p95, p99, maximum et indicateur de troncature. Il s’agit des dernières observations conservées, pas d’un profil CPU exhaustif.

Les étapes suivies sont attente/exécution des files, lectures, décodage natif, préparation de tenues/salles, indexation, intervalles/durée des ticks, retard d’événement, sérialisation et écriture locale. Les tâches longues du fil principal sont observées via PerformanceObserver lorsqu’il est disponible. Événement tardif : plus de 2 ms ; dépassé et abandonné : plus de 150 ms, comportement antérieur conservé. Les retards de chargement ou de bloc sont distincts.

La fenêtre récente expose des deltas dans le même contexte, progression horloge audio/temps réel, buffers/caches/travaux et graphe suivi : voix, sources enregistrées attendant onended (programmées ou en cours), bus, inserts, oscillateurs de pupitre, salles et minuteries de retrait. Les anciens compteurs de créations ne sont pas confondus avec les ressources présentes. Le décompte des inserts ne prétend pas compter chaque processeur/nœud natif ; les connexions internes restent non mesurées.

Les tailles de buffers ne donnent pas la RAM totale. Les octets temporaires suivent les tailles des fichiers engagés, pas les allocations réelles du heap. Le heap JS optionnel reste séparé du moteur audio natif ; les objets partagés ne doivent pas être comptés deux fois. Aucun pourcentage CPU, latence touche/haut-parleur ou compteur de décrochages matériels n’est inventé.

## Préservation sonore et des données

**2860 fichiers audio et 2863 entrées avec métadonnées sont identiques octet par octet.** Presets historiques/Studio, ambiances, catalogues de jeu, paramètres artistiques, code Java et ressources Android compilées contrôlés inchangés. Aucun élément préexistant de l’APK retiré, aucun nettoyage des quatre éléments protégés. Plafond global adaptatif de 72/128 voix et plafond par piste de 24 voix conservés. Aucune diminution de fréquence, précision, nuances, articulations, prises alternées ou qualité d’effet.

Les IR communes et les cinq familles de salles testées sont identiques en Float32 aux algorithmes 3.24.1 à 44,1 et 48 kHz, worker réel et repli compris. Les rendus de violons liés et aigus et un test de convolution contrôlée sont comparés séparément du rendu de la chaîne complète. Les écarts effectivement observés sont publiés ci-dessous ; une queue non nulle est vérifiée. Le seuil de comparaison de la chaîne complète est 2×10⁻⁵ en crête (inférieur à un pas PCM16) et 10⁻⁶ RMS. Cela définit le contrôle numérique, sans diminuer la précision de l’application.

| Rendu complet natif | Écart maximal | RMS | Répétition avant / après, maximum |
|---|---:|---:|---:|
| native-legato | 0 | 0 | 0 / 0 |
| high-register | 0 | 0 | 0 / 0 |
| room-tail | 1.2e-06 | 5.2e-08 | 1.2e-06 / 8.08e-07 |
 Un essai initial au piano montrait des écarts minuscules, jusqu’à 4,6×10⁻⁷ en crête et environ 2×10⁻⁸ RMS ; son origine exacte n’est pas établie et ce test n’est pas présenté comme un contrôle à écart nul. La comparaison finale utilise les banques natives à paramètres et aléa fixés et répète le rendu de réverbération dans chaque version. Dans l’exécution finale, l’écart de réverbération avant/après est égal à celui de deux rendus successifs de la version d’origine. Il est donc compatible avec la variabilité du rendu complet et ne permet pas d’attribuer cet écart à la correction. La convolution isolée et ses IR restent identiques ; l’origine interne exacte de cette variabilité n’est pas identifiée. Ils ne sont pas présentés comme une identité bit à bit du rendu complet. Aucun écart n’a été trouvé dans les données d’IR elles-mêmes. Ces vérifications numériques ne remplacent pas une écoute de la sortie physique.

Le test de retrait conserve le bus après la fin de la voix pendant la queue d’effet, puis vérifie sa libération. Le gel réversible, le bundle de projet et le dégel conservent l’asset rendu et la note MIDI originale. Même paquet et même certificat pour la mise à jour, sans suppression/migration ajoutée des données personnelles ; leur présence réelle sur l’appareil devra être contrôlée après installation.

## Tests exécutés et durée

**96 tests unitaires réussis, 90 scénarios navigateur réussis et 126 modules JS vérifiés** pour syntaxe/imports. Les benchmarks sont comptés séparément, sans gonfler ce total.

| Rapport courant dans `reports/` | Résultat |
|---|---:|
| `saturation-browser-final.json` | 9/9 |
| `saturation-projects.json` | 3/3 |
| `stability-browser.json` | 10/10 |
| `dropouts-browser.json` | 6/6 |
| `output-browser.json` | 8/8 |
| `effects-browser.json` | 13/13 |
| `violin-fixes-browser.json` | 7/7 |
| `external-tests.json` | 23/23 |
| `decent-tests.json` | 10/10 |
| `saturation-endurance.json (scénario de durée uniquement)` | 1/1 |

Endurance : **301.8 secondes réelles, 50 changements de piste/effet**, maximum un bus et un insert de piste. Fin : zéro bus, insert de piste, oscillateur de pupitre et voix ; les éventuelles zones communes de scène restent volontairement en cache (leur nombre est indiqué dans les observations). Ce test de cinq minutes ne prouve pas une absence de fuite après plusieurs heures ou sous pression mémoire Android.

Sur les dix dernières observations :

| Buffers suivis, octets | Minimum | Maximum |
|---|---:|---:|
| Buffers d’échantillons suivis | 952,552 | 952,552 |
| Boucles de tenue suivies | 0 | 0 |
| Blocs FLAC suivis | 0 | 0 |
| IR préparées de ce contexte | 853,776 | 853,776 |

Observations complètes : `saturation-endurance.json`. Ce fichier conserve aussi les tentatives préliminaires, dont le contrôle initial trop strict de chaîne complète a échoué ; seule sa ligne de durée est retenue dans le tableau de tests. Les contrôles audio finaux et leurs seuils explicites sont dans `saturation-browser-final.json`. Les 20 projets avec quatre instruments et effets reviennent à zéro bus/insert de piste/voix/minuterie après arrêt et libération. La chaîne de mastering globale et les zones de scène configurées restent présentes ; elles ne sont pas assimilées à une fuite. Retards de programmation observés pendant ce scénario : 0 ; événements dépassés de 150 ms : 0.

Accord natif : **32 voix sur deux pistes**, 16 par piste pour respecter le plafond de 24, préparation froide 960.0 ms puis chaude 0.5 ms, zéro note manquée/son tardif et zéro nouveau calcul de tenue synchrone dans cette observation. Ce sont des temps de préparation, pas des latences physiques. Autre test : 32 voix FLAC progressives partagent une minuterie, se terminent toutes et ne produisent aucun retard logiciel de bloc dans le scénario testé.

La première exécution des contrôles d’horloge a rencontré une horloge lente et un timeout non déclenché. Après reprise isolée, les huit contrôles passent ; le journal initial est conservé. Une attente de test encore sur diagnostic v3 a été mise à jour en v4, sans modifier la logique de récupération. Cette variabilité du banc interdit de déduire une fiabilité matérielle absolue. Les essais sont Linux/Chromium ; aucun test de tablette, émulateur Android, sélecteur de fichiers Android ni mesure thermique. Les banques commerciales et projets personnels non fournis ne sont pas validés.

Une maintenance de l’environnement a supprimé un premier arbre de travail avant sa livraison. Il a été restauré depuis les sources/APK vérifiées ; les résultats réexécutés ci-dessus et l’APK reconstruite servent de preuve finale. Les anciens journaux restent historiques.

## APK et sources correspondantes

`Pupitre-Cinematic-3.25.0-test.apk`, 307886024 octets, SHA-256 **`65209df5454b2501a166980e35461619ac4528b4c88c58e980c85cc30c567e3e`**. Paquet `fr.pupitre.atelier.cinematic`, versionCode 88. Signature/CRC/alignement vérifiés ; 3031 assets courants comparés aux entrées de l’APK. Six sources Java vérifiées contre le bytecode de référence réutilisé. Cette livraison reconditionne le frontal ; Gradle et la compilation native complète n’ont pas été relancés.

Le ZIP contient le code, les tests, les preuves et l’outil de restauration des sons depuis **cette APK vérifiée**, sans conversion. Il reste sous 30 Mo en omettant les gros médias dupliqués et builds. Procédure exacte : `README-3.25.0.md`. La liste des suites ci-dessus identifie les rapports actuels ; les autres restent historiques.

## Vérifier sur la Tab S8 Ultra 8 Go

1. Installer **par-dessus**, sans désinstaller ni effacer les données. Vérifier version, projets, presets et réglages personnels.
2. Rejouer le même passage problématique à froid, puis après préparation, mêmes instruments/effets/sortie. Inclure accords denses, notes rapides, violons liés et aigus.
3. Pendant 10–15 minutes, changer projets/instruments/presets/effets, modifier des réglages en lecture, arrêter/reprendre et passer en arrière-plan. Écouter les queues. Tester ensuite séparément haut-parleurs, casque et Bluetooth.
4. Exporter le Diagnostic audio v4 **pendant un incident**, puis après arrêt ; noter projet, passage, geste et sortie. Il permet de distinguer fil d’interface bloqué, échantillon chargé tard, programmation tardive et horloge anormale.

Le seuil réel de capacité de cette tablette **n’est pas mesuré**. Au-delà de ses capacités, le gel réversible de piste existant et la préparation préalable offrent une solution explicite conservant le résultat sonore. Aucun gel automatique, hausse de tampon, réduction de voix ou mode dégradé silencieux n’a été ajouté. La validation sur l’appareil et une session plus longue restent nécessaires avant de déclarer les coupures résolues.
