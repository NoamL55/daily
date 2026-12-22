# DAILY — Intégrations externes

Chaque intégration est décrite par : inscription, coût, quotas, variables d'environnement (côté serveur uniquement), comportement en cas de panne.

## Classements — ESPN

`src/lib/football/tables.ts` lit `site.api.espn.com/apis/v2/sports/soccer/<code>/standings`, sans clé ni coût. Source publique non documentée : une ligne incomplète ou une autre saison est refusée, et le classement partiel de TheSportsDB prend le relais. 12 appels par minute au plus, résultat gardé en cache.

## Transports — Île-de-France Mobilités PRIM

**Usage dans DAILY** : prochains passages en temps réel de la ligne 8 aux deux stations du trajet habituel (aller le matin, retour le soir, sens inverse), et heure de départ conseillée de la maison les jours de travail. Carte « Mon trajet aujourd'hui » de la page Transports, résumé réutilisable `CommuteSummary` (`src/components/sections/Commute.tsx`), réglages dans Réglages → Trajets, enregistrés en base.

**Code** : `src/lib/services/prim.ts` (appel et lecture SIRI), `src/lib/commute.ts` (fonctions pures : sens, durée, heure de départ), `src/lib/commute-load.ts` (assemblage côté serveur), route `GET /api/v1/transports/commute` (session du propriétaire uniquement, jamais le jeton de publication). Tests : `tests/unit/commute.test.ts`.

### Inscription (gratuite)

1. Créer un compte sur https://prim.iledefrance-mobilites.fr/ (gratuit, aucune carte bancaire).
2. Dans « Mon compte » → « Mes jetons d'authentification », générer une clé d'API.
3. S'abonner (gratuit) à l'API « Prochains passages (plateforme Île-de-France Mobilités) — requête unitaire ».
4. Coller la clé dans Réglages → Trajets. Elle est chiffrée en base et jamais renvoyée au navigateur. La variable `DAILY_PRIM_API_KEY`, si elle existe, passe avant.

### Appel utilisé

`GET https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=<identifiant>` avec l'en-tête `apikey: <clé>`. Réponse SIRI Lite JSON : `Siri.ServiceDelivery.StopMonitoringDelivery[].MonitoredStopVisit[].MonitoredVehicleJourney` (`LineRef`, `DestinationName`, `DirectionName`, `MonitoredCall.ExpectedDepartureTime` / `ExpectedArrivalTime` / `AimedDepartureTime`, `DepartureStatus`). Les champs texte arrivent sous forme `[{ "value": … }]` : la lecture est défensive (chaîne, `{ value }` ou tableau).

- Filtre ligne : `LineRef` contenant `C01378` (ligne 8 du métro dans le référentiel IDFM).
- Filtre sens : le terminus de la rame (`DestinationName`, à défaut `DestinationDisplay` ou `DirectionName`) doit être au-delà de la station d'arrivée dans le bon sens ; une mission partielle qui s'arrête avant est écartée.
- Passages supprimés (`cancelled`) ignorés ; un passage sans heure attendue est affiché « (théorique) ».

### Quotas connus

- Comptes et jetons créés depuis le 13 mars 2024 : quota par défaut d'environ **1 000 requêtes par jour** pour la requête unitaire « Prochains passages » (relevable gratuitement depuis la page « Ma consommation » de PRIM).
- Réponse `429` quand le quota est atteint : DAILY affiche « quota quotidien PRIM atteint » et n'invente aucun horaire.
- Ménagement du quota dans DAILY : cache serveur de 30 s par arrêt (`DAILY_PRIM_CACHE_SECONDS`, minimum 30), requêtes simultanées dédoublonnées, délai maximal 4 s, actualisation de l'interface toutes les 60 s seulement si l'onglet est visible et au plus 20 fois de suite (reprise au retour sur l'onglet), limite de 20 appels par minute sur la route API. Deux arrêts sont interrogés à chaque actualisation : une page laissée ouverte une heure consomme au plus ~120 requêtes.

### Variables d'environnement (facultatives)

Elles servent de valeurs de départ tant que rien n'est enregistré dans Réglages → Trajets.

| Variable | Rôle | Défaut |
| --- | --- | --- |
| `DAILY_PRIM_API_KEY` | Clé PRIM (jamais envoyée au navigateur, jamais affichée) | aucune : prochains passages indisponibles |
| `DAILY_TRIP_FROM` / `DAILY_TRIP_TO` | Stations du trajet du matin (noms de stations de la ligne 8) ; le retour est le sens inverse | aucun |
| `DAILY_TRIP_FROM_REF` / `DAILY_TRIP_TO_REF` | Identifiants d'arrêt PRIM des deux stations | aucun |
| `DAILY_WORK_START` | Heure d'arrivée visée (HH:MM) | début du créneau `work` de `DAILY_HABITUAL_SCHEDULE` |
| `DAILY_HOME_WALK_MINUTES` | Marche domicile → station de départ | aucun (conseil non calculé) |
| `DAILY_WORK_WALK_MINUTES` | Marche station d'arrivée → travail | aucun (conseil non calculé) |
| `DAILY_COMMUTE_MARGIN_MINUTES` | Marge de sécurité | 5 |
| `DAILY_METRO_MINUTES_PER_STOP` | Durée moyenne d'une inter-station (estimation) | 1,6 |
| `DAILY_PRIM_CACHE_SECONDS` | Durée du cache serveur | 30 |

`DAILY_DISABLE_LIVE=1` coupe aussi cet appel (comme la météo).

### Identifiants d'arrêt (`MonitoringRef`)

Les 38 zones d'arrêt sont préremplies dans `src/lib/line8.ts` (jeux ouverts « arrets-lignes » et « arrets », relevés le 22 décembre 2026). À confirmer avec une vraie clé. Pour en vérifier une à la main :

1. Ouvrir le jeu de données « Arrêts et lignes associées » (ou « Référentiel des arrêts : zones d'arrêts ») sur https://data.iledefrance-mobilites.fr/ ou depuis PRIM → Données.
2. Filtrer sur la ligne « 8 » du mode Métro (identifiant de ligne `C01378`) et sur le nom de la station.
3. Prendre l'identifiant de la **zone d'arrêt** (ZdA, colonne `ZdAId` ou `stop_id` de la forme `IDFM:monomodalStopPlace:12345`) et l'écrire `STIF:StopArea:SP:12345:` ; ou l'identifiant du **quai** (ZdE, `IDFM:12345`) et l'écrire `STIF:StopPoint:Q:12345:`.
4. La zone d'arrêt renvoie les deux sens : DAILY garde lui-même le bon sens. Un quai ne renvoie qu'un sens : il faut alors le quai du sens aller pour la station de départ et celui du sens retour pour la station d'arrivée.
5. Vérifier avec `curl -H "apikey: <clé>" "https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=STIF:StopArea:SP:12345:"` (la réponse doit contenir des `MonitoredStopVisit` avec `C01378`).

Les identifiants mal formés sont ignorés (Réglages → Trajet affiche « Arrêts PRIM : incomplets »).

### Heure de départ conseillée

Dernier métro = arrivée visée − marche station → travail − marge − (inter-stations × durée moyenne). Départ de la maison = dernier métro − marche domicile → station. Avec des passages réels, DAILY propose le dernier métro annoncé encore attrapable avant cette limite. Conseil affiché uniquement les jours de travail (type de jour du planning : férié, congé, école, repos exclus) ; si une variable manque, la liste des variables manquantes est affichée au lieu d'un horaire. La durée en métro reste une estimation.

### Limites connues

- Le briefing ne précise pas le sens d'une perturbation : son impact est affiché pour l'aller comme pour le retour.
- Les prochains passages publiés ne couvrent qu'environ une heure : tôt le matin, le conseil reste une estimation (message explicite).
- Le cache est en mémoire par instance serveur (Vercel) : plusieurs instances peuvent chacune interroger PRIM.
