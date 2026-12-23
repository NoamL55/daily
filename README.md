# DAILY

Tableau de bord personnel et privé : le journal du jour d'une seule personne. Chaque matin, ChatGPT dépose un « briefing » (fichier JSON) dans un dépôt GitHub privé ; le site le lit côté serveur et l'affiche. Dans la journée, de petites actualisations mettent à jour une rubrique sans tout republier. Deux bases de connaissances cumulatives recensent en plus les technologies repérées pour deux projets personnels, DARS et Le Dernier Soleil.

- **Pile** : Next.js 16 (App Router), React 19, TypeScript, zod 4, Tailwind CSS 4, recharts.
- **Hébergement** : Vercel (offre gratuite). **Données** : dépôt GitHub privé, lu à l'exécution.
- **Accès** : un seul compte, protégé par mot de passe ; session de 180 jours.

## Fonctionnalités

| Rubrique | Page | Contenu |
| --- | --- | --- |
| Aujourd'hui | `/` | Synthèse : à la une, planning, e-mails, météo, ligne 8, PSG, alertes |
| Planning | `/planning` | Événements du jour ; un horaire non vérifié est affiché comme tel |
| Mails | `/mails` | Résumés des e-mails importants et actions attendues |
| Météo | `/meteo` | Prévisions Open-Meteo en direct, commentaire du briefing |
| Transports | `/transports` | État de la ligne 8 du métro et plan du trajet |
| Actualités | `/actus` | Monde, France, Paris |
| Tech & IA | `/tech` | Articles, comparaisons de modèles, graphiques, alertes de sécurité, dépôts |
| PSG | `/psg` | Actualités, matchs, classement, statistiques, joueurs, blessures |
| Jeux vidéo | `/jeux` | Actualité du jeu vidéo, calendrier des sorties, veille sur le développement de jeu ; une hypothèse technique est affichée comme telle |
| Innovations | `/innovations`, `/innovations/dars`, `/innovations/dernier-soleil` | Bases cumulatives : une fiche par technologie, avec état, priorité, coût, compatibilité matérielle et historique |
| Chabbat | `/chabbat` | Paracha et horaires (Hebcal, Paris) |
| Projets GitHub | `/projets` | Suivi des dépôts personnels |
| Archives | `/archives` | Calendrier interactif des éditions passées (`?d=AAAA-MM-JJ`) : un point marque uniquement les jours dont le briefing existe, un second repère ceux qui ont reçu des actualisations |
| Recherche, Favoris | `/recherche`, `/favoris` | Recherche, articles gardés sur l'appareil |
| Réglages, Administration | `/reglages`, `/admin` | Apparence ; import, actualisation et restauration d'une édition |

Principes :

- **Rien d'inventé.** Un service indisponible ou une rubrique absente donne un état vide, pas une valeur de remplacement.
- **Fraîcheur visible.** L'état du trafic n'est affiché que si sa vérification date de moins de 4 heures ; sinon « État non confirmé ».
- **Publication sûre.** Un briefing invalide n'est jamais affiché : le site garde le dernier briefing valide et signale que le nouveau n'est pas publié. Une actualisation invalide est rejetée sans toucher au reste.
- **Publication sans redéploiement.** Un commit dans `data/` est visible en moins d'une minute.
- **Une édition par jour, jamais écrasée.** Chaque briefing est son propre fichier ; publier un jour ne remplace aucune autre date.
- **Innovations sans doublon.** Une technologie n'a qu'une fiche par projet (même identifiant ou même nom = mise à jour). Le briefing y renvoie sans la recopier. La version Markdown des bases (`docs/NOUVEAUTES-*-POSSIBLES.md`) est générée depuis le JSON. DAILY ne modifie jamais DARS ni Le Dernier Soleil : une fiche est une piste, pas une décision.
- **Privé par construction.** Aucune donnée dans le build ni dans les fichiers JavaScript ; aucune page ni API lisible sans session ou jeton.
- **Apparence personnalisable** : thèmes, couleurs, fond d'écran importé, réglages de l'effet de verre, communs à tous les appareils (la photo seulement sur demande).
- **Installable** sur l'écran d'accueil (iPhone compris).

## Démarrage local

Prérequis : Node.js 22 et npm.

```bash
npm install
npm run secrets:new      # affiche DAILY_SESSION_SECRET, DAILY_PUBLISH_TOKEN_SHA256 et le jeton de publication
npm run auth:hash        # demande un mot de passe (12 caractères minimum) et affiche DAILY_PASSWORD_HASH
```

Crée ensuite `.env.local` à partir de `.env.example` et colles-y les valeurs affichées :

```bash
cp .env.example .env.local
```

Pour avoir du contenu, copie l'exemple (données de démonstration fictives) sous la date du jour :

```bash
mkdir -p data/briefings
cp examples/briefing.example.json data/briefings/AAAA-MM-JJ.json   # puis mets le champ "date" à la même date
```

Lance le site :

```bash
npm run dev
```

Ouvre `http://localhost:3000` et connecte-toi avec le mot de passe choisi. Sans `DAILY_GITHUB_REPO` ni `DAILY_GITHUB_TOKEN`, le site lit le dossier local `data/` (ou `DAILY_DATA_DIR`).

`.env.local` n'est jamais commité. Aucun secret réel ne doit entrer dans le dépôt.

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` | Build de production |
| `npm run start` | Sert le build de production |
| `npm run lint` | ESLint |
| `npm run typecheck` | Vérification TypeScript (`tsc --noEmit`) |
| `npm test` | Tests unitaires (vitest) |
| `npm run test:watch` | Tests unitaires en continu |
| `npm run test:e2e` | Tests de bout en bout (Playwright, sans fenêtre), après un build |
| `npm run validate:data` | Valide `data/briefings`, `data/updates`, `data/innovations` et `examples` ; `-- --strict` fait échouer sur un avertissement |
| `npm run schema:build` | Régénère `docs/briefing.schema.json`, `docs/briefing-update.schema.json` et `docs/innovations.schema.json` depuis les schémas zod |
| `npm run innovations:md` | Régénère `docs/NOUVEAUTES-DARS-POSSIBLES.md` et `docs/NOUVEAUTES-DERNIER-SOLEIL-POSSIBLES.md` depuis `data/innovations/` ; `-- --check` vérifie sans écrire |
| `npm run auth:hash` | Calcule l'empreinte du mot de passe (`DAILY_PASSWORD_HASH`) |
| `npm run secrets:new` | Génère le secret de session et le jeton de publication |

Les tests de bout en bout sont dans `tests/e2e`.

## Arborescence

```
data/                      Briefings (dépôt privé ; absent tant que rien n'est publié)
  briefings/AAAA-MM-JJ.json
  updates/AAAA-MM-JJ/<nom>.json
  innovations/dars.json, innovations/le-dernier-soleil.json
docs/                      Guide ChatGPT, référence du schéma, JSON Schema générés,
                           NOUVEAUTES-*-POSSIBLES.md (générés depuis data/innovations, ne pas éditer)
examples/                  Exemples de briefing et de bases d'innovations (données de démonstration)
coordination/              Échanges entre le développement et ChatGPT, état, décisions
scripts/                   Outils en ligne de commande (secrets, empreinte, validation, schéma)
tests/unit, tests/e2e      Tests vitest et Playwright
public/                    Service worker, page hors connexion
src/
  proxy.ts                 Première barrière d'authentification
  app/
    (app)/                 Pages protégées (une par rubrique)
    login/                 Connexion
    api/auth/              Connexion, déconnexion
    api/v1/                API de lecture et de publication
  components/              Interface (sections, graphiques, blocs, verre, coque)
  lib/
    schema/                Schéma zod, validation, fusion, migration
    store/                 Stockage : GitHub (production) ou fichiers (local)
    auth/                  Mot de passe, session, limiteur, garde
    services/              Open-Meteo, Hebcal
    briefings.ts           Chargement d'une édition et repli sur la dernière valide
    publish.ts             Publication, actualisation, restauration
    innovations.ts         Bases cumulatives : lecture, ajout et actualisation sans doublon
    innovation-markdown.ts Rendu Markdown des bases
    habitual.ts            Planning habituel (réservé au serveur)
.github/workflows/         CI, validation des données, génération du Markdown des innovations
next.config.ts             En-têtes de sécurité et CSP
vercel.json                Région et builds ignorés pour les commits de données
openapi.yaml               Description de l'API
```

## Documentation

| Document | Contenu |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Fonctionnement, comparaison des architectures, quotas, données dans Git, limitations |
| [SECURITY.md](SECURITY.md) | Modèle de menaces, protections, points de fuite examinés, rotation des secrets |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Mise en ligne pas à pas, vérifications, reconnexion, rotation, iPhone |
| [docs/CHATGPT-INTEGRATION.md](docs/CHATGPT-INTEGRATION.md) | Guide de publication destiné à ChatGPT |
| [docs/BRIEFING-SCHEMA.md](docs/BRIEFING-SCHEMA.md) | Référence champ par champ du briefing et des bases d'innovations |
| [openapi.yaml](openapi.yaml) | API du site (OpenAPI 3.1) |
| [.env.example](.env.example) | Variables d'environnement |
| [coordination/](coordination/README.md) | Échanges développement ↔ ChatGPT, état des tests, décisions |
| [CHANGELOG.md](CHANGELOG.md) | Historique des versions |

## Limitations connues

- Les tests en conditions réelles (déploiement Vercel, lecture de GitHub, publication par ChatGPT, iPhone) ne sont pas encore consignés : voir `coordination/STATUS.md`.
- Les favoris ne sont pas synchronisés entre appareils.
- Le limiteur de débit est propre à chaque instance serveur.
- L'état des transports dépend des actualisations publiées ; il n'y a pas de source en direct.
- Une base d'innovations invalide s'affiche vide jusqu'à correction : pas de repli sur une version antérieure.

Détail : `ARCHITECTURE.md` et `SECURITY.md`.
