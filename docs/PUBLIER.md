# Publier le briefing DAILY

Seule procédure à suivre. En cas de contradiction avec un autre document, cette page l'emporte.

## Quel canal

- **Les outils de DAILY sont disponibles** (`etat_daily`, `publier_edition`, `completer_edition`, `verifier_visibilite`) : utilise-les, dans cet ordre, une rubrique à la fois. `modele_edition` donne chaque format. L'édition est en ligne aussitôt, et tu peux dire « publiée » quand la réponse contient `visible: true`. N'écris pas en plus dans GitHub : DAILY y dépose lui-même une copie.
- **Ils manquent ou échouent deux fois de suite** : passe par GitHub, avec la procédure ci-dessous. Signale-le au propriétaire.
- **Tu ne peux pas écrire dans GitHub, mais Gmail est là** : réponds au dernier mail « DAILY · boîte de dépôt ». Le mail contient la mémoire, les sujets déjà traités, les modèles et la façon de répondre. DAILY y renvoie son compte rendu.

- **`redactionEnCours` dans une réponse** : un autre ChatGPT remplit déjà cette édition. N'écris rien, ni par GitHub.

Les règles de contenu de cette page valent pour les deux canaux.

## En bref, par GitHub

1. Lis `data/etat-publication.json` : ce que le site a réellement affiché, et les sujets à ne pas reprendre.
2. Crée **tôt** un petit fichier `data/briefings/AAAA-MM-JJ.json` : l'édition du jour est en ligne tout de suite.
3. Ajoute chaque rubrique dès qu'elle est prête, dans son propre fichier `data/updates/AAAA-MM-JJ/HHMMSS-rubrique.json`.
4. Relis `data/etat-publication.json` plus tard (voir les délais plus bas) et corrige ce qu'il signale.

Si tu dois t'arrêter en route, ce qui est déjà enregistré reste en ligne. N'attends jamais la fin de la recherche pour créer le fichier de l'étape 2.

## Où écrire

| Quoi | Chemin exact, dans le dépôt privé `daily-data`, branche `main` |
| --- | --- |
| Édition du jour, une fois par jour | `data/briefings/AAAA-MM-JJ.json` |
| Une rubrique ou une correction | `data/updates/AAAA-MM-JJ/HHMMSS-rubrique.json`, un **nouveau** fichier à chaque fois |
| Fiches d'innovations | `data/innovations/dars.json`, `data/innovations/le-dernier-soleil.json` |
| Enregistrement audio, facultatif | `data/audio/AAAA-MM-JJ/manifest.json` et ses fichiers mp3 ou m4a |

- Date et heure de Paris. Le nom du fichier et le champ `date` portent la même date.
- **Toujours `main`.** Le site ne lit aucune autre branche. Ne crée ni branche ni pull request.
- Canal : le connecteur GitHub du propriétaire, avec le droit d'écriture sur `daily-data` seulement. Aucun jeton ne se demande, ne s'écrit ni ne se colle dans une conversation ou un fichier.
- Si tu n'as pas le droit d'écrire, dis-le clairement et donne le JSON complet au propriétaire : il le colle dans DAILY, Réglages, Publication. N'annonce jamais une publication que tu n'as pas faite.
- Ne modifie pas et ne supprime pas une édition passée.

## Avant d'écrire par GitHub

Regarde `data/updates/AAAA-MM-JJ/` et `data/briefings/AAAA-MM-JJ.json`. Un fichier que tu n'as pas écrit et daté de moins de 15 minutes veut dire qu'un autre ChatGPT rédige : arrête-toi. Après une interruption, ne remplis que les rubriques encore à zéro dans `etat-publication.json`.

## Étape 2 : le fichier du jour

Copie `docs/modele/edition.json`, change la date, les heures et la salutation. C'est tout. Les listes peuvent rester vides.

## Étape 3 : une rubrique par fichier

Modèles : `docs/modele/actualites.json`, `psg.json`, `tech.json`, `jeux.json`, `innovations.json`, `fin.json`.

- `patch` ne contient que les rubriques envoyées ; le reste ne bouge pas. Un article au même `id` est mis à jour, un nouvel `id` est ajouté : inutile de renvoyer ce qui est déjà en ligne.
- Pour retirer un article : `{ "id": "…", "_delete": true }`.
- `updatedAt` est l'heure réelle, avec le décalage de Paris (`+01:00` l'hiver, `+02:00` l'été). Elle doit être égale ou postérieure à celle du fichier du jour.
- Un article a besoin de `id`, `title`, `summary` et au moins une source avec son adresse. Le reste est facultatif : une image ou un graphique mal rempli est retiré sans faire perdre l'article.
- Une actualisation qui effacerait un article déjà en ligne est refusée en entier.

## Ne pas se répéter

`data/etat-publication.json`, partie `memoire`, liste les sujets des 21 dernières éditions, les anecdotes et les blagues.

- Un sujet déjà présenté est **masqué par le site**, même avec un autre identifiant ou un titre reformulé.
- Il ne revient que s'il a vraiment évolué. Ajoute alors à l'article : `"followUp": { "change": "Ce qui a changé, en une phrase", "since": "AAAA-MM-JJ", "articleId": "identifiant du premier article" }`.
- Un prochain match ou un rendez-vous n'est pas une actualité : DAILY les affiche déjà.
- Rien de neuf dans une rubrique ? Laisse-la vide. Pas de remplissage.

## Innovations

1. Ajoute la fiche dans la base du projet, sans toucher aux autres. Un `id` par technologie.
2. Cite-la dans `darsInnovations` ou `lastSunInnovations` de l'édition.
3. Renseigne `publishedAt` (date de sortie d'origine), `discoveredAt` (aujourd'hui) et `requirements` avec la page où la configuration est écrite. DAILY compare lui-même aux appareils du propriétaire.
4. Une fiche déjà proposée ne revient que comme évolution : `{ "id": "…", "isNew": false, "note": "Ce qui a changé" }`.

Domaines DARS : modèles IA locaux, quantification, inférence GPU, mémoire et RAG, agents IA, synthèse vocale, reconnaissance vocale, interfaces conversationnelles, multimodalité, optimisation des performances, sécurité et confidentialité, projets open source récents. Ne remets pas en avant des outils connus de tous sans nouveauté datée. N'écris jamais qu'une technologie a été testée si le propriétaire ne l'a pas dit. Ne touche à aucun dépôt de projet.

## Contexte du propriétaire

- `data/contexte.json` : agenda des 7 prochains jours, s'il a activé le partage. Au-delà de 24 h (`genereLe`), considère-le comme périmé.
- `lire_profil`, juste après `etat_daily` : la mémoire du propriétaire. C'est elle qui rend le journal personnel. Sans cet outil : `data/profile/memoire.json` ; s'il n'existe pas, `data/profile/depart.json`. Suis `confirme`, traite `aConfirmer` comme une piste, ignore `depasse`.
- `PROFIL.md` : goûts et priorités, à suivre seulement s'il porte la ligne « Validé le ».
- Absent ou périmé : n'invente rien sur sa journée. DAILY affiche déjà le planning, le réveil et les trajets.

## Trois états différents

| Dans `etat-publication.json` | Sens |
| --- | --- |
| `enregistree` | Le fichier est sur `main` |
| `valide` | DAILY sait le lire ; `elementsEcartes` liste ce qu'il a retiré, avec la raison |
| `enLigne` | L'édition est visible. La notification du matin ne part qu'à ce moment |

`verifieLe` date le dernier **changement**, pas la dernière lecture : une heure ancienne n'est pas une panne. DAILY relit le dépôt toutes les 5 minutes de 7 h à 10 h (jusqu'à midi tant que l'édition manque), puis toutes les 30 minutes jusqu'à 22 h, puis plus avant 7 h, ou aussitôt si le signal GitHub est activé. Ne modifie pas ce fichier. Ne dis « publié » que si `enLigne` vaut `true` pour la date du jour ; sinon dis « enregistré, contrôle en attente ».

Il n'y a ni GitHub Action à attendre, ni déploiement à demander.

## Audio préparé, facultatif

`manifest.json` : `{ "version": 1, "voice": "nom et licence de la voix", "chapters": [{ "title": "…", "file": "une.mp3", "sentences": [{ "text": "…", "start": 0, "end": 2.4, "articleId": "…" }] }] }`. Les temps sont en secondes et viennent du vrai fichier. `articleId` fait apparaître l'image de l'article au bon moment. Sans ce fichier, DAILY lit le briefing avec sa propre voix.

## Jamais

- De mot de passe, jeton, code, numéro de carte ou lien de connexion : l'édition entière serait refusée.
- D'information, de score, d'horaire, de citation ou d'image inventés.
- `"demo": true` dans une vraie édition.

Détail des champs, seulement en cas de besoin : `docs/CHATGPT-BRIEFING-GUIDE.md` et `docs/CHATGPT-BRIEFING-SCHEMA.json`.
