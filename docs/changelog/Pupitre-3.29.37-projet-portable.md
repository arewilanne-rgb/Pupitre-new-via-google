# Pupitre 3.29.37 — un projet portable retrouve ses banques importées

Base : 3.29.36. Code de version : 177. Seule l'interface change (assets).

## Le problème
- Chaque import de banque reçoit un identifiant tiré au hasard (`pk_ext_<aléatoire>`).
- Une archive de projet (`.pupitre.zip`) faite sur un autre appareil pointe donc vers des banques « absentes », même quand ces mêmes banques sont installées.
- Avant, un toast renvoyait au scanner, mais rien ne reliait les pistes aux banques installées.

## La correction
**`daw/projectarchive.js` : nouvelle fonction `relinkBanks(project, deps, installed)`**
- Chaque banque manquante de l'archive (`banks` : id, nom, contentHash, instruments, sources) est cherchée parmi les banques installées.
  - D'abord par contenu (`contentHash`, calculé sur les sons et leurs zones, donc identique d'un appareil à l'autre pour un même zip).
  - Sinon par même nom et même fichier source.
- Chaque instrument garde son rang dans la banque (suffixe `_iN`) et doit exister dans la banque trouvée ; sinon la banque reste « absente ».
- Les champs reliés :
  - dans chaque piste : `inst`, `variant`, `instCtl.inst`, `liveCurves.inst`, et la piste d'origine d'une piste figée (`freeze.original`) ;
  - au niveau du projet : `project.variants`.
- `readProjectArchive` renvoie `relinked` (nombre d'instruments reliés). `missing` ne compte plus que les banques introuvables.

**Messages (`daw/daw.js`)**
- Si des banques sont reliées : « Banques retrouvées sur cet appareil : N instrument(s) reliés ».
- Si une banque manque : « importer d'abord la banque, puis rouvrir le projet ».

**Scanner (`folder-scan.js`)**
- Une archive de projet dont des banques manquent est reprise à la fin du scan, une fois les banques du même dossier installées.

## Vérifications
- Nouveau test `tests/project-relink-32937-browser.cjs`, avec un profil de navigateur vierge :
  - avant l'import des banques ASHVÁR, il trouve 3 banques absentes ;
  - après leur import (nouveaux identifiants), il trouve 0 banque absente et 5 instruments reliés (les 3 voix, le bourdon et les effets) ;
  - un extrait du projet est ensuite rendu avec du son.
- Tests du scanner, des archives et de l'import Decent (`scan-357`, `fixes`, `decent-browser`, `expansion`) : mêmes résultats qu'en 3.29.35, une fois le test `expansion` relancé seul (il échoue parfois sous la charge).
- Les tests `legato-mapped-32936` et les 211 tests unitaires réussissent.

## Vitrine ASHVÁR « Cendres »
- Générée par `tools/ashvar/vitrine.cjs`, qui produit le WAV et l'archive de projet.
- Avant de mixer, les banques sont mises au niveau de l'orchestre, comme lors d'un import sur l'appareil.
- Les volumes des pistes ASHVÁR compensent ce réglage, pour que le mélange validé (la voix devant) soit celui que l'on entend dans l'appli.
