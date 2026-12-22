# Déploiement de DAILY (Vercel + GitHub)

Ce guide part d'un dépôt GitHub public `NoamL55/daily` (le code) et du dépôt privé `NoamL55/daily-data` (les données), et aboutit à un site privé à l'adresse `https://<ton-site>.vercel.app`. Offre Vercel visée : Hobby (gratuite).

Cette procédure n'a pas encore été déroulée de bout en bout sur un vrai compte : note tout écart dans `coordination/STATUS.md`.

## 0. Avant de commencer

Sur ta machine, dans le dossier du projet :

```bash
npm install
npm run secrets:new
npm run auth:hash
```

- `npm run secrets:new` affiche `DAILY_SESSION_SECRET`, `DAILY_PUBLISH_TOKEN_SHA256` et le **jeton de publication en clair**. Ce jeton n'est affiché qu'une fois : copie-le tout de suite dans un gestionnaire de mots de passe. Rien n'est écrit sur le disque.
- `npm run auth:hash` demande ton mot de passe (12 caractères minimum, saisie masquée, deux fois) et affiche la ligne `DAILY_PASSWORD_HASH=…`.

Garde ces valeurs sous la main pour l'étape 3. Ne les colle dans aucun fichier du dépôt.

## 1. Créer le jeton GitHub du site

Le site lit `data/` dans le dépôt avec un jeton à granularité fine.

1. GitHub → photo de profil → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. **Token name** : `daily-site`.
3. **Resource owner** : `NoamL55`.
4. **Expiration** : choisis une échéance et note-la dans ton agenda (voir « Reconnexion »).
5. **Repository access** : **Only select repositories** → `daily` uniquement.
6. **Permissions** → **Repository permissions** → **Contents** : **Read and write**. (« Metadata : Read-only » est ajouté automatiquement.) Aucune autre permission.
7. **Generate token**, puis copie la valeur (`github_pat_…`). Elle n'est affichée qu'une fois.

« Read and write » sert à la publication par l'API du site et à la page d'administration. Si tu ne publies que par commit (ChatGPT écrit directement dans le dépôt), choisis **Read-only** : le site affichera tout, mais ses fonctions d'écriture répondront par une erreur.

## 2. Importer le dépôt dans Vercel

1. vercel.com → **Add New…** → **Project**.
2. **Import Git Repository** → autorise Vercel à accéder au dépôt `NoamL55/daily` (uniquement celui-ci) → **Import**.
3. **Framework Preset** : Next.js (détecté). Ne change ni la commande de build ni le dossier de sortie.
4. Ne clique pas encore sur **Deploy** : ajoute d'abord les variables de l'étape 3 (section **Environment Variables** de cet écran, ou plus tard dans **Settings → Environment Variables**).

`vercel.json` fixe la région `iad1` (Virginie), la même que la base Neon : chaque requête à la base prend quelques millisecondes au lieu d'environ 90. Si la base change de région, changer aussi cette valeur. Le fichier annule aussi les builds des commits qui ne touchent que `data/`, `coordination/`, `docs/`, `examples/` ou des fichiers `.md`.

## 3. Variables d'environnement

Ajoute-les une par une. Pour chacune : environnement **Production** uniquement, et coche **Sensitive** pour les quatre secrets.

| # | Nom | Valeur | Secret | Obligatoire |
| --- | --- | --- | --- | --- |
| 1 | `DAILY_PASSWORD_HASH` | La valeur affichée par `npm run auth:hash` (`scrypt.16384.….…`), sans le préfixe `DAILY_PASSWORD_HASH=` | Oui | Oui |
| 2 | `DAILY_SESSION_SECRET` | La valeur affichée par `npm run secrets:new` (64 caractères) | Oui | Oui |
| 3 | `DAILY_PUBLISH_TOKEN_SHA256` | L'empreinte affichée par `npm run secrets:new` (64 caractères hexadécimaux). **Pas** le jeton en clair | Oui | Seulement pour l'API machine |
| 4 | `DAILY_GITHUB_TOKEN` | Le jeton `github_pat_…` de l'étape 1 | Oui | Oui |
| 5 | `DAILY_GITHUB_REPO` | `NoamL55/daily-data` | Non | Oui |
| 6 | `DAILY_GITHUB_BRANCH` | `main` | Non | Non (défaut `main`) |
| 7 | `DAILY_RETENTION_DAYS` | Nombre de jours d'archives visibles, par exemple `365`. Absent ou `0` : tout est visible | Non | Non |
| 8 | `DAILY_LOCATION_NAME`, `DAILY_LOCATION_LAT`, `DAILY_LOCATION_LON` | Ville de la météo. Défaut : `Paris`, `48.8566`, `2.3522` | Non | Non |

Ne définis **pas** sur Vercel : `DAILY_DATA_DIR` (stockage local, ignoré dès que le dépôt et le jeton GitHub sont définis) ni `DAILY_DISABLE_LIVE` (tests).

Sans `DAILY_GITHUB_REPO` ou `DAILY_GITHUB_TOKEN`, le site cherche un dossier `data/` local et n'affiche aucun briefing en production.

Clique ensuite sur **Deploy**. Après toute modification d'une variable, il faut **redéployer** pour qu'elle s'applique (**Deployments** → dernier déploiement → **⋯** → **Redeploy**).

## 4. Protéger les prévisualisations

Chaque branche ou pull request crée une adresse de prévisualisation.

1. Projet Vercel → **Settings** → **Deployment Protection**.
2. **Vercel Authentication** : activé, portée **Standard Protection** (prévisualisations protégées, production servie par l'authentification de DAILY).
3. Vérifie que les variables de l'étape 3 ne sont cochées que pour **Production**. Une prévisualisation n'a alors ni authentification configurée (la connexion répond `503`) ni accès aux données.

## 5. Vérifications après déploiement

Remplace `https://<ton-site>.vercel.app` par ton adresse. À faire dans une fenêtre de navigation privée ou avec `curl`.

| # | Contrôle | Commande ou geste | Résultat attendu |
| --- | --- | --- | --- |
| 1 | Service en ligne | `curl -s https://<ton-site>.vercel.app/api/v1/health` | `{"status":"ok","service":"daily",…}` |
| 2 | Page protégée | `curl -sI https://<ton-site>.vercel.app/` | Redirection (`307`) vers `/login` |
| 3 | Rubrique protégée | `curl -sI https://<ton-site>.vercel.app/psg` | Redirection vers `/login` |
| 4 | Aucun JSON public | `curl -sI https://<ton-site>.vercel.app/data/briefings/2026-12-21.json` | Redirection vers `/login`, jamais `200` |
| 5 | API protégée | `curl -s https://<ton-site>.vercel.app/api/v1/briefings/latest` | `401` et `{"error":"Authentification requise"}` |
| 6 | Mauvais jeton refusé | `curl -s -H "Authorization: Bearer faux" https://<ton-site>.vercel.app/api/v1/briefings/latest` | `401` et « Jeton invalide ou expiré » |
| 7 | En-têtes de sécurité | `curl -sI https://<ton-site>.vercel.app/login` | `content-security-policy`, `strict-transport-security`, `x-frame-options: DENY`, `x-robots-tag: noindex…` présents |
| 8 | Connexion | Ouvre le site, saisis ton mot de passe | Page d'accueil affichée |
| 9 | Pas de cache partagé | Outils de développement → onglet Réseau → requête de la page | `cache-control: private, no-store, max-age=0` |
| 10 | Lecture de GitHub | Page d'accueil | Briefing affiché, ou état vide si `data/` ne contient encore aucun briefing ; aucun message d'autorisation GitHub refusée |
| 11 | API machine | `curl -s -H "Authorization: Bearer <jeton de publication>" https://<ton-site>.vercel.app/api/v1/briefings` | `{"editions":[…]}` |
| 12 | Publication sans redéploiement | Modifie un fichier sous `data/` sur `main`, attends une minute, recharge | Contenu à jour ; aucun nouveau déploiement dans Vercel |
| 13 | Validation | Onglet **Actions** du dépôt après le commit | « Valider les briefings » en vert |
| 14 | Bundles sans données | Dans le navigateur, cherche ton nom, un objet d'e-mail ou un titre du jour dans les fichiers `/_next/static/` (onglet Sources) | Aucune occurrence |
| 15 | Prévisualisation | Ouvre l'adresse d'un déploiement de prévisualisation en navigation privée | Écran de connexion Vercel |

Reporte les résultats dans `coordination/STATUS.md`.

Active aussi, dans GitHub → **Settings → Notifications**, l'envoi d'un e-mail pour les **Actions** en échec : c'est ce qui te prévient d'un briefing invalide.

## 6. Donner l'accès à ChatGPT

- **Publication par commit** : connecte le dépôt de données `NoamL55/daily-data` à ChatGPT avec le droit d'écrire le contenu, puis donne-lui `docs/CHATGPT-INTEGRATION.md`.
- **Publication par l'API** (facultatif) : fournis à l'outil de publication le jeton de publication en clair, à envoyer dans `Authorization: Bearer <jeton>`. Description des routes : `openapi.yaml`.

Ne mets jamais le jeton de publication ni le jeton GitHub dans un fichier du dépôt.

## 7. Installation sur iPhone

1. Ouvre `https://<ton-site>.vercel.app` dans **Safari**.
2. Bouton **Partager** → **Sur l'écran d'accueil** → **Ajouter**.
3. Lance DAILY depuis l'icône, puis connecte-toi **dans l'application installée** : elle a son propre stockage, distinct de celui de Safari. La session dure ensuite 180 jours.
4. Règle l'apparence dans l'application installée : thème, couleurs et fond d'écran sont enregistrés sur l'appareil et ne viennent pas de Safari ni d'un autre appareil.

Hors connexion, l'application affiche une page d'attente : aucun briefing n'est conservé sur l'appareil.

L'installation et la durée réelle de la session sur iPhone n'ont pas encore été vérifiées sur un appareil.

## Reconnexion

### Le site affiche « Autorisation GitHub refusée ou expirée (jeton à renouveler) »

Le jeton `DAILY_GITHUB_TOKEN` a expiré, a été révoqué, ou n'a plus accès au dépôt. L'API répond alors `502` (`503` pour `/api/v1/briefings/latest`).

1. Crée un nouveau jeton (étape 1), ou régénère l'ancien : GitHub → **Settings → Developer settings → Fine-grained tokens** → `daily-site` → **Regenerate token**.
2. Vercel → **Settings → Environment Variables** → `DAILY_GITHUB_TOKEN` → remplace la valeur.
3. **Redeploy**.
4. Recharge le site. Les briefings publiés entre-temps apparaissent : ils étaient en sécurité dans le dépôt.

Note la date d'échéance du jeton dans ton agenda et renouvelle-le avant. GitHub prévient en principe par e-mail avant l'échéance, mais ce point n'a pas été vérifié : n'en dépends pas.

### Le site redemande le mot de passe

La session de 180 jours est arrivée à son terme, le cookie a été effacé, ou `DAILY_SESSION_SECRET` a changé. Reconnecte-toi. Si le mot de passe est oublié : relance `npm run auth:hash`, remplace `DAILY_PASSWORD_HASH` dans Vercel, redéploie.

### L'API répond « Jeton invalide ou expiré »

Le jeton de publication envoyé ne correspond pas à `DAILY_PUBLISH_TOKEN_SHA256`. Le jeton de publication n'a pas de date d'expiration : il ne cesse de fonctionner que si l'empreinte a été remplacée. Refais la rotation ci-dessous et transmets le nouveau jeton à l'outil de publication.

### ChatGPT ne peut plus écrire dans le dépôt

Reconnecte l'accès GitHub dans les réglages de ChatGPT et vérifie qu'il porte toujours sur `NoamL55/daily-data` avec le droit d'écriture. Le site n'est pas concerné : il continue d'afficher le dernier briefing valide.

### « La connexion n'est pas encore configurée sur ce déploiement »

`DAILY_PASSWORD_HASH` ou `DAILY_SESSION_SECRET` est absent, ou le secret fait moins de 32 caractères, dans l'environnement de ce déploiement. Corrige la variable et redéploie.

## Rotation des secrets

Dans tous les cas : modifie la variable dans Vercel (**Settings → Environment Variables**), puis **Redeploy**. L'ancienne valeur reste active jusqu'au redéploiement.

| Secret | Étapes | Effet |
| --- | --- | --- |
| Secret de session | `npm run secrets:new` → copie `DAILY_SESSION_SECRET` dans Vercel → redéploie | Toutes les sessions sont déconnectées ; reconnecte chaque appareil |
| Mot de passe | `npm run auth:hash` → copie `DAILY_PASSWORD_HASH` dans Vercel → redéploie | Le nouveau mot de passe s'applique aux prochaines connexions. Les sessions ouvertes restent valides : change aussi le secret de session pour les fermer |
| Jeton de publication | `npm run secrets:new` → copie `DAILY_PUBLISH_TOKEN_SHA256` dans Vercel → redéploie → donne le nouveau jeton en clair à l'outil de publication | L'ancien jeton répond `401` |
| Jeton GitHub du site | Régénère le jeton dans GitHub → remplace `DAILY_GITHUB_TOKEN` dans Vercel → redéploie | L'ancien jeton est invalide dès la régénération : le site affiche une erreur d'autorisation jusqu'au redéploiement |

`npm run secrets:new` génère à la fois un secret de session et un jeton de publication. Si tu ne veux changer que l'un des deux, ne copie que la valeur concernée.

En cas de fuite avérée ou probable : fais la rotation du secret concerné immédiatement, puis celle du secret de session.

## Limitations connues

- Procédure non encore validée sur un déploiement réel ; les libellés des écrans Vercel et GitHub peuvent avoir changé.
- Le comportement de `ignoreCommand` vis-à-vis du quota de déploiements de l'offre Hobby n'a pas été vérifié.
- L'installation sur iPhone et la persistance de la session dans l'application installée n'ont pas été testées sur un appareil.
- Quotas de l'offre Hobby et de l'API GitHub : voir `ARCHITECTURE.md`, « Limites vérifiées ».


## Base de données (agenda, tâches, MyGES)

1. Ajouter Neon au projet : `npx vercel integration add neon`, accepter les conditions, offre **Free**, puis relier la base au projet `daily`. L'intégration crée `DATABASE_URL` dans les variables du projet.
2. Clé de chiffrement des jetons : `DAILY_ENCRYPTION_KEY` (32 octets en base64). La générer et l'envoyer à Vercel sans l'afficher :
   `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))" | npx vercel env add DAILY_ENCRYPTION_KEY production --sensitive`
   Changer cette clé rend illisible le jeton MyGES enregistré : il suffit alors de se reconnecter à MyGES.
3. Les tables sont créées automatiquement au premier accès (migrations idempotentes).
4. Sans base configurée, l'agenda, les tâches et MyGES affichent « Base de données à configurer » ; le reste du site fonctionne.

## MyGES

- Connexion : Réglages, Intégrations, MyGES. Le mot de passe sert une fois à obtenir un jeton (environ 6,5 jours) et n'est jamais enregistré. Seuls l'identifiant et le jeton sont conservés, chiffrés (AES-256-GCM).
- À l'expiration, DAILY affiche « Reconnexion MyGES nécessaire » (et « expire bientôt » la veille).
- Synchronisation : à l'ouverture de l'agenda, de l'accueil ou du planning si la dernière date de plus de 2 h, et bouton « Actualiser » (une fois toutes les 2 minutes au plus). Aucun cron n'est nécessaire.
- Déconnexion : efface le jeton ; option pour effacer aussi les données synchronisées.

## Données football

- Fournisseur par défaut : TheSportsDB, clé publique gratuite (listes tronquées, signalé dans l'interface). Pour des données complètes, renseigner `DAILY_THESPORTSDB_KEY` (offre payante, non souscrite).
- Rafraîchissement : 1 h hors match, 10 min le jour du match, 2 min à l'approche, 60 s pendant le match ; suspendu quand l'onglet n'est pas visible.
