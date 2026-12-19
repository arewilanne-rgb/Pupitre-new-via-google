# Pupitre 3.29.29 — Mise à jour des banques : automatique et effective

Base exacte : 3.29.28 (code 169). Assets seulement. APK : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

## Correctif : « Déjà à jour » à tort
En 3.29.28, une banque était déclarée à jour dès que ses **sons** (`contentHash`) étaient identiques. Or une banque lue par un
ancien lecteur a souvent les mêmes zones, mais pas la fiche de fidélité, l'interface de l'auteur, les nouveaux boutons ni la
table des sons. La mise à jour (bouton ou scan) ne changeait donc rien, et la fiche demandait toujours une réimportation.
Désormais, « Déjà à jour » exige des sons identiques **et** une description identique (instruments, zones, lecteur, table des sons).

## Mise à jour sans fichier, aussi pour les anciennes banques
Les banques importées avant la 3.29.28 n'ont pas la table « chemin → son copié ». `legacyDecentFiles` la retrouve en relisant
leurs presets (gardés dans la banque) :
- Chaque son est reconnu par les zones où il sert : note de base, tessiture, vélocités, prise, déclenchement, accord et panoramique, point de départ.
- Le départage se fait par les réglages de sa couche : enveloppe, volume, tables de fondu CC1, bornes écrites de lecture et de boucle.
- Un son n'est attribué que si un candidat est seul en tête. Sinon, Pupitre ne devine jamais : il demande alors le fichier d'origine.
- Une couche allumable sans correspondance certaine est laissée de côté (elle n'avait pas été copiée).

Vérification sur les vrais presets, installés par le code 3.29.26 puis mis à jour par l'appli actuelle : chaque son retrouvé est
comparé à l'empreinte du vrai fichier de l'archive. Résultat : Felt & Fog 33/33, DK Solo Cello 114/114, Erhu 77/77, sans aucune erreur.
Après la mise à jour, chaque banque garde les mêmes instruments, a sa fiche de fidélité et reste audible.

## Où
- Le bouton « Mettre à jour » du gestionnaire et le bouton « Mettre à jour cette banque » de la fiche de fidélité agissent tout de suite, sans recherche.
- Le dossier ou le ZIP d'origine n'est demandé que si des sons ne sont pas reconnus avec certitude.
- « Tout mettre à jour » traite toutes les banques et liste celles qui demandent leur fichier.

## Tests
- `bank-legacy-32928-browser` : installation par les sources 3.29.26 (`OLD_WWW`), puis mise à jour par l'appli actuelle.
- `bank-update-32928-browser` : empreintes de contenu réelles, sans fausse valeur.
- Unitaires : 211/211. Régressions : feltfog, emotion-banks, author-ui, bank-reader.
- Aucun essai sur tablette.
