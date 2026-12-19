# Pupitre Cinematic 3.26.1 test

Correctif de l’erreur « song.mastering is not iterable » dans Préparer.

Le mastering d’un projet Pupitre est un objet de la forme {on, preset, target, fx}. La préparation 3.26.0 tentait de parcourir directement cet objet. La 3.26.1 consulte mastering.fx lorsque le mastering est actif. Les effets désactivés sont exclus du contrôle des sources externes. Les réglages et la chaîne de mastering du projet sont conservés.

Vérifications sur ordinateur :
- 114 tests Node réussis.
- Préparation effective de deux pistes avec un objet de mastering actif et comparaison du mixage rendu.
- Vérification que l’objet de mastering et ses paramètres sont conservés.
- Maîtrise des cas absent, null, vide et désactivé, effet désactivé, et refus d’un effet actif piloté par une autre piste.
- Annulation avec conservation du morceau.
- Préparation via le bouton réel du studio, avec un projet contenant un objet de mastering actif.
- Cinq scénarios navigateur réussis. Ils incluent le dernier contrôle du résultat du clic dans le studio.
- Signature, alignement et comparaison des contenus APK vérifiés. Sons, DSP AudioWorklets, DEX et ressources natives identiques à la 3.26.0.

Installer directement en mise à jour. Identifiant et certificat conservés. VersionCode 99.

Les conditions de Préparer restent celles de la 3.26.0, avec tempo fixe, boucle désactivée et limite de 192 Mio de médias décodés. Des fichiers internes de rendu créés avant une annulation ou un échec peuvent rester stockés sans référence dans le morceau.

Aucun essai physique de la 3.26.1 sur la tablette n’a été effectué par l’assistant. La disparition de l’erreur peut maintenant être vérifiée en relançant Préparer sur le même projet.

Les sources compactes se complètent par extraction des entrées assets/ de l’APK 3.26.1 dans app/src/main/. Le script tools/cinematic/release-3261.py utilise l’APK 3.26.0 comme base vérifiée.
