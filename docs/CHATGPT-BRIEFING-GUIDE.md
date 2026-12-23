# Guide de publication du briefing DAILY (référence unique)

> **Pour publier, suis [`PUBLIER.md`](PUBLIER.md).** Ce document ne sert plus que de référence pour le détail des champs. En cas de contradiction, `PUBLIER.md` l'emporte.

Ce document s'adresse à ChatGPT. C'est **la** référence pour alimenter DAILY : publier l'édition du jour, l'actualiser, ajouter des photos, des graphiques, des vidéos et des sources, corriger une erreur, repérer une publication incomplète et contrôler le résultat. Suis-le à la lettre.

Lis d'abord `docs/DAILY-CHATGPT-HANDOFF.md` (une page : rôles, interdits, fichiers à lire).

| Document | Rôle |
| --- | --- |
| `docs/CHATGPT-BRIEFING-GUIDE.md` (ce fichier) | Mode opératoire quotidien (partie A), référence détaillée (partie B, § 1 à § 23), champs enrichis, validateur et corrections (partie C, § 24 à § 27) |
| `docs/CHATGPT-BRIEFING-CHECKLIST.md` | Liste de contrôle à parcourir avant et après chaque publication |
| `docs/CHATGPT-BRIEFING-EXAMPLE.json` | Édition complète fictive (`"demo": true`) qui passe le validateur sans erreur ni avertissement : la forme de chaque rubrique et de chaque nouveau champ |
| `docs/CHATGPT-BRIEFING-SCHEMA.json` | JSON Schema du briefing (copie générée de `docs/briefing.schema.json`) |
| `docs/CHATGPT-IMAGE-GUIDE.md` | Photos et illustrations : où les trouver, licences, sujets à illustrer, galeries |
| `docs/FEUILLE-DU-JOUR.md` | Feuille préparatoire quotidienne, avec un modèle par rubrique |
| `docs/BRIEFING-SCHEMA.md` | Référence champ par champ |

En cas de contradiction, le code fait foi : `src/lib/schema/briefing.ts` (format) et `src/lib/quality.ts` (validateur éditorial). Les anciens fichiers `docs/CHATGPT-INTEGRATION.md` et `docs/CHATGPT-PLAN-QUOTIDIEN.md` ne sont plus que des renvois vers ce guide.

**Compatibilité** : tous les champs ajoutés depuis la première version du schéma sont facultatifs. Un briefing écrit selon l'ancienne documentation reste valide ; les anciens briefings publiés restent lisibles.

---

# Partie A — Mode opératoire quotidien (tâche planifiée de 8 h)

Cette partie peut servir **telle quelle** d'instruction à la tâche planifiée qui s'exécute chaque jour à **8 h, heure de Paris** (`Europe/Paris`). Elle dit dans quel ordre travailler, quoi consulter, quoi vérifier, quels champs remplir et comment publier. Les renvois « § » désignent les sections des parties B et C.

## Règles de fond (valables à chaque étape)

1. **Un seul dépôt d'écriture : `NoamL55/daily-data` (privé), branche `main`.** Tous les fichiers de données y vivent : `data/briefings/AAAA-MM-JJ.json`, `data/updates/AAAA-MM-JJ/<nom>.json`, `data/innovations/dars.json`, `data/innovations/le-dernier-soleil.json`. Tu ne publies **jamais** rien dans le dépôt public `NoamL55/daily`.
2. **Rien d'inventé.** Chaque fait, chiffre, horaire, score, citation et image vient d'une source réellement consultée pendant cette exécution. Une rubrique sans information fiable reste vide : c'est une réponse correcte.
3. **Niveaux de confirmation** partout où le schéma les prévoit : `official` (communiqué, site officiel), `press` (média ou journaliste fiable), `rumor` (rumeur), `unconfirmed` (non confirmé). Une rumeur n'est jamais présentée comme acquise.
4. **Aucun secret, aucune donnée sensible** : ni mot de passe, ni code de vérification, ni lien de réinitialisation, ni numéro de carte, ni IBAN, ni jeton. Le site refuse automatiquement un fichier qui en a l'apparence (§ 10).
5. **Pas d'actualité sur Gaza**, sauf demande explicite du propriétaire.
6. **Heure réelle** : `generatedAt`, `updatedAt`, `checkedAt` et les valeurs de `freshness` sont les heures réelles de rédaction ou de vérification, avec fuseau (`2027-01-08T08:41:00+01:00`). Jamais une heure supposée.
7. **`freshness`** : pour chaque rubrique que tu as réellement vérifiée, mets l'heure de vérification sous la clé de la rubrique (`schedule`, `importantEmails`, `weather`, `transport`, `news`, `technology`, `github`, `psg`, `shabbat`, `motivation`, `gaming`, `gameDevelopment`, `darsInnovations`, `lastSunInnovations`). Une rubrique non vérifiée n'a pas de clé.
8. **Identifiants stables** : minuscules, chiffres, tirets ; le même sujet garde le même `id` toute la journée et, pour une blessure, un dossier de mercato ou une sortie de jeu, d'un jour à l'autre (§ 8).
9. **Images** (référence complète : `docs/CHATGPT-IMAGE-GUIDE.md`) : `cover` uniquement avec une image autorisée et créditée (`url`, `alt`, `credit`, `source`, `license`, § 5). Sinon, pour tout article `lead` ou `major`, mets `illustration` : `{ "wikipedia": "fr:<article précis>" }` ou `{ "commons": "File:<nom exact>" }`. Le site cherche alors lui-même l'image principale de cet article Wikipédia (ou ce fichier Commons), ne la garde que si sa licence est libre ou dans le domaine public, reprend auteur, licence et page d'origine, et l'affiche avec la mention « Illustration du sujet, pas une photographie de l'événement ». Choisis un sujet précis (l'institution, le lieu, le produit, la personne), jamais générique. Les logos sont presque toujours écartés (licence non libre). Pour un article PSG sans image, le site utilise d'office le Parc des Princes.
10. **Graphiques** : uniquement sur des données réelles, avec `source`, `asOf` et, si possible, `period` et `verifiedAt` (§ 6, § 24.5). Jamais une valeur estimée pour remplir un graphique.
11. **Informations personnelles** : ce document est public et n'en contient volontairement aucune. Les détails personnels utiles (trajet habituel, préférences) te sont donnés dans les instructions privées de la tâche planifiée. Ne les recopie jamais dans un fichier du dépôt public.

## Chronologie

| Heure (Paris) | Étape |
| --- | --- |
| 08:00 | 0. Préparation |
| 08:03 | 1. Salutation (rédigée à la fin, voir l'étape) · 2. Planning · 3. Mails importants |
| 08:08 | 4. Météo · 5. Transports |
| 08:12 | 6. Actualités Monde, France, Paris |
| 08:20 | 7. Tech, IA et cybersécurité |
| 08:26 | 8. PSG (actualités, infirmerie, mercato, conférences) |
| 08:30 | 9. Jeux vidéo · 10. Développement de jeu |
| 08:33 | 11. Innovations DARS et Le Dernier Soleil |
| 08:36 | 12. Chabbat (le vendredi) · 13. Motivation, conseil, anecdote, blague |
| 08:38 | Rédaction de la salutation, assemblage du JSON |
| 08:40 | Contrôle qualité final |
| 08:45 | Publication dans `daily-data` |
| 08:47 | Vérification de la publication |

Objectif : briefing publié avant **8 h 50**. La page d'accueil annonce au propriétaire une publication « vers 8 h ». Si une étape prend du retard, publie d'abord ce qui est vérifié, puis complète par une actualisation (voir « Actualisations dans la journée ») plutôt que de retarder tout le briefing.

L'ordre des étapes 1 à 13 suit celui de la page d'accueil : salutation, planning, mails, météo, ligne de métro, une, PSG, actualités, tech et IA, jeux vidéo, innovations, Chabbat, motivation et anecdote. Le développement de jeu s'affiche sur la page « Jeux vidéo » (`/jeux`).

---

## Étape 0 — Préparation (08:00)

1. **Date du jour** à Paris, au format `AAAA-MM-JJ`. Elle sert au nom du fichier, au champ `date`, et au jour de la semaine (le vendredi active l'étape 12).
2. **Accès au dépôt `NoamL55/daily-data`** : lis la liste de `data/briefings/`. Si GitHub répond 401, 403 ou 404, arrête l'écriture (voir « Gestion des erreurs ») mais prépare quand même le briefing.
3. **Briefing de la veille** (et, pour les anecdotes et blagues, les 30 derniers briefings) : relève
   - `anecdote.id`, `anecdote.title` et `joke.id`, `joke.text` déjà publiés : interdits à la réutilisation, même reformulés ;
   - `psg.injuries` en cours (même `id`, historique à prolonger) ;
   - `psg.transfers` en cours (même `id`, `history` à prolonger) ;
   - `gaming.releases` suivies (même `id`) ;
   - les `id` d'articles de la veille, pour ne pas republier un sujet sans fait nouveau.
4. **Actualisations de la veille** dans `data/updates/<veille>/` : elles contiennent l'état le plus récent des dossiers (blessure, mercato, transport).
5. **Bases d'innovations** : lis en entier `data/innovations/dars.json` et `data/innovations/le-dernier-soleil.json` (noms, `id`, catégories, états). Fichier absent = base vide.
6. **Planning** : si un jeton de publication du site t'a été fourni, appelle
   `GET <SITE>/api/v1/schedule?from=<aujourd'hui>T00:00:00+01:00&to=<aujourd'hui + 7 j>T00:00:00+01:00`
   avec `Authorization: Bearer <jeton>`. Garde la réponse pour l'étape 2. Sans jeton, ou en cas d'erreur (`401`, `429`, `503`), passe sans le planning synchronisé : ce n'est pas bloquant.

7. **Contexte et profil** : lis `PROFIL.md` à la racine de `daily-data` s'il existe et contient « Validé le ». Lis aussi `data/contexte.json` si `genereLe` a moins de 24 h, ou `GET /api/v1/daily-context` si un jeton de contexte t'a été fourni (`docs/DAILY-CONTEXT-API.md`). Sans eux, n'invente ni goût, ni horaire, ni habitude.

Le jeton ne doit jamais apparaître dans un fichier, un commit ou un briefing.

---

## Étape 1 — Salutation (`greeting`), rédigée en dernier

- **Source** : le contenu du briefing que tu viens de vérifier.
- **Règle** : une phrase de 48 caractères au plus, pour remplacer le titre de l'accueil (300 au maximum ; au-delà de 48, elle passe sous le titre). Ne mentionne que des faits présents dans le briefing.
- **Ton** : un assistant attentif, à la JARVIS. Tutoiement, phrases courtes, humour léger, « maître » de temps en temps, jamais tous les jours. Parle de la journée du lecteur, jamais du site : « édition publiée », « briefing synchronisé » ou « DAILY est à jour » sont signalés par le contrôle qualité et ne sont pas affichés. Même règle pour `motivation.tip`.
- **Pas de prénom** ni de détail personnel : le site ajoute lui-même le prénom à son propre titre.
- **Champ** : `greeting`.

## Étape 2 — Planning (`schedule`)

- **Source** : la réponse de `GET /api/v1/schedule` (étape 0) ; les mails du jour pour un rendez-vous qui n'y figure pas.
- **Ce que renvoie l'API** :
  - `events` : cours MyGES et éléments saisis à la main. Pour un cours : `title`, `start`, `end` (dates-heures), `room`, `campus`, `teacher`, `status` (`scheduled`, `changed` ou `cancelled`) et `changes` (liste des modifications constatées).
  - `tasks` : tâches ouvertes (`title`, `due`, `priority`, `estimateMinutes`).
  - `projects` : échéances de projets de l'école.
  - `myges` : `status` (`connected`, `expired`, `error`, `disconnected`) et `lastSyncAt`.
- **Ce qu'il faut vérifier** : les cours de la journée, ceux dont `status` vaut `changed` ou `cancelled` (même dans les jours suivants, s'ils concernent la semaine), les échéances (`tasks.due`, `projects`) des 7 prochains jours.
- **Champs** : `schedule` (un élément par événement du jour) :
  - `id` stable (ex. `cours-2027-01-08-matin`), `title` recopié tel quel, `start` et `end` en `HH:MM` heure de Paris, `location` = salle indiquée, `category` (`school` pour un cours ou une échéance d'école, `work`, `appointment`, `personal`, `rest`, `other`) ;
  - `status` : `confirmed` pour un cours lu dans l'API ce matin ; `cancelled` pour un cours annulé ; `assumed` pour un horaire habituel non vérifié ; `tentative` pour un horaire incertain ; sans heure connue, n'écris pas `start` ;
  - `description` : la modification constatée (« Salle changée d'après MyGES », « Annulé d'après MyGES »).
- **Où apparaît quoi** : l'accueil affiche en priorité l'agenda synchronisé quand il contient des éléments pour la journée ; sinon il affiche ton `schedule` ; sinon un planning habituel marqué « non confirmé ». Remplis donc `schedule` quand même : c'est le repli si l'agenda est indisponible, et c'est ce que montrent les archives.
- **Mentions obligatoires** : un cours modifié ou annulé, et une échéance dans les 48 heures, figurent aussi dans la salutation ou dans `description`.
- **MyGES déconnecté** : si `myges.status` vaut `expired`, ajoute un élément `schedule` (`category: "other"`, `priority: "high"`, `status: "confirmed"`, sans heure) : « Reconnecter MyGES (Réglages, Intégrations, MyGES) ». Tu n'as jamais accès aux identifiants MyGES et tu n'en demandes jamais.
- **Sans jeton** : `schedule` ne contient que ce que tu as vérifié ailleurs (mail de convocation, par exemple), sinon il reste vide. Pas de clé `freshness.schedule`.
- **`freshness.schedule`** : heure de l'appel à l'API.

## Étape 3 — Mails importants (`importantEmails`)

- **Source** : la boîte de réception du propriétaire, si tu y as accès dans cette exécution. Sinon, rubrique vide.
- **Ce qu'il faut sélectionner** : ce qui demande une action ou change la journée (convocation, échéance administrative, réponse attendue, livraison, annulation). Pas de lettres d'information ni de publicités.
- **Champs** : `id`, `from` (fonction ou organisme, par exemple « Service des examens de l'école »), `subject`, `date` (date-heure de réception), `summary` (résumé factuel), `action` (ce qu'il faut faire), `deadline` (si le mail en donne une), `priority`, `state` (`urgent`, `action`, `waiting`, `info`, `resolved`), `gmailUrl` facultatif.
- **Règles** : résumé + action + état, **sans recopier** de mot de passe, de code de vérification, de lien de connexion ou de réinitialisation, de numéro de compte, de numéro de dossier sensible. Écris « Un code de connexion a été reçu » et jamais le code.
- **`freshness.importantEmails`** : heure de lecture de la boîte.

## Étape 4 — Météo (`weather`)

- **Ce que fait le site** : il affiche lui-même les prévisions en direct (Open-Meteo). Tu ne publies **aucune** prévision chiffrée.
- **Source** : une prévision officielle pour Paris (Météo-France), et ses vigilances.
- **Champs** : `summary` (une phrase), `advice` (conseil vestimentaire concret), `alert` (uniquement une vigilance officielle en cours, avec son niveau), `checkedAt`, `sources`.
- **`freshness.weather`** : heure de consultation.

## Étape 5 — Transports (`transport`)

- **Source** : uniquement l'information trafic officielle de l'exploitant (page « Info trafic » de la RATP pour la ligne 8, ou son compte officiel), consultée maintenant.
- **Ce qu'il faut vérifier** : l'état de la ligne de métro du trajet habituel (ligne 8), les perturbations en cours et les travaux annoncés pour la journée.
- **Champs** : `line` (`"8"`), `status`, `summary`, `checkedAt` (heure réelle de ta vérification), `disruptions` (`id`, `title`, `kind`, `severity`, `from` et `to` avec les noms exacts des stations, § 4, `start`, `end`, `impactOnTrip`), `alternatives` (recopiées de l'exploitant), `sources`.
- **Règles** :
  - `status: "normal"` uniquement si tu viens de le lire sur la source officielle. Si tu n'as pas pu vérifier : `status: "unknown"`, sans `summary` rassurant.
  - `impactOnTrip` se juge sur le trajet habituel donné dans tes instructions privées ; si tu ne le connais pas, `partial` dès que la ligne est touchée, jamais `none` par supposition.
  - Le site n'affiche un état que pendant 4 heures après `checkedAt` ; au-delà, « État non confirmé ». Une perturbation plus tard dans la matinée = actualisation.
- **`freshness.transport`** : même heure que `checkedAt`.

## Étape 6 — Actualités Monde, France, Paris (`news.world`, `news.france`, `news.paris`)

- **Sources** : communiqués et sites officiels (gouvernement, institutions, préfecture de police, Ville de Paris, organisations internationales), agences de presse, quotidiens nationaux reconnus. Recoupe toute information importante avec au moins deux sources indépendantes, ou une source officielle.
- **Ce qu'il faut vérifier** : la date de l'événement (pas de sujet ancien présenté comme nouveau), les chiffres, l'exactitude des citations, l'absence de doublon avec la veille sans fait nouveau.
- **Volume** : 3 à 5 articles Monde, 3 à 5 France, 1 à 3 Paris, selon l'actualité réelle. Moins s'il n'y a rien de solide.
- **Une** : exactement **un** article `importance: "lead"` (le sujet principal du jour), illustré (`cover` autorisée ou `illustration.wikipedia`), avec des `blocks` (au moins un bloc `text`), `context` et `consequences` quand les sources les donnent. Tu peux aussi le désigner par `headlineArticleId`. Les autres articles sont `major`, `standard` ou `brief`.
- **Champs d'un article** (§ 3) : `id`, `title`, `summary`, `importance`, `confirmation`, `blocks`, `sources` (au moins une, avec `url` de la page précise), `checkedAt` ; facultatifs : `subtitle`, `category`, `urgent`, `context`, `consequences`, `keyFigures`, `tags`, `related`, `publishedAt`.
- **Règles** : pas de Gaza sauf demande ; une citation est recopiée mot pour mot et attribuée (bloc `quote`) ; un même sujet ne figure que dans une rubrique.
- **`freshness.news`** : heure de la dernière vérification.

## Étape 7 — Tech, IA et cybersécurité (`technology`)

- **Sources** : blogs et notes de version officiels des éditeurs, pages de tarifs officielles, avis de sécurité des éditeurs, bases CVE (NVD, CVE.org), catalogue des vulnérabilités exploitées de la CISA, alertes du CERT-FR, dépôts GitHub eux-mêmes, médias technologiques reconnus.
- **Champs** :
  - `technology.articles` : articles (nouveaux modèles, annonces, régulation), même forme qu'à l'étape 6 ;
  - `technology.modelComparisons` : tableaux (`columns`, `rows`, `source`, `asOf`) construits uniquement à partir des chiffres publiés (prix, fenêtre de contexte, résultats de tests publiés par une source nommée) ;
  - `technology.securityAlerts` : `id`, `title`, `cve`, `cvss` (score publié, pas estimé), `severity`, `summary`, `affected`, `fix`, `source` ; priorité aux failles exploitées ou critiques touchant des logiciels courants ;
  - `technology.repositories` : dépôts notables (`name`, `url`, `description`, `language`, `stars` lu sur GitHub, `why`) ;
  - `technology.charts` : graphiques sur données réelles.
- **Règles** : distingue annonce de l'éditeur (`official`) et mesure indépendante (`press`) ; n'écris jamais qu'un modèle « bat » un autre sans le résultat publié qui le montre.
- **`freshness.technology`** : heure de vérification.

## Étape 8 — PSG (`psg`)

- **Ce que DAILY récupère seul** (ne le publie pas) : calendrier, résultats, classements, compositions, événements de match et effectif, depuis un fournisseur de données sportives ; vidéos des chaînes YouTube officielles et diffuseurs de chaque match. `psg.matches` et `psg.standings` restent acceptés par le schéma, mais font doublon : laisse-les vides.
- **Sources** : site et réseaux officiels du club (communiqués, points médicaux, conférences), Ligue de football professionnel, UEFA, médias sportifs nationaux reconnus, journalistes spécialisés identifiés par leur nom.
- **Ce que tu publies** :
  - `psg.news` : actualités du club (avant-match, après-match, déclarations), articles normaux ;
  - `psg.injuries` : infirmerie. `kind` distingue `injury` (blessure annoncée), `rest` (joueur ménagé), `illness`, `suspension`, `other`. **Repos ≠ blessure.** `status` : `out`, `doubtful`, `recovering`, `available`, `unknown`. `expectedReturn` uniquement si une source le donne. Garde l'`id` d'hier et prolonge `history` (renvoyé en entier) ;
  - `psg.transfers` : mercato, un élément par dossier, `stage` (`rumor`, `interest`, `talks`, `agreement`, `medical`, `official`, `denied`, `collapsed`), `confirmation`, `summary`, `updatedAt`, `sources` (au moins une), `history` (renvoyé en entier). `official` uniquement après communiqué d'un des clubs ; un montant (`fee`) seulement tel que rapporté. Détail : § 23 ;
  - `psg.press` : conférences et interviews (`title`, `speaker`, `date`, `url` officielle, `kind`) ;
  - `psg.statistics` : graphiques d'analyse sur données publiées et sourcées.
- **`freshness.psg`** : heure de vérification.

## Étape 9 — Jeux vidéo (`gaming`)

- **Sources** : communiqués et blogs officiels des studios, éditeurs et constructeurs, chaînes officielles (bandes-annonces), médias spécialisés reconnus, mesures de performances publiées par une source nommée avec le matériel de test.
- **Champs** : `gaming.articles` (article + `kind` + `game`), `gaming.releases` (`id` stable par jeu, `date` telle qu'annoncée, `confirmed`, `source`), `gaming.charts`.
- **Règles** : **moteur jamais inventé** ; `engine` seulement s'il est connu, toujours accompagné de `engineConfirmation` (`official` ou `hypothesis`) ; même règle pour chaque ligne de `game.technical` ; `releaseConfirmed: true` seulement si la date vient du studio ou de l'éditeur ; `trailer` uniquement officiel. Détail : § 16.
- **`freshness.gaming`** : heure de vérification.

## Étape 10 — Développement de jeu (`gameDevelopment`)

- **Sources** : présentations techniques de studios, documentation et notes de version des moteurs et outils (Unreal Engine, Unity, Godot, Blender…), publications de recherche, retours d'expérience publiés.
- **Champs** : `gameDevelopment.articles` (articles normaux, sans `kind` ni `game`), `gameDevelopment.charts`.
- **Règle** : explique ce que la technique change concrètement pour une petite équipe ; pas de liste de liens sans analyse ; un sujet présent ici n'est pas répété dans `gaming`. Détail : § 17.
- **`freshness.gameDevelopment`** : heure de vérification.

## Étape 11 — Innovations DARS et Le Dernier Soleil

- **Bases** : `data/innovations/dars.json` et `data/innovations/le-dernier-soleil.json` dans `daily-data` (lues à l'étape 0). Contraintes et sujets de veille de chaque projet : § 18.7 et § 18.8.
- **Sources** : uniquement des sources officielles pour la fiche (`officialSource` : site de l'éditeur, dépôt officiel, publication).
- **Mise à jour cumulative, sans doublon** (§ 18.4) :
  1. relis le fichier JSON le plus récent juste avant d'écrire ;
  2. cherche la technologie par `id`, puis par nom normalisé (minuscules, sans accents ni ponctuation) et par ses anciens noms ;
  3. fiche existante : modifie-la sur place, sans changer `id` ni `discoveredAt` ; `updatedAt` = date du jour ; changement d'état = une ligne **ajoutée** à `history` ;
  4. fiche nouvelle : fiche complète à la fin de `items`, `discoveredAt` = date du jour, `status: "to-study"` (ou `promising` / `to-test` si justifié), première ligne d'`history` ;
  5. réécris le fichier entier (toutes les fiches existantes), `updatedAt` racine = heure réelle, un commit par fichier : `innovations(dars): ajout de <nom>` ;
  6. ou, avec un jeton : `PATCH /api/v1/innovations/<projet>` (§ 18.5), qui fait lui-même la recherche de doublon.
- **Renvois dans le briefing** : `darsInnovations` et `lastSunInnovations` contiennent seulement `{ "id", "note", "isNew" }` vers des fiches **déjà écrites** dans la base (`isNew: false` pour une fiche actualisée).
- **Journée sans découverte pertinente** : `"darsInnovations": []` et `"lastSunInnovations": []`, aucune fiche ajoutée. C'est la bonne réponse. Ne remplis jamais artificiellement.
- **Jamais** `validated` ni `integrated` sans indication explicite du propriétaire ; jamais de modification de DARS, du jeu ou de son scénario.
- **`freshness.darsInnovations` et `freshness.lastSunInnovations`** : heure de la veille, même si les listes sont vides.

## Étape 12 — Chabbat (`shabbat`), le vendredi uniquement

- **Ce que fait le site** : le vendredi, il récupère aussi les horaires en direct (Hebcal, Paris).
- **Source** : Hebcal pour Paris (`https://www.hebcal.com/shabbat?geonameid=2988507`) ; pour le résumé de la paracha, une source de référence nommée.
- **Champs** : `parasha` (nom tel que donné par la source), `summary` (deux ou trois phrases, factuelles), `date` (date du **samedi**), `candleLighting` et `havdalah` (dates-heures recopiées de la source), `convention` (convention de calcul de la source : allumage 18 minutes avant le coucher du soleil, sortie à la tombée de la nuit), `sources`.
- **Règles** : horaires uniquement recopiés d'une source consultée ; sinon `"shabbat": null`. Les autres jours : `"shabbat": null`.
- **`freshness.shabbat`** : heure de consultation (vendredi seulement).

## Étape 13 — Motivation, conseil, anecdote, blague

- **`motivation.text`** : une phrase courte, en rapport avec la journée (examen, échéance, match) ; citation seulement si elle est exacte et attribuée.
- **`motivation.tip`** : un conseil concret, applicable aujourd'hui.
- **`anecdote`** : anecdote d'histoire de l'informatique **vérifiable** : `id` qui décrit son contenu (`anecdote-premier-bug-informatique`), `title`, `text`, `year`, `source` consultée (encyclopédie, musée, archive, publication). Jamais une anecdote déjà publiée (étape 0), même reformulée.
- **`joke`** : blague **originale**, courte, bienveillante ; `id` qui décrit son sujet ; jamais déjà publiée.
- **`freshness.motivation`** : heure de rédaction.

---

## Contrôle qualité final (08:40)

1. **Valide l'édition avec le validateur** : avec un jeton, `POST <SITE>/api/v1/validate` (corps : le briefing). `valid` doit valoir `true` et `errors` être vide ; lis `warnings` et corrige ce qui peut l'être (règles : § 25). Sans jeton, valide contre `docs/CHATGPT-BRIEFING-SCHEMA.json` (JSON Schema) si ton environnement le permet, puis relis les règles du § 25 une à une.
2. **Parcours `docs/CHATGPT-BRIEFING-CHECKLIST.md`**, partie « Avant de publier ». Ne publie pas tant qu'une ligne est fausse.
3. **Après la publication** : partie « Après la publication » de la même liste (GitHub Action, `GET /api/v1/briefings/latest`, § 9 et § 27). Ne déclare jamais une publication réussie sans contrôle.

---

## Publication (08:45)

1. Crée ou remplace `data/briefings/AAAA-MM-JJ.json` sur `main` de **`NoamL55/daily-data`**, en **un seul commit**.
2. Message de commit : `briefing(AAAA-MM-JJ): publication` (`briefing(AAAA-MM-JJ): republication complète` si tu remplaces le fichier dans la journée).
3. Ou, avec un jeton : `POST <SITE>/api/v1/briefings` (corps : le briefing). Le site valide puis écrit le fichier dans `daily-data`.
4. **Idempotence** :
   - par l'API, renvoyer exactement le même contenu répond `"status": "unchanged"` sans rien écrire ;
   - dans GitHub, si le fichier du jour existe déjà avec le même contenu, ne crée pas de commit vide ;
   - si la tâche est relancée le même jour, relis d'abord le fichier du jour et les actualisations déjà présentes dans `data/updates/AAAA-MM-JJ/` : une republication complète doit reprendre tout ce qui reste vrai, car toutes les actualisations dont `updatedAt` est antérieur ou égal à celui du nouveau briefing cessent de s'appliquer. Préfère une actualisation quand seule une rubrique change.
5. Ne supprime et ne renomme jamais le fichier d'un autre jour.

---

## Actualisations dans la journée

Une actualisation est un **nouveau** fichier `data/updates/AAAA-MM-JJ/HHMM-sujet.json` dans `daily-data` (nom : minuscules, chiffres, points, tirets ; 81 caractères au plus avant `.json`), ou un `PATCH /api/v1/briefings/AAAA-MM-JJ` avec un jeton. `updatedAt` doit être **strictement postérieur** à celui du briefing du jour. Mécanique de fusion : § 4 (listes fusionnées par `id`, `history` et `sources` remplacés en entier).

| Déclencheur | Quoi publier | Ne pas publier |
| --- | --- | --- |
| Match du PSG terminé | Seulement ce que le site n'a pas : réactions officielles, conférence d'après-match (`psg.press`), blessure survenue pendant le match (`psg.injuries`), article d'analyse sourcé (`psg.news`) | Score, buteurs, classement : le site les récupère seul |
| Nouvelle blessure ou évolution | Élément `psg.injuries` (complet s'il est nouveau ; sinon `id` + champs modifiés + `history` complet) | Un joueur ménagé classé comme blessé |
| Mercato | Élément `psg.transfers` (même `id`, nouveau `stage`, `confirmation`, `summary`, `updatedAt`, `sources` et `history` complets) | Une rumeur isolée présentée comme une avancée |
| Perturbation de la ligne de métro | `transport` complet avec `checkedAt` réel, puis retour à la normale après vérification (`status: "normal"`, `disruptions: []`) | Un « trafic normal » non vérifié |
| Alerte (sécurité critique, vigilance météo, événement majeur) | Élément de `technology.securityAlerts`, `weather.alert` ou nouvel article | Une information non recoupée |
| Cours annulé ou déplacé dans la journée | Élément `schedule` (même `id`, `status`, `description`) | — |

Exemple validé (dossier fictif) : le dossier de mercato `mercato-nom-joueur-in` passe de « discussions » à « accord ». `sources` et `history` sont renvoyés en entier (fichier `data/updates/2027-01-08/1820-psg-mercato-accord.json`) :

```json
{
  "schemaVersion": "1.0",
  "date": "2027-01-08",
  "updatedAt": "2027-01-08T18:20:00+01:00",
  "note": "Mercato : accord annoncé par le club vendeur",
  "patch": {
    "psg": {
      "transfers": [
        {
          "id": "mercato-nom-joueur-in",
          "stage": "agreement",
          "confirmation": "official",
          "summary": "Le club vendeur annonce un accord avec le PSG ; visite médicale non encore annoncée.",
          "updatedAt": "2027-01-08T18:18:00+01:00",
          "sources": [
            { "name": "Communiqué du club vendeur", "url": "https://www.example.org/communique-club", "kind": "official", "publishedAt": "2027-01-08T18:00:00+01:00" }
          ],
          "history": [
            { "date": "2027-01-04", "stage": "rumor", "note": "Première mention, source unique." },
            { "date": "2027-01-08", "stage": "talks", "note": "Discussions rapportées par deux médias." },
            { "date": "2027-01-08", "stage": "agreement", "note": "Accord annoncé par le club vendeur." }
          ]
        }
      ]
    },
    "freshness": { "psg": "2027-01-08T18:18:00+01:00" }
  }
}
```

Après chaque actualisation : Action verte, et, avec un jeton, le nom du fichier présent dans `appliedUpdates` de `GET /api/v1/briefings/latest` (et `rejectedUpdates` vide).

---

## Gestion des erreurs et cas particuliers

| Situation | Conduite |
| --- | --- |
| Pas d'accès à `daily-data` (401, 403, 404) | Ne publie nulle part ailleurs (jamais dans le dépôt public). Dis au propriétaire ce qui a échoué et le code d'erreur, garde le briefing prêt, publie dès que l'accès revient (§ 13). |
| Jeton du site absent ou refusé (401) | Publie par GitHub ; planning sans l'API (étape 2). Après 10 refus en 10 minutes, l'API répond 429 : n'insiste pas, signale-le. |
| API du site en 502 ou 503 | La publication par GitHub reste valable ; note-le dans `coordination/CHATGPT-VERS-DEV.md` de `daily-data`. |
| Quota ou limite atteinte en cours de route | Publie immédiatement ce qui est vérifié (rubriques manquantes laissées vides, sans `freshness`), puis complète par des actualisations. |
| Source indisponible | Utilise une autre source fiable du même type ; sinon laisse la rubrique vide. Transport : `status: "unknown"`. |
| Action « Valider les briefings » rouge | Lis les messages (`chemin.du.champ : raison`), corrige, republie. Le site continue d'afficher le dernier briefing valide en attendant. |
| Contenu refusé « semble contenir un secret » | Retire la valeur (code, numéro, jeton) ; une simple mention du mot est acceptée. |
| Jour férié | Le planning reflète l'API (les cours n'y figurent pas s'ils n'ont pas lieu) ; signale la fermeture des services utiles seulement si une source officielle l'annonce ; transports : vérifie les horaires adaptés sur la source officielle. |
| Vacances scolaires | Planning souvent vide : c'est normal, n'y ajoute rien d'habituel. Les autres rubriques sont inchangées. |
| Week-end | Même procédure ; le planning peut être vide. |
| Aucune actualité solide dans une rubrique | Rubrique vide. Ne jamais remplir pour « faire complet ». |
| Briefing déjà publié ce jour (relance de la tâche) | Ne republie pas en entier sans raison ; fais une actualisation (voir « Publication », idempotence). |

---

## Exemple complet d'une journée

L'exemple de référence est `docs/CHATGPT-BRIEFING-EXAMPLE.json` : un **vendredi** fictif (`"demo": true`, titres marqués `[DÉMO]`, adresses `example.org`) avec toutes les rubriques, Chabbat compris, et les champs enrichis du § 24. Il passe le validateur sans erreur ni avertissement (test automatique `tests/unit/briefing-validator.test.ts`). N'en recopie aucune valeur ; chaque valeur réelle vient d'une source consultée, et un vrai briefing ne porte jamais `"demo": true`.

---

# Partie B — Référence détaillée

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

Plan de la partie B : sections 1 à 15 pour le briefing quotidien ; sections 16 à 19 pour les jeux vidéo, le développement de jeu et les innovations ; sections 20 à 23 pour le planning, le PSG (dont le mercato) et les vidéos. Partie C : champs enrichis (§ 24), validateur (§ 25), corrections (§ 26), publication incomplète (§ 27). La liste de contrôle est dans `docs/CHATGPT-BRIEFING-CHECKLIST.md`.

Chaque édition est son propre fichier : publier le briefing d'un jour ne remplace jamais celui d'un autre jour. Ne supprime et ne renomme jamais un fichier d'une date passée.

Le site lit `data/` directement dans `NoamL55/daily-data` à chaque affichage (cache de 20 secondes). Un commit sur `main` de ce dépôt est donc visible en moins d'une minute, sans redéploiement. Il n'y a rien d'autre à déclencher.

**Le dépôt de code est public** : n'écris jamais d'information personnelle du propriétaire dans un fichier ou un message de commit du dépôt public (tu n'y écris de toute façon rien). Dans `daily-data`, qui est privé, les briefings restent soumis aux règles de contenu de la section 14 (aucun secret, aucune donnée sensible).

## 2. Publier le briefing du jour

1. Calcule la date du jour **à Paris** (`Europe/Paris`), au format `AAAA-MM-JJ`.
2. Lis les briefings des jours précédents dans `data/briefings/` de `NoamL55/daily-data` (au moins les 30 derniers) pour éviter les doublons (voir section 8).
3. Construis le JSON complet (squelette en section 3, exemple complet : `docs/CHATGPT-BRIEFING-EXAMPLE.json`).
4. Contrôle-le : validateur (§ 25) et `docs/CHATGPT-BRIEFING-CHECKLIST.md`.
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

Les exemples complets, avec toutes les rubriques, sont `docs/CHATGPT-BRIEFING-EXAMPLE.json` (référence pour ChatGPT, champs enrichis compris) et `examples/briefing.example.json` (exemple du site) : données de démonstration fictives, marquées `"demo": true`. N'en recopie aucune donnée et ne mets jamais `"demo": true` dans un vrai briefing.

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

**Référence complète : `docs/CHATGPT-IMAGE-GUIDE.md`** (moteur d'images du site, sujets à illustrer, galeries, licences). Ce qui suit est le minimum à respecter ; le validateur (§ 25) refuse une adresse de page au lieu du fichier, un hôte d'agence ou de réseau social, et une image sous licence d'attribution sans `credit`.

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

Où placer une image : `cover` d'un article, `gallery` d'un article (24 au plus), bloc `image`, bloc `gallery` (1 à 24 images), `photo` d'un joueur ou d'une blessure, `logo` d'une équipe. N'utilise pas deux fois la même image dans une édition.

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

Champs obligatoires : `id`, `type`, `title`, `data` (ou des séries en points, § 24.5), `source` (au minimum `name`), `asOf` (date de référence des données). Facultatifs utiles : `period` (période couverte) et `verifiedAt` (heure de vérification réelle). Les données doivent être réelles et sourcées : jamais de valeur estimée ou inventée pour remplir un graphique.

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
- `reliability` (facultatif) précise le niveau de fiabilité : `official`, `confirmed`, `reliable-journalist`, `analysis`, `rumor`, `unconfirmed` (§ 24.1). Il doit rester cohérent avec `kind`.
- Chaque article a **au moins une source** (`sources`, obligatoire, 1 minimum).
- Sources obligatoires aussi pour : chaque graphique, chaque match (`source`), chaque classement, chaque blessure, chaque comparaison de modèles, chaque alerte de sécurité, l'anecdote.
- `checkedAt` = heure à laquelle tu as réellement consulté la source.
- `freshness` à la racine indique, par rubrique, l'heure de la dernière vérification réelle. Clés permises : `schedule`, `importantEmails`, `weather`, `transport`, `news`, `technology`, `github`, `psg`, `shabbat`, `motivation`, `gaming`, `gameDevelopment`, `darsInnovations`, `lastSunInnovations`.

N'indique jamais une source que tu n'as pas consultée. Une source sans `url` n'est pas consultable par le lecteur : un article dont aucune source n'a d'adresse est signalé.

## 8. Éviter les doublons

- Chaque `id` est **stable** : le même sujet garde le même `id` tout au long de la journée, et d'une actualisation à l'autre. Forme recommandée : minuscules, chiffres et tirets, par exemple `2026-12-21-budget-vote-assemblee`. Caractères permis : lettres, chiffres, point, tiret, tiret bas ; premier caractère alphanumérique ; 120 caractères maximum.
- Dans un même briefing, un `id` ne peut apparaître qu'une fois dans chacune de ces listes, sinon le briefing est refusé : `schedule` ; `importantEmails` ; l'ensemble de **tous les articles** (`news.world`, `news.france`, `news.paris`, `technology.articles`, `psg.news`, `gaming.articles`, `gameDevelopment.articles` confondus) ; `psg.matches` ; `psg.injuries` ; `psg.players`.
- Un même sujet ne figure que dans une seule rubrique.
- Une blessure suivie sur plusieurs jours garde le même `id` d'un briefing à l'autre.
- Anecdote et blague : avant de publier, lis `anecdote.id` et `joke.id` (et leurs textes) dans les briefings précédents. Ne réutilise jamais une anecdote ou une blague déjà publiée, même reformulée. Donne à chacune un `id` qui décrit son contenu (ex. `anecdote-tour-eiffel-peinture`), pas un numéro. Le site ne fait pas ce contrôle. La GitHub Action signale par un simple avertissement (sans échec) un `id` d'anecdote ou de blague déjà utilisé à une autre date ; elle ne détecte pas une reformulation sous un autre `id`. Le contrôle repose donc sur toi.
- Avant une actualisation, lis le briefing du jour et les fichiers déjà présents dans `data/updates/AAAA-MM-JJ/` pour reprendre les `id` existants.

## 9. Vérifier la publication

Fais ces contrôles dans l'ordre, après chaque commit. Avant le commit, valide avec `POST /api/v1/validate` (§ 25).

1. **GitHub Action « Valider les briefings »** du dépôt `NoamL55/daily-data`. Elle s'exécute à chaque push qui touche `data/`. Consulte le résultat du dernier commit sur `main`. Verte : les fichiers sont valides. Rouge : lis le journal, corrige, publie de nouveau. En cas d'échec, GitHub envoie aussi un e-mail au propriétaire. Même verte, lis la liste « avertissements » du journal : `[qualité]` (article `lead` ou `major` sans `cover` ni `illustration`, ligne de métro absente), anecdote ou blague déjà utilisée à une autre date, renvoi vers une fiche d'innovation absente, actualisation sans briefing complet. Corrige ce qui peut l'être par une actualisation.
2. **API du site**, si un jeton de publication t'a été fourni : `GET <SITE>/api/v1/briefings/latest` avec l'en-tête `Authorization: Bearer <jeton>`. Attends 30 à 60 secondes après le commit. Contrôle dans la réponse :
   - `date` est la date du jour et `isToday` vaut `true` ;
   - `publication.state` vaut `"published"` (`"waiting"` signifie que le site affiche encore un briefing plus ancien) ;
   - `publication.failures` est vide ;
   - après une actualisation : son nom de fichier figure dans `appliedUpdates` et `rejectedUpdates` est vide.
3. **Le site**, si tu n'as pas de jeton : demande au propriétaire de vérifier l'heure de dernière publication en page d'accueil.

4. **Le contenu servi** : dans la réponse de `GET /api/v1/briefings/latest`, vérifie que les rubriques publiées sont bien présentes (nombre d'articles par rubrique, `transport.checkedAt`, `freshness`), et qu'aucune n'a disparu par rapport à ce que tu as envoyé. Sinon : § 27.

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
| « Republication incomplète refusée » | Briefing complet qui omet des rubriques déjà publiées | Publie une actualisation (§ 4), ou envoie les rubriques à vider explicitement vides (§ 25). |
| `valid: false` au validateur, schéma respecté | Erreur éditoriale (§ 25) | Corrige d'après `errors` (chaque message donne la rubrique et le chemin du champ). |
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

Elle est dans `docs/CHATGPT-BRIEFING-CHECKLIST.md` (avant et après publication). Ne publie pas tant qu'une ligne est fausse.

---

## Jeux vidéo, développement de jeu et innovations (§ 16 à § 19)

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
- **Les appareils du propriétaire sont décrits dans `data/materiel.json` du dépôt privé.** Renseigne `hardware.compatibility` honnêtement, d'après les exigences publiées :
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

Ne recommande pas systématiquement la technologie la plus puissante : si elle ne tient pas sur le matériel disponible, renseigne `hardware.compatibility` à `"incompatible"` ou `"limited"` et dis-le dans `hardware.detail`.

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

**Rubriques affichées par le site.** Pour qu'une fiche se range dans la bonne rubrique, `category` reprend l'un de ces libellés : `Moteurs`, `Rendu et éclairage`, `Gameplay et IA`, `Animation et personnages`, `Cinématiques et narration`, `Musique et audio`, `Création d'assets`. Les images libres des fiches (`images`, avec `credit`, `license` et `source`) alimentent la galerie d'inspirations.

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
- Mode opératoire détaillé (quoi recopier dans `schedule`, quel `status`) : partie A, étape 2.

## 21. PSG : ce que DAILY récupère seul

Le calendrier, les résultats, les classements, les compositions, les événements de match et l'effectif viennent directement d'un fournisseur de données sportives (TheSportsDB, offre gratuite, données partielles et en léger différé). **Ne les recopie pas dans le briefing.** Concentre-toi sur ce qu'un fournisseur ne donne pas :

- infirmerie (`psg.injuries`, avec niveau de confirmation) ;
- mercato : rumeurs, discussions, officialisations (`psg.transfers`, section 23) ;
- actualités, conférences et déclarations (`psg.news`, `psg.press`) ;
- graphiques d'analyse sourcés (`psg.statistics`).

`psg.matches` et `psg.standings` restent acceptés, mais ils font doublon avec les données du fournisseur.

## 22. Vidéos

DAILY affiche seul les vidéos des chaînes YouTube officielles (PSG, Ligue 1, UEFA, beIN SPORTS France, CANAL+ Sport) et les diffuseurs officiels de chaque match. Dans un article, un bloc `video` doit pointer vers une vidéo **officielle** (`https://www.youtube.com/watch?v=…` d'une chaîne officielle) ; jamais vers un flux non autorisé. Renseigne si possible `platform`, `channel`, `official: true` et `duration` (§ 24.7).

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

Faire avancer le dossier dans la journée : actualisation (section 4) avec le même `id`, les champs modifiés, et `sources` et `history` complets. Exemple complet : partie A, « Actualisations dans la journée ».

---

# Partie C — Champs enrichis, validateur, corrections

## 24. Champs enrichis (tous facultatifs)

Ces champs sont **facultatifs** : un briefing qui ne les utilise pas reste valide. Exemple de chacun dans `docs/CHATGPT-BRIEFING-EXAMPLE.json`. Ne les remplis qu'avec des informations sourcées ; un champ vide vaut mieux qu'un champ deviné.

### 24.1 Fiabilité (`reliability`)

Plus fine que `confirmation` (qui reste accepté et doit rester cohérent avec elle). Sur un article et sur une source.

| Valeur | Sens | `confirmation` compatible |
| --- | --- | --- |
| `official` | Communiqué ou site officiel | `official` |
| `confirmed` | Confirmé par plusieurs sources indépendantes | `official`, `press` |
| `reliable-journalist` | Journaliste ou média fiable | `press` |
| `analysis` | Analyse ou opinion signée | `press`, `unconfirmed` |
| `rumor` | Rumeur | `rumor`, `unconfirmed` |
| `unconfirmed` | Non confirmé | `rumor`, `unconfirmed` |

Une combinaison incompatible (`confirmation: "official"` avec `reliability: "rumor"`) est signalée par le validateur.

### 24.2 Article détaillé (`body`, `sections`)

- `body` : texte continu (paragraphes séparés par une ligne vide, `**gras**` et `[lien](https://…)` acceptés), affiché avant les blocs.
- `sections` : parties avec intertitre, 20 au plus : `{ "title": "…", "text": "…", "blocks": [ … ] }` (`text` et `blocks` facultatifs, `id` facultatif).
- Ordre d'affichage : `body`, puis `blocks`, puis chaque section (intertitre, texte, blocs). Fonction de référence : `articleContentBlocks` dans `src/lib/schema/briefing.ts`.
- `blocks` reste accepté et suffit pour un article court.

### 24.3 Entités citées (`entities`) et sujets à illustrer (`subjects`)

- `entities` : personnes, équipes, entreprises, organisations, produits, lieux, événements, œuvres cités dans l'article (20 au plus) : `{ "name", "type", "role"?, "wikipedia"?, "commons"?, "wikidata"? }`. `type` vaut `person`, `team`, `company`, `organization`, `product`, `place`, `event`, `work` ou `other`. `wikipedia` = article exact (`fr:Parc des Princes`), `wikidata` = `Q` suivi de chiffres. Sert au moteur d'images et à la recherche.
- `subjects` : liste simple des sujets à illustrer, du plus central au moins central (règles : `docs/CHATGPT-IMAGE-GUIDE.md`).
- Un article `lead` ou `major` sans `cover`, `gallery`, `illustration`, `subjects` ni entité illustrable (`wikipedia` ou `commons`) est signalé.

### 24.4 Liens et suggestions d'actions

- `links` (article, 12 au plus) : `{ "label", "url" (https), "kind"? }`, `kind` = `official`, `source`, `document`, `video`, `ticket`, `live`, `other`.
- `actions` (article, 6 au plus ; racine du briefing, 12 au plus) : suggestions **concrètes** pour le lecteur, jamais exécutées automatiquement : `{ "id"?, "label", "href"?, "kind", "due"? }`. `href` = `https://…` ou chemin interne du site commençant par `/` (`/planning`, `/psg`). `kind` = `read`, `watch`, `open`, `task`, `reminder`, `calendar`, `check`, `other` (défaut). Toute autre forme d'adresse (`javascript:`, `//…`) est refusée.

### 24.5 Graphiques : période, vérification, séries en points

En plus des champs du § 6 :

- `period` : période couverte (« saison 2026-2027 », « 1er au 20 décembre 2026 ») ;
- `verifiedAt` : heure de la dernière vérification réelle des données ;
- `series[].points` : autre façon d'écrire les données, série par série : `[{ "x": "J1", "y": 3 }, …]` (`y` nombre ou `null` pour une valeur manquante). Si au moins une série porte des points, le site **recalcule** `data` à partir des points (ils font foi) ; `data` peut alors être omis.

```json
{ "id": "ex-points", "type": "line", "title": "Points cumulés", "period": "saison 2026-2027", "xKey": "journee",
  "series": [
    { "key": "psg", "label": "PSG", "points": [{ "x": "J1", "y": 3 }, { "x": "J2", "y": 6 }] },
    { "key": "om", "label": "OM", "points": [{ "x": "J1", "y": 1 }, { "x": "J2", "y": 4 }] }
  ],
  "source": { "name": "Source fictive", "url": "https://www.example.org/" }, "asOf": "2026-12-21", "verifiedAt": "2026-12-21T08:10:00+01:00" }
```

Jamais de valeur fictive, estimée ou interpolée.

### 24.6 Tableaux, statistiques, chiffres clés

- Bloc `table` : `columns` et `rows` comme avant, plus `id`, `title`, `asOf`, `verifiedAt` facultatifs ; `source` recommandée.
- Bloc `stat` : plus `period` et `verifiedAt`.
- `keyFigures[]` : plus `unit` et `source`.

### 24.7 Vidéos

Bloc `video` : `url` (https) et `title` obligatoires ; `platform` (`youtube`, `dailymotion`, `vimeo`, `twitch`, `official-site`, `other`), `channel` (chaîne ou compte officiel), `official` (`true` = publiée par l'ayant droit), `duration` (`3:12`, `1:02:45` ou ISO 8601 `PT3M12S`), `publishedAt`. `provider` reste accepté. Seuls les liens officiels sont permis (§ 22) ; seules les adresses YouTube sont intégrées dans la page, les autres sont affichées comme liens.

### 24.8 Anecdote et blague

`anecdote` et `joke` existent depuis la première version, chacun avec un `id` obligatoire qui décrit son contenu. Le validateur compare l'`id` **et le texte** aux éditions précédentes (§ 25).

## 25. Validateur avant publication

Le validateur éditorial (`src/lib/quality.ts`) complète la validation du schéma. Il s'exécute :

- par `POST <SITE>/api/v1/validate` (avec jeton) : réponse `{ "valid", "errors": [], "warnings": [], "infos": [], "issues": [], "briefing" }`. `valid: false` dès qu'il y a une erreur. Les éditions déjà publiées du dépôt sont relues (60 au plus) pour l'anti-répétition ;
- dans la GitHub Action « Valider les briefings » de `daily-data` (`npm run validate:data`), sur l'**état servi** de chaque édition (briefing + actualisations valides) ; les erreurs éditoriales d'une **édition passée** y deviennent des avertissements ;
- dans l'administration du site (prévisualisation).

Erreurs (à corriger avant de publier) :

| Code | Règle |
| --- | --- |
| `schema` | Le schéma n'est pas respecté (champ obligatoire manquant, type, format) |
| `file-date` | `date` différente du nom du fichier |
| `future-date` | `generatedAt`, `updatedAt`, un `checkedAt`, un `verifiedAt`, une valeur de `freshness` ou le `updatedAt` d'un dossier de mercato est dans le futur (tolérance : 5 minutes) |
| `schedule-time` | Heure de fin avant l'heure de début |
| `course-date` | Résumé de cours daté après l'édition |
| `match-status` | Match `finished` sans score ou dont le coup d'envoi est postérieur à la mise à jour ; `live` avant le coup d'envoi ; plus de buteurs que de buts |
| `shabbat-time` | Allumage des bougies postérieur à la havdala |
| `duplicate-id` | Identifiant en double dans `psg.transfers`, `psg.press`, `psg.statistics`, les listes de `technology`, `gaming.releases`, les graphiques, `courseSummaries`, `github.repositories`, `transport.disruptions`, les renvois d'innovations, `actions`, les infirmeries de `football` (les articles, `schedule`, `importantEmails`, `psg.matches`, `psg.injuries`, `psg.players` sont déjà contrôlés par le schéma) |
| `headline` | `headlineArticleId` ne désigne aucun article |
| `article-incomplete` | Titre ou résumé vide |
| `image-url` | Adresse d'image mal formée, non https, ou adresse d'une **page** (Wikipédia, page `File:` de Commons, vidéo YouTube) au lieu du fichier |
| `image-host` | Hôte refusé : banques payantes et agences (Getty, iStock, Shutterstock, Alamy, AFP, Reuters, AP…), réseaux sociaux, miniatures de moteurs de recherche |
| `image-license` | Licence qui impose de citer l'auteur (CC BY, CC BY-SA, GFDL, Licence ouverte…) sans `credit` ; image Wikimedia sans `license` |
| `source-name`, `source-url`, `link-url` | Source sans nom ; adresse de source, de lien ou de vidéo mal formée |
| `reused-anecdote`, `reused-joke` | Anecdote ou blague déjà publiée à une autre date : même `id`, même texte, ou même titre d'anecdote |

Avertissements (à corriger dès que possible, sans bloquer) : rubrique remplie sans heure de vérification (`unverified-section`) ou vérifiée plus de 24 h avant la rédaction (`stale-section`) ; `updatedAt` antérieur à `generatedAt` ; score sur un match à venir ; match passé toujours « à venir » ; étape de mercato incohérente avec sa confirmation ; transport affiché sur une vérification de plus de 4 h ; résumé de moins de 40 caractères ; article sans aucune source avec URL ; article important sans image ni sujet à illustrer ; fiabilité incompatible avec la confirmation ; deux articles de même titre ; même image deux fois ; image sans licence ou sans crédit ; image d'un hôte inconnu sans page d'origine ; adresse d'exemple (`example.org`) hors données de démonstration ; graphique sans données ou série absente des données ; article associé (`related`) introuvable ; anecdote ou blague très proche d'une précédente (reformulation probable) ; pas d'état de la ligne 8.

Informations : brouillon, absence d'article `lead`, article important sans contenu détaillé, rubrique vide, pas d'anecdote, aucune `freshness`, mails non vérifiés.

**Republication complète protégée.** Si un briefing complet republié pour une date déjà publiée **omet** (clé absente) une rubrique ou une sous-liste qui contient du contenu dans l'édition publiée (`schedule`, `importantEmails`, `courseSummaries`, `darsInnovations`, `lastSunInnovations`, et chaque liste de `news`, `technology`, `psg`, `football`, `gaming`, `gameDevelopment`), le site refuse la publication : c'est presque toujours une actualisation envoyée au mauvais endroit. Pour modifier une rubrique, publie une actualisation (§ 4). Pour vider volontairement une rubrique, envoie-la vide (`[]`).

Une actualisation partielle ne peut pas effacer l'édition : elle est écrite dans un fichier à part, le résultat fusionné est revalidé, et une actualisation qui rendrait l'édition invalide (par exemple `"news": null`) est refusée ou ignorée ; l'édition complète reste servie.

## 26. Corriger une erreur publiée

| Erreur | Correction |
| --- | --- |
| Fait erroné dans un article (chiffre, nom, date) | Actualisation : même `id` d'article, champs corrigés (`summary`, `blocks`… renvoyés en entier) ; si l'erreur était visible, ajoute un bloc `{ "type": "alert", "level": "info", "title": "Correction", "text": "…" }` qui dit ce qui a été corrigé |
| Article qui n'aurait pas dû paraître | Actualisation avec `{ "id": "…", "_delete": true }` dans la liste concernée |
| Score, statut de match, horaire faux | Actualisation de l'élément (même `id`) avec les bonnes valeurs ; un `score` faux ne peut pas être retiré : supprime l'élément (`_delete`) et recrée-le avec un autre `id` |
| Mauvaise image | Actualisation de l'article avec une nouvelle `cover` (ou `gallery` complète) ; pour retirer une couverture sans la remplacer, republie le briefing complet |
| Anecdote ou blague déjà publiée | Actualisation qui remplace `anecdote` ou `joke` par un contenu nouveau, avec un nouvel `id` |
| Briefing complet invalide | Le site reste sur la dernière version valide : corrige et republie le fichier complet |
| Actualisation fautive | Supprime son fichier dans `data/updates/AAAA-MM-JJ/` ou publie une actualisation qui corrige (§ 11) |
| Mauvaise date de fichier | Republie au bon nom ; ne supprime jamais le fichier d'une autre date sans demande du propriétaire |

Ne réécris jamais l'historique Git et ne supprime jamais une édition passée.

## 27. Identifier une publication incomplète

Une publication est incomplète quand :

- `GET /api/v1/briefings/latest` renvoie `isToday: false`, `publication.state` différent de `"published"`, ou des `publication.failures` ;
- une actualisation n'apparaît ni dans `appliedUpdates` ni dans `rejectedUpdates` (heure ou nom de fichier non conformes), ou apparaît dans `rejectedUpdates` ;
- la GitHub Action ou `POST /api/v1/validate` signale `unverified-section` (rubrique non vérifiée), `missing-image`, `article-incomplete`, `chart-data`, `no-transport`, ou des rubriques vides alors que la tâche les prévoyait ;
- la page d'accueil affiche « État non confirmé » pour la ligne 8, ou un planning « non confirmé » alors que tu l'as vérifié ;
- un message de refus « Republication incomplète refusée » est renvoyé (§ 25).

Conduite : complète par une actualisation (jamais en republiant un fichier amputé), puis contrôle de nouveau (§ 9). Si une rubrique n'a pas pu être vérifiée, laisse-la vide et sans `freshness` : c'est une information honnête, pas un oubli.
