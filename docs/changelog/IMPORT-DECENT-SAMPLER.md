# Pupitre 3.14.0 — Importeur Decent Sampler et scan corrigé

Installer `Pupitre-Cinematic-3.14.0-test.apk` par-dessus la version Cinematic précédente. Même identifiant `fr.pupitre.atelier.cinematic`, même certificat de test, versionCode 54. Ne pas désinstaller pour résoudre un conflit sans avoir exporté les projets. Cette livraison est compilée et vérifiée sur ordinateur, sans validation d’installation sur tablette physique.

## Importer une banque

Dans **Banques de sons → Importer une banque**, sélectionner un `.dslibrary` ou un ZIP contenant les fichiers `.dspreset` et leurs échantillons. Les presets compatibles sont ajoutés comme instruments et utilisables au clavier, dans les pistes MIDI/piano-roll, le gel et l’export WAV.

Pour un `.dspreset` accompagné d’un dossier Samples, utiliser **Importer un dossier SFZ ou Decent Sampler**, ou le scan du stockage après autorisation Android. Choisir un DSPRESET seul dans le sélecteur de fichiers ne donne pas accès à ses échantillons voisins : il faut son dossier complet ou une archive.

Les `.dslibrary` ordinaires sont des ZIP, traités sans extraction dans le stockage partagé. Plusieurs presets sont acceptés dans une archive, avec partage des fichiers audio. Le `.dsbundle` est un dossier : sélectionner son dossier. Les fichiers protégés `.dsproduct`, les instruments Kontakt `.nki/.nkm` et leurs scripts ne sont pas pris en charge. Le nom d’un format ne suffit pas à établir une compatibilité.

## Ce que l’importeur reproduit

Cartographie de notes, plages de vélocité, couches superposées, gains des niveaux groups/group/sample, panoramique, accordage et suivi de hauteur, temps/niveaux ADSR, délai de l’échantillon, boucles avant et sortie de boucle au relâchement, one-shot non bouclé, round-robin séquentiel complet. Les fichiers WAV et FLAC 16/24 restent inchangés. AIFF PCM 16/24/32 et AIFC PCM/Float32 compatibles sont réemballés en WAV avec leurs valeurs PCM et leur fréquence natives, sans normalisation ou compression avec perte. L’espace disque natif est conservé autant que possible ; un import ne sous-échantillonne pas les sons.

Le moteur Pupitre rend les enveloppes avec son propre modèle de courbes : leurs temps et niveaux sont cartographiés, mais une équivalence exacte avec le moteur Decent Sampler n’est pas affirmée. L’interface Decent n’est pas recréée. Ces limites figurent dans les notices de la banque.

Les presets nécessitant des effets, bindings de commandes, modulateurs, crossfades de boucle, round-robin aléatoires, triggers de relâchement/legato, glide, séquences ou autres paramètres audio non pris en charge sont refusés avec un motif. Le lecteur ne les ignore pas pour afficher un instrument prétendument complet. Les XML avec DTD/entités et les chemins externes sont refusés.

Limites : banque/ZIP 400 Mio, médias d’un import 390 Mio, 128 presets par archive, 10 000 zones par preset, échantillons mono/stéréo de dix minutes au plus. La lecture passe par les AudioBuffer Float32 du moteur ; un fichier PCM entier 32 bits reste stocké sans troncature, mais sa lecture n’a pas une précision entière de 32 bits.

## Comprendre le scan

Sur la capture reçue, « inchangé » signifie que le contenu avait déjà été ajouté et n’avait pas été relu. Cela n’indique pas un échec d’installation. Les JSON CineImmersion ne sont pas des compositions Pupitre et sont ignorés. Ils étaient affichés dans la même liste que les autres détails, ce qui rendait le bilan ambigu ; ils n’étaient pas nécessairement les huit erreurs indiquées.

Les erreurs réelles sont désormais affichées en premier, séparées des fichiers ignorés. **Exporter le rapport du scan** enregistre leurs noms et motifs. Les détails conservés sont limités aux 100 premières entrées par liste. Le contenu des huit erreurs de la tablette n’est pas connu tant que son rapport complet n’a pas été examiné.

**Revérifier aussi les fichiers inchangés** contrôle les archives, le manifeste, la présence et les empreintes des fichiers, même lorsque la banque est déjà installée. Une autre version sous le même identifiant est signalée séparément et ne remplace pas automatiquement la banque existante. L’import manuel permet de choisir un remplacement. Le scan normal garde le chemin rapide pour les sources inchangées ; son index dépend de la révision du lecteur et des empreintes des banques présentes. Une banque supprimée est recherchée à nouveau. Les fichiers SFZ/DSPRESET externes sont relus avec leurs échantillons, car leurs dépendances peuvent changer indépendamment du preset.

Les projets Pupitre découverts restent ajoutés à Mes versions, sans remplacer le morceau ouvert. Les projets natifs d’autres DAW ne sont pas convertis. Les sons historiques, les chœurs et la petite banque de legato de cordes 3.13 restent compatibles et ne nécessitent pas de nouveau téléchargement.

## Vérifications et fichiers livrés

71 cas automatisés réussis : 58 cas navigateur, 11 unitaires et deux parcours Java. Cela inclut son réellement rendu, polyphonie, réponse à la vélocité, conversion AIFF24 exacte avec marqueurs de boucle, Float32 avec marge supérieure à 0 dBFS, FLAC16/24 à échelle PCM exacte, round-robin, délai, sauvegarde/réouverture, imports multiples, dédoublonnage, archives incomplètes, refus des paramètres non reproduits, scan Android simulé et parcours natif Java sur disque Linux. Les tests de cordes et chœurs conservent aussi les charges 8/16/32/64 pistes.

Aucun test Android physique n’est revendiqué : pas de mesure du DAC, de latence acoustique, de CPU Android ni de décrochages matériels. La capture ne permettait pas d’identifier les huit erreurs réelles cachées plus bas dans l’ancien bilan.

Le ZIP de contrôles contient une DSLibrary **synthétique de test** (sinusoïde, pas un piano échantillonné) et des WAV calculés, plus les mesures. Ce n’est pas une nouvelle banque musicale proposée comme un instrument acoustique.

## Droits des banques

Importer une banque ne change pas sa licence. Les notices fournies dans les archives sont conservées. Les banques personnelles ne sont pas redistribuées par cette livraison ; leurs droits restent ceux des auteurs. Aucune protection Kontakt ou DSProduct n’est contournée. Le format Decent ne garantit pas à lui seul qu’une banque puisse être embarquée dans une application.
