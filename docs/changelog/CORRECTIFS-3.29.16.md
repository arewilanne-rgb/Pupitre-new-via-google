# Pupitre 3.29.16 — écoute fidèle et raccords

Base : sources et APK 3.29.15, versionCode 156. Même signature de test Cinematic : installation par-dessus.

## Changements

- « Écoute fidèle des instruments », activée par défaut dans Réglages. Elle contourne la finition automatique (EQ, colle, niveleur) et le traitement du haut-parleur qui générait des harmoniques. Elle conserve le limiteur de sécurité, les banques et leurs effets, ainsi que les effets personnels de piste et de master, y compris la console globale.
- Dans les familles acoustiques sans transitions enregistrées, Lié et Portamento utilisent un raccord sans faire glisser artificiellement la hauteur des prises. Un vrai portamento acoustique nécessite un enregistrement adapté ; cette version ne prétend pas en créer un. Les transitions enregistrées conservent leur chemin de lecture.
- Les corrections de niveau et l’aplanissement interne des notes liées du lecteur ancien sont contournés en écoute fidèle.
- Lecteur Performance : point de départ du fondu sortant explicitement fixé, pour éviter de modifier une portion d’enveloppe antérieure au raccord. En écoute fidèle, entrée et sortie durent 45 ms au réglage neutre, au lieu de 25/45 ms. Sur une source constante contrôlée, la bosse de +3,19 dB du raccord 25/45 disparaît. Ce chiffre compare deux réglages du graphe corrigé, pas une mesure d’écoute de la banque originale ni une preuve que toute saturation provenait de là.
- Fins liées de Bowed conserve maintenant Air à la valeur exacte de l’auteur et n’ajoute plus de spaceverb. Les autres presets sont conservés. Pour enlever le halo déjà enregistré dans une piste, réappliquer Fins liées ou Origine : seuls les effets de scène marqués ip_ sont retirés, les effets personnels restent.
- Les signatures des rendus préparés et de l’accompagnement tiennent compte de cette modification. Les anciennes écoutes préparées sont ignorées si elles ne correspondent plus ; les pistes sources sont conservées. Les pistes gelées manuellement restent des enregistrements : les dégeler pour recalculer les voix.

## Contrôles

164 tests unitaires ; 34 contrôles navigateur regroupés dans six suites audio et un contrôle des réglages. Le test de raccord exécuté par le moteur C++ sur ordinateur reste à −148,2 dB d’écart RMS par rapport à Chromium. Six notes de transition du violon enregistré conservent exactement leur PCM brut. Le test du haut-parleur confirme la suppression de la deuxième harmonique générée sur une sinusoïde de 60 Hz. Bowed, Epharus et Strands : XML d’auteur et sons synthétiques de contrôle ; les WAV originaux importés ne sont pas disponibles ici.

2860 fichiers audio intégrés, manifeste des sons, cinq fichiers artistiques protégés, DEX, ressources Android et bibliothèques natives vérifiés identiques à la 3.29.15. Signature identique.

Essais sur ordinateur uniquement. Aucun essai physique sur Galaxy Tab S8 Ultra ni validation d’écoute de toutes les banques. Les effets choisis par l’utilisateur et la saturation éventuellement présente dans les échantillons ne sont pas supprimés automatiquement.
