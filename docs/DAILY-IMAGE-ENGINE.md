# Moteur d'images de DAILY

Objectif : un journal numérique illustré, où chaque article montre une image **pertinente**, **sous
licence réutilisable**, **créditée**, et jamais la même photo générique d'un article à l'autre.
Principe absolu : pas d'image plutôt qu'une image sans rapport ou sans licence.

## Architecture

| Fichier | Rôle |
| --- | --- |
| `src/lib/media/subjects.ts` | Extraction des sujets d'un article (fonctions pures, testées). |
| `src/lib/media/engine.ts` | Orchestration : hiérarchie, préchargement en lot, anti-répétition, stabilité. |
| `src/lib/media/sources/wikimedia.ts` | Wikipédia (page exacte) + Commons (vérification de licence). |
| `src/lib/media/sources/stock.ts` | Pexels / Unsplash, **désactivés sans clé**. |
| `src/lib/media/cache.ts` | Cache mémoire + base, lots, déduplication, réseau sérialisé, nouvelles tentatives. |
| `src/lib/media/usage.ts` | Mémoire des choix (`media_usage`) : stabilité et historique sur 30 jours. |
| `src/lib/media/keys.ts` | Utilitaires purs : identité d'une image, srcset Wikimedia, lien de licence, cadrage. |
| `src/lib/media/contextual.ts` | Ambiance météo (jour/nuit, aube, crépuscule) pour les cartes. |
| `src/lib/enrich.ts` | Point d'entrée appelé à la lecture d'une édition (`enrichBriefing`). |
| `src/components/ui/Photo.tsx` | Affichage : repli, srcset, transitions, crédit, cadrage. |
| `src/components/ui/Gallery.tsx` | Galerie + visionneuse plein écran (page article). |

Le moteur tourne **à la lecture** de l'édition (côté serveur) ; il ne modifie jamais le briefing publié.
Les anciennes éditions restent compatibles (tous les nouveaux champs sont facultatifs).

## Hiérarchie (de la plus à la moins pertinente)

1. **Image fournie par le briefing** (`cover`) : toujours gardée, et réservée (aucun autre article de
   l'édition ne reçoit la même).
2. **Illustration indiquée par ChatGPT** (`illustration.wikipedia` ou `illustration.commons`).
3. **Sujet exact** : personne, équipe, entreprise, produit, jeu, lieu → image principale de la page
   Wikipédia **exacte** (redirections suivies, pages d'homonymie refusées), vérifiée sur Commons.
4. **Thème** (intelligence artificielle, sécurité informatique, grève…) → page Wikipédia thématique.
5. **Banques d'images** (Pexels, Unsplash) — seulement si une clé est configurée, seulement pour un thème.
6. **Défaut de rubrique** (PSG → Parc des Princes ; Jeux → Jeu vidéo puis Manette de jeu ; Développement
   de jeux → Développement de jeux vidéo, Jeu vidéo, Programmation informatique ; Tech → Informatique,
   Ordinateur ; Paris → Paris).
7. **Aucune image** : `<Photo>` affiche une surface teintée par la rubrique.

Toute image trouvée par le moteur est marquée `kind: "illustration"` (badge « Illustration » à l'écran)
avec une légende qui le dit : « Image d'archive : X. Ce n'est pas une photographie de l'événement. »,
« Illustration thématique (X)… », etc. Les portraits reçoivent `focus: "face"` (cadrage `50% 25%`).

**Une image Open Graph (aperçu d'un site de presse) n'est jamais considérée comme réutilisable** : elle
n'est ni cherchée ni acceptée par le moteur.

## Extraction des sujets

Entrées : titre, sous-titre, catégorie, étiquettes, champs explicites (`subjects`, et par anticipation
`people`, `teams`, `companies`, `products`, `games`, `places` s'ils apparaissent), entités connues de
l'édition (effectif du PSG, blessés, mercato, jeux de la rubrique), et le résumé **uniquement** pour
compléter un nom partiel du titre (« Dembélé » → « Ousmane Dembélé »).

- **Exacts** : champs explicites > alias publics (GTA 6/VI → Grand Theft Auto VI, PSG → Paris
  Saint-Germain Football Club, AMD → Advanced Micro Devices, UE5 → Unreal Engine…) > noms propres du
  titre (les personnes avant les clubs) > étiquettes > noms complets du sous-titre.
- **Thèmes** : règles sur titre / sous-titre / catégorie / étiquettes (IA, cyberattaque, GPU, mercato,
  blessure, grève, métro, élection, tempête…).
- Nom de famille seul en rubrique sportive, sans nom complet connu : recherche Wikipédia **encadrée**
  (`intitle:` + « footballeur » + « Paris Saint-Germain » pour le PSG), acceptée seulement si **un seul**
  joueur correspond. En cas d'ambiguïté (deux Dembélé), aucune photo de personne.

Exemples vérifiés par les tests : Dembélé blessé → Ousmane Dembélé ; transfert PSG → le joueur puis le
club ; OpenAI ; AMD → l'entreprise puis Ryzen ; GTA VI ; cyberattaque → thème ; Unreal Engine ; Paris.

### Confidentialité

Seuls des **noms de sujets publics** (titres de pages Wikipédia, mots-clés de thème) et des noms de
fichiers Commons sont envoyés. Le résumé n'est jamais transmis (vérifié par un test qui inspecte
toutes les URL appelées). Aucune donnée personnelle dans le User-Agent ; un contact facultatif peut être
ajouté par `DAILY_WIKIMEDIA_CONTACT` (recommandé par la politique User-Agent de Wikimedia).

## Anti-répétition et stabilité

Table `media_usage` (une ligne par édition × rubrique × article) : `media_key`, `url`, `signature`,
`tier`, `image` (JSON complet, pour réafficher sans aucun appel réseau), `chosen_at`.

- **Dans une édition** : jamais deux fois la même image (identité = fichier Commons, quelle que soit la
  taille de vignette ; sinon l'URL). Les images fournies par le briefing sont réservées d'abord, puis les
  choix mémorisés, puis les nouveaux articles par importance (`lead` d'abord) et ordre d'apparition.
- **Sur 30 jours** : à pertinence égale (même sujet), une photo pas encore vue est préférée — le moteur
  va chercher les autres photos de la page du sujet (dont le nom de fichier cite tout le sujet, ou le nom
  de famille pour une personne). Il ne descend **jamais** d'un sujet exact vers un thème pour éviter une
  répétition entre éditions.
- **Stabilité** : le choix est mémorisé par édition + article ; une actualisation ou une autre instance
  relit le même choix. Il n'est refait que si l'article change (empreinte : titre, sous-titre, catégorie,
  étiquettes, illustration, sujets) ou si un choix fait pendant une panne n'était pas le meilleur possible.
- **Sans base de données** : même logique en mémoire du processus.

## Performance

- **Préchargement en lot** : tous les sujets de l'édition en **une** requête Wikipédia (50 titres par
  requête) et toutes les images principales en **une** requête Commons (40 fichiers par requête).
- Mesure réelle (21/12/2026, 8 articles variés, cache vide) : **8 requêtes, 2,5 s**, 8 images valides,
  0 doublon ; relecture : 2 ms, 0 requête.
- Appels **sérialisés** vers Wikimedia : mesuré le 21/12/2026, l'API renvoie HTTP 429 (Retry-After 1–2 s)
  après ~4 requêtes simultanées ou ~10 requêtes consécutives rapides.
- Délai d'attente 4 s par requête, **une** nouvelle tentative (Retry-After respecté, 3 s maximum), puis
  pause du fournisseur 30 s. Délai global de 6 s par édition : au-delà, les articles restants s'affichent
  sans image (non mémorisé, retenté à la lecture suivante).
- Cache : succès 7 jours (mémoire + table `media_cache`) ; absence définitive 1 h ; échec temporaire
  10 min (jamais 24 h). Requêtes simultanées dédupliquées (par clé et par édition).

## Affichage (`Photo.tsx`, `Gallery.tsx`)

- État réinitialisé quand l'URL change ; images de secours (`fallbacks`) si une URL casse.
- **Vignettes Wikimedia** : `srcset` aux largeurs **standard** 330/500/960/1280/1920 (jamais au-delà de
  la largeur fournie). Les largeurs non standard (ex. 640 px) renvoient **HTTP 400** depuis 2025 :
  mesuré le 21/12/2026, ne pas les utiliser.
- Apparition progressive (opacité + léger zoom arrière), zoom de 3,5 % au survol sur ordinateur
  uniquement (`hover: hover` et pointeur fin), désactivés avec `prefers-reduced-motion`.
- Cadrage : prop `position`, sinon `image.focus` (`face` → `50% 25%`).
- Crédit et licence : texte dans les cartes (une carte cliquable ne peut pas contenir de lien), liens
  vers la page d'origine et la page de la licence (`creditLinks`, légende de la page article, visionneuse).
- Aucune image ne décale la page : le conteneur impose ses dimensions.
- Galerie (page article, si `gallery` est rempli) : vignettes, visionneuse `<dialog>` modale, flèches
  clavier, glisser du doigt, Échap, retour du focus sur la vignette, crédit et licence visibles.

## Fournisseurs étudiés

| Fournisseur | Clé | Coût | Quota (à revérifier à l'activation) | Licence / conditions | État |
| --- | --- | --- | --- | --- | --- |
| Wikipédia + Commons | non | gratuit | pas de quota publié pour la lecture, mais 429 rapides en anonyme (mesuré) | licences libres vérifiées fichier par fichier (CC BY, CC BY-SA, CC0, domaine public, GFDL) ; crédit + licence obligatoires | **actif** |
| Pexels | oui (`DAILY_PEXELS_KEY`) | gratuit | 200 requêtes/heure, 20 000/mois par défaut | licence Pexels : usage libre, crédit apprécié, lien vers Pexels demandé ; liens directs autorisés | adaptateur prêt, **inactif sans clé** |
| Unsplash | oui (`DAILY_UNSPLASH_KEY`) | gratuit | 50 requêtes/heure en mode démo, davantage après validation de l'application | licence Unsplash ; liens directs **obligatoires** ; crédit avec liens (utm) ; signaler l'utilisation via `download_location` (fait par `trackStockUse`) | adaptateur prêt, **inactif sans clé** |
| Pixabay | oui | gratuit | ~100 requêtes/minute ; résultats à mettre en cache 24 h | les liens directs permanents sont interdits : il faudrait recopier les fichiers sur un stockage (Vercel Blob : coût/quota) | **non branché** |
| RAWG | oui | gratuit en usage non commercial | ~20 000 requêtes/mois (offre gratuite) | attribution RAWG obligatoire ; les captures et jaquettes restent sous droits des éditeurs (pas une licence libre) | **non branché** |
| IGDB (Twitch) | oui (client Twitch) | gratuit en usage non commercial | 4 requêtes/s | images sous droits des éditeurs | **non branché** |

Les quotas et conditions des banques d'images ci-dessus sont indiqués d'après leur documentation connue
au moment de l'écriture et **doivent être relus avant d'activer une clé** (ils évoluent). Aucun service
payant n'est utilisé ; activer Pexels ou Unsplash demande seulement de créer un compte gratuit et de
poser la clé dans les variables d'environnement Vercel.

Pour les jeux vidéo, la voie recommandée reste que ChatGPT fournisse une image officielle d'un kit presse
avec `kind: "official"` et la source, ou un fichier Commons (`illustration.commons`).

## Ambiance météo (`contextual.ts`)

`weatherScene({ current: { condition, isDay }, today: { sunrise, sunset } }, now)` renvoie la phase
(aube 30 min avant → 45 min après le lever ; crépuscule 45 min avant → 30 min après le coucher ; jour ;
nuit, à l'heure de Paris), un dégradé CSS prêt à l'emploi, la couleur de texte lisible et un sujet
Wikipédia facultatif (« Coucher de soleil », « Ciel nocturne », « Pluie »…) à résoudre côté serveur avec
`illustrationFor(reference, alt)` (moteur). Non branché sur les pages : l'intégration à l'accueil est
faite séparément.

## Tests

- `tests/unit/media-subjects.test.ts` : extraction (8 exemples + confidentialité), srcset, licence, météo.
- `tests/unit/media-engine.test.ts` (fetch simulé, PGlite) : sujet exact et cadrage, résumé jamais
  envoyé, anti-doublon dans l'édition, cover fournie réservée, stabilité (nouvelle instance : 0 requête),
  mode sans base, préférence sur 30 jours sans perte de pertinence, réillustration d'un article modifié,
  priorité à ChatGPT, requêtes groupées, filtre strict des autres images, banque d'images inactive sans
  clé, nouvelle tentative après 503, échec temporaire 10 min, absence 1 h, panne non figée, déduplication.
- Test réel manuel (non versionné) : `npx tsx --conditions=react-server scripts/.tmp/live-images.mts`
  (8 titres réalistes, vérifie que chaque URL répond 200 en `image/*`).

## Limites connues

- Les entreprises sont souvent illustrées par leur siège (image principale de leur page Wikipédia),
  pas par un produit : c'est exact mais peu parlant. ChatGPT peut préciser `subjects` (ex. « AMD Ryzen »).
- Les jeux récents ont rarement une image libre : souvent une image de rubrique.
- La mémoire anti-répétition ne compte que les images choisies par le moteur ou fournies en `cover`
  d'articles ; les images des blocs internes d'un article ne sont pas comptées.
