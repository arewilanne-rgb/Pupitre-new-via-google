# Pupitre Cinematic 3.29.9 — APK livrée

APK ARM64 : Pupitre-Cinematic-3.29.9-natif-test-arm64.apk. Version Android 149. Paquet fr.pupitre.atelier.cinematic. Installer par-dessus, sans désinstaller. Même certificat que la 3.29.7.

Cette livraison compile les sources candidates 3.29.9, avec les correctifs de performance 3.29.8 et la reprise des modes de jeu et des douze IR de Bowed. Le Java et les bibliothèques natives sont réutilisés, car leurs sources n’ont pas changé ; les assets de l’application sont reconstruits avec les sources actuelles. Signature v2/v3 et alignement vérifiés.

Les 2 860 fichiers audio intégrés, leur manifeste, le DEX, les ressources Android et les trois bibliothèques natives ARM64 sont identiques à la 3.29.7. Tous les assets du ZIP candidat 3.29.9 correspondent octet pour octet à l’APK. Rapports de vérification : reports/bowed-3.29.9 et reports/release-verification.json.

## Bowed déjà installé

L’APK conserve les projets et banques installés. Les anciens imports Bowed ne sont pas réécrits automatiquement : les modes « Legato auteur » et « Polyphonique auteur » et le menu « Espace · Air » demandent un nouvel import de la DSLibrary complète. Les sons originaux Bowed restent ceux de l’utilisateur et ne sont pas intégrés à l’APK.

Pour les presets 01, 03 et 04, choisir ensuite l’instrument « Legato auteur » pour retrouver ses groupes et ses paramètres d’attaque 0,3 s et de release 0,5 s. La variante polyphonique de l’auteur reste disponible séparément. Les limites de fidélité décrites dans le rapport PDF restent valables : Drift/Wow/Flutter non reproduits, courbes d’enveloppe non certifiées identiques, Pressure/Vibrate pendant la tenue incomplets et état initial CC1 à comparer au moteur de référence.

## Validation et sources

146 tests Node, huit scénarios de fidélité, 17 scénarios Bowed et les régressions d’import/clavier ont été réussis sur ordinateur lors de la préparation des sources. La présente étape contrôle le paquet compilé, sa signature, son alignement et sa correspondance avec ces sources. Aucun test physique Android/Bluetooth effectué ici.

Les fichiers README-AUDIT-BOWED-3.29.8.md, README-FIDELITE-BOWED-3.29.9.md et leurs PDF décrivent les étapes antérieures, alors sans APK. Ce document est l’état de livraison courant.

Pour restaurer les médias exacts omis du ZIP compact :

`python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.9-natif-test-arm64.apk`

SHA256 de l’APK : 81f4c8f2e55fcf41853d2431d367f3eb2b6ea06e0263aa6ee0ad1be9e4d21d85.
