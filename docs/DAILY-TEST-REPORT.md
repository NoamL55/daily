# DAILY — rapport de tests (version 0.7.0, 22 décembre 2026)

| Vérification | Résultat |
| --- | --- |
| Types (`tsc --noEmit`) | aucune erreur |
| Lint (`eslint src`) | 0 erreur, 1 avertissement connu (page de connexion) |
| Tests unitaires et d'intégration (`vitest run`) | 695 réussis, 1 ignoré |
| Build de production (`next build`) | réussi |
| Application, ordinateur et iPhone émulé (`app.spec.ts`) | 40 scénarios réussis, dont 3 rejoués après correction des tests ; 1 connexion trop lente avec 4 groupes en parallèle, réussie au second passage |
| 8 largeurs, 375 à 2560 px, et bords d'écran | 8 largeurs, bords et réglages d'apparence : 16 réussis |
| Notifications de bout en bout, vraie boucle et vrai Chrome, trajets réglés à l'écran | 4 réussis |

## Notifications : preuves

| Essai réel | Résultat |
| --- | --- |
| Rappel déplacé puis déclenché par la boucle locale | créé 0,2 s après l'heure prévue, une seule fois |
| Notification envoyée par le service push de Google | reçue et confirmée par Chrome |
| Même essai différé d'une minute, sans page DAILY ouverte | reçue et confirmée |
| Vrai iPhone, écran verrouillé | reçue, confirmé par l'utilisateur le 22 décembre 2026 |
| Vrai changement MyGES, vrai match, vraie perturbation | **non vérifié** : testés avec des données simulées |

Lancer tout : `npx tsc --noEmit`, `npx eslint .`, `npx vitest run`, `npx next build`, puis `npx playwright test`.
Playwright sert le dernier build : toujours reconstruire avant de le lancer.

## Défauts trouvés par ces tests, puis corrigés

- Football et PSG débordaient de 4 px sur mobile (barres défilantes plus larges que la marge).
- Météo débordait en tablette (pastille d'état qui ne rétrécissait pas).
- Deux fiches mercato se chevauchaient en tablette.
- Badge « Illustration » recouvert par le crédit photo sur les petites images.
- Accueil sur mobile : date longue d'un match qui recouvrait son titre.
- Planning ouvert sur la veille tant que le briefing du matin n'était pas publié.

## Ce que ces tests ne couvrent pas

- Vrai iPhone (l'émulation utilise Chromium, pas Safari), installation de la PWA, lecture hors connexion.
- Vraie réponse de l'API PRIM (aucune clé) : testée avec une réponse simulée.
- Galerie plein écran avec un article réel à plusieurs images.
- Pexels et Unsplash (aucune clé) : réponses simulées seulement.
