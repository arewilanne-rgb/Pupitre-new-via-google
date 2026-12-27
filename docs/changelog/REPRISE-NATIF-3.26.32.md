# Reprise sur la base 3.26.32 — point de travail

Base exacte : Pupitre-3.26.32-sources.zip fourni par l’utilisateur. La 3.26.33 n’est pas disponible ; son ajout de banque n’est donc pas vérifié. Les imports et effets de banques de la 3.26.32 sont conservés.

Le C++ et le contexte JavaScript expérimental proviennent de Test1-claude-new-session-gu8ng3, fusionnés sans remplacer audio.js, decent.js, dfx-runtime.js ou packs.js de la base récente.

Corrections : lecture du delay et ordre des connexions, arrondi des indices circulaires, automation des delays pendant le silence, WaveShaper non nul à zéro, traitement des compresseurs pendant le silence, propriété des courbes et noyaux en attente.

Tests sur ordinateur, Chromium 151, à 48 kHz : 45/47 dans les seuils. Écarts encore présents dans la suite complète : effet delay et graphe réel de Pupitre. Le delay isolé passe ; chercher une dépendance de l’ordre des essais ou un problème de cycle/channels. Rapports dans reports/native-reprise. Ne pas activer le moteur natif ni déclarer la qualité sonore validée à ce stade.

Aucun essai Android physique. Aucune nouvelle APK native livrée pour ce point.

## Vérifications complémentaires

- 119 tests unitaires exécutés sur la base récente : 119 réussis.
- Test navigateur strands-delay-32631 : voir le journal joint (import Decent, temps musical et écho au tempo).
- Le journal natif de l’effet delay est identique sur deux essais et sa sortie native aussi ; la référence Chromium varie. Les mesures sont dans delay-reference-repeat.json. Ne pas contourner cet écart en relevant arbitrairement le seuil.
- L’automation des delays pendant le silence a réduit l’écart du graphe réel d’environ −23 à −45 dB ; le seuil demandé reste −55 dB. Ce point reste bloquant pour activer le moteur.

Le moteur expérimental reste séparé de l’application : aucun remplacement du moteur actif dans audio.js, aucun changement des projets ou des banques. Il faut finir la comparaison du vrai graphe avant l’intégration Android. L’ancienne APK 3.26.30 est de nouveau disponible via sa référence existante ; ne pas demander à l’utilisateur de la transmettre.
