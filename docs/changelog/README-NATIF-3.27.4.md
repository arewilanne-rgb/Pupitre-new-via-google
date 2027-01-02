# Pupitre Cinematic 3.27.4 — préparation progressive des échantillons

APK ARM64, paquet `fr.pupitre.atelier.cinematic`, code 136, même signature que la 3.27.3. Installer par-dessus sans désinstaller. Les paramètres du flux stable et du tampon adaptatif restent ceux de la version que l’utilisateur confirme fonctionnelle.

## Diagnostic réel reçu

Le rapport utilisateur `Pupitre-diagnostic-1794343934414.json` concerne bien la 3.27.3 sur Samsung SM-X906B, Android 36. Le flux natif est actif sans échec du contexte, l’horloge est saine (ratio 1,0052), le compteur du flux indique un décrochage pour 84,8 secondes de trames rendues, aucun retard de convolution et aucun événement signalé manqué ou en retard par le programmateur. Le suivi observe jusqu’à 48 voix. Le tampon est passé à 14 400 trames, soit 300 ms à 48 kHz. L’arrêt conservé dans l’historique est antérieur à ce flux.

Le programmateur a cependant eu un tick de 597,9 ms et un intervalle maximal de 617,3 ms. Ses ticks récents sont beaucoup plus courts (médiane 1,2 ms). Les copies synchrones d’échantillons vers le natif sont une source identifiée de travail à la première note dans le code ; le rapport ne fournit pas une trace permettant d’attribuer toute la pointe de 597,9 ms à cette seule opération.

Le système dispose d’environ 1,47 Gio de RAM et ne signale pas de mémoire faible. Les échantillons décodés du cache comptent environ 125 Mio. La charge instantanée du rappel (0,326) a été relevée avec zéro voix : elle ne mesure pas la charge au sommet des 48 voix. Ne pas en déduire que ce morceau utilise seulement 33 % du CPU de la tablette. Le rapport ne mesure pas le CPU système ni la latence acoustique.

Synthèse et empreinte du rapport d’origine : `reports/native-3.27.4/tablet-3273-observation.json`. Le JSON d’origine n’est pas modifié.

## Ajustements

- Les échantillons sélectionnés pour la lecture sont préparés dans le natif pendant le préchargement de la partition. Les données PCM passent par morceaux de 64 Kio, en rendant la main à l’interface entre les morceaux. Le parcours général d’un instrument (`pin:false`) ne transfère pas tous ses candidats dans le natif.
- Plusieurs demandes pour le même AudioBuffer partagent une seule préparation. Si une note réclame le tampon avant la fin, le reste est achevé avant l’affectation à la source : aucune source ne peut lire un tampon partiellement rempli. Fermer le contexte ou échouer au transfert interrompt proprement la préparation.
- Les boucles à fondu mappées préchargent la copie effectivement utilisée par la voix. Les copies inversées et les clips audio proches du début sont aussi préparés. Les autres chemins gardent leur transfert synchrone sûr au besoin ; les tampons de tenue calculés pour le moteur de performance ne sont pas tous prétransférés par cette modification.
- Le chargement du reste du morceau reçoit le signal d’annulation de la lecture. Un transfert déjà commencé peut finir son échantillon ; la file ne poursuit pas inutilement les suivants après annulation.
- Le pont utilise les conversions base64 natives du navigateur lorsqu’elles sont présentes, avec conservation du chemin compatible sur les autres WebView. Les octets restent identiques.
- Les statistiques de transfert (tampons préparés, transferts à la première utilisation, finitions synchrones, octets PCM sérialisés, travaux en cours, durée maximale d’un morceau) sont disponibles dans le diagnostic. L’historique conserve désormais les compteurs et la charge native pendant la lecture, même si le panneau Diagnostic est fermé. Une erreur conserve aussi cette dernière télémétrie.

Le tampon stable de 300 ms observé n’est pas abaissé. Aucun effet, réglage de banque, préréglage, nombre de voix ou traitement DSP n’est retiré ou simplifié. Préparer les copies avant la lecture peut déplacer une partie de l’attente avant le démarrage ; l’objectif est de réduire le travail bloquant au moment de la première note, pas de promettre un lancement instantané ni une baisse donnée du CPU. Les transferts préparés utilisent les mêmes tampons natifs que les notes, sans deuxième copie native du même AudioBuffer dans le contexte.

## Vérifications sur ordinateur

- Six scénarios nouveaux : préparation et déduplication, utilisation pendant préparation, fermeture pendant préparation, erreur de transfert, conversions base64 natives/compatibles, vrai préchargement d’un échantillon mappé sélectionné avec exclusion du parcours général d’instrument. Tous réussis.
- Pour les deux premiers cas, le journal de commandes est rendu par le moteur C++ : les échantillons stéréo obtenus sont identiques octet pour octet au PCM de départ. Le cas entièrement préparé n’effectue aucun nouveau transfert PCM lors de l’affectation à la source. Les durées de morceaux relevées sur cet ordinateur ne sont pas des mesures de la tablette.
- 124 tests unitaires, 10 scénarios d’horloge, 7 scénarios d’intégration/repli : réussis.
- 48/48 comparaisons audio avec Chromium dans leurs seuils ; vrai graphe Pupitre : environ −75 dB, seuil −55 dB. Les sources C++ du moteur et de la sortie sont identiques à celles de la 3.27.3.
- Signature identique, DEX, alignement ZIP/ELF 16 Ko, CRC et correspondance des assets vérifiés. Les 2 863 entrées de sons et métadonnées sont identiques à l’APK 3.27.3.

Le rapport utilisateur constitue un essai physique de la 3.27.3. La 3.27.4 n’a pas été exécutée ici sur tablette ou émulateur Android. L’amélioration réelle des pointes et la stabilité de cette nouvelle version restent à confirmer sur la Tab S8 Ultra 8 Go.

## Reprise

Construire la coque Java native avec `tools/native-engine/build-android.py` ; voir les README natifs précédents pour les dépendances. Bibliothèques dans `native-prebuilt/arm64-v8a/`, rapports dans `reports/native-3.27.4/`, nouveau test `tests/native-buffer-prepare-browser.cjs` (Playwright, `CHROMIUM_PATH`, `PWA_RENDER`). Le format des projets, les imports de banques et les fichiers audio utilisateur sont conservés.
