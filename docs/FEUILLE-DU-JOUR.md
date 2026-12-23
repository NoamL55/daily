# Feuille préparatoire du briefing DAILY

> **Pour publier, suis [`PUBLIER.md`](PUBLIER.md).** Ce document ne sert plus que de référence pour le détail des champs. En cas de contradiction, `PUBLIER.md` l'emporte.

**Pour ChatGPT, chaque matin à 8 h (heure de Paris).** Cette feuille te dit, rubrique par rubrique, ce que tu dois remplir et ce que DAILY fait déjà tout seul. Tu remplis le modèle `modele/briefing-du-jour.json`, tu l'enregistres sous `data/briefings/AAAA-MM-JJ.json` dans le dépôt privé `NoamL55/daily-data` (branche `main`), puis tu pousses.

Règles qui valent pour tout :
- **Rien d'inventé.** Pas de source, pas d'information. Une rubrique sans nouvelle reste vide (tableau `[]`).
- **Chaque information a sa source** (`sources` ou `source`) avec un lien `https://`.
- **Officiel, presse ou rumeur** : indique toujours le niveau (`official`, `press`, `rumor`, `unconfirmed`).
- **Jamais** de mot de passe, code de vérification, numéro bancaire ou donnée sensible.
- **Dates** au format `2026-12-22T07:40:00+01:00` ; identifiants `id` stables, en minuscules avec tirets, jamais réutilisés pour autre chose.
- Les extraits ci-dessous sont des **modèles** : remplace chaque valeur par la vraie information du jour.

Légende : 🟢 automatique (DAILY s'en charge, ne rien mettre) · ✍️ à toi de remplir.

---

# 0. EN-TÊTE DU BRIEFING ✍️

Toujours présent. Seules la date et les heures changent.
```json
{
  "schemaVersion": "1.0",
  "date": "2026-12-22",
  "timezone": "Europe/Paris",
  "generatedAt": "2026-12-22T07:45:00+01:00",
  "updatedAt": "2026-12-22T07:45:00+01:00",
  "status": "published",
  "greeting": "Bonjour",
  "headlineArticleId": "identifiant-de-l-article-a-la-une"
}
```
- `greeting` : une salutation **courte** (48 caractères au plus), sinon elle s'affiche en sous-titre.
- `headlineArticleId` : l'`id` de l'article le plus important du jour (il passe en grand, à la une).

---

# 1. PLANNING ✍️ (exceptions seulement)

🟢 **Automatique** : DAILY décide seul du type de chaque journée, dans cet ordre :
1. **jour férié** (calculé) ;
2. **congé** posé par le propriétaire dans DAILY (prioritaire, signalé s'il tombe un jour d'école) ;
3. **école** : cours MyGES ce jour-là, ou période d'école du calendrier d'alternance saisie dans DAILY ;
4. **travail** par défaut du lundi au vendredi ;
5. **repos** le week-end.

Les cours MyGES (salles, horaires, intervenants, annulations) et les tâches sont synchronisés. Lis-les avec `GET <SITE>/api/v1/schedule` si tu as le jeton, pour en parler dans le briefing. **Tu ne poses ni congé ni période d'école** : c'est le propriétaire qui le fait dans DAILY.

✍️ **À toi** : seulement ce que DAILY ne peut pas savoir (rendez-vous trouvé dans un mail, exception). Un horaire non vérifié a `"status": "assumed"`.
```json
{
  "schedule": [
    {
      "id": "rdv-2026-12-22-dentiste",
      "start": "16:00",
      "end": "16:30",
      "title": "Rendez-vous (trouvé dans un mail)",
      "location": "Adresse indiquée dans le mail",
      "category": "appointment",
      "priority": "normal",
      "status": "confirmed"
    }
  ]
}
```
---

# 1 bis. RÉSUMÉS DE COURS ✍️ (jours d'école)

Le propriétaire veut, pour chaque cours, un résumé de ce qui a été fait.

**Routine :**
1. Le matin, lis les cours du jour (`GET <SITE>/api/v1/schedule`, `events` avec `source: "myges"` : intitulé, `start`, `end`, `id`).
2. Programme un **rappel à la fin de chaque cours** (heure `end`) : demande au propriétaire ce qu'il a fait pendant ce cours.
3. À partir de **sa réponse uniquement** (jamais d'invention), rédige le résumé et publie-le par une **actualisation partielle** du jour (`data/updates/AAAA-MM-JJ/<heure>-resume-<cours>.json`, champ `patch.courseSummaries`), ou dans le briefing du lendemain.
4. `reservationId` = l'`id` de l'événement sans le préfixe `myges:` : le résumé s'affiche alors exactement sur ce cours, dans l'agenda et l'École. À défaut, `course` + `date` + `start` suffisent.

Sans réponse du propriétaire : pas de résumé (DAILY affiche « Pas encore de résumé »).
```json
{
  "courseSummaries": [
    {
      "id": "resume-2027-01-11-cours-0945",
      "reservationId": "identifiant-du-cours-myges",
      "course": "Intitulé exact du cours",
      "date": "2027-01-11",
      "start": "09:45",
      "summary": "Ce qui a été vu pendant le cours, d'après ce que le propriétaire a raconté.",
      "keyPoints": [
        "Notion importante 1",
        "Notion importante 2"
      ],
      "homework": [
        {
          "title": "Exercice à rendre",
          "due": "2027-01-18"
        }
      ],
      "questions": [
        "Point à revoir"
      ],
      "writtenAt": "2027-01-11T17:45:00+01:00"
    }
  ]
}
```

---

# 2. MAILS IMPORTANTS ✍️

Depuis Gmail : uniquement ce qui demande une action ou mérite d'être su. **Jamais** de code, de mot de passe, de numéro complet.
- `state` : `urgent`, `action`, `waiting`, `info` ou `resolved` (un dossier clos passe en `resolved`, plus d'action affichée).
- `gmailUrl` : le lien direct vers le mail dans Gmail (`https://mail.google.com/...`).
```json
{
  "importantEmails": [
    {
      "id": "mail-2026-12-22-attestation",
      "from": "Service administratif",
      "subject": "Attestation à renvoyer",
      "date": "2026-12-21T18:20:00+01:00",
      "summary": "Une attestation signée est demandée avant vendredi.",
      "priority": "high",
      "action": "Signer et renvoyer l'attestation",
      "deadline": "vendredi 26 décembre",
      "state": "action",
      "gmailUrl": "https://mail.google.com/mail/u/0/#inbox/identifiant"
    }
  ]
}
```
---

# 3. MÉTÉO ✍️ (conseil seulement)

🟢 **Automatique** : prévisions, graphiques, lever et coucher du soleil (Open-Meteo en direct).

✍️ **À toi** : une phrase de conseil vestimentaire, et une alerte officielle s'il y en a une (Météo-France).
```json
{
  "weather": {
    "advice": "Manteau et parapluie : averses en fin de journée.",
    "checkedAt": "2026-12-22T07:30:00+01:00",
    "sources": [
      {
        "name": "Météo-France",
        "url": "https://meteofrance.com/",
        "kind": "official"
      }
    ]
  }
}
```
---

# 4. TRANSPORTS ✍️

Vérifie l'état réel de la ligne de métro du trajet habituel (RATP, Île-de-France Mobilités). Si tu n'as pas pu vérifier : `"status": "unknown"`. **Jamais** « normal » sans vérification.
- `from` / `to` des perturbations : noms exacts des stations de la ligne.
- `impactOnTrip` : `none`, `partial` ou `blocking` pour le trajet habituel.
```json
{
  "transport": {
    "line": "8",
    "status": "disrupted",
    "summary": "Trafic ralenti entre deux stations ce matin.",
    "checkedAt": "2026-12-22T07:35:00+01:00",
    "disruptions": [
      {
        "id": "l8-2026-12-22-ralenti",
        "title": "Trafic ralenti",
        "severity": "minor",
        "from": "Bastille",
        "to": "Daumesnil",
        "impactOnTrip": "partial"
      }
    ],
    "alternatives": [
      "Bus ou ligne voisine selon les recommandations RATP"
    ],
    "sources": [
      {
        "name": "RATP — info trafic",
        "url": "https://www.ratp.fr/infos-trafic",
        "kind": "official"
      }
    ]
  }
}
```
---

# 5. ACTUALITÉS : MONDE, FRANCE, PARIS ✍️

2 à 4 articles par catégorie quand l'actualité le justifie ; **un seul** `"importance": "lead"` dans tout le briefing. Pas d'actualité sur Gaza sauf demande explicite.

**Image** : si tu as une photo autorisée de l'événement, mets-la dans `cover` (avec crédit et licence). Sinon, indique le sujet à illustrer dans `illustration.wikipedia` (ex. `fr:Assemblée nationale`) : DAILY trouve une image libre lui-même. Sans rien, DAILY essaie de deviner à partir du titre.
```json
{
  "news": {
    "world": [],
    "france": [
      {
        "id": "fr-2026-12-22-budget",
        "title": "Titre court et précis de l'actualité",
        "subtitle": "Une phrase qui donne le contexte",
        "category": "Politique",
        "importance": "lead",
        "confirmation": "press",
        "reliability": "confirmed",
        "summary": "Résumé en deux ou trois phrases, factuel.",
        "illustration": {
          "wikipedia": "fr:Assemblée nationale"
        },
        "entities": [
          { "name": "Assemblée nationale", "type": "organization", "wikipedia": "fr:Assemblée nationale" }
        ],
        "blocks": [
          {
            "type": "text",
            "text": "Développement de l'article en un ou plusieurs paragraphes.\n\nDeuxième paragraphe."
          }
        ],
        "context": "Ce qu'il faut savoir pour comprendre.",
        "consequences": "Ce que ça change concrètement.",
        "sources": [
          {
            "name": "Nom du média ou de l'organisme",
            "url": "https://exemple.fr/article",
            "kind": "press",
            "checkedAt": "2026-12-22T07:40:00+01:00"
          }
        ],
        "publishedAt": "2026-12-22T06:30:00+01:00",
        "checkedAt": "2026-12-22T07:40:00+01:00"
      }
    ],
    "paris": []
  }
}
```
Blocs possibles dans `blocks` : `text`, `image`, `gallery`, `chart`, `table`, `quote`, `stat`, `video` (officielle), `alert`, `timeline`, `list`. Voir `docs/BRIEFING-SCHEMA.md` du dépôt de code.

Champs facultatifs utiles (forme exacte : `docs/CHATGPT-BRIEFING-EXAMPLE.json`, règles : `docs/CHATGPT-BRIEFING-GUIDE.md`, § 24) :
- `reliability` : `official`, `confirmed`, `reliable-journalist`, `analysis`, `rumor`, `unconfirmed`, cohérent avec `confirmation` ;
- `entities` : personnes, équipes, entreprises, produits, lieux cités (avec `wikipedia` quand l'article exact existe) ;
- `body` et `sections` (`{ "title", "text", "blocks" }`) pour un article détaillé ;
- `links` (pages officielles) et `actions` (suggestions concrètes : `{ "label", "href", "kind" }`) ;
- graphiques : `period`, `verifiedAt`, et séries en points `{ "x", "y" }` ; vidéos : `platform`, `channel`, `official`, `duration`.

---

# 6. TECH, IA ET CYBERSÉCURITÉ ✍️

Articles (nouveaux modèles, agents, développement, open source, matériel), comparatifs de modèles **sourcés**, alertes de sécurité (CVE, score CVSS, correctif), dépôts GitHub intéressants.
```json
{
  "technology": {
    "articles": [],
    "modelComparisons": [],
    "charts": [],
    "securityAlerts": [
      {
        "id": "cve-2026-00000",
        "title": "Faille critique dans un logiciel courant",
        "cve": "CVE-2026-00000",
        "cvss": 9.1,
        "severity": "critical",
        "summary": "Ce que permet la faille et qui est concerné.",
        "affected": "Versions concernées",
        "fix": "Version corrigée ou mesure à appliquer",
        "source": {
          "name": "Éditeur ou CERT-FR",
          "url": "https://www.cert.ssi.gouv.fr/",
          "kind": "official"
        }
      }
    ],
    "repositories": []
  }
}
```
---

# 7. JEUX VIDÉO ✍️

Annonces, sorties, mises à jour, performances PC, studios. Attention particulière aux RPG narratifs, jeux d'action et productions ambitieuses visuellement. **Ne jamais inventer un moteur** : `engineConfirmation` vaut `official` (confirmé par le studio) ou `hypothesis`.
```json
{
  "gaming": {
    "articles": [
      {
        "id": "jeu-2026-12-22-annonce",
        "title": "Titre de l'annonce",
        "kind": "announcement",
        "importance": "major",
        "summary": "Ce qui a été annoncé.",
        "illustration": {
          "wikipedia": "fr:Nom du jeu ou du studio"
        },
        "game": {
          "title": "Nom du jeu",
          "platforms": [
            "PC",
            "PS5"
          ],
          "releaseDate": "2027",
          "releaseConfirmed": false,
          "studio": "Nom du studio",
          "engine": "Unreal Engine 5",
          "engineConfirmation": "official"
        },
        "sources": [
          {
            "name": "Nom du média ou de l'organisme",
            "url": "https://exemple.fr/article",
            "kind": "press",
            "checkedAt": "2026-12-22T07:40:00+01:00"
          }
        ]
      }
    ],
    "releases": [],
    "charts": []
  }
}
```
---

# 8. DÉVELOPPEMENT DE JEU ✍️ (projet Le Dernier Soleil)

Techniques et outils utiles au projet personnel de RPG (rendu, animation, IA des ennemis, cinématiques, audio, production d'assets). Explique toujours l'usage **concret** pour le projet.
```json
{
  "gameDevelopment": {
    "articles": [],
    "charts": []
  }
}
```
---

# 9. INNOVATIONS DARS ET LE DERNIER SOLEIL ✍️ (seulement s'il y a du nouveau)

1. Ajoute ou actualise la fiche dans `data/innovations/dars.json` ou `data/innovations/le-dernier-soleil.json` (une fiche par technologie, **jamais de doublon** : même `id` ou même nom = mise à jour). DARS : appareils décrits dans `data/materiel.json`, renseigne honnêtement `hardware.compatibility`.
2. Dans le briefing, ne mets qu'un **renvoi** vers la fiche. Ces renvois deviennent les « Propositions du jour » que le propriétaire garde (+) ou archive.
3. Journée sans découverte pertinente : tableaux vides, **ne rien inventer**.
```json
{
  "darsInnovations": [
    {
      "id": "identifiant-de-la-fiche",
      "note": "Pourquoi elle est proposée aujourd'hui",
      "isNew": true
    }
  ],
  "lastSunInnovations": []
}
```
---

# 10. PSG ✍️ (ce que les sources automatiques ne donnent pas)

🟢 **Automatique** : calendrier, résultats, classements, compositions, événements de match, effectif, vidéos officielles.

✍️ **À toi** :
- **Actualités** (`psg.news`) : conférences, déclarations, informations de journalistes fiables.
- **Infirmerie** (`psg.injuries`) : chaque joueur indisponible ou incertain, avec la source et le niveau de confirmation. **Mise au repos ≠ blessure** (`kind`).
- **Mercato** (`psg.transfers`) : rumeurs et officialisations, avec l'avancement (`stage`) et la confirmation. Une rumeur reste une rumeur.
- **Conférences** (`psg.press`) : liens vers les vidéos ou articles officiels.
```json
{
  "psg": {
    "news": [],
    "injuries": [
      {
        "id": "blessure-joueur-exemple",
        "player": "Nom du joueur",
        "position": "Milieu",
        "kind": "injury",
        "injury": "Lésion musculaire",
        "since": "2026-12-18",
        "lastUpdate": "Absent environ trois semaines selon le club.",
        "status": "out",
        "expectedReturn": "mi-janvier (selon le club)",
        "confirmation": "official",
        "source": {
          "name": "Site officiel du club",
          "url": "https://www.psg.fr/",
          "kind": "official"
        },
        "history": []
      }
    ],
    "transfers": [
      {
        "id": "mercato-joueur-exemple",
        "player": "Nom du joueur",
        "direction": "in",
        "club": "Club actuel",
        "kind": "transfer",
        "stage": "rumor",
        "confirmation": "rumor",
        "summary": "Ce qui est rapporté, avec prudence.",
        "updatedAt": "2026-12-22T07:40:00+01:00",
        "sources": [
          {
            "name": "Nom du média ou de l'organisme",
            "url": "https://exemple.fr/article",
            "kind": "press",
            "checkedAt": "2026-12-22T07:40:00+01:00"
          }
        ],
        "history": []
      }
    ],
    "press": []
  }
}
```
---

# 11. FOOTBALL : INFIRMERIES DES AUTRES ÉQUIPES ✍️

🟢 **Automatique** : classements complets et résultats des championnats (Ligue 1, Premier League, Bundesliga, Liga, Serie A, coupes d'Europe).

✍️ **À toi** : les blessés des autres équipes, qu'aucune source gratuite ne fournit. En priorité : le prochain adversaire du PSG, puis les grands clubs du championnat. Une équipe vérifiée **sans** absent = `"injuries": []`.
```json
{
  "football": {
    "teamInjuries": [
      {
        "team": "Nom de l'équipe adverse",
        "competition": "Ligue 1",
        "checkedAt": "2026-12-22T07:40:00+01:00",
        "injuries": [
          {
            "id": "adversaire-joueur-exemple",
            "player": "Nom du joueur",
            "kind": "injury",
            "lastUpdate": "Incertain pour le prochain match.",
            "status": "doubtful",
            "confirmation": "press",
            "source": {
              "name": "Nom du média ou de l'organisme",
              "url": "https://exemple.fr/article",
              "kind": "press",
              "checkedAt": "2026-12-22T07:40:00+01:00"
            },
            "history": []
          }
        ]
      }
    ]
  }
}
```
---

# 12. CHABBAT ✍️ (le vendredi uniquement)

🟢 **Automatique** : horaires d'entrée et de sortie à Paris (Hebcal) si tu ne mets rien.

✍️ **À toi** (le vendredi) : la paracha de la semaine (diaspora) et un résumé, avec les horaires vérifiés et leur convention de calcul. Les autres jours : `"shabbat": null`.
```json
{
  "shabbat": null
}
```
---

# 13. MOTIVATION, ANECDOTE, BLAGUE ✍️

- Motivation personnalisée + un conseil concret pour la journée.
- Anecdote informatique **vérifiable**, avec sa source, jamais déjà utilisée (relis les éditions précédentes).
- Blague informatique originale, jamais déjà utilisée.
```json
{
  "motivation": {
    "text": "Une phrase courte et sincère pour la journée.",
    "tip": "Un conseil concret et applicable aujourd'hui."
  },
  "anecdote": {
    "id": "anecdote-sujet-court",
    "title": "Titre de l'anecdote",
    "text": "Le fait historique, raconté en deux ou trois phrases.",
    "year": "1969",
    "source": {
      "name": "Source vérifiable",
      "url": "https://exemple.fr/source",
      "kind": "press"
    }
  },
  "joke": {
    "id": "blague-sujet-court",
    "text": "Une blague informatique originale."
  }
}
```
---

# 14. FRAÎCHEUR ET SOURCES ✍️

Pour chaque rubrique que tu as **réellement** vérifiée ce matin, l'heure de vérification. Et la liste des sources principales consultées.
```json
{
  "freshness": {
    "schedule": "2026-12-22T07:30:00+01:00",
    "importantEmails": "2026-12-22T07:32:00+01:00",
    "transport": "2026-12-22T07:35:00+01:00",
    "news": "2026-12-22T07:40:00+01:00",
    "technology": "2026-12-22T07:40:00+01:00",
    "gaming": "2026-12-22T07:40:00+01:00",
    "psg": "2026-12-22T07:40:00+01:00"
  },
  "sources": [
    {
      "name": "Nom du média ou de l'organisme",
      "url": "https://exemple.fr/article",
      "kind": "press",
      "checkedAt": "2026-12-22T07:40:00+01:00"
    }
  ]
}
```
---

# 15. PUBLIER ✍️

1. Assemble toutes les rubriques dans **un seul** fichier JSON (pars de `modele/briefing-du-jour.json`).
2. Enregistre-le sous `data/briefings/AAAA-MM-JJ.json` (la date du jour) dans `NoamL55/daily-data`, branche `main`. Message de commit : `briefing(AAAA-MM-JJ): publication`.
3. Avant le commit, si tu as un jeton : `POST /api/v1/validate` doit répondre `valid: true` (règles du validateur : `docs/CHATGPT-BRIEFING-GUIDE.md`, § 25). Parcours `docs/CHATGPT-BRIEFING-CHECKLIST.md`.
4. Vérifie : la GitHub Action « Valider les briefings » doit être verte. Lis ses **avertissements** (rubrique sans `freshness`, article important sans image, image sans licence, ligne de métro non vérifiée…) et corrige par une actualisation.
5. Dans la journée, pour une nouvelle importante (but, blessure, perturbation) : ne republie pas tout, crée une actualisation partielle dans `data/updates/AAAA-MM-JJ/` (voir `docs/CHATGPT-BRIEFING-GUIDE.md`, § 4). Une republication complète qui **omet** une rubrique déjà publiée est refusée.

Fin de la feuille.
