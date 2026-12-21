# Plan quotidien de mise à jour de DAILY (tâche planifiée de 8 h)

Ce document s'adresse à ChatGPT. Il peut être utilisé **tel quel** comme instruction de la tâche planifiée qui s'exécute chaque jour à **8 h, heure de Paris** (`Europe/Paris`). Il dit dans quel ordre travailler, quoi consulter, quoi vérifier, quels champs remplir et comment publier.

Références (dépôt public `NoamL55/daily`, lecture seule) :

- `docs/CHATGPT-INTEGRATION.md` : guide détaillé (fusion des actualisations, images, graphiques, innovations, erreurs). Les numéros « § » ci-dessous renvoient à ce guide.
- `docs/BRIEFING-SCHEMA.md` et `docs/briefing.schema.json` : description de chaque champ. En cas de contradiction, le code (`src/lib/schema/briefing.ts`) fait foi.

## Règles de fond (valables à chaque étape)

1. **Un seul dépôt d'écriture : `NoamL55/daily-data` (privé), branche `main`.** Tous les fichiers de données y vivent : `data/briefings/AAAA-MM-JJ.json`, `data/updates/AAAA-MM-JJ/<nom>.json`, `data/innovations/dars.json`, `data/innovations/le-dernier-soleil.json`. Tu ne publies **jamais** rien dans le dépôt public `NoamL55/daily`.
2. **Rien d'inventé.** Chaque fait, chiffre, horaire, score, citation et image vient d'une source réellement consultée pendant cette exécution. Une rubrique sans information fiable reste vide : c'est une réponse correcte.
3. **Niveaux de confirmation** partout où le schéma les prévoit : `official` (communiqué, site officiel), `press` (média ou journaliste fiable), `rumor` (rumeur), `unconfirmed` (non confirmé). Une rumeur n'est jamais présentée comme acquise.
4. **Aucun secret, aucune donnée sensible** : ni mot de passe, ni code de vérification, ni lien de réinitialisation, ni numéro de carte, ni IBAN, ni jeton. Le site refuse automatiquement un fichier qui en a l'apparence (§ 10).
5. **Pas d'actualité sur Gaza**, sauf demande explicite du propriétaire.
6. **Heure réelle** : `generatedAt`, `updatedAt`, `checkedAt` et les valeurs de `freshness` sont les heures réelles de rédaction ou de vérification, avec fuseau (`2027-01-08T08:41:00+01:00`). Jamais une heure supposée.
7. **`freshness`** : pour chaque rubrique que tu as réellement vérifiée, mets l'heure de vérification sous la clé de la rubrique (`schedule`, `importantEmails`, `weather`, `transport`, `news`, `technology`, `github`, `psg`, `shabbat`, `motivation`, `gaming`, `gameDevelopment`, `darsInnovations`, `lastSunInnovations`). Une rubrique non vérifiée n'a pas de clé.
8. **Identifiants stables** : minuscules, chiffres, tirets ; le même sujet garde le même `id` toute la journée et, pour une blessure, un dossier de mercato ou une sortie de jeu, d'un jour à l'autre (§ 8).
9. **Images** : `cover` uniquement avec une image autorisée et créditée (`url`, `alt`, `credit`, `source`, `license`, § 5). Sinon, pour tout article `lead` ou `major`, mets `illustration` : `{ "wikipedia": "fr:<article précis>" }` ou `{ "commons": "File:<nom exact>" }`. Le site cherche alors lui-même l'image principale de cet article Wikipédia (ou ce fichier Commons), ne la garde que si sa licence est libre ou dans le domaine public, reprend auteur, licence et page d'origine, et l'affiche avec la mention « Illustration du sujet, pas une photographie de l'événement ». Choisis un sujet précis (l'institution, le lieu, le produit, la personne), jamais générique. Les logos sont presque toujours écartés (licence non libre). Pour un article PSG sans image, le site utilise d'office le Parc des Princes.
10. **Graphiques** : uniquement sur des données réelles, avec `source` et `asOf` (§ 6). Jamais une valeur estimée pour remplir un graphique.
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

## 0. Préparation (08:00)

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

Le jeton ne doit jamais apparaître dans un fichier, un commit ou un briefing.

---

## 1. Salutation (`greeting`), rédigée en dernier

- **Source** : le contenu du briefing que tu viens de vérifier.
- **Règle** : une phrase, 300 caractères au plus. Jusqu'à 48 caractères, elle remplace le titre de l'accueil ; au-delà, le site affiche son propre titre et ta phrase en dessous. Ne mentionne que des faits présents dans le briefing (un cours, une échéance, un match, le Chabbat). Pas de prénom ni de détail personnel : le site ajoute lui-même le prénom à son propre titre.
- **Champ** : `greeting`.

## 2. Planning (`schedule`)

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

## 3. Mails importants (`importantEmails`)

- **Source** : la boîte de réception du propriétaire, si tu y as accès dans cette exécution. Sinon, rubrique vide.
- **Ce qu'il faut sélectionner** : ce qui demande une action ou change la journée (convocation, échéance administrative, réponse attendue, livraison, annulation). Pas de lettres d'information ni de publicités.
- **Champs** : `id`, `from` (fonction ou organisme, par exemple « Service des examens de l'école »), `subject`, `date` (date-heure de réception), `summary` (résumé factuel), `action` (ce qu'il faut faire), `deadline` (si le mail en donne une), `priority`, `state` (`urgent`, `action`, `waiting`, `info`, `resolved`), `gmailUrl` facultatif.
- **Règles** : résumé + action + état, **sans recopier** de mot de passe, de code de vérification, de lien de connexion ou de réinitialisation, de numéro de compte, de numéro de dossier sensible. Écris « Un code de connexion a été reçu » et jamais le code.
- **`freshness.importantEmails`** : heure de lecture de la boîte.

## 4. Météo (`weather`)

- **Ce que fait le site** : il affiche lui-même les prévisions en direct (Open-Meteo). Tu ne publies **aucune** prévision chiffrée.
- **Source** : une prévision officielle pour Paris (Météo-France), et ses vigilances.
- **Champs** : `summary` (une phrase), `advice` (conseil vestimentaire concret), `alert` (uniquement une vigilance officielle en cours, avec son niveau), `checkedAt`, `sources`.
- **`freshness.weather`** : heure de consultation.

## 5. Transports (`transport`)

- **Source** : uniquement l'information trafic officielle de l'exploitant (page « Info trafic » de la RATP pour la ligne 8, ou son compte officiel), consultée maintenant.
- **Ce qu'il faut vérifier** : l'état de la ligne de métro du trajet habituel (ligne 8), les perturbations en cours et les travaux annoncés pour la journée.
- **Champs** : `line` (`"8"`), `status`, `summary`, `checkedAt` (heure réelle de ta vérification), `disruptions` (`id`, `title`, `kind`, `severity`, `from` et `to` avec les noms exacts des stations, § 4, `start`, `end`, `impactOnTrip`), `alternatives` (recopiées de l'exploitant), `sources`.
- **Règles** :
  - `status: "normal"` uniquement si tu viens de le lire sur la source officielle. Si tu n'as pas pu vérifier : `status: "unknown"`, sans `summary` rassurant.
  - `impactOnTrip` se juge sur le trajet habituel donné dans tes instructions privées ; si tu ne le connais pas, `partial` dès que la ligne est touchée, jamais `none` par supposition.
  - Le site n'affiche un état que pendant 4 heures après `checkedAt` ; au-delà, « État non confirmé ». Une perturbation plus tard dans la matinée = actualisation.
- **`freshness.transport`** : même heure que `checkedAt`.

## 6. Actualités Monde, France, Paris (`news.world`, `news.france`, `news.paris`)

- **Sources** : communiqués et sites officiels (gouvernement, institutions, préfecture de police, Ville de Paris, organisations internationales), agences de presse, quotidiens nationaux reconnus. Recoupe toute information importante avec au moins deux sources indépendantes, ou une source officielle.
- **Ce qu'il faut vérifier** : la date de l'événement (pas de sujet ancien présenté comme nouveau), les chiffres, l'exactitude des citations, l'absence de doublon avec la veille sans fait nouveau.
- **Volume** : 3 à 5 articles Monde, 3 à 5 France, 1 à 3 Paris, selon l'actualité réelle. Moins s'il n'y a rien de solide.
- **Une** : exactement **un** article `importance: "lead"` (le sujet principal du jour), illustré (`cover` autorisée ou `illustration.wikipedia`), avec des `blocks` (au moins un bloc `text`), `context` et `consequences` quand les sources les donnent. Tu peux aussi le désigner par `headlineArticleId`. Les autres articles sont `major`, `standard` ou `brief`.
- **Champs d'un article** (§ 3) : `id`, `title`, `summary`, `importance`, `confirmation`, `blocks`, `sources` (au moins une, avec `url` de la page précise), `checkedAt` ; facultatifs : `subtitle`, `category`, `urgent`, `context`, `consequences`, `keyFigures`, `tags`, `related`, `publishedAt`.
- **Règles** : pas de Gaza sauf demande ; une citation est recopiée mot pour mot et attribuée (bloc `quote`) ; un même sujet ne figure que dans une rubrique.
- **`freshness.news`** : heure de la dernière vérification.

## 7. Tech, IA et cybersécurité (`technology`)

- **Sources** : blogs et notes de version officiels des éditeurs, pages de tarifs officielles, avis de sécurité des éditeurs, bases CVE (NVD, CVE.org), catalogue des vulnérabilités exploitées de la CISA, alertes du CERT-FR, dépôts GitHub eux-mêmes, médias technologiques reconnus.
- **Champs** :
  - `technology.articles` : articles (nouveaux modèles, annonces, régulation), même forme qu'à l'étape 6 ;
  - `technology.modelComparisons` : tableaux (`columns`, `rows`, `source`, `asOf`) construits uniquement à partir des chiffres publiés (prix, fenêtre de contexte, résultats de tests publiés par une source nommée) ;
  - `technology.securityAlerts` : `id`, `title`, `cve`, `cvss` (score publié, pas estimé), `severity`, `summary`, `affected`, `fix`, `source` ; priorité aux failles exploitées ou critiques touchant des logiciels courants ;
  - `technology.repositories` : dépôts notables (`name`, `url`, `description`, `language`, `stars` lu sur GitHub, `why`) ;
  - `technology.charts` : graphiques sur données réelles.
- **Règles** : distingue annonce de l'éditeur (`official`) et mesure indépendante (`press`) ; n'écris jamais qu'un modèle « bat » un autre sans le résultat publié qui le montre.
- **`freshness.technology`** : heure de vérification.

## 8. PSG (`psg`)

- **Ce que DAILY récupère seul** (ne le publie pas) : calendrier, résultats, classements, compositions, événements de match et effectif, depuis un fournisseur de données sportives ; vidéos des chaînes YouTube officielles et diffuseurs de chaque match. `psg.matches` et `psg.standings` restent acceptés par le schéma, mais font doublon : laisse-les vides.
- **Sources** : site et réseaux officiels du club (communiqués, points médicaux, conférences), Ligue de football professionnel, UEFA, médias sportifs nationaux reconnus, journalistes spécialisés identifiés par leur nom.
- **Ce que tu publies** :
  - `psg.news` : actualités du club (avant-match, après-match, déclarations), articles normaux ;
  - `psg.injuries` : infirmerie. `kind` distingue `injury` (blessure annoncée), `rest` (joueur ménagé), `illness`, `suspension`, `other`. **Repos ≠ blessure.** `status` : `out`, `doubtful`, `recovering`, `available`, `unknown`. `expectedReturn` uniquement si une source le donne. Garde l'`id` d'hier et prolonge `history` (renvoyé en entier) ;
  - `psg.transfers` : mercato, un élément par dossier, `stage` (`rumor`, `interest`, `talks`, `agreement`, `medical`, `official`, `denied`, `collapsed`), `confirmation`, `summary`, `updatedAt`, `sources` (au moins une), `history` (renvoyé en entier). `official` uniquement après communiqué d'un des clubs ; un montant (`fee`) seulement tel que rapporté. Détail : § 23 ;
  - `psg.press` : conférences et interviews (`title`, `speaker`, `date`, `url` officielle, `kind`) ;
  - `psg.statistics` : graphiques d'analyse sur données publiées et sourcées.
- **`freshness.psg`** : heure de vérification.

## 9. Jeux vidéo (`gaming`)

- **Sources** : communiqués et blogs officiels des studios, éditeurs et constructeurs, chaînes officielles (bandes-annonces), médias spécialisés reconnus, mesures de performances publiées par une source nommée avec le matériel de test.
- **Champs** : `gaming.articles` (article + `kind` + `game`), `gaming.releases` (`id` stable par jeu, `date` telle qu'annoncée, `confirmed`, `source`), `gaming.charts`.
- **Règles** : **moteur jamais inventé** ; `engine` seulement s'il est connu, toujours accompagné de `engineConfirmation` (`official` ou `hypothesis`) ; même règle pour chaque ligne de `game.technical` ; `releaseConfirmed: true` seulement si la date vient du studio ou de l'éditeur ; `trailer` uniquement officiel. Détail : § 16.
- **`freshness.gaming`** : heure de vérification.

## 10. Développement de jeu (`gameDevelopment`)

- **Sources** : présentations techniques de studios, documentation et notes de version des moteurs et outils (Unreal Engine, Unity, Godot, Blender…), publications de recherche, retours d'expérience publiés.
- **Champs** : `gameDevelopment.articles` (articles normaux, sans `kind` ni `game`), `gameDevelopment.charts`.
- **Règle** : explique ce que la technique change concrètement pour une petite équipe ; pas de liste de liens sans analyse ; un sujet présent ici n'est pas répété dans `gaming`. Détail : § 17.
- **`freshness.gameDevelopment`** : heure de vérification.

## 11. Innovations DARS et Le Dernier Soleil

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

## 12. Chabbat (`shabbat`), le vendredi uniquement

- **Ce que fait le site** : le vendredi, il récupère aussi les horaires en direct (Hebcal, Paris).
- **Source** : Hebcal pour Paris (`https://www.hebcal.com/shabbat?geonameid=2988507`) ; pour le résumé de la paracha, une source de référence nommée.
- **Champs** : `parasha` (nom tel que donné par la source), `summary` (deux ou trois phrases, factuelles), `date` (date du **samedi**), `candleLighting` et `havdalah` (dates-heures recopiées de la source), `convention` (convention de calcul de la source : allumage 18 minutes avant le coucher du soleil, sortie à la tombée de la nuit), `sources`.
- **Règles** : horaires uniquement recopiés d'une source consultée ; sinon `"shabbat": null`. Les autres jours : `"shabbat": null`.
- **`freshness.shabbat`** : heure de consultation (vendredi seulement).

## 13. Motivation, conseil, anecdote, blague

- **`motivation.text`** : une phrase courte, en rapport avec la journée (examen, échéance, match) ; citation seulement si elle est exacte et attribuée.
- **`motivation.tip`** : un conseil concret, applicable aujourd'hui.
- **`anecdote`** : anecdote d'histoire de l'informatique **vérifiable** : `id` qui décrit son contenu (`anecdote-premier-bug-informatique`), `title`, `text`, `year`, `source` consultée (encyclopédie, musée, archive, publication). Jamais une anecdote déjà publiée (étape 0), même reformulée.
- **`joke`** : blague **originale**, courte, bienveillante ; `id` qui décrit son sujet ; jamais déjà publiée.
- **`freshness.motivation`** : heure de rédaction.

---

## Contrôle qualité final (08:40)

1. **Valide le JSON contre le schéma** `docs/briefing.schema.json` du dépôt public (JSON Schema) si ton environnement le permet ; sinon, avec un jeton, `POST <SITE>/api/v1/validate` (corps : le briefing) doit répondre sans erreur. Sans aucun des deux, relis champ par champ avec `docs/BRIEFING-SCHEMA.md`.
2. **Liste de contrôle** (ne publie pas tant qu'une ligne est fausse) :
   - [ ] `schemaVersion` = `"1.0"` ; `date` = date du jour à Paris = nom du fichier ; `status` = `"published"` ; `"demo"` absent.
   - [ ] `generatedAt`, `updatedAt`, `checkedAt`, `freshness` = heures réelles, avec fuseau.
   - [ ] JSON strict : pas de commentaire, pas de virgule finale, noms de champs exacts (un champ mal orthographié disparaît en silence).
   - [ ] Aucun `id` en double dans `schedule`, `importantEmails`, l'ensemble des articles, `psg.matches`, `psg.injuries`, `psg.players`.
   - [ ] Un seul article `lead`, illustré ; chaque article `lead` ou `major` a `cover` ou `illustration`.
   - [ ] Chaque article a au moins une source avec une `url` précise ; chaque graphique, blessure, dossier de mercato, alerte et comparaison a sa source.
   - [ ] Rien d'inventé ; aucune rumeur présentée comme un fait ; aucun moteur de jeu inventé.
   - [ ] Planning : cours modifiés ou annulés signalés ; horaires non vérifiés en `assumed`.
   - [ ] Transport `unknown` si non vérifié ; `checkedAt` réel.
   - [ ] Repos ≠ blessure ; pas d'`expectedReturn` sans source.
   - [ ] Mails : résumé, action, état ; aucun code, mot de passe, lien de connexion.
   - [ ] Pas de Gaza ; pas de calendrier ni de classement PSG recopié.
   - [ ] Anecdote et blague jamais publiées.
   - [ ] Renvois d'innovations vers des fiches existantes, ou listes vides.
   - [ ] Shabbat : `null` sauf le vendredi avec horaires sourcés.
3. **Après la publication** : lis le journal de la GitHub Action « Valider les briefings » du dépôt `daily-data` :
   - rouge : corrige et republie immédiatement ;
   - verte avec avertissements : `[qualité]` (article important sans image ni illustration, ligne de métro absente), anecdote ou blague déjà utilisée, renvoi vers une fiche absente, actualisation sans briefing. Corrige par une actualisation.
4. **Vérification sur le site** (avec jeton) : `GET <SITE>/api/v1/briefings/latest`, 30 à 60 secondes après le commit : `date` du jour, `isToday: true`, `publication.state: "published"`, `publication.failures` vide. Sans jeton ni Action lisible, dis-le explicitement : ne déclare jamais une publication réussie sans contrôle.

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

Exemple validé : le dossier de mercato `mercato-nom-joueur-in` du gabarit passe de « discussions » à « accord ». `sources` et `history` sont renvoyés en entier (fichier `data/updates/2027-01-08/1820-psg-mercato-accord.json`) :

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

## Gabarit JSON complet d'une journée type

Gabarit d'un **vendredi** (toutes les rubriques remplies, Chabbat compris). Il a été validé avec la fonction `validateBriefing` du site (aucune erreur, aucun avertissement du rapport de qualité), et l'actualisation ci-dessus a été validée et fusionnée avec lui. **Toutes les valeurs sont des marqueurs de forme** : textes génériques, adresses `example.org`, horaires et chiffres arbitraires. N'en recopie aucune ; chaque valeur réelle vient d'une source consultée.

Explications par rubrique (hors du JSON, qui ne doit contenir aucun commentaire) :

- `headlineArticleId` désigne l'article `lead` de `news.world` ; il est illustré par `illustration.wikipedia`.
- `schedule` : un cours confirmé, un cours annulé d'après MyGES (`status: "cancelled"` + `description`), une échéance sans heure.
- `importantEmails` : résumé + action + échéance + état, sans aucune donnée sensible.
- `weather` : conseil seulement, pas de prévision chiffrée.
- `transport` : `normal` parce que vérifié à 08:10 sur la source officielle ; sinon `unknown`.
- `technology` : un article illustré, un tableau comparatif, une alerte de sécurité, un dépôt.
- `psg` : `matches` et `standings` vides (fournis par le site) ; une blessure en reprise (`history` prolongé) ; un joueur ménagé (`kind: "rest"`, pas une blessure) ; une conférence ; un dossier de mercato.
- `gaming` : moteur indiqué avec `engineConfirmation: "official"` ; une sortie non confirmée (`confirmed: false`).
- `darsInnovations` vide (rien de pertinent ce jour-là) ; `lastSunInnovations` renvoie vers une fiche existante actualisée.
- `shabbat` : rempli parce que c'est vendredi ; les autres jours, `null`.
- `freshness` : une clé par rubrique réellement vérifiée.

```json
{
  "schemaVersion": "1.0",
  "date": "2027-01-08",
  "timezone": "Europe/Paris",
  "generatedAt": "2027-01-08T08:41:00+01:00",
  "updatedAt": "2027-01-08T08:41:00+01:00",
  "status": "published",
  "greeting": "Bonjour, vendredi chargé : deux cours, une échéance et le Chabbat ce soir.",
  "headlineArticleId": "2027-01-08-sujet-principal-du-jour",
  "schedule": [
    { "id": "cours-2027-01-08-matin", "start": "09:00", "end": "12:00", "title": "Intitulé exact du cours (MyGES)", "location": "Salle indiquée par MyGES", "category": "school", "priority": "normal", "status": "confirmed" },
    { "id": "cours-2027-01-08-apres-midi", "start": "13:30", "end": "16:30", "title": "Intitulé exact du cours (MyGES)", "category": "school", "description": "Annulé d'après MyGES (champ changes).", "status": "cancelled" },
    { "id": "echeance-2027-01-08-rendu-projet", "title": "Rendu du projet (échéance MyGES)", "category": "school", "priority": "high", "description": "Échéance du jour, lue dans projects.", "status": "confirmed" }
  ],
  "importantEmails": [
    {
      "id": "mail-2027-01-08-ecole-convocation",
      "from": "Service des examens de l'école",
      "subject": "Convocation aux examens",
      "date": "2027-01-07T17:12:00+01:00",
      "summary": "Le service des examens envoie la convocation et rappelle les consignes du jour d'examen.",
      "priority": "high",
      "action": "Vérifier la date et la salle dans le message d'origine.",
      "deadline": "avant le 15 janvier",
      "state": "action"
    }
  ],
  "weather": {
    "summary": "Journée froide et sèche d'après la prévision consultée.",
    "advice": "Manteau chaud et gants le matin.",
    "checkedAt": "2027-01-08T08:05:00+01:00",
    "sources": [{ "name": "Météo-France - prévisions Paris", "url": "https://meteofrance.com/", "kind": "official", "checkedAt": "2027-01-08T08:05:00+01:00" }]
  },
  "transport": {
    "line": "8",
    "status": "normal",
    "summary": "Trafic normal sur l'ensemble de la ligne au moment de la vérification.",
    "checkedAt": "2027-01-08T08:10:00+01:00",
    "disruptions": [],
    "sources": [{ "name": "RATP - Info trafic ligne 8", "url": "https://www.ratp.fr/infos-trafic", "kind": "official", "checkedAt": "2027-01-08T08:10:00+01:00" }]
  },
  "news": {
    "world": [
      {
        "id": "2027-01-08-sujet-principal-du-jour",
        "title": "Titre factuel du sujet principal",
        "importance": "lead",
        "confirmation": "official",
        "summary": "Deux ou trois phrases factuelles, tirées des sources consultées.",
        "illustration": { "wikipedia": "fr:Conseil de sécurité des Nations unies" },
        "blocks": [
          { "type": "text", "text": "Ce qui s'est passé.\n\nCe que cela change, d'après les sources." },
          { "type": "quote", "text": "Citation exacte, recopiée de la source.", "author": "Nom de la personne citée", "role": "Fonction" }
        ],
        "context": "Contexte utile pour comprendre le sujet.",
        "consequences": "Conséquences annoncées ou attendues, attribuées à leur source.",
        "sources": [
          { "name": "Communiqué officiel de l'institution", "url": "https://www.example.org/communique", "kind": "official", "publishedAt": "2027-01-08T06:30:00+01:00" },
          { "name": "Agence de presse", "url": "https://www.example.org/depeche", "kind": "press", "publishedAt": "2027-01-08T07:02:00+01:00" }
        ],
        "checkedAt": "2027-01-08T08:15:00+01:00"
      }
    ],
    "france": [
      {
        "id": "2027-01-08-france-sujet",
        "title": "Titre factuel France",
        "importance": "major",
        "confirmation": "press",
        "summary": "Résumé factuel.",
        "illustration": { "wikipedia": "fr:Assemblée nationale (France)" },
        "blocks": [{ "type": "text", "text": "Paragraphe factuel." }],
        "sources": [{ "name": "Média national", "url": "https://www.example.org/article-france", "kind": "press" }],
        "checkedAt": "2027-01-08T08:16:00+01:00"
      }
    ],
    "paris": [
      {
        "id": "2027-01-08-paris-sujet",
        "title": "Titre factuel Paris",
        "importance": "standard",
        "confirmation": "official",
        "summary": "Résumé factuel.",
        "sources": [{ "name": "Ville de Paris", "url": "https://www.paris.fr/", "kind": "official" }],
        "checkedAt": "2027-01-08T08:17:00+01:00"
      }
    ]
  },
  "technology": {
    "articles": [
      {
        "id": "2027-01-08-nouveau-modele-ia",
        "title": "Un éditeur publie un nouveau modèle de langage",
        "category": "Nouveaux modèles IA",
        "importance": "major",
        "confirmation": "official",
        "summary": "Ce que l'éditeur annonce, et ce qui reste à vérifier indépendamment.",
        "illustration": { "wikipedia": "fr:Grand modèle de langage" },
        "blocks": [{ "type": "text", "text": "Annonce, disponibilité, prix publiés." }],
        "sources": [{ "name": "Blog officiel de l'éditeur", "url": "https://www.example.org/annonce-modele", "kind": "official" }],
        "checkedAt": "2027-01-08T08:20:00+01:00"
      }
    ],
    "modelComparisons": [
      {
        "id": "comparatif-prix-modeles-2027-01",
        "title": "Prix publics par million de jetons",
        "columns": ["Modèle", "Entrée ($)", "Sortie ($)"],
        "rows": [["Modèle A", 1, 5], ["Modèle B", 3, 15]],
        "source": { "name": "Pages de tarifs officielles des éditeurs", "url": "https://www.example.org/tarifs", "kind": "official" },
        "asOf": "2027-01-08"
      }
    ],
    "charts": [],
    "securityAlerts": [
      {
        "id": "cve-2027-00000",
        "title": "Faille critique dans un logiciel serveur courant",
        "cve": "CVE-2027-00000",
        "cvss": 9.8,
        "severity": "critical",
        "summary": "Exécution de code à distance sans authentification, d'après l'avis de l'éditeur.",
        "affected": "Versions indiquées dans l'avis",
        "fix": "Mettre à jour vers la version corrigée indiquée dans l'avis.",
        "source": { "name": "Avis de sécurité de l'éditeur", "url": "https://www.example.org/avis-securite", "kind": "official" }
      }
    ],
    "repositories": [
      {
        "id": "depot-organisation-projet",
        "name": "organisation/projet",
        "url": "https://github.com/organisation/projet",
        "description": "Description tirée du dépôt.",
        "language": "Rust",
        "stars": 12000,
        "why": "Intérêt concret pour la veille du jour.",
        "source": { "name": "GitHub", "url": "https://github.com/organisation/projet", "kind": "official" }
      }
    ]
  },
  "psg": {
    "news": [
      {
        "id": "2027-01-08-psg-conference-avant-match",
        "title": "Ce que l'entraîneur a dit en conférence de presse",
        "importance": "standard",
        "confirmation": "official",
        "summary": "Points principaux de la conférence, avec citations exactes.",
        "blocks": [{ "type": "quote", "text": "Citation exacte.", "author": "Nom de l'entraîneur", "role": "Entraîneur du PSG" }],
        "sources": [{ "name": "PSG.fr", "url": "https://www.psg.fr/", "kind": "official" }],
        "checkedAt": "2027-01-08T08:25:00+01:00"
      }
    ],
    "matches": [],
    "standings": [],
    "statistics": [],
    "players": [],
    "injuries": [
      {
        "id": "blessure-nom-joueur-2027-01",
        "player": "Nom du joueur",
        "position": "Défenseur",
        "kind": "injury",
        "injury": "Nature de la blessure annoncée par le club",
        "since": "2027-01-05",
        "lastUpdate": "Le club annonce une reprise de la course en solitaire.",
        "status": "recovering",
        "confirmation": "official",
        "source": { "name": "Point médical du club", "url": "https://www.psg.fr/", "kind": "official", "publishedAt": "2027-01-07T13:00:00+01:00" },
        "history": [
          { "date": "2027-01-05", "status": "out", "note": "Blessure annoncée par le club.", "confirmation": "official" },
          { "date": "2027-01-07", "status": "recovering", "note": "Reprise de la course en solitaire.", "confirmation": "official" }
        ]
      },
      {
        "id": "repos-autre-joueur-2027-01-08",
        "player": "Nom d'un autre joueur",
        "kind": "rest",
        "lastUpdate": "Ménagé pour le prochain match d'après l'entraîneur ; aucune blessure annoncée.",
        "status": "unknown",
        "confirmation": "official",
        "source": { "name": "Conférence de presse (PSG.fr)", "url": "https://www.psg.fr/", "kind": "official" },
        "history": []
      }
    ],
    "press": [
      { "id": "conf-2027-01-08", "title": "Conférence de presse d'avant-match", "speaker": "Entraîneur du PSG", "date": "2027-01-08", "url": "https://www.psg.fr/", "kind": "conference" }
    ],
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
  "gaming": {
    "articles": [
      {
        "id": "2027-01-08-jeu-exemple-mise-a-jour",
        "title": "« Jeu Exemple » reçoit une mise à jour majeure",
        "kind": "update",
        "importance": "standard",
        "confirmation": "official",
        "summary": "Contenu de la mise à jour d'après les notes officielles.",
        "game": { "title": "Jeu Exemple", "platforms": ["PC"], "studio": "Studio Exemple", "engine": "Unreal Engine 5", "engineConfirmation": "official" },
        "sources": [{ "name": "Notes de mise à jour officielles", "url": "https://www.example.org/notes", "kind": "official" }],
        "checkedAt": "2027-01-08T08:30:00+01:00"
      }
    ],
    "releases": [
      { "id": "sortie-jeu-exemple-2", "title": "Jeu Exemple 2", "date": "printemps 2027", "confirmed": false, "platforms": ["PC", "PlayStation 5"], "source": { "name": "Média spécialisé", "url": "https://www.example.org/sortie", "kind": "press" } }
    ],
    "charts": []
  },
  "gameDevelopment": {
    "articles": [
      {
        "id": "2027-01-08-technique-rendu-exemple",
        "title": "Une technique de rendu présentée par un studio",
        "category": "Rendu",
        "importance": "standard",
        "confirmation": "official",
        "summary": "Ce que fait la technique et ce qu'elle change pour une petite équipe.",
        "blocks": [{ "type": "list", "items": ["Point clé tiré de la source", "Limite signalée par les auteurs"] }],
        "sources": [{ "name": "Présentation technique du studio", "url": "https://www.example.org/presentation", "kind": "official" }],
        "checkedAt": "2027-01-08T08:32:00+01:00"
      }
    ],
    "charts": []
  },
  "darsInnovations": [],
  "lastSunInnovations": [
    { "id": "outil-animation-exemple", "note": "Fiche actualisée : nouvelle version annoncée.", "isNew": false }
  ],
  "shabbat": {
    "parasha": "Nom de la paracha (Hebcal)",
    "summary": "Résumé en deux ou trois phrases, d'après une source de référence.",
    "date": "2027-01-09",
    "candleLighting": "2027-01-08T16:49:00+01:00",
    "havdalah": "2027-01-09T18:02:00+01:00",
    "convention": "Hebcal, Paris : allumage 18 minutes avant le coucher du soleil ; sortie à la tombée de la nuit.",
    "sources": [{ "name": "Hebcal - Chabbat à Paris", "url": "https://www.hebcal.com/shabbat?geonameid=2988507", "kind": "official", "checkedAt": "2027-01-08T08:35:00+01:00" }]
  },
  "motivation": {
    "text": "Phrase de motivation courte, en lien avec la journée.",
    "tip": "Un conseil concret et applicable aujourd'hui."
  },
  "anecdote": {
    "id": "anecdote-sujet-precis-de-l-anecdote",
    "title": "Titre de l'anecdote",
    "text": "Anecdote informatique vérifiable, en trois ou quatre phrases.",
    "year": "1947",
    "source": { "name": "Source de référence consultée", "url": "https://www.example.org/anecdote", "kind": "press" }
  },
  "joke": { "id": "blague-sujet-de-la-blague", "text": "Blague originale, courte, jamais publiée." },
  "freshness": {
    "schedule": "2027-01-08T08:02:00+01:00",
    "importantEmails": "2027-01-08T08:03:00+01:00",
    "weather": "2027-01-08T08:05:00+01:00",
    "transport": "2027-01-08T08:10:00+01:00",
    "news": "2027-01-08T08:17:00+01:00",
    "technology": "2027-01-08T08:20:00+01:00",
    "psg": "2027-01-08T08:28:00+01:00",
    "gaming": "2027-01-08T08:30:00+01:00",
    "gameDevelopment": "2027-01-08T08:32:00+01:00",
    "darsInnovations": "2027-01-08T08:33:00+01:00",
    "lastSunInnovations": "2027-01-08T08:33:00+01:00",
    "shabbat": "2027-01-08T08:35:00+01:00",
    "motivation": "2027-01-08T08:36:00+01:00"
  },
  "sources": []
}
```
