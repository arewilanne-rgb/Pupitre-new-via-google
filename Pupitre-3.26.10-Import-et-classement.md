# Pupitre 3.26.10 — import Decent tolérant et classement des instruments

## Import Decent Sampler (Pianobook)
- XML réparé comme le lit Decent Sampler (JUCE) : attribut répété (dernière valeur gardée), « & » non échappé, octets avant `<?xml`.
- Presets avec interface : version statique fidèle à l'état par défaut. Boutons de volume (AMP_VOLUME instrument/tag/groupe)
  appliqués à leur valeur par défaut ; `ui`, `effects`, `modulators`, `midi`, `buses` retirés ; commandes d'effet ignorées ;
  attributs racine inconnus (`pluginVersion`) retirés ; `seqMode="random"` → rotation. Une note explique ce qui a changé.
- Toujours refusé : commandes qui changent ce qui joue (articulation, activation de groupes, menus) avec la commande nommée.
- Violin Experiments garde son choix d'articulation dédié.
- Fichiers macOS `._*` et dossiers `__MACOSX` ignorés (scan, ZIP, choix de preset) au lieu d'être signalés en erreur.
- Vérifié sur Tenor Saxophone (Pianobook) : 421 régions, 31 notes, 3 nuances, 3 micros + plungers.

## Choix d'instrument
- Puces : Tout, Récents (12 derniers choisis), ★ Favoris (étoile sur chaque instrument), Mes banques (par banque, la plus récente d'abord).
- Tri mémorisé : Par famille / Ajout récent / A → Z.
- Section « Derniers ajouts » (30 jours) en tête de « Tout » ; date d'ajout et nom de banque sur les instruments importés.
- Recherche aussi par nom de banque.

## Version
- versionCode 108, versionName `3.26.10-cinemaHD-test` (même longueur que la chaîne du manifeste binaire de base).
- Tests : tests/decent-lenient-32610-browser.cjs (3/3), tests/picker-32610-browser.cjs, decent-browser.cjs (9/10, FLAC : échantillons de test absents des sources).

## 3.26.11
- Spellsinger refusé (« control → amp/AMP_VOLUME ») : les boutons génériques `<control>` de Decent sont maintenant lus comme les
  `<labeled-knob>`. Paramètres fixés à leur valeur par défaut : volume, attaque, déclin, maintien, relâchement, panoramique, accord ;
  traductions linéaire et en table prises en charge. Les menus, boutons d'activation et choix d'articulation restent refusés.

## 3.26.12 — boutons d'instrument réglables par piste
- Les boutons Decent qui règlent un volume de couche, l'attaque, le déclin, le maintien ou le relâchement (traduction linéaire)
  deviennent des curseurs « Boutons de l'instrument » dans la fiche de la piste (t.instCtl = {inst, v:{cN:0…1}}).
- Une molette MIDI liée à une couche (<cc number="1"> → tag) devient aussi un curseur (« Wicked · CC1 » sur The Spellsinger).
- Lecture : audio.js setTrackControls / regionControls ; une couche à 0 n'est pas jouée (pas de voix). Préparer et l'export
  en tiennent compte (signature du mélange préparé incluse).
- Données : r.ctl = [{c,p,lo,hi,d}] sur chaque région, I.controls = [{id,label,d,kind,lo,hi}] ; validés à l'installation et dans le projet.
- Les presets déjà installés en 3.26.10/11 gardent leurs valeurs figées : les réimporter pour avoir les curseurs.
- Tests : decent-lenient-32610-browser.cjs (5/5), decent-browser.cjs (10/11, FLAC sans échantillons de test).

## 3.26.13
- The Spellsinger refusé (« Paramètres importés invalides ») : bornes `end`/`loopEnd` écrites au-delà de la longueur réelle
  du WAV (conversion depuis Kontakt). Elles sont ramenées à la fin du fichier comme le fait Decent ; boucle vide → sans boucle.
- Le message d'erreur des paramètres importés nomme maintenant le paramètre et la région.

## 3.26.14 — la courbe Modulation pilote la molette CC1 du preset
- Un bouton importé d'une molette `<cc number="1">` (cc:1 dans I.controls) suit la courbe Modulation (t.auto.mod) de la piste
  pendant chaque note (song.js → opts.ctlCurve ; audio.js : GainNode programmé sur la durée de la note, dernière valeur gardée
  pendant le relâchement). Pour ces instruments, la courbe ne pilote plus les nuances (fidèle à Decent).
- Sans courbe dessinée : le curseur de la piste s'applique. Préparer et l'export suivent la courbe.
- Test : decent-browser.cjs « 3.26.14 » (couche à 0 → 1 sur 2 temps : niveau ×7,8 entre début et fin).

## 3.26.15 — préréglages des boutons d'instrument
- js/inst-presets.js : préréglages repérés par le nom des boutons (survivent à une réinstallation).
  The Spellsinger : Voix claire, Clair-obscur, Nappe lente, Incantation détachée, Bourdon profond, Murmure lointain.
  Tenor Saxophone : Proche intime, Club de jazz, Film noir, Sans plungers.
  Violin Experiments (réglages Mark) : Naturel sec, Intime feutré, Mi-expérimental, Expérimental, Sombre cinéma, Lointain voilé.
- Fiche de piste : puces « Origine » + préréglages + mes préréglages (★, supprimables), champ « Enregistrer ».
  Mes préréglages : state.settings.ctlPresets[clé des boutons | 'mark:violin-experiments'].
- Le Tenor Saxophone installé en 3.26.10 n'a pas de boutons : le réimporter.
- Tests : decent-lenient (6/6), decent-browser (12/13, FLAC), mark-progressive-browser (puce « Sombre, cinéma » dans la vraie interface).

## 3.26.16 — Epharus (Venus Theory) : molette → bouton, filtre de couche et son enveloppe
- `<cc><binding type="control" level="ui" position=N parameter="VALUE">` : la molette tourne la N-ième commande de
  l'interface ; ce bouton devient un curseur de piste marqué CC (CC1 suit la courbe Modulation).
- Tables de traduction (`translation="table"`) en direct pour les volumes (fondu entre couches) ; nombres tolérants (« 0.0. »).
- Filtre passe-bas de groupe (`<group><effects><effect type="lowpass">`) → r.filterHz/filterQ ; bouton de filtre en table →
  r.ftab + r.fx0 (position) ; enveloppe `<modulators><envelope>` sur FX_FILTER_FREQUENCY (modBehavior add) → r.fenv,
  programmée sur la fréquence du filtre pendant la note et au relâchement. Boutons Résonance et enveloppe du filtre réglables.
- Retirés : attackCurve/modVolume, trigger="attack". Délai et réverbération à IR d'Epharus non reproduits (Ambiance Pupitre).
- Préréglages Epharus : Brume lente, Ouverture totale, Sombre fermé, Résonant, Pulsation courte, Seconde couche.
- js/ctl-table.js (tables partagées). Test : tests/epharus-32616-browser.cjs (vraie banque, 10 presets, enveloppe audible).

## 3.26.17 — Strands (Venus Theory)
- `<midi><velocity><binding type="effect" FX_FILTER_FREQUENCY modAmount>` : vélocité → filtre. Le filtre visé (effectIndex ou
  « position » = rang de l'effet) se ferme de amt × (1 − vélocité) sur la course de sa table (approximation de Decent).
  Filtre secondaire (lowpass_1pl) → second passe-bas doux (Q −3 dB) ; filtre principal → décalage de sa position.
- Bouton Decent `velocity_binding ENABLED` → curseur « Filtre selon la vélocité » (0 = coupé, 1 = comme le preset).
- `groupIndex` pris en compte ; `<noteSequences>` retiré. r.vf = {amt, x0, main, tab}.
- Préréglages Strands : Crescendo lent, Jeu immédiat, Feutré sombre, Souffle qui s'ouvre, Timbre égal.
- Test : tests/strands-32617-browser.cjs (vraie banque : 11 presets ; note douce plus sombre ; curseur à 0 rétablit).

## 3.26.18 — presets à sélecteurs (Fragile Violins Free, LØ)
- États de boutons / options de menu qui activent des groupes (ENABLED=true) → une variante statique par choix audible
  (groupes Silence/volume 0 écartés) ; nom tiré du groupe (A01_Vita_M02_Warp → « Vita · Warp »). decentVariants(text),
  staticDecent(text,{variant}). L'import crée un instrument par variante.
- Positions de groupe résolues sur l'ordre d'origine ; `groupTags` ; bindings d'interface (VISIBLE, OPACITY, CURRENT_FRAME…)
  ignorés ; valeurs de démarrage fixed_value des boutons ignorées ; molette ciblant un bouton par `tags`.
- Effet de couche `gain` : niveau intégré au volume, ou curseur en dB (p AMP_DB) s'il est piloté ; premier passe-bas de
  tout type (lowpass_1pl compris) pilotable.
- Fragile Violins Free : 3 instruments (Vita · Mix, Warp, Soma), curseurs Volume et « Nuance (lune) · CC1 » (volume +
  brillance ; suit la courbe Modulation). Préréglages Pianissimo, Mezzo, Forte. Réverb intégrée non reproduite.
- Tests : decent-lenient (7/7, vrai preset), decent-browser « 3.26.18 » (import d'un preset à sélecteurs).
