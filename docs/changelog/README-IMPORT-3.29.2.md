# Pupitre Cinematic 3.29.2 — import de Bowed Effigy

Livraison du 11 novembre 2026. Base : 3.29.1. Appareil cible : Galaxy Tab S8 Ultra, **8 Go de RAM**.

## Ce qui est corrigé

Le diagnostic reçu indique une DSLibrary de **3 022 258 227 octets**, neuf presets et 1 162 entrées. Il contient les neuf vrais XML, sans aucun son. Le refus « Mid Mic → amp/BUS_VOLUME » venait du routage des micros que Pupitre ne lisait pas. Le preset Lunacy rencontrait aussi une commande de modulateur non prise en charge.

Les XML montrent des bus, filtres, modulations et un legato commandé par des tags. Ils ne contiennent aucune section de scripts externes. L’explication précédente autour d’un éventuel JavaScript externe ne décrivait donc pas la cause précise de ce refus.

La nouvelle version sait vérifier les neuf presets et traduire les paramètres nécessaires à leur version compatible :

- Micros séparés : gain de chaque bus, égalisations à 180/250 Hz, passe-bas et passe-haut. Les effets des micros sont placés après les enveloppes des voix et avant la réverbération de l’instrument.
- Body conserve ses deux tables de filtres, sur les micros réellement présents. Les liaisons résiduelles vers des micros ou filtres absents sont signalées et ne sont pas appliquées à un autre micro.
- Vélocité → ouverture du filtre de couche, et Pressure → suivi de vélocité de l’amplitude. Les réglages de Pressure et Vibrate sont pris à l’attaque de la note.
- Vibrato sinusoïdal par voix, avec délai, profondeur et fréquence issus du preset. La même note conserve un départ cohérent entre ses micros.
- CC1 conserve le mélange des tenues et rebows. Une couche à zéro reste disponible pendant la note tenue, pour pouvoir entrer avec la molette sans rejouer la note. Les courbes de modulation du morceau restent utilisables à l’export.
- Air et la réponse impulsionnelle sauvegardée du preset sont repris par le lecteur d’effets existant. Le menu de changement d’IR de l’interface Decent n’est pas reproduit.
- L’empreinte des nouvelles banques à micros inclut leur routage et leurs commandes : un équilibre de micros différent ne devient plus un faux doublon.

Le choix des presets affiche **Adaptations et limites avant la copie audio**. L’import conserve l’annulation, les erreurs visibles, le diagnostic sans audio et la publication seulement après vérification de toute la sélection.

## Limites explicites

Les presets 01, 03 et 04 utilisent les groupes **nonleg** prévus dans leurs propres XML. Leur nom importé porte « **polyphonique** ». Les groupes du mode legato par étouffement de tags sont exclus de cette variante ; ce mode n’est pas reproduit, et aucun intervalle de legato enregistré n’est inventé.

**Drift / Wow / Flutter restent indisponibles.** Leur commande Drift est à zéro dans les neuf états sauvegardés fournis : les pitch-shifters correspondants n’y contribuent pas au signal. Ces commandes ne sont pas exposées comme si elles fonctionnaient. Une variante où un pitch-shifter est audible est refusée explicitement. Cette livraison ne prétend pas reproduire tout le moteur Decent Sampler.

Les fichiers audio des zones retenues sont copiés sans réencodage. Cartographies de notes, vélocités, séquences, départs et boucles des zones polyphoniques sont conservés ; les vérifications génériques de bornes restent appliquées lors de la lecture des vrais fichiers.

| Preset source | Zones retenues | Bus micros | Mode importé |
| --- | ---: | ---: | --- |
| 01 Bowed Effigy | 468 | 3 | Variante polyphonique explicite |
| 02 Ensemble | 468 | 3 | Polyphonie du preset source |
| 03 Ensemble Transposed | 936 | 3 | Variante polyphonique explicite |
| 04 Quartet | 936 | 3 | Variante polyphonique explicite |
| 05 Swarm | 33 | 1 | Preset source |
| 06 Lunacy PAD | 12 | 1 | Preset source |
| 06 Phase Plant PAD | 11 | 1 | Preset source |
| 07 Pigments PAD | 10 | 1 | Preset source |
| 08 Digitalis PAD | 12 | 1 | Preset source |

## Importer sur la tablette

1. Installer **Pupitre-Cinematic-3.29.2-natif-test-arm64.apk par-dessus la version existante**, sans désinstaller.
2. Ouvrir Réglages → gestion des banques → **Importer une banque**.
3. Choisir le **fichier Bowed Effigy.dslibrary complet**, avec ses sons. Le diagnostic JSON et un DSPRESET seul ne remplacent pas la banque.
4. Vérifier les presets cochés et lire leurs adaptations, puis importer la sélection. Commencer par un seul preset permet de confirmer le fonctionnement sur la tablette avant d’importer toute la sélection.
5. Vérifier une note douce, moyenne et forte, les réglages Mid/Side/Omni, Body, puis CC1 pendant une note tenue. Tester aussi l’export d’un court morceau.
6. En cas d’échec, utiliser **Exporter le diagnostic sans audio** dans la fenêtre d’erreur.

Si le téléchargement extérieur est un ZIP contenant la DSLibrary, le décompresser et sélectionner le `.dslibrary` qu’il contient. Pupitre indique maintenant ce cas précisément. Le scanner ne confond plus une grosse archive sans projet Pupitre avec un projet dépassant sa limite de taille.

La bibliothèque est parcourue par son répertoire ZIP/ZIP64 puis copiée un fichier audio à la fois. Les fichiers communs sont dédupliqués. Elle n’est pas décodée intégralement en mémoire. La place disponible et la durée de copie sur la tablette restent à mesurer.

## Vérifications réalisées sur ordinateur

**Aucun test sur la tablette physique. Aucun fichier audio original de Bowed Effigy disponible ici.** Les XML sont les vrais presets fournis ; les tests de copie, de lecture et d’effets emploient des WAV synthétiques clairement identifiés.

- **11 scénarios dédiés réussis** : neuf vrais XML avec contrôle des cartographies ; sélection et limites sans lecture audio ; installation et rechargement d’une fixture ; doublon et équilibre de micros différent ; coupure indépendante des micros ; CC1 pendant une note tenue ; tables Body ; vibrato retardé ; refus des transformations non prises en charge ; ZIP extérieur et grosse archive sans projet ; aller-retour d’un projet portable Pupitre.
- Moteur C++ compilé sur l’ordinateur comparé à Chromium, à 48 kHz, pour le nouveau graphe de micros/égalisation/convolution et vibrato : erreur RMS relative **−84,5 dB**, écart maximal **0,00000576**, test réussi. C’est une comparaison entre les deux moteurs Pupitre sur ordinateur, pas une comparaison avec Decent Sampler.
- **134 tests Node réussis** ; six scénarios de préparation des tampons natifs réussis, avec contrôle du PCM.
- Régressions réussies : 18 scénarios Decent ; six grosses banques ; huit presets tolérants ; neuf interface d’import ; dix contrôles du gestionnaire ; sept réglages de banques ; cinq qualité/classement et cache de boucles. L’intégration de l’importeur dans la vraie interface est vérifiée.
- Le banc de grosse banque vérifie notamment une copie séquentielle de 408 Mio avec une seule lecture active. Le nouveau test parcourt une archive virtuelle de 3,02 Go sans allouer 3 Go de données. Ces chiffres décrivent les fixtures, pas un import complet de la banque originale.

Rapports, journaux et empreintes des neuf XML : `reports/import-3.29.2/`. Sources des tests : `tests/bowed-3292-browser.cjs` et `tests/bowed-native-3292.cjs`.

## APK, préservation et sources

Version **3.29.2-natif-test**, code **142**, paquet `fr.pupitre.atelier.cinematic`. Même certificat de signature que la 3.29.1.

Les **2 860 fichiers audio intégrés**, le manifeste des échantillons, les cinq fichiers artistiques contrôlés, le DEX, les ressources Android et les trois bibliothèques natives ARM64 sont identiques aux références vérifiées. Les corrections de cache de boucles et de classement de la 3.29.0 sont conservées.

SHA-256 de l’APK : `db3df17b61b1cb64df790a2266f935442c9d95b64455964b3c00236f79ab6e1d`.

L’archive de sources est compacte. Restaurer ses médias exacts depuis l’APK livrée :

```bash
python3 tools/performance/restore-audio.py /chemin/Pupitre-Cinematic-3.29.2-natif-test-arm64.apk
```

La commande contrôle l’empreinte de `reports/release-verification.json`. Reconstruction Cinematic : `tools/cinematic/release-328x.py` avec le moteur précompilé et la clé de test existante. Les modifications sont dans les assets JavaScript ; aucune modification du moteur C++ ou du Java Android.

Références techniques consultées : [bus Decent Sampler](https://decentsampler-developers-guide.readthedocs.io/en/latest/the-buses-element.html), [bindings](https://decentsampler-developers-guide.readthedocs.io/en/latest/appendix-b-the-binding-element.html), [modulateurs](https://decentsampler-developers-guide.readthedocs.io/en/latest/the-modulators-element.html). Origine de la banque : [Bowed Effigy – Primal Strings, Justin Trieger](https://www.pianobook.co.uk/packs/bowed-effigy-primal-strings/).
