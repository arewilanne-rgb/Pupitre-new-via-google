# Pupitre 3.29.28 — Mise à jour des banques déjà installées

Base exacte : 3.29.27 (code 168). Assets seulement. APK : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

## Principe
Une banque Decent est reconnue par l'empreinte de ses presets (`decentSource.presets[].sha256`). La mise à jour la relit avec
le lecteur actuel et remplace l'ancienne version **sous le même identifiant** : mêmes instruments (`pk_…_iN`), donc projets,
pistes, réglages de banque (volume, famille) et préréglages restent valables. Les boutons de même nom et de même type gardent
leur identifiant (`stableControlIds`) ; les nouveaux en prennent un libre. La couverture déjà extraite est gardée si la
nouvelle lecture n'en trouve pas.

## Où
- **Banques de sons → gestionnaire** :
  - bouton « Mettre à jour » sur chaque banque Decent lue par une version plus ancienne ;
  - « Relire la banque » sur les autres ;
  - bloc « Mettre à jour les banques Decent » avec « Tout mettre à jour ». Redémarrage automatique à la fin.
- **Scan** : bouton « Rescanner et mettre à jour les banques déjà importées ». Un scan normal met aussi à jour, à son passage,
  une banque lue par un ancien lecteur. Une banque à jour est ignorée tout de suite, sans tout relire comme avant. Le rapport
  compte les banques mises à jour et propose le redémarrage.
- **Import manuel** du même fichier : mise à jour au lieu d'un doublon (« Déjà à jour » si rien ne change).

## Sans fichier d'origine
Dès cette version, chaque import garde la table « chemin du son → son copié » (`decentSource.files`, `reader: '3.29.28'`).
La mise à jour suivante se fait donc sans le fichier, depuis les sons déjà copiés (`storedDecentArchive`, `updateDecentPack`).
Les banques importées avant la 3.29.28 n'ont pas cette table : leur première mise à jour demande une fois leur dossier
(rescan) ou leur ZIP d'origine. Le fichier choisi doit contenir les mêmes presets, sinon rien n'est remplacé.
Une couche que l'ancienne version n'avait pas copiée ne peut pas apparaître sans le fichier d'origine.

## Sûreté
La nouvelle version est construite à part, sous un identifiant temporaire. La bascule se fait ensuite en une seule
transaction (`commitReplacement`) : effacement des anciens fichiers, renommage des nouveaux, nouvelle description.
En cas d'échec, l'ancienne banque reste entière. Pendant la mise à jour, il faut temporairement la place d'une seconde copie.

## Tests
- `bank-update-32928-browser` (appli réelle, rechargements), qui vérifie :
  - réimport sans doublon ;
  - scan qui ignore une banque à jour ;
  - banque ancienne mise à jour depuis son ZIP : mêmes identifiants, boutons permutés gardés, interface reconstruite, aucun fichier restant ;
  - Felt & Fog mis à jour sans fichier, salles comprises ;
  - boutons du gestionnaire.
- Unitaires : 211/211.
- Régressions : feltfog, emotion-banks, bank-level, author-ui, voice-mapped, sequencer, bank-reader, author-32924.
- Aucun essai sur tablette.
