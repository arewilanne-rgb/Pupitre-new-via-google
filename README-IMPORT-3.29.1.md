# Pupitre Cinematic 3.29.1 — import visible et presets incompatibles

Livraison du 11 novembre 2026. Base : 3.29.0. Appareil cible : Galaxy Tab S8 Ultra, 8 Go de RAM.

## Résultat et limite

Cette version corrige l’interface d’import qui pouvait laisser son erreur en bas d’une longue fenêtre et le choix de presets qui sélectionnait toutes les variantes sans vérifier leur compatibilité. Un seul preset incompatible pouvait alors faire refuser l’import complet.

**Le fichier original de Bowed Effigy n’est pas disponible ici : sa compatibilité exacte et son import sur la tablette ne sont pas encore validés.** L’auteur décrit un legato scripté nécessitant le chargement de l’instrument en mémoire dans Decent Sampler. Pupitre conserve son lecteur de paramètres pris en charge ; il n’exécute pas les scripts Decent Sampler arbitraires. Les presets qui en dépendent restent refusés explicitement.

Source officielle consultée : [Bowed Effigy – Primal Strings, Justin Trieger, Pianobook](https://www.pianobook.co.uk/packs/bowed-effigy-primal-strings/).

## À faire sur la tablette

1. Installer `Pupitre-Cinematic-3.29.1-natif-test-arm64.apk` par-dessus la 3.29.0, sans désinstaller.
2. Ouvrir Réglages, puis la gestion des banques. Utiliser **Importer une banque** et choisir le ZIP ou la DSLibrary de Bowed Effigy.
3. Si plusieurs presets sont présents, les presets XML lisibles sont cochés ; les autres sont désactivés et leur refus est expliqué. Vérifier la sélection puis importer. « Compatible » à cette étape désigne les paramètres du preset ; la présence et les données des échantillons sont ensuite vérifiées lors de la copie.
4. Si l’import échoue, la fenêtre **Import impossible** affiche le nom du fichier, l’étape et le motif. Cliquer **Exporter le diagnostic sans audio**.
5. Joindre `Pupitre-import-diagnostic.json` à la conversation. Sur la coque Android disposant de l’export natif, il est enregistré dans Téléchargements › Pupitre. Ce petit fichier permet d’examiner le preset et ses scripts sans renvoyer les WAV ni l’archive entière.

Le fichier `.dspreset` original peut aussi être fourni directement si disponible.

## Modifications

- Le contrôle d’import et son état apparaissent avant la liste des banques installées.
- Lecture du répertoire puis des presets XML avant de copier les sons ; les fichiers audio ne sont pas lus pendant cette première vérification.
- Choix explicite des presets lisibles dans une archive mixte. Les presets refusés restent visibles avec leur motif ; les scripts ne sont ni supprimés silencieusement ni remplacés par une imitation de legato.
- Une archive dont aucun preset ne peut être lu déclenche une erreur visible et n’installe pas de banque partielle.
- Fenêtre d’erreur dédiée, normalisation des exceptions vides, messages de stockage insuffisant et de fichier illisible.
- Résultat du dernier import conservé ; si un import précédent n’a pas terminé, son étape est indiquée au prochain affichage.
- Annulation disponible avant la copie, pendant la vérification et pendant l’import. Le contrôle se réactive après un refus, une annulation ou un doublon.
- Diagnostic exportable volontairement : nom/taille du fichier, étape, motif, liste bornée des entrées et textes DSPRESET/JavaScript lisibles. Aucun son ni image n’est inclus. Les textes sont limités à 1 Mio chacun et 2 Mio au total, avec mention des omissions.

Le scanner de dossiers conserve son rapport d’erreurs existant. Le nouveau choix détaillé et l’export des presets sont proposés par le bouton manuel **Importer une banque**.

## Vérifications sur ordinateur

- 134 vérifications Node, aucune en échec.
- 9 scénarios dédiés : vérification sans lecture audio ; archive mixte scriptée/polyphonique ; annulation ; archive corrompue et erreur visible ; diagnostic sans audio ; exceptions sans message ; archive entièrement scriptée refusée sans banque partielle ; nouvel essai et doublon ; persistance après rechargement.
- Intégration du nouveau contrôle vérifiée dans la vraie application, via Réglages → gestion des banques.
- Régressions existantes : 18 scénarios Decent, 6 pour les grosses banques, 8 pour les presets tolérants/commandes et 8 pour le gestionnaire.
- Banc de grosse banque : import séquentiel de 408 Mio de sons, une seule lecture active ; archive virtuelle de 600 Mio parcourue sans charger son intégralité en mémoire. Il s’agit de fixtures de test, pas de la banque Bowed Effigy.
- Une sélection compatible conserve exactement les octets WAV dans le test.

**Tests Linux/Chromium uniquement. Aucun essai sur la tablette physique ; aucun essai sur l’archive originale de Bowed Effigy.** Les jeux synthétiques de test contenant un script ne sont pas présentés comme le code de cette banque.

## APK et sources

Version du manifeste : **3.29.1-natif-test**, code **141**. Même paquet `fr.pupitre.atelier.cinematic` et même certificat que la 3.29.0. Les 2860 fichiers audio, le manifeste des échantillons, les presets et paramètres artistiques contrôlés, le DEX et les bibliothèques ARM64 sont préservés. Le correctif porte sur l’import JavaScript et son interface.

SHA-256 de l’APK : `898d2e00bb9889626b4885469325ea45f1f9bfa7c74f15fda776c39fddd9a15e`.

Les sources, tests et rapports sont dans `Pupitre-3.29.1-sources-et-tests.zip`, dossier `reports/import-3.29.1` pour cette correction. L’archive conserve les comparaisons audio de la 3.29.0 à titre d’historique ; aucun nouveau rendu sonore Bowed Effigy n’est fourni.

Pour restaurer les médias dans les sources : `python3 tools/performance/restore-audio.py /chemin/vers/Pupitre-Cinematic-3.29.1-natif-test-arm64.apk`. L’empreinte de l’APK est vérifiée avec `reports/release-verification.json`. La reconstruction Cinematic utilise `tools/cinematic/release-328x.py` et la clé de test existante ; le moteur natif précompilé est vérifié et conservé.
