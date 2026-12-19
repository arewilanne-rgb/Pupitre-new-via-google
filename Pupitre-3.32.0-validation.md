# Pupitre 3.32.0

Projet Android pour ARM64, code de version 194. Les changements portent sur la lecture, les imports, l’expression et l’écoute. Cette livraison contient les sources. Aucune modification n’a été faite sur la tablette.

## Ce qui change

| Domaine | Changement et portée |
| --- | --- |
| Notes coupées | Le lecteur disque peut garder huit demandes en attente par échantillon et quatre pages décodées. Deux curseurs distincts peuvent demander la suite de leur lecture sans écraser la demande précédente. Le réveil du lecteur utilise un sémaphore. Un bloc incomplet n’est plus publié comme un silence valide. Les deux lecteurs JavaScript acceptent les descripteurs du contexte natif qui les a préparés. |
| Charge du moteur | Le préchargement commence à 55 ms. Pour les prochaines ouvertures, il monte à 100 ms au-dessus de 60 % de charge estimée et jusqu’à 150 ms au-dessus de 85 %, après un dépassement du délai audio ou une lecture manquée. Il redescend après une période stable. Les prises déjà ouvertes conservent leur tampon. Le compresseur au repos évite de traiter du silence avant son premier signal. |
| Fins de notes | La sélection des voix à remplacer tient compte du niveau de l’enveloppe quand il est disponible. Les 90 premières millisecondes d’un échantillon de relâchement sont prioritaires. La polyphonie reste limitée et une note peut encore être écourtée si les ressources sont épuisées. |
| Diagnostic | Dans Réglages › Diagnostic audio et mémoire, consulter le préchargement, le dernier manque de données et la dernière interruption enregistrée. Le rapport inclut les 48 derniers relevés disponibles de chaque type. Plusieurs lectures manquées peuvent concerner une seule coupure, ou rester inaudibles. |
| Fidélité des banques | La calibration de secours des zones cartographiées sans gain précalculé examine la première seconde avec la même règle en mémoire et sur disque. Le seuil de détection du silence passe de −72 à −88 dBFS pour garder les attaques faibles. Un départ explicite reste prioritaire. Les anciens rognages enregistrés ne sont pas recalculés. |
| Boucles | Le calcul de corrélation des raccords écrits inclut les deux canaux. Pour les tenues courtes compatibles sans boucle déclarée, la recherche vérifie aussi la répartition de l’énergie et les variations rapides du signal. Aucune boucle automatique en mode fidèle. |
| Vélocité | Les transitions logicielles entre couches compatibles évoluent plus progressivement. L’écoute fidèle reprend les plages d’origine et leur comportement avant l’ajout de ces transitions. Les fondus écrits restent prioritaires. |
| Decent Sampler | L’import attribue les réglages de fréquence et de résonance aux filtres passe-bas supplémentaires visés. Il traduit la fréquence et la profondeur des LFO de filtre et de trémolo compatibles. Les boutons de couche à deux états peuvent recevoir une commande MIDI. Pour les notes tenues, une couche préparée peut s’ouvrir en cours de jeu hors mode léger. |
| Phrasé | Sur les tenues, vents, chœurs et orgues compatibles, la note précédente, l’intervalle et la vitesse du jeu modulent l’attaque en legato. Les répétitions sans prises alternées suivent des accents discrets. Les micros d’une même note partagent le geste et le départ. La durée réelle au clavier et la vélocité influencent le relâchement disponible. La pression fait évoluer le filtre logiciel sur les tenues compatibles. Une variation de niveau lente et commune aux pistes est échantillonnée au départ des notes. |
| Scène et mixage | Les indications de salle dans les métadonnées ou les effets auteur réduisent les réflexions automatiques. Cette détection reste approximative. Le placement explicite reste prioritaire. Auto-Clarity est reconnecté entre la pression et la modulation. À trois pistes ou plus, il atténue les registres intermédiaires proches, jusqu’à −2,2 dB à 320 Hz. La détection utilise les notes jouées et réserve la ligne supérieure et le grave sous MIDI 43. |
| Haut-parleurs | Réglages › Écoute sur les haut-parleurs › Tab S8 Ultra. À pleine intensité, les trois corrections sont −2,8 dB à 330 Hz, +1,35 dB à 1 950 Hz et −1 dB à 4 700 Hz. Le profil est facultatif. Il traite la sortie stéréo uniquement sur les haut-parleurs. Il ne pilote pas séparément les quatre haut-parleurs et n’a pas été calibré au microphone. |
| Comparaison | « Banque seule ou dans le morceau ? » utilise la sonie intégrée et ajoute une marge commune si la crête estimée dépasse −1 dBTP. Le contrôle automatique indique la perte d’énergie au passage en mono, avec avertissement sous −4,5 dB sur l’extrait ou −6 dB sur une fenêtre active de 400 ms. Il ne modifie pas le mix. |

## Utilisation

La préférence d’écoute fidèle est conservée. Pour entendre le phrasé logiciel, désactiver « Écoute fidèle des instruments » et choisir une interprétation naturelle. Les enveloppes dont les paramètres auteur sont connus restent protégées. Les imports anciens sans cette information gardent leurs temps d’enveloppe. Les transitions enregistrées et les étouffements de l’auteur gardent la priorité. La liaison logicielle adapte l’attaque, elle ne recrée pas une prise de transition manquante.

Les nouvelles liaisons Decent sont traduites lors de l’import du preset. Pour une banque ancienne, comparer une copie réimportée en conservant la banque qui sert aux projets. Les scripts et routages complexes non pris en charge restent signalés. Les contrôles temps réel ne garantissent pas la reproduction exacte de tous les modes et automatisations de Decent Sampler.

## Résultats sur ordinateur

- Les 58 tests JavaScript de `npm test` passent, sans test ignoré. La vérification syntaxique de tous les modules passe également.
- Le test d’intégration simule le pont natif, trois pistes avec deux couches chacune, puis une note tenue au clavier. Il vérifie la programmation des continuations, les commandes en cours de note, le filtre de la voix native et le relâchement. Il ne mesure pas la sortie d’une tablette.
- La suite C++ optimisée sur x86-64 passe avec les assertions et le seuil de temps d’origine. Le scénario de préchargement concurrent vérifie 128 trames pour chacun des deux curseurs, sans lecture manquée après le préchargement. Les trois tailles d’attaque passent. Le dernier test au repos mesure 0,083 ms de calcul pour cinq secondes simulées, avec une crête de réveil de 0,500. Le décodeur FLAC utilise la réponse de salle St Paul’s embarquée en l’absence du fichier Kawai.
- Le contrôle du mode « Banque seule » sur signal synthétique donne un écart nul en changeant les réglages de console. Le contrôle stéréo donne un rapport latéral de 1,1300 et un écart central inférieur à 0,000001. Ces deux contrôles supplémentaires utilisent le lecteur de commandes hôte déjà disponible.
- Le pont Java a été compilé sur ordinateur avec des substituts locaux pour Android et JSON. La syntaxe C++ du pont et la correspondance avec les signatures JNI générées ont été vérifiées avec des déclarations locales de substitution pour JNI et Oboe. Ces vérifications ne remplacent pas une compilation Android.
- Le compilateur hôte signale notamment un avertissement dans la bibliothèque tierce dr_flac et une indentation ambiguë dans le code de convolution. Les tests fonctionnels correspondants sont passés.

## Construction et vérifications restantes

La commande `bash gradlew --offline :app:assembleRelease` s’est arrêtée avant compilation. La distribution Gradle 8.11.1 était absente et son téléchargement était bloqué. Aucun APK signé et aucune bibliothèque ARM64 de cette version n’ont été produits ici. Le répertoire native-prebuilt conserve les anciens binaires de référence. Le projet Gradle utilise CMake et les nouvelles sources C++ pour reconstruire le moteur. Utiliser uniquement les anciens binaires empêcherait les nouveaux correctifs natifs de fonctionner.

Le projet conserve l’identifiant Android par défaut fr.pupitre.atelier. La compatibilité avec une installation existante dépend aussi de la signature et de la version déjà installée. Aucun keystore ni mot de passe n’est inclus. Aucune installation par-dessus l’existant n’a été vérifiée.

Les prises originales de Bowed Effigie ne sont pas disponibles ici. Sur la Tab S8 Ultra, le contrôle prioritaire reste une note longue rejouée plusieurs fois avant son extinction, puis un accord avec pédale et relâchement progressif. Comparer à niveau égal sur haut-parleurs, casque filaire et Bluetooth. En cas de coupure, relever le nom de la prise, la note et les compteurs du diagnostic. Le profil de tablette reste une proposition d’écoute.
