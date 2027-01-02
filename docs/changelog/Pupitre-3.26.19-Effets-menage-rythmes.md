# Pupitre 3.26.19 — effets d'origine des banques, ménage automatique, rythmes de départ

## Effets d'origine des banques Decent
- `<effects>` de l'instrument gardés à l'import : convolution (IR de la banque copiée dans la banque Pupitre comme région
  muette `__ir`), réverbération algorithmique (taille, amortissement → réponse synthétique), écho en secondes. Écho calé sur
  le tempo (musical_time) non reproduit. manifest[ident].dfx = {version:1, chain}.
- js/dfx-runtime.js : graphe en série entre les notes et le bus de la piste (un par piste et instrument) ; IR préchargée avec
  la phrase ; en direct, tant que l'IR n'est pas prête, notes sans effet ; export : IR préparée, traîne comptée.
- Boutons d'effet du preset (Reverb Mix, Delay Amt, Delay Time, Reverb…) → curseurs de piste (kind 'fx').
- Banques déjà installées : à réimporter pour avoir les effets.
- Tests : epharus-32616 (écho + IR, traîne audible), strands-32617 (IR Plate).

## Ménage automatique des sons inutilisés
- device-check.js autoCleanOrphans : seulement si projet + carnet (lu depuis la base) + historique sont chargés ;
  un son est supprimé s'il est trouvé inutilisé à deux passages séparés d'au moins 12 h ; revérifié juste avant.
- Lancé 45 s après l'ouverture puis toutes les 6 h, jamais pendant la lecture. Réglage « Ménage automatique des sons ».
- Test : autoclean-32619-browser.cjs.

## Rythmes de départ
- 74 styles (au lieu de 28) : Cinéma (hybride, battement de cœur, montée de tension, poursuite, rituel, espionnage, taiko,
  fanfare), Électro (house, trap, drum and bass, breakbeat, synthwave, lo-fi), Pop et rock (toms indé, country, punk,
  Motown), Jazz (swing, balais, bebop, latin jazz), Monde (afrobeat, cumbia, tango, baião, dembow, tabla, reel),
  Trois temps, Six-huit, et nouveaux groupes Cinq temps (5/4 : Mars, mission secrète, 3+2, 2+3, jazz à 5 temps) et
  Deux temps (polka, marche, batucada, cancan). 5/4 et 2/4 ont désormais leurs propres rythmes.
- Test : rhythm-styles-32619-browser.cjs (toutes mesures).

## 3.26.20 — notes longues coupées (Spellsinger)
- Cause : limite de 24 voix par piste (et limite globale) qui libérait toujours la voix la plus ANCIENNE, donc la nappe
  tenue, alors que les notes suivantes (relâchement de 6 s, couche Wicked en double) n'étaient plus que des traînes.
- audio.js releasedVictim : on libère d'abord la voix relâchée depuis le plus longtemps (traîne la plus faible) ; une note
  tenue n'est coupée qu'en dernier recours. Même nombre de voix : aucun coût de calcul en plus. Vaut aussi pour l'export.
- Test decent-browser « 3.26.20 » : note tenue 16 s + 40 notes courtes à relâchement 6 s → la note tenue reste (128 vs
  0,68 avant la correction).

## 3.26.21 — « Espace infini » (réverbération massive façon plugins ambient)
- Nouvel effet d'insert `abyss` (fxrack.js) : 4 passe-tout de Schroeder (densité) → réseau de 8 retards réinjectés,
  matrice de Householder (sans perte), passe-bas dans la boucle (Q −6 dB : gain ≤ 1, stable), 2 LFO sur les retards.
  Caractères : nébuleuse, galaxie, trou noir, écho cosmique, cristal. Réglages : taille, durée (0,5–60 s), densité,
  modulation + vitesse, clarté, coupe-bas, largeur, pré-délai, gel (coupe l'entrée, tient la traîne), dosage.
  Niveau normalisé selon le caractère et la durée.
- 11 préréglages : Nébuleuse, Cathédrale infinie, Galaxie lointaine, Aurore boréale, Trou noir, Abysse sous-marine,
  Écho cosmique, Tunnel, Cristal, Brume du matin, Nappe infinie. Chaînes : « Espace cosmique », « Écho dans le vide ».
- Test : abyss-32621-browser.cjs (traîne selon la durée, stabilité à 60 s, préréglages, coût ≈ 200 ms pour 12 s).
- effects-unit : 147 préréglages. track-copy-browser : échecs déjà présents avant cette version.

## 3.26.22 — « Faire ressortir la mélodie »
- Fiche de piste → Mixage → « Faire ressortir cette piste (mélodie) » (daw/melody-focus.js).
- Mélodie : égaliseur de présence (+1,5 dB vers 4 × sa fondamentale, 1,6–4,5 kHz) et coupe-bas sous son registre.
- Autres pistes : creux à la même présence (−1,5 à −3,5 dB selon le chevauchement de registre), creux autour de
  1,5 × la fondamentale si elles chantent au même endroit, −1,5 dB vers 350 Hz (zone boueuse) et coupe-bas 100/150 Hz
  pour celles qui ne portent pas la basse ; percussions : léger creux de présence seulement.
- Jusqu'à 4 accompagnements dans son registre : Compresseur Studio déclenché par la mélodie (−2 à −3 dB quand elle joue).
- Effets marqués « mf_… » en tête de chaîne ; recalcul = remplacement ; « Retirer » enlève tout ; effets de
  l'utilisateur gardés. Test : melody-focus-32622-browser.cjs.

## 3.26.23 — 12 String Acoustic (Pianobook)
- Refusé « paramètres de zone hors limites » : volume de groupe +15 dB (> +12). Limite portée à +24 dB (import et banque).
- Filtre passe-bas de l'instrument (lowpass_4pl…) rejoué dans la chaîne d'effets (type « lp »), bouton Tone en table.
- `factor` des boutons (Reverb 0–100 % × 0,01) ; boutons d'effet en table ; noms attack/decay/sustain/release en minuscules
  traduits. Chorus non reproduit (ignoré).
- Couches Finger Style / Tremolo / E-bow / Sub-Low-High V-Bow en curseurs ; préréglages : Aux doigts, Trémolo,
  Nappe E-bow, Archet et doigts, Ambient. Test decent-lenient « 3.26.23 ».

## 3.26.24
- 12 String Acoustic refusé « Boutons d'instrument invalides » : 17 boutons, limite à 16. Limites portées à 32 boutons par
  instrument, par région et dans le projet. Test decent-browser « 3.26.24 » : vrai preset installé (sons de test),
  17 boutons, chaîne lp + réverb + écho.

## 3.26.25 — salles pour les cordes et vérification des effets
- Réverbération Studio : Cordes épiques, Cordes émotion, Adagio cathédrale, Ostinato épique, Violon solo lyrique,
  Violoncelle chaleureux. Espace infini : « Halo de cordes ». Recettes : Cordes épiques, Cordes émotion, Adagio infini,
  Ostinato épique (la salle Studio est préparée avant l'ajout). Test string-reverbs-32625 ; effects-unit 154 préréglages.
- daw/fx-audit.js + fx-audit-ui.js : « Vérifier les effets » (console Effets et mixeur). Par piste : sources de
  réverbération (salle d'Ambiance, effets d'insert, réverb de la banque, réglages fins, pièce de Violin Experiments),
  échos superposés, doublons exacts, compresseurs empilés, trop d'égaliseurs, limiteur de piste, compresseur après la
  réverbération ; master : réverb + salle/pistes, limiteurs multiples ou pas en dernier ; salle du morceau forte ; charge.
  Corrections annulables : couper la réverb/l'écho de la banque, retirer un doublon ou un limiteur, réordonner,
  « Tout corriger ». Le halo léger des recettes de cordes (Espace infini ≤ 20 %) n'est pas signalé.
  Test decent-browser « 3.26.25 ».

## 3.26.26 — rendu sonore général (sans coût de calcul notable)
- Déjà en place, vérifié : anti-clics des notes (attaque 8 ms, fin `fadeVoiceEnd`, vol de voix 30 ms, arrêt 0,12 s,
  muet/volume lissés), limiteur à anticipation −1 dBFS, finition −14 LUFS, salle et écho partagés (`sendRev`).
- Compensation des aigus (`makeHfComp`, `hfShelfCoefs`, `setHfComp`, `settings.hfComp`) : Chromium lit les sons
  transposés ou à une autre fréquence par interpolation linéaire (mesuré : −1,5 dB à 10 kHz, −3 dB à 14 kHz, −5 dB à
  18 kHz ; à 48 kHz sur la tablette, toutes les notes). Un IIRFilterNode (plateau RBJ, pente 0,5, 14,5 kHz, +6,25 dB)
  entre `chain.output` et `masteringIn` : écart résiduel ≤ 0,2 dB jusqu'à 16 kHz. Export 44,1 kHz : 65 %. Absent des
  rendus bruts (Figer, analyse) : une piste figée est compensée une fois à la lecture.
- Réserve automatique (`headNode` avant le garde-fou, `headroomWindow`, `setAutoHeadroom`, `settings.autoHeadroom`) :
  réduction maximale du garde-fou mesurée chaque seconde (worklet : `grMin` dans le message `load` ; moteur natif :
  `DynamicsCompressor.reduction` lu à chaque passage du programmateur) ; > 1 dB → −0,75 dB (−1,5 dB au-delà de 3 dB),
  plancher −6 dB ; 10 s calmes → +0,5 dB. Lecture seulement. `audioStats().headroomDb`.
- Salle partagée (`song.sendRoom` = { preset, name, params }, `setSendRoom`, `wireSendRoom`) : les envois de
  réverbération des pistes passent par une réverbération Studio choisie (préréglage, mix 100 %) au lieu de la salle
  d'origine. Feuille `daw/send-room-ui.js` (bouton « Salle : … » du master dans le mixeur). Préparée d'avance
  (`prepareStudioReverb`) ; comprise dans `preload`, `preparedSignature`, le rendu hors ligne et le fichier projet.
  « Vérifier les effets » : `pool-reverbs` (≥ 2 pistes sans Ambiance avec une réverbération Studio d'insert) → retire
  l'insert, envoi équivalent `sendFromMix(mix)` = sin(m·π/2)/1,25, salle reprise de la première piste. Hors « Tout corriger ».
- Clips audio : fondus de 3 ms au début et à la fin de chaque lecture (découpe, rognage, départ au milieu).
- Test `tests/sound-32626-browser.cjs`.

## 3.26.27 — échos de musique de film et garde de stabilité
- Delay Studio : rythmes 1/1 et 1/2. ; réglage avancé « Ondulation des répétitions » (`mod`, oscillateur 0,37 Hz sur
  les deux lignes de retard, ±3,2 ms au plus, créé seulement si `mod` > 0 : anciens préréglages inchangés).
  Préréglages : Épique large, Ostinato épique, Appel de cor lointain, Impact de bande-annonce, Émotion, Adagio suspendu,
  Piano souvenir, Halo de chœur, Rêve flottant ; Écho à bande : Bande nostalgique. Recettes : Mélodie épique, Solo
  émotion (écho avant la salle). Test `tests/delays-32627-browser.cjs` (répétitions, retrait de 8,6 dB sur note tenue).
- Garde de stabilité (`stabilityGuard`, audio.js) : en mode Automatique sur Android, ≥ 2 trous comptés par
  `playbackStats` pendant une lecture, ou horloge « irrégulière » → `stableAuto` (tampon 170 ms via `wantedHint`),
  appliqué à l'arrêt (`stablePending`, quand plus aucune voix ne sonne) ; `settings.autoStable` retenu
  (`configureOutput({ autoStable })`) ; un appui sur « Automatique » revient à 100 ms. Déjà à 170 ms : ≥ 4 trous →
  lecture légère. Un seul message (le message « Sortie audio instable » n'est pas doublé). Test
  `tests/stability-32627-browser.cjs` (vraie lecture, compteur simulé).
- Tests output-* : mêmes échecs qu'en 3.26.26 (scénarios de dérive d'horloge des 3.5.8–3.5.9, antérieurs).

## 3.26.28 — où part le calcul, et lecture légère plus efficace
Mesures (Chromium Linux, vrais sons de l'APK servis hors du dépôt ; fil du rendu hors ligne lu dans /proc, sans le
JavaScript de préparation). Morceau dense (modèle Néo-classique, 7 pistes, ≈ 23 voix) : ≈ 40 % d'un cœur en direct
(« AudioOutputDevice », moteur natif) — mesure temps réel trop bruitée ici (± 8 points) pour des écarts fins.
- Traitements fixes (rendu hors ligne, % d'un cœur) : réverbération de la console 4 s 3,9 ; salle « chaude » 2,8 ;
  5 pupitres de cordes 2,4 (dont modulation 1,5) ; 28 filtres d'inserts 1,8 ; compresseur 0,34 ; compensation
  des aigus non mesurable.
- Par note : un son stéréo lu à une autre hauteur ≈ 0,2 à 0,4 % ; courbes, gains, panoramique, vibrato : quelques
  centièmes. Réalisme & émotion : violoncelle (pr_cellos, stéréo, 2 couches) 0,98 % (0,24 sans le mode), piano
  (pr_piano) 0,73 % dont 0,37 pour les 3 résonances. Une 2ᵉ couche de nuance = 0,42 %. Résonance en mono essayée :
  aucun gain mesurable, abandonnée. Decent : couche au volume nul déjà jamais lue (`dropVoice`).
- Lecture légère (`performance-voice.js`) : une seule couche de nuance par note (la plus présente sur la note, courbe
  = somme en puissance des couches, soit le même niveau) : violoncelle 0,91 → 0,49 %, piano 0,78 → 0,44 % par note.
  Écoute seulement (jamais l'export, Préparer, ni les notes jouées au clavier). `performanceMetrics.lightLayers`.
- Garde de stabilité : tampon agrandi en attente de l'arrêt mais ≥ 4 nouveaux trous pendant le même morceau →
  lecture légère tout de suite.
- « Vérifier les effets » : réverbération de la console (> 30 %) sur des pistes qui ont déjà leur salle →
  correction `console-reverb-off` (hors « Tout corriger ») ; la console compte dans la charge.
- Test `tests/perf-32628-browser.cjs`. Outils de mesure (hors dépôt) : rt.cjs (fils en direct), voice2.cjs (coût par
  voix), micro.cjs / micro2.cjs (traitements isolés) — décrits ici pour les refaire.

## 3.26.29 — diagnostic de la tablette du 8 nov. (3.26.28) et réponses
Rapport : Bluetooth, Stable (171 ms), fil natif, lecture légère active (auto). `playbackStats` : 0 trou sur 68 s, fil
principal sain ; horloge audio à 84–94 % du temps réel dès 20–24 voix (99–100 % sous 15), 184 fins de notes coupées
par la limite de 24 voix. Graphe : 11 bus, 22 effets d'insert, 5 racks d'ambiance, 3 salles, 3 modules de mastering.
Le moteur natif ne fait pas apparaître ses retards dans `playbackStats` : l'horloge reste le signal fiable.
92 banques, 11,8 Go (deux banques importées de 1 135 Mo identiques en taille : doublon probable).
- Lecture légère : réverbérations d'insert des pistes (spaceverb, abyss, shimmer, reverb) retirées du rack
  (`lightRack`, `wireRack`) et remplacées par un envoi après la prise (`b.lightSend`, sin(dosage·π/2), somme en
  puissance) dans la salle partagée ; sans salle choisie, salle provisoire = première réverbération Studio retirée
  (`lightRoomParams`, `wireSendRoom`). `applyLight()` remplace les appels directs à `setLightPerformance`. Jamais
  hors ligne (export, Préparer). `lightRackInfo(id)`.
- Diagnostic v5 : `project` = instruments, effets actifs par piste, ambiance, envois, boutons, état léger du rack,
  effets du master et du mastering, console, salle partagée, remarques de « Vérifier les effets » (ni notes ni son).
- Test `tests/light-room-32629-browser.cjs`.

## 3.26.30 — composer mieux (orchestration, motifs, tempo, articulations) et accompagnement préparé
- Historique visible (`daw/history-ui.js`, appui long ou clic droit sur Annuler) : étapes décrites par comparaison du
  projet avant / après (`describeStep`), `historySteps`, `travel(n)` (state.js, `pastAt` / `futureAt`).
- Orchestration (`daw/orchestra-check.js`, `orchestra-ui.js`, bouton du master dans le mixeur) : carte des registres,
  ≥ 4 tenues entre Do3 et Sol4 sur 2 mesures (« boue », correction d'octave sur la plage), intervalles serrés sous Do3,
  mélodie couverte (± 5 demi-tons autour de sa médiane), tessiture (repli) et zone confortable, doublure conseillée.
- Motifs (`daw/motifs.js`, `motifs-ui.js`) : 15 motifs en notes de l'accord (ostinatos, arpèges, appels, basses,
  timbales, cascade), suivent `chordAt` mesure par mesure (sinon la tonique), octave selon `comfort` ; « Garder comme
  motif » (clip → `settings.userMotifs`, 60 au plus). Boutons « Motifs » (piste) et « Garder comme motif » (clip).
- Tempo dessiné et respiration (`daw/tempo-curve.js`, `tempo-curve-ui.js`, feuille Tempo) : points `drawn` / `breath`
  en mesures fractionnaires (quart de temps), Douglas-Peucker ±0,6 bpm, 250 points au plus ; respiration = ralenti
  sur 2 temps avant chaque phrase (silence ≥ ¾ de temps dans la mélodie, sinon sections, sinon 4 mesures) puis
  a tempo. `tempoPoints` marque `auto` ; règle : une bande « rubato ». Fichier projet : mesures fractionnaires.
- Articulations de banque (`daw/bank-arts.js`, `bank-arts-ui.js`, feuille de piste) : `track.artMap` { mode : id
  d'instrument de la même banque } (Decent installe chaque articulation comme un instrument), « Deviner d'après les
  noms » ; `songEvents` joue l'instrument relié (`artInstrument`), même bus ; piano roll : modes reliés proposés ;
  `dfxGraphFor` garde jusqu'à 3 graphes d'effets de banque par piste (`b.dfxAlt`).
- Accompagnement préparé automatiquement (`daw/autoprep.js`, réglage `settings.autoPrep`) : après 5 s sans changement
  du projet et hors lecture, rendu « Figer » (4 canaux : direct + retours) de toutes les pistes MIDI sauf la dernière
  modifiée ; en mémoire seulement (`setTransient`, assets.js) ; `listenSong` le substitue (`setBackingProvider`,
  `__listen: 'backing'`) si la signature correspond encore ; `playAudio` `split4` ; rendu de fond en pause pendant la
  lecture (`yieldWhile`, `OfflineAudioContext.suspend` toutes les 4 s). Pas de tempo variable, de solo, de
  déclenchement par une autre piste, ni au-delà de 4 min.
- Moteur natif (point 5) : non réalisable ici (pas de SDK/NDK) → `PLAN-MOTEUR-NATIF.md`.
- Tests : orchestra-32630, motifs-32630, tempo-curve-32630, bank-arts-32630, autoprep-32630.

## 3.26.31 — banques Decent : écho calé sur le tempo (VT Strands)
Vérification des presets envoyés (convertisseur réel sur les fichiers) :
- VT Strands (11 presets) : écho `delayTimeFormat="musical_time"` ignoré jusqu'ici (dosé de 15 à 32 % dans 7 presets,
  réinjection 40 %). Converti : table Decent 0…20 (`MUSICAL_TIME`, decent.js : 1/64 triolet … ronde pointée, en
  noires ; 13 = noire, 12 = croche pointée, 7 = double croche), `beats` dans la chaîne ; dfx-runtime : temps =
  noires × 60 / tempo (`setDfxTempo`, audio.js), `retime()` au changement de tempo, retard créé avec 4 s de marge
  (il était limité à 1 s). « Delay Amt » devient le bouton « Écho » ; « Delay Time » gardé à la valeur du preset.
  Enveloppe d'origine 4,9 s / 7,6 s / 50 % : voulue par le preset (nappe), préréglages « Jeu immédiat » etc.
  Nouveaux : « Écho de film », « Sec et proche ». Les banques déjà installées gardent leur conversion : réinstaller.
- Epharus : fidèle (menu « Reverb Type » non repris, IR par défaut gardée). Fragile Violins : la lune (CC1) agit bien ;
  message « aucune couche » trompeur retiré quand le bouton agit sur au moins une couche. 12 String : chorus non
  reproduit (à 0 par défaut). Spellsinger, saxophone : rien de perdu.
- Test `tests/strands-delay-32631-browser.cjs` ; strands-32617 : 7 préréglages.

## 3.26.32 — bibliothèque de motifs enrichie
- 39 motifs en 9 styles (Épique, Néo-classique, Féerie, Folk, Nordique, Tension, Romance chinoise, Jeu vidéo, Basses) ;
  nouveaux : ostinato 3+3+2, accords de cuivres martelés, montée héroïque, basse d'Alberti, ondulations, notes isolées,
  ligne de violoncelle, boîte à musique, frémissement aigu, grattage, roulement de banjo, bourdon et quinte, cor de
  guerre, danse nordique, chant de guerre, pulsation au demi-ton, cluster grave, battement de cœur, phrase d'erhu,
  glissando de guzheng, arpège d'aventure, ostinato de combat, basse en octaves, pédale tenue.
- `fams` (familles conseillées), `e` (énergie 1…3), `suggestedFor(instId)`, `MOTIF_STYLES`.
- `motifNotes(…, options)` : densité (½ / 1 / 2), octave (±1 après la zone confortable), renversement (+1 / +2 notes
  de l'accord), nuance (×0,72 / 1 / 1,2), évolution (crescendo / decrescendo sur la durée), dernière mesure (accord
  tenu fondamentale + quinte, ou respiration : demi-mesure de silence), jeu humain (léger retard 0 à 1/40 de temps,
  jamais d'avance : la note reste dans sa mesure, ±6 % de vélocité, déterministe).
- Feuille : filtres (pour l'instrument, favoris `settings.motifFavs`, mes motifs, tous, styles), réglages retenus
  (`settings.motifOpts`), écoute avec les réglages, renommer / supprimer ses motifs.
- Test `tests/motifs-32630-browser.cjs` étendu (39 motifs × 3 instruments × 2 jeux de réglages dans la tessiture).
