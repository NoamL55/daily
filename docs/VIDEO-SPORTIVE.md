# Vidéo sportive dans DAILY

Règle absolue : DAILY ne montre que de la vidéo **officielle et légale**. Aucun flux non autorisé, aucun site de streaming non officiel, aucun contournement de DRM, de géoblocage ou d'abonnement. Quand aucun flux intégrable n'existe (cas normal pour un match en direct), DAILY affiche les options officielles de visionnage.

Informations vérifiées le **21/12/2026**. Les droits TV changent : relire et mettre à jour `src/lib/video/broadcasters.ts` à chaque début de saison.

## Ce qui est intégré, ce qui ne l'est pas

| Contenu | Intégrable ? | Pourquoi |
| --- | --- | --- |
| Match en direct (Ligue 1, Ligue des champions, Coupe de France) | **Non** | Droits exclusifs vendus aux diffuseurs, lecture derrière abonnement et DRM. Aucun diffuseur ne propose d'API publique de lecteur. DAILY renvoie vers l'offre officielle. |
| Résumés, conférences de presse, temps forts publiés sur YouTube par le club, la ligue, l'UEFA ou un diffuseur | **Oui** | Le lecteur YouTube officiel est fait pour être intégré ; c'est l'ayant droit qui publie. |
| Flux HLS/DASH dont le propriétaire de DAILY détient les droits | **Oui** | Déclaré explicitement (voir plus bas). Vide par défaut. |
| Flux protégé par DRM | **Non** | DAILY n'active aucun système de clés ; la lecture s'arrête avec un message renvoyant au diffuseur. |

## Diffuseurs officiels étudiés

### France, saison 2026-27

| Compétition | Diffuseur | Accès | Tarif connu |
| --- | --- | --- | --- |
| Ligue 1 | Ligue 1+ — https://plus.ligue1.com | Abonnement ; aussi via Orange, Bouygues, SFR, Free, Prime Video, DAZN, Molotov, L'Équipe, OneFootball, Carrefour | dès 11,99 €/mois (moins de 26 ans) |
| Trophée des champions | Ligue 1+ | Abonnement | idem |
| Ligue des champions | Canal+ — https://www.canalplus.com | Abonnement | selon l'offre Canal+ |
| Coupe de France | beIN SPORTS — https://www.beinsports.com/fr-fr | Abonnement | selon l'offre beIN ; diffuseur gratuit **non confirmé** |
| Ligue 1 à partir du 01/08/2027 | beIN SPORTS (2027-2032) | Abonnement | inconnu |

La bascule Ligue 1+ → beIN SPORTS au 1er août 2027 est déjà inscrite dans la table : elle se fait toute seule selon la date du match.

### Autres pays

| Pays | Ligue des champions | Ligue 1 |
| --- | --- | --- |
| Royaume-Uni | TNT Sports, Amazon Prime Video | Ligue 1+ |
| Espagne | Movistar Plus+ (Telefónica) | DAZN |
| États-Unis | Paramount+, TUDN, DAZN | beIN SPORTS |

Le pays affiché se règle avec la variable `DAILY_COUNTRY` (`FR`, `GB`, `ES`, `US` ; `FR` par défaut).

## Chaînes YouTube officielles utilisées

| Chaîne | Identifiant |
| --- | --- |
| PSG | `UCt9a_qP9CqHCNwilf-iULag` |
| Ligue 1 McDonald's | `UCQsH5XtIc9hONE1BQjucM0g` |
| UEFA | `UCyGa1YEx9ST66rYrJTGIKOw` |
| beIN SPORTS France | `UCfj4kQ6_mYO5r4hzX5KloVw` |
| CANAL+ Sport | `UC8ggH3zU61XO0nMskSQwZdA` |

Lecture par le flux RSS public `https://www.youtube.com/feeds/videos.xml?channel_id=ID` : sans clé, 15 dernières vidéos par chaîne, Shorts mélangés (DAILY les écarte quand le titre contient « #shorts » ou que le lien pointe vers `/shorts/`). Seules les métadonnées (identifiant, titre, date) sont gardées 30 minutes en mémoire ; aucune vidéo n'est téléchargée ni copiée.

### Résumé du match ou vidéo liée ?

`matchHighlights(match)` ne garde que les vidéos publiées à ± 3 jours du coup d'envoi qui citent les équipes, avec un score de pertinence. Une vidéo n'est présentée comme **« Résumé du match »** que si elle cite les deux équipes, se présente comme un résumé (« résumé », « highlights », « temps forts »…), est parue après le coup d'envoi et que le match est terminé. Sinon elle est étiquetée **« Vidéo officielle liée »**. Une vidéo qui ne cite qu'une équipe sans autre indice n'est pas affichée.

## Règles d'intégration YouTube respectées

- Domaine `https://www.youtube-nocookie.com/embed/ID` (confidentialité renforcée).
- `referrerPolicy="strict-origin-when-cross-origin"` sur l'iframe : **jamais** `no-referrer`, qui provoque l'erreur 153.
- `playsinline=1` (lecture dans la page sur iPhone), `allowFullScreen`, `allow="encrypted-media; picture-in-picture; fullscreen; autoplay"`.
- Ratio 16:9, taille minimale 200×200 (480×270 conseillé).
- Chargement différé : vignette + bouton d'abord ; l'iframe n'existe qu'après le clic de l'utilisateur.
- Rien n'est superposé au lecteur une fois chargé ; le lecteur n'est pas modifié.
- Pause automatique quand le lecteur sort de l'écran ou que l'onglet est masqué (pas de lecture invisible).
- Pas de téléchargement, pas de cache vidéo.

## Limitations connues

- **Géoblocage** : certaines vidéos YouTube de diffuseurs ne sont visibles que dans leur pays. DAILY ne le contourne pas : le lecteur YouTube affiche alors son propre message.
- **Abonnements** : les directs restent chez les diffuseurs payants. DAILY affiche le nom, le lien officiel, la mention « Abonnement requis », la source et la date de vérification.
- **iPhone (iOS)** : HLS lu nativement par `<video>` ; Media Source Extensions (donc hls.js) seulement à partir d'iOS 17.1 ; pas d'API `requestFullscreen` sur les éléments — DAILY utilise `video.webkitEnterFullscreen()` ; Picture-in-Picture seulement après un geste de l'utilisateur.
- **DASH** : lu seulement si le navigateur le gère nativement (rare). DAILY n'embarque pas de lecteur DASH : un message invite à passer par le diffuseur officiel.
- **Flux RSS** : 15 vidéos par chaîne seulement ; un résumé plus ancien sort de la fenêtre.

## Déclarer un flux autorisé

À n'utiliser **que** pour un flux dont le propriétaire de DAILY détient les droits de diffusion (production propre, ou autorisation écrite de l'ayant droit). Un flux trouvé sur Internet n'est pas un flux autorisé.

Variable d'environnement `DAILY_AUTHORIZED_STREAMS` (JSON) :

```json
[
  {
    "id": "club-amateur-live",
    "label": "Direct du club (production propre)",
    "url": "https://video.exemple.fr/live/index.m3u8",
    "rights": "Production propre, droits détenus par le propriétaire",
    "matchId": "identifiant du match (facultatif)"
  }
]
```

Contrôles appliqués : URL en `https`, fichier `.m3u8` (HLS) ou `.mpd` (DASH), champ `rights` renseigné ; toute entrée invalide est ignorée. Sans `matchId`, le flux est proposé pour tous les matchs.

Réglages de sécurité (CSP, `next.config.ts`) à prévoir pour lire un tel flux : ajouter l'hôte du flux à `connect-src` (hls.js télécharge les segments en `fetch`/XHR) et `blob:` à `media-src` (hls.js alimente la vidéo par une URL `blob:`). Le HLS natif de Safari/iPhone passe déjà avec `media-src https:`.

## Décalage de diffusion

Sous le bloc vidéo d'un match, un curseur de 0 à 120 s (enregistré dans `localStorage`, clé `daily.broadcastDelay`) indique le retard de la diffusion regardée. Le Match Center peut retarder l'affichage des événements de cette valeur (`useBroadcastDelay()` et `isRevealed()` dans `src/components/sections/video/delay.ts`) pour ne pas gâcher un but.

## Fichiers

- `src/lib/video/broadcasters.ts` — table des diffuseurs, `broadcastersFor(match, country, date)`.
- `src/lib/video/youtube.ts` — flux RSS officiels, `officialVideos()`, `matchHighlights()`.
- `src/lib/video/providers.ts` — interface `VideoProvider` et sources : YouTube officiel, diffuseur externe, flux autorisé.
- `src/components/sections/video/` — `YouTubeEmbed`, `StreamPlayer`, `MatchVideo`, `BroadcastDelay`, `delay.ts`.
- `src/app/(app)/videos/page.tsx` — rubrique « Vidéos officielles » et multivue.

## Sources (vérifiées le 21/12/2026)

- Ligue 1+ : https://plus.ligue1.com
- Canal+ : https://www.canalplus.com
- beIN SPORTS France : https://www.beinsports.com/fr-fr
- Flux RSS YouTube : https://www.youtube.com/feeds/videos.xml?channel_id=UCt9a_qP9CqHCNwilf-iULag (réponse testée le 21/12/2026)
- Règles d'intégration YouTube : https://developers.google.com/youtube/terms/required-minimum-functionality et https://developers.google.com/youtube/player_parameters
