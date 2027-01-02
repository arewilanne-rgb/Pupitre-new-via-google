# Pupitre 3.29.35 — Débogage général

Base exacte : 3.29.34 (code 175). Assets seulement. APK : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

## Méthode
1. Lancement des 219 tests unitaires et des 153 tests navigateur, puis relance des 58 échecs, un par un.
2. Relance des mêmes échecs sur les sources 3.29.26, pour séparer les régressions récentes des échecs plus anciens.

Résultats bruts : `reports/3.29.35/sweep-parallele.txt` et `reports/3.29.35/echecs-vs-3.29.26.txt`.

## Bugs corrigés
1. **Dupliquer une piste perdait ses ambiances de section** (bouton de la piste et duplication de plusieurs pistes). Les deux
   boutons copiaient la piste à la main, sans ses ambiances par section. Ils passent maintenant par `track-copy.js`
   (`duplicateTrack`), qui copie ces ambiances et rend dégelable une piste gelée copiée. Ce bug existait déjà en 3.29.26.
2. **Réimporter une banque renommée faisait perdre ses réglages** (régression 3.29.28). Si le fichier d'origine avait
   changé de nom, la mise à jour remplaçait la « source » des instruments. Or le volume, le renfort et la famille sont
   rangés sous cette source. La source et la licence d'avant sont désormais gardées.
3. **Réimport d'une banque identique** (régression 3.29.28). Le simple changement de nom du fichier passait pour une nouvelle version :
   mise à jour complète puis redémarrage. Avec le correctif 2, le réimport répond « déjà installée et à jour ».
   Messages d'import : « ajoutée », « mise à jour : projets et réglages conservés », ou « déjà installée et à jour ».
4. **Banque à un ou deux boutons** (régression 3.29.31). Le panneau prenait la place des simples curseurs. Ces banques
   reviennent aux curseurs.

## Tests mis à jour
- `track-copy` : le garde de version visait « 3.20.0 », qui n'est plus une version future ; il vise maintenant 99.0.0.
- `import-3291` : message « mise à jour » accepté, et contenu du panneau affiché en cas d'échec.

## Échecs restants : déjà présents en 3.29.26, pas des régressions
- **Fichiers de test absents de cet environnement** : banques réelles (« ZIP tronqué »), dossiers `baseline/`,
  `Cinematic-Banks`, AURAS_LIBRARY, PWA_RENDER_OLD. Concerne : expansion, reload, string, vocal, fixes, native-compat,
  optimization, saturation, wave-diagnostic, mark-progressive, epharus/strands-author, scanner, browser, idle, auras,
  bowed-3292/3295/fidelity/tails, decent-lenient.
- **Tests écrits avant des changements voulus** :
  - couleur de console retirée : adapted-color, compare-3283 ;
  - import Decent tolérant : decent-browser ;
  - écoute fidèle par défaut et sons réencodés en 3.29.25 : v316, violin-fixes, legato, ambiance, rock, performance-voice,
    preparation, selective.
- Contrôle manuel de l'un d'eux : la jointure liée de la flûte ne fait pas de trou. L'enveloppe mesurée ne montre que la
  respiration naturelle de l'échantillon, et le test se fondait sur d'anciens échantillons.
- **Lecture légère et sortie audio simulée** (light, light-room, perf, stability, output, dropouts) : dépendent de
  mesures de charge et d'horloge propres à l'environnement de test ; leurs échecs sont identiques en 3.29.26.

## Vérifications après correctifs
- Passent : track-copy, import-3291, bank-manager-3280, bank-update, bank-legacy, bank-duplicate, author-ui, automix,
  bank-reader, ainsi que les 211 tests unitaires.
- Aucun essai sur tablette.
