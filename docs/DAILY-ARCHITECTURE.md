# DAILY — architecture

Vue d'ensemble détaillée : [`ARCHITECTURE.md`](../ARCHITECTURE.md). Ce fichier résume les briques ajoutées en 0.5.

## Quatre familles de données, séparées

| Famille | Qui l'écrit | Où elle vit | Exemples |
| --- | --- | --- | --- |
| A. Éditorial | ChatGPT | base Neon (`edition_files`), réunie avec le dépôt privé `daily-data` (`data/briefings`, `data/updates`) | actualités, PSG, mails importants, propositions |
| B. Automatique | DAILY | appels serveur + cache (mémoire et base) | météo, football, illustrations, prochains passages |
| C. Manuel | l'utilisateur | base Neon | tâches, congés, périodes, notes saisies |
| D. Synchronisé | DAILY depuis un service | base Neon | MyGES (cours, notes, supports) |

Une synchronisation (D) ne supprime jamais une donnée manuelle (C). Les services (B, D) fonctionnent sans briefing (A).

## Briques

- **État des données** : `src/lib/data-state.ts`, `src/components/ui/DataStateBadge.tsx`.
- **Journal des services** : table `service_runs`, `src/lib/service-runs.ts`, page `/reglages/integrations`.
- **Moteur d'images** : `src/lib/media/*`, appelé par `src/lib/enrich.ts` ; tables `media_cache`, `media_usage`. Voir `DAILY-IMAGE-ENGINE.md`.
- **Planning** : source unique `src/lib/planner/day.ts` (`loadDay`, `loadDays`), fusion `compose.ts`, rythme `rhythm.ts`, type de jour `daytype.ts`.
- **Tâches** : `src/lib/planner/quick.ts` (saisie naturelle), `src/components/sections/tasks/*`.
- **Trajet** : `src/lib/commute.ts`, `src/lib/services/prim.ts`, `src/lib/commute-load.ts`, route `/api/v1/transports/commute`.
- **Football** : `src/lib/football/*`, cache persistant `provider_cache`, rapprochement `reconcile.ts`.
- **Publication** : `src/lib/publish.ts` (refus d'effacement), validateur `src/lib/quality.ts`, stockage réuni `src/lib/store/live.ts`, preuve d'affichage `src/lib/visibility.ts` et `confirm.ts`.
- **Connecteur ChatGPT** : `src/app/mcp`, outils `src/lib/connector/*`, autorisation `src/lib/oauth/*` et `src/app/oauth/*`. Voir `CONNECTEUR.md`.
- **Navigation** : `src/lib/nav.ts` (groupes), `src/components/shell/*`, service worker `public/sw.js`.
