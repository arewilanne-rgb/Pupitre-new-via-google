# Pupitre 3.29.34 — Mixage automatique : passages, masquages, scène, banques

Base exacte : 3.29.33 (code 174). Assets seulement. APK : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

Points 11, 5, 7, 8 et 1 de la liste du 21/11/2026.

## 11. Analyse de tout le morceau (`analyzeSong`)
Avant, chaque piste était écoutée sur ses 4 mesures les plus chargées seulement. Désormais :
- chaque piste est rendue seule sur tout le morceau, à 11 kHz et sans mastering ;
- le rendu est découpé mesure par mesure, avec l'énergie de 7 bandes d'octave (63 Hz → 4 kHz) et une sonie approchée
  (pondération K par bande, calée sur la mesure BS.1770 de la piste) ;
- la sonie retenue pour la piste est la moyenne sur les mesures où elle joue ;
- seuls ces chiffres sont gardés en mémoire ;
- la feuille affiche une barre de progression (piste n/N, %, temps écoulé) et un bouton Annuler, qui s'arrête après la piste en cours sans rien changer.

## 5. Suivi par passage
- Mesure par mesure, là où la mélodie joue : on prend ses bandes principales (à moins de 6 dB de sa bande la plus forte)
  et on compare son énergie à celle des autres pistes dans ces bandes.
- Si l'avance de la mélodie est inférieure à 2 dB, les pistes qui la couvrent (au moins 12 % de l'énergie concurrente)
  reculent de ce qui manque, au plus 6 dB.
- Là où la mélodie se tait, rien ne bouge : les nuances écrites restent entières.
- Transitions en rampes d'environ un temps ; une mesure isolée sans recul entre deux reculs est comblée.
- Stockage : `t.mixRide` (points `{b, v}`), joué par un gain à part (`mx`, `audio.js mixNode`, entre l'automation de
  volume et l'expression). Il ne se mêle jamais à tes automations ; il est validé à l'ouverture des projets.

## 7. Masquages (`findMasking`)
- Deux pistes se masquent dans une bande quand elles jouent ensemble, chacune à moins de 6 dB de sa bande la plus forte
  et à moins de 4 dB l'une de l'autre, sur au moins 40 % des mesures communes.
- La piste de rôle moins prioritaire reçoit une coupure de 3 à 4 dB (Q 1,1) sur au plus 3 bandes. Ordre de priorité :
  mélodie > contrechant > basse > rythme > harmonie > couleur.
- Coupure appliquée par un égaliseur `peq` d'identifiant `am_`, remplacé à chaque passage ; tes effets restent en place.
- La feuille liste les masquages repérés, chacun avec une case à cocher.
- Conseil d'octave quand deux pistes d'harmonie partagent le même registre.

## 8. Placement sur la scène
- Plans d'orchestre : **Américaine**, **Européenne** (violons 1 et 2 qui se répondent, violoncelles au centre gauche) et
  **Cinéma large**. Le choix est mémorisé.
- Instrument importé ou inconnu : placement d'après sa famille ; pour une corde, d'après son registre.
- Profondeur sur la scène (`t.stageDepth`) d'après la famille : la mélodie est ramenée devant, le contrechant au milieu.
  Elle vaut aussi pour les **banques importées**, qui n'étaient jamais placées. Elle est appliquée par `engine.js`
  quand l'ambiance de la section n'en impose pas.

## 1. Volume des banques
Quand le fader (+2 dB au plus) ne suffit pas pour un instrument de banque importée, la proposition monte le volume de la
banque (renfort au-delà de +12 dB). Ce réglage vaut pour toutes les pistes de cet instrument ; il se règle dans
« Régler l'instrument » et n'est pas défait par « Annuler ».

## Feuille
- Chaque piste affiche : volume, panoramique, profondeur, volume de banque, recul par passage (nombre de mesures et
  maximum), égaliseur (bande et piste à laquelle elle laisse la place).
- Options : Suivre les passages, Séparer les masquages, Placer sur la scène, Profondeur, Même espace pour tous,
  Volume des banques.

## Tests
- `automix-32934-browser` vérifie, dans l'appli réelle :
  - l'annulation et la progression ;
  - le recul seulement là où la mélodie joue (−3 dB mesurés au rendu, rien quand elle se tait) ;
  - les plans américain et européen ;
  - la profondeur d'une banque importée et le volume de banque d'une banque très basse ;
  - les masquages ;
  - la vraie feuille, de l'analyse à l'application.
- Unitaires : 211/211. Régressions passées : melody-focus, prepare-mix, wav-export, bank-boost, sequencer.
- Aucun essai sur tablette.
