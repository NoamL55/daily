# Architecture de DAILY

DAILY est un tableau de bord personnel privé. Son contenu quotidien, le « briefing », est rédigé par ChatGPT et déposé sous forme de fichiers JSON dans un dépôt GitHub privé. Le site (Next.js 16, déployé sur Vercel) lit ces fichiers côté serveur au moment de l'affichage.

## Vue d'ensemble

```
ChatGPT ──commit──▶ GitHub (dépôt privé NoamL55/daily-data, branche main)
                      ├─ data/briefings/AAAA-MM-JJ.json        briefing complet
                      ├─ data/updates/AAAA-MM-JJ/<nom>.json    actualisations partielles
                      ├─ data/innovations/<projet>.json        bases cumulatives (DARS, Le Dernier Soleil)
                      ├─ docs/NOUVEAUTES-*-POSSIBLES.md        version Markdown générée des bases
                      └─ .github/workflows/validate-data.yml   validation à chaque push
                                   ▲
                                   │ API GitHub (arbre git + blobs), jeton à granularité fine
                                   │ lecture à l'exécution, cache 20 s, ETag
Navigateur ──cookie de session──▶ Site Next.js sur Vercel (rendu serveur, aucune donnée dans le build)
                                   │
                                   ├──▶ Open-Meteo (météo en direct, sans clé)
                                   └──▶ Hebcal (horaires de Chabbat, Paris)
```

## Données

### Fichiers

| Fichier | Rôle |
| --- | --- |
| `data/briefings/AAAA-MM-JJ.json` | Publication complète d'une journée. |
| `data/updates/AAAA-MM-JJ/<nom>.json` | Actualisation partielle : `{ schemaVersion, date, updatedAt, note?, patch }`. Toujours un nouveau fichier. |
| `data/innovations/dars.json`, `data/innovations/le-dernier-soleil.json` | Bases cumulatives des innovations : `{ schemaVersion, project, updatedAt, items }`. Indépendantes des briefings. |

Les formats sont définis par des schémas zod versionnés (`src/lib/schema/briefing.ts` et `src/lib/schema/innovation.ts`, version `1.0`), documentés dans `docs/BRIEFING-SCHEMA.md`.

Chaque édition est son propre fichier : publier un briefing ne remplace jamais celui d'une autre date.

### Chargement d'une édition (`src/lib/briefings.ts`)

1. Lecture du briefing complet, analyse JSON, migration éventuelle d'une ancienne version (`migrate.ts`), validation (`validate.ts`). Le champ `date` doit correspondre au nom du fichier.
2. Lecture des fichiers d'actualisation de la date dont le nom respecte `^[a-z0-9][a-z0-9._-]{0,80}\.json$`.
3. Une actualisation dont `updatedAt` est antérieur ou égal à celui du briefing complet est ignorée : une republication complète remplace les actualisations antérieures.
4. Les actualisations restantes sont appliquées dans l'ordre de `updatedAt` (puis de nom). Chaque fusion (`merge.ts`) est revalidée avec le schéma complet.
5. Une actualisation invalide est rejetée et consignée dans `rejectedUpdates` ; le briefing reste affiché dans son état précédent.

Fusion d'un patch : objets fusionnés clé par clé ; tableaux d'éléments fusionnés par `id` ; suppression par `{ "id": "...", "_delete": true }` ; autres valeurs remplacées. Les clés `schemaVersion`, `date`, `timezone` et `generatedAt` ne peuvent pas être modifiées par un patch.

### Édition affichée (`getEdition`)

- Le site parcourt les éditions de la plus récente à la plus ancienne (15 au plus), en ignorant les dates futures et les brouillons (`status: "draft"`), et affiche la première qui est valide.
- Si le briefing du jour est absent ou invalide, le dernier briefing valide est affiché et les erreurs des publications refusées sont conservées dans `failures`, pour signaler que le nouveau briefing n'est pas publié.
- `?d=AAAA-MM-JJ` affiche une édition d'archive.
- `DAILY_RETENTION_DAYS`, s'il est défini, masque les éditions plus anciennes que ce nombre de jours. Il ne supprime aucun fichier.
- Si GitHub est injoignable ou refuse le jeton, l'erreur est exposée dans `storeError` ; aucun contenu n'est inventé.

### Bases cumulatives des innovations (`src/lib/innovations.ts`)

Deux bases de connaissances, une pour DARS et une pour Le Dernier Soleil, recensent les technologies repérées par la veille. Elles ne dépendent d'aucune édition : elles s'enrichissent au fil du temps.

- **Une fiche par technologie, jamais de doublon.** Un fichier qui contient deux fiches de même `id`, ou de même nom normalisé (minuscules, sans accents, lettres et chiffres seulement), est invalide.
- **Écriture par l'API** (`PATCH /api/v1/innovations/{projet}`, fonction `upsertInnovations`) : une fiche envoyée dont l'`id`, ou à défaut le nom normalisé, existe déjà met à jour la fiche existante. L'`id` et la date de découverte d'origine sont conservés. Un changement d'état ajoute une ligne d'historique si l'appelant n'en fournit pas. Si un élément est invalide, rien n'est écrit.
- **Écriture directe dans GitHub** : seuls les contrôles de validité s'appliquent ; la conservation de l'`id`, de la date de découverte et de l'historique repose sur l'auteur (procédure dans `docs/CHATGPT-INTEGRATION.md`).
- **Lecture** (`loadInnovations`) : fichier absent = base vide ; fichier invalide = base vide accompagnée de ses erreurs. Il n'y a pas de repli sur une version antérieure.
- **Version Markdown générée.** `docs/NOUVEAUTES-DARS-POSSIBLES.md` et `docs/NOUVEAUTES-DERNIER-SOLEIL-POSSIBLES.md` sont produits depuis le JSON par `npm run innovations:md`. La GitHub Action `.github/workflows/innovations-markdown.yml` valide les données, régénère ces fichiers et les commite à chaque push qui touche `data/innovations/`. Le JSON est la seule source de vérité ; le Markdown n'est jamais édité à la main. La même version lisible est servie par `GET /api/v1/innovations/{projet}?format=markdown`.
- **Renvois, pas copies.** Le briefing du jour ne contient que des renvois `{ id, note, isNew }` dans `darsInnovations` et `lastSunInnovations`. Une journée sans découverte pertinente laisse ces tableaux vides.
- **Aucune action sur les projets.** DAILY documente des pistes. Il ne modifie ni DARS, ni le projet Le Dernier Soleil, ni son scénario ; toute intégration relève d'une décision distincte du propriétaire.

### Stockage (`src/lib/store`)

Une interface, deux implémentations, choisies par `getStore()` :

| Condition | Implémentation | Usage |
| --- | --- | --- |
| `DAILY_GITHUB_REPO` et `DAILY_GITHUB_TOKEN` définis | `GithubStore` | Production |
| Sinon | `FsStore` sur le dossier `DAILY_DATA_DIR` (défaut `data`) | Développement local, tests |

`GithubStore` :

- lit l'arbre git de la branche (`GET /git/trees/<branche>?recursive=1`) et ne garde que les entrées sous `data/` ;
- garde cet arbre en mémoire 20 secondes, puis le redemande avec `If-None-Match` (ETag) ;
- lit chaque fichier par son empreinte (`GET /git/blobs/<sha>`) et met le contenu en cache par empreinte (400 entrées au plus) : un fichier inchangé n'est jamais retéléchargé par une même instance ;
- si GitHub est injoignable, sert la dernière vue connue de l'arbre ;
- écrit par l'API « contents » (`PUT /contents/...`), un commit par fichier ;
- lit l'historique d'un briefing par la liste des commits du fichier (30 derniers) ;
- lit et écrit les bases d'innovations (`readInnovations`, `writeInnovations`) par les mêmes mécanismes ;
- distingue un quota d'API atteint (réponse 403 ou 429 avec `x-ratelimit-remaining: 0`, présentée comme une indisponibilité temporaire) d'un jeton refusé ou expiré (401 ou autre 403).

Conséquences :

- une publication est visible au plus tard environ 20 secondes après le commit, par instance serveur, **sans redéploiement** ;
- aucun fichier de `data/` n'est importé par le code, ni inclus dans le build ou dans les bundles JavaScript ;
- `vercel.json` (`ignoreCommand`) annule le build quand un commit ne touche que `data/`, `coordination/`, `docs/`, `examples/` ou des fichiers `.md`.

### Publication par l'API du site (`src/lib/publish.ts`)

En plus du dépôt direct dans GitHub, le site expose une API d'écriture (`openapi.yaml`) : publication complète, actualisation partielle, ajout d'article (rubriques d'actualité, `gaming` et `gameDevelopment` comprises), restauration d'une version, ajout et actualisation de fiches d'innovation. Une actualisation partielle qui ne change rien à l'état affiché n'écrit aucun fichier. Chaque écriture est validée avant d'être enregistrée dans le dépôt par `GithubStore`. Les publications sont idempotentes : un contenu identique n'écrit rien.

### Validation continue

`.github/workflows/validate-data.yml` exécute `npm run validate:data` à chaque push qui touche `data/` ou `examples/`. Le script valide les briefings, les actualisations, les bases d'innovations et les exemples ; il avertit, sans échouer, d'une anecdote ou d'une blague déjà utilisée et d'un renvoi vers une fiche d'innovation absente. Un échec déclenche l'e-mail de notification de GitHub. Le site, lui, ne dépend pas de cette action : il valide à la lecture et reste sur le dernier briefing valide.

## Services en direct

| Service | Usage | Détail |
| --- | --- | --- |
| Open-Meteo | Météo | Appel côté serveur, sans clé, cache 10 minutes. Position par défaut : Paris (`DAILY_LOCATION_*`). En cas d'échec : dernière valeur en cache, sinon rien. |
| Hebcal | Horaires de Chabbat | Appel côté serveur, Paris (`geonameid` 2988507), allumage 18 minutes avant le coucher du soleil, cache 6 heures. |

Ces deux services ne reçoivent que des coordonnées de ville ou un identifiant de ville : aucune donnée du briefing, aucun identifiant de l'utilisateur. `DAILY_DISABLE_LIVE=1` coupe ces appels (tests).

Les transports ne sont pas interrogés en direct : l'état de la ligne 8 vient du briefing. Le site n'affiche l'état publié que si `transport.checkedAt` a moins de 4 heures ; au-delà, il affiche « État non confirmé ».

## Authentification

| Élément | Mise en œuvre |
| --- | --- |
| Mot de passe du propriétaire | Empreinte scrypt (`N=16384, r=8, p=1`, sel de 16 octets) dans `DAILY_PASSWORD_HASH`, format `scrypt.N.sel.empreinte`. Comparaison à temps constant. |
| Session | JWT HS256 signé avec `DAILY_SESSION_SECRET` (32 caractères minimum), dans le cookie `daily_session` : HttpOnly, SameSite=Lax, Secure en production, 180 jours. |
| API machine | `Authorization: Bearer <jeton>` ; le SHA-256 du jeton est comparé à `DAILY_PUBLISH_TOKEN_SHA256` à temps constant. |
| Première barrière | `src/proxy.ts` : toute requête sans session valide est redirigée vers `/login` (pages) ou reçoit `401` (API), hors chemins publics. |
| Seconde barrière | Chaque route d'API appelle `authorizeApi` ; les pages disposent de `requireSession` (`src/lib/auth/guard.ts`). |
| Anti-CSRF | Écritures par session : origine identique exigée. Connexion : `Origin` identique à l'hôte. |
| Limitation de débit | En mémoire, par adresse IP : 5 connexions / 15 min, 120 lectures / min, 30 écritures / min ; `429` après 10 requêtes portant un jeton invalide en 10 minutes. |

Chemins publics : `/login`, `/api/auth/login`, `/api/auth/logout`, `/api/v1/health`, `/manifest.webmanifest`, `/sw.js`, `/offline.html`, `/icon.svg`, `/apple-icon`, `/favicon.ico`, `/icons/*`, et les fichiers statiques `/_next/static/*`.

Les en-têtes de sécurité (CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, `X-Robots-Tag`…) sont posés pour toutes les réponses dans `next.config.ts`. Détail et modèle de menaces : `SECURITY.md`.

## Interface

- Rendu serveur ; les réponses authentifiées portent `Cache-Control: private, no-store`.
- Rubriques : la liste est dans `src/lib/nav.ts`. La page « Jeux vidéo » (`/jeux`) affiche `gaming` et `gameDevelopment` ; les pages « Innovations » (`/innovations`, `/innovations/dars`, `/innovations/dernier-soleil`) affichent les bases cumulatives.
- Archives (`/archives`) : calendrier interactif. Un jour porte un point seulement si son fichier de briefing existe réellement ; un second repère signale les jours qui ont des fichiers d'actualisation.
- Le planning habituel affiché à défaut d'événements (`src/lib/habitual.ts`) est un module réservé au serveur.
- Images des briefings : balise `<img>` simple, chargée par le navigateur depuis l'adresse fournie, avec `referrerPolicy="no-referrer"`. Pas d'optimisation d'image Vercel.
- Graphiques : un moteur générique (`ChartEngine`, recharts) piloté par la configuration JSON du briefing.
- Application installable (manifeste, icônes). Le service worker garde, dans le navigateur de l'appareil seulement, les fichiers statiques et une copie datée des pages (consultées, et essentielles gardées d'avance) ; jamais les réponses d'API. Les copies sont effacées à la déconnexion et à l'expiration de la session.
- Apparence (mode, thème, couleurs, réglages du verre) : `localStorage` (`daily.appearance.v1`). Fond d'écran importé : IndexedDB (base `daily`), avec un aperçu dans `localStorage`. Favoris : `localStorage` (`daily.favorites.v1`, 500 au plus). Tout cela reste sur l'appareil.

## Comparaison des architectures

Le cahier des charges demandait de comparer deux approches. Une troisième a été retenue.

- **A. Redéploiement Vercel à chaque modification** : `data/` est lu dans le build ; chaque commit de ChatGPT déclenche un déploiement.
- **B. Synchronisation vers une base privée (Supabase)** : une tâche copie les fichiers dans une base ; le site lit la base.
- **C. Lecture directe de GitHub à l'exécution (retenue)** : le site lit `data/` par l'API GitHub à chaque affichage, avec cache.

| Critère | A. Redéploiement | B. Base Supabase | C. Lecture GitHub à l'exécution (retenue) |
| --- | --- | --- | --- |
| Coût | 0 € tant que les quotas de déploiement tiennent | 0 € sur l'offre gratuite, service supplémentaire à maintenir | 0 € |
| Sécurité | Aucun secret d'accès aux données à l'exécution ; mais les données entrent dans l'artefact de build | Deux secrets de plus (clé de service, secret de synchronisation) ; règles d'accès de la base à écrire et à auditer | Un secret : jeton GitHub limité à « Contents » sur un seul dépôt |
| Confidentialité | Risque d'inclure des données dans un bundle ou une page statique si une lecture est mal placée | Données copiées chez un tiers supplémentaire | Données uniquement dans GitHub ; rien dans le build ni dans les bundles |
| Délai de publication | Durée d'un build : une à plusieurs minutes | Quelques secondes après la synchronisation, qui doit elle-même être déclenchée | Environ 20 secondes (durée du cache), moins d'une minute en pratique |
| Quotas Vercel | Chaque actualisation consomme un déploiement (100 par jour sur l'offre Hobby) et du temps de build | Aucun déploiement | Aucun déploiement ; `ignoreCommand` annule les builds des commits de données |
| Complexité | Faible | Élevée : schéma de base, synchronisation, gestion des écarts entre fichiers et base | Faible : un module de stockage, pas de base |
| Fiabilité | Un build en échec bloque la publication ; le site garde l'ancien déploiement | Deux systèmes à garder cohérents ; dépend de la disponibilité de Supabase | Dépend de l'API GitHub à l'exécution ; en cas de panne, dernière vue connue en mémoire si l'instance est chaude, sinon message d'indisponibilité |
| Compatibilité ChatGPT | Bonne : ChatGPT écrit des fichiers | Moyenne : ChatGPT doit écrire dans la base ou passer par un intermédiaire | Bonne : ChatGPT écrit des fichiers ; une API d'écriture existe aussi |

### Limites vérifiées

Vérification en ligne du **21 décembre 2026**.

| Limite | Valeur | Source |
| --- | --- | --- |
| Vercel Hobby : déploiements par jour | 100 | vercel.com/docs/limits |
| Vercel Hobby : builds par heure | 100 | vercel.com/docs/limits |
| Vercel : durée maximale d'un build | 45 minutes | vercel.com/docs/limits |
| Vercel Hobby : invocations de fonctions | 1 000 000 par mois | vercel.com/docs/plans/hobby |
| Vercel Hobby : temps processeur actif | 4 heures par mois | vercel.com/docs/plans/hobby |
| Vercel Hobby : transfert de données rapide | 100 Go par mois | vercel.com/docs/plans/hobby |
| Vercel Hobby : requêtes CDN | 1 000 000 par mois | vercel.com/docs/plans/hobby |
| Vercel Hobby : durée maximale d'une fonction | 300 secondes | vercel.com/docs/plans/hobby |
| Vercel Hobby : conservation des journaux d'exécution | 1 heure | vercel.com/docs/plans/hobby |
| Vercel Hobby : protection des déploiements | « Vercel Authentication » incluse (prévisualisation et production) | vercel.com/docs/plans/hobby |
| API REST GitHub, requêtes authentifiées par jeton personnel | 5 000 par heure | docs.github.com, « Rate limits for the REST API » |

Non vérifié à cette date :

- la restriction de l'offre Hobby à un usage personnel et non commercial (DAILY est un usage personnel) ;
- le fait qu'une réponse `304` à une requête conditionnelle ne soit pas décomptée du quota GitHub ;
- le fait qu'un build annulé par `ignoreCommand` compte ou non dans les 100 déploiements par jour ;
- les limites actuelles de l'offre gratuite de Supabase (mise en pause des projets inactifs, taille de base).

Consommation de l'API GitHub par la solution retenue, dans le pire cas : une requête d'arbre toutes les 20 secondes par instance serveur active, soit 180 par heure, plus une requête par fichier nouveau ou modifié. Pour un seul utilisateur, c'est très en dessous de 5 000 par heure.

## Données personnelles dans l'historique Git

Les briefings contiennent des données personnelles (planning, résumés d'e-mails). Les stocker dans Git a des conséquences :

- **Tout commit est conservé.** Corriger ou supprimer un fichier ne retire pas son ancien contenu de l'historique.
- **Le dépôt est privé** : seuls le propriétaire, le site (par son jeton) et ChatGPT (par son accès) peuvent le lire. Toute personne ou application ajoutée au dépôt lit tout l'historique.
- **Données minimales** : le guide de publication interdit les secrets, codes de vérification et données bancaires, et la validation refuse ce qui y ressemble. Les e-mails sont résumés, pas recopiés.
- **Purge possible** : `DAILY_RETENTION_DAYS` masque les anciennes éditions dans le site mais ne supprime rien. Une suppression réelle demande de réécrire l'historique (par exemple avec `git filter-repo`) puis de forcer la mise à jour de la branche ; les copies déjà clonées ne sont pas affectées. Aucune purge automatique n'est en place.
- **Dépôt de données séparé (option)** : `DAILY_GITHUB_REPO` peut désigner un autre dépôt privé qui ne contient que `data/`. Le code et les données ont alors des historiques et des droits d'accès distincts, et l'historique des données peut être purgé ou supprimé sans toucher au code. Dans ce cas, la validation par GitHub Action doit être installée dans ce dépôt de données.

## Limitations connues

- **Aucun test en conditions réelles n'est consigné à ce jour** : lecture de GitHub depuis Vercel, publication par ChatGPT, délai réel de publication, installation sur iPhone. L'état des tests est tenu dans `coordination/STATUS.md`.
- **Limiteur de débit par instance** : il est en mémoire. Sur Vercel, chaque instance serveur a son propre compteur et un démarrage à froid le remet à zéro. C'est une protection de base, pas une garantie.
- **Caches par instance** : arbre GitHub, contenus, météo et Chabbat sont en mémoire. Après un démarrage à froid, tout est relu ; si GitHub est injoignable à ce moment-là, le site n'a rien à afficher.
- **Arbre git complet** : le site demande l'arbre récursif de tout le dépôt (code compris) et ne contrôle pas l'indicateur `truncated` de GitHub. Un dépôt devenu très volumineux pourrait donner une liste incomplète ; un dépôt de données séparé écarte ce risque.
- **Bases d'innovations sans repli** : un fichier d'innovations invalide fait afficher une base vide avec ses erreurs, jusqu'à correction. Ces fichiers n'ont ni historique ni restauration par l'API.
- **Markdown des innovations** : `npm run innovations:md` échoue si l'une des deux bases est absente ; tant que les deux fichiers n'existent pas, la GitHub Action ne commite pas le Markdown. Entre un push du JSON et la fin de l'Action, le Markdown a un commit de retard.
- **Renvois non contrôlés par le site** : un renvoi `darsInnovations` ou `lastSunInnovations` vers une fiche absente n'est signalé que par un avertissement de `validate:data`.
- **Écriture directe des innovations** : les garanties d'`upsertInnovations` (identifiant et date de découverte conservés, ligne d'historique) ne s'appliquent pas à un fichier modifié à la main dans GitHub.
- **Apparence et favoris non synchronisés** : ils sont stockés sur l'appareil. Un autre appareil, ou l'application installée par rapport au navigateur, a ses propres réglages.
- **Historique** : l'historique et la restauration ne portent que sur le briefing complet, pas sur les fichiers d'actualisation.
- **Rétention** : `DAILY_RETENTION_DAYS` masque les éditions dans les listes ; la lecture directe d'une date par l'API (`GET /api/v1/briefings/{date}`) n'en tient pas compte.
- **Transports** : aucune source en direct ; la fraîcheur dépend des actualisations de ChatGPT.
- **Images distantes** : l'hébergeur de chaque image voit l'adresse IP et le navigateur de l'utilisateur au chargement.
