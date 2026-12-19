# Pupitre 3.21.0 — Presets Rock

Huit nouvelles ambiances : Rock classique, Hard rock, Punk rock, Rock alternatif, Grunge, Rock progressif, Post-rock et Ballade rock.

Dans une piste, ouvrir **Ambiance** (le bouton peut afficher le nom du preset actuel), puis le filtre **Rock**, placé juste après **Toutes**. Dans les réglages de piste, le même accès est sous **Ambiance du son → Choisir une ambiance (presets)**. Toucher une carte applique le preset et lance son audition.

Les réglages s’adaptent à l’instrument : ampli pour les guitares et dose parallèle sur l’orgue ; grave préservé pour la basse ; attaques de batterie sans échos ; traitement plus léger pour piano, cordes et autres instruments. Ce sont des presets des sources et effets existants, sans nouvelle banque enregistrée.

Installer l’APK sur 3.20.1, sans désinstallation : paquet et certificat identiques, versionCode 80. Les corrections de violons de la 3.20.1 et les presets précédents sont conservés.

## Sources compactes et reconstruction

Restaurer les ressources audio exactes depuis l’APK livré :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.21.0-test.apk
```

Le SHA-256 de cet APK est vérifié. Ensuite, une reconstruction native complète utilise Android SDK platform 36, build-tools 36.0.0 et Java 17 : `ANDROID_SDK_ROOT=/chemin/sdk bash tools/cinematic/build-apk.sh`. Le compilateur Eclipse est également utilisable avec ECJ_JAR si javac est absent.

Pour cette livraison, les classes Android et les ressources compilées de l’APK 3.20.1 vérifié ont été réutilisées : aucun code natif n’a changé. `tools/cinematic/repack-frontend.py` met à jour les fichiers web, la version du manifeste, puis réaligne et signe l’APK. Cette procédure exige l’APK et le ZIP de sources 3.20.1 sous `../inputs-rock/`. Les empreintes, la signature et l’égalité des ressources sont contrôlées. La reconstruction native complète n’a pas été exécutée pour cette livraison.

`tools/cinematic/verify-delivery.py` vérifie le résultat. `tools/rock/calibrate.cjs` reproduit le recalage RMS sur sept instruments. Tests : `node --test tests/*.mjs` et `node tests/rock-browser.cjs` avec Playwright, CODEX_PRIMARY_RUNTIME_NODE_MODULES et CHROMIUM_PATH.

Les anciens README et rapports sont conservés comme historique. Ce README fait foi pour la 3.21.0.
