# Pupitre Cinematic 3.25.7 test

Mise à jour de la 3.25.6 pour Galaxy Tab S8 Ultra 8 Go, Android 16. Installer directement par-dessus la version précédente. Identifiant fr.pupitre.atelier.cinematic, versionCode 95, certificat de test identique.

## Mesures sur la tablette avec la 3.25.6

Sur la sortie déclarée haut-parleurs, à 48 kHz, le contexte rapporte 22 interruptions pour 0,4694 seconde cumulée sur 89,4417 secondes de durée audio. Sur la fenêtre récente de 56,74 secondes, sept événements ont été programmés en retard, aucun événement manqué, aucune voix volée et un maximum de 41 voix. Au relevé des sept retards, 40 voix étaient actives et le retard du fil principal atteignait 683,8 ms. Une tâche a duré 894 ms. Les compteurs ne donnent pas le nom de cette tâche. Le décodage a été mesuré 172 fois dans la fenêtre récente avec une médiane de 6,3 ms. Le cache source atteignait 407,5 Mio pour une cible de 384 Mio, avec 95 identifiants protégés. Android indiquait environ 1,90 Go de RAM disponible. Le précédent relevé de 41 interruptions utilisait le Bluetooth et une autre session. Ces deux rapports ne constituent pas un essai comparatif contrôlé.

## Modifications et vérifications

- Démarrage et banques. La cartographie est indexée à la première recherche. Lors du test avec 82 entrées, l’enregistrement a déclenché zéro construction d’index. La première recherche et la recherche après remplacement de la cartographie ont chacune construit l’index correspondant.
- Préchargements. Après l’attente d’un son, le préchargeur vérifie de nouveau si la demande a été annulée avant de préparer le fondu ou la réponse de salle. Le chargement partagé peut aller à son terme au bénéfice des autres demandeurs.
- Lecture. Un worker dédié lit les Blob WAV de 256 Kio à 16 Mio et applique le même décodeur PCM. Il transfère les tableaux Float32. La WebView copie ensuite les canaux dans un AudioBuffer. Le format source, la fréquence, les couches et le mixage sont conservés. Le chemin direct prend le relais si le worker est indisponible. Le gain visé porte sur la disponibilité du fil principal. La copie des canaux nécessite de la mémoire transitoire et le premier lancement du worker a un coût. Son compteur est disponible dans audio.cache.waveWorker.
- Mémoire et export. Les identifiants protégés pendant un rendu sont distincts de ceux de la partition en lecture. Le rendu libère sa protection au terme du travail, y compris en cas d’erreur. Lorsque la préparation d’une partition est annulée et que le cache dépasse sa cible, les éléments devenus évincibles peuvent être libérés. Sur le test de lecture plus export, les quatre protections de lecture sont restées présentes après export, puis toutes ont été levées à l’annulation. La cible de 384 Mio reste souple pour accueillir les sons nécessaires à une partition lourde.
- Interface. Un scan sans nouvel ajout évite de reconstruire le studio. Lorsqu’un scan ajoute du contenu pendant la lecture, la reconstruction est différée jusqu’à l’arrêt du transport. Le panneau Diagnostic affiche un court résumé mémoire et stockage et évite de trier les durées de toutes les opérations quatre fois par seconde. L’export JSON conserve les mesures et l’historique. Le rapport fourni, mis en forme, représente environ 363 000 caractères.

## Essais sur ordinateur

104 tests Node réussis. 29 scénarios Chromium réussis pour le worker et son repli, les index, l’export, le diagnostic, les violoncelles, les scans, Mark et Slinky. Un essai supplémentaire de libération des ressources de session se termine sans erreur signalée.

Les deux pistes de Mark G3 et la réponse de salle ont été comparées bit à bit sur les deux canaux à 48 kHz entre le décodeur direct et le worker. Le rendu de référence du violoncelle est identique dans le même Chromium. Les essais Mark vérifient aussi le maintien de note, le mélange et la convolution. Slinky utilise le SFZ fourni avec des sons d’essai générés aux dimensions attendues. Le scénario historique de scan réclamait une grosse caisse optionnelle absente des sources compactes. Les cinq cas de scan ont été exécutés avec la banque de violoncelles disponible.

Les deux APK ont été comparées entrée par entrée. Tous les médias, les traitements AudioWorklet, les ressources natives et le DEX sont identiques. Les changements de contenu sont détaillés dans reports/357-integrity.json. L’APK est alignée et sa signature vérifiée. L’archive de sources compacte se complète avec les fichiers assets/ de la nouvelle APK, à extraire dans app/src/main/. Le script tools/cinematic/release-357.py utilise l’APK 3.25.6 comme base native.

## Essai à réaliser sur appareil

Jouer environ 90 secondes du même projet sur les haut-parleurs, avec le même volume, les mêmes effets et le même passage que lors du diagnostic 3.25.6. Ouvrir le diagnostic immédiatement après, exporter le JSON et noter si un grésillement était audible. La durée, la sortie audio, les interruptions WebView, les retards de programmation et les utilisations du worker permettront la comparaison. Les mesures sur la tablette décrites ci-dessus concernent la 3.25.6. L’amélioration à l’écoute et le coût de la 3.25.7 sur la tablette restent à vérifier.
