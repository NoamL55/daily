# Journal des modifications

Format inspiré de « Keep a Changelog ». Les versions suivent le champ `version` de `package.json`. La version du schéma des briefings (`schemaVersion`) est indépendante.

## 2.0.0-beta.4, 25 décembre 2026

- Boîte de dépôt : un ChatGPT dans le cloud, sans les outils de DAILY, reçoit le contexte du matin et envoie ses rubriques par une discussion du dépôt privé, donc aussi en répondant à un mail de GitHub.
- Mails abîmés réparés, auteur contrôlé, aucun doublon, une seule rédaction à la fois, compte rendu avec contrôle réel de l'affichage.
- Administration : mise en service, lecture immédiate, envoi du contexte, arrêt.

## 2.0.0-beta.3 — 2026-12-24

### ChatGPT dans le cloud
- Deux accès indépendants au connecteur, cloud et ordinateur : une nouvelle connexion ne remplace plus que celle de même origine. L'administration les montre et les coupe séparément.
- Une seule rédaction à la fois pour une date ; la seconde tâche est refusée avec l'heure de fin.
- `completer_edition` accepte `seulement_si_vide`. `etat_daily` indique l'origine de la connexion et ses droits.
- Dépôt privé relu toutes les 5 minutes de 7 h à 10 h, pour qu'une rédaction par GitHub voie la réponse de DAILY.
- Guide, limites officielles et essais : `docs/CHATGPT-CLOUD.md`.

### Ma mémoire
- Nouvelle page : goûts, sujets à éviter, projets, contraintes… Chaque information est confirmée, à confirmer ou dépassée, et se modifie ou se supprime.
- Outils `lire_profil` et `proposer_memoire`, avec leurs propres droits. ChatGPT ne confirme, ne modifie et n'efface rien.
- « Plus comme ça » et « Moins comme ça » sur chaque article.
- Version courte à copier, et copie facultative dans le dépôt privé (éteinte au départ).

## 2.0.0-beta.2 — 2026-12-24

### Planning
- Une couleur par campus, avec sa légende ; la couleur d'un campus reste la même d'une semaine à l'autre.
- Toutes les semaines connues de MyGES sont dans la page : changer de semaine et ouvrir un cours fonctionnent sans réseau.
- La copie hors connexion est refaite dès que MyGES est actualisé. Elle est effacée à la déconnexion.
- La fiche d'un cours s'ouvre en bas de l'écran, sur fond plein.

### Lisibilité
- Les textes passent à la ligne au lieu d'être coupés par « … ». Un test le vérifie sur toutes les pages principales, à 390, 430, 768 et 1440 px.
- Notifications sur fond plein, sans transparence.
- Mails, résumé du briefing et cartes de match réorganisés pour le téléphone ; boutons et filtres qui se chevauchaient corrigés.

## 2.0.0-beta.1 — 2026-12-24

Le canal GitHub reste en service. La version finale attend un essai réel depuis ChatGPT, puis plusieurs matins à 8 h.

### Publication directe
- Connecteur pour ChatGPT (serveur MCP, OAuth 2.1) : lire l'état, valider, publier, compléter, vérifier. Voir `docs/CONNECTEUR.md`.
- Une édition est enregistrée en base et visible aussitôt, sans attendre GitHub. Une copie part ensuite dans le dépôt privé.
- Chaque publication répond séparément : enregistrée, valide, visible. La visibilité est constatée en ouvrant la page.
- Une republication qui effacerait une rubrique ajoutée par une actualisation est refusée.
- L'application ChatGPT pour ordinateur peut aussi se connecter ; l'écran d'accord indique alors que la demande vient de cet ordinateur.

### Actualisation
- Une page restée ouverte se met à jour quand une édition arrive.
- Signal GitHub facultatif : un fichier déposé est lu tout de suite, et l'état réécrit aussitôt.

### Administration
- Panneau Synchronisation : connecteur, dernière publication, lecture du dépôt, copies en attente, tâches de fond, erreurs. L'accès de ChatGPT s'y coupe en un geste, et « Vérifier l'affichage » ouvre réellement la page du jour. Les copies que DAILY dépose lui-même n'y apparaissent pas comme des dépôts GitHub.

## 0.12.1 — 2026-12-23

- Accueil : la date affichée est celle du jour, même quand le dernier briefing est plus ancien. La date de ce briefing reste indiquée juste dessous.

## 0.12.0 — 2026-12-23

### Publication
- Une édition imparfaite s'affiche : l'élément mal rempli est écarté et signalé, le reste est en ligne.
- Réglages → Publication distingue ce qui est enregistré, valide et réellement en ligne. L'état est aussi écrit dans le dépôt privé, pour ChatGPT.
- Un sujet déjà publié n'est plus remontré sans évolution expliquée (identifiant, titre, source ou sujet proche).
- Guide unique `docs/PUBLIER.md` et modèles contrôlés dans `docs/modele/`.

### Accueil et journée
- Ordre de l'accueil : planning, réveil et départ, météo et tenue, mails, actions prioritaires, puis actualités et découvertes. Un accueil personnalisé garde son ordre ; les nouveaux blocs s'ajoutent à la fin.
- Vacances scolaires officielles (zones A, B et C) : le 24 décembre n'est plus annoncé comme un jour d'école.

### Innovations
- Quatre vues : du jour, ma bibliothèque, archives, rejetées. Une proposition de la veille part aux archives à minuit, heure de Paris.
- Bibliothèques DARS et Le Dernier Soleil : notes, priorité, suivi des tests, comparaison, historique, export Markdown et JSON.
- Mes appareils : profil privé, compatibilité théorique et appareil le plus adapté pour chaque fiche.
- Corrigé : ouvrir une fiche depuis les propositions changeait l'adresse sans rien afficher.

### Écoute
- Briefing en images synchronisé avec le son, plein écran, audio seul, avance et retour de 10 secondes.
- Son préparé à l'avance accepté, la voix de DAILY restant en secours.

### Synchronisation
- Favoris, notes, priorités, appareils et options d'écoute communs à tous les appareils, y compris après des changements faits hors connexion.

## 0.11.1 — 2026-12-23

- Réglages : la description de l'apparence dit qu'elle est commune à tous les appareils.

## 0.11.0 — 2026-12-23

- Apparence commune à tous les appareils : mode, thème, couleurs, fond et réglages du verre. Deux réglages différents changés sur deux appareils sont gardés tous les deux.
- Photo de fond : partagée seulement si le réglage est activé, chiffrée dans la base privée, effacée du serveur et des autres appareils quand il est désactivé.
- L'apparence qu'un appareil avait avant la première synchronisation est mise de côté et peut être reprise.
- Un appareil qui réduit la transparence garde ses propres réglages de lisibilité.

## 0.10.0 — 2026-12-22

- Le Dernier Soleil : 7 rubriques par technologie, qui filtrent la bibliothèque.
- Le Dernier Soleil : galerie d'inspirations, avec l'auteur et la licence de chaque image.
- Notifications : un appareil tout juste activé n'est plus retiré si le service de notification ne le reconnaît pas encore ; l'envoi est réessayé.
- Notifications : si un test échoue pour cette raison, l'écran le dit au lieu de rester sur « Envoi en cours ».

## 0.9.1 — 2026-12-22

- Football : plus de mention « fournisseur indisponible » quand la saison est complète et que seul le fournisseur de secours refuse un appel.

## 0.9.0 — 2026-12-22

- Football : saison complète de toutes les compétitions (résultats, calendrier, buts, compositions, statistiques), sans clé ni abonnement. TheSportsDB reste en secours.
- Football : Coupe de France à la place de la Ligue 2, Trophée des champions, Supercoupe d'Europe, Coupe intercontinentale, Coupe du Roi et Supercoupe d'Espagne. Les coupes du PSG apparaissent aussi sur l'accueil, dans l'agenda et les notifications.
- Accueil sur téléphone : une carte sans contenu tient sur une seule ligne.
- Hors connexion : briefing, articles du jour, agenda, tâches, planning et école sont gardés d'avance sur l'appareil, avec la date des données affichée.
- Réseau trop lent : la copie s'affiche au bout de 4 secondes au lieu d'un écran blanc, et la vraie page revient avec le réseau.

## 0.8.1 — 2026-12-22

- Rapidité : le site s'exécute désormais à côté de sa base de données, la base est reconnue en une seule requête au réveil, et la page s'affiche sans attendre la lecture du briefing.

## 0.8.0 — 2026-12-22

- Écouter : le briefing lu à voix haute, chapitre par chapitre, avec le texte suivi, la vitesse et la lecture écran verrouillé. Voix calculée sur le serveur de DAILY, sans service vocal externe (`docs/DAILY-VOICE.md`).
- École : à la fin de chaque cours, une notification propose d'écrire ou de dicter un petit résumé, avec un titre. Deux séances d'une même matière qui se suivent ne donnent qu'une invitation.
- École : page « Changements » avec l'ancienne et la nouvelle valeur (horaire, salle, professeur, annulation).
- Notifications plus détaillées : une du briefing, mails à traiter, ancien et nouvel horaire, note, buteurs, lieu, étapes restantes. Le détail s'affiche aussi sur l'écran verrouillé ; réglable dans Réglages → Notifications.
- Accueil personnalisable : ordre, taille et visibilité de chaque bloc, communs à tous les appareils.
- DARS, Le Dernier Soleil et Projets : activité d'un dépôt GitHub en lecture seule (commits par semaine, branches, demandes ouvertes, documents).
- Recherche étendue aux fiches des projets et aux résumés de cours.

## 0.7.0 — 2026-12-22

- Notifications : la cloche ouvre une fenêtre par-dessus la page. L'ancienne page redirige vers elle.
- École : cours repliés au départ, relevé de notes en tableau (contrôles continus, examen, moyenne, coefficient, ECTS).
- Football : classements complets, ajout de la Ligue 2 et de la Ligue Conférence, entrée « Classements » retirée du menu car déjà dans Football.
- Trajets : réglages modifiables dans l'application, trajets personnalisés, clé Île-de-France Mobilités chiffrée, « Je pars maintenant », trois prochains métros.
- Réveil et départ conseillés, point du soir, nouveau calcul du matin.
- Contexte personnel en lecture seule pour ChatGPT, avec un jeton séparé, et lecture de `PROFIL.md`.
- Contrôles éditoriaux : une salutation ou un conseil qui parle du site est signalé, et cette salutation n'est pas affichée.
- Corrections : vignette de la photo importée, réglages du verre bloqués par « Réduire la transparence », réglage de notification perdu en quittant vite la page.

## 0.6.0 — 2026-12-22

- Centre de notifications : cloche, historique, filtres par catégorie, lu / non lu synchronisé entre appareils, suppression, lien direct.
- Vraies notifications (Web Push) sur ordinateur et iPhone installé, même DAILY fermé : briefing publié, tâches, rendez-vous, devoirs, MyGES, PSG, transports, dépôts GitHub suivis.
- Réglages : catégories, heures silencieuses, mode Chabbat, délais de rappel, appareils, contenu sur l'écran verrouillé, coupure totale.
- Activation guidée avec test réel et confirmation de réception par l'appareil.
- Correction : un élément récurrent garde son heure de Paris après un changement d'heure.
- Mobile : bandes noires supprimées, barre du haut sur une ligne, textes coupés corrigés.

## 0.5.0 — 2026-12-22

Schéma des briefings : ajouts facultatifs et rétrocompatibles (galerie, sujets, entités, liens, actions, fiabilité, graphiques en points, tableaux, vidéos détaillées).

- Moteur d'images centralisé (`src/lib/media/`) : sujets exacts puis thèmes, licence libre vérifiée, appels Wikimedia groupés, anti-répétition sur l'édition et 30 jours, choix stable par édition, cache persistant, galerie plein écran.
- État commun des données (Vérifié, Synchronisé, Partiel, Non vérifié, Indisponible, En erreur, Ancien) : une absence d'information n'est jamais « rien à signaler ».
- Corrections de l'audit : dernier résultat PSG rapproché entre fournisseur et briefing, mails « non vérifiés » au lieu de « aucun mail », actualités MyGES décodées et anciennes repliées, rappels signalés comme non notifiés.
- Page de diagnostic des intégrations (Réglages → Intégrations) avec journal des appels.
- Source unique du planning (accueil, planning, agenda), rythme de la semaine configurable, périodes de travail et vacances scolaires.
- Tâches : saisie naturelle en français, Kanban au doigt et au clavier, « Ajouter un devoir » depuis un cours.
- Transports : ligne 8 dans les deux sens, prochains passages en temps réel (PRIM, clé gratuite), heure de départ conseillée de la maison.
- Navigation en groupes repliables, barre inférieure mobile, ajout rapide de tâche, hors connexion pour les pages déjà consultées.
- Guide unique pour ChatGPT, checklist, exemple validé, validateur avant publication, refus d'une republication qui effacerait une rubrique.

## 0.4.0 — 2026-12-21

- Accueil en résumé cliquable, recherche toujours visible, propositions DARS, football multi-championnats, règle du planning, résumés de cours, feuille du jour.

## 0.3.0 — 2026-12-21

- Code public (`NoamL55/daily`), données privées (`NoamL55/daily-data`) ; réglages personnels déplacés dans des variables d'environnement serveur.
- Espace École : carnet de notes (blocs, trimestres, pondération CC/partiel réglable, moyennes, ECTS estimés, simulateur), supports de cours et projets MyGES téléchargeables, absences.
- MyGES en lecture seule : jeton chiffré, mot de passe jamais stocké, détection des changements et annulations.
- Agenda et tâches persistants (Neon) : vues jour à année, kanban, récurrences.
- PSG : Match Center, saison complète de Ligue 1 par journée, classements, effectif, mercato sourcé.
- Vidéos officielles (chaînes YouTube officielles, diffuseurs par pays, flux autorisés uniquement).
- Illustrations automatiques sous licence libre (Wikimedia Commons) et rapport de qualité des briefings.
- Plan quotidien détaillé pour ChatGPT.

## 0.2.0 — 2026-12-21

Schéma des briefings : `1.0` (ajouts facultatifs, sans changement de version). Schéma des innovations : `1.0`.

### Ajouté

- Rubrique « Jeux vidéo » (`gaming`) : articles avec fiche du jeu (`kind`, `game`), calendrier des sorties, graphiques ; moteur et informations techniques qualifiés `official` ou `hypothesis`. Page `/jeux`.
- Rubrique « Développement de jeu » (`gameDevelopment`) : articles et graphiques.
- Bases cumulatives des innovations, indépendantes du briefing : `data/innovations/dars.json` et `data/innovations/le-dernier-soleil.json`. Une fiche par technologie ; un fichier contenant deux fiches de même identifiant ou de même nom normalisé est refusé.
- Renvois vers les fiches dans le briefing : `darsInnovations` et `lastSunInnovations` (`{ id, note, isNew }`).
- API : `GET /api/v1/innovations/{projet}` (JSON, ou Markdown avec `?format=markdown`) et `PATCH /api/v1/innovations/{projet}` (ajout ou actualisation sans doublon, identifiant et date de découverte conservés, ligne d'historique à chaque changement d'état).
- Cibles `gaming` et `gameDevelopment` pour `POST /api/v1/briefings/{date}/articles`.
- Script `npm run innovations:md` et GitHub Action « Synchroniser les fiches d'innovations » : génération de `docs/NOUVEAUTES-DARS-POSSIBLES.md` et `docs/NOUVEAUTES-DERNIER-SOLEIL-POSSIBLES.md` depuis le JSON.
- `docs/innovations.schema.json` (généré) et exemples `examples/innovations.*.example.json`.
- `npm run validate:data` valide aussi les bases d'innovations et avertit d'un renvoi vers une fiche absente.
- Archives : calendrier interactif ; un point marque uniquement les jours dont le briefing existe, un second repère les jours ayant reçu des actualisations.
- Clés de fraîcheur `gaming`, `gameDevelopment`, `darsInnovations`, `lastSunInnovations`.
- Script `npm run test:e2e`.

### Modifié

- Actualisation partielle par l'API : l'idempotence porte sur l'état du briefing. Un patch qui ne change rien n'écrit aucun fichier ; un patch déjà envoyé est réappliqué si l'état a changé entre-temps.
- Détection de secrets resserrée : seule une valeur explicite est refusée (mot de passe suivi de `:` ou `=`, code suivi de 5 à 8 chiffres, nombre de 16 chiffres). La mention d'un mot de passe ou d'un code dans une phrase est acceptée.
- Stockage GitHub : un quota d'API atteint est signalé comme tel, et non comme un jeton expiré.

### Sécurité

- `429` après 10 requêtes portant un jeton de publication invalide en 10 minutes.
- Connexion : un en-tête `Origin` malformé répond `403` au lieu de provoquer une erreur.
- Planning habituel déplacé dans un module réservé au serveur (`src/lib/habitual.ts`).
- Manifeste de l'application sans raccourcis.
- `.env.example` versionné (exception dans `.gitignore`).

### Limitations connues

- Une base d'innovations invalide s'affiche vide : pas de repli sur une version antérieure, pas d'historique restaurable.
- La génération du Markdown échoue tant que les deux bases n'existent pas.
- Le champ `version` de `package.json` vaut encore `0.1.0` au moment de la rédaction de cette entrée.
- Aucun test en conditions réelles n'est encore consigné.

## 0.1.0 — 2026-12-21

Première version. Schéma des briefings : `1.0`.

### Ajouté

- Site Next.js 16 : page d'accueil et rubriques Planning, Mails, Météo, Transports, Actualités, Tech & IA, PSG, Chabbat, Projets GitHub, Archives, Recherche, Favoris, Réglages, Administration.
- Schéma versionné des briefings (zod 4), validation, détection de contenus ressemblant à un secret, contrôle des identifiants en double, migration à la lecture des versions `0.9` et `1`.
- Actualisations partielles par fichiers `data/updates/AAAA-MM-JJ/<nom>.json` : fusion par rubrique et par `id`, suppression par `_delete`, rejet d'une actualisation invalide sans effet sur le briefing.
- Stockage GitHub lu à l'exécution (arbre git, blobs, cache de 20 secondes, ETag) et stockage local par fichiers pour le développement et les tests.
- Repli sur le dernier briefing valide quand celui du jour est absent, invalide ou en brouillon.
- API : publication complète, actualisation partielle, ajout d'article, lecture, historique, restauration, validation sans publication, état du service (`openapi.yaml`).
- Authentification : mot de passe (empreinte scrypt), session de 180 jours en cookie HttpOnly signé HS256, jeton de publication pour les appels machine, proxy et contrôle dans chaque route, limiteur de débit en mémoire.
- En-têtes de sécurité et politique de sécurité du contenu.
- Météo en direct (Open-Meteo) et horaires de Chabbat en direct (Hebcal, Paris).
- Plan de la ligne 8 ; état du trafic affiché seulement si sa vérification a moins de 4 heures.
- Moteur de graphiques à 12 types piloté par JSON ; blocs éditoriaux à 11 types.
- Apparence personnalisable et favoris, enregistrés sur l'appareil.
- Application installable, service worker limité aux fichiers statiques, page hors connexion.
- Scripts : `secrets:new`, `auth:hash`, `validate:data`, `schema:build`.
- GitHub Actions : intégration continue et validation des données à chaque push touchant `data/`.
- `vercel.json` : région Paris, builds ignorés pour les commits de données et de documentation.
- Documentation : architecture, sécurité, déploiement, guide ChatGPT, référence du schéma, dossier de coordination.

### Limitations connues

- Aucun test en conditions réelles n'est encore consigné (déploiement Vercel, lecture de GitHub en production, publication par ChatGPT, iPhone).
- Limiteur de débit et caches propres à chaque instance serveur.
- Apparence et favoris non synchronisés entre appareils.
- Pas de source de transport en direct.
