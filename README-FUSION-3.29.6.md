# Pupitre 3.29.6 — reprise de la dernière base utilisateur

La livraison précédente de cette conversation, appelée 3.29.5, avait été produite depuis la 3.29.4. L’archive envoyée ensuite par l’utilisateur porte aussi le numéro 3.29.5 et contient des changements de moteur supplémentaires. Cette 3.29.6 part de cette archive utilisateur et intègre les correctifs Bowed.

## Base et fusion

Archive utilisateur — Pupitre-3.29.5-sources-tests-et-rapport.zip. Son empreinte figure dans reports/fusion-3.29.6/preservation.json. Les modifications Bowed de audio.js ont été fusionnées à trois voies, avec la 3.29.4 comme ancêtre commun. Aucun conflit textuel. dfx-runtime.js reçoit le correctif de réverbération. Les versions de package.json, version.js et build.gradle.kts sont alignées sur 3.29.6, code 146.

Les fichiers native-audio.js, decoded-pcm-store.js, output-buffer.js et daw/compare-ui.js de l’archive utilisateur sont conservés octet pour octet. Le contrôle des autres fichiers de l’archive relève zéro fichier manquant et zéro modification imprévue. Le rapport de préservation contient leurs empreintes et les exceptions attendues.

Le moteur sain reprend après l’arrière-plan. L’ouverture ou la fermeture du clavier conserve le même moteur. Les transferts adaptatifs, la préparation des notes froides, la garde de charge et le cache PCM disque agrandi proviennent des sources utilisateur. Le réglage Automatique suit la politique de cette base.

## Correctifs Bowed intégrés

- La limite de polyphonie par piste compte les notes logiques et regroupe leurs couches de micros/CC1. Le plafond global de sources continue de borner la charge. Un gros accord peut atteindre ce plafond.
- Les boucles continues restent actives pendant le relâchement de l’enveloppe.
- Avant l’arrivée d’une réponse impulsionnelle, le son direct garde son niveau. L’IR est ensuite attachée au même graphe, avec une traîne de réverbération contrôlée par rendu.

Les banques installées bénéficient des changements de lecture avec la mise à jour de l’application.

## Vérifications réalisées

Essais sur ordinateur. Les compteurs du moteur Android sont simulés dans les tests de recréation et de charge. La banque Bowed est testée avec les XML réels et du PCM synthétique. Aucun test matériel sur la tablette, aucune écoute des WAV originaux de Bowed.

- 143 tests Node réussis avant et après la fusion.
- Tests moteur de la base utilisateur réussis avant et après. Après fusion, le scénario de 236 Mio relève zéro recréation et zéro renvoi de PCM à l’ouverture/fermeture du clavier, ainsi qu’au retour d’arrière-plan. Le changement réel de sortie provoque une recréation. La note froide de test est préparée par morceaux et démarre.
- Cinq scénarios de garde de charge réussis avant et après.
- Seize scénarios Bowed réussis après fusion.
- Quatre scénarios clavier/presets de la base utilisateur réussis.
- Comparaison du graphe de réverbération Chromium / C++ hôte réussie à −131,9 dB d’erreur relative dans le test.
- Les assets de l’APK sont identiques aux sources livrées. Même certificat de test, mêmes 2 860 sons intégrés, mêmes bibliothèques natives et mêmes fichiers artistiques protégés que l’APK de base.

Journaux courants dans reports/fusion-3.29.6, résultats Bowed dans reports/bowed-3.29.5/browser.json et clavier dans reports/keyboard-bowed-3.29.4/browser.json. Le nom de ces deux derniers dossiers désigne l’origine des scénarios. README-MOTEUR-3.29.5.md est le rapport fourni avec la base utilisateur.

## Installation et reconstruction

Installer Pupitre-Cinematic-3.29.6-natif-test-arm64.apk par-dessus l’application actuelle. Sources compactes dans Pupitre-3.29.6-sources-tests-et-rapport.zip. Restaurer les médias exacts avec tools/performance/restore-audio.py et l’APK 3.29.6. Le reçu reports/release-verification.json contrôle son empreinte.

La reconstruction utilise tools/cinematic/release-328x.py avec l’APK 3.29.4 mentionnée dans le rapport utilisateur. Le DEX et le moteur natif restent compatibles avec cette base. La vérification de livraison utilise tools/banques/verify-3296.py avec cette APK et l’archive utilisateur.
