# Schéma d'un briefing — référence champ par champ

Version du schéma : **1.0**. Source unique de vérité : `src/lib/schema/briefing.ts` pour le briefing et `src/lib/schema/innovation.ts` pour les bases d'innovations (zod 4). Ce document en est dérivé à la main ; en cas d'écart, le code fait foi.

Deux formats sont décrits ici : le **briefing quotidien** (un fichier par jour, plus ses actualisations) et la **base cumulative des innovations** (un fichier par projet, indépendant du briefing), à la fin du document.

- `docs/briefing.schema.json`, `docs/briefing-update.schema.json`, `docs/innovations.schema.json` : JSON Schema générés depuis le code par `npm run schema:build`. Ne pas les éditer à la main.
- `examples/briefing.example.json` : exemple complet de briefing. `examples/innovations.dars.example.json` et `examples/innovations.le-dernier-soleil.example.json` : exemples de bases d'innovations. Toutes leurs données sont des **données de démonstration fictives**.
- Guide de publication (référence unique) : `docs/CHATGPT-BRIEFING-GUIDE.md` ; exemple complet vérifié : `docs/CHATGPT-BRIEFING-EXAMPLE.json` ; JSON Schema pour ChatGPT : `docs/CHATGPT-BRIEFING-SCHEMA.json` (copie générée de `docs/briefing.schema.json`).

## Conventions

| Notation | Signification |
| --- | --- |
| **O** | Obligatoire |
| F | Facultatif |
| D = … | Facultatif, avec valeur par défaut |
| `date` | Chaîne `AAAA-MM-JJ` |
| `date-heure` | Chaîne ISO 8601 acceptée par `Date.parse`, de préférence avec fuseau : `2026-12-21T06:45:00+01:00` |
| `id` | Chaîne de 1 à 120 caractères ; lettres, chiffres, `.`, `_`, `-` ; premier caractère alphanumérique |
| `url https` | Chaîne commençant par `https://` |
| `scalaire` | Chaîne, nombre ou `null` |
| ≤ n | Longueur maximale en caractères, ou nombre maximal d'éléments |

Les champs inconnus sont **supprimés sans erreur** à la validation (sauf à la racine d'un fichier d'actualisation, qui est strict).

## Racine du briefing

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `schemaVersion` | chaîne | **O** | Exactement `"1.0"` |
| `date` | `date` | **O** | Doit être identique au nom du fichier |
| `timezone` | chaîne | D = `"Europe/Paris"` | Seule valeur permise : `"Europe/Paris"` |
| `generatedAt` | `date-heure` | **O** | |
| `publishedAt` | `date-heure` | F | |
| `updatedAt` | `date-heure` | **O** | Sert à ordonner briefing et actualisations |
| `status` | `draft` \| `published` | D = `published` | `draft` : non affiché en page d'accueil |
| `demo` | booléen | F | `true` uniquement pour des données fictives |
| `greeting` | chaîne ≤ 300 | F | |
| `headlineArticleId` | `id` | F | Article à la une ; à défaut, premier article `lead` |
| `schedule` | tableau d'[événements](#schedule--planning) | D = `[]` | |
| `importantEmails` | tableau d'[e-mails](#importantemails--e-mails-importants) | D = `[]` | |
| `weather` | [objet](#weather--note-météo) | F | |
| `transport` | [objet](#transport--ligne-8) | F | |
| `news` | objet | D = listes vides | `world`, `france`, `paris` : tableaux d'[articles](#article), chacun D = `[]` |
| `technology` | [objet](#technology) | D = listes vides | |
| `github` | [objet](#github--projets) | F | |
| `psg` | [objet](#psg) | D = listes vides | |
| `gaming` | [objet](#gaming--jeux-vidéo) | D = listes vides | |
| `gameDevelopment` | [objet](#gamedevelopment--développement-de-jeu) | D = listes vides | |
| `darsInnovations` | tableau de [renvois](#darsinnovations-et-lastsuninnovations--renvois) | D = `[]` | Fiches DARS découvertes ou actualisées ce jour. Vide s'il n'y a rien de pertinent |
| `lastSunInnovations` | tableau de [renvois](#darsinnovations-et-lastsuninnovations--renvois) | D = `[]` | Fiches Le Dernier Soleil découvertes ou actualisées ce jour. Vide s'il n'y a rien de pertinent |
| `shabbat` | [objet](#shabbat) ou `null` | D = `null` | |
| `motivation` | objet | F | `text` **O** chaîne ≤ 1000 ; `tip` F chaîne ≤ 600 |
| `anecdote` | objet | F | `id` **O** ; `title` **O** ≤ 200 ; `text` **O** ≤ 2000 ; `year` F ≤ 20 ; `source` **O** ([source](#source)) |
| `joke` | objet | F | `id` **O** ; `text` **O** ≤ 600 |
| `actions` | tableau ≤ 12 d'[actions](#action) | F | Suggestions d'actions du jour, jamais exécutées automatiquement |
| `freshness` | objet | D = `{}` | Clés permises : `schedule`, `importantEmails`, `weather`, `transport`, `news`, `technology`, `github`, `psg`, `shabbat`, `motivation`, `gaming`, `gameDevelopment`, `darsInnovations`, `lastSunInnovations`. Valeurs : `date-heure` de la dernière vérification réelle |
| `sources` | tableau de [sources](#source) | D = `[]` | Sources générales du briefing |

### Contrôles supplémentaires (`src/lib/schema/validate.ts`)

- **Identifiants uniques** dans chacune de ces listes : `schedule` ; `importantEmails` ; tous les articles réunis (`news.world` + `news.france` + `news.paris` + `technology.articles` + `psg.news` + `gaming.articles` + `gameDevelopment.articles`) ; `psg.matches` ; `psg.injuries` ; `psg.players`.
- **Détection de secrets** : le briefing est refusé s'il contient un jeton GitHub (`ghp_…`, `github_pat_…`), une clé d'API `sk-…`, un jeton JWT, un nombre de 16 chiffres (d'un bloc ou en quatre groupes de quatre), un IBAN français complet, un code de vérification (mention suivie directement de 5 à 8 chiffres) ou une valeur de mot de passe (« mot de passe », « password », « passwd », « pwd » suivi de `:` ou `=` puis d'au moins 6 caractères). La simple mention d'un mot de passe ou d'un code dans une phrase est acceptée.
- Les renvois `darsInnovations` et `lastSunInnovations` ne sont **pas** contrôlés contre les bases d'innovations par le site : un `id` inexistant passe la validation. `npm run validate:data` (et donc la GitHub Action) le signale par un avertissement, qui ne fait échouer qu'en mode `--strict`.
- **Cohérence de date** (au chargement, `src/lib/briefings.ts`) : `date` doit correspondre au nom du fichier.
- Au plus 40 erreurs sont renvoyées par validation, sous la forme `chemin.du.champ : message`.

### Validateur éditorial (`src/lib/quality.ts`)

Au-delà du schéma, `checkBriefing` signale en **erreur** les incohérences (date ≠ nom de fichier, vérification datée dans le futur, heure de fin avant le début, match terminé sans score ou pas encore joué, allumage après la havdala, identifiants en double dans les autres listes, `headlineArticleId` inconnu, titre ou résumé vide, image d'une page web ou d'un hôte refusé, licence d'attribution sans crédit, image Wikimedia sans licence, source sans nom ou adresse mal formée, anecdote ou blague déjà publiée) et en **avertissement** ce qui est incomplet ou suspect (rubrique sans `freshness`, doublons de titres ou d'images, image sans licence ni crédit, source sans URL, fiabilité incompatible avec la confirmation, graphique sans données…). Liste complète : `docs/CHATGPT-BRIEFING-GUIDE.md`, § 25. Utilisé par `POST /api/v1/validate`, `npm run validate:data` et l'administration.

**Republication protégée** (`publishBriefing`) : une republication complète qui omet une rubrique ou une sous-liste contenant du contenu dans l'édition publiée est refusée ; pour vider une rubrique, l'envoyer vide.

## Briques communes

### Confirmation

Valeurs : `official` (communiqué officiel), `press` (journaliste ou média fiable), `rumor` (rumeur), `unconfirmed` (non confirmé).

### Fiabilité

Valeurs de `reliability` (article, source) : `official` (communiqué officiel), `confirmed` (plusieurs sources indépendantes), `reliable-journalist` (journaliste ou média fiable), `analysis` (analyse ou opinion signée), `rumor` (rumeur), `unconfirmed` (non confirmé). Facultatif ; doit rester cohérent avec `confirmation` / `kind`.

### Source

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `name` | chaîne 1–200 | **O** | |
| `url` | `url https` | F | |
| `kind` | [confirmation](#confirmation) | F | |
| `reliability` | [fiabilité](#fiabilité) | F | |
| `publishedAt` | `date-heure` | F | |
| `checkedAt` | `date-heure` | F | |

### Image

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `url` | `url https` | **O** | Adresse directe de l'image |
| `alt` | chaîne 1–400 | **O** | Texte alternatif |
| `caption` | chaîne ≤ 600 | F | |
| `credit` | chaîne ≤ 300 | F | Auteur ; affiché en surimpression s'il est présent |
| `source` | chaîne ≤ 600 | F | Page d'origine |
| `license` | chaîne ≤ 200 | F | Ex. `CC BY-SA 4.0` |

`credit`, `source` et `license` sont facultatifs pour le schéma mais exigés par la règle éditoriale (voir le guide de publication).

### Graphique (`chart`)

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | |
| `type` | énumération | **O** | Voir tableau ci-dessous |
| `title` | chaîne 1–200 | **O** | |
| `description` | chaîne ≤ 600 | F | |
| `period` | chaîne ≤ 80 | F | Période couverte (« saison 2026-2027 ») |
| `unit` | chaîne ≤ 30 | F | Unité affichée (`%`, `°C`, `M€`, `buts`…) |
| `xKey` | chaîne ≤ 60 | F | Clé des catégories dans `data` ; défaut `label` |
| `series` | tableau ≤ 12 | F | Éléments : `key` **O** 1–60, `label` **O** 1–120, `color` F ≤ 30, `points` F (≤ 500 `{ "x": chaîne ou nombre, "y": nombre ou null }`). Défaut : une série de clé `value` |
| `data` | tableau ≤ 500 | D = `[]` | Lignes : objets à valeurs `scalaire`. **Recalculé à partir des points** dès qu'une série en porte |
| `max` | nombre | F | Maximum des jauges (`progress`) |
| `source` | [source](#source) | **O** | |
| `asOf` | chaîne ≤ 40 | **O** | Date de référence des données |
| `verifiedAt` | `date-heure` | F | Dernière vérification réelle des données |

Types de graphique et lecture des données (`src/components/charts/ChartEngine.tsx`) :

| `type` | Rendu | Données utilisées |
| --- | --- | --- |
| `line` | Courbes | `xKey` + toutes les séries |
| `area` | Courbes à surface | `xKey` + toutes les séries |
| `bar` | Barres verticales | `xKey` + toutes les séries |
| `comparison` | Barres groupées (même rendu que `bar`) | `xKey` + toutes les séries |
| `stacked-bar` | Barres empilées | `xKey` + toutes les séries |
| `horizontal-bar` | Barres horizontales | `xKey` + toutes les séries |
| `pie` | Anneau | `xKey` + première série uniquement |
| `sparkline` | Mini-courbe sans axes | Première série uniquement |
| `progress` | Jauges | `xKey` + première série ; 100 % = `max`, sinon la plus grande valeur |
| `table` | Tableau | `xKey` + toutes les séries |
| `stat-cards` | Cartes de chiffres | `xKey` + première série ; clé `note` facultative par ligne |
| `timeline` | Chronologie | `xKey` (date) + première série (événement) ; clé `note` facultative |

Un graphique dont `data` est vide affiche « Aucune donnée fournie pour ce graphique ». Un exemple JSON par type figure dans `docs/CHATGPT-BRIEFING-GUIDE.md`, § 6 ; séries en points : § 24.5.

### Bloc éditorial (`blocks[]`)

Chaque bloc porte un champ `type` qui détermine les autres champs.

| `type` | Champs |
| --- | --- |
| `text` | `text` **O** chaîne ≤ 20000. Paragraphes séparés par une ligne vide ; `**gras**` et `[lien](https://…)` acceptés |
| `image` | `image` **O** ([image](#image)) |
| `gallery` | `images` **O** : 1 à 24 [images](#image) |
| `chart` | `chart` **O** ([graphique](#graphique-chart)) |
| `table` | `columns` **O** : 1 à 12 chaînes ≤ 120 ; `rows` **O** : ≤ 200 lignes, chacune un tableau de ≤ 12 `scalaire` ; `id` F ; `title` F ≤ 200 ; `caption` F ≤ 300 ; `source` F ; `asOf` F ≤ 40 ; `verifiedAt` F |
| `quote` | `text` **O** 1–2000 ; `author` **O** ≤ 200 ; `role` F ≤ 200 ; `source` F |
| `stat` | `label` **O** ≤ 200 ; `value` **O** chaîne ≤ 60 ; `unit` F ≤ 30 ; `delta` F ≤ 60 ; `period` F ≤ 80 ; `source` F ; `verifiedAt` F |
| `video` | `url` **O** `url https` ; `title` **O** ≤ 300 ; `provider` F ≤ 60 ; `platform` F (`youtube`, `dailymotion`, `vimeo`, `twitch`, `official-site`, `other`) ; `channel` F ≤ 120 ; `official` F booléen ; `duration` F (`3:12`, `1:02:45` ou `PT3M12S`) ; `publishedAt` F. Seules les adresses YouTube sont intégrées (lecteur `youtube-nocookie.com`) |
| `alert` | `level` **O** : `info` \| `warning` \| `critical` ; `title` **O** ≤ 200 ; `text` F ≤ 2000 |
| `timeline` | `events` **O** : 1 à 60 éléments (`date` **O** ≤ 40, `title` **O** ≤ 300, `text` F ≤ 2000) ; `title` F ≤ 200 |
| `list` | `items` **O** : 1 à 60 chaînes ≤ 1000 ; `ordered` F booléen |

### Article

Utilisé par `news.world`, `news.france`, `news.paris`, `technology.articles`, `psg.news`, `gameDevelopment.articles`, et, avec deux champs de plus, par `gaming.articles`.

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | Unique parmi tous les articles du briefing |
| `title` | chaîne 1–300 | **O** | |
| `subtitle` | chaîne ≤ 500 | F | |
| `category` | chaîne ≤ 60 | F | Sous-catégorie libre (ex. « Mercato ») |
| `importance` | `lead` \| `major` \| `standard` \| `brief` | D = `standard` | |
| `urgent` | booléen | F | |
| `confirmation` | [confirmation](#confirmation) | F | |
| `reliability` | [fiabilité](#fiabilité) | F | Cohérent avec `confirmation` |
| `summary` | chaîne 1–1500 | **O** | |
| `cover` | [image](#image) | F | |
| `gallery` | tableau ≤ 24 d'[images](#image) | F | Galerie de l'article (voir `docs/CHATGPT-IMAGE-GUIDE.md`) |
| `subjects` | tableau ≤ 8 de chaînes ≤ 120 | F | Sujets exacts à illustrer (voir `docs/CHATGPT-IMAGE-GUIDE.md`) |
| `blocks` | tableau ≤ 80 de [blocs](#bloc-éditorial-blocks) | D = `[]` | |
| `body` | chaîne ≤ 20000 | F | Article détaillé en texte continu, affiché avant les blocs |
| `sections` | tableau ≤ 20 | F | Parties : `title` **O** 1–200, `text` F ≤ 20000, `blocks` F ≤ 40 [blocs](#bloc-éditorial-blocks), `id` F. Affichées après les blocs (`articleContentBlocks`) |
| `context` | chaîne ≤ 20000 | F | |
| `consequences` | chaîne ≤ 20000 | F | |
| `keyFigures` | tableau ≤ 12 | F | Éléments : `label` **O** ≤ 200, `value` **O** ≤ 60, `unit` F ≤ 30, `source` F |
| `entities` | tableau ≤ 20 | F | `name` **O** 1–200 ; `type` **O** : `person`, `team`, `company`, `organization`, `product`, `place`, `event`, `work`, `other` ; `role` F ≤ 120 ; `wikipedia` F (`fr:Titre`) ; `commons` F (`File:…`) ; `wikidata` F (`Q123`) |
| `links` | tableau ≤ 12 | F | `label` **O** 1–120 ; `url` **O** `url https` ; `kind` F : `official`, `source`, `document`, `video`, `ticket`, `live`, `other` |
| `actions` | tableau ≤ 6 d'[actions](#action) | F | |
| `tags` | tableau ≤ 12 de chaînes ≤ 40 | F | |
| `related` | tableau ≤ 8 d'`id` | F | Articles associés |
| `sources` | tableau de [sources](#source) | **O** | Au moins 1 |
| `publishedAt` | `date-heure` | F | |
| `checkedAt` | `date-heure` | F | |

### Action

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | F | |
| `label` | chaîne 1–160 | **O** | Action concrète (« Déposer le rendu avant 18 h ») |
| `href` | chaîne ≤ 600 | F | `https://…` ou chemin interne commençant par `/` ; toute autre forme est refusée |
| `kind` | énumération | D = `other` | `read`, `watch`, `open`, `task`, `reminder`, `calendar`, `check`, `other` |
| `due` | chaîne ≤ 60 | F | Échéance telle qu'elle est connue |

## Rubriques

### `schedule` — planning

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | Unique dans `schedule` |
| `start` | `HH:MM` | F | Heure de Paris. Absent si l'horaire est inconnu |
| `end` | `HH:MM` | F | |
| `title` | chaîne 1–200 | **O** | |
| `location` | chaîne ≤ 200 | F | |
| `category` | `work` \| `school` \| `rest` \| `appointment` \| `personal` \| `other` | **O** | |
| `priority` | `low` \| `normal` \| `high` | F | |
| `description` | chaîne ≤ 1000 | F | |
| `status` | `confirmed` \| `assumed` \| `tentative` \| `cancelled` | **O** | `assumed` = horaire habituel non vérifié, affiché « Habituel, non confirmé » |

Si `schedule` est vide, la page d'accueil affiche un planning habituel codé dans `src/lib/schedule.ts`, toujours marqué `assumed`.

### `importantEmails` — e-mails importants

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | Unique dans `importantEmails` |
| `from` | chaîne 1–200 | **O** | |
| `subject` | chaîne 1–300 | **O** | |
| `date` | `date-heure` | **O** | |
| `summary` | chaîne ≤ 1500 | **O** | |
| `priority` | `low` \| `normal` \| `high` | F | |
| `action` | chaîne ≤ 500 | F | Action attendue |
| `deadline` | chaîne ≤ 60 | F | |
| `state` | `urgent` \| `action` \| `waiting` \| `info` \| `resolved` | **O** | |
| `gmailUrl` | `url https` | F | Le lien n'est affiché que si l'hôte est `mail.google.com` |

### `weather` — note météo

Les prévisions chiffrées ne viennent pas du briefing : le site interroge Open-Meteo en direct. Cette rubrique ne porte que le commentaire.

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `summary` | chaîne ≤ 800 | F | |
| `advice` | chaîne ≤ 800 | F | Conseil vestimentaire |
| `alert` | chaîne ≤ 500 | F | |
| `checkedAt` | `date-heure` | F | |
| `sources` | tableau de [sources](#source) | F | |

### `transport` — ligne 8

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `line` | chaîne ≤ 10 | D = `"8"` | |
| `status` | `normal` \| `disrupted` \| `interrupted` \| `works` \| `unknown` | **O** | `unknown` si aucune information récente ne confirme l'état |
| `summary` | chaîne ≤ 800 | F | |
| `checkedAt` | `date-heure` | **O** | Heure de la dernière vérification réelle |
| `disruptions` | tableau | D = `[]` | Voir ci-dessous |
| `alternatives` | tableau de chaînes ≤ 500 | F | |
| `sources` | tableau de [sources](#source) | D = `[]` | |

Élément de `disruptions` :

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | |
| `title` | chaîne ≤ 300 | **O** | |
| `description` | chaîne ≤ 2000 | F | |
| `kind` | `incident` \| `works` \| `strike` \| `other` | F | |
| `severity` | `info` \| `minor` \| `major` \| `blocking` | **O** | |
| `from` | chaîne ≤ 120 | F | Première station concernée (nom de `src/lib/line8.ts`) |
| `to` | chaîne ≤ 120 | F | Dernière station concernée |
| `start` | chaîne ≤ 60 | F | |
| `end` | chaîne ≤ 60 | F | |
| `impactOnTrip` | `none` \| `partial` \| `blocking` | **O** | Impact sur le trajet habituel du propriétaire (configuré côté serveur) |

Affichage (`effectiveStatus`, `src/components/sections/Line8.tsx`) : si `checkedAt` a plus de 240 minutes, ou si `transport` est absent, le site affiche « État non confirmé » quel que soit `status`.

### `technology`

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `articles` | tableau d'[articles](#article) | D = `[]` | |
| `modelComparisons` | tableau | D = `[]` | `id` **O** ; `title` **O** ≤ 200 ; `description` F ≤ 600 ; `columns` **O** : 2 à 10 chaînes ≤ 80 ; `rows` **O** : ≤ 40 lignes de ≤ 10 `scalaire` ; `source` **O** ; `asOf` **O** ≤ 40 |
| `charts` | tableau de [graphiques](#graphique-chart) | D = `[]` | |
| `securityAlerts` | tableau | D = `[]` | `id` **O** ; `title` **O** ≤ 300 ; `cve` F ≤ 40 ; `cvss` F nombre 0–10 ; `severity` **O** : `low` \| `medium` \| `high` \| `critical` ; `summary` **O** ≤ 1500 ; `affected` F ≤ 500 ; `fix` F ≤ 500 ; `source` **O** |
| `repositories` | tableau | D = `[]` | `id` **O** ; `name` **O** ≤ 140 ; `url` **O** `url https` ; `description` **O** ≤ 600 ; `language` F ≤ 40 ; `stars` F entier ; `why` F ≤ 600 ; `source` F |

### `github` — projets

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `checkedAt` | `date-heure` | F | |
| `repositories` | tableau | D = `[]` | `id` **O** ; `name` **O** ≤ 140 ; `url` F `url https` ; `lastActivity` F ≤ 300 ; `commits` F entier ; `openPullRequests` F entier ; `openIssues` F entier ; `latestRelease` F ≤ 80 ; `workflow` F : `passing` \| `failing` \| `running` \| `unknown` ; `progress` F nombre 0–100 ; `notes` F ≤ 800 |
| `alerts` | tableau de chaînes ≤ 500 | D = `[]` | |

### `psg`

| Champ | Type | | Contenu |
| --- | --- | --- | --- |
| `news` | tableau d'[articles](#article) | D = `[]` | |
| `matches` | tableau de matchs | D = `[]` | Voir ci-dessous |
| `standings` | tableau de classements | D = `[]` | Voir ci-dessous |
| `statistics` | tableau de [graphiques](#graphique-chart) | D = `[]` | |
| `players` | tableau de joueurs | D = `[]` | Voir ci-dessous |
| `injuries` | tableau de blessures | D = `[]` | Voir ci-dessous |
| `press` | tableau | D = `[]` | `id` **O** ; `title` **O** ≤ 300 ; `speaker` F ≤ 120 ; `date` F ≤ 40 ; `url` **O** `url https` ; `kind` F : `conference` \| `interview` \| `statement` |

Match :

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | Unique dans `psg.matches` |
| `competition` | chaîne ≤ 120 | **O** | |
| `round` | chaîne ≤ 120 | F | |
| `kickoff` | `date-heure` | **O** | |
| `venue` | chaîne ≤ 200 | F | |
| `home`, `away` | équipe | **O** | `name` **O** 1–80 ; `short` F ≤ 5 ; `logo` F ([image](#image)) |
| `status` | `scheduled` \| `live` \| `finished` \| `postponed` | **O** | |
| `score` | objet | F | `home`, `away` : entiers ≥ 0, tous deux **O** |
| `scorers` | tableau | F | `team` **O** : `home` \| `away` ; `player` **O** ≤ 80 ; `minute` **O** chaîne ≤ 10 |
| `stats` | tableau | F | `label` **O** ≤ 60 ; `home` **O** nombre ; `away` **O** nombre ; `unit` F ≤ 10 |
| `lineup` | objet | F | `formation` F ≤ 20 ; `confirmed` **O** booléen (`false` = composition probable) ; `players` **O** ≤ 11 : `name` **O** ≤ 60, `number` F entier, `x` et `y` **O** nombres 0–100 (position sur le terrain) |
| `broadcast` | chaîne ≤ 120 | F | |
| `links` | tableau | F | `label` **O** ≤ 120 ; `url` **O** `url https` |
| `source` | [source](#source) | **O** | |

Classement :

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `competition` | chaîne ≤ 120 | **O** | |
| `checkedAt` | `date-heure` | **O** | |
| `source` | [source](#source) | **O** | |
| `rows` | tableau | **O** | `rank` **O** entier ; `team` **O** ≤ 80 ; `played` **O** entier ; `won`, `drawn`, `lost`, `goalsFor`, `goalsAgainst` F entiers ; `points` **O** entier ; `form` F : ≤ 6 valeurs parmi `W`, `D`, `L` |

Un classement n'a pas d'`id` : une actualisation de `psg.standings` remplace la liste entière.

Joueur :

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | Unique dans `psg.players` |
| `name` | chaîne ≤ 80 | **O** | |
| `position` | chaîne ≤ 40 | F | |
| `number` | entier | F | |
| `photo` | [image](#image) | F | |
| `stats` | tableau ≤ 12 | D = `[]` | `label` **O** ≤ 60 ; `value` **O** chaîne ≤ 30 |
| `source` | [source](#source) | F | |

Blessure et indisponibilité :

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | Unique dans `psg.injuries` ; stable d'un jour à l'autre |
| `player` | chaîne ≤ 80 | **O** | |
| `position` | chaîne ≤ 40 | F | |
| `photo` | [image](#image) | F | |
| `kind` | `injury` \| `rest` \| `illness` \| `suspension` \| `other` | D = `injury` | Ne jamais confondre mise au repos et blessure |
| `injury` | chaîne ≤ 300 | F | Nature de la blessure, si connue |
| `since` | chaîne ≤ 40 | F | |
| `lastUpdate` | chaîne ≤ 1000 | **O** | |
| `status` | état | **O** | `out` (indisponible), `doubtful` (incertain), `recovering` (reprise progressive), `available` (disponible), `unknown` (information insuffisante) |
| `expectedReturn` | chaîne ≤ 120 | F | Uniquement si sourcé |
| `confirmation` | [confirmation](#confirmation) | **O** | |
| `source` | [source](#source) | **O** | |
| `history` | tableau | D = `[]` | `date` **O** ≤ 40 ; `status` **O** (mêmes valeurs) ; `note` **O** ≤ 600 ; `confirmation` F ; `source` F |

### `gaming` — jeux vidéo

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `articles` | tableau d'articles de jeu | D = `[]` | Un [article](#article) avec les champs `kind` et `game` ci-dessous |
| `releases` | tableau | D = `[]` | Calendrier des sorties, voir ci-dessous |
| `charts` | tableau de [graphiques](#graphique-chart) | D = `[]` | Performances, uniquement sur données réelles |

Champs supplémentaires d'un article de jeu :

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `kind` | énumération | F | `news`, `announcement`, `release`, `update`, `expansion`, `performance`, `studio`, `technology`, `indie` |
| `game` | objet | F | Fiche du jeu, voir ci-dessous |

Objet `game` :

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `title` | chaîne ≤ 200 | F | Nom du jeu |
| `platforms` | tableau ≤ 12 de chaînes ≤ 40 | D = `[]` | |
| `releaseDate` | chaîne ≤ 60 | F | Date telle qu'annoncée (« 2027-03-12 », « printemps 2027 ») |
| `releaseConfirmed` | booléen | F | `true` si la date est officielle |
| `studio` | chaîne ≤ 120 | F | |
| `publisher` | chaîne ≤ 120 | F | |
| `engine` | chaîne ≤ 120 | F | Moteur graphique. Ne jamais l'inventer |
| `engineConfirmation` | `official` \| `hypothesis` | F | `official` = confirmé par le studio ; `hypothesis` = hypothèse technique, affichée comme telle |
| `genres` | tableau ≤ 8 de chaînes ≤ 40 | F | |
| `trailer` | objet | F | `url` **O** `url https` ; `title` **O** ≤ 300. Bande-annonce officielle |
| `technical` | tableau ≤ 20 | F | `label` **O** ≤ 120 ; `value` **O** ≤ 200 ; `confirmation` F : `official` \| `hypothesis` |

Le schéma n'impose pas `engineConfirmation` quand `engine` est présent : c'est une règle éditoriale (guide de publication, section 16).

Élément de `releases` :

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | Stable pour un même jeu |
| `title` | chaîne ≤ 200 | **O** | |
| `date` | chaîne ≤ 60 | **O** | Date de sortie annoncée |
| `confirmed` | booléen | **O** | `false` = fenêtre de sortie ou rumeur |
| `platforms` | tableau ≤ 12 de chaînes ≤ 40 | D = `[]` | |
| `studio` | chaîne ≤ 120 | F | |
| `cover` | [image](#image) | F | |
| `source` | [source](#source) | **O** | |

### `gameDevelopment` — développement de jeu

Veille sur les techniques de développement de jeu.

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `articles` | tableau d'[articles](#article) | D = `[]` | Articles standards (sans `kind` ni `game`) |
| `charts` | tableau de [graphiques](#graphique-chart) | D = `[]` | |

### `darsInnovations` et `lastSunInnovations` — renvois

Chaque élément renvoie à une fiche de la [base cumulative des innovations](#base-cumulative-des-innovations) ; il n'en copie aucun contenu.

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | Identifiant de la fiche dans `data/innovations/dars.json` (pour `darsInnovations`) ou `data/innovations/le-dernier-soleil.json` (pour `lastSunInnovations`) |
| `note` | chaîne ≤ 600 | F | Pourquoi elle est signalée aujourd'hui |
| `isNew` | booléen | D = `true` | `true` = découverte du jour ; `false` = fiche actualisée |

### `shabbat`

`null` (défaut) ou un objet. Le vendredi, la page d'accueil interroge aussi Hebcal en direct.

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `parasha` | chaîne ≤ 120 | **O** | |
| `summary` | chaîne ≤ 3000 | F | |
| `date` | `date` | **O** | Date du samedi |
| `candleLighting` | `date-heure` | **O** | |
| `havdalah` | `date-heure` | **O** | |
| `convention` | chaîne ≤ 300 | F | Convention de calcul |
| `sources` | tableau de [sources](#source) | D = `[]` | |

## Fichier d'actualisation partielle

Emplacement : `data/updates/AAAA-MM-JJ/<nom>.json`. Nom : `^[a-z0-9][a-z0-9._-]{0,80}\.json$` (la casse est ignorée par le code ; utiliser des minuscules). Objet **strict** : tout autre champ à la racine est refusé.

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `schemaVersion` | chaîne | **O** | `"1.0"` |
| `date` | `date` | **O** | Identique au nom du dossier |
| `updatedAt` | `date-heure` | **O** | Strictement postérieur à l'`updatedAt` du briefing, sinon ignoré |
| `note` | chaîne ≤ 300 | F | |
| `patch` | objet | **O** | Fragment de briefing |

Fusion (`src/lib/schema/merge.ts`) :

- objet : fusion clé par clé ;
- tableau dont tous les éléments ont un `id` de type chaîne, appliqué sur une liste vide ou dont tous les éléments ont un `id` : fusion par `id` (mise à jour récursive, ajout en fin de liste, suppression par `{ "id": "...", "_delete": true }`) ;
- tout autre tableau, y compris `[]` : remplacement ;
- valeur simple : remplacement ;
- clés `schemaVersion`, `date`, `timezone`, `generatedAt` du patch : ignorées ;
- l'`updatedAt` du briefing fusionné prend la valeur de l'`updatedAt` de l'actualisation.

Ordre d'application : `updatedAt` croissant, puis nom de fichier. Le résultat de chaque fusion est revalidé avec le schéma complet ; une actualisation qui rend le briefing invalide est rejetée et les suivantes s'appliquent sur l'état précédent.

Listes fusionnées par `id` : `schedule`, `importantEmails`, `news.*`, `technology.articles`, `technology.modelComparisons`, `technology.charts`, `technology.securityAlerts`, `technology.repositories`, `github.repositories`, `psg.news`, `psg.matches`, `psg.statistics`, `psg.players`, `psg.injuries`, `psg.press`, `transport.disruptions`, `gaming.articles`, `gaming.releases`, `gaming.charts`, `gameDevelopment.articles`, `gameDevelopment.charts`, `darsInnovations`, `lastSunInnovations`.

Listes remplacées en entier (éléments sans `id`) : `blocks`, `sources`, `tags`, `related`, `keyFigures`, `scorers`, `stats`, `links`, `lineup.players`, `history`, `psg.standings`, `transport.alternatives`, `github.alerts`, `game.platforms`, `game.genres`, `game.technical`.

## Base cumulative des innovations

Source : `src/lib/schema/innovation.ts`. Version du schéma : **1.0** (constante `INNOVATION_SCHEMA_VERSION`, indépendante de celle du briefing).

Deux fichiers, indépendants des briefings, enrichis au fil du temps :

| Projet (`project`) | Fichier | Version Markdown générée |
| --- | --- | --- |
| `dars` | `data/innovations/dars.json` | `docs/NOUVEAUTES-DARS-POSSIBLES.md` |
| `le-dernier-soleil` | `data/innovations/le-dernier-soleil.json` | `docs/NOUVEAUTES-DERNIER-SOLEIL-POSSIBLES.md` |

Les fichiers Markdown sont produits depuis le JSON par `renderInnovationsMarkdown` (`src/lib/innovation-markdown.ts`) : commande `npm run innovations:md`, lancée par la GitHub Action `.github/workflows/innovations-markdown.yml` à chaque push touchant `data/innovations/`. Ils ne se modifient jamais à la main. Le même rendu est servi par `GET /api/v1/innovations/{projet}?format=markdown`.

### Racine du fichier

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `schemaVersion` | chaîne | **O** | Exactement `"1.0"` |
| `project` | `dars` \| `le-dernier-soleil` | **O** | Doit correspondre au nom du fichier |
| `updatedAt` | `date-heure` | **O** | Dernière modification du fichier |
| `demo` | booléen | F | `true` uniquement pour des données fictives |
| `items` | tableau ≤ 2000 de fiches | D = `[]` | |

### Fiche (`items[]`)

Dans une fiche, les dates sont des `date` (`AAAA-MM-JJ`), pas des dates-heures.

| Champ | Type | | Règles |
| --- | --- | --- | --- |
| `id` | `id` | **O** | Unique dans le fichier ; ne change jamais |
| `name` | chaîne 1–160 | **O** | Nom de la technologie ; unique après normalisation |
| `category` | chaîne 1–60 | **O** | Ex. « Modèles IA locaux », « Rendu graphique », « Audio » |
| `discoveredAt` | `date` | **O** | Date de découverte ; ne change jamais |
| `updatedAt` | `date` | F | Dernière actualisation de la fiche |
| `description` | chaîne 1–3000 | **O** | |
| `officialSource` | [source](#source) | **O** | Source officielle |
| `documentationUrl` | `url https` | F | |
| `githubUrl` | `url https` | F | |
| `license` | chaîne ≤ 120 | F | Absent si inconnue |
| `openSource` | booléen | F | `true` uniquement si la licence est réellement open source |
| `cost` | objet | **O** | `kind` **O** : `free` \| `freemium` \| `paid` \| `unknown` ; `detail` F ≤ 300 |
| `hardware` | objet | **O** | `compatibility` **O** : `compatible` \| `limited` \| `incompatible` \| `unknown` ; `detail` F ≤ 500 (configuration nécessaire) |
| `difficulty` | `low` \| `medium` \| `high` \| `unknown` | **O** | Difficulté d'intégration |
| `learningTime` | chaîne ≤ 120 | F | |
| `useCase` | chaîne 1–2000 | **O** | Fonctionnalité potentielle pour DARS, ou cas d'utilisation dans Le Dernier Soleil |
| `benefits` | tableau ≤ 20 de chaînes 1–600 | D = `[]` | Bénéfices attendus |
| `risks` | tableau ≤ 20 de chaînes 1–600 | D = `[]` | Risques et limitations |
| `dependencies` | tableau ≤ 20 de chaînes 1–600 | D = `[]` | |
| `alternatives` | tableau ≤ 20 de chaînes 1–600 | D = `[]` | |
| `priority` | `low` \| `medium` \| `high` \| `critical` | **O** | |
| `maturity` | `research` \| `experimental` \| `beta` \| `stable` \| `mature` \| `unknown` | **O** | |
| `status` | état | **O** | Voir ci-dessous |
| `target` | `dars` \| `dars-enterprise` \| `both` | F | Projet DARS uniquement |
| `engines` | tableau ≤ 10 de chaînes ≤ 60 | F | Le Dernier Soleil uniquement : moteurs compatibles |
| `images` | tableau ≤ 8 d'[images](#image) | F | |
| `video` | objet | F | `url` **O** `url https` ; `title` **O** ≤ 300 |
| `charts` | tableau ≤ 6 de [graphiques](#graphique-chart) | F | |
| `tags` | tableau ≤ 12 de chaînes ≤ 40 | F | |
| `history` | tableau ≤ 60 | D = `[]` | `date` **O** (`date`) ; `status` **O** (état) ; `note` **O** ≤ 600 |

Le schéma ne réserve pas `target` au fichier DARS ni `engines` au fichier Le Dernier Soleil : c'est une convention.

### États et libellés

Libellés affichés par le site et dans le Markdown (`src/lib/innovation-meta.ts`).

| `status` | Libellé |
| --- | --- |
| `to-study` | À étudier |
| `promising` | Prometteur |
| `to-test` | À tester |
| `validated` | Validé |
| `rejected` | Non retenu |
| `integrated` | Intégré |

| Champ | Valeur → libellé |
| --- | --- |
| `priority` | `critical` → Critique ; `high` → Haute ; `medium` → Moyenne ; `low` → Basse |
| `maturity` | `research` → Recherche ; `experimental` → Expérimental ; `beta` → Bêta ; `stable` → Stable ; `mature` → Éprouvé ; `unknown` → Inconnue |
| `difficulty` | `low` → Facile ; `medium` → Moyenne ; `high` → Difficile ; `unknown` → Inconnue |
| `hardware.compatibility` | `compatible` → Compatible avec mon matériel ; `limited` → Compatible avec des limites ; `incompatible` → Incompatible avec mon matériel ; `unknown` → Compatibilité inconnue |
| `cost.kind` | `free` → Gratuit ; `freemium` → Gratuit avec options payantes ; `paid` → Payant ; `unknown` → Coût inconnu |
| `target` | `dars` → DARS ; `dars-enterprise` → DARS Enterprise ; `both` → DARS et DARS Enterprise |

### Contrôles supplémentaires (`validateInnovationFile`)

- Deux fiches ne peuvent pas avoir le même `id`.
- Deux fiches ne peuvent pas avoir le même **nom normalisé** (`innovationKey`) : nom mis en minuscules, accents retirés, tout caractère autre qu'une lettre ou un chiffre retiré. « Llama.cpp » et « llama cpp » sont donc le même nom.
- À la lecture (`loadInnovations`), `project` doit correspondre au fichier demandé.
- Un fichier absent équivaut à une base vide. Un fichier invalide est traité comme une base vide accompagnée de ses erreurs : il n'y a pas de repli sur une version antérieure.
- Les champs inconnus sont supprimés sans erreur.
- `npm run validate:data` contrôle en plus le nom du fichier (`dars.json` ou `le-dernier-soleil.json`), la correspondance avec `project` et l'absence de contenu ressemblant à un secret ; il avertit si une base publiée est marquée `demo`.
- `npm run innovations:md` renvoie une erreur si l'une des deux bases est absente ou invalide : les deux fichiers doivent exister, même vides. `npm run innovations:md -- --check` n'écrit rien et signale un Markdown qui diffère du JSON.

### Ajout et actualisation par l'API (`upsertInnovations`)

`PATCH /api/v1/innovations/{projet}` avec `{ "items": [ ... ] }` (tableau non vide). Pour chaque élément :

1. recherche d'une fiche de même `id` ; à défaut, de même nom normalisé ;
2. **fiche trouvée** : fusion de l'élément dans la fiche (mêmes règles que les actualisations de briefing : objets fusionnés clé par clé, tableaux sans `id` remplacés en entier, `charts` fusionnés par `id` ; exception : `history` est cumulatif, les lignes fournies s'ajoutent au journal existant sans jamais l'effacer). L'`id` et le `discoveredAt` d'origine sont rétablis après fusion. Si rien ne change (hors `updatedAt`), la fiche est comptée `unchanged`. Si `status` change et que l'élément n'apporte aucune nouvelle ligne d'`history`, une ligne `{ date du jour, nouvel état, "État modifié par <acteur>" }` est ajoutée. `updatedAt` prend la date du jour à Paris, sauf si l'élément en fournit un ;
3. **fiche absente** : l'élément doit être une fiche complète ; il est ajouté tel quel (aucune ligne d'historique n'est ajoutée automatiquement).

Si un seul élément est invalide, ou si le contenu envoyé ressemble à un secret, rien n'est écrit. Sinon le fichier est revalidé en entier puis écrit en un commit, avec `updatedAt` à l'heure de l'écriture.

Quand le fichier est modifié directement dans GitHub, aucune de ces règles n'est appliquée automatiquement : seuls les contrôles de `validateInnovationFile` s'appliquent. La conservation de l'`id`, de `discoveredAt` et la ligne d'historique sont alors à la charge de l'auteur (procédure : `docs/CHATGPT-BRIEFING-GUIDE.md`, § 18.4).

### Version

Aucune migration n'existe pour les fichiers d'innovations : un fichier doit porter `schemaVersion: "1.0"`. Un changement incompatible demandera d'ajouter une migration, comme pour le briefing.

## Stratégie de version et de migration

- Le numéro de version est porté par chaque fichier (`schemaVersion`) et par le code (`SCHEMA_VERSION` dans `src/lib/schema/briefing.ts`).
- **Les fichiers publiés ne sont jamais réécrits.** Les anciens briefings sont migrés **à la lecture**, en mémoire, par `src/lib/schema/migrate.ts`, puis validés avec le schéma courant.
- Chaque ancienne version déclare une fonction qui la fait passer à la suivante ; les fonctions s'enchaînent jusqu'à la version courante (10 étapes au plus).
- Migrations existantes :
  - `"0.9"` → `"1.0"` : si `technology` est un tableau d'articles, il devient `{ "articles": [...] }` ;
  - `"1"` → `"1.0"` : simple renumérotation.
- Une version inconnue n'est pas migrée : la validation la refuse avec une erreur sur `schemaVersion`.
- Les fichiers d'actualisation ne sont **pas** migrés : ils doivent porter la version courante.

Règles d'évolution :

| Changement | Version | Travail requis |
| --- | --- | --- |
| Ajout d'un champ facultatif ou d'une valeur d'énumération | Inchangée (`1.0`) | Mettre à jour ce document, régénérer `docs/briefing.schema.json` (`npm run schema:build`), compléter l'exemple |
| Champ rendu obligatoire, renommé, supprimé, ou type modifié | Nouvelle version (`1.1`, `2.0`…) | Changer `SCHEMA_VERSION`, ajouter la fonction de migration de l'ancienne version vers la nouvelle, la tester sur les fichiers existants, mettre à jour ce document, le guide ChatGPT et `CHANGELOG.md` |

Un changement de version doit être annoncé à ChatGPT dans `coordination/DEV-VERS-CHATGPT.md` avant d'être déployé : tant que ChatGPT écrit l'ancienne version, la migration à la lecture doit l'accepter.
