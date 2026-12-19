# Pupitre 3.29.11 — améliorations sélectionnées sans changer les réglages auteur

Base réelle : APK et sources 3.29.10 vérifiées. Android code 151, paquet fr.pupitre.atelier.cinematic, nom de version du manifeste 3.29.11-natiftest. Les sources C++ et Java ne changent pas. Cette livraison sélectionne les pistes du document transmis ; elle ne les applique pas toutes.

## Ce qui est ajouté

### Pressure et Vibrate pendant la note tenue

Les commandes déjà importées deviennent actives sans redémarrer le fichier sonore. Pressure reprend uniquement sa liaison AMP_VEL_TRACK : à vélocité fixe, le gain suit la formule importée 1-track+track*velocity. Aucune liaison de filtre supplémentaire n’est inventée. Le gain d’expression ajouté est à l’unité tant que Pressure ne change pas.

Vibrate reprend la fréquence, la profondeur et le délai du LFO sinusoïdal déjà décrit par le preset. Une activation depuis zéro n’attend plus la note suivante. L’oscillateur d’une note à vibrato nul n’est créé qu’en cas d’activation ; une activation tardive reprend la phase du LFO jusque-là silencieux. Les paramètres évoluent avec une rampe de 20 ms. Le délai reste relatif au départ de la note et le changement de commande ne rejoue pas l’attaque du sample. Les ressources sont déconnectées en fin de voix.

Le fondu CC1 existant reste composé avec ces réglages : les couches muettes restent déclenchées et peuvent entrer pendant la tenue. Toutes les couches reçoivent le même horodatage pour un geste de commande. Aucun réglage initial de CC1 n’est changé sur la base d’une hypothèse.

### Diagnostic passif des notes

L’export de diagnostic contient audio.noteLifecycle : instrument, note MIDI, identifiant commun du groupe de couches, releasedAt, mappedReleasedAt, decentChokedAt, noteOff et fin prévue. Il distingue les notes en attente de chargement des sources déjà démarrées. Le nombre de lignes est borné à 128, avec total et indicateur de troncature.

Une voix n’est suspectée qu’après deux secondes suivant son relâchement et, pour une source démarrée, après sa fin prévue augmentée de 250 ms. Un release auteur long ne devient donc pas automatiquement une « note bloquée ». Ce relevé ne coupe rien et ne prouve pas à lui seul un son bloqué matériellement. La liste détaillée est calculée pour l’export complet, pas dans les relevés légers périodiques.

Le bouton « Couper le son » existe déjà dans le clavier et est relié au relâchement des touches puis à silence(). Aucun bouton redondant n’a été ajouté.

## Choix sur chaque proposition

| Point du document | Décision et raison |
|---|---|
| 1 — commandes vivantes | Retenu : Pressure, Vibrate et CC1 restent liés aux paramètres réellement importés. |
| 2 — CC1 initial | Conservé comme en 3.29.10. Aucun export Decent contrôlé ne permet ici de confirmer la convention proposée ; le réglage utilisateur validé n’est pas remplacé arbitrairement. |
| 3 — attaque courte Strands | Pas de raccourcissement ni de nouveau preset imposé. L’attaque 4,9 s de la source reste conservée. |
| 4a — supprimer les micros muets | Écarté : cela empêcherait de les faire entrer pendant une note tenue et modifierait le comportement auteur. |
| 4b — relever le plafond physique | Écarté dans cette livraison : une note logique peut contenir 15 à 42 sources. Les compter comme une seule pour le plafond physique pourrait multiplier brutalement le travail audio sur 8 Go. |
| 5 — préchauffage réduit | Déjà présent : le budget utilise nativeBuffer.length et numberOfChannels après préparation, pas region.frames. Vérifié par un nouveau scénario ; pas de seconde implémentation. |
| 6 — release linéaire | Non appliqué : la forme exacte n’est pas mesurée. La documentation Decent indique des courbes par défaut, dont un release exponentiel ; la supposition « probablement linéaire » ne suffit pas pour modifier les enveloppes. |
| 7 — filtres Strands | Pas de nouveau filtre supposé. Le second lowpass_1pl est un écart de traduction connu ; son DSP exact doit être étudié et comparé avant correction. Les paramètres de vélocité/enveloppe ne sont pas changés dans cette livraison. |
| 8 — loi de panoramique | Inchangée faute de comparaison de référence Decent. |
| 9 — delay musical | Vérifié : index 13 = une noire, soit 500 ms à 120 BPM. Le dosage initial reste nul et Delay Amt agit sur le signal retardé. |
| 10 — Drift/Wow/Flutter | Pas de substitution par detune : une modulation de vitesse du sample ne garantit pas le même résultat que les pitch-shifters de l’auteur. Le refus visible d’un état audible non pris en charge reste en place. |
| 11 — départs 12 000/120 000 | Conservés littéralement. Les modes de séquence ne sont pas déduits des noms de groupes : les valeurs seqMode du XML priment. |
| 12 — diagnostic/panique | Diagnostic enrichi ; bouton existant conservé. |
| 13 — cache disque raccourci | Reporté : il faut un format tenant compte de toutes les géométries de boucle/offset du même fichier, avec validation et invalidation correctes. |
| 14 — décodage WAV partiel | Reporté : le fondu a aussi besoin des trames de tête de boucle, parfois avant la plage jouable réduite. Décoder uniquement [base,last) ne suffit pas dans ces cas. |
| 15 — fiche supplémentaire | Pas de nouvel écran. Le présent rapport détaille les choix ; les diagnostics existants sont enrichis. |

## Protection du caractère d’origine

Aucun changement des fichiers audio, des cartographies, départs, boucles, micros, IR, attaques, releases, panoramiques, séquences ou valeurs de commande sauvegardées. Les limites connues de fidélité au moteur Decent restent documentées : courbes d’enveloppe, filtres et normalisation de convolution, notamment. Cette livraison ne prétend pas reproduire intégralement Decent Sampler.

Une comparaison de rendu avec le code audio 3.29.10 a été exécutée sur une fixture issue du vrai XML Bowed Ensemble, avec des sons synthétiques et des départs/boucles adaptés au banc. Les valeurs des commandes d’origine sont conservées. Avec les réglages statiques d’origine puis avec Vibrate à zéro, l’écart maximal est de 9,313e-10 ; l’erreur RMS relative est inférieure à -145 dB. Les sorties ne sont pas identiques bit à bit : le gain unitaire ajouté peut modifier les arrondis et l’ordre de sommation Float32. Aucun changement de couleur ou de niveau n’est introduit par un preset ajouté.

La fixture de référence exécute le code audio 3.29.10 avec ses imports dirigés vers les modules partagés du banc. La provenance de cette adaptation de test est enregistrée. Cette comparaison ne remplace pas une écoute des WAV originaux ni un rendu Decent de référence.

## Résultats exécutés sur ordinateur

- 152 tests Node réussis, dont le nouveau contrôle du diagnostic : pas de confusion entre touche tenue, release long et voix périmée ; pas de mutation des voix par le relevé.
- 6 scénarios dédiés réussis : valeurs auteur ; comparaison statique 3.29.10 ; commandes en direct sans reprise des sources ; modulation mesurée ; budget PCM réduit du préchauffage ; delay Strands.
- Dans le scénario live, les 15 sources sont conservées. À vélocité 0,25, Pressure de 1 à 0 donne le rapport attendu de 4. CC1 révèle ses couches existantes sans création de nouveaux samples.
- Activation de Vibrate à 1,5 s : aucune différence de signal avant 1,5 s ; variation de fréquence mesurée d’environ 4,31 Hz après activation, sur un sinus synthétique de 440 Hz.
- Préparation clavier : deux sources déclarant 8 000 000 octets PCM complets sont effectivement préparées en 1 602 048 octets, sous un budget de 2 097 152 octets. C’est un contrôle du budget ; aucune promesse de deux octaves toujours chaudes.
- Comparaison C++ hôte / Chromium : environ -127,6 dB RMS relative pour le LFO statique, -100,2 dB pour les changements programmés de LFO et de gain. Cela compare les deux moteurs Pupitre, pas Pupitre à Decent.
- Régressions : 17 Bowed, 8 fidélité Bowed, 4 clavier/presets et 5 scénarios de garde de charge réussis.

Aucun essai physique sur Galaxy Tab S8 Ultra dans cette étape. Aucun original audio Bowed ni nouveau rendu Decent de référence disponible ici. La consommation CPU et la latence matérielle de cette version restent à mesurer sur la tablette. Les limites physiques de voix et les protections de charge restent en place.

## Installation et reproduction

Installer la 3.29.11 par-dessus la 3.29.10, sans désinstaller. Les commandes déjà importées sont exploitées au prochain chargement : aucun réimport nécessaire pour les imports Bowed récents. Les projets et réglages existants sont conservés.

Lire reports/selective-3.29.11 pour les résultats JSON et journaux ; reports/bowed-3.29.11 pour la vérification du paquet. Médias intégrés, signature et code natif sont vérifiés contre la 3.29.10. Les sources compactes restaurent leurs médias avec :

`python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.11-natif-test-arm64.apk`

Tests : `node --test tests/*.mjs` ; CHROMIUM_PATH pour tests/selective-32911-browser.cjs ; CHROMIUM_PATH et PWA_RENDER pour tests/selective-32911-native.cjs (LIVE=1 pour le second cas).

Documentation officielle consultée :
- https://decentsampler-developers-guide.readthedocs.io/en/stable/the-modulators-element.html
- https://decentsampler-developers-guide.readthedocs.io/en/stable/the-effects-element.html
- Les neuf XML Bowed et le XML Strands livrés dans tests/fixtures restent les références concrètes des réglages.
