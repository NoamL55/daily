# Sécurité de DAILY

DAILY affiche des données personnelles (planning, résumés d'e-mails, trajets). Le site est destiné à une seule personne : son propriétaire. Ce document décrit ce qui est protégé, comment, et ce qui reste à vérifier en conditions réelles.

## Ce qu'il faut protéger

| Bien | Où il se trouve |
| --- | --- |
| Contenu des briefings | Dépôt GitHub privé (`data/`), mémoire du serveur, pages rendues |
| Bases d'innovations (pistes pour DARS et Le Dernier Soleil) | Dépôt GitHub privé (`data/innovations/`, `docs/NOUVEAUTES-*.md`), pages rendues |
| Mot de passe du propriétaire | Nulle part en clair ; empreinte scrypt dans `DAILY_PASSWORD_HASH` |
| Secret de session | `DAILY_SESSION_SECRET` (Vercel) |
| Jeton de publication | En clair chez l'outil qui publie ; empreinte SHA-256 dans `DAILY_PUBLISH_TOKEN_SHA256` |
| Jeton GitHub du site | `DAILY_GITHUB_TOKEN` (Vercel) |

## Modèle de menaces

| Menace | Réponse |
| --- | --- |
| Un inconnu connaît ou devine l'adresse du site | Aucune page ni donnée sans session valide (proxy + contrôle dans les pages et les routes). |
| Robot d'indexation | `X-Robots-Tag: noindex, nofollow, noarchive`, balise `robots`, et de toute façon rien n'est lisible sans session. |
| Force brute sur le mot de passe | scrypt, 5 tentatives par 15 minutes et par adresse IP, délai de 600 ms sur chaque échec, mot de passe de 12 caractères minimum à la génération. Le limiteur est par instance (voir « Limitations connues »). |
| Vol du cookie par un script | Cookie HttpOnly ; CSP restrictive ; aucun script tiers. |
| CSRF | Cookie SameSite=Lax ; écritures par session refusées si l'origine n'est pas le site ; connexion refusée si `Origin` diffère de l'hôte. |
| Intégration du site dans une page tierce | `frame-ancestors 'none'`, `X-Frame-Options: DENY`. |
| Essais de jetons de publication | Comparaison à temps constant ; `429` après 10 requêtes portant un jeton invalide en 10 minutes depuis la même adresse (par instance). Le jeton fait 256 bits aléatoires. |
| Fuite du jeton de publication | Il ne permet que l'API du site (lire et publier des briefings et des fiches d'innovation). Rotation immédiate possible. |
| Fuite du jeton GitHub du site | Jeton à granularité fine limité à « Contents » sur un seul dépôt. Rotation immédiate possible. |
| Briefing malveillant ou erroné | Validation stricte du schéma ; URL en `https://` uniquement ; liens Gmail limités à `mail.google.com` ; vidéos limitées au lecteur `youtube-nocookie.com` dans une iframe en bac à sable ; refus des contenus ressemblant à un secret. |
| Publication qui casse le site | Validation à la lecture : le site reste sur le dernier briefing valide. |
| Fuite par un service tiers | Open-Meteo et Hebcal ne reçoivent que la position d'une ville ; aucun service d'analyse ou de suivi n'est intégré. |

Hors périmètre : compromission du compte GitHub ou Vercel du propriétaire, appareil déverrouillé entre de mauvaises mains, compromission de l'accès GitHub de ChatGPT. Protège ces comptes par une authentification à deux facteurs.

## Mécanismes

### Authentification du propriétaire

- Mot de passe vérifié contre une empreinte scrypt (`N=16384, r=8, p=1`, sel aléatoire de 16 octets, sortie de 64 octets), comparaison à temps constant. L'empreinte est générée localement par `npm run auth:hash` (saisie masquée, rien n'est écrit sur le disque).
- Session : JWT signé HS256 avec `DAILY_SESSION_SECRET` (32 caractères minimum, sinon l'authentification est considérée comme non configurée). Cookie `daily_session` : HttpOnly, SameSite=Lax, `Secure` en production, chemin `/`, 180 jours.
- La session n'est pas stockée côté serveur. La seule façon de révoquer toutes les sessions est de changer `DAILY_SESSION_SECRET`. Changer le mot de passe ne déconnecte pas les sessions existantes.
- Si `DAILY_PASSWORD_HASH` ou `DAILY_SESSION_SECRET` manque, la connexion répond `503` et personne ne peut entrer.

### API machine

- `Authorization: Bearer <jeton>`. Le site calcule le SHA-256 du jeton et le compare, à temps constant, à `DAILY_PUBLISH_TOKEN_SHA256` (64 caractères hexadécimaux). Le jeton en clair n'est jamais stocké par le site.
- Le jeton est généré par `npm run secrets:new` (256 bits aléatoires) et affiché une seule fois.
- Un en-tête `Authorization` invalide répond `401`, sans repli sur le cookie. À partir de la onzième requête à jeton invalide en 10 minutes depuis une même adresse, la réponse est `429` avec `Retry-After`.

### Double contrôle d'accès

1. `src/proxy.ts` intercepte toutes les requêtes hors `/_next/static` et `/_next/image`. Sans session valide : redirection vers `/login` pour les pages, `401` pour les API. Les requêtes `/api/v1/*` portant un en-tête `Authorization` sont transmises à la route, qui vérifie le jeton.
2. Chaque route d'API appelle `authorizeApi` ; la mise en page de l'application et les pages sensibles appellent `requireSession`.

### En-têtes (`next.config.ts`)

| En-tête | Valeur |
| --- | --- |
| `Content-Security-Policy` | `default-src 'self'` ; scripts et styles : `'self' 'unsafe-inline'` ; images : `'self' https: data: blob:` ; connexions : `'self'` ; cadres : `https://www.youtube-nocookie.com` ; `object-src 'none'` ; `base-uri 'self'` ; `form-action 'self'` ; `frame-ancestors 'none'` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | caméra, micro, géolocalisation et paiement désactivés |
| `X-Robots-Tag` | `noindex, nofollow, noarchive` |

L'en-tête `X-Powered-By` est supprimé.

### Validation du contenu

- Schéma zod strict sur les types, longueurs et valeurs permises ; corps d'API limité à 2 000 000 caractères.
- Refus des contenus qui contiennent un jeton GitHub, une clé `sk-…`, un JWT, un nombre de 16 chiffres (d'un bloc ou en quatre groupes), un IBAN français, un code de vérification (mention suivie directement de 5 à 8 chiffres) ou une valeur de mot de passe (mention suivie de `:` ou `=` puis d'au moins 6 caractères) (`src/lib/schema/validate.ts`). La simple mention d'un mot de passe ou d'un code dans un article est acceptée. Ce contrôle s'applique aux briefings, aux actualisations et aux fiches d'innovation envoyées par l'API ; pour les bases d'innovations modifiées directement dans GitHub, il est fait par `npm run validate:data` (GitHub Action), pas par le site à la lecture.
- Bases d'innovations : schéma zod, refus des doublons d'`id` et de nom ; le projet est limité à `dars` ou `le-dernier-soleil` avant tout accès au stockage.
- La fusion des actualisations ignore les clés `__proto__`, `constructor` et `prototype`.
- Les noms de fichiers et les dates sont contrôlés par expression régulière avant tout accès au stockage.

## Points de fuite examinés

La colonne « État » distingue ce qui est établi par la lecture du code de ce qui doit être confirmé sur le déploiement réel. Les commandes de contrôle sont dans `DEPLOYMENT.md`, section « Vérifications après déploiement ».

| Point de fuite | Protection dans le code | État |
| --- | --- | --- |
| **URL directe** d'une page (`/`, `/psg`, `/?d=…`) | Proxy : redirection vers `/login` sans session ; `requireSession` dans la mise en page | Établi par le code ; à confirmer sur le déploiement |
| **JSON public** | `data/` n'est ni dans `public/`, ni importé par le code, ni servi par une route statique ; le dépôt est privé | Établi par le code ; à confirmer (`/data/briefings/<date>.json` doit rediriger vers `/login`) |
| **Bundle JavaScript** (`/_next/static/*`, public) | Les briefings et les bases d'innovations sont lus à l'exécution côté serveur ; les modules de données et le planning habituel (`src/lib/habitual.ts`) sont marqués `server-only` | Établi par le code ; à confirmer en cherchant dans les fichiers du build |
| **Route d'API** | `authorizeApi` dans chaque route ; `401` sans session ni jeton ; seule `/api/v1/health` est publique et ne renvoie que l'état du service | Établi par le code ; à confirmer |
| **Cache CDN** | Réponses authentifiées : `Cache-Control: private, no-store, max-age=0` (proxy) ; routes d'API : `no-store` et rendu dynamique forcé | Établi par le code ; à confirmer en lisant les en-têtes de réponse |
| **Déploiement de prévisualisation** | Même code, donc même contrôle d'accès. Si les variables ne sont définies que pour « Production », une prévisualisation n'a ni authentification configurée ni accès aux données | À configurer : activer **Vercel Deployment Protection** (Vercel Authentication) sur les prévisualisations, et limiter les variables secrètes à l'environnement « Production » |
| **Métadonnées** (titre, description, manifeste, icônes : visibles avant connexion) | Titre « DAILY », description « Journal numérique personnel. », aucun nom ni donnée de briefing | Établi par le code (le manifeste ne contient plus de raccourcis) |
| **Journaux** | Le code du site n'écrit aucun journal applicatif (`console.*` absent de `src/`) ; les secrets ne figurent dans aucune réponse | Établi par le code. Les journaux d'accès de Vercel contiennent les chemins demandés, dont `?d=<date>`, mais aucun contenu |
| **Service worker** | Garde les fichiers statiques et des copies datées des pages, uniquement dans le navigateur de l'appareil ; jamais une réponse d'API ni la page de connexion. Copies effacées à la déconnexion et à l'expiration de la session. Limite : sur un appareil déverrouillé et hors ligne, elles restent lisibles | Testé (unitaire et navigateur) |
| **Images distantes** | `referrerPolicy="no-referrer"` ; `Referrer-Policy: no-referrer` | Établi par le code. L'hébergeur de l'image voit tout de même l'adresse IP du visiteur |

Aucun de ces points n'a encore fait l'objet d'un test consigné sur le déploiement de production. `coordination/STATUS.md` tient l'état des tests.

## Rotation des secrets

Procédure pas à pas dans `DEPLOYMENT.md`, section « Rotation des secrets ». Principes :

| Secret | Quand le changer | Effet |
| --- | --- | --- |
| `DAILY_SESSION_SECRET` | Soupçon de vol de cookie, perte d'un appareil | Déconnecte toutes les sessions |
| `DAILY_PASSWORD_HASH` | Mot de passe compromis ou partagé par erreur | Les sessions ouvertes restent valides : changer aussi `DAILY_SESSION_SECRET` |
| Jeton de publication et `DAILY_PUBLISH_TOKEN_SHA256` | Fuite du jeton, changement d'outil de publication | L'ancien jeton répond `401` dès le redéploiement |
| `DAILY_GITHUB_TOKEN` | Avant son échéance, ou en cas de fuite | Le site répond « Autorisation GitHub refusée ou expirée » tant que le nouveau jeton n'est pas en place |

Une variable d'environnement modifiée dans Vercel ne s'applique qu'après un nouveau déploiement.

Ne jamais écrire un secret dans le dépôt, dans `coordination/`, dans un briefing ou dans une conversation. `.env.example` ne contient aucun secret : les valeurs secrètes y sont laissées vides.

## Limitations connues

- **Limiteur de débit par instance.** Il est en mémoire : chaque instance serveur de Vercel a son propre compteur, remis à zéro au démarrage à froid. Un attaquant réparti sur plusieurs instances dispose de plus de 5 essais par quart d'heure. La robustesse repose d'abord sur la longueur du mot de passe et sur scrypt.
- **Action GitHub avec droit d'écriture.** Le workflow `innovations-markdown.yml` dispose de `contents: write` pour commiter les fichiers Markdown générés. Il n'ajoute au commit que les deux fichiers `docs/NOUVEAUTES-*.md`. Toute personne ou application pouvant modifier les workflows du dépôt peut étendre ce droit.
- **CSP avec `'unsafe-inline'`.** Les scripts et styles en ligne sont autorisés (pas de nonce). La CSP limite les origines mais ne bloque pas un script injecté dans la page. Le contenu des briefings est rendu par React, sans HTML brut.
- **Trajet de métro dans un module partagé.** `src/lib/line8.ts` (stations de départ et d'arrivée du trajet suivi) n'est pas réservé au serveur : ces deux noms de stations peuvent figurer dans un fichier JavaScript public. À contrôler dans le build.
- **Pas de révocation individuelle de session**, pas de second facteur, pas de journal des connexions.
- **Jeton GitHub en lecture et écriture.** L'écriture n'est nécessaire que pour publier par l'API du site. Si ChatGPT publie uniquement par commit, un jeton « Contents : lecture seule » suffit au site et réduit l'impact d'une fuite.
- **Historique Git.** Une donnée publiée par erreur reste dans l'historique du dépôt jusqu'à une réécriture de celui-ci (voir `ARCHITECTURE.md`).
- **Détection de secrets par motifs.** Elle peut laisser passer un secret de forme inhabituelle (un mot de passe cité sans `:` ni `=`, un code à 4 chiffres) et refuser un texte légitime (tout nombre de 16 chiffres). Elle ne remplace pas la règle de rédaction.
- **Adresse IP du client.** Le limiteur lit `x-real-ip` puis `x-forwarded-for`. Sur Vercel ces en-têtes sont posés par la plateforme ; derrière un autre hébergeur, ils pourraient être falsifiés.

## Corrections appliquées en 0.2.0

Points relevés lors de la première relecture du code, corrigés depuis (vérifiés par lecture du code, le 2026-12-21) :

| Point | Correction |
| --- | --- |
| Compteur de jetons invalides sans effet | `authorizeApi` répond `429` après 10 jetons invalides en 10 minutes (`src/lib/auth/guard.ts`) |
| Planning habituel (employeur, école) importable côté navigateur | Déplacé dans `src/lib/habitual.ts`, marqué `server-only` |
| Raccourcis du manifeste public révélant des centres d'intérêt | Raccourcis supprimés (`src/app/manifest.ts`) |
| En-tête `Origin` malformé provoquant une erreur 500 à la connexion | Réponse `403` « Origine refusée » (`src/app/api/auth/login/route.ts`) |
| Détection de secrets refusant des phrases légitimes | Motifs resserrés : seule une valeur explicite est refusée (`src/lib/schema/validate.ts`) |
| Quota GitHub présenté comme un jeton expiré | Message distinct « Quota de l'API GitHub atteint » (`src/lib/store/github.ts`) |
| Patch identique ignoré même après un changement d'état | Idempotence calculée sur l'état du briefing (`src/lib/publish.ts`) |
| `.env.example` ignoré par Git | Exception `!.env.example` ajoutée à `.gitignore` |

Reste ouvert : l'indicateur `truncated` de l'arbre GitHub n'est pas contrôlé (voir `ARCHITECTURE.md`).

## Signaler un problème

Projet personnel : note le problème dans `coordination/STATUS.md` ou corrige-le directement. Si un secret a pu fuiter, fais d'abord la rotation, puis cherche la cause.
