# DAILY — réveil, départ et retour

Code : `src/lib/trips/` (`plan.ts` : calculs purs, `load.ts` : données, `settings.ts` : réglages). Tests : `tests/unit/trips.test.ts`, `trips-db.test.ts`.

## Calcul

- Départ = premier horaire sur place − marche − accès au quai − métro − marche − marge − temps de perturbation.
- Réveil = départ − préparation (20, 25 ou 30 min, modifiables). Coucher = réveil − sommeil visé (8 h, modifiable).
- L'horaire vient de l'agenda ou de MyGES ; sinon de l'horaire réglé, alors marqué « habituel ». Un cours annulé est ignoré, un cours à distance ne fait pas partir.
- Congé, repos, férié, vacances, Chabbat et fêtes : aucun réveil imposé.
- Une donnée manquante est nommée ; aucune heure n'est affichée à sa place. Trajet bloqué : aucune heure annoncée.
- La durée en métro est une estimation. « Je pars maintenant » utilise les passages réels quand la clé Île-de-France Mobilités est enregistrée.

## Alertes (catégorie « Réveil et départ »)

- **Le soir**, à l'heure réglée (21:00) : une seule alerte pour le lendemain. Elle ne dépend pas du briefing de 8 h.
- **Le matin**, 90, 60, 30 et 15 min avant le départ : nouveau calcul. Alerte seulement si le départ avance d'au moins le seuil réglé, ou si le trajet est bloqué.
- Les heures silencieuses s'appliquent : une alerte du matin pendant le silence ne sonne pas. Terminer le silence avant le réveil.

## Régler le réveil de l'iPhone

Une notification web n'est pas un réveil : elle peut tarder ou rester muette. Garder l'alarme de l'iPhone. Pour la remplir automatiquement, dans l'app Raccourcis (procédure non vérifiée sur un iPhone) :

1. Créer un jeton de contexte (`docs/DAILY-CONTEXT-API.md`).
2. Nouveau raccourci → « Obtenir le contenu de l'URL » : `<adresse de DAILY>/api/v1/wake`, en-tête `Authorization` = `Bearer <jeton>`.
3. « Obtenir la valeur du dictionnaire » pour `heure`.
4. « Si » `heure` a une valeur → « Créer une alarme » à cette heure. Sinon, ne rien faire : aucun réveil n'est conseillé.
5. Automatisation → Heure de la journée, 21 h 15 → exécuter ce raccourci.

Vérifier l'alarme chaque soir, surtout les premiers jours.
