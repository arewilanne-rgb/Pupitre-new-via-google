# Pupitre 3.29.15 — fins de notes Bowed Effigy

Base : sources et APK 3.29.14. Version Android 155, même paquet et certificat. Interprétation de la demande : Bowed Effigy, dans la continuité des échanges. Aucun accès aux réglages effectifs de la tablette ni aux WAV/IR originaux installés chez l'utilisateur.

## Ce qui est établi

Deux situations différentes ont été vérifiées.

1. **Réglages de certains presets créatifs très secs.** Archet proche utilise Air=0,04, Bois chaleureux=0,10, Fil fragile=0,12. Le XML auteur Ensemble sauvegarde environ 0,40 ; Swarm environ 0,71. Ces valeurs basses sont des choix des presets Pupitre, pas les réglages auteur. Dans le test Swarm avec une IR synthétique de 3 s, la réverbération reste présente après l'arrêt des sources en 3.29.14, mais l'énergie de traîne passe d'environ 5,44e−5 à 1,73e−7 lorsque Air descend de 0,71 à 0,04. C'est une mesure de ce signal de test, pas une mesure d'écoute de la banque originale.
2. **Vraie troncature à la fin naturelle d'un morceau.** Le transport appelait le même arrêt que le bouton Stop, 0,6 s après la fin de la partition. Cet arrêt remplaçait tout release encore en cours par un fondu de 120 ms. Avec le release auteur de 1 s du preset Swarm, les sources étaient donc arrêtées trop tôt. Cela explique une coupure en fin de morceau ; cela ne prouve pas l'origine de chaque fin de note sèche entendue au clavier.

Le calcul de convolution n'a pas montré de coupure générale des traînes après chaque note. Le test C++ conserve une traîne bien après l'arrêt de sa seule source, puis revient au silence à la fin de l'IR. Aucun correctif imaginaire du convolver n'est appliqué.

## Correction de fin de morceau

La fin naturelle arrête la programmation et l'indicateur de lecture, mais laisse les sources terminer leurs enveloppes et les effets leur décroissance. Les dernières valeurs d'automation restent en place pendant ces traînes. Le prochain démarrage ou un arrêt manuel réinitialise toujours les automations.

Le bouton Stop garde son arrêt rapide. Les notes se libèrent ensuite sans rester bloquées. Ce changement concerne la lecture en direct des morceaux ; le rendu hors ligne disposait déjà de son calcul de traîne et ne change pas.

## Nouveau preset optionnel : Fins liées

Disponible dans les préréglages Bowed Effigy, pour les instruments principaux comme pour Swarm/pads :

- réverbération de la banque maintenue à la valeur auteur sauvegardée, ou à 35 % si elle était plus faible ;
- petite salle supplémentaire `spaceverb / strings-emotion`, mix 12 %, prédélai 18 ms ;
- attaque, Body, vibrato, Pressure, choix d'IR, micros et CC1 reviennent aux valeurs par défaut de l'instrument ; aucune nouvelle liaison ni modification de WAV n'est inventée.

Le preset est un choix créatif Pupitre, **pas un nouveau réglage prétendument fourni par l'auteur**. Il rend les fins plus enveloppantes sans imposer un long release aux samples. La sélection du preset rétablit les autres commandes à leurs valeurs auteur ; pour conserver un mélange personnel de micros, augmenter seulement Air manuellement est possible. `Origine` retire l'effet de scène ajouté et rétablit les valeurs sauvegardées de la banque ; les effets personnels restent respectés.

Les vingt presets Bowed existants ne sont pas modifiés. Avec cette nouvelle proposition dans chaque famille, il existe 13 propositions principales et 9 pour les pads. Aucun preset ni réglage existant n'est activé ou modifié automatiquement.

## Installation et essai conseillé

Installer l'APK par-dessus la version actuelle, sans désinstaller. **Aucune réimportation nécessaire pour cette livraison.** Choisir explicitement `Fins liées` dans les préréglages Bowed Effigy pour entendre l'ajout de salle : la mise à jour seule ne change pas un preset déjà sélectionné.

Dans la version précédente, un essai immédiat est de choisir `Origine` ou de relever Air vers 0,35–0,45 sur un preset trop sec. Ne pas considérer cette plage comme un remplacement universel de la valeur auteur : certains pads utilisent déjà davantage d'Air.

Sur la tablette : jouer puis relâcher une note isolée ; enchaîner deux notes ; comparer le preset habituel, Origine et Fins liées ; écouter aussi la dernière note d'un morceau sans boucle. Si les coupures restent présentes avec Origine et un Air déjà élevé, fournir le nom exact de l'instrument/preset et un diagnostic récent permettra d'examiner la configuration réellement installée. Si « bowed string » désigne une autre banque que Bowed Effigy, cet audit ne certifie pas cette autre banque.

## Vérifications réalisées

- 164 tests Node réussis, sans changement des tests de transport binaire.
- Cinq scénarios Chromium dédiés : source Swarm et release 1 s conservés ; réverbération après fin des sources en version précédente ; troncature de fin de morceau reproduite puis supprimée, fin des voix naturelle et Stop manuel vérifiés ; nouveau preset vérifié ; sources du clavier libérées et convolver de banque conservé.
- C++ hôte / Chromium : convolution longue après arrêt de la source, écart RMS relatif −120,2 dB, crête 1,30e−8 dans ce scénario. Source arrêtée à 0,25 s, énergie C++ mesurée entre 1,5 et 2,5 s : environ 0,002155 ; entre 3,4 et 3,5 s après une IR de 3 s : environ 7,4e−21. Le moteur termine donc la traîne sans source encore jouée, puis s'éteint numériquement.
- Quatre scénarios clavier/presets réussis, incluant 22 rendus de graphes distincts et finis. Huit scénarios fidélité Bowed, sept scénarios Epharus et six scénarios Strands réussis.
- APK : signature v2/v3 et alignement vérifiés. 2 860 fichiers audio intégrés, manifeste des sons, bibliothèques natives, DEX et ressources Android identiques à la 3.29.14. Les fichiers artistiques protégés restent identiques. Le lecteur des banques, les contrôles Epharus, les boucles, les filtres Strands et le transport natif ne changent pas.

**Limites :** tests ordinateur Linux, Chromium et C++ hôte, avec WAV et IR synthétiques. Aucune écoute des WAV originaux de l'utilisateur, aucune comparaison de référence Decent, aucun essai physique Tab S8 Ultra 8 Go ou Bluetooth. Cette livraison ne garantit pas la résolution d'une coupure matérielle ou d'un autre problème de la banque installée.

## Reprise

Lire `reports/bowed-tails-3.29.15/` et les scripts `tests/bowed-tails-32915-browser.cjs` et `tests/bowed-tails-32915-native.cjs`. Les rapports des versions précédentes restent historiques. Restaurer les médias exclus du ZIP compact depuis cette APK exacte : `python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.15-natif-test-arm64.apk`. Le reçu actualisé contient son empreinte attendue.
