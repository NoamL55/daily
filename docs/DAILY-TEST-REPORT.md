# DAILY — rapport de tests 

## Version 2.0.0-beta.3, 24 décembre 2026 : cloud et mémoire

| Essai | Résultat |
| --- | --- |
| Tests unitaires et d'intégration | 824 réussis, 1 ignoré |
| Client MCP officiel : connexion, publication, mémoire proposée puis confirmée dans la page, relue, supprimée, accès coupé | réussi en local |
| Deux accès qui publient au même instant | un seul écrit |
| Deux ajouts « seulement si vide » au même instant | un seul enregistré |
| Interface, ordinateur et iPhone émulé ; aucun texte coupé à 390 px, page Ma mémoire comprise | réussi |
| Connexion du plugin sur le site de ChatGPT | **pas encore faite** |
| Tâche programmée dans le cloud, ordinateur éteint | **pas encore faite** |

## Version 2.0.0-beta.2, 24 décembre 2026 : lisibilité et planning hors ligne

- `tests/e2e/lisibilite.spec.ts` : aucun texte raccourci sur les pages principales (données fictives) à 390, 430, 768 et 1440 px. 60 cas relevés avant correction à 390 px.
- `tests/e2e-assistant/hors-connexion.spec.ts` : réseau coupé, semaine suivante, couleurs de deux campus, fiche d'un cours, fond plein des notifications.
- Non vérifié sur un iPhone réel : ces contrôles utilisent Chromium aux dimensions d'un téléphone.

## Version 2.0.0-beta.1, 24 décembre 2026 : publication directe

| Essai | Résultat |
| --- | --- |
| Client MCP officiel contre le vrai serveur : découverte, enregistrement, accord dans le navigateur, publication, preuve d'affichage, coupure de l'accès | réussi en local |
| Moteur réel de l'application de bureau, profil jetable sans compte | connexion, liste des outils et publication réussies en local |
| Page restée ouverte pendant une publication | mise à jour seule |
| GitHub coupé, puis base coupée | publication réussie dans les deux cas (test automatique) |
| 200 jours d'utilisation quotidienne simulés | aucune reconnexion demandée |
| Connexion depuis un vrai compte ChatGPT | **pas encore faite** |
| Tâche programmée de 8 h par le connecteur | **pas encore faite** |

## Ensemble des suites (version 0.12.0, 23 décembre 2026)

| Vérification | Résultat |
| --- | --- |
| Types (`tsc --noEmit`) | aucune erreur |
| Lint (`eslint src tests`) | 0 erreur, 3 avertissements connus |
| Tests unitaires et d'intégration (`vitest run`) | 783 réussis, 1 ignoré |
| Build de production (`next build`) | réussi |
| Application, ordinateur et iPhone émulé, 8 largeurs | 64 réussis (36 et 28) |
| Notifications et trajets, vraie boucle et vrai Chrome | 4 réussis, après correction d'un défaut réel : deux serveurs préparant la base ensemble se gênaient |
| Deux appareils (apparence, bibliothèque, favoris, matériel), écoute en images, résumés, accueil, dépôt et lecture hors connexion (`playwright.assistant.config.ts`) | 14 réussis, avec du vrai son calculé et lu dans Chrome |
| Trois journées fictives publiées de suite, sans redéploiement | réussi : chaque matin remplace la veille, les trois restent consultables |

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

- Ouvrir une fiche depuis les propositions changeait l'adresse sans rien afficher.
- Résumé de l'accueil resté sur une seule colonne sur ordinateur.
- Commandes d'écoute cachées par la barre du bas sur téléphone.

## Ce que ces tests ne couvrent pas

- Plusieurs publications quotidiennes réelles de suite par ChatGPT.
- Qualité de la voix et image synchronisée sur un vrai iPhone.
- Dictée réelle et écoute écran verrouillé sur iPhone.
- Lecture réelle d'un dépôt privé et fin d'un vrai cours MyGES.
- Vrai iPhone (l'émulation utilise Chromium, pas Safari), installation de la PWA, lecture hors connexion.
- Vraie réponse de l'API PRIM (aucune clé) : testée avec une réponse simulée.
- Galerie plein écran avec un article réel à plusieurs images.
- Pexels et Unsplash (aucune clé) : réponses simulées seulement.
