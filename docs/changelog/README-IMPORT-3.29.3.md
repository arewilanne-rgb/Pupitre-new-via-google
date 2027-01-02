# Pupitre Cinematic 3.29.3 — compatibilité des WAV de Bowed Effigy

Livraison du **12 novembre 2026**. Base : 3.29.2. Appareil cible : Samsung Galaxy Tab S8 Ultra, **8 Go de RAM**.

## Cause identifiée avec le relevé réel

Le fichier utilisateur `Pupitre-diagnostic-formats-WAV.json` décrit les en-têtes de **595 WAV** de la DSLibrary de 3 022 258 227 octets. Ils sont tous en PCM 24 bits :

| Format | Nombre |
| --- | ---: |
| Stéréo, 48 kHz | 356 |
| Stéréo, 96 kHz | 72 |
| Mono, 96 kHz | 12 |
| Mono, 48 kHz | 155 |

Le flottant 64 bits envisagé pendant l’analyse précédente n’était donc pas la cause de ce blocage.

Les **24 exemples problématiques conservés** dans `issues` présentent la même anomalie : le bloc `data` déclare un octet de plus qu’un nombre entier d’échantillons mono 24 bits. Ce bloc se termine exactement à la fin du RIFF et du fichier. Cela correspond au cas d’un octet de remplissage final compté dans la longueur audio. La valeur de cet octet n’était pas contenue dans le relevé ; elle est vérifiée pendant l’import et pendant le décodage.

Exemple réel d’en-tête : `Samples/B2_1_80_MidDownRR1.wav` :

- WAV de 1 704 610 octets ; PCM 24 bits mono, 48 kHz.
- Début du bloc audio à l’octet 654 ; longueur déclarée : 1 703 956 octets.
- Une trame complète occupe trois octets : 1 703 955 octets contiennent exactement **567 985 échantillons** ; il reste un octet.
- La 3.29.2 refusait cette longueur comme non alignée. L’importeur et le décodeur direct sont maintenant cohérents sur ce cas.

Le compteur global `refusedBy3292: 0` du premier outil était erroné : il utilisait l’état du premier fichier de chaque groupe de formats. Un autre fichier avec le même `fmt` peut avoir une longueur `data` différente. Les entrées `issues` fournissaient bien le détail du refus. Le compteur est corrigé et un test couvre précisément un WAV valide suivi d’un WAV problématique de même format.

## Correction appliquée

La compatibilité est limitée au cas précis : PCM entier 24 bits mono, alignement de trois octets, un seul octet résiduel, longueur arrondie paire, bloc `data` terminal au bout du RIFF et du fichier, et **dernier octet nul**.

Seul ce remplissage nul est ignoré à la lecture. **Tous les échantillons complets sont conservés. Les WAV originaux sont stockés octet pour octet, sans réencodage, normalisation ni changement de fréquence.** Les fichiers avec un résidu non nul, deux octets résiduels, des blocs suivants ou une troncature restent refusés explicitement.

Les métadonnées de l’instrument indiquent le nombre entier de trames, la compatibilité de remplissage et le minimum moteur 3.29.3. Une notice `Compatibilité WAV 24 bits` est conservée avec les fichiers concernés. Les boucles et leurs fondus restent traités par le moteur existant.

Le validateur de `fmt` est partagé par l’importeur et le décodeur PCM. Il accepte aussi le flottant 32/64 bits que le moteur sait déjà décoder, et vérifie les sous-formats extensibles. Les données de cette banque restent en PCM 24 bits.

Une nouvelle erreur indique le chemin du WAV concerné. Son export diagnostic ajoute le format et les longueurs techniques, sans données sonores. Les erreurs restent visibles et n’installent pas de banque partielle.

## Installer et reprendre l’import

1. Installer **Pupitre-Cinematic-3.29.3-natif-test-arm64.apk par-dessus la 3.29.2**, sans désinstaller.
2. Ouvrir Réglages → gestion des banques → Importer une banque.
3. Choisir **Bowed Effigy.dslibrary complet**, sélectionner les presets souhaités, puis lancer l’import.
4. Contrôler la lecture d’une note douce et forte, une note tenue avec CC1, les micros puis un petit export.
5. Si un fichier reste refusé, exporter le nouveau diagnostic dans la fenêtre d’erreur. Il contient désormais le nom du son et les informations de son bloc audio.

Les adaptations de la 3.29.2 demeurent : micros séparés, filtres Body et vélocité, vibrato retardé, CC1 tenues/rebows et réponse impulsionnelle du preset. Les presets 01, 03 et 04 restent nommés **polyphonique** ; leur mode legato par étouffement de tags n’est pas reproduit. **Drift / Wow / Flutter restent indisponibles**. Aucune nouvelle promesse de reproduction intégrale du moteur Decent Sampler.

## Vérifications sur ordinateur

**Les vrais en-têtes et les neuf XML ont été fournis ; les fichiers audio originaux de Bowed Effigy ne l’ont pas été. Aucun essai physique sur la tablette.** Les corps PCM employés pour les tests sont synthétiques, avec les structures et longueurs relevées dans le diagnostic.

- **141 tests Node réussis**, dont reconstitution des 24 en-têtes/longueurs problématiques. Chaque échantillon complet est comparé à la valeur attendue.
- **Sept scénarios dédiés réussis** : reproduction du refus 3.29.2 ; import avec cartographie source, boucles, copie exacte et exigence moteur ; lecture jusqu’à la boucle et rechargement ; refus d’une fin non nulle sans banque partielle ; neuf vrais presets toujours vérifiables ; rendu natif C++ ; compteur du diagnostic sur un groupe mixte.
- Le moteur C++ compilé sur l’ordinateur restitue **567 985 échantillons complets identiques bit pour bit** au PCM attendu dans le cas reproduit. Cela ne constitue pas un test matériel Android ni une comparaison avec les vrais enregistrements de la banque.
- Régressions relancées : 18 scénarios Decent, six grosses banques, neuf interface d’import, onze Bowed/micros/CC1 de la 3.29.2 et six préparation des tampons natifs, tous réussis.
- Le scénario de grosses banques conserve une seule lecture active ; les copies et les alias restent séquentiels. Aucun chargement intégral de la DSLibrary en PCM ajouté par ce correctif.

Journaux et résultats : `reports/import-3.29.3/`. Le relevé original sans audio est conservé dans `tests/fixtures/bowed-effigy/wave-headers-user.json` ; les générateurs synthétiques sont séparés et explicitement identifiés.

## Préservation et reconstruction

Version **3.29.3-natif-test**, code **143**, même paquet `fr.pupitre.atelier.cinematic` et même certificat que la 3.29.2.

Les **2 860 sons intégrés**, leur manifeste et les cinq fichiers artistiques contrôlés sont identiques à la 3.29.2. Le DEX, les ressources Android et les bibliothèques ARM64 sont identiques. Les correctifs de performance, le classement des instruments et les projets existants sont conservés.

SHA-256 de l’APK : `472111698cdad55a66af38baf3df360bf77c3013524a80f6f1deeb203351b172`.

Les sources, ce rapport et les tests sont dans `Pupitre-3.29.3-sources-tests-et-rapport.zip`. Pour restaurer les médias exacts :

```bash
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.3-natif-test-arm64.apk
```

L’empreinte est contrôlée avec `reports/release-verification.json`. Reconstruction de l’APK : `tools/cinematic/release-328x.py` avec la clé de test et les bibliothèques natives conservées. La compilation et les tests du moteur hôte utilisent :

```bash
g++ -O2 -std=c++17 -ffp-contract=off -pthread -Iapp/src/main/cpp/pwa app/src/main/cpp/pwa/*.cpp tools/native-engine/render.cpp -o /tmp/pwa-render
python3 tools/diagnostic-wav/build.py
python3 tools/diagnostic-wav/padding-fixtures.py
CHROMIUM_PATH=/chemin/chrome-headless-shell PWA_RENDER=/tmp/pwa-render node tests/wave-padding-3293-browser.cjs
```

Les lecteurs 3.29.2 de référence figurent dans `tests/fixtures/3292/` et la fixture miniature est générée sans enregistrement original. Les résultats natifs ne remplacent pas une validation sur la tablette.

Référence RIFF : [Microsoft, structure et remplissage des blocs](https://learn.microsoft.com/en-us/windows/win32/xaudio2/resource-interchange-file-format--riff-). Le remplissage normal n’est pas inclus dans `chunkSize` ; la tolérance ajoutée vise les longueurs terminales observées.
