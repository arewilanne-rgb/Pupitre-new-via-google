# Pupitre 3.29.27 — Fidélité aux réglages des auteurs, interface de l'auteur, séquenceur natif

Base exacte : 3.29.26 (code 167). Assets seulement : la bibliothèque native, le Java et les sons intégrés ne changent pas.
APK : `python3 tools/cinematic/release-32925.py <APK 3.29.25>`.

Points 1 à 8, 12 et 13 de la liste du 19/11/2026.

## 1. Vrais bus d'envoi par couche (Decent Sampler)
- `decent-buses.js foldSendBuses` : chaque effet d'un bus d'envoi devient un effet d'instrument `pupitreSend="k"` alimenté
  seulement par les envois (sans signal direct). La convolution prend comme dosage le niveau du bus ; l'écho, son niveau humide.
- Chaque groupe garde son dosage `outputN` (`pupitreSends="k:gain"`) : `audio.js` branche, par note, un gain d'envoi après
  l'enveloppe vers `graph.sendInput(k)` (`dfx-runtime.js`).
- Les réglages de bus de l'auteur (taille de salle, niveau, retour d'écho, temps) sont repris sur l'effet correspondant.
- Limite : le dosage d'envoi de chaque couche reste celui du preset (pas de molette par couche).

## 2. Effets de groupe
Passe-haut, égaliseur (pic, coupe-bande, passe-bande) et chorus de groupe, avec leurs boutons (« Low Cut », « Chorus »).
Ils sont reproduits par voix (`mapped-extra-filters.js groupVoiceEffects`). Le chorus est un modèle de Pupitre (retard modulé de 7 ms).

## 3. Modulations LFO de l'auteur
Le LFO de hauteur est reproduit comme vibrato (`pupitreVibrato`), avec ses boutons vitesse, quantité et délai (Erhu).
Limite : les LFO d'amplitude et de filtre ne sont pas reproduits ; ils figurent dans la fiche de fidélité.

## 4. Courbes d'enveloppe
`attackCurve`, `decayCurve` et `releaseCurve` sont reproduites par segments (12 pas), y compris le relâchement courbé (`mapped-envelope.js curveShape`).

## 5. Cases de couche → interrupteurs de piste
Une case de couche de l'auteur devient le bouton « Couche · nom » (Coupée/Allumée). Une couche coupée ne crée aucune voix.
Les couches que le preset livre coupées sont importées (sauf les couches vides) et peuvent être allumées.

## 6. Glissement de l'auteur
`GLIDE_TIME` devient le bouton « Glissement entre notes ». En jeu monophonique, la note part de la hauteur de la note encore tenue (`stats.authorGlides`).

## 7. Fiche de fidélité par banque
« Régler cet instrument » → « Fidélité à l'auteur » : listes Reproduit (✓), Approché (≈) et Ignoré (✕), calculées à l'import
(`staticDecent → fidelity`, gardée dans l'instrument et validée dans `packs.js`). Une banque importée avant 3.29.27 demande une réimportation.

## 8. Interface de l'auteur
Les boutons sont placés sur un panneau dessiné comme celui de l'auteur : position, taille, couleurs des pistes et du texte, textes fixes, onglets,
et couverture réduite à 960 px (JPEG en data URL, sans aucun fichier d'image gardé tel quel). Ce panneau est implémenté dans `daw/author-panel.js`.
- Les molettes se règlent en glissant vers le haut ou la droite, au clavier avec les flèches, et un double appui rend la valeur du preset.
- Les barres reprennent les styles `linear_bar*`. Les cases deviennent des interrupteurs et les menus des listes.
- Quand deux boutons sont empilés au même endroit, seul le premier est placé ; l'autre passe dans la liste.
- Le choix « Interface de l'auteur / Liste » est mémorisé.
- Toutes les valeurs sont vérifiées avant d'être stockées (`validAuthorUi` : couleurs `rgba()` seulement, positions entre 0 et 1, image `data:image/*`).
- Limite : les images de molettes de l'auteur (`customSkinImage`) ne sont pas reprises : les molettes sont dessinées en arc, avec les couleurs de l'auteur.

## 12. Voix fusionnées natives pour les banques importées
Une couche sans filtre, sans effet de couche, sans gain piloté, sans panoramique et sans vibrato utilise la source de la voix native.
La note tient alors en un seul nœud au lieu de deux (`stats.fusedMapped`).
Les couches à volume piloté (DK Solo Cello) gardent la chaîne séparée : leur gain doit se placer entre la source et l'enveloppe.

## 13. Séquenceur à longue avance (moteur natif)
Ce n'est pas un portage complet du séquenceur en C++. Le moteur reçoit simplement les notes beaucoup plus tôt.
- Appli masquée ou écran éteint : avance de 6 s. Le remplissage se fait dès le passage en arrière-plan.
- Après un gel de l'interface : l'avance monte jusqu'à 3 s (2,5 × le gel), puis redescend vers 0,5 s.
- Une modification de partition, un changement de tempo ou un arrêt reprend les notes et les clics confiés au-delà de 0,5 s (`transport.rewindTo`, `cancelTransportAfter`).
- Au premier plan, l'avance reste de 0,5 s.

## Divers
- `decent.js` : `menu` des salles placé dans l'interface ; avis « Courbes d'enveloppe non linéaires » gardé.
- Test de niveau des banques : les niveaux sont comparés sur l'attaque (1,5 s), la fenêtre de la mesure. Avec les vrais bus d'envoi, la queue de réverbération de synthèse ne gonfle plus le niveau moyen.

## Tests
- Unitaires : `node --test` (hors catchup-358 et quality-356, fichiers WAV absents).
- Navigateur, nouveaux :
  - `author-ui-32927` (FELTFOG_IMG_ZIP, avec une image de fond de test) ;
  - `voice-mapped-32927` (SIMPLE_ZIP, rendu pwa-render) ;
  - `sequencer-32927`.
- Navigateur, mis à jour :
  - `emotion-banks-32926` (vibrato et glissement de l'Erhu) ;
  - `feltfog-32926` (fiche de fidélité) ;
  - `bank-level-32926`.
- Régressions passées : voice-32925, author-32924, expression-32923, fidelity-32917, bank-reader-32918, bank-arts, fx-presets-32926.
  `bank-config-3281` échoue sur « lecture légère », comme avec les sources 3.29.24.
- Aucun essai sur tablette, aucune écoute humaine. Felt & Fog, l'Erhu et le violoncelle ont été testés avec les vrais presets, mais des WAV de synthèse.
