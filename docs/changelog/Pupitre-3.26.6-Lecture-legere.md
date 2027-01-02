# Pupitre Cinematic 3.26.6 test

VersionCode 104. Installer par-dessus la 3.26.5.

## Lecture légère (écoute seulement)

Réglages › Lecture légère : Automatique (par défaut) / Activée / Désactivée (`settings.lightPlay`,
`setLightPlayback`, `lightPlayback()` dans audio.js).

- 32 voix au plus en direct (`LIGHT_VOICES`). À la limite, `stealFaintest` remplace la note dont la fin a commencé
  le plus tôt (`v.noteOff` = fin écrite, `v.releasedAt` au clavier) : la plus faible. Une note encore tenue n'est
  remplacée que s'il n'existe aucune fin de note (comportement habituel de `stealVoice`).
- Voix « Réalisme & émotion » (`setLightPerformance`, performance-voice.js) : pas de résonances sympathiques du
  piano ; vibrato gardé pour les instruments solistes (sur un pupitre il valait au plus ≈ 0,7 centième).
- Jamais appliquée hors ligne : export WAV, Préparer, pistes séparées, mixage automatique gardent tout.
- Automatique : s'active pour la séance quand la charge mesurée dépasse 80 % pendant 3 relevés de lecture (≈ 3 s) ;
  message affiché ; ligne « Lecture légère » dans le Diagnostic (avec le nombre de fins de notes arrêtées).

Mesures temps réel avec les vrais sons de l'APK (Chromium Linux, 2 essais alternés, part d'un cœur) :
Néo-classique 76,8 → 62,4 %, Féerie 80,0 → 64,6 %, Épopée 75,9 → 57,8 % (−19 à −24 %).

Tests : `tests/light-3266-browser.cjs` 4/4 (32 voix, 18 fins de notes remplacées avant toute note tenue ; rendu hors
ligne non concerné ; résonances et vibrato d'ensemble absents en direct seulement ; déclenchement automatique unique).
Aucun essai sur la tablette par l'assistant.
