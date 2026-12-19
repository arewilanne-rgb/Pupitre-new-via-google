# Pupitre 3.29.22 — haut-parleurs, projets et poids

Base exacte : 3.29.21, sans retour à une ancienne version. Code Android 162 ; même paquet et même certificat Cinematic de test. Installer par-dessus, sans désinstaller. Aucun projet réel de l’utilisateur n’a été supprimé pendant le développement.

## Gérer les projets

Ouvrir « Mes versions », puis « Gérer les projets · versions et poids ».

- Supprimer un projet sauvegardé, ou cocher plusieurs projets pour les supprimer ensemble.
- « Ne garder que la dernière version de chaque projet » supprime les anciennes sauvegardes après confirmation et annonce leur nombre. Le même choix existe pour un seul projet.
- Le morceau actuellement ouvert reste en mémoire et sauvegardé comme travail courant. Supprimer ses versions du carnet ne vide donc pas le morceau ouvert.
- Chaque projet conserve une identité stable à travers ses sauvegardes et ses changements de nom. Deux projets de même nom ne sont jamais fusionnés sur cette seule base. Les anciennes sauvegardes ne sont regroupées que si leur date de création et leur premier identifiant de piste permettent une filiation ; les autres restent séparées. Ce nettoyage prudent peut laisser des doublons anciens.
- La dernière version est déterminée par la date de sauvegarde ; les nouvelles sauvegardes reçoivent des dates strictement croissantes et des identifiants distincts, même dans la même milliseconde.
- Annuler dans la confirmation ne supprime rien. Après confirmation, la suppression du carnet est persistante : exporter une sauvegarde complète auparavant pour pouvoir restaurer une ancienne version.

## Comprendre le poids

Le panneau indique les données de chaque projet et de chaque version, puis l’audio référencé après « Mesurer les poids audio ». Arrêter la lecture et les notes avant cette mesure.

Les données correspondent aux octets UTF-8 JSON du contenu ; l’audio correspond aux octets des fichiers audio propres importés dans les clips, comptés une seule fois par ensemble de versions. La mesure n’effectue aucun décodage PCM, parcourt les enregistrements un à un et signale les références introuvables. Les banques installées restent partagées et exclues de ce poids par projet. Les pistes gelées et leurs références sources sont prises en compte quand elles figurent dans les données.

Ce poids logique n’est pas une mesure exacte de l’occupation du système de fichiers : index, enveloppes de stockage et banques communes sont exclus. Deux projets peuvent référencer le même son, sans deux copies physiques. Le panneau ne promet donc pas que supprimer un projet libérera la totalité de son poids affiché. La suppression ne détruit pas les fichiers audio partagés. Le nettoyage de médias existant reste distinct et protège aussi les références du morceau courant et des sauvegardes de récupération.

## Haut-parleurs : correction sobre et réversible

Réglages → Écoute sur les haut-parleurs : « Source » conserve le signal ; « Clarté légère » applique une seule réduction large autour de 330 Hz, Q 0,7, de 0 à −4 dB. À 50 %, la réduction est de −2 dB. Elle vise une éventuelle accumulation des bas médiums, sans augmenter le niveau, les basses, la largeur ou la réverbération.

Ce profil est manuel, non calibré sur la tablette. Il reste désactivé par défaut, ne s’applique que lorsque la sortie est identifiée comme haut-parleur et n’affecte ni les projets ni les exports. Il reste inactif au casque filaire, en Bluetooth et sur une sortie inconnue, y compris avec une ancienne valeur « Toujours ». Le réglage est mémorisé globalement ; les gestes en cours de note n’arrêtent pas les voix. Le filtre est détaché quand Source est sélectionné ; les transitions de réglage sont lissées.

L’ancien chemin haut-parleur comportait deux coupe-bas, un renfort à 420 Hz, une génération d’harmoniques et une compression. Ces traitements supplémentaires et leur commande Auto/Toujours/Jamais sont remplacés. Une ancienne valeur stockée ne réactive pas ce DSP. L’analyse et un signal de test démontrent sa génération d’harmoniques ; cela ne prouve pas que ce chemin était actif dans la configuration réelle de l’utilisateur. Le mastering explicitement choisi et les effets des banques restent conservés. Le texte de l’interface précise aussi le contournement de la finition automatique en restitution fidèle.

## Vérifications effectuées sur ordinateur

| Contrôle | Résultat |
|---|---|
| Tests unitaires disponibles | 186 réussis, aucun échec |
| Gestion des projets en application réelle navigateur | 6 sauvegardes de 3 projets → 3 dernières ; suppression individuelle puis groupée ; dernière sauvegarde restante après rechargement |
| Collision de noms | Deux projets distincts de même nom restent distincts |
| Conservation | Contenu du morceau ouvert identique avant/après et après rechargement ; fichier partagé de 2 044 octets intact |
| Poids | JSON UTF-8, déduplication des références, versions gelées et sons manquants vérifiés par tests unitaires ; mesure réelle IndexedDB vérifiée dans l’interface |
| Profil de sortie | 4 scénarios audio réussis : transparence Source, gain, routage, export, note tenue et détachement du filtre |
| Réglages | Choix et intensité persistants après rechargement, projet inchangé |
| Régression lecteur | 9 contrôles réussis |
| Régression fidélité | 5 contrôles réussis |
| Médias intégrés réels | 6 rendus violon, violoncelle et piano : exports Source/Clarté identiques échantillon par échantillon |

Mesures numériques : Source est transparent dans le test de bus (écart maximal 0). Clarté à 50 % donne −2,0000023 dB à 330 Hz. Le test synthétique de l’ancien chemin relève une composante à 120 Hz d’amplitude 0,01421785, contre environ 3,01×10⁻⁸ après suppression. Ces signaux servent à vérifier le moteur, pas à prouver une préférence d’écoute.

Les fichiers bruts et scripts figurent dans reports/speaker-3.29.22/ et tests/. Deux anciens fichiers de tests, quality-356.mjs et catchup-358-unit.mjs, nécessitent des WAV Mark absents de cette copie compacte : ils sont exclus de ces 186 tests. Aucun fichier de test artificiel n’a remplacé ces enregistrements.

## Limites et essais tablette

Aucune écoute comparative humaine, mesure acoustique, validation physique Android, Bluetooth, casque ou MIDI n’a été réalisée ici. Aucun gain de mémoire, de latence ou de coût CPU sur tablette n’est annoncé. Le nouveau profil ajoute un seul filtre lorsqu’il est activé ; le chemin Source évite ce traitement. Le poids n’est calculé qu’à l’ouverture du gestionnaire et la mesure audio reste manuelle.

Sur Tab S8 Ultra 8 Go : comparer Source et Clarté à volume constant sur la même phrase, d’abord à 50 %, puis ajuster ou revenir à Source. Vérifier les bas médiums, les attaques et les notes longues, le passage haut-parleurs/casque/Bluetooth et l’absence d’effet sur l’export. Vérifier aussi la gestion sur une copie sauvegardée des vrais projets, notamment les plus anciens dont la filiation est incertaine. Le profil ne peut pas recréer le grave ou la séparation d’un casque, ni supprimer le délai propre au Bluetooth.

## Sources et reconstruction

L’archive compacte contient les sources exactes, tests, résultats et outils ; ses médias intégrés se restaurent sans conversion depuis l’APK livré :

```
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.22-natif-test-arm64.apk
UBER_SIGNER=/chemin/signer.jar python3 tools/cinematic/release-328x.py /chemin/Pupitre-Cinematic-3.29.22-natif-test-arm64.apk
```

La vérification de livraison compare tous les assets à leurs sources, les médias, les cinq fichiers protégés et les composants Android natifs à la 3.29.21. Signature et alignement sont vérifiés séparément. Les sources natives ne sont pas modifiées ; toute future modification native exige une véritable recompilation Android.
