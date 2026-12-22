# Espace École

La page `/ecole` regroupe tout ce qui touche à l'école, en six onglets (`?vue=`) :

| Onglet | `vue` | Contenu |
| --- | --- | --- |
| Vue d'ensemble | `apercu` (défaut) | prochain cours ou cours en cours, moyennes générale et par trimestre, ECTS estimés, alertes, échéances, retards, charge, répartition du temps, actualités |
| Planning | `planning` | semaine de l'agenda (composants de `/agenda`), navigation par `&date=AAAA-MM-JJ` |
| Notes | `notes` | carnet de notes DAILY : trimestres, blocs, matières, notes, pondérations, simulateur, graphique |
| Cours et supports | `cours` | cours de l'année (intervenant, coefficient, ECTS) et supports téléchargeables |
| Projets | `projets` | projets annuels et de groupe : étapes, échéances, fichiers |
| Absences | `absences` | totaux, détail par matière et liste |

L'affichage est pensé d'abord pour le téléphone (une colonne, onglets défilants), puis s'élargit sur ordinateur.

## Sources

Tout vient de MyGES (API Kordis, lecture seule) et de ce que tu saisis dans DAILY.

| Donnée | Appel MyGES | Stockage | Fréquence |
| --- | --- | --- | --- |
| Agenda | `/me/agenda` | table `myges_events` | synchro si la précédente a plus de 2 h |
| Notes | `/me/{année}/grades` | `myges_data` (`grades`), puis import dans le carnet | à chaque synchro |
| Absences | `/me/{année}/absences` | `myges_data` (`absences`) | à chaque synchro |
| Prochaines étapes de projet | `/me/nextProjectSteps` | `myges_data` (`projects`) | à chaque synchro |
| Actualités | `/me/news` | `myges_data` (`news`) | à chaque synchro |
| Cours de l'année | `/me/{année}/courses` | `myges_data` (`courses`) | à chaque synchro |
| Supports d'un cours | `/me/{cours}/files` | `myges_data` (`course-files`, métadonnées seulement) | au plus une fois par 24 h et par cours, 40 cours au plus par synchro (les plus anciens d'abord) |
| Projets annuels | `/me/{année}/projects` | `myges_data` (`annual-projects`) | à chaque synchro |

Une partie en échec ne bloque pas le reste : la synchro est dite « partielle » et les dernières données valides restent affichées. Un jeton expiré arrête la synchro et demande une reconnexion.

## Téléchargement des fichiers

`GET /api/v1/school/files/cours/{cours}/{support}` et `GET /api/v1/school/files/projet/{fichier}` :

- session du propriétaire uniquement (jamais le jeton de publication) ;
- le fichier est relayé **en flux** depuis MyGES (`/me/{cours}/files/{support}` ou `/me/projectFiles/{fichier}`) : rien n'est écrit ni gardé côté serveur ;
- nom : celui des métadonnées synchronisées, sinon celui de l'en-tête MyGES, sinon `cours-…` ;
- `Content-Disposition: attachment; filename*=UTF-8''…`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff` ;
- type MIME déduit de l'extension du nom (MyGES renvoie parfois un type faux) ; extension inconnue : `application/octet-stream` ;
- 200 Mo au plus (refus 413 si la taille annoncée dépasse, coupure du flux sinon) ;
- erreurs : 400 identifiant invalide, 401 session MyGES expirée (avec le lien de reconnexion), 403 accès refusé, 404 introuvable, 429 trop de téléchargements (60 par 10 minutes), 503 MyGES indisponible.

« Tout télécharger » déclenche les téléchargements un par un, avec 1,5 s entre deux. Le navigateur peut demander d'autoriser les téléchargements multiples.

## Carnet de notes

### Tables

- `grade_blocks` : `id`, `name`, `trimester` (1 à 3, ou vide = année), `position`, `ects_target`.
- `grade_subjects` : `id`, `name`, `myges_course` (nom exact MyGES, vide pour une matière manuelle), `block_id`, `trimester`, `coef` et `ects` (saisis par toi, prioritaires), `myges_coef`, `myges_ects`, `myges_average` (valeurs MyGES, vides si « N.C. »), `teacher`, `weighting` (JSON, vide = réglage global), `hidden`, `position`.
- `grade_entries` : `id`, `subject_id`, `label`, `kind` (`cc`, `partiel`, `projet`, `oral`, `tp`, `autre`), `value`, `out_of` (20 par défaut), `weight` (vide = 1), `date`, `source` (`myges` ou `manual`), `myges_key`.
- `grade_settings` : pondération par défaut.

### Import MyGES

À chaque synchro (et via le bouton « Importer maintenant ») :

- une matière MyGES absente du carnet est créée ; son trimestre est déduit du préfixe du nom (« T1 - … » donne 1) ou du champ trimestre de MyGES ; un préfixe « E… » ou un nom sans indication la laisse « à classer » ;
- pour une matière existante, seules les valeurs MyGES sont mises à jour (`myges_coef`, `myges_ects`, `myges_average`, `teacher`) : ton nom, ton bloc, ton trimestre, tes coefficient et ECTS saisis, ta pondération et le masquage ne changent jamais ;
- chaque note MyGES a une clé stable `matière|cc|rang` ou `matière|exam|0` : pas de doublon ; si la valeur change, elle est mise à jour ; si MyGES ne la publie plus, elle est retirée ; son intitulé, son type, son poids et sa date restent ceux que tu as choisis ;
- les notes CC deviennent des notes de type « CC », l'examen une note de type « partiel » ;
- les notes manuelles ne sont jamais lues ni modifiées par l'import.

Une note MyGES ne se supprime pas et sa valeur ne se modifie pas (elle reviendrait) ; une matière MyGES ne se supprime pas, elle se masque.

### Calculs exacts (`src/lib/grades/compute.ts`)

1. Chaque note est ramenée sur 20 : `valeur / barème × 20`.
2. Les notes sont réparties en groupes selon la pondération de la matière (ou, à défaut, le réglage global) :
   - **CC / partiel** (préréglages 50/50, 40/60, 30/70, 60/40, ou pourcentage libre) : groupe « partiel » = notes de type partiel ; groupe « contrôle continu » = toutes les autres (CC, projet, oral, TP, autre) ;
   - **toutes les notes à égalité** : un seul groupe ;
   - **pourcentages par type** (somme obligatoirement égale à 100 %) : un groupe par type ayant un pourcentage non nul ; les notes d'un type à 0 % sont ignorées et c'est signalé.
3. Moyenne d'un groupe = moyenne des notes sur 20 pondérée par leur poids (1 par défaut).
4. Moyenne de matière = `somme(moyenne du groupe × pourcentage) / somme des pourcentages des groupes qui ont au moins une note`. Un groupe sans note est exclu et les autres poids sont renormalisés ; l'interface l'écrit (« Aucune note en partiel : contrôle continu compte pour 100 % »). Cas BetterGES « seule partie présente » : si seules des parties à 0 % ont des notes, moyenne simple de ces parties.
5. Coefficient et ECTS utilisés = ceux que tu as saisis, sinon ceux de MyGES.
6. Moyenne de bloc, de trimestre et générale = `somme(moyenne × coefficient) / somme des coefficients` sur les matières visibles qui ont une moyenne. Une matière sans coefficient est exclue et listée ; un coefficient 0 ne compte pas. La moyenne de trimestre porte sur les matières du trimestre (pas sur la moyenne des blocs) ; la générale sur toutes les matières visibles, y compris celles « à classer ».
7. ECTS estimés : ceux d'une matière sont acquis si sa moyenne (arrondie au centième) est d'au moins 10, en danger sinon, en attente sans note. Aucune compensation entre matières ou dans un bloc.
8. Simulateur : la moyenne de matière est affine en la note d'une nouvelle note simulée ; DAILY la calcule pour 0 et pour 20 puis résout `cible = a0 + x × (a20 − a0) / 20`. Résultat arrondi au centième supérieur ; « déjà assurée » si x ≤ 0, « impossible » si x > 20, « sans effet » si le type ne compte pas.
9. Les moyennes affichées sont arrondies au centième. Rien n'est inventé : sans note, la moyenne est « — ».

### API

Toutes réservées à la session du propriétaire (écritures : même origine), validation zod, refus 422 avec le détail champ par champ.

| Méthode | Chemin | Rôle |
| --- | --- | --- |
| GET | `/api/v1/school/grades` | état complet et moyennes calculées |
| PUT | `/api/v1/school/grades/settings` | pondération par défaut `{ weighting }` |
| POST | `/api/v1/school/grades/import` | réimport des notes MyGES déjà synchronisées |
| POST | `/api/v1/school/grades/{blocs,matieres,notes}` | création |
| PATCH, DELETE | `/api/v1/school/grades/{blocs,matieres,notes}/{id}` | modification, suppression (409 pour une note ou une matière MyGES) |
| GET | `/api/v1/school/documents` | cours, supports et projets synchronisés |
| GET | `/api/v1/school/files/{cours\|projet}/…` | téléchargement relayé |

## Limites

- MyGES ne fournit **ni les blocs (UE) ni la pondération CC / examen** : ce sont tes réglages, comme dans BetterGES.
- MyGES ne date pas les notes : le graphique d'évolution n'utilise que les notes auxquelles tu as ajouté une date.
- Un coefficient « N.C. » reste vide tant que tu ne le saisis pas ; la matière est alors exclue des moyennes.
- La clé d'une note CC dépend de son rang : si MyGES retire une note au milieu de la liste, les suivantes changent de rang (leur type ou intitulé personnalisé peut alors passer à la voisine).
- La forme exacte des réponses `courses`, `files` et `projects` n'est pas documentée officiellement : la normalisation est défensive (plusieurs noms de champs acceptés, champs inconnus gardés à part) et n'a pas encore été vérifiée sur un vrai compte avec des supports publiés.
- Les détails d'un projet (`/me/projects/{id}`) ne sont pas appelés, pour limiter le nombre d'appels : seules les étapes et fichiers présents dans la liste annuelle sont affichés.
- Un lien de téléchargement en erreur (session expirée par exemple) peut produire un petit fichier texte contenant le message d'erreur au lieu du support.

## Résumés écrits ou dictés, et changements

- `/ecole?vue=resumes` : un résumé par cours (titre facultatif, texte), gardé dans la table `course_notes`. Brouillon conservé sur l'appareil en cas de coupure.
- API réservée au propriétaire connecté : `PUT` et `DELETE /api/v1/school/notes`.
- `/ecole?vue=changements` : reconstruit depuis les changements relevés à chaque synchronisation MyGES.
