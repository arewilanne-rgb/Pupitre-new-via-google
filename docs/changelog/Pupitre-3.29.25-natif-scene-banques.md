# Pupitre 3.29.25 — moteur natif allégé, voix fusionnées, scène mesurée, sons VSCO/VCSL réencodés

Base exacte : 3.29.24, code 164. Cette version : **3.29.25, code 165**, même paquet `fr.pupitre.atelier.cinematic`, même certificat de test. Installer par-dessus, sans désinstaller. Aucun projet n'est modifié par la mise à jour.

Points traités : 2 (coût à vide), 3 (bibliothèque réencodée), 5 (voix natives fusionnées et programmation anticipée), 9 (scène et salle mesurées), 10 (nuance continue et doublures) de la liste d'améliorations du 18 novembre 2026.

## À savoir avant d'écouter

- **La scène orchestrale « Salle mesurée » est activée par défaut, y compris en écoute fidèle.** Les morceaux existants gagnent la profondeur de la scène (cordes devant, bois au milieu, cuivres et percussions au fond) et la salle partagée devient une vraie salle de concert mesurée. Pour retrouver exactement le son de la 3.29.24 : Réglages → Scène orchestrale → **Désactivée** (ou **Calculée**, la scène des versions précédentes, contournée en écoute fidèle comme avant).
- **La bibliothèque native (C++) a été recompilée sans le NDK officiel de Google**, qui n'était pas téléchargeable dans l'environnement de construction. La chaîne est reconstruite depuis les sources publiques d'Android (bionic) et de LLVM 19 (voir plus bas). Le Java et le DEX sont repris octet pour octet de la 3.29.24. Si la bibliothèque ne se chargeait pas, l'appli repasse d'elle-même au moteur WebAudio. Si elle plantait, réinstaller la 3.29.24 : les projets ne sont pas touchés.
- Aucun essai n'a été fait sur la tablette, aucune écoute humaine ni aucun clavier MIDI physique. Toutes les mesures ci-dessous viennent d'un ordinateur (Chromium et moteur C++ compilé pour l'ordinateur, même code que sur la tablette).

## Point 2 — coût à vide

Le seul diagnostic réel (3.27.3, Galaxy Tab S8 Ultra) relevait 33 % du temps audio utilisé **sans aucune note**.

- **Compresseurs endormis.** Un compresseur (piste, mastering, finition, garde-fou) dont l'entrée est silencieuse depuis plus de 3 s ne calcule plus et sort du silence ; tout ce qui le suit cesse aussi de calculer. Au réveil, il reprend l'état exact qu'il aurait atteint après ce silence (détecteur et gain revenus à 1). Un compresseur neuf calcule au moins 3 s avant de pouvoir dormir.
- **Vu-mètres calculés dans le moteur.** Chaque vu-mètre relisait 512 à 32 768 échantillons par un appel au pont encodé en base64, 30 fois par seconde et par piste. Le moteur calcule maintenant crête et énergie, et tous les vu-mètres d'une image sont lus en **un seul** appel (commande 17, lecture `engineAnalyser(-1)`). Le Java n'a pas changé : la lecture groupée passe par la méthode existante.
- Le diagnostic montre désormais `voiceNodes`, `voicesCulled`, `sleepingCompressors` et `caps` dans `nativeOutput`.

Mesure (`tests/idle-32925-browser.cjs`, studio réel : finition, mastering meq + glue + multibande + limiteur, compresseur sur 8 pistes, une note par piste puis deux notes de réveil à 8 s) : calcul des 10 s qui suivent les notes, médiane de 3, moteur 3.29.24 contre 3.29.25 :

| Scénario | 3.29.24 | 3.29.25 | Écart |
|---|---:|---:|---:|
| 10 s après les notes, dont deux notes de réveil à 8 s | 1 234 ms | 893 ms | −28 % |

Sur le même studio sans les notes de réveil (silence seul), un premier passage donnait 1 177 ms contre 685 ms (−42 %). Son identique pendant les notes, et écart maximal de 2,5 × 10⁻⁵ (−92 dBFS) au réveil. Résultats : `reports/3.29.25/idle-32925-browser.json`.

## Point 5 — voix natives fusionnées, notes programmées plus tôt

- **Un nœud par note au lieu de trois.** Une note d'échantillon faisait une source, un filtre de nuance et un gain d'enveloppe, chacun avec ses tampons, ses paramètres et sa place dans le graphe (que chaque note ajoutée ou retirée faisait retrier). Le nouveau nœud natif `Voice` (type 16) fait les trois calculs avec exactement les mêmes formules. Il se comporte aussi comme un GainNode pour son entrée : synthèse de secours, effets de jeu et anciens chemins s'y branchent sans changement.
- **Arrêt des voix inaudibles.** La source s'arrête quand le reste de l'échantillon est sous −90 dBFS (fin audible mesurée une fois par tampon), ou quand l'enveloppe, déjà en route vers 0, passe sous −90 dB.
- **Programmation anticipée.** Avec le moteur natif, les notes partent 0,5 s à l'avance au lieu de 0,22 à 0,3 s (jusqu'à 1,5 s quand l'interface prend du retard). Le moteur les joue à l'échantillon près : une pause de l'interface (598 ms relevés sur la tablette) ne coupe plus la musique. Une modification pendant la lecture s'entend un peu plus tard ; l'arrêt reste immédiat.
- **Pas encore fait :** le séquenceur natif complet, et la fusion pour les instruments « présence » (moteur de jeu à couches), les banques importées, les notes liées, les glissés, le frullato, le ponticello et les cordes épiques. Ces notes gardent leurs nœuds séparés, comme avant.

Mesures (`tests/voice-32925-browser.cjs`, appli réelle, journal rendu par le moteur C++) :

| Vérification | Résultat |
|---|---|
| Même accord, voix fusionnées / chaîne de nœuds | écart maximal 8,9 × 10⁻⁸, soit −117 dB sous le niveau du rendu |
| Nœuds créés, 48 notes tenues | 145 gains + 53 sources → 97 gains + 11 sources + 48 voix |
| Ancien moteur sans la capacité `voice` | aucune voix fusionnée envoyée (compatibilité) |

Coût des voix seules (`tests/voice-bench-32925.cjs` : notes tenues 8 s d'un tampon stéréo transposé et bouclé, branchées sur un bus de piste comme dans le studio ; rendu de 9 s, médiane de 5, coût du graphe vide soustrait) :

| Scène | Chaîne de nœuds | Voix fusionnées | Écart |
|---|---:|---:|---:|
| 32 voix | 132 ms | 74 ms | −44 % |
| 32 voix + filtre de nuance | 222 ms | 173 ms | −22 % |
| 64 voix | 209 ms | 195 ms | −7 % |
| 64 voix + filtre de nuance | 466 ms | 333 ms | −28 % |

Ces mesures varient d'environ 10 points d'un lancement à l'autre sur l'ordinateur de test (2 cœurs partagés). Le gain vient de la suppression des nœuds intermédiaires et d'une voie rapide de lecture (mêmes calculs, sans les tests par échantillon) ; le calcul du filtre et de l'interpolation reste le même. Seule la tablette dira le gain réel.

## Point 10 — nuance continue et doublures

- **Fondu de couches (CC1).** Sur une piste dont la courbe de modulation est en mode « nuance », ou au clavier quand la roue de modulation agit en « nuance », une note tenue joue ses **deux couches enregistrées** (douce `__p` et forte, même note) en fondu à puissance constante. Un crescendo passe vraiment du timbre doux au timbre fort. Concerne les jeux intégrés qui ont une couche douce enregistrée : cordes VSCO (variante Chambre, solos, trémolos), hautbois, trompette et cor solos ou en sourdine… Les sons d'ensemble par défaut (General MIDI) n'ont qu'une couche : ils gardent la nuance par volume et filtre. Mesure : courbe 0,05 → 1 sur un alto (Chambre) tenu 3 s, −40,6 dB au début (couche douce seule) puis −28,9 dB à la fin (couche forte), contre −26,9 et −29,0 dB pour la même note jouée sans fondu.
- **Doublures décorrélées.** Deux pistes qui jouaient la même note au même instant avec le même jeu d'échantillons rejouaient exactement la même prise, au même écart de justesse : elles s'additionnaient en phase (+6 dB) sans élargir le pupitre. La doublure part maintenant 6 à 14 ms plus tard, avec 3 à 5 centièmes d'écart. Mesure : deux altos identiques = +2,8 à +3,9 dB au lieu de +6 dB. Actif aussi en écoute fidèle : chaque note garde sa prise intacte.

## Point 9 — scène orchestrale et salle mesurées

Réglages → **Scène orchestrale** : Salle mesurée (par défaut) / Calculée / Désactivée.

- **Salle mesurée :** réponses impulsionnelles de **St Paul's Hall, Huddersfield** (RT60 2,1 s), couple ORTF, bibliothèque **MAIR** (H. Lee et C. Millns, Applied Psychoacoustics Lab, University of Huddersfield, **CC BY 4.0**). Positions déduites des réponses : S01 au centre du premier rang (cordes), S11 et S12 au centre du second rang (bois, puis cuivres et percussions).
- Chaque zone reçoit ses **premières réflexions mesurées** (2,5 à 120 ms après le son direct, son direct retiré), au niveau relevé dans la salle : −13,3 dB au premier rang, −7,4 dB au second. La **salle partagée** (envois de réverbération, queue de la scène) devient la salle entière mesurée ; à énergie égale avec l'ancienne salle calculée (écart mesuré 0,0 dB).
- Les ambiances aux lieux particuliers (canyon, grotte, tunnel…) gardent leurs salles calculées.
- Coût : trois convolutions courtes (120 ms) partagées par toutes les pistes, à la place des lignes de réflexions calculées, et la même convolution de salle qu'avant.
- Export : la salle est décodée à la fréquence du fichier (44,1 kHz ou 48 kHz), même son qu'à l'écoute.

Mesure (`tests/stage-32925-browser.cjs`, export réel 44,1 kHz en écoute fidèle) : le même violon gagne 3,2 dB de salle de plus au fond qu'au premier rang. En mode Calculée, la scène reste contournée en écoute fidèle, comme en 3.29.24. Désactivée : son identique à la 3.29.24.

Fichiers : `www/halls/stpauls/` (zone0–2.flac, room.flac, hall.json avec l'attribution), préparés par `tools/banques/mair-32925.py`.

## Point 3 — sons VSCO 2 CE et VCSL réencodés

Les jeux intégrés issus de **VSCO 2 CE** (`vs_*`) et de **VCSL** (`vc_*`), tous deux sous **CC0**, étaient en Ogg Opus mono 40 kb/s. Chaque fichier a été retrouvé dans les WAV d'origine (24 bits, souvent stéréo) par son contenu : empreinte spectrale sur les 6 521 prises des deux bibliothèques, puis corrélation de la forme d'onde, qui donne aussi le point de départ exact et le gain. Le **même extrait** (même début, même durée, même niveau) a été réencodé depuis l'original.

| | |
|---|---|
| Fichiers examinés | 1234 (147 jeux) |
| Remplacés | **1155** (649 VSCO, 506 VCSL), dont **1096 en stéréo** |
| Format | Opus 48 kHz, 96 kb/s en stéréo (64 kb/s pour les prises mono), au lieu de 40 kb/s mono |
| Correspondance | corrélation médiane 0.995, minimale 0.813 (seuil 0,8) |
| Gardés tels quels | 79 fichiers : prise non retrouvée avec certitude (percussions courtes surtout) ou crête qui aurait imposé de baisser le niveau |
| Taille | 16.3 Mo → 39.8 Mo |

- **Niveau inchangé.** Une voix mono passe par le panoramique de la piste (−3 dB par canal au centre) ; une voix stéréo le traverse sans perte : les fichiers stéréo sont donc enregistrés 3 dB plus bas. Contrôle par sondage : niveau identique à ±0,5 dB, corrélation ≥ 0,98 avec l'ancien fichier.
- Les métadonnées du manifeste (niveaux, justesse, timbre mesurés, durées) restent valables : même prise, même extrait. Aucun réimport, aucun projet à modifier.
- **Ce qui change à l'écoute :** largeur stéréo d'origine et détail des attaques et des aigus, pour les variantes Chambre, Solo et Sourdine des cordes, les pizzicati, trémolos, spiccati et staccati, les bois et cuivres solos, la harpe, les claviers et percussions VCSL.
- **Ce qui ne change pas :** les sons d'ensemble par défaut (cordes, bois et cuivres « Ensemble » en General MIDI) ne viennent pas de VSCO ; les remplacer changerait le son de tous les projets, ce sera un choix à faire au prochain tour. Jeux qui gardent des fichiers d'origine : vc_anvil__p, vc_balafon, vc_balafon__p, vc_belltree, vc_bigong, vc_bigong__p, vc_brake, vc_flexatone, vc_framedrum__p, vc_glass, vc_glock, vc_latin, vc_latin__p, vc_marchsnare, vc_marchsnare__p, vc_marimba__p, vc_marktree, vc_ocean, vc_ratchet, vc_siren, vc_slapstick, vc_snare__p, vc_tamb, vc_tamb__p, vc_triangle, vc_upright, vc_vibraslap, vc_wartoms__p, vs_cb_pizz, vs_cb_pizz__p, vs_cb_spic, vs_cl_stac, vs_fl_stac, vs_fl_stac__p, vs_glockgliss, vs_tb_stac__p, vs_tu_stac__p, vs_vc_pizz, vs_vc_spic, vs_vc_spic__p, vs_vc_trem__p, vs_vla_spic__p, vs_vln_pizz__p.
- Détail fichier par fichier : `reports/3.29.25/banques-reencodage.json`. Outil : `tools/banques/reencode-32925.py`.

## Compilation native sans NDK officiel

`tools/native-engine/reconstructed/` : `setup.sh` (une fois), puis `build-so.sh <sources> <sortie.so>`.

- Compilateur et éditeur de liens : clang et lld 18 d'Ubuntu, cible `aarch64-linux-android24`.
- En-têtes C : bionic (miroir AOSP, commit 731631f). En-têtes C++ : libc++ de LLVM 19 configurée avec l'ABI du NDK (`__ndk1`), comme le `libc++_shared.so` de l'APK, repris tel quel. Oboe 1.9.3 (en-têtes du dépôt officiel, `liboboe.so` de l'APK repris tel quel). JNI : en-têtes du JDK, identiques pour arm64.
- libunwind et quelques fonctions de compiler-rt compilées depuis LLVM 19, liées en statique et cachées, comme dans le NDK.
- **Vérification des symboles :** libc, libm et libdl factices générées depuis les fichiers `.map` de bionic, **limitées à l'API 24** ; liaison avec `-z defs` contre elles et contre les vraies `libc++_shared.so` et `liboboe.so`. Tout symbole absent d'Android 7 ou de ces bibliothèques fait échouer la construction. Les fonctions de libc utilisées sont toutes dans la version de base `LIBC`.
- **Contrôle :** les sources 3.29.24 inchangées recompilées ainsi donnent les mêmes 6 fonctions JNI exportées et des imports équivalents à la bibliothèque officielle. Deux constructions dans deux dossiers différents donnent un fichier identique octet pour octet (SHA-256 `6a3f428a…`).
- **Signature :** `tools/cinematic/apksign.py`, schémas v2 + v3 comme les APK précédentes, même certificat de test, vérifiée par `apksigtool verify`.

## Validation

- 203 tests unitaires réussis (les deux fichiers dépendant des WAV Mark absents restent exclus, comme en 3.29.24).
- Nouveaux : `voice-32925-browser.cjs` (parité, fondu, doublure, charge 48 voix, vu-mètres groupés, compatibilité ancien moteur), `idle-32925-browser.cjs`, `stage-32925-browser.cjs`.
- Régressions réussies : `native-graph-integration`, `native-buffer-prepare`, `engine-resets-3295`, `native-command-bridge-32912`, `native-clock`, `native-fallback`, `native-buffer-recovery`, `expression-32923`, `author-32924`, `fidelity-32917` (test de scène adapté : il vérifie toujours que la scène **calculée** est contournée en écoute fidèle), `speaker-32922`, `bank-reader-32918`, `native-engine-parity` (47 cas sur 48 ; le cas « effet réel : delay » varie d'un lancement à l'autre avec le moteur 3.29.24 comme avec le 3.29.25).
- Échouent ici **à l'identique avec les sources 3.29.24** (environnement sans tablette ou attentes historiques) : `live-32920`, `projects-32922`, `stability`, `dropouts`, `performance-voice-3265`, `native-load-guard-3295`.

## À vérifier sur la Galaxy Tab S8 Ultra

1. L'appli démarre et le Diagnostic indique le moteur natif actif avec `caps: voice,meters,sleep`.
2. Lecture d'un gros projet : `voiceNodes` monte pendant la lecture, la charge et les décrochages baissent par rapport à la 3.29.24.
3. Morceau à l'arrêt : `sleepingCompressors` monte après 3 s et la charge à vide baisse.
4. Clavier tactile et clavier MIDI : premières notes, accords, pédale, roue de modulation en « nuance » sur des cordes Chambre (fondu de couches).
5. Scène : comparer Salle mesurée / Calculée / Désactivée sur un tutti, puis un export WAV.
6. Sons VSCO/VCSL : altos, contrebasses, bois et cuivres solos, harpe, timbales, percussions.
7. En cas de son anormal : Réglages → Fil de calcul du son → Standard repasse en WebAudio ; ou réinstaller la 3.29.24.

## Reproduction

```
python3 tools/performance/restore-audio.py <APK 3.29.24 exacte>
python3 tools/banques/reencode-32925.py --vsco <VSCO-2-CE> --vcsl <VCSL> --samples app/src/main/assets/www/samples --apply
python3 tools/banques/mair-32925.py <MAIR-Library-and-Renderer> app/src/main/assets/www/halls/stpauls
PUPITRE_TC=~/pupitre-tc bash tools/native-engine/reconstructed/setup.sh <APK 3.29.24>
bash tools/native-engine/reconstructed/build-so.sh . native-prebuilt/arm64-v8a/libpupitre_audio.so
python3 tools/cinematic/release-32925.py <APK 3.29.24>
```
Sources des sons : VSCO 2 CE (github.com/sgossner/VSCO-2-CE) et VCSL (github.com/sgossner/VCSL), CC0. Salle : MAIR (github.com/APL-Huddersfield/MAIR-Library-and-Renderer), CC BY 4.0.
