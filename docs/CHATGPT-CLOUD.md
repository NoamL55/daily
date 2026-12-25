# ChatGPT dans le cloud

But : ChatGPT, avec l'abonnement du propriétaire, écrit et publie le journal à 7 h 50, ordinateur éteint. DAILY garde la mémoire, valide, affiche et vérifie. DAILY ne rédige jamais.

## Pourquoi l'essai du 24 décembre 2026 a échoué

Le serveur MCP de DAILY est déjà distant et public (HTTPS, OAuth). Mais il avait été ajouté dans l'**application de bureau** : la connexion est enregistrée sur l'ordinateur. Une tâche dans le cloud ne lit pas cette configuration. Il faut l'ajouter une seconde fois, comme plugin, **sur le site de ChatGPT**.

## Ce que dit OpenAI (pages lues le 24 décembre 2026)

| Sujet | Constat | Source |
| --- | --- | --- |
| Ajouter un serveur MCP | Site web seulement : Plugins, plus, « Add custom MCP server ». Pas depuis un téléphone | [Aide, MCP personnalisés](https://help.openai.com/en/articles/12584461) |
| Offres | L'aide annonce Business, Enterprise et Edu. Elle ne cite ni Plus ni Pro. Une autre page d'OpenAI indique MCP et plugins pour Plus et Pro, mais elle décrit Codex. **Seule la présence du bouton dans le compte tranche** | même page ; [tarifs Codex](https://learn.chatgpt.com/docs/pricing) |
| Tâches et plugins | Une tâche du web peut utiliser les plugins de la conversation. Rien n'est écrit sur les serveurs MCP personnalisés | [Tâches programmées](https://learn.chatgpt.com/docs/automations) |
| Écriture sans surveillance | Une action qui modifie des données peut demander une approbation ; la tâche attend alors | [Aide, tâches](https://help.openai.com/en/articles/10291617) |
| Autorisations | Quatre niveaux par application ; « tout autoriser » n'est proposé que pour certains comptes ou applications | [Aide, autorisations](https://help.openai.com/en/articles/20001495) |
| GitHub | L'aide décrit l'application GitHub de ChatGPT comme une lecture seule | [Aide, GitHub](https://help.openai.com/en/articles/11145903) |
| Blocages connus | Des utilisateurs signalent des écritures programmées bloquées par un contrôle de sécurité, alors qu'elles passent dans une conversation. OpenAI a conseillé, dans un cas, de recréer la tâche dans Work | [Forum, Gmail et Sheets](https://community.openai.com/t/regression-scheduled-tasks-safety-checks-block-authorized-gmail-sends-and-google-sheets-writes/1403242), [forum, GitHub](https://community.openai.com/t/chatgpt-scheduled-tasks-fail-to-write-to-github-and-automatically-disable-themselves-after-failed-executions-without-user-authorization/1404882) |
| Limites | 5 tâches actives avec Plus, 15 avec Pro ; départ jusqu'à 5 minutes avant ou après l'heure | [Aide, tâches](https://help.openai.com/en/articles/10291617) |

Aucune page lue ne confirme ni n'exclut l'appel d'un serveur MCP personnalisé depuis une tâche programmée dans le cloud. Seul un essai réel le dira.

## Solutions comparées

| Solution | Coût | PC éteint | Décision |
| --- | --- | --- | --- |
| A et B. Serveur MCP de DAILY, ajouté comme plugin sur le site | 0 € | oui, si le compte l'accepte | **Retenue** |
| C. Plugin GitHub du catalogue | 0 € | oui, si l'écriture est permise | **À essayer en premier quand on ne peut pas se connecter au site** : il se règle depuis le téléphone |
| D. Drive, Gmail ou Agenda comme boîte de dépôt | 0 € | possible | Écartée pour l'instant : DAILY devrait recevoir un accès au compte Google, et les écritures programmées y sont aussi bloquées chez certains |
| E. ChatGPT écrit, le propriétaire colle dans DAILY | 0 € | oui | Dernier recours : un geste chaque matin (Réglages, Administration) |
| F. API, autre modèle, navigateur piloté | payant ou interdit | | Exclues par le cahier des charges |

## Ce que fait DAILY

- **Deux accès indépendants**, un par origine : cloud et ordinateur. Brancher l'un ne coupe plus l'autre. Chacun se coupe à part dans l'administration, qui indique aussi d'où vient chaque publication.
- **Une seule rédaction à la fois** : tant qu'un accès écrit une date, l'autre est refusé, avec l'heure de fin. Le verrou tombe après 15 minutes de silence.
- **`seulement_si_vide`** dans `completer_edition` : la vérification se fait au moment d'écrire, pas avant.
- **Mémoire** (page « Ma mémoire ») : `lire_profil` la donne à ChatGPT, `proposer_memoire` ajoute des propositions que seul le propriétaire confirme. Une proposition refusée ne revient pas, une information supprimée quitte aussi l'historique de la base.
- `etat_daily` indique l'origine de la connexion et les droits accordés : c'est la preuve que l'appel vient du cloud.

Ces deux derniers outils n'apparaissent que si le droit a été accordé. Un accès plus ancien garde exactement ses outils : la tâche locale n'est pas modifiée.

## Sans se connecter au site : par GitHub, depuis le téléphone

Pour un compte déjà ouvert sur le téléphone, mais dont on n'a plus l'adresse mail. ChatGPT écrit un petit fichier par rubrique dans le dépôt privé ; DAILY le lit comme le reste. Rien à installer dans DAILY.

1. Application ChatGPT du téléphone : Plugins, GitHub, connecter, avec accès au seul dépôt privé des données.
2. Dans une **nouvelle conversation du téléphone** (elle tourne dans le cloud), demander à ChatGPT de lire `PUBLIER.md`, puis d'écrire un fichier d'essai.
3. S'il écrit : refaire l'essai avec une tâche programmée, ordinateur éteint. S'il ne sait que lire, ou si la tâche attend un accord à chaque fois, ce chemin est fermé pour ce compte.

L'aide d'OpenAI décrit cette application comme une lecture seule, alors que des utilisateurs du forum y écrivent depuis une conversation : seul l'essai tranche.

## La boîte de dépôt : par le mail, sans nouvelle connexion

Essai du 25 décembre 2026 : une tâche dans le cloud ne voit pas le connecteur ajouté dans l'application de l'ordinateur. La boîte de dépôt n'en a pas besoin.

```
DAILY (Vercel) ── contexte à 7 h 15 ──► discussion privée du dépôt de données ── mail de GitHub ──► Gmail
ChatGPT (cloud) ── lit ce mail, cherche, rédige, y répond ──► GitHub en fait un commentaire
DAILY ── lit le commentaire, valide, publie, contrôle l'écran ──► répond dans la discussion
```

- ChatGPT reste le seul rédacteur. DAILY transporte, contrôle et publie.
- Seul un commentaire du propriétaire du dépôt est lu. Un dépôt public est refusé. L'adresse de réponse contenue dans le mail permet de commenter en son nom : elle ne se copie nulle part.
- Mail abîmé (lignes coupées, adresses entre chevrons) : réparé. Message coupé : refusé, avec la raison.
- Doublons : chaque commentaire n'est traité qu'une fois, et un contenu identique ne change rien.
- Une seule rédaction à la fois : si l'ordinateur écrit déjà l'édition, la boîte refuse, et inversement.
- Rythme : toutes les 5 minutes de 7 h à 10 h et pendant une heure après un échange, sinon toutes les 30 minutes. Bouton « Lire maintenant » dans l'administration.
- Le contexte (mémoire, sujets traités, modèles) passe par GitHub et par la boîte mail du propriétaire.

Mise en service :

1. Administration, Synchronisation, Boîte de dépôt : Mettre en service. Le jeton GitHub de DAILY doit avoir le droit « Issues » en lecture et écriture sur le dépôt de données.
2. GitHub, réglages des notifications : mails activés, et l'option qui inclut ses propres actions. DAILY écrit au nom du propriétaire ; sans cette option, GitHub n'envoie aucun mail.
3. Gmail relié à ChatGPT, avec le droit de répondre.

Reste à prouver depuis une vraie tâche programmée : que Gmail y soit disponible, et que ChatGPT puisse y répondre sans attendre un accord. L'aide d'OpenAI prévient qu'une action qui envoie un message peut mettre la tâche en pause.

### Voies étudiées le 25 décembre 2026

| Voie | PC éteint | Coût | Verdict |
| --- | --- | --- | --- |
| Récupérer le résultat d'une tâche (API, webhook, flux, export) | – | – | N'existe pas pour un compte personnel. Les tâches sont même absentes de l'export des données |
| Mail de fin de tâche | oui | 0 € | Contenu non documenté, envoyé à l'adresse du compte |
| Lien partagé d'une tâche | oui | 0 € | Ne se met pas à jour seul, et lisible par toute personne qui a le lien |
| Application GitHub de ChatGPT | oui | 0 € | **À essayer en premier.** Décrite en lecture seule par OpenAI, mais elle a déjà créé une discussion dans le dépôt de données le 22 décembre 2026 : le droit d'écrire existe sur ce compte. Reste à le constater dans une tâche programmée |
| Gmail, réponse à un mail de GitHub | oui | 0 € | **Construite : la boîte de dépôt**, en secours. Attend le droit « Issues » du jeton de DAILY |
| Gmail ou Drive, puis un script Google | oui | 0 € | Possible, mais demande un script ayant accès à toute la boîte mail |
| Codex dans GitHub Actions avec le compte ChatGPT | oui | 0 € | Documentée pour des machines privées de confiance, mais il faut y déposer le jeton du compte. Écartée |
| Codex avec une clé API | oui | payant | Écartée |
| Navigateur de ChatGPT sur le site | oui | 0 € | Demanderait un mot de passe dans les instructions. Écartée |

GitHub Actions est de plus inutilisable sur le dépôt de données tant que la facturation GitHub est bloquée. DAILY ne s'en sert pas.

Sources : [tâches programmées](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt), [application GitHub](https://help.openai.com/en/articles/11145903), [autorisations](https://help.openai.com/en/articles/20001495), [liens partagés](https://help.openai.com/en/articles/7925741), [compte ChatGPT en intégration continue](https://learn.chatgpt.com/docs/auth/ci-cd-auth), [mails de GitHub](https://docs.github.com/en/subscriptions-and-notifications/reference/email-notification-headers), [déclencheurs Google](https://developers.google.com/apps-script/guides/triggers/installable).

## Brancher le connecteur sur le site

1. Sur ordinateur, ouvrir le site de ChatGPT (pas l'application), page Plugins, bouton plus, « Add custom MCP server ».
2. Nom : DAILY. Adresse : Réglages, Administration, « Copier l'adresse ». Authentification : OAuth.
3. Créer le plugin, l'installer, se connecter, puis accepter dans DAILY.
4. Dans les autorisations du plugin, choisir le niveau qui laisse `publier_edition` et `completer_edition` s'exécuter sans question. S'il n'existe pas, la tâche restera en attente.

Bouton absent : l'offre ne l'autorise pas. Garder la tâche locale, ou utiliser le secours GitHub avec la copie de la mémoire (page « Ma mémoire »).

## Les trois essais

Chacun se fait d'abord dans une conversation du site, puis dans une **tâche programmée ponctuelle, ordinateur éteint**. Seule la seconde compte.

1. **Lecture** : `etat_daily` puis `lire_profil`. Réussi si `connexion.origine` vaut « ChatGPT dans le cloud ».
2. **Anecdote** : `completer_edition` avec `seulement_si_vide: true`, puis `verifier_visibilite`. Réussi si `visible: true`, ou si `dejaRemplies` contient `anecdote` (alors l'écriture n'est pas prouvée : refaire un jour où elle est vide).
3. **Édition complète** du lendemain.

La tâche locale n'est arrêtée qu'après les trois. Elle se supprime dans l'application de l'ordinateur : une tâche du cloud ne la voit pas.
