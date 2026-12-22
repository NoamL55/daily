# DAILY — rapport de tests (version 0.5.0, 22 décembre 2026)

| Vérification | Résultat |
| --- | --- |
| Types (`tsc --noEmit`) | aucune erreur |
| Lint (`eslint .`) | 0 erreur, 1 avertissement connu (page de connexion) |
| Tests unitaires et d'intégration (`vitest run`) | 625 réussis, 1 ignoré |
| Build de production (`next build`) | réussi |
| Bout en bout, ordinateur et iPhone (`playwright test`) | 40 réussis |
| 11 pages principales à 375, 390, 430, 768, 1366, 1440, 1920 et 2560 px | 8 largeurs sur 8 sans débordement ni chevauchement |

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
