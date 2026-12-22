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
