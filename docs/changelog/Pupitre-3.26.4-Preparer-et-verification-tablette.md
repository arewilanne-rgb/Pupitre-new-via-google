# Pupitre Cinematic 3.26.4 test

VersionCode 102. Installer par-dessus la 3.26.3 (même identifiant, même certificat de test).

## Préparer : un seul mixage du morceau entier

Avant, Préparer rendait chaque piste séparément (son direct + retours, Float32, sur toute la durée du morceau) :
14 pistes de 30 s demandaient déjà 276 Mio décodés, au-delà de la limite de 192 Mio — d'où le refus sur les vrais
morceaux. Pire : le refus arrivait après le rendu, les fichiers déjà écrits restaient dans le stockage.

Maintenant (`prepareMix`, daw/freeze.js) :

- le morceau est rendu une seule fois, exactement comme l'export WAV (salles, effets, mastering, finition) ;
- le mixage est rangé en blocs de ≈ 58 s (PCM 24 bits) sur une piste audio porteuse « Morceau préparé »
  (`track.prepared` = { version, sig, at, seconds }) ; ≈ 23 Mio décodés par minute : jusqu'à ≈ 8 min ;
- les pistes d'origine ne sont pas modifiées ; `engine.listenSong` joue la porteuse seule tant que la signature du
  morceau (pistes sauf noms et couleurs, tempo, mastering, sections, accords, console, variantes, réglages de son)
  n'a pas changé, sinon les pistes en direct (message au lancement de la lecture) ; le piano roll joue toujours en
  direct ; l'export, les pistes séparées et le mastering automatique ignorent la porteuse ;
- le refus de durée a lieu avant toute écriture.

Mesures (Chromium Linux, sons de test HD, modèle Féerie dense 43 s) : fil audio 58 % d'un cœur en direct, **3,2 %**
en lecture préparée ; porteuse identique au rendu d'export à 5,7·10⁻⁵ près (quantification 24 bits).

## Vérifier la vitesse de la tablette (Diagnostic)

Bouton « Vérifier la vitesse de la tablette » (`js/device-check.js`) : test du moteur audio (48 voix, comme la sonde
du premier lancement), calcul de référence sur le fil de l'interface, mémoire libre (pont Android), stockage de la
WebView et des sons de Pupitre. Comparaison avec la sonde enregistrée au premier lancement (`settings.speedProbe`) et
historique (`settings.deviceChecks`, 20 mesures). Conseils selon le résultat (bridage par chauffe ou économie
d'énergie, mémoire, sons inutilisés).

« Supprimer les sons inutilisés » (deux appuis) : supprime les médias que ne référencent ni le projet, ni le carnet,
ni l'historique d'annulation, ni les copies de secours (`referencedAssetIds`, state.js ; `storedAssets`,
`deleteAssets`, daw/assets.js).

Limites : la température, le mode économie d'énergie et l'espace libre de la tablette ne sont pas lisibles depuis
la WebView dans cette version (il faudrait modifier le code natif).

## Tests

`tests/prepare-mix-3264-browser.cjs` : 6/6 (porteuse unique, lecture sans voix ni salle, retour au direct après une
modification, niveau identique à l'export, fichier projet, vérification et nettoyage). Suite Node 113/114 (échec
`performance-unit.mjs` déjà présent en 3.26.1). `output-3262-browser.cjs` 5/5. `preparation-3261-browser.cjs` :
mêmes résultats qu'en 3.26.1. Bouton Préparer du vrai studio vérifié (porteuse créée, valide, message affiché).
Aucun essai sur la tablette par l'assistant.
