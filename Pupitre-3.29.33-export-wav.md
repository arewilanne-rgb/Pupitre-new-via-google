# Pupitre 3.29.33 — Export WAV : vraiment masterisé, avec suivi

Base exacte : 3.29.32 (code 173). Assets seulement. APK : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

## Les défauts trouvés
1. **Le mastering n'était jamais appliqué.** Le menu affichait « Exporter en WAV (masterisé) », mais le bouton de la fenêtre
   rendait toujours le mixage brut (`mastering: [], raw: true`) : pas de mastering, pas de finition, pas de limiteur de sécurité.
2. **Aucun suivi.** Après « Exporter », la fenêtre se fermait. Seuls deux messages brefs apparaissaient, puis plus rien pendant
   tout le calcul. Une erreur ne s'affichait que dans un message fugace.
3. **Limite de mémoire de 128 Mio.** Elle refusait les morceaux de plus d'environ 5 min 50 s à 48 kHz, ou d'environ 2 min 55 s à 96 kHz.

## Correctifs
- **Choix du rendu** dans la fenêtre d'export :
  - **Masterisé** (par défaut quand le morceau a un mastering) : la chaîne de mastering du morceau, passée explicitement,
    puis le limiteur de sécurité. C'est le même son qu'à l'écoute.
  - **Finition automatique** (par défaut sans mastering) : égaliseur doux, colle et volume vers −14 LUFS.
  - **Mixage brut** : l'ancien export, pour finir dans Cubase.
- **Fenêtre de suivi** (`runWavExport`) :
  - les étapes : Chargement des sons, Préparation des effets et des salles, Calcul du mixage (en %), Finition, Encodage WAV,
    Enregistrement du fichier ;
  - une barre d'avancement et le temps écoulé ;
  - une alerte si rien n'avance pendant plus d'une minute ;
  - à la fin : le nom du fichier (`-master` ou `-brut`), la durée, la taille, le format, la crête et le temps de calcul ;
  - en cas d'échec : l'étape concernée et le message complet, qui restent affichés.
- **Avancement du rendu** : `performOffline` accepte `onProgress`. Le rendu hors ligne marque une pause toutes les 1 à 4 s
  de musique pour publier son avancement.
- **Mémoire de l'export** : la limite passe à 384 Mio (`exporting: true`), soit environ 17 min à 48 kHz.

## Tests
- `wav-export-32933-browser` exporte depuis le vrai studio, avec un limiteur de mastering :
  - étapes visibles et fichiers `-master.wav` et `-brut.wav` enregistrés ;
  - le masterisé est nettement plus fort (crête −1,5 dBFS) que le brut (crête −12 dBFS).
- Unitaires : 211/211. Passent aussi : bank-boost et feltfog.
- `expansion` : mêmes 4 échecs qu'avec les sources 3.29.26 (fichiers de test absents).
- Aucun essai sur tablette.
