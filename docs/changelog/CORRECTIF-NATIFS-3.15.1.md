# Pupitre 3.15.1 — Correction des banques natives

Installer **Pupitre-Cinematic-3.15.1-test.apk** par-dessus la version Cinematic installée, sans la désinstaller. Même paquet `fr.pupitre.atelier.cinematic`, même certificat de test, versionCode56. Les projets et les banques déjà installées sont conservés. Fermer puis rouvrir complètement l’application après la mise à jour.

## Flûte native et autres anciens instruments

La 3.15.0 a introduit une régression : certaines premières banques WAV natives n’indiquent pas le nombre de trames dans leurs zones. Le lecteur comparait la longueur du tampon à cette valeur absente et rejetait les fichiers avec « Format décodé différent du manifeste ».

La 3.15.1 accepte l’absence historique de cette donnée. Elle contrôle toujours la fréquence de décodage, les canaux déclarés et le nombre de trames lorsqu’il est déclaré. Les erreurs détaillent désormais la valeur reçue et celle attendue. Un fichier réellement incohérent reste refusé.

**Il n’est pas nécessaire de télécharger ou d’importer les banques à nouveau pour corriger cette régression.** Le test de réouverture recharge une banque déjà installée sans migration de son manifeste. Aucun échantillon n’est modifié, normalisé ou rééchantillonné par ce correctif.

Vérifications : six WAV d’origine issus des mêmes sources que les banques natives (flûte, cor, violons, violoncelles, piano et grosse caisse), empreintes SHA256 contrôlées, décodage PCM exact et son rendu. Un échantillon représentatif par famille a été utilisé, pas l’intégralité de chaque banque. La flûte 44,1 kHz / 24 bits / stéréo est incluse dans ces contrôles. Un FLAC complet sans nombre de trames est également vérifié. Les références sont dans `tests/fixtures/native-compat/SOURCES.json`.

50 cas automatisés exécutés et réussis pour cette livraison, dont les imports Decent, le WAV/FLAC, les superpositions, la sauvegarde/réouverture, les transitions natives et les régressions SFZ/SF2, gel et export. Les tests plus anciens restent dans les sources avec leurs versions. La validation sur une tablette physique reste à effectuer ; aucun résultat acoustique Android n’est revendiqué.

Si un message subsiste : **Banques de sons → Tester le son → Exporter le résultat du test**. Les erreurs réellement dues à une fréquence, un nombre de canaux ou une longueur déclarés incompatibles ne sont pas masquées. Les limites Decent Sampler, les réglages de transitions et les fonctions de la 3.15.0 restent décrits dans `IMPORT-ET-TRANSITIONS-3.15.0.md`.
