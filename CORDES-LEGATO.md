# Pupitre 3.13.0 — Cordes, legato enregistré

Installer `Pupitre-Cinematic-3.13.0-test.apk`, puis importer `Pupitre-Cordes-Legato-Enregistre-FLAC.zip` depuis le gestionnaire de banques, sans décompresser le ZIP.

L’APK utilise le même identifiant `fr.pupitre.atelier.cinematic` et le même certificat de test que les versions Cinematic précédentes ; versionCode 53. L’installer par-dessus la version Cinematic existante préserve normalement ses données. Exporter les projets avant toute opération ; ne pas désinstaller l’application pour résoudre un conflit de signature sans les avoir sauvegardés. L’installation sur une tablette physique n’a pas été vérifiée ici.

Après import, choisir une variante **transitions enregistrées** sur Violons I, Violons II ou Violoncelles. Les variantes sont aussi proposées sur les banques natives `pk_cin_violins`, `pk_cin_cellos` et le solo `pk_cin_cello_solo` si elles sont installées. Les deux solos sont également accessibles dans CINEMATIC → Orchestral Strings. Il s’agit des mêmes fichiers partagés, pas d’une seconde copie.

Pour une ligne monophonique, faire se suivre ou chevaucher les notes d’une même piste. Pour les accords, choisir « Attaques séparées ». Le mode automatique ou « Legato enregistré » lit un intervalle disponible ; « Attaques séparées » désactive les transitions. L’ancien marquage « Legato » fonctionne avec la nouvelle variante. Les autres variantes et les anciens identifiants restent inchangés. Les anciennes articulations courtes des cordes historiques gardent leurs sources.

| Jeu | Tessiture MIDI jouable | Intervalles natifs réellement enregistrés |
| --- | --- | --- |
| Violon solo | 67–78, Sol4–Fa♯5 | La4→Si4 (69→71), Ré5→Mi5 (74→76) |
| Violoncelle solo aigu | 62–71, Ré4–Si4 | Fa4→Sol4 (65→67), Sol4→Fa4 (67→65), La4→La♭4 (69→68), Fa4→Mi4 (65→64) |

Transposition maximale de deux demi-tons ; un intervalle absent utilise une note ordinaire. Hors tessiture de cette variante : aucun son. La tessiture générale de l’ancien pupitre ne signifie pas que la variante la couvre intégralement. Les prises sont finies, environ 0,3 à 2 secondes par zone, sans boucle ni prolongation synthétique. Une note tenue plus longtemps peut s’éteindre avant son relâchement.

C’est une **petite étude jouable de legato solo à couverture partielle**, pas une bibliothèque professionnelle complète de transitions. Elle ne contient ni section de cordes legato, ni alto, ni contrebasse enregistrés. Elle ne remplace pas les cordes VSCO, VCSL ou Karoryfer existantes. Une seule nuance enregistrée, pas de couches de vélocité ni de round-robin ; la vélocité et l’expression agissent sur le gain. Les portamenti ornés de la phrase de violon ont été exclus des intervalles simples.

Les deux enregistrements proviennent d’instruments acoustiques, distribués dans FSD50K avec leurs licences individuelles : violinsimma, CC0 ; xserra / Xavier Serra, CC BY 3.0 dans les métadonnées de distribution, CC BY 4.0 sur sa page actuelle. L’attribution de la collection FSD50K est également conservée. Les crédits suivent les variantes dans les exports WAV, les archives de projet et les pistes gelées. Conserver les notices lors de la redistribution et créditer les sources comme indiqué dans ATTRIBUTION.txt.

La banque est optionnelle, environ 625 Kio : elle n’alourdit pas l’APK. Les chœurs 3.12 et les banques natives déjà installés restent utilisables sans réimportation. Pour revenir aux anciens sons, sélectionner leur variante habituelle ; la suppression de cette banque ne supprime pas les instruments d’origine.

Le code source complet, les mesures et les WAV de contrôle sont livrés séparément. Tests effectués sous Chromium/Linux ; aucune validation sur Samsung Galaxy Tab S8 Ultra, aucune mesure de latence physique, de CPU Android ou de profondeur effective du DAC.
