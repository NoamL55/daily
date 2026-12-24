# Connecteur ChatGPT

DAILY offre à ChatGPT un serveur MCP, la seule façon prévue par OpenAI pour qu'une conversation ou une tâche programmée agisse sur un service personnel. Une édition publiée par ce canal est enregistrée en base et visible aussitôt : ni commit, ni déploiement à attendre.

**Le canal GitHub reste en service.** Il ne sera pas retiré avant plusieurs matins réussis par le connecteur.

## Le brancher (une seule fois, depuis le site de ChatGPT sur ordinateur)

1. Dans DAILY : Réglages, Administration, Synchronisation, « Copier l'adresse ». Elle ne contient aucun secret.
2. Dans ChatGPT : page Plugins, bouton plus, « Add custom MCP server ». Nom : DAILY. Coller l'adresse. Authentification : OAuth.
3. Lire l'avertissement, continuer, créer le plugin, puis « Connecter ».
4. DAILY s'ouvre, demande ton mot de passe si besoin, puis ton accord. ChatGPT ne voit jamais ce mot de passe.
5. Essayer dans une conversation : « @DAILY donne l'état du jour ».

Si « Add custom MCP server » n'apparaît pas, l'abonnement ou l'espace de travail ne l'autorise pas : garde le canal GitHub, qui fonctionne sans cela. L'aide d'OpenAI lue le 24 décembre 2026 cite Business, Enterprise et Edu, avec création par un administrateur en Business, et ne dit rien des autres offres.

## Depuis l'application de bureau

1. Plugins, Ajouter, « Ajouter un serveur MCP ». Nom : DAILY. Type : HTTP (Streamable HTTP). Coller l'adresse, enregistrer, redémarrer si l'application le propose.
2. « S'authentifier », puis accepter dans DAILY. L'écran signale que la demande vient de cet ordinateur.

Une tâche programmée dans l'application tourne sur l'ordinateur : il doit être allumé et l'application ouverte. Pour s'en passer : [ChatGPT dans le cloud](CHATGPT-CLOUD.md).

## La tâche de 8 h

- D'après OpenAI, une tâche programmée peut utiliser les plugins de la conversation, et une action qui modifie des données **peut demander une approbation : la tâche attend alors**. Le réglage des autorisations de DAILY dans ChatGPT décide de ce point.
- Essaie toujours l'invite dans une conversation, puis avec une tâche programmée quelques minutes plus tard, avant de compter dessus à 8 h.
- L'heure de départ peut varier de quelques minutes : programme la tâche un peu avant l'heure voulue.

## Outils

| Outil | Effet |
| --- | --- |
| `etat_daily` | Heure de Paris, état de l'édition, sujets à ne pas reprendre |
| `modele_edition` | Format exact d'une rubrique, exemple fictif |
| `valider_edition` | Contrôle sans rien enregistrer |
| `publier_edition` | Enregistre l'édition et la met en ligne |
| `completer_edition` | Ajoute ou corrige des rubriques, sans toucher aux autres |
| `verifier_visibilite` | Ouvre la page et vérifie ce qu'elle montre |
| `lire_profil` | Donne la mémoire du propriétaire (droit à part) |
| `proposer_memoire` | Propose un souvenir, à confirmer par le propriétaire (droit à part) |

Aucun outil ne lit l'agenda, les notes, les trajets ou les réglages, et aucun ne supprime. Chaque version remplacée reste dans l'historique de l'administration.

## Le retour

| Champ | Constat |
| --- | --- |
| `enregistree` | L'édition est dans DAILY |
| `valide` | DAILY sait la lire ; `elementsEcartes` dit ce qu'il a retiré |
| `visible` | Le serveur a ouvert la page par son adresse publique et y a trouvé l'empreinte de cette version |

`visible` n'est jamais déduit. Si la page ne montre pas la bonne version après quatre essais, la réponse est `false`, avec la raison.

## Sécurité

- OAuth 2.1, code à usage unique et PKCE. Le code ne part que vers chatgpt.com ou, pour l'application de bureau, vers l'ordinateur même où le propriétaire a donné son accord.
- Jetons d'une heure, renouvelés sans intervention. Sans aucune utilisation pendant 90 jours, il faut reconnecter.
- La base ne garde que des empreintes. Un code ou un ancien jeton rejoué coupe l'accès.
- « Couper l'accès » dans l'administration agit immédiatement. Une nouvelle connexion remplace la précédente de même origine (cloud ou ordinateur), jamais l'autre.

## Quand quelque chose manque

- **Base arrêtée** : la publication part directement dans le dépôt.
- **GitHub arrêté** : la publication réussit ; la copie part plus tard, l'administration montre ce qui attend.
- **Fichier déposé par GitHub** : lu comme avant. S'il est au moins aussi récent que la version en base, il l'emporte.

Signal facultatif : un webhook du dépôt privé (événement push vers `/api/webhooks/github`, secret `DAILY_GITHUB_SIGNAL_SECRET`) fait lire un fichier dès son dépôt. Sans lui, la boucle relit le dépôt toutes les 5 minutes de 7 h à 10 h (jusqu'à midi tant que l'édition manque), puis toutes les 30 minutes jusqu'à 22 h. La nuit, il n'est pas relu.
