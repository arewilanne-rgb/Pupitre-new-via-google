# Pupitre 3.29.24 — expression, fonctions auteur et performances

Base exacte : version livrée 3.29.23, code Android 164, même paquet et certificat Cinematic de test. Installer par-dessus, sans désinstaller. La version locale ancienne retrouvée après reprise de l’environnement a été mise à part ; la base a été restaurée depuis les sources et l’APK 3.29.23 livrées. Aucun projet réel de l’utilisateur n’a été supprimé ou modifié ici.

## Expression prête à jouer

Clavier → Jeu live → Curseurs → **Utiliser les commandes conseillées**.

Le bouton configure cette piste en une action : expression principale, liaisons MIDI CC1/CC11 et axes du pad. Il utilise les commandes réellement déclarées dans le preset. Les CC déjà affectés par l’auteur gardent leur rôle, y compris lorsqu’un CC pilote plusieurs paramètres. Les contrôleurs auteur reconnus comme non traduits ne sont pas remplacés par un effet.

Sans commande expressive enregistrée, le secours est un gain pur, annoncé comme tel : une prise unique ne devient pas une nouvelle nuance. Les commandes de timbre et de couches ne sont pas inventées. Les positions actuelles des commandes, le gain, les effets et le timbre ne sont pas changés par ce bouton. Une ancienne affectation personnalisée peut être rétablie par **Annuler la configuration**, tant que ce panneau reste ouvert. Le choix est enregistré par piste et instrument.

Les affectations mémorisées continuent à fonctionner lorsque le panneau live est masqué et sont reprises après réouverture. La reprise MIDI douce de la 3.29.23 reste active : rejoindre/croiser la position actuelle évite un saut. Les réglages de plage, de courbe du geste et le pad relatif restent disponibles. Aucun nouveau format d’enregistrement des gestes n’est ajouté.

## Fonctions auteur complétées

| Fonction | Restitution livrée | Limites et compatibilité |
|---|---|---|
| SFZ `trigger=release` | Fichier conservé à l’import, préparé avec les sons de la phrase et joué au relâchement effectif, après la pédale si elle retient la note. Vélocité de la note initiale et `rt_decay` en dB/s conservés. | Sous-ensemble pour banques avec une attaque jouable correspondante ; le comportement des lecteurs SFZ varie. `rt_decayN`, polyphonies de release particulières et scripts ne sont pas reproduits. |
| SFZ `trigger=release_key` | Relâchement physique distinct de la levée de pédale, sur le clavier tactile et les messages MIDI gérés par l’application. | Une banque uniquement composée de releases reste refusée. Ce n’est pas une certification d’équivalence à tous les lecteurs SFZ. |
| Releases Decent | `trigger=release`, décroissance `releaseTriggerDecay` en dB/s ou facteur linéaire/s, sélection par `loHoldTime`/`hiHoldTime`. La durée de touche décide de la prise ; la pédale peut retarder son départ. | Les releases avec boucle non bornée sont refusées explicitement. Les déclenchements conditionnels `first`, `legato`, `continuous` ne sont pas ajoutés. |
| Relâchement explicitement linéaire Decent | `releaseCurve=0` explicitement présent dans un nouvel import produit une descente linéaire qui atteint zéro au temps demandé. | Les anciennes métadonnées ambiguës ne sont pas changées automatiquement. Les autres courbes non linéaires restent signalées comme non reproduites exactement. |
| Enveloppe désactivée | Un nouvel import avec `ampEnvEnabled=false` ne reçoit pas l’ADSR de maintien habituel. La prise se termine selon sa durée, avec la protection de bord du lecteur. | Ce comportement ne fabrique pas de tenue ou de release. |
| Plusieurs micros / round robins | Une transaction par note : les couches ne multiplient pas les déclenchements de release entre elles. Les groupes de round robins des attaques et des releases restent distincts. | Les prises et les couches restent celles du preset ; aucune réduction silencieuse n’est faite. |
| Arrêt et export | Arrêt anticipé : annulation des releases futures et reprogrammation au relâchement effectif. L’export réserve la durée des vrais fichiers de release et leur transposition. Une courbe de gain déjà jouée n’est pas rejouée depuis son début sur la release. | Une piste déjà gelée contient son ancien audio ; la dégeler puis la regeler depuis ses sources est nécessaire. Les rendus préparés sont invalidés par la nouvelle révision de lecture. |

Les points de boucle contenus dans un WAV ne doivent pas réactiver une boucle sur une release jouée en one-shot. Ce cas est vérifié avec un WAV de test contenant un bloc `smpl`.

**Réimport nécessaire pour les banques concernées** : une ancienne importation SFZ a pu écarter les fichiers de release. L’APK ne peut pas recréer ces enregistrements. Réimporter la banque depuis les fichiers originaux permet de les récupérer ; conserver une sauvegarde du projet avant de remplacer une banque. Les anciens imports restent lisibles et ne sont pas convertis ou remplacés automatiquement. Les nouveaux imports déclarent le lecteur 3.29.24 comme minimum.

## Optimisations effectuées

L’audit a porté sur sélection des zones et round robins, commandes live, préparation des échantillons, partage des buffers, suivi des voix, nettoyage des banques et réutilisation de la planification. Les changements mesurés portent sur les dépenses répétées ci-dessous ; cela ne signifie pas que toute la charge de l’application a été réduite dans les mêmes proportions.

1. **Descriptions live réutilisées.** Les mêmes régions étaient parcourues et leurs liaisons sérialisées à chaque redemande des commandes. Le plan est maintenant conservé par instrument et métadonnées, avec reconstruction quand les tableaux de commandes ou régions sont remplacés. Seule la description est mémorisée : les valeurs jouées restent lues dans la piste.
2. **Sélection des zones réutilisée par plage de vélocité.** Les listes statiques déjà filtrées sont conservées, avec accès direct aux résultats chauds. Cache borné à 512 entrées et 65 536 références de zones supplémentaires par banque. Aucun buffer PCM n’est copié dans ce cache.
3. **Structure des round robins préparée.** Les groupes et leurs positions sont réutilisés au lieu de reconstruire une Map et plusieurs tableaux à chaque note. Les compteurs continuent à avancer ; les conditions de contrôleurs sont évaluées à chaque sélection.
4. **Nettoyage au retrait d’une banque.** Ses compteurs de lecture, keyswitches et anciens messages d’échec sont retirés. Les autres banques conservent leurs états. Cela évite des états périmés lors d’une réimportation et une accumulation de petites données après des changements de banques.
5. **Releases préparées.** Décodage et préparation PCM se font avec la préparation des sons, pas au relâchement. Les buffers prêts sont référencés sans copie par la note en cours. Si une release manque en direct, le problème est signalé ; à l’export, une source manquante provoque un échec explicite plutôt qu’un rendu prétendument complet.

La fréquence d’échantillonnage, les canaux, les prises, les articulations et les effets originaux n’ont pas été réduits pour obtenir ces résultats. Aucun mode allégé supplémentaire, élargissement, harmonique, compresseur ou réverbération de remplacement n’est ajouté. Les effets originaux et ceux explicitement choisis par l’utilisateur sont conservés.

Restaurer de véritables releases implique des voix et des buffers qui n’existaient pas dans un import incomplet. Ce coût légitime n’est pas annoncé comme gratuit ni forcément compensé par les économies de métadonnées. Les budgets de cache et de voix existants restent en place. La charge totale et la stabilité sur la tablette doivent être mesurées physiquement.

## Mesures avant / après sur ordinateur

Les résultats ci-dessous sont issus du navigateur de test sur ordinateur, avec la 3.29.23 exacte comme référence. Ce sont des tests reproductibles de métadonnées et de moteur, pas des mesures CPU, RAM ou de latence de la Galaxy Tab S8 Ultra. Les séries brutes, médianes et scripts sont dans `reports/author-3.29.24/`.

| Scénario reproductible | 3.29.23 | 3.29.24 | Portée |
|---|---:|---:|---|
| 25 000 sélections, mapping de 768 zones | 14.0 ms | 12.6 ms | Médiane de 7 lots ; résultat propre à ce scénario |
| 25 000 sélections, mapping dense de 6144 zones | 37.6 ms | 14.7 ms | Environ 61 % de temps en moins sur cette opération |
| Reconstruction / renvoi chaud des commandes, 5 000 zones et 12 contrôles | 10.93 ms/appel | < 0,001 ms/appel chaud | Métadonnées seulement ; pas le temps total d’ouverture de l’interface |
| Compteurs périmés après retrait de la banque de test | 168 | 0 | Les états de l’autre banque restent présents |


La comparaison de sélections vérifie les identifiants et leur ordre sur 4 000 déclenchements pour chaque scénario, avec contrôleurs et round robins. Les définitions de commandes live avant/après sont aussi identiques. Le coût de construction initial du plan n’est pas celui de son renvoi depuis le cache ; ces deux opérations ne doivent pas être confondues.

Sur le preset SFZ de test, la 3.29.23 ne conservait que deux zones d’attaque ; la 3.29.24 conserve ces deux micros plus deux zones de release. La composante du fichier de release, absente auparavant, reste présente près de sa fin enregistrée. Le rendu passe de 5,5 à 6,6 s pour réserver la queue complète dans ce scénario. Ce n’est pas un allongement arbitraire de toutes les notes.

Pendant le test de relâchement : **0 appel au décodeur et 0 allocation de buffer PCM**. Deux micros d’attaque produisent une seule release de touche, puis une seule release de pédale ; aucune multiplication entre micros. Pour le relâchement linéaire demandé à 1 s, la valeur à mi-parcours est exactement la moitié du niveau de départ et l’enveloppe finit à 1 s.

Trois rendus sur les véritables médias intégrés — violon, violoncelle et piano — sont identiques échantillon par échantillon à la 3.29.23, en stéréo à 48 kHz. Cela vérifie ces scénarios précis, pas toutes les nuances et toutes les banques.

## Validation

- 203 tests unitaires disponibles réussis, aucun échec. Deux anciens fichiers restent exclus car des WAV Mark nécessaires sont absents : `quality-356.mjs` et `catchup-358-unit.mjs`.
- 8 scénarios navigateur dédiés : import et export des releases avant/après ; touche/pédale et absence de préparation PCM au relâchement ; paramètres Decent ; arrêt anticipé sans release fantôme ; benchmark et équivalence des sélections ; nettoyage ; médias intégrés réels ; configuration dans l’application, annulation, persistance et MIDI panneau fermé.
- Régressions : 9 contrôles de lecteur, 5 de fidélité et 5 d’expression réussis. La gestion des projets est revérifiée : dernière version, suppressions, poids, sons partagés et rechargement.
- Définitions originales disponibles : 41 programmes examinés, dont le refus attendu du preset complexe Mark. L’audit de catalogue inspecte 157 instruments intégrés. Un audit de définition n’est pas une écoute.
- APK : même certificat, signature v2/v3 et alignement vérifiés. Tous les assets web sont comparés aux sources ; médias intégrés, composants Android natifs et cinq fichiers protégés sont comparés à la 3.29.23.

## Banques et limites restantes

| Banque / famille | Ce qui bénéficie de cette version | Ce qui n’est pas déclaré validé |
|---|---|---|
| Bowed Effigy et variantes | Commandes conseillées calculées depuis les véritables liaisons ; plan live réutilisé. | Audio original importé et effets encore non traduits : pas de nouvelle écoute ni d’équivalence complète annoncée. |
| Epharus, Strands | CC et axes du preset conservés ; accès en une action et réduction des recalculs de commandes. | Formules exactes des courbes non linéaires et filtres supplémentaires évalués à l’attaque restent limités. |
| Spellsinger | Commandes existantes de matière et de sources conservées, routage conseillé sans nouvelles couches. | Pas de nouveau jeu d’enregistrements ni de transitions inventées. |
| Auras Lair | Paramètres et effets déjà traduits conservés ; commandes live plus simples et réutilisées. | Certains effets et scripts restent non reproduits ; pas de validation d’écoute des FLAC originaux dans cette session. |
| Slinky / banques SFZ avec releases | Réimport capable de garder les zones de relâchement et leur décroissance compatible. | Aucun fichier original Slinky utilisé ici. Ne pas affirmer que cette banque possède des releases sans lire ses fichiers. |
| Violons intégrés | Rendu de non-régression sur vrais médias et régressions de transitions enregistrées. | Couverture des intervalles toujours partielle ; pas d’enregistrement de legato supplémentaire. |
| Mark / Nowa Taylor | Adaptations existantes conservées, réglages disponibles sans coloration ajoutée. | Le preset original complexe reste explicitement refusé par l’import générique. Il n’est pas présenté comme reproduit. |
| Autres instruments | Optimisations communes quand ils utilisent ces chemins et expression par gain annoncée quand aucune commande auteur n’existe. | Une banque à une seule nuance ne gagne pas de nouvelles prises. |

Restent notamment hors reproduction complète : courbes non linéaires Decent dont la formule exacte n’est pas établie ici, scripts propriétaires, certaines modulations/effets, releases autonomes sans zone d’attaque jouable, releases avec boucle non bornée et extensions SFZ particulières. Aucun substitut synthétique ne les masque.

Aucune écoute comparative humaine, mesure acoustique, validation Android physique, mesure de sous-alimentations matérielles, RAM tablette ou essai casque/Bluetooth/MIDI matériel n’a été effectué. Les messages MIDI des tests sont injectés dans l’application. Sur Tab S8 Ultra **8 Go** : vérifier première note froide/chaude, contrôles pendant les tenues, pédale, répétitions, accords, arrêt/reprise, plusieurs banques et utilisation prolongée ; contrôler aussi les changements de sortie. Le délai du Bluetooth reste distinct.

## Sources et reproduction

L’archive contient les sources exactes, tests et résultats. Les médias se restaurent sans conversion depuis l’APK livrée :

```
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.24-natif-test-arm64.apk
UBER_SIGNER=/chemin/signer.jar python3 tools/cinematic/release-328x.py /chemin/Pupitre-Cinematic-3.29.24-natif-test-arm64.apk
```

Tests unitaires : depuis la racine des sources, `node --test` avec les fichiers `tests/*.mjs`, en excluant les deux fichiers dépendant des WAV absents cités plus haut. Tests navigateur : `author-32924-browser.cjs`, `author-32924-audit.cjs`, puis les suites de régression citées, avec Playwright et `CHROMIUM_PATH` vers un Chromium compatible. Les autres versions de rapports sont historiques.

Documentation primaire consultée pour définir le sous-ensemble : [déclenchements SFZ](https://sfzformat.com/opcodes/trigger/), [rt_decay](https://sfzformat.com/opcodes/rt_decay/) et [format des groupes et échantillons Decent](https://decentsampler-developers-guide.readthedocs.io/en/latest/the-groups-element.html). Les différences entre lecteurs SFZ et l’absence de formule numérique complète des courbes Decent empêchent une certification générale d’équivalence.
