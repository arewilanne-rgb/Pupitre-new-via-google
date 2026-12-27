# Pupitre Cinematic 3.29.4 — Bowed Effigy et réponse du clavier

Livraison du 12 novembre 2026, base 3.29.3. Cible : Galaxy Tab S8 Ultra, **8 Go de RAM**. Version Android `3.29.4-natif-test`, code 144.

## Installation et utilisation

Installer `Pupitre-Cinematic-3.29.4-natif-test-arm64.apk` par-dessus la version actuelle, sans désinstaller. Même paquet et même certificat que la 3.29.3. Les banques déjà importées restent utilisables ; Bowed Effigy importée avec la 3.29.3 n’a pas besoin d’être réimportée pour ces presets.

Choisir une piste Bowed Effigy, ouvrir ses réglages, puis **Boutons de l’instrument**. Les presets apparaissent au-dessus des curseurs. Le symbole ✦ indique des effets de piste. **Origine** restaure les commandes et retire ces effets ; les effets ajoutés personnellement restent présents. Les valeurs sont enregistrées dans la piste et reprises par l’export et Préparer.

Pour réduire le retard, choisir **Réglages → Sortie audio → Automatique**, puis ouvrir le clavier ou connecter un clavier MIDI. Le choix explicite Stable conserve volontairement sa grande réserve.

## Vingt nouveaux presets

| Versions de Bowed Effigy | Presets proposés |
| --- | --- |
| 01, Ensemble, Ensemble Transposed, Quartet | **12** : Archet proche ; Bois chaleureux ; Fil fragile ; Quatuor de chambre ; Ensemble ouvert ; Rebow vivant ; Tension d’archet ; Velours sombre ; Verre suspendu ; Mémoire de cinéma ; Pulsation de bois ; Abîme frotté |
| Swarm et les quatre pads | **8** : Texture proche ; Brume de bois ; Nappe de velours ; Lueur fragile ; Suspension de cinéma ; Mouvement lent ; Battement obscur ; Profondeur nocturne |

Les douze premiers dosent les micros, le mélange tenues/rebows CC1, Body, Vibrate, Pressure et Air. Les huit autres utilisent les quatre commandes communes aux textures et aux pads. Le point neutre de Body est calculé sur la course réelle 0,1…1 du bouton auteur : la valeur neutre 0,5 correspond à une position normalisée de 4/9. Aucune modification des échantillons.

Le nom de la banque est vérifié avant de proposer les presets : des boutons génériques Body/Air d’une autre banque ne suffisent pas. Les scènes remplacent leurs propres effets `ip_` ; les autres effets de piste et les presets personnels sont conservés. Les presets existants de Spellsinger, Mark et des autres banques restent présents.

Les limites d’import déjà affichées demeurent : trois variantes sont polyphoniques ; Drift/Wow/Flutter ne sont pas reproduits. Ces presets n’ajoutent pas de legato enregistré absent de la banque importée.

## Réponse du clavier

| Situation en mode Automatique sur Android | Réserve demandée avant | Réserve demandée en 3.29.4 |
| --- | ---: | ---: |
| Clavier ouvert ou MIDI connecté, haut-parleurs/filaire | 100 ms | **32 ms** |
| Clavier ouvert ou MIDI connecté, Bluetooth | 170 ms | **32 ms** |
| Écoute seule, haut-parleurs/filaire | 100 ms | 100 ms, ou 170 ms après des coupures |
| Écoute seule, Bluetooth | 170 ms | 170 ms |
| Choix explicite Stable | 170 ms | 170 ms |

**Ces valeurs sont des consignes de tampon, pas une mesure physique touche→son.** Les réductions de 68 et 138 ms portent sur la réserve demandée par Pupitre. Le pilote peut obtenir une autre taille et augmenter sa réserve en cas de coupures. Le diagnostic distingue la consigne, la taille/estimation du moteur et l’absence de mesure du délai supplémentaire Bluetooth.

Le réglage 32 ms passe par le pont natif existant. À 48 kHz, pour une rafale de 192 trames, le plan initial est de 1 536 trames. Le moteur demande alors son profil faible latence ; Android peut accepter un autre mode. Ses mécanismes d’agrandissement du tampon et de récupération sont conservés.

Une fenêtre de treize notes autour du centre du clavier est préparée en fond, en commençant par le centre et avec la vélocité du clavier. Les copies natives anticipées sont limitées à **64 Mio par préparation**. Cette préparation ne remplace pas les échantillons épinglés par la partition ; elle est annulée lorsqu’elle devient obsolète. Les notes hors fenêtre ou hors budget restent chargées à la demande : leur premier appui peut encore attendre un chargement.

Une modification de profil ou de sortie attend la fin des notes et de la lecture avant de recréer le moteur. Après deux nouvelles coupures mesurées, ou une horloge instable pendant le jeu, le mode Automatique demande une réserve clavier de 100 ms au prochain repos. L’utilisateur peut réessayer 32 ms en touchant Automatique. Les protections natives restent également actives.

Le délai du codec, de la transmission Bluetooth et des Realme Buds Air 5 Pro n’a pas été mesuré. Réduire la réserve de Pupitre peut améliorer la réponse, mais ne supprime pas ces autres délais. Les haut-parleurs et une sortie filaire/USB permettent d’éviter la partie Bluetooth.

## Correction du départ des partitions

Le test de lecture a reproduit **sept notes en retard au démarrage** avec le code 3.29.3, sans note abandonnée. Le départ était fixé à 100 ms, alors que l’horloge peut avancer par gros paquets. La partition part désormais avec deux tampons d’avance plus 10 ms, avec un minimum de 100 ms. Dans le même scénario, les sept retards disparaissent. Le décompte d’enregistrement utilise la même avance pour garder son raccord.

Cette avance concerne le départ de la partition ; les notes jouées directement au clavier n’utilisent pas cette attente.

## Vérifications et limites

**Tests sur ordinateur uniquement. Aucun essai physique sur la tablette ou avec les écouteurs. Les neuf XML Bowed sont réels ; ses enregistrements originaux ne sont pas disponibles ici.** Les rendus de presets utilisent des signaux synthétiques et ne constituent pas une écoute de la vraie banque.

- **143 tests Node réussis**.
- **8 scénarios dédiés réussis**, sans erreur de page : 88 affectations de presets sur les neuf XML ; validité des commandes et effets ; vingt rendus synthétiques distincts et finis (crête maximale du test ≈ 0,097) ; sélection des profils ; maintien des notes et de la lecture ; repli de sécurité avec coupures simulées ; budget de préparation natif et maintien des épingles ; application des boutons/Origine ; clavier d’écran et connexion MIDI dans l’application. Certains scénarios regroupent plusieurs de ces contrôles.
- **5/5 scénarios de sortie** : programmation sans note en retard ou manquée après correction, charge, horloge d’affichage et profils ordinateur/Android. La comparaison 3.29.3, conservée séparément, reproduit les sept retards initiaux.
- **36 combinaisons C++** fréquence/rafale/profil, dont 32 ms : tailles initiales, limites, agrandissement et récupération bornée.
- **6 scénarios de préparation native** et **5 de récupération native** réussis. Les cas de préparation contrôlent aussi le PCM dans le moteur C++ hôte.
- **11 scénarios Bowed/import/micros/CC1** et **7 scénarios WAV** relancés avec succès. Le contrôle WAV conserve les 567 985 échantillons complets bit pour bit dans le rendu C++ hôte.

Les résultats courants se trouvent dans `reports/keyboard-bowed-3.29.4/`, avec les régressions d’import dans `reports/import-3.29.2/` et `reports/import-3.29.3/`. Les simulations de coupures et de connexions MIDI sont identifiées dans les tests ; elles ne remplacent pas des mesures matérielles.

Les **2 860 sons intégrés**, leur manifeste, les cinq fichiers artistiques protégés, le DEX, les ressources Android et les trois bibliothèques natives sont identiques à la 3.29.3. Signature vérifiée avec le même certificat. SHA-256 APK : `600e848bd128475d0dceade2db7a149c9aad6f9a1d6d0e7b0372cf3340c592ef`.

## Sources et reconstruction

Les sources compactes, ce rapport et les tests sont dans `Pupitre-3.29.4-sources-tests-et-rapport.zip`. Restaurer les médias exacts depuis l’APK livrée :

```bash
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.4-natif-test-arm64.apk
node --test tests/*.mjs
CHROMIUM_PATH=/chemin/chrome-headless-shell node tests/keyboard-bowed-3294-browser.cjs
g++ -O2 -std=c++17 -Iapp/src/main/cpp tools/native-engine/output-buffer-test.cpp -o /tmp/output-buffer-test
/tmp/output-buffer-test
```

Pour les tests natifs de préparation et WAV, compiler le moteur hôte comme indiqué dans le rapport 3.29.3 et fournir `PWA_RENDER`. Reconstruction de l’APK avec `tools/cinematic/release-328x.py` et la 3.29.3 comme base ; les sources Java/C++ ne changent pas dans cette livraison.

Références : [Android, audio à faible latence avec Oboe](https://developer.android.com/games/sdk/oboe/low-latency-audio), [AAudio](https://developer.android.com/ndk/guides/audio/aaudio/aaudio). La consigne logicielle reste distincte de la latence physique obtenue.
