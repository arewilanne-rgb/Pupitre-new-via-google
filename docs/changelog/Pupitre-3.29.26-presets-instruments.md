# Pupitre 3.29.26 — presets d'effets par instrument, import de Felt & Fog

Base 3.29.25 (code 165) → 3.29.26 (code 166). Seuls les fichiers de `app/src/main/assets/www` changent : moteur natif, Java et sons identiques à la 3.29.25.

## Ce qui change

**137 nouveaux presets**, rangés par instrument, sur 24 effets de piste : Delay Studio (17), Réverbération Studio (12), EQ paramétrique (10), Compresseur Studio (8), Delay (7), Réverbération (7), Espace infini (7), Transitoires (7), Égaliseur (7), Réverbération scintillante (6), Chorus (6), Écho à bande (5), Trémolo (5), Gate rythmique (4), Saturation (4), Compresseur (4), Élargisseur (4), Exciteur (4), Auto-filtre (3), Bande magnétique (3), Lo-fi (2), Vibrato (2), Auto-pan (2), Phaser (1).

Familles : piano, violons, violoncelles et contrebasses, cordes (tous pupitres), bois, cuivres, chœur et voix, harpe et cordes pincées, célesta/cloches/mallets, tambours, guitare, nappes. Les 35 presets existants qui visaient déjà un instrument (cordes épiques, piano en salle, appel de cor…) sont rattachés à leur famille ; **leurs identifiants ne changent pas** (scènes et projets existants intacts).

**Dans la carte d'un effet**, la liste « Preset de cet effet » est rangée en groupes : d'abord « Pour <instrument de la piste> » (violons puis toutes les cordes pour un violon), puis « Général », puis les autres familles, puis « Mes presets ». Une ligne indique combien de réglages sont pensés pour l'instrument.

**Dans « Ajouter un effet »**, 11 chaînes complètes par instrument, faites des mêmes presets, apparaissent en tête sous « Recettes pour <instrument> » :
Piano néo-classique (EQ feutré, compression douce, échos suspendus, salle néo-classique), Piano intime, Piano souvenir, Violon solo lyrique, Violoncelle intime, Bois pastoraux, Cors lointains, Chœur céleste, Harpe féerique, Célesta de conte, Tambours de film.

Instrument de la piste : par identifiant pour les instruments intégrés, par le nom pour les banques importées (« Felt & Fog · Felted Piano » → piano ; banques classées « Raretés » sinon), puis par famille. Les pistes d'une banque absente et le master n'ont pas de groupe « Pour… ».

Inchangé : la liste de la **salle partagée** (réverbération d'envoi) reste celle de la 3.29.25 ; ajouter un effet seul part toujours du « Réglage initial ». Pas de presets par instrument pour l'ampli, la fuzz, la wah, le flanger, le modulateur en anneau (déjà pensés pour la guitare ou les effets spéciaux) ni pour les effets de mastering.

## Import de Felt & Fog (Renger Koning, Decent Sampler)

Les 7 presets FREE (Hoffmann Felted, Frosty Fog, Brian Eno's Fav, Lovely Swarm, Passing Thoughts, Unheimisch, The Darkside) étaient refusés : « effet de bus non pris en charge convolution ».

- **Bus d'envoi** (`decent-buses.js`, `foldSendBuses`) : ces presets envoient une part de chaque couche vers un bus « Reverb » (convolution) et un bus « Delay ». Ce ne sont pas des micros : ils deviennent les effets de l'instrument, l'écho d'abord, puis la salle, au dosage moyen des couches allumées × volume du bus. Le son direct garde son niveau. Les effets coupés dans le preset (écho de Hoffmann Felted) restent coupés. Le menu de salles de l'auteur devient le bouton de piste « Salle de l'auteur » ; les salles absentes du dossier (l'édition gratuite n'en fournit qu'une partie) sont retirées du menu au lieu de bloquer l'import.
- **Cases de couche** : une case marche/arrêt par couche n'est plus prise pour un choix de variante (avant : six programmes « On »). L'état enregistré est gardé, les couches éteintes ne sont pas importées.
- **« Low Cut »** visait le passe-haut de la couche mais déplaçait son passe-bas : une fréquence de filtre ne pilote plus que l'effet passe-bas qu'elle vise (correction générale). Passe-haut et chorus de couche restent ignorés (signalé dans la note de version du preset).
- Boutons de même nom sur plusieurs couches : nom de la couche ajouté (« Vol · Resonator »).
- La liaison CC1 de ces presets (type « labeled_knob », inconnu de Decent) est ignorée comme dans Decent.

- **Scan du stockage : « Échantillon inaccessible »** (2e rapport du 18/11) : Android distingue majuscules et minuscules, pas macOS ni Windows. Un preset qui écrit `samples/Loud_C0.wav` alors que le dossier s'appelle `Samples` échouait. Le scan essaie maintenant la casse écrite puis les variantes courantes des noms de dossiers (`related-path.js`, `tests/folder-case-32926-unit.mjs`) et retient la bonne pour les sons suivants. Le choix d'un dossier et l'import d'un ZIP étaient déjà insensibles à la casse.

Écart connu : quand les couches envoient des dosages différents, la moyenne s'applique à tout l'instrument (signalé à l'import).

Vérifié par `tests/feltfog-32926-browser.cjs` : les 7 vrais presets, avec des WAV de synthèse aux mêmes chemins (les échantillons de l'auteur ne sont pas fournis ici), installés depuis une archive, avec les 8 salles puis avec 3 seulement ; rendu fini et audible, salle et écho présents (`reports/3.29.26/feltfog-32926-browser.json`). Régressions Decent : bank-reader-32918, author-32924, bowed-3297, bank-arts-32630.

## DK Solo Cello Spurs et Erhu (Pianobook)

- **DK Solo Cello Spurs** (« paramètres de zone hors limites ») : converti depuis Kontakt, le preset indique un maintien d'enveloppe de 2 alors que le maximum est 1. Il est ramené à 1 (plein niveau), avec une note à l'import.
- **CC1 et CC11 des conversions Pianobook** : la forme `<binding level="ui" type="labeled_knob" parameter="value" position="N">` est lue comme la forme standard quand N vise un bouton rotatif. DK Solo Cello Spurs : **molette CC1 → Dynamics** (fondu entre les trois couches de nuance), **CC11 → Expression**. Si N vise une case (Felt & Fog), la liaison reste ignorée.
- **Erhu** (« commande non reproductible F → modulator/FREQUENCY ») : le vibrato LFO de l'auteur (coupé dans le preset) et le temps de glissement (à zéro) ne sont pas reproduits ; leurs réglages sont ignorés au lieu de bloquer l'import (le vibrato et le portamento de Pupitre restent disponibles). `silencingDecay` est maintenant pris en charge : jeu monophonique, la note étouffée s'éteint en 0,2 s au lieu de 5 ms.
- Étiquettes d'une lettre (« V », « S ») remplacées par le nom complet de l'auteur (Velocity impact, Taille de la salle…).

Vérifié par `tests/emotion-banks-32926-browser.cjs` (vrais presets, WAV de synthèse) : 114 zones pour le violoncelle, Dynamics et Expression sur CC1/CC11, écart de 28 dB entre Dynamics à 0 et à 1 ; 99 zones pour l'erhu, étouffement avec fondu de 0,2 s ; rendus finis et audibles.

## Volume des banques importées (Felt & Fog, auras:veils)

- **Cause trouvée** : « Mettre au niveau » visait, pour les familles Claviers et Raretés (où arrivent la plupart des banques importées), le piano intégré. Mesuré à vélocité 0,7, il est environ 15 dB plus doux que les cordes (−38 contre −23 LUFS) parce qu'il s'éteint : le bouton **baissait** une banque déjà discrète. Et le réglage s'arrêtait à +18 dB.
- **Correction** : la cible est le niveau commun de l'orchestre de Pupitre (médiane violoncelles, violons, chœur, flûte), mesuré sur le début des notes (1,5 s) pour qu'un piano ou une harpe ne soit plus jugé plus faible qu'une note tenue. Plage portée à ±30 dB. Le gain est limité pour que les notes les plus fortes restent sous −3 dBFS (sinon le limiteur de sécurité écraserait les attaques) ; le message l'indique.
- **À l'import** : chaque instrument d'une nouvelle banque est mis au niveau de l'orchestre automatiquement (réglage `bankAutoLevel`, modifiable ensuite dans « Régler la banque »). Les banques déjà installées : appuyer une fois sur « Mettre au niveau de l'orchestre de Pupitre ».
- La courbe de vélocité des banques Decent était déjà linéaire, comme dans Decent Sampler : inchangée.

Vérifié par `tests/bank-level-32926-browser.cjs` : copie de Felt & Fog 28 dB plus basse → réglée de +21 à +29 dB à l'import, au niveau des cordes ; le bouton redonne la même valeur. `bank-config-3281` : l'étape « lecture légère → salle partagée » échoue aussi avec les sources 3.29.24 d'origine.

## Principes des réglages

Dosages prudents (l'effet soutient l'instrument sans le noyer). Échos : coupe-bas et coupe-haut pour rester derrière la mélodie, retrait pendant les notes plus fort pour les solistes (violon, voix, trompette) que pour les arpèges (harpe, célesta). Salles : pré-délai qui garde l'attaque (archet, souffle, marteau), graves courts. Égaliseurs : bas-médiums allégés (250–400 Hz), dureté retirée seulement quand elle apparaît (bandes dynamiques sur les violons, cuivres, chœur, célesta).

## Vérifications

| | |
|---|---|
| Valeurs | 301 presets dans les bornes de leur effet, identifiants uniques (`tests/fx-presets-32926-unit.mjs`, `tests/effects-unit.mjs`) |
| Rendu | 172 presets rattachés à un instrument rendus sur une note typique de la famille : niveau global de -10.5 à +5.3 dB par rapport au son sec, crête max 0.73, aucun NaN (`tests/fx-presets-32926-browser.cjs`, `reports/3.29.26/fx-presets-32926-browser.json`) |
| Interface | piste Piano : groupe « Pour Piano » en tête, recette « Piano néo-classique » ajoutée (4 effets) ; piste Violons I : « Pour Violons I », « Violon solo lyrique » |
| Régressions | 207 tests unitaires (hors deux fichiers dont les WAV de test ne sont pas fournis), delays-32627, abyss-32621, strands-delay-32631, fidelity-32917, expression-32923, author-32924, native-graph-integration |
| APK | construite par `tools/cinematic/release-32925.py` à partir de la 3.29.25, même signature (`reports/3.29.26/apk-verification.json`) |

Réglages faits à l'oreille sur des sons de test, pas sur la tablette : à ajuster à l'écoute, puis « Enregistrer mon preset ».
