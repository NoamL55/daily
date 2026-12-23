# DAILY — rapport de tests (version 0.11.1, 23 décembre 2026)

| Vérification | Résultat |
| --- | --- |
| Types (`tsc --noEmit`) | aucune erreur |
| Lint (`eslint src tests`) | 0 erreur, 3 avertissements connus |
| Tests unitaires et d'intégration (`vitest run`) | 742 réussis, 1 ignoré |
| Build de production (`next build`) | réussi |
| Application, ordinateur et iPhone émulé, 8 largeurs | 58 réussis. Deux échecs par délai dépassé avec trois suites lancées ensemble, aucun en relançant avec deux |
| Notifications et trajets, vraie boucle et vrai Chrome | 4 réussis. Un passage avait échoué, la première page étant trop lente sur un ordinateur chargé (délai du test allongé). Les échecs intermittents du 22 décembre venaient d'un vrai défaut, corrigé : appareil retiré s'il n'était pas encore reconnu |
| Apparence commune à deux appareils, voix, résumés, changements, accueil, dépôt et lecture hors connexion (`playwright.assistant.config.ts`) | 9 réussis, avec du vrai son calculé et lu dans Chrome |

Simulés dans ces essais : la reconnaissance vocale (micro factice), les cours (fictifs) et le dépôt GitHub (accès refusé).

## Notifications : preuves

| Essai réel | Résultat |
| --- | --- |
| Rappel déplacé puis déclenché par la boucle locale | créé 0,2 s après l'heure prévue, une seule fois |
| Notification envoyée par le service push de Google | reçue et confirmée par Chrome |
| Même essai différé d'une minute, sans page DAILY ouverte | reçue et confirmée |
| Vrai iPhone, écran verrouillé | reçue, confirmé par l'utilisateur le 22 décembre 2026 |
| Vrai changement MyGES, vrai match, vraie perturbation | **non vérifié** : testés avec des données simulées |

Lancer tout : `npx tsc --noEmit`, `npx eslint .`, `npx vitest run`, `npx next build`, puis `npx playwright test`, sans oublier `-c playwright.notifications.config.ts` et `-c playwright.assistant.config.ts`.
Playwright sert le dernier build : toujours reconstruire avant de le lancer.

## Défauts trouvés par ces tests, puis corrigés

- Football et PSG débordaient de 4 px sur mobile (barres défilantes plus larges que la marge).
- Météo débordait en tablette (pastille d'état qui ne rétrécissait pas).
- Deux fiches mercato se chevauchaient en tablette.
- Badge « Illustration » recouvert par le crédit photo sur les petites images.
- Accueil sur mobile : date longue d'un match qui recouvrait son titre.
- Planning ouvert sur la veille tant que le briefing du matin n'était pas publié.

## Ce que ces tests ne couvrent pas

- Dictée réelle et écoute écran verrouillé sur iPhone.
- Lecture réelle d'un dépôt privé et fin d'un vrai cours MyGES.
- Vrai iPhone (l'émulation utilise Chromium, pas Safari), installation de la PWA, lecture hors connexion.
- Vraie réponse de l'API PRIM (aucune clé) : testée avec une réponse simulée.
- Galerie plein écran avec un article réel à plusieurs images.
- Pexels et Unsplash (aucune clé) : réponses simulées seulement.
