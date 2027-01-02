# Pupitre 3.29.23 — expression fidèle, sans couleur de remplacement

Base exacte : 3.29.22, code Android 163. Installation par-dessus avec le même paquet et le même certificat Cinematic de test. Aucun projet réel de l’utilisateur n’a été modifié ou supprimé ici.

Cette livraison traite les points 1–7, 9 et 11 de la liste demandée. Les points 8, 10 et 12 ne font pas l’objet de nouvelles fonctions : ni refonte des boucles/couches, ni extension de l’enregistrement des gestes, ni nouvel outil de comparaison ou de mesure destiné à l’utilisateur. Les fonctions existantes correspondantes sont conservées. Les tests internes servent à vérifier les corrections.

## Changements par point

| Point | Travail livré | Ce qui reste limité |
|---|---|---|
| 1. Caractère de l’auteur | Fiche « Fidélité au preset source » : état de traduction, commandes et positions initiales, effets déclarés, type de liaison et fonctions manquantes. Aucun filtre inventé pour remplir « Timbre auteur ». Les contrôles de micros sont correctement annoncés actifs pendant la tenue. | Une traduction n’est jamais présentée comme une certification d’équivalence au lecteur original. Les fonctions absentes des fichiers ou non traduites restent absentes. |
| 2. Notes tenues | Les commandes compatibles de gains, enveloppes, filtre principal, micros et effets originaux restent pilotables sans redémarrer la source. Leur disponibilité pendant la tenue ou à la prochaine attaque est indiquée. Régression audio vérifiée. | Certaines commandes de filtre supplémentaires restent évaluées au départ ; les courbes ADSR non linéaires ne sont pas reproduites exactement. |
| 3. Expression principale | Dans Jeu live, choix de la commande principale parmi gain pur et véritables commandes de volume/mélange du preset. Plage MIDI, inversion et courbe linéaire/progressive/rapide, mémorisées par piste/instrument. CC1 sans liaison auteur pilote l’expression choisie ; un CC auteur déclaré non pris en charge n’est pas remplacé par une modulation. | Une banque à une seule nuance ne gagne aucune nouvelle nuance enregistrée. Le gain pur reste identifié comme volume uniquement. Les courbes de geste concernent le pilotage MIDI de cette commande ; les curseurs tactiles affichent directement sa valeur. |
| 4. Dimensions séparées | Expression, nuance, timbre et force des prochaines notes restent distingués. Accès aux autres commandes originales dans « Attaque, maintien et espace ». Si l’auteur lie deux dimensions au même contrôle, l’interface l’explique et évite de présenter deux curseurs indépendants. | Pupitre n’invente pas une séparation que les prises ou le preset ne permettent pas. Les menus discrets de banque restent dans leurs réglages existants. |
| 5. Raccords | En restitution fidèle, les raccords historiques ne créent plus de creux de souffle/archet, ne sautent plus une portion d’attaque et n’effectuent plus de recherche de décalage de phase au déclenchement. Pas de nouveau glissement de hauteur. Les transitions enregistrées et les lois de raccord du lecteur de performances sont conservées et testées. | Une liaison de lecture n’est pas un legato enregistré. Les instruments importés sans transitions déclarées conservent leurs attaques ; aucune prétendue transition acoustique n’est fabriquée. |
| 6. Attaques et disponibilité | Préchargement du clavier cohérent avec l’articulation réellement choisie, ses indicateurs staccato/pizzicato et la force live mémorisée. Une préparation incomplète peut être retentée lors d’une prochaine demande, sans boucle de rechargement automatique. En HD fidèle, une source enregistrée indisponible ne déclenche plus une synthèse de secours. | Le chargement à froid d’un vrai fichier reste nécessaire ; les performances natives et la première note physique exigent un essai tablette. Les instruments explicitement conçus comme synthèses restent identifiés et disponibles. |
| 7. Fins et arrêt | Arrêt manuel : relâchement de la voix selon son enveloppe, annulation des notes futures et des one-shots retardés, conservation des one-shots déjà démarrés. L’arrêt d’urgence reste distinct. L’étouffement rapide Decent utilise un fondu de 5 ms au lieu d’une mise à zéro instantanée. Les graphes d’effets ne sont pas détruits à l’arrêt. | Les sons SFZ trigger=release/release_key ne sont toujours pas importés. Aucun release fictif ne les remplace. Les arrêts système, changements de moteur et l’arrêt d’urgence peuvent interrompre le son. |
| 9. Jeu live | Pad relatif par défaut, sans saut au contact ; maintien de position ou retour optionnel en 160 ms. Reprise MIDI douce : rejoindre/croiser la valeur présente avant d’agir. Cibles tactiles agrandies, capture du pointeur, annulation correcte du geste et défilement conservé pendant les commits. | Pas de validation tactile physique ou de contrôleur MIDI matériel ici. Les préférences sont propres à la piste et à son instrument, sans réécrire toutes les autres pistes du même instrument. |
| 11. Registres et alternatives | Fiche de couverture complétée par une analyse dépliable par articulation. Les notes du projet et les sources des pistes gelées restent incluses dans l’analyse existante. Les alternatives existantes restent des propositions d’écoute, sans remplacement automatique. | Il s’agit d’une analyse des zones déclarées, pas d’un jugement d’écoute ni d’une détection de hauteur. Aucun registre n’est certifié « riche » sur cette seule base. |

## Suppression de la couleur ajoutée

La 3.29.21 proposait à défaut de commande auteur une « Couleur adaptée », constituée de deux shelves opposés à 350/3 500 Hz, jusqu’à ±3 dB. L’analyse de son code prouve qu’elle modifiait la balance spectrale indépendamment du preset et des prises ; elle ne recréait pas un contrôle auteur absent. Elle est retirée selon la nouvelle demande de fidélité sans effet ajouté.

La commande et ses chemins DSP sont supprimés du moteur et des pistes. Les anciens champs restent dans les données des projets, sans activer de traitement et sans provoquer d’erreur. Deux interfaces de compatibilité inertes restent importables pour les anciennes intégrations ; elles n’allouent aucun nœud, quelle que soit la valeur ancienne. Un retour à l’APK précédente et à une sauvegarde permet de retrouver l’ancien comportement. Ce changement peut rendre différent un ancien projet qui utilisait volontairement cette couleur ; le champ n’est pas effacé.

Les effets des presets originaux, le mastering explicitement choisi, les racks utilisateur et le profil manuel de sortie haut-parleurs de la 3.29.22 ne sont pas retirés. Aucun nouveau chorus, vibrato, élargissement, saturation, compression ou réverbération de compensation n’est ajouté. Si le preset original utilise ces effets, leur présence n’est pas assimilée à une coloration involontaire.

## Utilisation

Clavier → Jeu live → Curseurs → « Adapter mon geste · sans effet ajouté » : choisir la source d’expression, adapter la plage et la courbe MIDI. La reprise douce est active par défaut ; le message demande de rejoindre la position actuelle avant de prendre la main. Cela évite un saut de volume lors de la connexion ou après un réglage tactile.

Le pad conserve sa position au relâchement par défaut. Le mode relatif part de cette position, même si le doigt touche ailleurs. Le retour optionnel revient à la position précédant le geste, pas à une valeur arbitraire du preset. Les commandes d’articulation continuent d’agir sur les prochaines notes.

« Ce que permet cette banque » dans Jeu live et « Source · qualité » dans la liste des sons expliquent les capacités et les limites. Une commande absente n’est plus remplacée par un filtre générique.

## Banques et sources examinées

L’audit analyse les définitions de presets réellement présentes, pas de nouvelles écoutes. Le détail par programme, les commandes, leurs valeurs initiales et les limites sont dans reports/expression-3.29.23/audit.json. Les enregistrements importés originaux ne sont pas présents ici.

| Banque | Validation disponible et résultat | Fidélité conservée / limites |
|---|---|---|
| Bowed Effigy et variantes | Définitions originales conservées, converties en plusieurs programmes ; commandes de micros, pression, air, corps ou CC suivant le preset repérées par leurs liaisons réelles. | Pas de couleur de remplacement. Certains effets restent non traduits ; leur présence est signalée. Pas de comparaison d’écoute avec le lecteur d’origine. |
| Epharus | XML disponible ; mélange CC1, filtre CC2 et enveloppes retrouvés. | Tables et valeurs initiales conservées. Aucun nouveau mélange ou modulation fabriqué. IR et enregistrements réels non réécoutés. |
| Strands | XML disponible ; filtre, enveloppes et lien vélocité/filtre repérés. | Le filtre supplémentaire de vélocité reste une fonction évaluée à l’attaque ; ne pas le présenter comme une modulation continue complète. |
| Spellsinger | XML disponible ; Sustains, Drones, One Shots, Wicked/CC1, Attack et Release repérés. | Les sources et commandes déclarées restent distinctes ; aucune couche de substitution. |
| Auras Lair | 21 presets source disponibles, commandes ADSR, filtre, expression CC11 et effets repérés. | Certains effets et certains liens de vélocité restent partiels. La correction d’import de la 3.29.19 est conservée. |
| Fragile Violins Free | Définition disponible et auditée. | Pas de validation des enregistrements originaux importés ; statut de traduction, pas de certification sonore. |
| Violons / violoncelles intégrés | Régressions sur de véritables médias intégrés et sur les transitions enregistrées disponibles. | Tous les médias intégrés sont conservés octet pour octet. La couverture des intervalles enregistrés demeure partielle. |
| Mark / Nowa Taylor Violin Experiments | Le preset original complexe est reconnu et reste explicitement refusé par l’import générique. Le message renvoie vers les adaptations existantes. | Les variantes statiques/progressives existantes restent des adaptations ; elles ne sont pas déclarées identiques au lecteur original. Fonctions complètes et audio manquant nécessaires pour aller plus loin. |
| Slinky | Fichiers originaux absents de cette session ; aucune validation spécifique de ses commandes ou de ses prises n’est annoncée. | Les améliorations communes s’appliquent aux zones déjà correctement importées ; vérifier la banque réelle sur tablette. |
| Autres banques intégrées | 157 instruments du catalogue inspectés ; pas de commandes auteur déclarées dans leurs définitions actuelles. | Expression par gain et force des notes disponibles. Aucun « Timbre auteur » inventé pour remplir une case. |

## Mesures et tests

- 193 tests unitaires disponibles réussis, aucun échec. Deux anciens fichiers restent exclus car trois WAV Mark nécessaires ne sont pas dans cette copie : quality-356.mjs et catchup-358-unit.mjs.
- 5 nouveaux scénarios navigateur réussis : arrêt/releases/notes futures/one-shots ; MIDI et pad ; commande pendant la tenue ; source manquante sans oscillateur ; persistance et stabilité du défilement dans l’application réelle.
- Régressions lecteur : 9 contrôles réussis. Régressions fidélité : 5 contrôles réussis, dont véritables médias intégrés et transitions de violon. Les tests de boucles existantes sont des vérifications de non-régression, pas une nouvelle implémentation du point 8.
- Gestion des projets de la 3.29.22 revérifiée : conservation de la dernière version, suppression individuelle/groupée, poids, conservation du fichier partagé et réouverture.
- Audit de définitions originales : 41 programmes examinés, dont 40 traduits et un refus Mark attendu ; détail dans audit.json ; Violin Experiments est un refus attendu, pas une importation validée. Le test du filtre auteur utilise un signal généré et ne remplace pas une écoute de la banque.

Comparaison 3.29.22 → 3.29.23 sur la même source de test et le même preset, release=1 s : l’ancien arrêt forçait la source à s’arrêter à environ 0,170 s ; le nouveau laisse l’enveloppe programmer environ 1,805 s, selon la loi exponentielle déjà utilisée par ce lecteur. L’enveloppe passe continûment de 0,385 au moment de l’arrêt à environ 0,182 après 250 ms. Le buffer source est le même. Une note future et un one-shot retardé sont annulés ; un one-shot déjà commencé reste intact. Il ne s’agit pas d’une modification arbitraire de toutes les releases.

Autres mesures de tests : une couche tenue passe d’environ 0,8 à 0,201 pour une cible 0,2, sans redémarrage de sa source. Le filtre original de test passe de 3 100 à environ 1 360 Hz pour sa commande, sans source redémarrée. La reprise MIDI bloque une valeur 0,1 lorsque la position est 0,7 puis accepte le franchissement à 0,8. La position du pad ne saute pas au contact et son nœud reste connecté après sauvegarde du geste.

## Performances, projets et limites restantes

Aucun nouveau DSP créatif n’est ajouté. La couleur de secours et sa recherche de nœuds disparaissent ; la recherche de phase des raccords historiques est évitée en mode fidèle. Les nouvelles fiches sont calculées à l’ouverture, pas dans le fil audio. Le préchargement reste borné à la fenêtre existante du clavier ; il n’est pas étendu à toutes les touches ou couches. Les queues conservées après un arrêt restent de vraies voix actives, soumises aux budgets existants du moteur. Aucun gain CPU, mémoire, latence ou sous-alimentation sur tablette n’est annoncé sans mesure matérielle.

La révision des rendus préparés est incrémentée afin que les anciens résultats ne masquent pas les corrections lors de leur régénération. Une piste déjà gelée contient un audio existant : la dégeler depuis ses sources puis la regeler est nécessaire pour entendre les changements de lecture. Les sources conservées des pistes ne sont pas supprimées.

Restent insuffisants ou non vérifiés : le preset complexe Mark original ; les banques dont des scripts, effets ou courbes sont absents du lecteur ; les releases SFZ exclues à l’import ; Slinky sans fichiers ; les registres dont les prises sont trop rares ou transposées. Aucune de ces limites n’est compensée par un effet synthétique. Certaines exigent une fonction de lecteur supplémentaire et un réimport depuis les fichiers originaux ; d’autres exigent une meilleure prise ou une autre banque, proposée sans remplacement automatique.

Aucune écoute comparative humaine et aucun essai physique Galaxy Tab S8 Ultra, haut-parleurs, casque filaire, Bluetooth ou MIDI matériel n’ont été réalisés. Sur la tablette 8 Go : vérifier première note froide/chaude, changements d’articulation, gestes pendant les tenues, répétitions et accords, sustain, dernière note, arrêt/reprise et plusieurs pistes. Vérifier particulièrement la charge pendant les queues après arrêt et le comportement de la reprise MIDI. La latence Bluetooth reste distincte de celle du lecteur.

## Reconstruction et correspondance

Les sources compactes correspondent aux assets de l’APK. Les médias intégrés se restaurent sans conversion depuis cette APK exacte :

```
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.23-natif-test-arm64.apk
UBER_SIGNER=/chemin/signer.jar python3 tools/cinematic/release-328x.py /chemin/Pupitre-Cinematic-3.29.23-natif-test-arm64.apk
```

Vérification : tools/banques/verify-32923.py avec l’APK 3.29.22 comme base, et rapport reports/expression-3.29.23/apk-verification.json. Natifs Android et cinq fichiers protégés inchangés ; signature v2/v3, alignement et certificat vérifiés. Les rapports plus anciens restent historiques et peuvent décrire des fonctions désormais retirées.
