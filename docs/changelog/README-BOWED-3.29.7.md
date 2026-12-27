# Pupitre 3.29.7 — premier appui sur Bowed Effigy

Base de référence 3.29.6 fusionnée avec les changements utilisateur. Code Android 147. Installer par-dessus. Les banques déjà importées bénéficient du correctif de lecture.

## Défaut reproduit

Une touche tenue est jouée avec une durée provisoire de 120 secondes. Après une attente de chargement, le lecteur retranchait ce temps à la durée provisoire. La même note pouvait ensuite attendre le transfert au moteur natif. Si le premier chargement avait dépassé une seconde, la durée résiduelle devenait inférieure au seuil utilisé pour reconnaître une touche tenue. Le transfert suivant appliquait alors le délai d’abandon d’une note brève et pouvait supprimer la note. Au second appui, les données préparées étaient disponibles.

Le lecteur conserve désormais explicitement l’état de touche tenue et sa durée provisoire entre les étapes. Il vérifie le relâchement, le contexte audio et l’identité de la banque avant de démarrer une note après une attente. Une touche relâchée pendant cette préparation reste silencieuse après le chargement.

## Test avant et après

Sur ordinateur, fichiers et transfert natif simulés avec des attentes de 1 100 ms puis 1 200 ms. Le test passe par holdNote, le chargement d’un WAV synthétique et la branche de préparation native. En 3.29.6, zéro voix au terme de l’attente pour le premier appui maintenu. En 3.29.7, la voix démarre pendant ce premier appui. Un second contrôle relâche la touche avant la fin du transfert et vérifie qu’elle ne démarre pas ensuite.

Résultats dans reports/bowed-3.29.7 — before.json et browser.json. Dix-sept scénarios Bowed réussis, 143 tests Node réussis et cinq scénarios de garde de charge réussis. Le contrôle du moteur sans recréation et de préparation des notes froides est relancé également. Les fichiers native-audio.js, output-buffer.js, decoded-pcm-store.js et daw/compare-ui.js de la base fusionnée sont identiques.

Ces essais utilisent les XML Bowed réels et des WAV synthétiques. Aucun essai physique sur tablette, aucun accès aux WAV originaux de Bowed. Le chargement initial peut encore demander du temps. Un appui bref relâché avant la préparation ne sera pas rejoué tardivement. Le plafond d’attente d’une touche tenue reste de 15 secondes. Ces limites doivent être distinguées du défaut reproduit sur une touche maintenue.

Même certificat, mêmes 2 860 médias intégrés et bibliothèques natives que l’APK 3.29.6. Empreinte et preuve de version dans apk-verification.json. Les sources compactes se restaurent depuis l’APK 3.29.7 avec tools/performance/restore-audio.py. Reconstruction par tools/cinematic/release-328x.py et contrôle par tools/banques/verify-3297.py. Scénario dédié dans tests/bowed-3297-browser.cjs.
