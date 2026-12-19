# Pupitre Cinematic 3.29.5 — ralentissements : moteur recréé et transferts de sons

Base 3.29.4 (sources et APK de l'utilisateur). Interface seule : DEX, ressources, bibliothèques natives et sons repris
octet pour octet de l'APK 3.29.4. Code 145, même certificat : installer par-dessus.

## Cause mesurée

Chaque son joué par le moteur natif lui est envoyé par le pont Android (texte base64), et cet envoi est perdu dès que
le moteur est recréé. La 3.29.4 recréait le moteur :
- à chaque ouverture et à chaque fermeture du clavier (tampon 32 ms ↔ 100/170 ms) ;
- à chaque retour d'arrière-plan.
Mesure (`tests/engine-resets-3295-browser.cjs`, pont simulé, vrais sons, morceau de 236 Mio) : ouvrir puis fermer le
clavier = 2 moteurs recréés et 472 Mio renvoyés ; un retour d'arrière-plan = 236 Mio. Le morceau du dernier rapport de
la tablette pèse 517 Mio. L'envoi se faisait par morceaux fixes de 64 Kio (3 842 appels pour 236 Mio). Une note jouée
sur un son pas encore renvoyé l'envoyait d'un bloc : interface figée (119 ms pour 5,8 Mio dans le test ; les sons de
The Spellsinger font 25 à 36 Mio).

## Corrections

- `audio.js` `wantedHint` / `output-buffer.js` : le clavier ne change plus le tampon de sortie. Automatique = 100 ms
  (170 ms en Bluetooth ou après coupures), clavier ouvert ou non. « Faible latence » reste un choix des Réglages.
  Compromis assumé : la réserve de 32 ms de la 3.29.4 au clavier disparaît en Automatique.
- `audioResume` : moteur natif sain → simple reprise, sans recréation.
- `native-audio.js` `prepareBuffer` : morceaux adaptés au temps mesuré (64 Kio à 1 Mio, cible 5 à 10 ms), pause sans
  plancher de 4 ms ; `isBufferReady`. Dans le test : 528 appels au lieu de 3 842.
- `trySample` / `tryPerformanceVoice` : son de plus de 1 Mio absent du moteur natif → envoyé par morceaux avant le
  départ de la note (`stats.coldNotes`) ; plus de tâche bloquante de plus de 50 ms dans le test.
- `nativeLoadGuard` : charge native ≥ 80 % pendant 1,5 s avec des notes en cours, ou coupure mesurée → lecture légère
  automatique avant l'abandon du moteur natif ; lecture légère désactivée : un avertissement. Le test
  `tests/native-load-guard-3295-browser.cjs` était déjà dans l'archive 3.29.4, sans le code.
- `decoded-pcm-store.js` : cache disque des sons décodés 128 → 768 Mio, entrée 32 → 48 Mio.

## Vérifications (ordinateur uniquement, aucun essai sur la tablette)

137 tests Node réussis, 1 échec déjà présent en 3.29.4 (`performance-unit`). Nouveaux : moteur sans recréation,
garde de charge (5 scénarios). Relancés : clavier/Bowed (4 scénarios gardés ; les 4 du profil 32 ms retirés),
préparation et récupération natives, intégration et repli natifs, sorties 3262, Bowed, lecture légère, stabilité,
réglages de banque, Préparer, cache PCM. Échecs identiques à la 3.29.4 d'origine : `output-browser` (4),
`output-359` (3), `decent-browser` FLAC (1), `wave-padding` (fichier de diagnostic absent).
Le coût réel d'un appel au pont sur la tablette n'est pas mesuré : les gains chiffrés sont ceux du pont simulé.

Construction : `UBER_SIGNER=… python3 tools/cinematic/release-328x.py Pupitre-Cinematic-3.29.4-natif-test-arm64.apk`.
