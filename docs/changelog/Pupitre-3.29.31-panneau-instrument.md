# Pupitre 3.29.31 — Panneau des boutons d'instrument

Base exacte : 3.29.30 (code 171). Assets seulement. APK : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

Retour de l'utilisateur : le plan de l'auteur (3.29.27) n'est « pas pratique et affreux ». Il reproduisait au pixel une
interface dessinée pour la souris, sans les images de l'auteur : boutons minuscules, textes superposés, cases vides.

## Nouveau panneau (vue par défaut) — `daw/inst-panel.js`
- **En-tête** : nom de l'instrument et nombre de boutons, sur la couverture de l'auteur (dégradé de lisibilité) ou sur sa couleur.
- **Couches** : une carte par couche de l'auteur. Chaque carte porte un interrupteur et les boutons de cette couche, retrouvés
  par leur ligne sur l'interface d'origine : volume, chorus, coupe-bas, coupe-haut, enveloppe… Une couche coupée est atténuée,
  mais reste réglable.
- **Son, Enveloppe, Expression, Salle et effets** : les autres boutons, rangés par rôle. Les effets et salles de l'instrument
  entier ne sont jamais rangés dans une couche.
- **Molettes** :
  - 48 px, avec la valeur sous la molette (accentuée si elle diffère du preset) et un nom sur deux lignes.
  - On glisse vers le haut pour régler ; un double appui remet la valeur du preset ; les flèches et les touches page marchent.
  - La couleur de l'auteur sert d'accent seulement si elle reste lisible.
- **Menus courts** (salles de l'auteur) : boutons segmentés ; menus longs : liste.
- Mise en page en grille (une à trois colonnes) pour la tablette comme pour le téléphone.

## Vues
« Panneau » (par défaut), « Liste » (les curseurs d'avant) et « Plan de l'auteur » (gardé pour les curieux, seulement pour les
banques qui en ont un). Le choix est mémorisé (`pupitre.instView`) ; l'ancien choix « Interface de l'auteur » n'est pas repris.

## Tests
- `author-ui-32927-browser` : panneau par défaut, 3 cartes de couches pour Hoffmann, carte « Salle et effets », Liste et Plan de l'auteur.
- Captures : `reports/3.29.31/inst-panel-*.png` (Felt & Fog et Erhu, largeurs tablette et téléphone).
- Unitaires : 211/211. Régression : author-32924.
