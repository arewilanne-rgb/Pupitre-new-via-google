# Pupitre Cinematic 3.28.0 — banques et cache audio

APK ARM64 pour Galaxy Tab S8 Ultra 8 Go, paquet `fr.pupitre.atelier.cinematic`, code 137. Installer par-dessus la version native précédente, sans désinstaller. Même certificat de test que la 3.27.4.

## Utilisation

- Dans **Réglages → Banques ajoutées / Ajouter une banque de sons**, cherche une banque ou un instrument. Trie par nom, date, taille ou utilisation dans le studio. Chaque banque indique le nombre de pistes du studio qui la référencent.
- **Instruments et détails** affiche la taille stockée, les économies de stockage par partage d’échantillons, le cache, les zones, articulations et commandes. La liste affiche 40 instruments à la fois, puis « Afficher la suite ». **Tester cet instrument** ouvre directement son test.
- À l’import manuel d’un ZIP/DSLibrary Decent contenant plusieurs presets, choisis les presets voulus. Les presets et sons non sélectionnés ne sont pas lus ni copiés par le convertisseur. Les fichiers partagés restent dédupliqués. Une sélection incompatible échoue explicitement, sans publier une banque partielle. **Annuler la copie** interrompt un import Decent et nettoie sa copie temporaire. Le scanner de dossiers conserve son fonctionnement automatique.
- Dans les **Boutons de l’instrument** d’une piste, exporte ou importe un petit JSON de positions des commandes, ou copie ces positions aux autres pistes modifiables du même instrument. Le fichier est vérifié par nom d’instrument et définition complète des commandes, y compris leur rôle et leurs valeurs d’origine. La copie conserve notes, effets et automations ; les pistes audio ou gelées sont exclues. Les courbes d’automation restent prioritaires. Les fichiers ne contiennent pas d’audio, de mixage ni d’effets de piste.
- Le cache des échantillons propose **192, 384 ou 512 Mio**. La valeur par défaut reste 384 Mio. Une valeur plus basse peut demander davantage de rechargements. **Libérer les sons inutilisés** enlève les références du cache aux échantillons non protégés ; leur résolution n’est pas modifiée. Les sons épinglés pour la partition ou l’export sont conservés et peuvent dépasser ce budget. Cette mesure ne représente pas toute la RAM de l’application : effets, buffers calculés et autres caches restent distincts. La récupération physique de RAM dépend du ramasse-miettes.

## Performances et fidélité

La recherche indexe une fois les noms de chaque banque. Les listes de détails sont paginées. L’import Decent n’ajoute plus un temporisateur et une mise à jour d’interface par zone : progression limitée à une mise à jour toutes les 80 ms et rendu de la main selon un budget de 8 ms, en plus des transactions asynchrones. Le diagnostic de banque parcourt le PCM par blocs de 32 768 valeurs et peut être annulé. Il ne remplace plus les épingles du morceau par celles de sa note de test.

Les 2 863 entrées de sons intégrés sont identiques octet pour octet à la 3.27.4. Les bibliothèques natives sont également identiques ; aucun changement des effets, de la polyphonie, de la résolution, de l’horloge ou de la politique des tampons de sortie. Le moteur natif et les préparations progressives de la 3.27.4 sont conservés. Le budget de cache ne change pas le traitement audio.

Les rapports d’import, de diagnostic et de test utilisent désormais la version actuelle, centralisée dans `js/version.js`. La validation des banques compare aussi leur version minimale à cette version, plutôt qu’à l’ancienne constante 3.25.5.

## Bowed Effigy : limite connue

L’espace manquant entre `rootNote="74"` et `end="416094"` est réparé par le lecteur XML. Les valeurs entre guillemets, commentaires et CDATA sont protégés. Cela ne suffit pas à prendre en charge toute cette banque : les routages de micros `BUS_VOLUME` et les fonctions qui modifient le son restent refusés lorsqu’ils ne sont pas interprétés. Aucun routage ni effet n’est ignoré pour forcer l’import. Le rapport complet de l’extracteur 1.1 est encore nécessaire pour finir l’analyse des presets ; l’ancien rapport ne contient que le début et la fin du preset principal.

## Vérifications effectuées sur ordinateur

- 129 tests unitaires réussis.
- 10 scénarios nouveaux : import de banques réelles synthétiques, sélection de presets et exclusion des métadonnées Mac, absence de copie des sons non sélectionnés, annulation sans banque partielle ni enregistrement temporaire, cache sélectif et épingles, PCM exact après rechargement, réglages de piste et copie, téléchargement/réimport effectifs du JSON, réparation XML avec refus maintenu des bus inconnus, diagnostic annulable et accès au gestionnaire depuis les réglages. Affichages 980 × 780 et 412 × 915 sans débordement global.
- 18 scénarios Decent existants réussis, dont lecture polyphonique, vélocité, transposition, commandes, modulation, effets, import FLAC 16/24 bits et absence de banque partielle en cas d’erreur.
- 6 scénarios de préparation native réussis, avec rendu C++ et comparaison PCM exacte pour les deux transferts de référence.
- 10 scénarios d’horloge et 7 scénarios d’intégration/repli natif réussis.
- Compilation Java/DEX, certificat, CRC, alignement ZIP 16 Kio, correspondance des assets et conservation des sons vérifiés dans l’APK. Vérification de l’identité des trois bibliothèques natives et des sources C++ avec la livraison précédente.

Rapports dans `reports/banks-3.28.0/`. Aucun essai de cette 3.28.0 sur appareil Android physique ou émulateur : les performances, le Bluetooth et l’installation restent à confirmer sur la tablette. Ces tests ne mesurent pas un gain de CPU ou de latence sur la Tab S8 Ultra.

## Recompiler

La procédure native Java est dans `tools/native-engine/build-android.py`. Le projet Kotlin/Gradle historique ne construit pas cette variante. Avec SDK 36, build-tools 36.0.0, JDK 17+ et une APK native précédente pour les sons :

```sh
python3 tools/native-engine/build-android.py --base /chemin/Pupitre-Cinematic-3.27.4-natif-test-arm64.apk --sdk /chemin/android-sdk --reuse-native
```

Ce mode réutilise uniquement les bibliothèques natives dont les octets correspondent aux précompilés fournis, après vérification de tous les fichiers natifs avec `native-prebuilt/sources-sha256.json`. Si ces sources changent, recompiler avec `--ndk /chemin/android-ndk-r28c --oboe /chemin/oboe-1.9.3.aar` au lieu de `--reuse-native`. Le constructeur vérifie les sons et les assets après signature. Les sources compactes ne dupliquent pas les centaines de Mo de sons déjà présents dans l’APK.
