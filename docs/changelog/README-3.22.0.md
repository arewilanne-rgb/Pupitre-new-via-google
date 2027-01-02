# Pupitre 3.22.0 — Effets Studio et presets par effet

Cette version améliore les traitements de mixage. Elle ajoute cinq effets dans **Piste → Effets → Ajouter un effet → Studio**, également disponibles dans le rack du master.

- **Réverbération Studio** : cinq modèles synthétiques stéréo (pièce, salle, plaque, chambre, ambiante), pré-délai, premières réflexions, diffusion, durées distinctes graves/aigus, filtres, largeur, modulation douce et ducking. Les changements de modèle/durée utilisent deux convolutions en fondu de 160 ms.
- **EQ paramétrique dynamique** : quatre bandes avec fréquence, gain et Q, atténuation dynamique optionnelle par bande, coupe-bas et gain de sortie. Les points se déplacent sur la courbe, au toucher ou avec les flèches du clavier. La courbe affiche la réponse statique des bandes ; aucun analyseur de spectre n’est revendiqué.
- **Compresseur Studio** : RMS/crête, progressivité, attaque/relâchement, filtre du détecteur, dosage parallèle et sidechain d’une autre piste. Le prélèvement est avant les inserts et le fader de la piste source ; il peut donc fonctionner même si cette piste n’a aucun effet.
- **Delay Studio** : synchronisé au tempo, simple, ping-pong ou trois têtes, filtrage, diffusion et ducking réglables.
- **Limiteur Studio** : anticipation de 5 ms, détection interpolée 4× optionnelle et réserve d’environ 1,1 dB dans ce mode. C’est une estimation des crêtes entre échantillons, sans certification true peak.

## Presets

Chaque carte d’effet comporte **Preset de cet effet**, **Enregistrer mon preset** et une comparaison **A/B**. Un preset remplace les réglages de cette carte ; les autres effets et les notes sont préservés. Le bouton A/B devient disponible après un choix de preset et compare le réglage précédent avec ce choix. Les presets personnels sont enregistrés localement et inclus dans la sauvegarde complète de l’application. Un projet seul conserve les paramètres appliqués, pas toute la banque personnelle.

**100 presets nommés** ajoutés : 40 pour les cinq nouveaux effets (12/8/8/8/4) et 60 pour les 30 effets existants. Avec « Réglage initial » sur chacun des 35 effets, cela donne 135 choix d’usine. Exemples : Room batterie rock, Plaque pour solo, Cordes de cinéma, Guitare dans le mix, Batterie parallèle, Solo rock pointé, Post-rock diffus et Rock maîtrisé. Les 16 recettes de chaînes et les huit ambiances Rock de la 3.21.0 sont conservées.

## Installation et portée

Installer `Pupitre-Cinematic-3.22.0-test.apk` sur la version Cinematic existante, sans désinstallation : même paquet et certificat, versionCode 81. Les contrôles automatiques ne constituent pas une installation physique sur tablette.

Aucun nettoyage des quatre éléments à préserver. Aucun changement des échantillons, de leur caractère ni des correctifs de violon. Les anciens effets restent disponibles ; les projets existants ne reçoivent pas de nouveaux effets automatiquement.

Les AudioWorklets servent au contrôle dynamique et au limiteur. Si leur chargement échoue, un traitement natif simplifié prend le relais et le compteur indique « mode compatibilité ». Ce mode assure un rendu audible mais n’offre pas une équivalence de détection/enveloppe ni une protection des crêtes interpolées. Le compteur de réduction est indicatif.

## Reprise et construction

Les sources compactes contiennent les métadonnées et les licences. Restaurer les ressources audio exactes depuis l’APK livré :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.22.0-test.apk
```

Le SHA-256 de l’APK est vérifié avant extraction. Compilation native complète possible avec JDK 17, SDK platform 36 et build-tools 36.0.0 : `ANDROID_SDK_ROOT=/chemin/sdk bash tools/cinematic/build-apk.sh` ; ECJ_JAR peut remplacer javac.

Pour cette livraison, aucun Java n’a changé : `classes.dex` et `resources.arsc` de la 3.21.0 vérifiée ont été réutilisés. `tools/cinematic/repack-frontend.py` met à jour les assets et le manifeste, réaligne et signe. Il attend l’APK 3.21.0 dans `../inputs-effects/` et les sources 3.21.0 dans `../fx-audit-input/`. Aucune compilation Java complète n’a été exécutée ici.

Vérifications : `node --test tests/*.mjs`, `node tests/effects-browser.cjs`, `node tests/violin-fixes-browser.cjs`, `python3 tools/effects/limiter-check.py`, `python3 tools/effects/preservation.py`, `python3 tools/cinematic/verify-delivery.py`. Les tests navigateur nécessitent Playwright via CODEX_PRIMARY_RUNTIME_NODE_MODULES et Chromium via CHROMIUM_PATH. Le contrôle indépendant du limiteur requiert SciPy/NumPy.

Lire les rapports de cette version pour les résultats réels et les limites. Les mesures Chromium/Linux ne préjugent pas du CPU, de la latence ni de la stabilité sur une tablette Android.
