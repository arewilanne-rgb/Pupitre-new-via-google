# Pupitre Cinematic 3.20.0 — Présence

Les 11 axes audio sont traités dans cette version. Les quatre nettoyages proposés sont exclus : aucune suppression de fichier de l’APK d’origine et aucun retrait des options historiques.

## Installation et écoute

Installer `Pupitre-Cinematic-3.20.0-test.apk` par-dessus 3.19.1. Le nom de paquet et le certificat sont identiques ; versionCode 78. Ne pas désinstaller l’application pour cette mise à jour. Sauvegarder les projets importants reste conseillé avant une installation de test.

Dans **Paramètres → Réalisme & émotion · Présence**, choisir Naturel (par défaut) ou Cinéma. Original permet la comparaison avec le moteur précédent. Le piano, les violons, violoncelles, flûte et cor utilisent automatiquement leurs prises natives lorsque la variante, l’articulation et la tessiture conviennent. Les autres prises restent disponibles.

Les 18 instruments « Présence · … » sont également disponibles dans le choix d’instruments, dont les voix, la grosse caisse et les banques de legato enregistré. Le profil Tablette n’agit que lorsque le traitement des haut-parleurs est actif ; Neutre convient à une écoute sans cette correction. Ce profil n’est pas une calibration acoustique mesurée sur une Tab S8 Ultra.

## Sources compactes

Ce ZIP contient le code, les tests, la provenance et les comptes rendus. Les fichiers audio volumineux sont dans l’APK livré. Après extraction, restaurer les sons :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.20.0-test.apk
```

Cette opération vérifie le SHA-256 de l’APK puis copie les octets originaux. Elle n’applique aucune recompression.

Construire ensuite avec Android SDK platform 36 et build-tools 36.0.0 :

```sh
ANDROID_SDK_ROOT=/chemin/sdk bash tools/cinematic/build-apk.sh
```

Java 17 avec javac est suffisant. Si javac est absent, `ECJ_JAR=/chemin/ecj-3.39.0.jar` active le compilateur Eclipse. La clef incluse est la clef de test historique du projet ; elle sert à conserver la compatibilité de mise à jour.

Tests : `node --test tests/*.mjs` et `CHROMIUM_PATH=/chemin/chromium node tests/presence-browser.cjs` avec Playwright. `CODEX_PRIMARY_RUNTIME_NODE_MODULES` doit désigner le dossier contenant Playwright, ou adapter le require dans le lanceur. Le script de vérification de l’APK est `tools/cinematic/verify-delivery.py`.

## Limites explicites

Les véritables transitions enregistrées sont limitées aux intervalles et aux courts extraits existants. Les autres liaisons et les maintiens prolongés sont calculés. Les voix sont des prises de chanteurs solistes assemblées, pas un chœur enregistré ensemble. Les résonances du piano sont modélisées : aucun nouvel enregistrement de pédale ou de mécanique n’est revendiqué. Aucun essai physique sur tablette n’a été possible ici.

Voir le rapport `Pupitre-3.20.0-Audio-et-tests.md` pour le détail des onze points et les résultats réellement obtenus. Les documents 3.19.x conservés dans les sources sont historiques ; ce README est prioritaire pour cette livraison.
