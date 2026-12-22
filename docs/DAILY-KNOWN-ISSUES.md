# DAILY — problèmes connus et limites

Mis à jour le 22 décembre 2026 (version 0.5.0).

## Dépendent d'une action de l'utilisateur

- **Prochains passages de la ligne 8** : nécessitent une clé gratuite Île-de-France Mobilités PRIM (`DAILY_PRIM_API_KEY`) et les identifiants des deux arrêts (`DAILY_TRIP_FROM_REF`, `DAILY_TRIP_TO_REF`). Sans eux, la page l'indique et n'affiche aucun horaire. Le format exact de la réponse PRIM n'a pas pu être confirmé sans clé : la lecture est défensive.
- **Heure de départ de la maison** : nécessite les temps de marche (`DAILY_HOME_WALK_MINUTES`, `DAILY_WORK_WALK_MINUTES`). La durée en métro est une estimation (1,6 min par inter-station).
- **Banques d'images Pexels et Unsplash** : désactivées tant qu'aucune clé n'est définie ; testées seulement avec des réponses simulées.
- **Actions GitHub du dépôt privé** : quota de minutes épuisé jusqu'au 1er janvier ; la validation tourne aussi à la lecture par le site.

## Limites des sources gratuites

- **TheSportsDB (clé gratuite)** : classements limités aux 5 premiers (DAILY recalcule le classement complet à partir des journées), un seul match passé et à venir par équipe, pas de compositions, notes ni statistiques détaillées fiables. Les blessés des autres équipes ne viennent que du briefing (`football.teamInjuries`).
- **Wikimedia** : limite de requêtes stricte (HTTP 429 au-delà de ~4 requêtes parallèles) ; les appels sont groupés et séquentiels. Les entreprises sont parfois illustrées par leur siège : ChatGPT peut préciser `subjects`.
- **MyGES** : les salles ne sont pas toujours publiées ; jeton valable ~6,5 jours sans renouvellement automatique.

## Pas encore fait

- Personnalisation de l'accueil (déplacer, masquer, redimensionner les cartes).
- Ligue 2, Ligue Conférence, Coupe de France ; audit comparatif des fournisseurs de football.
- Espace DARS (commits, branches, audits, idées) et rubriques techniques du Dernier Soleil.
- Comparaison d'éditions dans les archives.
- Le cache des fichiers statiques du service worker n'est purgé qu'en changeant son nom de version.
- Rubriques sans vue dédiée dans le menu : « Devoirs » (les devoirs sont dans Tâches).

## Notifications (0.6.0)

- iPhone : réception non vérifiée sur un vrai appareil. iOS 16.4 ou plus et l'installation sur l'écran d'accueil sont obligatoires.
- Buts du PSG : la source gratuite n'est pas en temps réel, une alerte peut tarder ou manquer.
- Perturbations : lues dans le briefing, donc aussi récentes que lui (moins de 3 h). Pas de surveillance continue sans clé PRIM.
- Si la boucle s'arrête, elle est relancée à l'ouverture de DAILY ou une fois par jour : une alerte peut manquer entre-temps.
- Quota gratuit de Vercel Workflow : consommation réelle à relever après quelques jours.
- Le journal des modifications MyGES n'a pas encore sa propre page : les changements sont dans le centre de notifications.
