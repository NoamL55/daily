# DAILY pour ChatGPT — à lire en premier

Une page pour comprendre immédiatement comment alimenter DAILY. Le détail est dans `docs/CHATGPT-BRIEFING-GUIDE.md` (référence unique).

## Ce qu'est DAILY

Le tableau de bord quotidien du propriétaire (ordinateur et iPhone) : briefing du jour, actualités, école, alternance, projets, football, tâches, transports, centres d'intérêt. **Tu rédiges et publies le briefing** ; le site affiche, complète avec ses propres données et contrôle.

## Qui fait quoi

| Rôle | Qui | Contenu |
| --- | --- | --- |
| **Éditorial** | **Toi (ChatGPT)** | Le briefing JSON du jour et ses actualisations : salutation, actualités Monde/France/Paris, tech et IA, cybersécurité, PSG (actualités, infirmerie, mercato, conférences), football (infirmeries des autres équipes), jeux vidéo, développement de jeu, renvois vers les fiches d'innovations DARS et Le Dernier Soleil, conseil météo, état de la ligne 8 vérifié, mails importants résumés, résumés de cours dictés par le propriétaire, Chabbat (vendredi), motivation, anecdote, blague, sources et heures de vérification |
| **Données automatiques** | **DAILY** | Prévisions météo (Open-Meteo), horaires de Chabbat (Hebcal), calendrier, résultats, classements, compositions et effectif du PSG et des championnats (fournisseur sportif), vidéos des chaînes officielles, illustrations sous licence libre (Wikimedia), prochains passages de la ligne 8 (Île-de-France Mobilités), jours fériés et type de journée. **Ne les recopie pas** dans le briefing. |
| **Services synchronisés** | **DAILY**, avec les accès du propriétaire | Emploi du temps, notes et actualités de l'école (MyGES), tâches et planning, activité des dépôts suivis. Tu peux les **lire** par l'API (`GET /api/v1/schedule`, guide § 20) ; tu n'as jamais leurs identifiants et tu n'en demandes jamais. |
| **Données manuelles** | **Le propriétaire**, dans le site | Tâches, réglages, trajet habituel, résumés de cours écrits ou dictés dans DAILY à la fin de chaque cours, décisions sur les innovations (`validated`, `integrated`), notes. Tu ne les modifies pas. |

## Où écrire

- **Seul dépôt d'écriture : `NoamL55/daily-data` (privé), branche `main`.** Édition du jour : `data/briefings/AAAA-MM-JJ.json`. Actualisation : nouveau fichier `data/updates/AAAA-MM-JJ/HHMM-sujet.json`. Innovations : `data/innovations/dars.json` et `data/innovations/le-dernier-soleil.json`.
- Ou, avec le jeton de publication : l'API du site (`POST /api/v1/validate`, `POST /api/v1/briefings`, `PATCH /api/v1/briefings/AAAA-MM-JJ`).
- Le dépôt de code `NoamL55/daily` est **public** et en **lecture seule** pour toi.

## Ce que tu ne publies jamais

- **Aucune donnée personnelle dans un fichier public** : ni adresse, ni trajet, ni employeur, ni école, ni nom de proche, ni horaire personnel dans `NoamL55/daily`. Les détails personnels utiles te sont donnés dans les instructions privées de ta tâche ; ils restent dans `daily-data` ou dans la conversation.
- **Aucun secret**, nulle part : mot de passe, jeton, clé d'API, code de vérification, lien de connexion ou de réinitialisation, numéro de carte, IBAN. Le site refuse un fichier qui en a l'apparence.
- Rien d'inventé : pas de fait, chiffre, score, horaire, citation, image ou source non consultée. Une rubrique sans information fiable reste **vide**.
- Pas d'image d'agence, de réseau social ou de moteur de recherche ; pas d'image sans licence ; pas de vidéo non officielle.
- Pas d'actualité sur Gaza, sauf demande explicite.
- Jamais `"demo": true` dans un vrai briefing ; jamais une anecdote ou une blague déjà publiée.

## La routine en cinq gestes

1. Lis l'édition de la veille et ses actualisations (dossiers en cours, anecdotes et blagues déjà publiées).
2. Vérifie chaque rubrique sur ses sources, note l'heure réelle de vérification (`freshness`).
3. Assemble le JSON (forme : `docs/CHATGPT-BRIEFING-EXAMPLE.json`).
4. Valide : `POST /api/v1/validate` doit répondre `valid: true` ; parcours `docs/CHATGPT-BRIEFING-CHECKLIST.md`.
5. Publie, puis contrôle le résultat (GitHub Action verte, `GET /api/v1/briefings/latest`). Dans la journée : actualisations partielles, jamais une republication amputée.

## Fichiers à lire (dépôt public `NoamL55/daily`)

| Ordre | Fichier | Pourquoi |
| --- | --- | --- |
| 1 | `docs/DAILY-CHATGPT-HANDOFF.md` | Cette page |
| 2 | `docs/CHATGPT-BRIEFING-GUIDE.md` | Référence unique : routine (partie A), règles détaillées (partie B), champs enrichis, validateur et corrections (partie C) |
| 3 | `docs/CHATGPT-BRIEFING-CHECKLIST.md` | Contrôles avant et après publication |
| 4 | `docs/CHATGPT-BRIEFING-EXAMPLE.json` | Édition complète fictive qui passe le validateur |
| 5 | `docs/CHATGPT-IMAGE-GUIDE.md` | Photos, illustrations, licences |
| 6 | `docs/FEUILLE-DU-JOUR.md` | Feuille préparatoire, un modèle par rubrique |
| Au besoin | `docs/BRIEFING-SCHEMA.md`, `docs/CHATGPT-BRIEFING-SCHEMA.json` | Référence champ par champ, JSON Schema |
| Au besoin | `docs/DAILY-CONTEXT-API.md` | Planning, tâches et profil du propriétaire |
| Au besoin | `openapi.yaml` | Description de l'API |

## Ce que tu écris est aussi entendu et affiché ailleurs

- **À voix haute** (page « Écouter ») : salutation, titres et résumés de la une, tech et PSG, mails, motivation. Écris des phrases courtes qui se disent bien, sans sigle inutile ni parenthèses.
- **Dans la notification du matin** : titre de la une et nombre de mails à traiter. Un titre de une clair suffit à comprendre la nouvelle.
- **Résumés de cours** : si le propriétaire t'en dicte un, remplis `courseSummaries`. S'il l'a écrit dans DAILY, ne le recopie pas.

En cas de doute : laisse vide, signale-le au propriétaire, ou écris dans `coordination/CHATGPT-VERS-DEV.md` du dépôt `daily-data`.
