# Pupitre Cinematic 3.28.1 — réglages de banque, niveaux, chœurs réunis, scènes Spellsinger

APK ARM64, paquet `fr.pupitre.atelier.cinematic`, code 138, même certificat de test : installer par-dessus la 3.28.0.
Le moteur natif (DEX, ressources, trois bibliothèques) est repris octet pour octet de l'APK 3.28.0 fournie par
l'utilisateur ; seule l'interface (`assets/www`) change. Construction : `tools/cinematic/release-328x.py` (voir plus bas).

## Réglages par banque (`js/bank-config.js`, `js/bank-config-ui.js`)

Réglages gardés dans `settings.bankConf`, par instrument (clé = source + nom, valable après réinstallation) :

- **Famille** : les instruments importés arrivent tous dans « Raretés ». La famille est devinée d'après le nom
  (`guessFamily`, anglais et français) : une banque ajoutée est rangée d'office ; les banques déjà installées ne le sont
  qu'avec l'accord de l'utilisateur (bloc « Ranger automatiquement » du gestionnaire). La famille règle le rangement, la
  place sur scène, les ambiances, les motifs, les conseils d'orchestration et le jeu expressif d'office.
- **Volume** (±18 dB, `bankGain` appliqué à chaque note des jeux à zones) et **mise au niveau** : trois notes tenues 3 s
  rendues hors ligne, comparées à l'instrument de Pupitre de la même famille (`suggestLevel`). Par instrument (feuille
  « Régler ») ou pour toutes les banques (bloc « Volume des banques »). Mesuré sur la vraie banque VT Strands : ses 11
  instruments jouaient 1,5 à 15 dB sous les violoncelles de Pupitre ; après réglage, tous à 0,2 dB près.
- **Réverbération de la banque** : celle de la banque, salle partagée du morceau, ou coupée (`bankReverbMode`).
- **Nouvelles pistes** : jeu lié et rôle de la roue donnés aux pistes qui prennent l'instrument (`applyTrackDefaults`).
- Le mélange préparé tient compte de ces réglages (`bankSoundSignature` dans sa signature).

Accès : gestionnaire de banques → « Instruments et détails » → « Régler » ; fiche de piste → « Régler la banque ».
Le gestionnaire signale aussi les banques probablement installées deux fois (`probableDuplicates`).

## Performances : réverbérations de banque (`js/dfx-runtime.js`, `audio.js`)

- Une convolution de banque dont le dosage est nul n'est plus calculée (débranchée de son entrée, rebranchée dès que le
  dosage remonte). La sortie reste stéréo : débranchée, elle redevenait mono et le panoramique de la piste la jouait
  3 dB moins fort.
- En lecture légère, la réverbération de chaque banque passe dans la salle partagée (`refreshBankFx`, `b.bankSend`) :
  une convolution au lieu d'une par piste. Écoute seulement ; l'export et Préparer gardent le réglage choisi.
- Mesure (rendu hors ligne, ordinateur de test, 6 pistes avec la réverbération d'une banque Decent) : 24,7 % du temps
  réel avant ; 1,1 % à dosage nul (24,4 % avant) ; 4,5 % avec la salle partagée. Aucune mesure sur la tablette.
- Envoi équivalent calibré dans le moteur (`ROOM_SEND` = 1,3 : même énergie ajoutée à 0,4 dB près).

## Banques fournies : audit et corrections

Niveau joué de chaque instrument mesuré (`reports/banks-3.28.1/niveaux-instruments-fournis.json`) et couverture des jeux
« Présence » relue dans le manifeste.

- Les six ensembles vocaux Présence ne couvraient que 7 à 12 notes chacun et jouaient 14 à 17 dB sous l'orchestre.
  Ils sont **réunis en deux chœurs** : « Présence · Chœur réel Ah » (MIDI 43-82) et « Chœur réel Ou » (54-82), mêmes
  segments audio (`tools/banques/merge-presence-choirs.py`, idempotent). Niveau égalisé note par note
  (`presence-choir-gains.json` : de 14 dB d'écart à moins de 3) et remonté au niveau du chœur fourni (écart 3,3 dB).
  Limite : entre MIDI 52 et 56 les voix sont transposées de 4 à 6 demi-tons.
- **Retirés du choix d'instrument** (`retired` dans `performance-catalog.js`), toujours joués dans les morceaux qui les
  utilisent, avec un bouton « Passer à … » dans la fiche de piste : les six ensembles vocaux d'origine, les deux études
  de legato de cordes (12 et 10 notes, notes de 0,3 à 2 s) et les deux solos vocaux legato (tenues de 0,3 à 3 s, dont
  certaines de moins d'une seconde). Aucun fichier audio n'est supprimé.
- Non modifiés : les niveaux du piano (11 dB sous la médiane, à cause de son extinction) et des contrebasses (12 dB
  au-dessus) : les changer déplacerait l'équilibre de tous les morceaux existants.
- Constat sans correction possible ici : les jeux General MIDI (cordes d'ensemble, la plupart des bois et cuivres,
  claviers secondaires) sont des sons de 2,7 s en Opus mono ; seuls de nouveaux enregistrements les amélioreraient.

## The Spellsinger : 12 préréglages « scène »

`js/inst-presets.js` : en plus des 6 préréglages de boutons, 12 scènes (✦) règlent les boutons et posent des effets de
piste (identifiants `ip_…`) : Cathédrale, Chœur fantôme, Sous la crypte, Écho de cérémonie, Litanie pulsée, Galop des
sorcières, Vieil enregistrement, Voix qui tourne, Trou noir, Chant de près, Appel dans la brume, Possession. Les effets
d'une scène sont remplacés par ceux de la suivante et retirés par « Origine » ; les effets posés par l'utilisateur ne
sont jamais touchés. Le mécanisme (`fx` dans un préréglage, `sceneRack`, `withScene`) sert à toute banque.

## Non repris

Le travail Low Whistle (3.26.33) reste absent, comme demandé pour la 3.27.0.

## Vérifications sur ordinateur

- 129 tests unitaires.
- `tests/bank-config-3281-browser.cjs` (7 scénarios) : classement, +6 dB mesurés, modes de réverbération (salle
  partagée à 0,4 dB de la banque), convolution débranchée en direct, lecture légère, réglages de piste, interface,
  mise au niveau de toutes les banques.
- `tests/spellsinger-scenes-3281-browser.cjs` : 18 préréglages tous différents, effets valides, pose / remplacement /
  retrait dans la vraie fiche de piste, rendus distincts.
- `tests/presence-choirs-3281-browser.cjs` (vrais sons de l'APK dans `build/base-assets/samples`, sinon ignoré) :
  chaque note des deux chœurs sonne, à ±22 cents, niveau égal à 3,2 dB près.
- Suites existantes relancées : voir `reports/banks-3.28.1/regression.txt`.

Aucun essai sur la tablette : gains de calcul, niveaux à l'écoute et installation restent à confirmer sur l'appareil.

## Construire

```sh
UBER_SIGNER=uber-apk-signer.jar python3 tools/cinematic/release-328x.py Pupitre-Cinematic-3.28.0-natif-test-arm64.apk
```

Remplace `assets/www` dans l'APK de base, met à jour la version du manifeste binaire, réaligne (4 octets, 16 Kio pour
les `.so`) et signe avec la clé de test. Refuse de construire si une source C++ diffère des précompilés. Si le Java ou
le C++ changent, utiliser `tools/native-engine/build-android.py` (SDK 36, NDK r28c).
