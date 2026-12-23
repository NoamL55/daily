# DAILY — écoute du briefing

Page `/ecouter`. Coût : 0 €. Aucun texte n'est envoyé à un service vocal.

## Voix retenue

Mesures sur 15 secondes de parole, un seul fil de calcul. Ratio = temps de calcul divisé par durée du son.

| Voix | Ratio | Licence | Décision |
| --- | --- | --- | --- |
| Piper Siwis, moyenne | 0,12 | CC BY 4.0 | retenue |
| Piper Siwis, compressée | 0,28 | CC BY 4.0 | plus lente |
| Piper UPMC (Jessica) | 0,12 | CC BY-SA | licence plus contraignante |
| Kokoro | 1,60 | Apache 2.0 | plus lente que la lecture |

Moteur : `sherpa-onnx-node` 1.13.8 (Apache 2.0). Rester sur cette version : la 2 n'a plus la phonétisation du français. MP3 : `@breezystack/lamejs` (LGPL 3.0).

## Fonctionnement

1. `scripts/fetch-voice.mjs` télécharge le modèle pendant le build et vérifie son empreinte SHA-256. En cas d'échec, le site se construit quand même et le texte reste lisible.
2. `src/lib/voice/script.ts` compose les chapitres avec les données déjà présentes. Une rubrique vide n'a pas de chapitre. Un briefing de la veille est annoncé comme tel, sans ses mails ni son trafic.
3. `/api/v1/voice/audio` calcule un chapitre à la première demande, puis le garde 3 jours dans la base privée. Seul un texte préparé par la page peut être lu, et uniquement par le propriétaire connecté.
4. Le lecteur suit la durée réelle de chaque phrase et accepte les commandes de l'écran verrouillé.

En local : `npm run voice:fetch`.

## Briefing en images

- Chaque chapitre porte des repères `{ at, title, image?, href? }` : `at` est le numéro de la première phrase du sujet. Un ancien manifeste sans repères reste lisible.
- L'image, le titre et la phrase affichés sont déduits de la position réelle du son : ils restent justes après une pause, un saut ou un changement de vitesse.
- Affichage au choix : images, texte ou audio seul. Plein écran, retour et avance de 10 secondes, vitesse. L'affichage et la vitesse sont communs aux appareils.

## Son préparé à l'avance

Un son enregistré avec une autre voix remplace celui de DAILY pour une date donnée :

1. déposer les fichiers MP3 ou M4A et `manifest.json` dans `data/audio/AAAA-MM-JJ/` du dépôt privé ;
2. ouvrir `/ecouter` : ce son est proposé, et « voix de DAILY » reste accessible.

Le format du manifeste est contrôlé par `src/lib/voice/produced.ts`. Un manifeste mal rempli est ignoré et la voix de DAILY prend le relais.

## Voix gratuites comparées le 23 décembre 2026

| Voix | Licence | Constat | Rôle |
| --- | --- | --- | --- |
| Piper Siwis | CC BY 4.0 | assez rapide pour être calculée à la demande | voix actuelle et secours |
| Kokoro, `ff_siwis` | poids Apache 2.0, données CC BY 4.0 | seule voix française, notée B- par ses auteurs, trop lente en direct | écartée |
| Pocket TTS (Kyutai), « Estelle » | code MIT, modèles CC BY 4.0 | fonctionne sans carte graphique ; rapidité annoncée par l'éditeur, non mesurée ici | candidate pour le son préparé |

Aucune de ces voix n'a été jugée à l'oreille. Le choix d'une voix plus chaleureuse revient au propriétaire, après écoute.
