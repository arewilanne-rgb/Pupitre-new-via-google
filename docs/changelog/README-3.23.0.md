# Pupitre 3.23.0 — Optimisations à qualité audio conservée

Installer l’APK Cinematic 3.23.0 par-dessus l’installation existante, sans désinstallation : même paquet `fr.pupitre.atelier.cinematic`, même certificat de test, versionCode 82. Installation et écoute sur tablette physique restent à effectuer.

## Changements

- Le mode économie allège l’interface et augmente la marge de programmation audio. Il ne retire plus de doublures, de bruits de jeu, de premières réflexions ni de traitement de pupitre, ne substitue plus une salle commune pour cette raison et ne réduit plus la polyphonie à 48 voix. Les plafonds historiques par piste, le plafond global par défaut et le plafond général de cinq salles restent en place. Les réglages artistiques ne sont pas modifiés.
- Le filtre de détection interpolée 4× du limiteur conserve exactement ses coefficients et son ordre d’accumulation. Un historique circulaire doublé évite un masquage d’indice par multiplication ; les entrées réellement mono évitent le calcul identique du second canal.
- Les bandes d’EQ Studio statiques ne créent plus de détecteur/AudioWorklet inutilisé. Il est créé lors de la première activation de l’atténuation dynamique. La détection, les fréquences, les enveloppes et la précision ne sont pas réduites.
- Les contrôleurs Studio n’allouent plus systématiquement le Waveshaper de compatibilité si l’AudioWorklet est déjà prêt. Le compteur de réduction répond à la demande de l’interface, sans messages périodiques quand les cartes sont fermées.
- Le PCM des réponses impulsionnelles Studio est inchangé. Un Worker prépare les changements et les presets, avec transfert des tableaux Float32. Si le Worker n’est pas disponible, le même générateur synchrone sert de repli. Les exports restent synchrones et déterministes. Après un changement, le convolueur devenu muet libère son ancien buffer après les 160 ms de fondu. Les IR classiques réutilisent aussi leur AudioBuffer dans le même contexte, avec cache borné.
- Les effets d’insert dont les paramètres n’ont pas changé ne sont plus réappliqués lorsqu’un autre effet du rack est modifié. Les glissières regroupent leurs préécoutes par image ; le réglage final est appliqué et sauvegardé immédiatement.
- Les changements limités aux effets d’insert/master ne reconstruisent plus toute la partition pendant la lecture. Notes, sources, variantes, automations, sections, nuances, boucles, tempo et réglages de jeu invalident le cache. Les plans d’ambiance sont également mis en cache et invalidés sur leurs entrées propres.
- Un compteur partagé suit les octets des buffers décodés, sans rescanner tous les sons à chaque chargement/éviction. Les alias ne comptent qu’une fois. Budget et PCM inchangés ; les buffers épinglés restent protégés.
- Le préchargement complet de confort attend le repos au lieu de démarrer sur une lecture, un enregistrement ou des notes tenues. La mesure de vitesse ne se lance plus de force au bout de trente reports pendant la lecture.
- Le diagnostic affiche les retards du programmateur, événements tardifs/dépassés et marge de programmation. Ce ne sont pas des compteurs de décrochages matériels Android.

Aucun des quatre éléments à préserver n’a été supprimé. Instruments, banques, presets, anciens effets et correctifs des violons sont conservés. Aucun échantillon n’est reconverti, rééchantillonné ou normalisé par cette version.

## Validation et limites

Lire `reports/optimization-3.23.0-summary.json` et le rapport livré. Les comparaisons PCM se font contre la 3.22.0. Les impulsions et le limiteur sont comparés bit à bit ; une phrase acoustique complète est comparée par soustraction, à la précision numérique du moteur. Les différences infinitésimales de sommation du navigateur ne sont pas présentées comme des changements de timbre.

Les mesures sont sous Chromium/Linux et Node. Elles ne prouvent ni la latence tactile, ni la charge CPU audio, ni l’absence de décrochages sur une Tab S8 Ultra physique. Une surcharge extrême peut toujours dépasser les ressources disponibles. Les limites de résolution matérielle et du limiteur interpolé de la 3.22.0 restent applicables.

## Reprise et reconstruction

Les sources compactes conservent les métadonnées et les licences. Restaurer l’audio exact depuis l’APK livré :

```sh
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.23.0-test.apk
```

Le SHA-256 est vérifié avant extraction. La livraison réutilise les classes Java et ressources Android compilées de la 3.22.0 vérifiée, sans changement natif. `tools/cinematic/repack-frontend.py` attend l’APK et les sources 3.22.0 dans `../inputs-perf/`, met à jour le manifeste et les assets, réaligne et signe. Aucune compilation Java complète n’a été effectuée. Une reconstruction native complète est disponible par `tools/cinematic/build-apk.sh` avec JDK 17/SDK 36/build-tools 36.0.0.

Contrôles : `node --test tests/*.mjs`, `node tests/effects-browser.cjs`, `node tests/violin-fixes-browser.cjs`, `node tests/optimization-browser.cjs`, `node tools/optimization/limiter-benchmark.cjs`, `python3 tools/optimization/preservation.py` et `python3 tools/cinematic/verify-delivery.py`. Playwright est recherché via CODEX_PRIMARY_RUNTIME_NODE_MODULES, Chromium via CHROMIUM_PATH. Le comparatif navigateur attend les fichiers web 3.22.0 sous `../baseline-perf/www/` (ou PUPITRE_BASELINE_WWW), extractibles de l’APK 3.22.0. Les références DSP/IR unitaires sont incluses.
