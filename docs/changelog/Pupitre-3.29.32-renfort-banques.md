# Pupitre 3.29.32 — Renfort des banques trop basses

Base exacte : 3.29.31 (code 172). Assets seulement. APK : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

## Le problème
Certaines banques Pianobook (Felt & Fog…) ont un corps très bas et des attaques saillantes (feutre, marteau).
La mise au niveau visait l'orchestre, mais bridait le gain pour que la crête d'une note forte reste sous −3 dBFS
(« limité pour garder les attaques »). L'instrument restait donc bien en dessous de l'orchestre.

Reproduit avec une banque de synthèse de ce type (`tests/bank-boost-32932`) : corps à −48 LUFS, attaque à −6 dBFS,
gain bridé à +9 dB, résultat −32 LUFS pour un orchestre à −21,5 LUFS (environ 10 dB trop bas).

## Correctif
- **Renfort** par banque (`bankConf.boost`, `bankBoost`). C'est une chaîne placée entre les voix de la banque (ou ses effets)
  et la piste (`audio.js bankDestination`) :
  - une compression douce (−20 dB, 3:1) ;
  - un limiteur (−4 dB, 20:1, 1 ms) ;
  - un écrêtage doux final, pour les attaques plus rapides que le limiteur.
- **Mise au niveau** (`suggestLevel`) :
  - la mesure se fait sans les réglages de l'utilisateur ;
  - si le gain nécessaire ferait saturer, le renfort s'active et le gain est recalculé à travers lui, jusqu'au niveau de l'orchestre ;
  - cela vaut aussi pour la mise au niveau automatique à l'import et pour le bloc « Volume des banques » du gestionnaire.
- **Réglage** : la case « Renfort » apparaît dans « Régler cet instrument ». Le volume de banque va maintenant jusqu'à ±36 dB.
- **Mesure affichée après une mise au niveau** : niveau de l'instrument seul, crête au fort, niveau de l'orchestre, résultat obtenu.

Résultat sur la banque de test : +22,5 dB avec renfort, −18,4 LUFS joué fort (l'objectif est mesuré à vélocité 0,7),
crête +1,4 dBFS sans mastering (le mastering a son propre limiteur).

## Pour les banques déjà réglées
Un réglage déjà enregistré n'est pas changé automatiquement. Il faut relancer « Mettre au niveau de l'orchestre de Pupitre »
dans « Régler cet instrument », ou le bloc « Volume des banques » du gestionnaire.

## Tests
- `bank-boost-32932-browser` (nouveau).
- bank-level-32926 et bank-config-3281 : plage de 36 dB.
- Passent aussi : feltfog, author-ui, voice-mapped et les 211 tests unitaires.
- `bank-config-3281` échoue toujours sur « lecture légère », comme avec les sources 3.29.24.
- Aucun essai sur tablette, et pas avec les vrais sons de Felt & Fog.
