# Pupitre 3.29.21 — timbre disponible et pad stable

Base réelle **3.29.20**, APK Cinematic **code 161**, même paquet et certificat. Installation prévue par-dessus, sans désinstaller. Aucun essai matériel Android effectué ici.

Cette version réunit les trois demandes : mieux reconnaître les commandes de timbre, choisir ce qui s’en rapproche lorsque la banque n’en propose pas, et corriger le pad qui remonte après un geste.

## Utilisation

Ouvrir **Clavier → Jeu live → Curseurs**.

- **Timbre auteur** : commande compatible déjà présente dans le preset. Le repérage utilise désormais ses vraies liaisons : filtre de groupe ou d’instrument, enveloppe de filtre, résonance, mélange différencié de sources. Il ne dépend plus seulement des deux catégories `filter` et `filter_pos`.
- **Commande de couleur** : lorsqu’il existe plusieurs possibilités, ce menu permet de choisir celle que l’on veut manipuler. Le choix est mémorisé par piste et lié à l’instrument. Choisir une commande ne déplace pas sa valeur et ne change pas le son.
- **Couleur adaptée** : si aucune commande auteur équivalente n’est disponible, un réglage Pupitre doux/clair est proposé. **C’est une adaptation manuelle, pas une reproduction d’un réglage de l’auteur.** Il commence au centre neutre.
- **Centre neutre** : remet la couleur adaptée à 50 % et rétablit le chemin sans ses filtres. Les positions antérieures sans valeur de couleur adaptée reviennent elles aussi à ce centre lorsqu’on les rappelle.

Sur les instruments qui n’ont pas de mélange/axe auteur, le pad utilise maintenant cette couleur comme axe horizontal et l’expression comme axe vertical. Les axes existants d’Auras restent prioritaires. Aucun instrument ou fichier sonore n’est remplacé dans les projets.

## Ce qui a été vérifié dans les données

Les **157 instruments intégrés** du catalogue ne déclarent aucune commande de timbre auteur dans leurs métadonnées actuelles. Cela ne prouve pas que leurs prises d’origine n’ont jamais été traitées ; cela signifie que Pupitre ne dispose pas ici d’une commande source à reproduire. Leur nouveau curseur est donc explicitement nommé **Couleur adaptée**.

Vingt-cinq définitions originales ont été examinées : les 21 presets Auras Lair fournis précédemment, ainsi que les définitions Epharus, Strands, Spellsinger et Tenor Saxophone disponibles dans les sources. Cette vérification porte sur les presets et routages, pas sur une nouvelle écoute comparative de leurs WAV dans Decent.

Le nouveau repérage ne considère pas un simple volume global comme une variation de timbre. Un mélange de sources n’est retenu que si la commande agit différemment sur plusieurs zones. Un gain SFZ uniforme, une condition CC au départ de note ou une commande de salle ne devient pas artificiellement un filtre auteur.

## Adaptation douce/claire

Deux égaliseurs en plateau sont partagés par la piste : grave à **350 Hz**, aigu à **3 500 Hz**. Aux extrémités : jusqu’à **±3 dB**, dans des directions opposées ; au centre : **0 dB et bypass**. Le mouvement est lissé à 20 ms. Après retour au centre, le bypass effectif intervient après environ 200 ms, une fois la rampe terminée.

Ce réglage n’ajoute ni réverbération, ni chorus, ni vibrato, ni saturation, ni glissement de hauteur, ni normalisation compensatoire. Il peut modifier les crêtes lorsqu’il est utilisé : c’est une égalisation manuelle, pas une garantie de niveau identique ni une émulation du lecteur d’origine. Les traitements et commandes auteur et les effets choisis par l’utilisateur restent présents.

Les deux filtres ne sont créés que lors de l’utilisation d’une couleur non neutre ; ils sont réutilisés pendant les gestes. Aucun filtre de cette adaptation ne calcule le son au centre après le retour au bypass. Aucun décodage ou copie PCM n’est ajouté. Le réglage statique est sauvegardé et repris dans les rendus audio. **Ses gestes restent “direct seulement”**, comme les mouvements de timbre/effets de la 3.29.20 ; leur automation complète n’est pas ajoutée.

## Correction du pad qui remonte

L’ancien rafraîchissement retirait temporairement tout le clavier de la page pour sauvegarder les réglages, puis remettait le même élément. Le navigateur réinitialisait alors le défilement interne. Le clavier et le pad restent maintenant connectés ; seuls les éléments voisins nécessaires sont redessinés. La valeur du pad, le défilement et la capture du geste ne sont plus réinitialisés par cette sauvegarde.

| Reproduction sur ordinateur | Avant : routine 3.29.20 | Après : 3.29.21 |
|---|---:|---:|
| Défilement interne avant relâchement | 68 px | 68 px |
| Défilement après sauvegarde | 0 px | 68 px |
| Position verticale du pad avant/après | 617,5 → 685,5 px | 617,5 → 617,5 px |
| Répétitions testées | 4 | 4 |

Le test avant isole la routine de rafraîchissement 3.29.20 avec la même interface de contrôle pour établir la cause. Le résultat après est obtenu dans l’application complète modifiée. Les coordonnées sont celles de ce scénario navigateur à 1280×800, pas celles de la tablette.

## Tests et mesures

- **180 tests unitaires disponibles réussis**, dont six nouveaux sur le repérage des commandes et les limites de l’adaptation.
- **8 scénarios dans l’application complète** : timbre sélectionnable, choix conservé, commandes réellement actives, tenue sans redémarrage, pad, MIDI injecté, positions, prise et export, dimensions et réouverture.
- **9 contrôles de régression du lecteur** réussis.
- Filtre de preset de type `fx`, auparavant non détecté : commande retrouvée ; fréquence **3 100 → 1360.08 Hz** pour une cible de 1 360 Hz, même source audio en lecture. Fixture synthétique identifiée.
- Huit rendus avec les véritables échantillons intégrés : trois comparaisons avant/après au centre (violons, violoncelles, piano ; six rendus), puis couleur active/retour neutre (deux rendus).

| Instrument | Écart maximal entre ancienne version et nouvelle au centre | Temps de calcul avant / après, ms |
|---|---:|---:|
| vln1 | 0 | 279.4 / 248.1 |
| vc | 0 | 190.4 / 147.7 |
| piano | 0 | 225.8 / 155.9 |

Le chemin audio 3.29.20 était identique à celui de la 3.29.19 ; ce fichier de référence est conservé pour ces comparaisons. Les temps hors ligne avec caches différents ne constituent pas une preuve d’accélération ou de non-régression temps réel.

Couleur à 80 % : deux filtres, gains mesurés **-1.79992 / 1.79992 dB**, source tenue inchangée. **0 nouveau filtre** créé pendant les quatre changements suivants. Retour au centre : zéro filtre dans le chemin. Différence entre rendu coloré et neutre : **0.02068042**, confirmant que la commande agit réellement. Le test de l’interface vérifie aussi la sauvegarde de cette valeur et le bouton Centre neutre.

La suite complète héritée ne peut pas être relancée intégralement : les WAV Mark des deux fichiers de tests `quality-356.mjs` et `catchup-358-unit.mjs` manquent dans les sources compactes récupérées. Ces deux fichiers sont exclus de la suite disponible ; les médias n’ont pas été inventés. Les limites de validation 3.29.20 restent applicables.

## Préservation et limites restantes

Les 2 860 fichiers audio intégrés, leur manifeste, les bibliothèques natives, le DEX et les fichiers artistiques protégés sont inchangés. La protection finale, les articulations, les couches, les enregistrements de release et les effets d’origine ne sont pas remplacés. La seule coloration nouvelle est la commande manuelle adaptée explicitement demandée ; elle est neutre tant qu’on ne l’utilise pas.

Les réglages live existants sont conservés. La révision des rendus préparés passe à **32921** pour éviter qu’une ancienne écoute préparée masque les changements. Les pistes déjà gelées restent des enregistrements : les dégeler et recalculer pour changer leur son ; leurs sources sont conservées.

Restent à vérifier réellement : installation, toucher du pad et défilement sur Tab S8 Ultra **8 Go**, MIDI/pédale physiques, plusieurs banques en jeu prolongé, mémoire/chauffe/sous-alimentations et sorties haut-parleurs, filaire et Bluetooth. Aucun de ces essais matériels ni écoute comparative dans le lecteur d’origine n’est déclaré effectué ici.

Les sources correspondent à l’APK. Les médias intégrés sont restaurables sans conversion depuis cette APK exacte par `tools/performance/restore-audio.py`, reçu dans `reports/release-verification.json`. Les résultats et différences de code sont dans `reports/timbre-3.29.21/`.
