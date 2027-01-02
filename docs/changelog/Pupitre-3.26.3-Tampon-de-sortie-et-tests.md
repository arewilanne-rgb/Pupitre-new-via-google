# Pupitre Cinematic 3.26.3 test

VersionCode 101. Correctif de la 3.26.2 après le premier essai sur la tablette (« moins de grésillement, mais comme
des mini retours en arrière », message « sortie audio instable »).

- Tête de lecture : avec un tampon de 100 ms, `ctx.currentTime` avance par marches de 100 ms ; la tête, recalée
  4 fois par seconde, reculait légèrement à chaque recalage. `displayTime()` (audio.js) lisse l'horloge pour
  l'affichage et la position entendue : jamais en arrière, jamais plus d'un paquet au-delà de l'horloge audio. La
  programmation des notes garde l'horloge brute. Test : 240 relevés, 0 recul (119 relevés où l'horloge brute stagnait).
- Le message « Sortie audio instable » indique la charge du moteur mesurée. La détection de dérive compare des fenêtres
  de 5 s avec un seuil de 5 % : les marches de 100 ms (2 % au plus) ne peuvent pas la déclencher seules. Si le message
  apparaît, l'horloge audio de la tablette ralentit vraiment : le moteur n'arrive pas à suivre en moyenne.
- Construction : `tools/cinematic/release-326x.py <APK 3.26.1>` (version et versionCode lus dans package.json et
  app/build.gradle.kts) ; sans SDK Android, `UBER_SIGNER=<uber-apk-signer.jar>` signe et aligne (v2, v3, même
  certificat de test). APK 3.26.2 et 3.26.3 construites ainsi à partir de l'APK 3.26.1 de l'utilisateur
  (sha256 a18ee480…) : seuls les 6 fichiers JavaScript/worklet modifiés, output-buffer.js et le manifeste changent ;
  2 863 sons identiques.

# Pupitre Cinematic 3.26.2 test

Installer en mise à jour de la 3.26.1. VersionCode 100, même identifiant, même certificat de test.

## Cause trouvée

Les grésillements et l'« effet de retard qui se rattrape » sont deux faces du même problème : le moteur audio de la
WebView n'a pas fini de calculer un paquet de son quand la sortie le réclame. La sortie joue alors un trou
(grésillement) et l'horloge audio prend du retard, puis le moteur calcule plusieurs paquets d'affilée pour rattraper.
C'est exactement la dérive 0,84 puis 1,18 relevée par les diagnostics 3.25.8 et 3.25.9.

La marge dont dispose le moteur est la taille du tampon de sortie. Sur Android, Chromium traduit les trois catégories
de `latencyHint` ainsi (media/base/audio_latency.cc, vérifié dans la version 126) :

| Demande | Tampon sur Android | À 48 kHz |
|---|---|---|
| `interactive` | rafale matérielle (souvent 192 à 256 trames) | ≈ 4 à 5 ms |
| `balanced` | 2 × 10 ms | ≈ 20 ms |
| `playback` | max(rafale, 1024 trames) | ≈ 21 ms |
| durée en secondes | arrondie à la rafale, jusqu'à 8192 trames | jusqu'à ≈ 170 ms |

Les versions précédentes croyaient « équilibré » et « playback » plus grands. En réalité :

- 3.25.8 et avant : sortie haut-parleur en `interactive` → 4 à 5 ms de marge (58 interruptions en 44 s) ;
- mode économie et mastering chargé → `balanced`, *plus petit* que `playback` ;
- 3.25.9 / 3.26.x sur la tablette → `playback` ≈ 21 ms : mieux, mais toujours trop court pour les pointes de calcul
  (blocs FFT des salles, ramasse-miettes du fil audio, cœur ralenti par la chauffe du Snapdragon).

## Correction

`js/output-buffer.js` (nouveau) choisit la demande :

- **Automatique** sur Android : **100 ms** (≈ 4800 trames, environ 5 fois `playback`) ; **170 ms** en Bluetooth.
- **Stable** sur Android : 170 ms (le maximum de Chromium).
- **Faible latence** : `interactive`, inchangé (pour jouer au clavier).
- Ordinateur : catégories des versions précédentes, inchangées.

Le mode économie et le mastering chargé ne réduisent plus le tampon sur Android. L'avance de programmation des notes
grandit de la taille du tampon (0,22 s → ≈ 0,32 s) : le moteur calculant par paquets de 100 ms, une note doit être
programmée au moins un paquet à l'avance. La tête de lecture reste calée sur le son entendu (`outputDelay` inclut déjà
le tampon). Au clavier tactile en mode Automatique, le retard augmente d'environ 80 ms : choisir Faible latence pour
jouer en direct.

Aucun son, effet, preset, réglage de polyphonie ou échantillon n'est modifié.

## Charge du moteur audio (nouveau)

Le garde-fou de fin de chaîne (`pupitre-limiter`, dernier nœud du graphe) mesure maintenant la charge du moteur :
l'écart entre deux blocs successifs vaut le temps de calcul d'un bloc pour tout l'orchestre, un écart plus long
contient de l'attente. Interrogée une fois par seconde pendant la lecture, corrigée selon le nombre de blocs par
paquet. Le son du limiteur est identique (test unitaire).

- Diagnostic : lignes « Tampon de sortie » (demandé / obtenu) et « Charge du moteur audio (estimée) ».
- JSON : `audio.output.renderLoad` = { now, avg, peak }, `requestedBufferMs`, `baseLatencyMs`, `platform`.
- Réglages › Sortie audio : « charge du moteur jusqu'à N % ».
- Au-delà de 90 % pendant 4 secondes de lecture : un message propose Préparer. Rien n'est coupé ni allégé
  automatiquement.

Lecture de la mesure : sous ~80 %, le tampon de 100 ms suffit. Proche de 100 %, la tablette ne calcule plus le son
assez vite en moyenne : aucun tampon ne peut rattraper, il faut Préparer ou alléger le projet (moins de salles
d'ambiance différentes, moins d'effets).

## Mesures sur ordinateur (Chromium 153 Linux, 2 cœurs virtuels)

Temps processeur réel du fil audio (« Realtime AudioWorklet », lu dans /proc) pendant la lecture en temps réel
(échantillons de test générés, mêmes graphes que les vrais sons) :

- modèle Féerie dense, 72 voix : ≈ 50 % d'un cœur ; même graphe en silence : 10 à 20 % ;
- une salle d'ambiance (convolution) : ≈ 8 points ; scène (réflexions) : ≈ 5 ; pupitres de cordes : ≈ 5 ;
  AudioWorklets (limiteur, niveleur, résonance) : 1 à 2 ; chaque voix : ≈ 0,2.
- La sonde de vitesse de Pupitre donne 6,5 % sur cet ordinateur (≈ 4 % sur l'ordinateur des versions précédentes).
- Charge estimée par le nouveau compteur avec un tampon de 100 ms : 0,45 à 0,46 pour 0,48 à 0,49 mesuré par le
  système. Avec un tout petit tampon, l'estimation est plus haute que la réalité (une attente par paquet).
- Profil Android simulé, tampon de 100 ms : avance 321 ms, aucune note en retard, horloge « healthy », aucune
  récupération.

Les rendus hors ligne surestiment beaucoup le coût des notes (toutes les voix d'un export sont branchées dès le
début) : seules les mesures en temps réel sont citées ici.

## Tests

- `tests/output-buffer-3262-unit.mjs` : 5 tests (choix du tampon Android et ordinateur, avance, estimation de charge
  simulée à ±6 points, sortie du limiteur identique). Suite Node : 113/114 ; l'échec `performance-unit.mjs` existe
  déjà sur la 3.26.1 (samples/manifest.json absent des sources compactes).
- `tests/output-3262-browser.cjs` : 4 scénarios (tampons 100 / 170 ms / interactive, lecture sans note en retard avec
  mesure de charge, un seul avertissement de surcharge, profil ordinateur inchangé). 4/4.
- `output-3260-browser.cjs` : mêmes résultats que la 3.26.1 (le test « Diagnostic repair control » échoue aussi sur la
  base). `output-359-browser.cjs` : échecs historiques attendus depuis la 3.26.0 (la dérive ne met plus en pause).
- `preparation-3261-browser.cjs`, `output-browser.cjs`, `dropouts-browser.cjs`, `fixes-browser.cjs` : exactement les mêmes
  succès et les mêmes échecs que la 3.26.1 exécutée dans le même Chromium (échecs liés aux sons absents des sources
  compactes ou à des comportements changés avant la 3.26.2).

Aucun essai sur la tablette par l'assistant. La taille de tampon réellement obtenue apparaîtra dans le diagnostic
(`baseLatencyMs`, attendu ≈ 100).

## Construction

`tools/cinematic/release-3262.py <APK 3.26.1>` (variable `BUILD_TOOLS`) : reprend l'APK 3.26.1, remplace les fichiers
présents dans les sources, garde les sons de l'APK (inutile de compléter les sources compactes), passe le versionCode
de 99 à 100 et signe avec le certificat de test. Non exécuté ici (ni SDK Android ni APK 3.26.1 dans l'archive) ; la
fusion des assets a été vérifiée sur une archive factice. Avec Gradle sur l'arborescence complète :
`./gradlew assembleDebug`.

Fichiers modifiés : `js/output-buffer.js` (nouveau), `js/audio.js`, `worklets/pupitre-dsp.js`, `js/app.js`,
`js/diagnostics.js`, `js/folder-scan.js` (version), `app/build.gradle.kts`, `package.json`.

## Essai demandé sur la Tab S8 Ultra

1. Installer, fermer puis rouvrir Pupitre. Réglages › Sortie audio : laisser **Automatique**.
2. Jouer le même projet sur les haut-parleurs, sans Préparer, une à deux minutes.
3. Noter si le son grésille ou « traîne puis rattrape », et si le message de moteur chargé apparaît.
4. Ouvrir le diagnostic : relever « Tampon de sortie » et « Charge du moteur audio », puis exporter le rapport.

Si la charge reste au-dessus de 90 %, la tablette n'a pas la puissance pour ce projet en direct : Préparer le
morceau. Si le tampon obtenu est resté vers 21 ms, la WebView ignore la durée demandée sur cet appareil : essayer
Stable et transmettre le rapport.
