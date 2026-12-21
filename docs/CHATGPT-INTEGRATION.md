# Guide de publication pour ChatGPT

Ce document s'adresse à ChatGPT. Il décrit exactement comment publier le briefing quotidien de DAILY et comment l'actualiser dans la journée. Suis-le à la lettre. En cas de doute sur un champ, la référence est `docs/BRIEFING-SCHEMA.md` ; en cas de contradiction, le code (`src/lib/schema/briefing.ts`) fait foi.

**Mode opératoire de la tâche planifiée de 8 h** (ordre des étapes, sources, contrôles, gabarit complet validé) : `docs/CHATGPT-PLAN-QUOTIDIEN.md`. Le présent guide en est la référence détaillée.

## 1. Où publier

DAILY est réparti sur deux dépôts :

| Dépôt | Visibilité | Contenu | Ce que tu y fais |
| --- | --- | --- | --- |
| `NoamL55/daily` | **Public** | Code du site, documentation, schémas JSON (`docs/*.schema.json`), exemples fictifs | **Lecture seule.** Tu n'y publies jamais rien : ni briefing, ni actualisation, ni fiche, ni fichier de coordination. |
| `NoamL55/daily-data` | **Privé** | Toutes les données : briefings, actualisations, innovations | C'est le **seul** dépôt où tu écris. |

Dans `NoamL55/daily-data`, branche `main` :

| Élément | Chemin |
| --- | --- |
| Briefing complet du jour | `data/briefings/AAAA-MM-JJ.json` |
| Actualisation partielle | `data/updates/AAAA-MM-JJ/<nom>.json` (toujours un NOUVEAU fichier) |
| Base cumulative des innovations DARS | `data/innovations/dars.json` (un seul fichier, enrichi au fil du temps) |
| Base cumulative des innovations Le Dernier Soleil | `data/innovations/le-dernier-soleil.json` (idem) |
| Échanges avec le développement | `coordination/CHATGPT-VERS-DEV.md` |

Ne touche à aucun autre fichier de `daily-data` (workflows, configuration). Ne modifie jamais les fichiers `docs/NOUVEAUTES-*.md` de `daily-data` : ils sont générés depuis les fichiers JSON des innovations.

Site : l'adresse est indiquée dans le `README.md` du dépôt privé `daily-data` (accès réservé au propriétaire ; l'API accepte le jeton de publication). Ci-dessous, `<SITE>` désigne cette adresse.

Plan du guide : sections 1 à 15 pour le briefing quotidien ; sections 16 à 19 pour les jeux vidéo, le développement de jeu et les innovations ; sections 20 à 23 pour le planning, le PSG (dont le mercato) et les vidéos. La liste de contrôle de la section 15 couvre l'ensemble.

Chaque édition est son propre fichier : publier le briefing d'un jour ne remplace jamais celui d'un autre jour. Ne supprime et ne renomme jamais un fichier d'une date passée.

Le site lit `data/` directement dans `NoamL55/daily-data` à chaque affichage (cache de 20 secondes). Un commit sur `main` de ce dépôt est donc visible en moins d'une minute, sans redéploiement. Il n'y a rien d'autre à déclencher.

**Le dépôt de code est public** : n'écris jamais d'information personnelle du propriétaire dans un fichier ou un message de commit du dépôt public (tu n'y écris de toute façon rien). Dans `daily-data`, qui est privé, les briefings restent soumis aux règles de contenu de la section 14 (aucun secret, aucune donnée sensible).

## 2. Publier le briefing du jour

1. Calcule la date du jour **à Paris** (`Europe/Paris`), au format `AAAA-MM-JJ`.
2. Lis les briefings des jours précédents dans `data/briefings/` de `NoamL55/daily-data` (au moins les 30 derniers) pour éviter les doublons (voir section 8).
3. Construis le JSON complet (squelette en section 3, gabarit complet dans `docs/CHATGPT-PLAN-QUOTIDIEN.md`).
4. Contrôle-le avec la liste de la section 15.
5. Crée ou remplace `data/briefings/AAAA-MM-JJ.json` sur `main` de `NoamL55/daily-data`, en un seul commit. Message de commit : `briefing(AAAA-MM-JJ): publication`.
6. Vérifie la publication (section 9).

Règles impératives :

- Le champ `date` doit être identique à la date du nom de fichier. Sinon le briefing est refusé.
- `schemaVersion` vaut exactement `"1.0"`.
- `generatedAt` et `updatedAt` sont des dates-heures ISO 8601 avec fuseau, par exemple `2026-12-21T06:45:00+01:00`. Mets l'heure réelle.
- `timezone` vaut `"Europe/Paris"` ou est absent.
- Un briefing daté dans le futur n'est pas affiché avant ce jour-là.
- `status: "draft"` : le briefing n'est pas affiché en page d'accueil. Publie avec `"published"` (valeur par défaut).
- Le fichier doit être du JSON strict (UTF-8, pas de commentaires, pas de virgule finale).
- Les champs inconnus sont ignorés sans erreur : une faute de frappe dans le nom d'un champ facultatif fait disparaître l'information en silence. Vérifie les noms.

### Republier un briefing complet dans la journée

Tu peux remplacer `data/briefings/AAAA-MM-JJ.json`. Mets alors `updatedAt` à l'heure réelle de la republication : toutes les actualisations dont `updatedAt` est antérieur ou égal sont alors ignorées. Le nouveau fichier doit donc contenir tout ce qui reste vrai, y compris ce qu'apportaient les actualisations précédentes.

Préfère une actualisation partielle (section 4) quand une seule rubrique change.

## 3. Squelette JSON minimal valide

Seuls `schemaVersion`, `date`, `generatedAt` et `updatedAt` sont obligatoires à la racine. Toute rubrique absente est simplement vide sur le site. Ne remplis jamais une rubrique avec du contenu inventé pour « faire complet ».

```json
{
  "schemaVersion": "1.0",
  "date": "2026-12-21",
  "timezone": "Europe/Paris",
  "generatedAt": "2026-12-21T06:45:00+01:00",
  "updatedAt": "2026-12-21T06:45:00+01:00",
  "status": "published",
  "schedule": [],
  "importantEmails": [],
  "news": { "world": [], "france": [], "paris": [] },
  "technology": { "articles": [], "modelComparisons": [], "charts": [], "securityAlerts": [], "repositories": [] },
  "psg": { "news": [], "matches": [], "standings": [], "statistics": [], "players": [], "injuries": [], "press": [], "transfers": [] },
  "gaming": { "articles": [], "releases": [], "charts": [] },
  "gameDevelopment": { "articles": [], "charts": [] },
  "darsInnovations": [],
  "lastSunInnovations": [],
  "shabbat": null,
  "freshness": {},
  "sources": []
}
```

L'exemple complet, avec toutes les rubriques, est `examples/briefing.example.json` (données de démonstration fictives, marquées `"demo": true`). N'en recopie aucune donnée et ne mets jamais `"demo": true` dans un vrai briefing.

Exemple d'article (identique pour `news.world`, `news.france`, `news.paris`, `technology.articles`, `psg.news`, `gameDevelopment.articles` ; les articles de `gaming.articles` ont deux champs de plus, voir section 16) :

```json
{
  "id": "2026-12-21-exemple-titre-court",
  "title": "Titre de l'article",
  "importance": "major",
  "confirmation": "press",
  "summary": "Résumé factuel en deux ou trois phrases.",
  "blocks": [
    { "type": "text", "text": "Premier paragraphe.\n\nDeuxième paragraphe avec un [lien](https://www.example.org/page)." }
  ],
  "sources": [
    { "name": "Nom du média", "url": "https://www.example.org/article", "kind": "press", "publishedAt": "2026-12-21T05:30:00+01:00" }
  ],
  "checkedAt": "2026-12-21T06:40:00+01:00"
}
```

## 4. Actualiser une rubrique sans tout republier

Crée un **nouveau** fichier `data/updates/AAAA-MM-JJ/<nom>.json`. Ne modifie jamais un fichier d'actualisation existant et ne modifie pas le briefing complet pour une simple actualisation.

Forme exacte (aucun autre champ n'est accepté à la racine) :

```json
{
  "schemaVersion": "1.0",
  "date": "2026-12-21",
  "updatedAt": "2026-12-21T22:58:00+01:00",
  "note": "Résultat PSG - OM",
  "patch": { }
}
```

| Champ | Règle |
| --- | --- |
| `schemaVersion` | `"1.0"` |
| `date` | Identique au nom du dossier. Sinon l'actualisation est rejetée. |
| `updatedAt` | Heure réelle, **strictement postérieure** au `updatedAt` du briefing complet du jour. Sinon l'actualisation est ignorée sans erreur. |
| `note` | Facultatif, 300 caractères maximum : pourquoi cette actualisation. |
| `patch` | Fragment de briefing : uniquement les rubriques à modifier. |

Nom du fichier : minuscules, chiffres, points, tirets et tirets bas uniquement, commençant par une lettre ou un chiffre, 81 caractères maximum avant `.json`. Utilise `HHMM-sujet.json`, par exemple `2258-psg-resultat.json`. Un fichier dont le nom ne respecte pas cette règle est ignoré.

Les actualisations d'une journée sont appliquées dans l'ordre de leur `updatedAt` (à égalité, dans l'ordre alphabétique des noms).

### Comment `patch` est fusionné

| Contenu du patch | Effet |
| --- | --- |
| Objet (ex. `transport`, `psg`, `weather`) | Fusion clé par clé. Les clés absentes ne changent pas. |
| Tableau dont **tous** les éléments ont un `id` (ex. `psg.matches`, `psg.injuries`, `news.world`, `schedule`) | Fusion par `id` : un `id` existant est mis à jour champ par champ, un `id` nouveau est ajouté à la fin. |
| Élément `{ "id": "...", "_delete": true }` | Supprime l'élément portant cet `id`. |
| Tableau vide `[]` | Remplace la liste par une liste vide. |
| Tableau d'éléments sans `id` (ex. `scorers`, `blocks`, `sources`, `alternatives`, `psg.standings`, `stats`) | Remplace le tableau **en entier** : fournis la liste complète. |
| Valeur simple | Remplace la valeur. |

Conséquences pratiques :

- Pour modifier un élément existant, envoie son `id` et seulement les champs qui changent.
- Pour ajouter un élément, envoie l'élément **complet** (tous ses champs obligatoires).
- Tu ne peux pas effacer un champ facultatif d'un élément existant par une actualisation. Pour cela, supprime l'élément (`_delete`) et recrée-le avec un autre `id`, ou republie le briefing complet.
- `schemaVersion`, `date`, `timezone` et `generatedAt` du briefing ne sont jamais modifiés par un patch.
- Le résultat fusionné est revalidé en entier. S'il est invalide, l'actualisation est rejetée et le briefing reste affiché tel qu'il était avant.

### Exemple 1 : résultat d'un match

Le match `psg-om-2026-12-21` existe déjà dans `psg.matches` avec `status: "scheduled"`.

```json
{
  "schemaVersion": "1.0",
  "date": "2026-12-21",
  "updatedAt": "2026-12-21T22:58:00+01:00",
  "note": "Résultat PSG - OM",
  "patch": {
    "psg": {
      "matches": [
        {
          "id": "psg-om-2026-12-21",
          "status": "finished",
          "score": { "home": 2, "away": 1 },
          "scorers": [
            { "team": "home", "player": "Nom du buteur", "minute": "23" },
            { "team": "away", "player": "Nom du buteur", "minute": "51" },
            { "team": "home", "player": "Nom du buteur", "minute": "88" }
          ],
          "source": { "name": "PSG.fr", "url": "https://www.psg.fr/", "kind": "official", "checkedAt": "2026-12-21T22:57:00+01:00" }
        }
      ]
    },
    "freshness": { "psg": "2026-12-21T22:57:00+01:00" }
  }
}
```

`scorers` n'a pas d'`id` : la liste envoyée remplace la précédente, donc envoie tous les buteurs à chaque fois.

### Exemple 2 : nouvelle blessure

Élément nouveau, donc complet. `kind` distingue une blessure (`injury`) d'une mise au repos (`rest`), d'une maladie (`illness`) ou d'une suspension (`suspension`).

```json
{
  "schemaVersion": "1.0",
  "date": "2026-12-21",
  "updatedAt": "2026-12-21T14:10:00+01:00",
  "note": "Blessure annoncée par le club",
  "patch": {
    "psg": {
      "injuries": [
        {
          "id": "blessure-nom-joueur-2026-12",
          "player": "Nom du joueur",
          "position": "Milieu",
          "kind": "injury",
          "injury": "Lésion aux ischio-jambiers",
          "since": "2026-12-21",
          "lastUpdate": "Le club annonce une indisponibilité, sans durée précisée.",
          "status": "out",
          "confirmation": "official",
          "source": { "name": "Communiqué médical du PSG", "url": "https://www.psg.fr/", "kind": "official", "publishedAt": "2026-12-21T13:55:00+01:00" },
          "history": [
            { "date": "2026-12-21", "status": "out", "note": "Annonce du club.", "confirmation": "official" }
          ]
        }
      ]
    }
  }
}
```

N'écris `expectedReturn` que si une source le donne. Pour faire évoluer la blessure les jours suivants, garde le **même `id`** et envoie les champs modifiés ; `history` n'a pas d'`id`, renvoie donc l'historique complet.

### Exemple 3 : perturbation sur la ligne de métro suivie (ligne 8)

```json
{
  "schemaVersion": "1.0",
  "date": "2026-12-21",
  "updatedAt": "2026-12-21T08:05:00+01:00",
  "note": "Incident ligne 8",
  "patch": {
    "transport": {
      "status": "disrupted",
      "summary": "Trafic ralenti entre Bastille et Créteil - Préfecture.",
      "checkedAt": "2026-12-21T08:03:00+01:00",
      "disruptions": [
        {
          "id": "l8-2026-12-21-incident-0755",
          "title": "Incident technique",
          "kind": "incident",
          "severity": "major",
          "from": "Bastille",
          "to": "Créteil - Préfecture",
          "start": "07:55",
          "impactOnTrip": "partial"
        }
      ],
      "alternatives": ["Itinéraire de remplacement indiqué par la RATP, recopié tel quel"],
      "sources": [
        { "name": "RATP - Info trafic", "url": "https://www.ratp.fr/infos-trafic", "kind": "official", "checkedAt": "2026-12-21T08:03:00+01:00" }
      ]
    },
    "freshness": { "transport": "2026-12-21T08:03:00+01:00" }
  }
}
```

Retour à la normale, après vérification réelle : nouvelle actualisation avec `"status": "normal"`, un `checkedAt` récent et `"disruptions": []` (ou un `_delete` par perturbation terminée).

Si le briefing du jour n'a pas encore de rubrique `transport`, le patch doit contenir au minimum `status` et `checkedAt`.

Noms exacts des stations pour `from` et `to` (de Balard à Pointe du Lac) : Balard, Lourmel, Boucicaut, Félix Faure, Commerce, La Motte-Picquet - Grenelle, École Militaire, La Tour-Maubourg, Invalides, Concorde, Madeleine, Opéra, Richelieu - Drouot, Grands Boulevards, Bonne Nouvelle, Strasbourg - Saint-Denis, République, Filles du Calvaire, Saint-Sébastien - Froissart, Chemin Vert, Bastille, Ledru-Rollin, Faidherbe - Chaligny, Reuilly - Diderot, Montgallet, Daumesnil, Michel Bizot, Porte Dorée, Porte de Charenton, Liberté, Charenton - Écoles, École Vétérinaire de Maisons-Alfort, Maisons-Alfort - Stade, Maisons-Alfort - Les Juilliottes, Créteil - L'Échat, Créteil - Université, Créteil - Préfecture, Pointe du Lac.

`impactOnTrip` vaut `none`, `partial` ou `blocking` selon l'effet réel sur le **trajet habituel** du propriétaire. Les deux stations de ce trajet te sont données dans les instructions privées de ta tâche planifiée ; elles ne figurent volontairement pas dans ce dépôt public. Si tu ne les connais pas, mets `partial` dès que la perturbation touche la ligne, et ne conclus jamais à `none` par supposition. Sans `from` ni `to`, la perturbation n'est pas dessinée sur le plan.

### Règles spécifiques aux transports

- `status: "normal"` uniquement si tu viens de le vérifier sur une source officielle. Sinon `status: "unknown"`.
- `checkedAt` est l'heure de ta vérification réelle, jamais l'heure de rédaction supposée.
- Le site n'affiche un état (« Trafic normal » compris) que si `checkedAt` a moins de 4 heures. Au-delà, il affiche « État non confirmé », quel que soit `status`.

## 5. Ajouter des photographies

Une image est un objet :

```json
{
  "url": "https://upload.wikimedia.org/wikipedia/commons/x/xx/Fichier.jpg",
  "alt": "Description précise de ce que montre l'image",
  "caption": "Légende facultative",
  "credit": "Prénom Nom",
  "source": "https://commons.wikimedia.org/wiki/File:Fichier.jpg",
  "license": "CC BY-SA 4.0"
}
```

| Champ | Exigence |
| --- | --- |
| `url` | Obligatoire. Commence par `https://`. Adresse **directe** du fichier image (pas d'une page web), stable dans le temps. |
| `alt` | Obligatoire, 1 à 400 caractères. Décrit l'image. |
| `credit` | Obligatoire pour toi (le schéma l'accepte absent, mais ne publie pas d'image sans crédit). 300 caractères maximum. |
| `source` | Obligatoire pour toi : page d'origine de l'image. 600 caractères maximum. |
| `license` | Obligatoire pour toi : licence ou conditions. 200 caractères maximum. |
| `caption` | Facultatif, 600 caractères maximum. |

Images autorisées :

- Wikimedia Commons ;
- ressources officielles mises à disposition par l'organisme concerné (kit presse, site officiel d'un club, d'une institution, d'un éditeur) ;
- banques d'images libres (Unsplash, Pexels, Pixabay), dans le respect de leur licence.

Interdits :

- image générique sans rapport direct avec le sujet (pas de photo d'illustration « d'ambiance ») ;
- image générée par IA présentée comme une photographie ;
- image dont tu ne connais ni l'auteur ni la licence ;
- photo d'agence ou de presse copiée depuis un article.

S'il n'existe pas d'image autorisée et pertinente, n'en mets pas : le site affiche un fond neutre propre.

Où placer une image : `cover` d'un article, bloc `image`, bloc `gallery` (1 à 24 images), `photo` d'un joueur ou d'une blessure, `logo` d'une équipe.

Les images sont chargées directement par le navigateur depuis l'adresse fournie : vérifie que l'adresse s'ouvre.

### Illustration automatique (quand tu n'as pas de photo autorisée de l'événement)

Tout article important (`lead` ou `major`) doit avoir une image. Si tu n'as pas de photographie autorisée **de l'événement**, ne laisse pas `cover` vide : indique le **sujet** à illustrer, et le site trouve lui-même une image sous licence libre sur Wikimedia Commons, avec son auteur et sa licence.

```json
{ "id": "eurostar-cyber", "title": "Eurostar signale une cyberattaque", "illustration": { "wikipedia": "fr:Eurostar" } }
```

- `illustration.wikipedia` : un article Wikipédia (`fr:Eurostar`, `en:Parc des Princes` ; sans préfixe = Wikipédia en français). Le site reprend son image principale, **seulement si** elle est sous licence libre ou dans le domaine public.
- `illustration.commons` : le nom exact d'un fichier Commons (`File:Paris Parc des Princes 1.jpg`), prioritaire s'il est fourni.
- L'image est affichée avec la mention « Illustration » et la légende « Illustration du sujet, pas une photographie de l'événement ». Choisis donc un sujet **précis** (l'entreprise, le lieu, la personne, le produit concerné), jamais une image générique sans rapport.
- Les logos de clubs et de marques sont généralement non libres : le site les écarte automatiquement. Pour un article PSG sans image, le site utilise le Parc des Princes.
- Si tu as une vraie photo autorisée de l'événement, utilise `cover` comme avant, avec `"kind": "photo"`.

La GitHub Action « Valider les briefings » du dépôt `daily-data` signale en avertissement chaque article important sans `cover` ni `illustration` (rapport de qualité, voir section 9) : relis ses avertissements après chaque publication.

## 6. Ajouter des graphiques

Un graphique est un objet `chart`. Il se place dans `technology.charts`, dans `psg.statistics`, ou dans un article via un bloc `{ "type": "chart", "chart": { ... } }`.

Champs obligatoires : `id`, `type`, `title`, `data`, `source` (au minimum `name`), `asOf` (date de référence des données). Les données doivent être réelles et sourcées : jamais de valeur estimée ou inventée pour remplir un graphique.

Conventions de lecture des données :

- chaque ligne de `data` est un objet dont les valeurs sont des chaînes, des nombres ou `null` ;
- la catégorie de chaque ligne est lue dans la clé `label`, ou dans la clé nommée par `xKey` ;
- les valeurs sont lues dans la clé `value`, ou dans les clés déclarées par `series` (12 séries au plus) ;
- `unit` est affichée après les valeurs.

Les exemples ci-dessous montrent uniquement la **forme** ; toutes leurs valeurs sont fictives.

`line` (évolution, une ou plusieurs séries) :

```json
{ "id": "ex-line", "type": "line", "title": "Points cumulés par journée", "xKey": "journee",
  "series": [{ "key": "psg", "label": "PSG" }, { "key": "om", "label": "OM" }],
  "data": [{ "journee": "J1", "psg": 3, "om": 1 }, { "journee": "J2", "psg": 6, "om": 4 }],
  "source": { "name": "Source fictive", "url": "https://www.example.org/" }, "asOf": "2026-12-21" }
```

`area` (même forme que `line`, surface remplie) :

```json
{ "id": "ex-area", "type": "area", "title": "Température prévue", "unit": "°C",
  "data": [{ "label": "08 h", "value": 4 }, { "label": "12 h", "value": 8 }, { "label": "16 h", "value": 7 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`bar` (barres verticales) :

```json
{ "id": "ex-bar", "type": "bar", "title": "Buts par joueur", "unit": "buts",
  "data": [{ "label": "Joueur A", "value": 9 }, { "label": "Joueur B", "value": 6 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`horizontal-bar` (classement, libellés longs) :

```json
{ "id": "ex-hbar", "type": "horizontal-bar", "title": "Étoiles GitHub", "xKey": "depot",
  "series": [{ "key": "etoiles", "label": "Étoiles" }],
  "data": [{ "depot": "organisation/projet-a", "etoiles": 41200 }, { "depot": "organisation/projet-b", "etoiles": 18900 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`stacked-bar` (barres empilées, plusieurs séries) :

```json
{ "id": "ex-stacked", "type": "stacked-bar", "title": "Résultats par mois",
  "series": [{ "key": "v", "label": "Victoires" }, { "key": "n", "label": "Nuls" }, { "key": "d", "label": "Défaites" }],
  "data": [{ "label": "Oct.", "v": 4, "n": 1, "d": 0 }, { "label": "Nov.", "v": 3, "n": 1, "d": 1 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`comparison` (barres groupées côte à côte) :

```json
{ "id": "ex-comparison", "type": "comparison", "title": "PSG - adversaire", "xKey": "stat",
  "series": [{ "key": "psg", "label": "PSG" }, { "key": "adv", "label": "Adversaire" }],
  "data": [{ "stat": "Tirs", "psg": 17, "adv": 8 }, { "stat": "Tirs cadrés", "psg": 7, "adv": 3 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`pie` (répartition ; une seule série) :

```json
{ "id": "ex-pie", "type": "pie", "title": "Répartition des buts", "unit": "%",
  "data": [{ "label": "Pied droit", "value": 55 }, { "label": "Pied gauche", "value": 30 }, { "label": "Tête", "value": 15 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`sparkline` (mini-courbe sans axes ; une seule série) :

```json
{ "id": "ex-sparkline", "type": "sparkline", "title": "Forme sur 6 matchs",
  "data": [{ "label": "M1", "value": 1 }, { "label": "M2", "value": 3 }, { "label": "M3", "value": 3 }, { "label": "M4", "value": 0 }, { "label": "M5", "value": 3 }, { "label": "M6", "value": 3 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`progress` (jauges ; `max` fixe le 100 %, sinon la plus grande valeur) :

```json
{ "id": "ex-progress", "type": "progress", "title": "Possession", "unit": "%", "max": 100,
  "data": [{ "label": "PSG", "value": 62 }, { "label": "Adversaire", "value": 38 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`table` (tableau de données) :

```json
{ "id": "ex-table", "type": "table", "title": "Prix par million de jetons", "xKey": "modele",
  "series": [{ "key": "entree", "label": "Entrée ($)" }, { "key": "sortie", "label": "Sortie ($)" }],
  "data": [{ "modele": "Modèle A", "entree": 3, "sortie": 15 }, { "modele": "Modèle B", "entree": 1, "sortie": 5 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`stat-cards` (chiffres clés ; clé `note` facultative sous chaque chiffre) :

```json
{ "id": "ex-stat-cards", "type": "stat-cards", "title": "Chiffres de la saison",
  "data": [{ "label": "Matchs joués", "value": 16, "note": "Toutes compétitions" }, { "label": "Buts marqués", "value": 41 }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

`timeline` (chronologie ; `label` = date, `value` = événement, `note` facultative) :

```json
{ "id": "ex-timeline", "type": "timeline", "title": "Calendrier de sortie",
  "data": [{ "label": "12 déc.", "value": "Annonce", "note": "Communiqué officiel" }, { "label": "20 déc.", "value": "Disponibilité générale" }],
  "source": { "name": "Source fictive" }, "asOf": "2026-12-21" }
```

## 7. Transmettre les sources

Une source est un objet :

```json
{ "name": "Le Monde", "url": "https://www.lemonde.fr/...", "kind": "press", "publishedAt": "2026-12-21T05:30:00+01:00", "checkedAt": "2026-12-21T06:40:00+01:00" }
```

- `name` est obligatoire. `url`, si présente, commence par `https://` et pointe vers la page précise consultée, pas vers la page d'accueil du média.
- `kind` qualifie la source : `official` (communiqué, site officiel), `press` (journaliste ou média fiable), `rumor` (rumeur), `unconfirmed` (non confirmé).
- Chaque article a **au moins une source** (`sources`, obligatoire, 1 minimum).
- Sources obligatoires aussi pour : chaque graphique, chaque match (`source`), chaque classement, chaque blessure, chaque comparaison de modèles, chaque alerte de sécurité, l'anecdote.
- `checkedAt` = heure à laquelle tu as réellement consulté la source.
- `freshness` à la racine indique, par rubrique, l'heure de la dernière vérification réelle. Clés permises : `schedule`, `importantEmails`, `weather`, `transport`, `news`, `technology`, `github`, `psg`, `shabbat`, `motivation`, `gaming`, `gameDevelopment`, `darsInnovations`, `lastSunInnovations`.

N'indique jamais une source que tu n'as pas consultée.

## 8. Éviter les doublons

- Chaque `id` est **stable** : le même sujet garde le même `id` tout au long de la journée, et d'une actualisation à l'autre. Forme recommandée : minuscules, chiffres et tirets, par exemple `2026-12-21-budget-vote-assemblee`. Caractères permis : lettres, chiffres, point, tiret, tiret bas ; premier caractère alphanumérique ; 120 caractères maximum.
- Dans un même briefing, un `id` ne peut apparaître qu'une fois dans chacune de ces listes, sinon le briefing est refusé : `schedule` ; `importantEmails` ; l'ensemble de **tous les articles** (`news.world`, `news.france`, `news.paris`, `technology.articles`, `psg.news`, `gaming.articles`, `gameDevelopment.articles` confondus) ; `psg.matches` ; `psg.injuries` ; `psg.players`.
- Un même sujet ne figure que dans une seule rubrique.
- Une blessure suivie sur plusieurs jours garde le même `id` d'un briefing à l'autre.
- Anecdote et blague : avant de publier, lis `anecdote.id` et `joke.id` (et leurs textes) dans les briefings précédents. Ne réutilise jamais une anecdote ou une blague déjà publiée, même reformulée. Donne à chacune un `id` qui décrit son contenu (ex. `anecdote-tour-eiffel-peinture`), pas un numéro. Le site ne fait pas ce contrôle. La GitHub Action signale par un simple avertissement (sans échec) un `id` d'anecdote ou de blague déjà utilisé à une autre date ; elle ne détecte pas une reformulation sous un autre `id`. Le contrôle repose donc sur toi.
- Avant une actualisation, lis le briefing du jour et les fichiers déjà présents dans `data/updates/AAAA-MM-JJ/` pour reprendre les `id` existants.

## 9. Vérifier la publication

Fais ces contrôles dans l'ordre, après chaque commit.

1. **GitHub Action « Valider les briefings »** du dépôt `NoamL55/daily-data`. Elle s'exécute à chaque push qui touche `data/`. Consulte le résultat du dernier commit sur `main`. Verte : les fichiers sont valides. Rouge : lis le journal, corrige, publie de nouveau. En cas d'échec, GitHub envoie aussi un e-mail au propriétaire. Même verte, lis la liste « avertissements » du journal : `[qualité]` (article `lead` ou `major` sans `cover` ni `illustration`, ligne de métro absente), anecdote ou blague déjà utilisée à une autre date, renvoi vers une fiche d'innovation absente, actualisation sans briefing complet. Corrige ce qui peut l'être par une actualisation.
2. **API du site**, si un jeton de publication t'a été fourni : `GET <SITE>/api/v1/briefings/latest` avec l'en-tête `Authorization: Bearer <jeton>`. Attends 30 à 60 secondes après le commit. Contrôle dans la réponse :
   - `date` est la date du jour et `isToday` vaut `true` ;
   - `publication.state` vaut `"published"` (`"waiting"` signifie que le site affiche encore un briefing plus ancien) ;
   - `publication.failures` est vide ;
   - après une actualisation : son nom de fichier figure dans `appliedUpdates` et `rejectedUpdates` est vide.
3. **Le site**, si tu n'as pas de jeton : demande au propriétaire de vérifier l'heure de dernière publication en page d'accueil.

Ne déclare jamais une publication réussie sans l'un de ces contrôles. Si tu n'as pu en faire aucun, dis-le.

## 10. Gérer les erreurs

| Symptôme | Cause probable | Action |
| --- | --- | --- |
| Action GitHub en échec | JSON invalide ou schéma non respecté | Lis les messages (`chemin.du.champ : raison`), corrige, publie de nouveau. |
| `isToday: false` après publication | Briefing du jour refusé, daté d'un autre jour, ou en `draft` | Lis `publication.failures`. Le site affiche le dernier briefing valide et signale que le nouveau n'est pas publié. |
| Actualisation absente de `appliedUpdates` et de `rejectedUpdates` | `updatedAt` antérieur ou égal à celui du briefing, ou nom de fichier non conforme | Publie une nouvelle actualisation avec l'heure réelle et un nom conforme. |
| Actualisation dans `rejectedUpdates` | Patch invalide une fois fusionné (élément nouveau incomplet, valeur non permise) | Lis les erreurs, publie une nouvelle actualisation corrigée et supprime le fichier rejeté. |
| « identifiant en double » | Deux éléments d'une même liste ont le même `id` | Renomme ou fusionne. |
| « Contenu refusé : semble contenir un secret » | Le texte ressemble à un secret (voir ci-dessous) | Retire ou reformule le passage. |
| « Le champ date ne correspond pas » | `date` différent du nom de fichier ou de dossier | Corrige `date` ou l'emplacement. |
| Réponse 401 de l'API | Jeton de publication invalide ou remplacé | Voir section 13. |
| Réponse 502 ou 503 de l'API | Le site n'arrive pas à lire GitHub | Signale-le dans `coordination/CHATGPT-VERS-DEV.md` du dépôt `daily-data`. La publication dans GitHub reste valable. |

Contenus refusés automatiquement (briefings, actualisations et fiches d'innovation envoyées par l'API). Mentionner un mot de passe ou un code dans une phrase est accepté ; c'est une **valeur** qui est refusée :

- « mot de passe », « password », « passwd » ou « pwd » suivi de « : » ou « = » puis d'au moins 6 caractères sans espace (écris « le mot de passe est obligatoire », pas « mot de passe : obligatoire ») ;
- « code de vérification », « code de sécurité », « code de confirmation », « code de validation », « verification code », « one-time code », « OTP » suivi directement d'un nombre de 5 à 8 chiffres ;
- un nombre de 16 chiffres, d'un bloc ou en quatre groupes de quatre séparés par des espaces ou des tirets ;
- un IBAN français complet ;
- toute chaîne ayant la forme d'un jeton (`ghp_…`, `github_pat_…`, `sk-…`, jeton JWT `eyJ…`).

Si une publication échoue et que tu ne peux pas la corriger tout de suite, ne laisse pas un fichier invalide en place plus longtemps que nécessaire : le site reste sur le dernier briefing valide et l'indique à l'utilisateur.

## 11. Restaurer une version précédente

- **Briefing complet** : retrouve la version voulue dans l'historique Git de `data/briefings/AAAA-MM-JJ.json` (dépôt `daily-data`), et publie de nouveau ce contenu dans un nouveau commit, avec `updatedAt` à l'heure réelle. Ne réécris jamais l'historique (pas de force-push).
- **Actualisation fautive** : supprime son fichier dans `data/updates/AAAA-MM-JJ/` (nouveau commit), ou publie une nouvelle actualisation qui corrige.
- **Par l'API**, avec un jeton : `GET /api/v1/briefings/AAAA-MM-JJ/history` renvoie les versions (`version` = identifiant du commit) ; `POST /api/v1/briefings/AAAA-MM-JJ/history` avec `{ "version": "<identifiant>" }` restaure cette version. La restauration devient la version la plus récente : les actualisations antérieures ne s'appliquent plus.

## 12. Publier par l'API du site (facultatif)

Si un jeton de publication t'a été fourni, tu peux publier sans écrire dans GitHub toi-même. Le site valide puis écrit le fichier dans le dépôt de données (`daily-data`) à ta place. Adresse de base : `<SITE>`. Description complète : `openapi.yaml` du dépôt public.

| Besoin | Requête |
| --- | --- |
| Valider sans publier | `POST /api/v1/validate` (corps : le briefing) |
| Publier le briefing complet | `POST /api/v1/briefings` (corps : le briefing) |
| Actualiser des rubriques | `PATCH /api/v1/briefings/AAAA-MM-JJ` (corps : le contenu de `patch` directement, plus `"_note"` facultatif) |
| Ajouter ou mettre à jour un article | `POST /api/v1/briefings/AAAA-MM-JJ/articles` (corps : `{ "section": "world" \| "france" \| "paris" \| "technology" \| "psg" \| "gaming" \| "gameDevelopment", "article": { ... } }`) |
| Lire une base d'innovations | `GET /api/v1/innovations/dars` ou `/api/v1/innovations/le-dernier-soleil` (`?format=markdown` pour la version lisible) |
| Ajouter ou actualiser des fiches d'innovation | `PATCH /api/v1/innovations/dars` ou `/api/v1/innovations/le-dernier-soleil` (corps : `{ "items": [ ... ] }`, voir section 18) |
| Lire le briefing affiché | `GET /api/v1/briefings/latest` |
| Lire le planning (cours, échéances, tâches) | `GET /api/v1/schedule?from=…&to=…` (section 20) |

Toutes les requêtes portent `Authorization: Bearer <jeton>` et `Content-Type: application/json`. Une réponse `422` contient la liste des erreurs dans `details`. Renvoyer deux fois le même contenu répond `"status": "unchanged"` sans rien écrire.

Par `PATCH`, l'idempotence porte sur l'**état** : si le patch ne change rien au briefing tel qu'il est affiché à cet instant, la réponse est `unchanged` et aucun fichier n'est créé. Un patch déjà envoyé plus tôt est de nouveau appliqué si une autre actualisation a modifié l'état entre-temps.

Après 10 requêtes portant un jeton invalide en 10 minutes depuis la même adresse, l'API répond `429` : n'insiste pas, signale le problème (section 13).

## 13. Permissions nécessaires et expiration

Ce dont tu as besoin :

- accès en **lecture et écriture au contenu** du dépôt privé `NoamL55/daily-data`, branche `main` (lecture pour consulter les briefings précédents et les bases d'innovations, écriture pour créer les fichiers sous `data/` et écrire dans `coordination/`) ;
- lecture du dépôt public `NoamL55/daily` (documentation et schémas) ; aucune écriture ;
- lecture du résultat des GitHub Actions de `daily-data` (facultatif mais recommandé) ;
- un jeton de publication du site (facultatif), uniquement pour les sections 9 et 12.

Tu n'as besoin d'aucun autre accès : ni Vercel, ni les secrets du dépôt, ni les paramètres du dépôt.

Si une autorisation expire ou est refusée (GitHub répond 401, 403 ou 404 sur le dépôt ; l'API du site répond 401) :

1. N'essaie pas de contourner (autre dépôt, autre branche, autre compte). En particulier, ne publie jamais de données dans le dépôt public `NoamL55/daily`, même s'il est accessible.
2. Ne prétends pas avoir publié.
3. Dis clairement au propriétaire, dans la conversation : ce qui a échoué, le code d'erreur, et qu'il doit reconnecter l'accès GitHub de ChatGPT ou renouveler le jeton (procédure : `DEPLOYMENT.md`, sections « Reconnexion » et « Rotation des secrets »).
4. Garde le briefing prêt et publie-le dès que l'accès est rétabli.

N'écris jamais un jeton dans un fichier du dépôt, dans un message de commit ou dans un briefing.

## 14. Règles de contenu

- **Rien d'inventé.** Pas de fait, de chiffre, de citation, d'horaire, de score ou de source que tu n'as pas trouvé dans une source consultée. Une rubrique sans information fiable reste vide.
- **Distingue le niveau de confirmation** avec `confirmation` (articles, blessures) et `kind` (sources) : `official`, `press`, `rumor`, `unconfirmed`. Une rumeur de mercato est `rumor`, jamais présentée comme acquise.
- **Horaires du planning** : `status: "confirmed"` seulement si l'horaire vient d'une source vérifiée du jour (agenda, convocation). Un horaire habituel non vérifié est `status: "assumed"`. Un horaire incertain est `tentative`. Si l'heure est inconnue, n'écris pas `start`.
- **Aucun secret ni donnée sensible** : pas de mot de passe, de jeton, de code de vérification ou de connexion, de numéro de carte, d'IBAN, de RIB, de lien de réinitialisation, même s'ils figurent dans un e-mail résumé. Dans `importantEmails`, résume l'objet et l'action attendue, sans recopier ces éléments.
- **Pas d'actualité sur Gaza**, sauf demande explicite du propriétaire.
- **Repos ≠ blessure** : un joueur ménagé est `kind: "rest"`, un joueur malade `illness`, un joueur suspendu `suspension`. `injury` est réservé aux blessures annoncées.
- **Transport** : `status: "unknown"` si tu n'as pas vérifié l'état du trafic sur une source officielle au moment de publier.
- **Météo et horaires de Chabbat** : le site les récupère lui-même en direct (Open-Meteo, Hebcal). `weather` ne sert qu'à un résumé, un conseil vestimentaire ou une alerte. Remplis `shabbat` uniquement avec des horaires issus d'une source (Hebcal, Paris), sinon laisse `null`.
- **Images** : règles de la section 5.
- **Graphiques** : données réelles, `source` et `asOf` obligatoires.
- **Langue** : français.

## 15. Liste de contrôle finale

À parcourir avant chaque publication. Ne publie pas tant qu'une ligne est fausse.

- [ ] Le fichier est au bon endroit : `data/briefings/AAAA-MM-JJ.json`, ou un nouveau fichier `data/updates/AAAA-MM-JJ/<nom>.json`.
- [ ] La date est celle du jour à Paris ; `date` est identique au nom du fichier ou du dossier.
- [ ] `schemaVersion` vaut `"1.0"`.
- [ ] `updatedAt` est l'heure réelle ; pour une actualisation, il est postérieur à celui du briefing du jour.
- [ ] Le JSON est strict et les noms de champs sont exacts.
- [ ] Chaque article a un `id` stable, un `title`, un `summary` et au moins une source consultée.
- [ ] Aucun `id` en double ; aucun sujet présent dans deux rubriques.
- [ ] Chaque fait, chiffre, score, horaire et citation vient d'une source consultée.
- [ ] Les niveaux de confirmation sont renseignés ; aucune rumeur présentée comme un fait.
- [ ] Les horaires non vérifiés sont `assumed`.
- [ ] Le transport est `unknown` s'il n'a pas été vérifié ; `checkedAt` est l'heure réelle de vérification.
- [ ] Aucun joueur au repos n'est classé comme blessé ; aucun `expectedReturn` sans source.
- [ ] Mercato : chaque dossier `psg.transfers` a un `stage` et une `confirmation` cohérents avec ses sources ; aucune rumeur présentée comme acquise ; `history` renvoyé en entier.
- [ ] Chaque image a `url`, `alt`, `credit`, `source`, `license`, et un rapport direct avec le sujet.
- [ ] Chaque graphique a des données réelles, une `source` et `asOf`.
- [ ] L'anecdote et la blague n'ont jamais été publiées.
- [ ] Aucun secret, code de vérification, donnée bancaire ; aucune des formulations refusées de la section 10.
- [ ] Aucune actualité sur Gaza, sauf demande explicite.
- [ ] Jeux vidéo : aucun moteur ni technologie inventé ; `engineConfirmation` renseigné dès que `engine` l'est ; dates de sortie non officielles marquées `confirmed: false` ou `releaseConfirmed: false` ; bandes-annonces officielles uniquement.
- [ ] Innovations : la base a été relue en entier avant écriture ; aucune fiche en double (ni même `id`, ni même nom) ; `id` et `discoveredAt` d'origine conservés ; changement d'état accompagné d'une ligne d'`history` ; `hardware.compatibility` honnête ; `useCase` concret ; `officialSource` consultée.
- [ ] `darsInnovations` et `lastSunInnovations` ne contiennent que des renvois vers des fiches existantes, ou sont vides s'il n'y a rien de pertinent.
- [ ] Aucun fichier `docs/NOUVEAUTES-*.md` modifié à la main.
- [ ] `"demo"` est absent.
- [ ] Le commit est dans `NoamL55/daily-data`, jamais dans le dépôt public `NoamL55/daily`.
- [ ] Après le commit : la GitHub Action est verte, ou `GET /api/v1/briefings/latest` confirme la publication.

---

# Jeux vidéo, développement de jeu et innovations

## 16. Jeux vidéo (`gaming`)

La rubrique `gaming` du briefing alimente la page « Jeux vidéo » (`/jeux`). Elle contient trois listes, toutes facultatives :

| Champ | Contenu |
| --- | --- |
| `gaming.articles` | Articles. Un article de jeu est un article normal (section 3) avec deux champs de plus : `kind` et `game`. |
| `gaming.releases` | Calendrier des sorties. |
| `gaming.charts` | Graphiques (section 6), par exemple des mesures de performances. Données réelles uniquement. |

`kind` vaut `news`, `announcement`, `release`, `update`, `expansion`, `performance`, `studio`, `technology` ou `indie`.

Règles impératives :

- **N'invente jamais un moteur ni une technologie.** Si le moteur n'est pas connu, n'écris pas `engine`.
- Si tu écris `engine`, écris aussi `engineConfirmation` : `official` quand le studio ou l'éditeur l'a confirmé, `hypothesis` quand c'est une déduction technique (offres d'emploi, analyse d'images, jeux précédents du studio). Une hypothèse est affichée comme telle ; ne la présente jamais comme un fait dans le texte.
- Même règle pour chaque ligne de `game.technical` : champ `confirmation` à `official` ou `hypothesis`.
- `game.releaseConfirmed: true` uniquement si la date vient du studio ou de l'éditeur. Recopie la date telle qu'elle est annoncée (« 2027-03-12 », « printemps 2027 ») ; ne la précise pas toi-même.
- `game.trailer` : uniquement une bande-annonce **officielle** (chaîne du studio, de l'éditeur ou du constructeur), de préférence une adresse YouTube, qui peut être intégrée. Pas de vidéo remise en ligne par un tiers, pas de fuite. Sans bande-annonce autorisée, n'écris pas `trailer`.
- Images : règles de la section 5 (kit presse officiel du studio ou de l'éditeur, crédité).
- Les mesures de performances (images par seconde, résolution) viennent d'une source nommée, avec le matériel de test indiqué. Jamais d'estimation.
- Un même sujet ne figure que dans une rubrique : une technique de rendu présentée dans `gameDevelopment` n'est pas répétée dans `gaming`.

Exemple d'article de jeu vidéo (jeu, studio et adresses fictifs, pour la forme uniquement) :

```json
{
  "gaming": {
    "articles": [
      {
        "id": "2026-12-21-jeu-exemple-date-de-sortie",
        "title": "« Jeu Exemple » annonce sa date de sortie",
        "kind": "announcement",
        "importance": "major",
        "confirmation": "official",
        "summary": "Le studio a annoncé la date de sortie et les plateformes lors de sa présentation du 20 décembre.",
        "game": {
          "title": "Jeu Exemple",
          "platforms": ["PC", "PlayStation 5"],
          "releaseDate": "2027-03-12",
          "releaseConfirmed": true,
          "studio": "Studio Exemple",
          "publisher": "Éditeur Exemple",
          "engine": "Unreal Engine 5",
          "engineConfirmation": "official",
          "genres": ["RPG", "Action"],
          "trailer": { "url": "https://www.youtube.com/watch?v=AAAAAAAAAAA", "title": "Jeu Exemple — bande-annonce officielle" },
          "technical": [
            { "label": "Résolution cible sur console", "value": "4K dynamique", "confirmation": "official" },
            { "label": "Éclairage", "value": "Illumination globale en temps réel", "confirmation": "hypothesis" }
          ]
        },
        "blocks": [
          { "type": "text", "text": "Paragraphe factuel, tiré de la source." }
        ],
        "sources": [
          { "name": "Studio Exemple — communiqué", "url": "https://www.example.org/communique", "kind": "official", "publishedAt": "2026-12-20T18:00:00+01:00" }
        ],
        "checkedAt": "2026-12-21T06:40:00+01:00"
      }
    ]
  },
  "freshness": { "gaming": "2026-12-21T06:40:00+01:00" }
}
```

Exemple de calendrier de sortie. `confirmed: false` signifie fenêtre de sortie ou rumeur ; `source` est obligatoire pour chaque ligne :

```json
{
  "gaming": {
    "releases": [
      {
        "id": "sortie-jeu-exemple",
        "title": "Jeu Exemple",
        "date": "2027-03-12",
        "confirmed": true,
        "platforms": ["PC", "PlayStation 5"],
        "studio": "Studio Exemple",
        "source": { "name": "Studio Exemple — communiqué", "url": "https://www.example.org/communique", "kind": "official" }
      },
      {
        "id": "sortie-autre-jeu-exemple",
        "title": "Autre Jeu Exemple",
        "date": "printemps 2027",
        "confirmed": false,
        "platforms": ["PC"],
        "source": { "name": "Média Exemple", "url": "https://www.example.org/article", "kind": "press" }
      }
    ]
  }
}
```

Dans `gaming.releases`, garde le même `id` pour un même jeu d'un jour à l'autre et d'une actualisation à l'autre : la liste est fusionnée par `id` (section 4).

## 17. Développement de jeu (`gameDevelopment`)

Veille quotidienne sur les techniques de création de jeu utiles au projet personnel du propriétaire. Deux listes : `gameDevelopment.articles` (articles normaux, section 3, sans `kind` ni `game`) et `gameDevelopment.charts` (section 6).

- Sujets : techniques de rendu, outils de création, animation, audio, méthodes de production pour petites équipes, retours d'expérience de studios, nouveautés des moteurs.
- Explique ce que la technique change concrètement et pour qui. Pas de liste de liens sans analyse.
- Une technologie qui mérite d'être suivie dans la durée devient une **fiche d'innovation** (section 18) ; l'article du jour peut alors être court et le briefing y renvoie par `lastSunInnovations`.
- Mêmes exigences de sources que pour tout article.

Exemple (contenu fictif, pour la forme uniquement) :

```json
{
  "gameDevelopment": {
    "articles": [
      {
        "id": "2026-12-21-exemple-technique-animation",
        "title": "Une technique d'animation procédurale présentée par un studio",
        "category": "Animation",
        "importance": "standard",
        "confirmation": "official",
        "summary": "Le studio décrit comment il réduit le nombre d'animations à produire à la main pour les déplacements des personnages.",
        "blocks": [
          { "type": "text", "text": "Ce que fait la technique, d'après la présentation.\n\nCe que cela change pour une petite équipe." },
          { "type": "list", "items": ["Point clé tiré de la source", "Limite signalée par les auteurs"] }
        ],
        "sources": [
          { "name": "Studio Exemple — présentation technique", "url": "https://www.example.org/presentation", "kind": "official" }
        ],
        "checkedAt": "2026-12-21T06:40:00+01:00"
      }
    ]
  },
  "freshness": { "gameDevelopment": "2026-12-21T06:40:00+01:00" }
}
```

## 18. Innovations pour DARS et pour Le Dernier Soleil

### 18.1 Principe

DAILY tient deux **bases de connaissances cumulatives**, indépendantes du briefing quotidien :

| Projet | Identifiant | Fichier JSON (source de vérité, dépôt `daily-data`) | Version lisible | Page du site |
| --- | --- | --- | --- | --- |
| DARS | `dars` | `data/innovations/dars.json` | `GET /api/v1/innovations/dars?format=markdown` | `/innovations/dars` |
| Le Dernier Soleil | `le-dernier-soleil` | `data/innovations/le-dernier-soleil.json` | `GET /api/v1/innovations/le-dernier-soleil?format=markdown` | `/innovations/dernier-soleil` |

- Chaque base contient **une fiche par technologie**. Une fiche est enrichie au fil du temps ; elle n'est jamais recréée ni dupliquée.
- Le briefing du jour ne contient **pas** les fiches : seulement des renvois (section 18.6).
- **Tu ne modifies que le JSON**, dans `daily-data`. Les fichiers `docs/NOUVEAUTES-*.md` de `daily-data` sont générés automatiquement par la GitHub Action « Synchroniser les fiches d'innovations » de ce dépôt après chaque modification du JSON ; ne les modifie jamais et ne t'y fie pas pour savoir ce qui existe : ils peuvent être en retard sur le JSON.
- **DAILY ne modifie jamais DARS, ni le projet Le Dernier Soleil, ni son scénario.** Une fiche est une piste documentée, pas une décision. N'écris jamais qu'une technologie « sera intégrée » ou « est adoptée » : toute intégration relève d'une décision distincte du propriétaire. Les états `validated` et `integrated` ne sont posés que sur son indication explicite.
- **Une journée sans découverte pertinente est normale.** Laisse alors `darsInnovations` et `lastSunInnovations` vides et n'ajoute aucune fiche. Ne remplis jamais artificiellement : pas de fiche pour un outil sans rapport avec le projet, pas de fiche redondante, pas de fiche sur une annonce sans source officielle.

### 18.2 Forme du fichier

```json
{
  "schemaVersion": "1.0",
  "project": "dars",
  "updatedAt": "2026-12-21T06:45:00+01:00",
  "items": []
}
```

`project` doit correspondre au nom du fichier (`dars` ou `le-dernier-soleil`). `updatedAt` est une date-heure ; à l'intérieur des fiches, toutes les dates sont au format `AAAA-MM-JJ`. 2 000 fiches au plus par fichier.

Champs d'une fiche. Référence complète : `docs/BRIEFING-SCHEMA.md`.

| Champ | Obligatoire | Règle |
| --- | --- | --- |
| `id` | Oui | Stable, en minuscules avec tirets, dérivé du nom (ex. `llama-cpp`). Ne change jamais. |
| `name` | Oui | Nom de la technologie, tel que l'emploie son éditeur. |
| `category` | Oui | Catégorie courte. Réutilise une catégorie déjà présente dans la base avant d'en créer une. |
| `discoveredAt` | Oui | Date de première inscription. Ne change jamais. |
| `updatedAt` | Non | Date de la dernière actualisation de la fiche. |
| `description` | Oui | Ce que c'est, factuellement. |
| `officialSource` | Oui | Source officielle consultée (site de l'éditeur, dépôt, publication). |
| `documentationUrl`, `githubUrl` | Non | Adresses `https://`. |
| `license` | Non | Licence exacte. Absent si tu ne l'as pas vérifiée. |
| `openSource` | Non | `true` uniquement si la licence est réellement open source. « Code visible » ou « poids disponibles » ne suffit pas. |
| `cost` | Oui | `kind` : `free`, `freemium`, `paid` ou `unknown` ; `detail` facultatif. |
| `hardware` | Oui | `compatibility` : `compatible`, `limited`, `incompatible` ou `unknown` ; `detail` = configuration nécessaire. |
| `difficulty` | Oui | Difficulté d'intégration : `low`, `medium`, `high`, `unknown`. |
| `learningTime` | Non | Estimation, présentée comme telle. |
| `useCase` | Oui | Usage **concret** dans le projet. |
| `benefits`, `risks`, `dependencies`, `alternatives` | Non | Listes de phrases courtes (20 au plus chacune). |
| `priority` | Oui | `low`, `medium`, `high`, `critical`. |
| `maturity` | Oui | `research`, `experimental`, `beta`, `stable`, `mature`, `unknown`. |
| `status` | Oui | État de validation, voir ci-dessous. |
| `target` | Non | DARS uniquement : `dars`, `dars-enterprise` ou `both`. |
| `engines` | Non | Le Dernier Soleil uniquement : moteurs compatibles (10 au plus). |
| `images`, `video`, `charts`, `tags` | Non | Images autorisées (section 5), vidéo de démonstration officielle, graphiques sur données réelles (section 6). |
| `history` | Non | Historique des changements d'état : `{ "date", "status", "note" }`. On ajoute, on ne retire jamais. |

États (`status`) :

| Valeur | Affiché | Quand l'utiliser |
| --- | --- | --- |
| `to-study` | À étudier | État de départ d'une découverte : pas encore analysée en détail. |
| `promising` | Prometteur | Analysée, intérêt réel pour le projet, pas encore essayée. |
| `to-test` | À tester | Mérite un essai concret. |
| `validated` | Validé | Essai concluant. **Seulement sur indication du propriétaire.** |
| `rejected` | Non retenu | Écartée. Garde la fiche et note la raison dans `history` : cela évite de la reproposer. |
| `integrated` | Intégré | Réellement utilisée dans le projet. **Seulement sur indication du propriétaire.** |

### 18.3 Lire une base

Avant toute veille, lis la base existante pour savoir ce qui est déjà suivi. Deux moyens :

1. le fichier JSON dans le dépôt `NoamL55/daily-data` : `data/innovations/dars.json` ou `data/innovations/le-dernier-soleil.json` ;
2. l'API, si tu as un jeton : `GET /api/v1/innovations/dars` ou `GET /api/v1/innovations/le-dernier-soleil` ; ajoute `?format=markdown` pour la version lisible (tableau de synthèse puis une fiche par technologie, avec son identifiant).

Un fichier absent signifie une base vide. Pour écrire, pars toujours du **JSON** de `daily-data`.

### 18.4 Ajouter ou actualiser une fiche sans doublon, dans GitHub

Suis ces étapes dans l'ordre, pour chaque projet concerné.

1. **Lis le fichier JSON en entier**, dans sa version la plus récente sur `main` de `daily-data`, juste avant d'écrire (une autre écriture, par exemple par l'API, peut avoir eu lieu depuis ta dernière lecture). S'il n'existe pas, pars du fichier vide de la section 18.2. **Les deux fichiers doivent exister** : si l'autre base n'existe pas encore, crée-la vide dans le même commit (même forme, avec son propre `project`).
2. **Cherche la fiche par `id`.**
3. Si tu ne la trouves pas, **cherche-la par nom normalisé** : mets le nom en minuscules, retire les accents, retire tout ce qui n'est ni une lettre ni un chiffre, et compare. « Llama.cpp », « llama cpp » et « LLAMA-CPP » sont la même technologie. Vérifie aussi les anciens noms et les noms de produit équivalents : si c'est la même technologie sous un autre nom, c'est la même fiche.
4. **Si la fiche existe : modifie-la sur place.**
   - Ne change ni son `id` ni son `discoveredAt`.
   - Mets `updatedAt` (de la fiche) à la date du jour.
   - Si `status` change, **ajoute** une ligne à la fin de `history` : `{ "date": "AAAA-MM-JJ", "status": "<nouvel état>", "note": "<raison, avec la source>" }`.
   - Ne supprime aucune ligne d'`history`. Ne supprime aucune information encore vraie.
5. **Si la fiche n'existe pas : ajoute une fiche complète** à la fin de `items`, avec `discoveredAt` à la date du jour, `status` à `to-study` (ou `promising` / `to-test` si ton analyse le justifie) et une première ligne d'`history`.
6. Mets `updatedAt` (à la racine du fichier) à l'heure réelle.
7. **Réécris le fichier entier en un seul commit**, avec toutes les fiches existantes. Ne retire jamais une fiche : une technologie écartée passe à `rejected`. Message de commit : `innovations(dars): ajout de <nom>` ou `innovations(le-dernier-soleil): actualisation de <nom>`.
8. **Ne touche pas aux fichiers Markdown** du dépôt public.
9. Ajoute le renvoi dans le briefing du jour (section 18.6).
10. **Vérifie** : la GitHub Action « Valider les briefings » de `daily-data` doit être verte ; si tu as un jeton, `GET /api/v1/innovations/<projet>` doit renvoyer la fiche.

Le fichier est refusé s'il contient deux fiches de même `id`, ou deux fiches dont les noms normalisés sont identiques. Attention : **tant que le fichier est invalide, le site affiche une base vide** avec les erreurs (il n'y a pas de repli sur la dernière version valide pour les innovations). Corrige immédiatement.

### 18.5 Ajouter ou actualiser par l'API

Avec un jeton de publication : `PATCH /api/v1/innovations/dars` ou `PATCH /api/v1/innovations/le-dernier-soleil`, corps `{ "items": [ ... ] }` (tableau non vide). Le site fait lui-même la recherche de doublon :

- une fiche envoyée dont l'`id` existe, ou à défaut dont le nom normalisé existe, **met à jour** la fiche existante : n'envoie que `id` (ou `name`) et les champs qui changent ;
- sinon la fiche est **créée** : elle doit être complète ;
- l'`id` et le `discoveredAt` d'origine sont toujours conservés, quoi que tu envoies ;
- `updatedAt` de la fiche est mis à la date du jour si tu ne l'envoies pas ;
- si `status` change et que tu n'envoies pas `history`, une ligne « État modifié par … » est ajoutée automatiquement. Pour donner la raison, envoie dans `history` la ou les nouvelles lignes : par l'API elles s'ajoutent au journal existant, qui n'est jamais effacé (si tu modifies le fichier JSON directement dans GitHub, conserve toi-même les lignes existantes) ;
- les listes `benefits`, `risks`, `dependencies`, `alternatives`, `engines`, `images`, `tags` envoyées remplacent les précédentes : envoie la liste complète.

Réponse : `{ "ok": true, "created": [...], "updated": [...], "unchanged": [...], "total": n }` (identifiants concernés). Code `201` si au moins une fiche est créée, `200` sinon, `422` avec `details` si une fiche est refusée (dans ce cas rien n'est enregistré).

Exemple : passer une fiche existante à l'état « À tester ».

```json
{
  "items": [
    {
      "id": "moteur-inference-exemple",
      "status": "to-test",
      "priority": "high",
      "history": [
        { "date": "2026-12-21", "status": "to-study", "note": "Découverte : annonce officielle de la version 1.0." },
        { "date": "2026-12-28", "status": "to-test", "note": "La version 1.1 annonce la prise en charge des cartes 12 Go (notes de version officielles)." }
      ]
    }
  ]
}
```

### 18.6 Renvois dans le briefing du jour

Quand une fiche est découverte ou actualisée ce jour-là, le briefing la signale par un renvoi dans `darsInnovations` ou `lastSunInnovations`. Un renvoi ne recopie rien de la fiche.

| Champ | Règle |
| --- | --- |
| `id` | Obligatoire. Identifiant exact de la fiche dans la base du projet. |
| `note` | Facultatif, 600 caractères au plus : pourquoi elle est signalée aujourd'hui. |
| `isNew` | `true` (valeur par défaut) = découverte du jour ; `false` = fiche actualisée. |

```json
{
  "darsInnovations": [
    { "id": "moteur-inference-exemple", "note": "Nouvelle fiche : moteur d'inférence local annoncé hier.", "isNew": true }
  ],
  "lastSunInnovations": [
    { "id": "outil-animation-exemple", "note": "La version 2 ajoute l'export vers un second moteur.", "isNew": false }
  ],
  "freshness": {
    "darsInnovations": "2026-12-21T06:30:00+01:00",
    "lastSunInnovations": "2026-12-21T06:30:00+01:00"
  }
}
```

- Écris d'abord la fiche dans la base, ensuite le renvoi. Le site ne contrôle pas que l'`id` existe dans la base ; la GitHub Action « Valider les briefings » le signale par un simple avertissement, sans échec. C'est à toi de le garantir.
- Rien de pertinent aujourd'hui : `"darsInnovations": []` et `"lastSunInnovations": []`. C'est la bonne réponse, pas un manque.
- Dans la journée, ces deux listes s'actualisent comme les autres (section 4) ; elles sont fusionnées par `id`.

### 18.7 DARS : contraintes et sujets de veille

Contraintes à respecter dans chaque fiche :

- **DARS est local-first** : ce qui tourne en local, sans dépendre d'un service distant, est prioritaire. Une technologie accessible uniquement par une API en ligne doit le dire clairement dans `description`, `cost` et `risks`.
- **Le serveur de DARS a une carte graphique RTX 3060 avec 12 Go de mémoire vidéo.** Renseigne `hardware.compatibility` honnêtement, d'après les exigences publiées :
  - `compatible` : fonctionne sur ce matériel d'après la documentation ou des mesures publiées ;
  - `limited` : fonctionne avec des compromis (quantification, modèle réduit, lenteur) ; décris-les dans `hardware.detail` ;
  - `incompatible` : demande plus de 12 Go de mémoire vidéo ou un matériel absent ;
  - `unknown` : exigences non publiées. Ne devine pas.
- **Ne recommande pas l'incompatible.** Une technologie `incompatible` peut être fichée pour mémoire, mais avec une priorité basse et sans la présenter comme une piste pour DARS. Jamais de `priority: "high"` ou `"critical"` sur une fiche `incompatible`.
- `useCase` décrit la **fonctionnalité potentielle pour DARS**, concrètement. « Pourrait être utile » n'est pas un cas d'usage.
- `target` précise si la piste concerne DARS, DARS Enterprise ou les deux, quand tu le sais.
- Indique la licence réelle et le coût réel. Une licence qui interdit l'usage commercial compte pour DARS Enterprise : mentionne-le dans `risks`.

Sujets de veille pour DARS (liste fournie par le propriétaire) :

- Nouveaux modèles IA locaux et modèles open source.
- Agents autonomes, Computer Use, automatisation des applications.
- Intelligence artificielle vocale : reconnaissance vocale, synthèse vocale.
- Mémoire persistante, RAG, bases de données vectorielles.
- Optimisation GPU, quantification des modèles, inférence locale, réduction de la consommation de ressources.
- Rust, Python, TypeScript.
- MCP, interfaces conversationnelles, applications mobiles.
- Automatisation des emails, gestion intelligente du planning.
- Multimodalité.
- Sécurité des agents IA.

Ne recommande pas systématiquement la technologie la plus puissante : si elle ne tient pas sur le matériel disponible (serveur RTX 3060 12 Go), renseigne `hardware.compatibility` à `"incompatible"` ou `"limited"` et dis-le dans `hardware.detail`.

### 18.8 Le Dernier Soleil : contraintes et sujets de veille

Le Dernier Soleil est un **RPG narratif semi-ouvert, avec des combats en temps réel**, développé avec des **ressources limitées** et une **forte assistance des IA**.

Contraintes à respecter dans chaque fiche :

- `useCase` explique l'**usage concret dans le jeu** : quelle partie de la production ou quel système du jeu est concerné (décors, personnages, animation de combat, dialogues, musique…), et ce que cela remplace ou accélère.
- **Privilégie ce qui donne une haute qualité visuelle sans grande équipe** : outils qui réduisent le travail manuel, pipelines automatisables, génération ou accélération assistée par IA, ressources de qualité réutilisables sous licence claire.
- `engines` liste les moteurs avec lesquels la technologie est réellement compatible d'après sa documentation. Ne suppose pas une compatibilité.
- Écarte ou classe en priorité basse ce qui exige une grande équipe, un studio de capture ou un budget important ; dis-le dans `risks`.
- Vérifie les conditions d'usage commercial des outils d'IA générative et des ressources (licence, droits sur les contenus produits) et note-les dans `license` et `risks`.
- `hardware.detail` indique la configuration nécessaire pour utiliser l'outil.
- **Ne propose aucune modification du scénario, de l'univers ou des choix de conception du jeu.** Tu documentes des technologies ; tu ne décides pas de ce que le jeu contient.

Sujets de veille pour Le Dernier Soleil (liste fournie par le propriétaire) :

- **Moteurs et rendu graphique** : Unreal Engine, Unity, Godot, Nanite, Lumen, ray tracing, path tracing, éclairage volumétrique, shaders, rendu des personnages, effets de particules, systèmes météorologiques, rendu des environnements, FSR, DLSS, XeSS, optimisation des performances.
- **Gameplay et intelligence artificielle** : systèmes de combat en temps réel, intelligence artificielle des ennemis, comportement des boss, pathfinding, animation procédurale, motion matching, inverse kinematics, systèmes de compétences, gestion des collisions, caméra dynamique, systèmes de sauvegarde, outils de conception des niveaux.
- **Cinématiques et narration** : motion capture, facial capture, animation faciale, synchronisation labiale, création de personnages, mise en scène, caméras cinématiques, éclairage narratif, dialogues interactifs, narration à embranchements, transitions entre gameplay et cinématiques.
- **Musique et audio** : musique adaptative, audio spatial, FMOD, Wwise, orchestration, transitions musicales dynamiques, ambiances sonores, effets sonores, outils de création musicale, synchronisation de la musique avec les combats et les cinématiques.
- **Production et création d'assets** : Blender, outils de modélisation 3D, textures procédurales, photogrammétrie, génération d'environnements, création de personnages, animation, retargeting, optimisation des assets, outils de production assistés par IA, bibliothèques d'assets, pipelines de développement indépendants.

Le projet : un RPG narratif ambitieux, semi-ouvert mais relativement linéaire, avec des combats en temps réel exigeants, des cinématiques fortes, une direction artistique marquée et une musique émotionnelle (références : Cyberpunk 2077 et Clair Obscur: Expedition 33). Pour chaque technologie, explique dans `useCase` comment elle servirait concrètement ce jeu ; ne présente pas une nouveauté sans rapport avec lui. Le développement se fait avec des ressources limitées et une forte assistance des IA : privilégie ce qui donne une haute qualité visuelle sans équipe de plusieurs centaines de personnes.

### 18.9 Exemple de fiche DARS complète

Technologie, chiffres et adresses **fictifs** : seule la forme compte. Dans une vraie fiche, chaque valeur vient d'une source consultée.

```json
{
  "id": "moteur-inference-exemple",
  "name": "Moteur d'inférence Exemple",
  "category": "Modèles IA locaux",
  "discoveredAt": "2026-12-21",
  "updatedAt": "2026-12-21",
  "description": "Serveur d'inférence local pour modèles de langage quantifiés, avec une API compatible avec les clients existants.",
  "officialSource": { "name": "Projet Exemple — site officiel", "url": "https://www.example.org/moteur", "kind": "official", "checkedAt": "2026-12-21T06:20:00+01:00" },
  "documentationUrl": "https://www.example.org/moteur/docs",
  "githubUrl": "https://github.com/exemple/moteur",
  "license": "Apache-2.0",
  "openSource": true,
  "cost": { "kind": "free", "detail": "Aucun coût de licence ; consommation électrique du serveur." },
  "hardware": { "compatibility": "limited", "detail": "D'après la documentation : modèles jusqu'à 8 Go de mémoire vidéo en quantification 4 bits ; au-delà, débordement sur la mémoire vive et forte baisse de vitesse." },
  "difficulty": "medium",
  "learningTime": "Estimation : deux à trois jours",
  "useCase": "Servir en local le modèle de conversation de DARS à la place du moteur actuel, pour répondre sans connexion.",
  "benefits": ["Fonctionne entièrement en local", "API compatible avec les clients existants"],
  "risks": ["Projet récent, API susceptible de changer", "Vitesse non mesurée sur une carte de 12 Go"],
  "dependencies": ["Pilotes graphiques à jour", "Modèles au format quantifié"],
  "alternatives": ["Moteur déjà utilisé par DARS"],
  "priority": "medium",
  "maturity": "beta",
  "status": "to-study",
  "target": "both",
  "tags": ["inférence", "local"],
  "history": [
    { "date": "2026-12-21", "status": "to-study", "note": "Découverte : annonce officielle de la version 1.0." }
  ]
}
```

### 18.10 Exemple de fiche Le Dernier Soleil complète

Technologie, chiffres et adresses **fictifs**, pour la forme uniquement.

```json
{
  "id": "outil-animation-exemple",
  "name": "Outil d'animation Exemple",
  "category": "Animation",
  "discoveredAt": "2026-12-14",
  "updatedAt": "2026-12-21",
  "description": "Outil qui produit des animations de personnage à partir d'une simple vidéo, sans combinaison de capture.",
  "officialSource": { "name": "Éditeur Exemple — page du produit", "url": "https://www.example.org/animation", "kind": "official", "checkedAt": "2026-12-21T06:25:00+01:00" },
  "documentationUrl": "https://www.example.org/animation/docs",
  "license": "Propriétaire",
  "openSource": false,
  "cost": { "kind": "freemium", "detail": "Offre gratuite limitée ; abonnement pour l'usage commercial, d'après la grille tarifaire officielle." },
  "hardware": { "compatibility": "compatible", "detail": "Traitement en ligne ; une caméra ou un téléphone suffit pour filmer." },
  "difficulty": "low",
  "learningTime": "Estimation : une journée",
  "useCase": "Produire les animations de combat et de déplacement des personnages secondaires sans studio de capture, puis les retoucher dans le moteur.",
  "benefits": ["Évite un studio de capture de mouvement", "Résultat exploitable par une seule personne"],
  "risks": ["Service en ligne : dépendance à l'éditeur", "Conditions d'usage commercial à vérifier avant toute utilisation", "Retouches nécessaires pour les mouvements rapides"],
  "dependencies": ["Squelette de personnage standard"],
  "alternatives": ["Bibliothèques d'animations sous licence", "Animation manuelle"],
  "priority": "high",
  "maturity": "stable",
  "status": "promising",
  "engines": ["Unreal Engine 5", "Unity"],
  "video": { "url": "https://www.youtube.com/watch?v=BBBBBBBBBBB", "title": "Démonstration officielle" },
  "tags": ["animation", "capture de mouvement"],
  "history": [
    { "date": "2026-12-14", "status": "to-study", "note": "Découverte." },
    { "date": "2026-12-21", "status": "promising", "note": "La version 2 ajoute l'export vers un second moteur (notes de version officielles)." }
  ]
}
```

## 19. Pages du site concernées

Pour savoir où ton contenu apparaît :

| Page | Contenu |
| --- | --- |
| `/jeux` | `gaming` et `gameDevelopment` du briefing affiché |
| `/innovations` | Vue d'ensemble des deux bases |
| `/innovations/dars` | Base DARS |
| `/innovations/dernier-soleil` | Base Le Dernier Soleil |
| `/archives` | Calendrier des éditions : un jour n'est marqué d'un point que si son fichier de briefing existe réellement ; un second repère signale les jours qui ont reçu des actualisations |

Exemples complets de bases (données de démonstration fictives, à ne pas recopier), dans le dépôt public : `examples/innovations.dars.example.json` et `examples/innovations.le-dernier-soleil.example.json`. JSON Schema : `docs/innovations.schema.json`.


## 20. Planning, cours MyGES et tâches (lecture seule)

DAILY synchronise lui-même l'emploi du temps MyGES et les tâches du propriétaire. **Tu n'as plus à deviner le planning** : lis-le, puis résume-le dans le briefing.

- `GET /api/v1/schedule?from=2026-12-22T00:00:00Z&to=2026-12-29T00:00:00Z` avec l'en-tête `Authorization: Bearer <jeton de publication>`.
- Réponse : `events` (cours MyGES avec salle, campus, intervenant, `status` = `scheduled` | `changed` | `cancelled` et la liste `changes` ; événements manuels), `tasks` (tâches ouvertes avec échéance, priorité, durée estimée), `projects` (échéances de projets MyGES), `myges.lastSyncAt`.
- Tu n'as **jamais** accès aux identifiants MyGES, et tu ne dois jamais en demander. Si `myges.status` vaut `expired`, écris dans le briefing que le propriétaire doit se reconnecter (Réglages, Intégrations, MyGES).
- La période (`from`, `to`) est facultative : sans elle, sept jours à partir d'aujourd'hui. Réponse `503` = base de données du site non configurée : fais sans.
- Le champ `schedule` du briefing reste accepté (rendez-vous que tu connais par mail, par exemple). L'accueil affiche en priorité l'agenda synchronisé du jour quand il n'est pas vide ; sinon il affiche `schedule` ; sinon un planning habituel marqué « non confirmé ».
- Un cours `changed` ou `cancelled` mérite une mention dans le briefing (changement de salle, annulation).
- Mode opératoire détaillé (quoi recopier dans `schedule`, quel `status`) : `docs/CHATGPT-PLAN-QUOTIDIEN.md`, étape 2.

## 21. PSG : ce que DAILY récupère seul

Le calendrier, les résultats, les classements, les compositions, les événements de match et l'effectif viennent directement d'un fournisseur de données sportives (TheSportsDB, offre gratuite, données partielles et en léger différé). **Ne les recopie pas dans le briefing.** Concentre-toi sur ce qu'un fournisseur ne donne pas :

- infirmerie (`psg.injuries`, avec niveau de confirmation) ;
- mercato : rumeurs, discussions, officialisations (`psg.transfers`, section 23) ;
- actualités, conférences et déclarations (`psg.news`, `psg.press`) ;
- graphiques d'analyse sourcés (`psg.statistics`).

`psg.matches` et `psg.standings` restent acceptés, mais ils font doublon avec les données du fournisseur.

## 22. Vidéos

DAILY affiche seul les vidéos des chaînes YouTube officielles (PSG, Ligue 1, UEFA, beIN SPORTS France, CANAL+ Sport) et les diffuseurs officiels de chaque match. Dans un article, un bloc `video` doit pointer vers une vidéo **officielle** (`https://www.youtube.com/watch?v=…` d'une chaîne officielle) ; jamais vers un flux non autorisé.

## 23. Mercato du PSG (`psg.transfers`)

Un élément de `psg.transfers` = **un dossier** (un joueur, un sens). Il garde le même `id` d'un jour à l'autre tant que le dossier vit (forme conseillée : `mercato-<nom-du-joueur>-in` ou `-out`).

| Champ | Obligatoire | Règle |
| --- | --- | --- |
| `id` | Oui | Stable d'un jour à l'autre. |
| `player` | Oui | Nom du joueur. |
| `direction` | Oui | `in` = arrivée possible au PSG ; `out` = départ possible. |
| `club` | Non | Club de provenance (`in`) ou de destination (`out`). |
| `position`, `age` | Non | `age` entier de 14 à 50. |
| `kind` | Non | `transfer`, `loan` (prêt), `extension` (prolongation), `free` (libre). |
| `fee` | Non | Montant **tel que rapporté** par la source (« 60 M€ plus bonus selon … »). Jamais d'estimation personnelle. |
| `stage` | Oui | Avancement : `rumor`, `interest`, `talks`, `agreement`, `medical`, `official`, `denied`, `collapsed`. |
| `confirmation` | Oui | `official`, `press`, `rumor`, `unconfirmed` (section 14). |
| `summary` | Oui | 1 000 caractères au plus : où en est le dossier, qui le dit. |
| `photo` | Non | Image autorisée (section 5). |
| `updatedAt` | Oui | Date-heure de la dernière vérification du dossier. |
| `sources` | Oui | Au moins une source consultée. |
| `history` | Non | `{ "date", "stage", "note", "source" }`, 30 lignes au plus. |

Règles :

- `stage` et `confirmation` doivent être cohérents : `official` (stage) uniquement après un communiqué d'un des clubs ; `agreement` ou `medical` au minimum `press` avec une source nommée ; une information d'une seule source non spécialisée reste `rumor`.
- `denied` = démenti par le club, le joueur ou son agent (source citée) ; `collapsed` = dossier abandonné d'après une source. Garde l'élément ce jour-là pour que l'abandon soit visible, puis retire-le des briefings suivants.
- Ne présente jamais une rumeur comme acquise, ni dans `summary`, ni dans un article de `psg.news`. Un même dossier n'est pas répété en article sauf officialisation.
- Fusion des actualisations : la liste est fusionnée par `id` (section 4) ; `sources` et `history` n'ont pas d'`id` et sont **remplacés en entier** : renvoie toujours la liste complète.

Exemple (joueur, clubs et adresses fictifs ; validé avec `validateBriefing`) :

```json
{
  "psg": {
    "transfers": [
      {
        "id": "mercato-nom-joueur-in",
        "player": "Nom du joueur",
        "direction": "in",
        "club": "Club actuel du joueur",
        "position": "Milieu",
        "age": 22,
        "kind": "transfer",
        "fee": "montant tel que rapporté",
        "stage": "talks",
        "confirmation": "press",
        "summary": "Discussions rapportées par deux médias spécialisés ; aucune confirmation des clubs.",
        "updatedAt": "2027-01-08T08:28:00+01:00",
        "sources": [
          { "name": "Média sportif national", "url": "https://www.example.org/mercato-1", "kind": "press", "publishedAt": "2027-01-07T21:00:00+01:00" },
          { "name": "Journaliste spécialisé mercato", "url": "https://www.example.org/mercato-2", "kind": "press" }
        ],
        "history": [
          { "date": "2027-01-04", "stage": "rumor", "note": "Première mention, source unique." },
          { "date": "2027-01-08", "stage": "talks", "note": "Discussions rapportées par deux médias.", "source": { "name": "Média sportif national", "url": "https://www.example.org/mercato-1", "kind": "press" } }
        ]
      }
    ]
  },
  "freshness": { "psg": "2027-01-08T08:28:00+01:00" }
}
```

Faire avancer le dossier dans la journée : actualisation (section 4) avec le même `id`, les champs modifiés, et `sources` et `history` complets. Exemple complet : `docs/CHATGPT-PLAN-QUOTIDIEN.md`, section « Actualisations dans la journée ».
