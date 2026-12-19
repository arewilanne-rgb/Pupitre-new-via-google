# Plan : moteur audio natif Android pour Pupitre

À lancer dans une session Claude Code reliée au dépôt GitHub du projet, avec le SDK Android, le NDK et CMake installés.
L'environnement qui a produit les versions 3.26.x ne pouvait pas compiler de code natif : il réassemblait seulement
l'interface web de l'APK.

## Pourquoi

Diagnostics de la tablette (Galaxy Tab S8 Ultra, rapports 3.26.6 à 3.26.28) : dès 20 à 24 voix, le fil qui calcule le
son tombe à 74–94 % du temps réel. Le même morceau tient en ≈ 40 % d'un cœur sur ordinateur. Le son est calculé par
WebAudio dans le processus de rendu de la WebView. L'appli ne contrôle ni la priorité de ce fil, ni le cœur qui
l'exécute, ni la taille réelle des blocs. Avec un moteur natif dans le processus de l'appli :
- AAudio / Oboe en mode performance : flux à faible latence, contrôle des sous-exécutions (underruns) mesuré ;
- `PerformanceHintManager` (API 31+) pour garder le fil audio sur les cœurs rapides ;
- lecture des sons à hauteur variable avec une interpolation de qualité (fin de la perte d'aigus mesurée en 3.26.26) ;
- coût par voix maîtrisé : aujourd'hui ≈ 0,2 à 0,4 % d'un cœur d'ordinateur par son stéréo transposé.

## Architecture proposée

- `app/src/main/cpp/` : moteur C++17 (CMake), Oboe (licence Apache 2.0), convolution par blocs partitionnés
  (par exemple FFTConvolver, licence MIT), limiteur à anticipation porté depuis `worklets/pupitre-dsp.js`.
- Pont JNI depuis `MainActivity.kt`, exposé à la WebView par `AndroidBridge` :
  - `engineLoad(sampleId, pcmFloat[])` : sons décodés en JS (déjà fait par `samples.js` / `pcm-decode-worker.js`),
    transférés une fois en mémoire native (ou fichier mappé pour les grosses banques) ;
  - `engineSchedule(events[])` : notes datées en temps du moteur (même format que `songEvents` : instrument, hauteur,
    début, durée, vélocité, bus) ;
  - `engineBus(id, params)` : gain, panoramique, envois, effets simples ;
  - `engineStats()` : charge mesurée, sous-exécutions, voix (pour le Diagnostic).
- Le JavaScript garde l'interface, la partition, la programmation des notes et l'export (WebAudio hors ligne, pour
  rester identique à aujourd'hui).

## Étapes (chacune livrable et testable sur la tablette)

1. **Banc de mesure** : flux Oboe qui joue N voix d'un son stéréo transposé. Mesurer le nombre de voix tenues sans
   sous-exécution, à comparer aux 20 à 24 voix de WebAudio. Ne continuer que si le gain est net (objectif : ≥ 3×).
2. **Lecture de la partition** derrière un réglage « Moteur natif (expérimental) » : voix échantillonnées
   (enveloppes, couches, boucles de tenue), bus de piste (gain, panoramique), master et limiteur. Effets absents
   → la piste reste en WebAudio (bascule par piste).
3. **Salles** : convolution partagée (salle partagée, salles d'Ambiance) et réverbération Studio.
4. **Parité progressive** : Réalisme & émotion, legato enregistré, inserts courants. Chaque module est comparé à
   WebAudio par un rendu identique (écart en dB, comme `tests/performance-voice-3265-browser.cjs`).
5. **Repli** : si le moteur natif échoue (démarrage, sous-exécutions persistantes), retour automatique à WebAudio.

## Risques

- **Volume de travail** : plusieurs semaines. Le moteur WebAudio actuel compte des milliers de lignes (`audio.js`,
  `performance-voice.js`, effets). Viser d'abord les voix et les salles : c'est là que part le calcul.
- **Mémoire** : les sons existent déjà décodés côté JS. Il faut éviter de les garder deux fois (les libérer côté JS
  pour les pistes jouées en natif).
- **Play Store** : bibliothèques natives par architecture (`arm64-v8a` au minimum), taille de l'APK ou du bundle.
- **Tests** : seul un essai sur la tablette fait foi (charge, sous-exécutions, Bluetooth).

## En attendant (déjà livré en 3.26.25–3.26.30)

Lecture légère (une couche par note, une seule salle), garde de stabilité (tampon 170 ms puis lecture légère),
accompagnement préparé automatiquement (seule la piste modifiée calculée en direct), « Préparer », Diagnostic détaillé.
