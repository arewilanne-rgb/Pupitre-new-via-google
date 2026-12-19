# Pupitre 3.29.9 — fidélité Bowed Effigy (sources candidates)

Base : sources candidates 3.29.8, incluant la fusion des changements utilisateur. Version 3.29.9/code 149. Aucune APK compilée dans cette livraison. Lire reports/fidelity-bowed-3.29.9/report.pdf.

## Résultat

L’ancien import n’était pas complet : il retirait les groupes legato des presets 01, 03 et 04 et conservait les seuls groupes nonleg. Il ne reprenait pas le menu des douze IR. Le mode économie pouvait remplacer l’IR par une salle partagée.

Les deux états auteur sont désormais importés comme instruments distincts « Legato auteur » et « Polyphonique auteur ». L’état sauvegardé LEGATO ON est repris pour la traduction par défaut. Les départs, attaques (0,3 s), releases (0,5 s), routages, tags et cartographies sont conservés. Les étouffements opèrent entre événements de notes, avec isolation par instrument, piste et contexte ; les micros d’une même note ne s’étouffent pas mutuellement. Un relâchement déjà commencé n’est pas rallongé. L’historique libère ses références aux voix terminées ; les exports chronologiques éliminent aussi les anciennes entrées pendant la préparation. L’ordre logique des notes est conservé si les sons finissent de se charger dans un autre ordre.

Le menu « Espace · Air » reprend les douze IR et le choix sauvegardé ; Air dose le mélange. Toutes les réponses sont stockées avec déduplication, seule la sélection est préparée à la demande. Le choix le plus récent gagne en cas de chargements concurrents. Le menu est sauvegardé par piste et repris à l’export. Une réponse manquante provoque un refus visible avant publication de la nouvelle banque. La salle partagée ne remplace plus automatiquement l’IR pour ces nouveaux imports ; les choix explicites du réglage de banque restent possibles.

Le texte des DSPRESET originaux et leurs empreintes sont aussi conservés dans les nouveaux packs sous decentSource (données uniquement, jamais exécutées). Les neuf XML originaux de référence se trouvent dans tests/fixtures/bowed-effigy. browser.json contient leurs paramètres et toutes les liaisons des commandes audio.

## Ce qui n’est pas une reproduction complète

- Drift / Wow / Flutter : pitch-shifters non reproduits. Drift est à zéro dans les neuf états reçus ; une variante où ils seraient audibles reste refusée. Pas de faux effet de remplacement.
- Enveloppes : temps/niveaux conservés ; courbes et extinction de Pupitre non certifiées équivalentes à Decent. Une attaque auteur de 300 ms n’est pas une mesure de latence clavier.
- Pressure et Vibrate : évalués au départ de la note ; modifications pendant la tenue encore incomplètes.
- CC1 : mélange fonctionnel pendant la note et à l’export ; état avant le premier message à comparer à Decent. La convention de défaut existante n’a pas été changée sans référence.
- Convolution : fichiers et dosage conservés ; normalisation, niveaux et comportement exact de changement d’IR à comparer au moteur de référence.
- Interface animée et panneaux graphiques Decent non reproduits. Version Kontakt/WIPS non transcrite. Aucun intervalle enregistré inventé.
- Limites de sources et préchargement de partition de l’audit 3.29.8 toujours ouverts. Conserver l’IR auteur peut coûter plus de CPU.

Aucun WAV original Bowed, aucun rendu de référence Decent, aucun essai physique Android ou Bluetooth. Les données XML sont réelles ; l’audio de test est synthétique. Pour comparer l’audio, fournir quelques exports Decent sur des notes identifiées avec les mêmes paramètres, sans traitements externes. Pas besoin de toute la banque pour les premiers essais de référence.

## Vérifications

146 tests Node (dont deux scénarios d’ordonnancement des tags), huit scénarios de fidélité sur les vrais XML et des WAV synthétiques, 17 régressions Bowed, quatre clavier/presets. Contrôles d’import Decent, grosses banques et import tolérant réussis. Le graphe C++ hôte / Chromium reste dans le seuil à -84,5 dB RMS relative : comparaison des deux moteurs Pupitre uniquement. Résultats JSON, journaux et preuves dans reports/fidelity-bowed-3.29.9.

Reproduction : `node --test tests/*.mjs`. Pour les tests navigateur, définir CHROMIUM_PATH vers Chromium headless puis lancer `node tests/bowed-fidelity-browser.cjs`. Le contrôle C++ nécessite aussi PWA_RENDER vers le renderer hôte, comme dans les tests natifs existants.

## Mise à jour et préservation

Les banques installées ne sont pas réécrites automatiquement. Les nouvelles variantes et le menu d’IR exigent un nouvel import avec le moteur 3.29.9. Le minimumEngine empêche de les ouvrir avec une version qui ignorerait les étouffements ou le choix d’IR.

Les fichiers natifs, tampon, cache disque, comparaison et les modules de performance 3.29.8 sont conservés : preuve dans provenance.json. Le préchargement initial borné de daw/daw.js reste conservé ; seules les lignes de présentation du nouveau menu sont ajoutées à ce fichier.

Les médias intégrés sont omis du ZIP compact. Restaurer avec tools/performance/restore-audio.py en lui passant explicitement l’APK 3.29.7, dernière APK livrée. reports/release-verification.json conserve volontairement son reçu (SHA256 804b5460f51ad4fdd5a2a39654f557d4011fdc44e1ecc04a17cea36a7a62d08d). Il n’atteste aucune APK 3.29.8 ou 3.29.9.
