# Liste de contrôle d'une publication DAILY

> **Pour publier, suis [`PUBLIER.md`](PUBLIER.md).** Ce document ne sert plus que de référence pour le détail des champs. En cas de contradiction, `PUBLIER.md` l'emporte.

À parcourir à chaque publication (édition complète ou actualisation). Ne publie pas tant qu'une ligne de la partie « Avant de publier » est fausse. Les renvois « § » désignent les sections de `docs/CHATGPT-BRIEFING-GUIDE.md`.

## Avant de publier

### Emplacement et forme

- [ ] Le fichier est dans le dépôt privé `NoamL55/daily-data`, jamais dans le dépôt public `NoamL55/daily` (§ 1).
- [ ] Il est au bon endroit : `data/briefings/AAAA-MM-JJ.json`, ou un **nouveau** fichier `data/updates/AAAA-MM-JJ/HHMM-sujet.json` (§ 4).
- [ ] La date est celle du jour à Paris ; `date` est identique au nom du fichier ou du dossier.
- [ ] `schemaVersion` vaut `"1.0"` ; `status` vaut `"published"` ; `"demo"` est absent.
- [ ] `generatedAt`, `updatedAt`, chaque `checkedAt`, `verifiedAt` et valeur de `freshness` sont des heures **réelles**, avec fuseau, et aucune n'est dans le futur ; pour une actualisation, `updatedAt` est postérieur à celui du briefing du jour.
- [ ] JSON strict : pas de commentaire, pas de virgule finale, noms de champs exacts (un champ mal orthographié disparaît en silence).
- [ ] Republication complète dans la journée : elle reprend **toutes** les rubriques encore vraies ; une rubrique à vider est envoyée vide (`[]`), jamais omise (§ 25). Sinon, publie une actualisation.

### Validateur

- [ ] `POST /api/v1/validate` (si tu as un jeton) répond `valid: true` et `errors: []` (§ 25).
- [ ] Les `warnings` ont été lus ; ceux qui peuvent être corrigés l'ont été.

### Contenu

- [ ] Chaque fait, chiffre, score, horaire et citation vient d'une source consultée pendant cette exécution. Rien d'inventé ; une rubrique sans information fiable reste vide.
- [ ] Chaque article a un `id` stable, un `title`, un `summary` d'au moins deux phrases et au moins une source avec une `url` précise.
- [ ] Aucun `id` en double ; aucun sujet présent dans deux rubriques ; aucun titre en double.
- [ ] Un seul article `lead`, illustré ; chaque article `lead` ou `major` a `cover`, `gallery`, `illustration`, `subjects` ou une entité illustrable.
- [ ] Niveaux de confirmation renseignés ; `reliability`, si présent, cohérent avec `confirmation` ; aucune rumeur présentée comme un fait.
- [ ] Chaque rubrique remplie a sa clé `freshness` (heure réelle de vérification) ; une rubrique non vérifiée n'en a pas.
- [ ] Planning : cours modifiés ou annulés signalés ; horaires non vérifiés en `assumed` ; aucune heure de fin avant le début.
- [ ] Mails : résumé, action, état ; aucun code, mot de passe, lien de connexion. Rubrique vide si la boîte n'a pas été lue.
- [ ] Transport `unknown` s'il n'a pas été vérifié ; `checkedAt` = heure réelle de vérification.
- [ ] PSG : pas de calendrier ni de classement recopié ; repos ≠ blessure ; pas d'`expectedReturn` sans source ; match `finished` seulement avec un score.
- [ ] Mercato : `stage` et `confirmation` cohérents avec les sources ; `official` seulement après un communiqué ; `sources` et `history` renvoyés en entier.
- [ ] Images : adresse **directe** du fichier (pas d'une page), hôte autorisé, `alt`, `credit`, `source`, `license` ; rapport direct avec le sujet ; jamais deux fois la même image (`docs/CHATGPT-IMAGE-GUIDE.md`).
- [ ] Graphiques et tableaux : données réelles, `source` et `asOf` ; `period` et `verifiedAt` quand c'est pertinent ; aucune valeur estimée.
- [ ] Vidéos : lien officiel uniquement (`official: true`, chaîne de l'ayant droit).
- [ ] Anecdote et blague : jamais publiées, ni sous le même `id`, ni sous le même texte, ni reformulées.
- [ ] Jeux vidéo : aucun moteur ni technologie inventé ; `engineConfirmation` renseigné dès que `engine` l'est ; dates non officielles marquées `confirmed: false` ou `releaseConfirmed: false`.
- [ ] Innovations : base relue en entier avant écriture ; aucune fiche en double ; `id` et `discoveredAt` d'origine conservés ; renvois du briefing vers des fiches existantes, ou listes vides.
- [ ] Chabbat : `null` sauf le vendredi avec des horaires sourcés.
- [ ] Aucun secret, code de vérification, donnée bancaire, ni aucune des formulations refusées (§ 10) ; aucune donnée personnelle dans un fichier du dépôt public.
- [ ] Pas d'actualité sur Gaza, sauf demande explicite.

## Après la publication

- [ ] La GitHub Action « Valider les briefings » de `daily-data` est verte ; ses avertissements ont été lus (§ 9).
- [ ] `GET /api/v1/briefings/latest` (avec jeton), 30 à 60 secondes après le commit : `isToday: true`, `publication.state: "published"`, `publication.failures` vide.
- [ ] Après une actualisation : son fichier figure dans `appliedUpdates` ; `rejectedUpdates` est vide.
- [ ] Les rubriques publiées sont toutes présentes dans la réponse (aucune n'a disparu) ; sinon, § 27.
- [ ] Si aucun contrôle n'a été possible, tu l'as dit au propriétaire : jamais de « publication réussie » sans preuve.
